import { readFileSync, mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { Document } from '../src/document.js';
import { InvalidPasswordError, PdfParseError, UnsupportedFeatureError } from '../src/errors.js';
import { buildDecryptor } from '../src/crypto.js';
import { isDict, isStream, isString, name, type PdfDict, type PdfObject } from '../src/types.js';

// Both the producer and the reference reader are iText. See fixtures/itext-aesv4/PROVENANCE.md.
const dir = join(__dirname, 'fixtures', 'itext-aesv4');
const encrypted = readFileSync(join(dir, 'encrypted-xmp.pdf'));
const clear = readFileSync(join(dir, 'clear-xmp.pdf'));
const reader = { password: 'reader' };

// Keep every xref offset intact, even when shortening a PDF hex string.
function replace(bytes: Buffer, before: string, after: string): Buffer {
  const offset = bytes.indexOf(before, 'latin1');
  expect(offset).toBeGreaterThanOrEqual(0);
  expect(after.length).toBeLessThanOrEqual(before.length);
  const copy = Buffer.from(bytes);
  copy.write(after.padEnd(before.length), offset, 'latin1');
  return copy;
}

function corruptStream(bytes: Buffer, marker: string, part: 'iv' | 'body' | 'tag'): Buffer {
  const copy = Buffer.from(bytes);
  const dict = copy.indexOf(marker);
  const start = copy.indexOf('stream\n', dict) + 7;
  const end = copy.indexOf('\nendstream', start);
  expect(dict).toBeGreaterThanOrEqual(0);
  expect(start).toBeGreaterThan(dict);
  expect(end - start).toBeGreaterThan(28);
  copy[part === 'iv' ? start : part === 'body' ? start + 12 : end - 1] ^= 1;
  return copy;
}

function checkContents(doc: Document) {
  expect(doc.recovery).toBeUndefined();
  expect(doc.Pages[0].GetText()).toContain('GCM page');
  const probe = doc.Pages[0].Dict.get('Probe');
  expect(isString(probe) && Buffer.from(probe.bytes).toString()).toBe('GCM string');
  expect(doc.GetXmp().title).toBe('GCM title');
}

describe('ISO/TS 32003 Standard V6/R7 AESV4 input (9w91.2)', () => {
  it.each(['reader', 'owner'])('opens encrypted strings, page and metadata as %s', password => {
    const doc = Document.Open(encrypted, { password });
    checkContents(doc);
    expect(doc.Permissions).toMatchObject({ printing: true, copying: false });
  });

  it('handles an empty user password, clear XMP and strings inside an object stream', () => {
    expect(clear.includes('GCM title')).toBe(true);
    expect(encrypted.includes('GCM title')).toBe(false);
    checkContents(Document.Open(clear));
    checkContents(Document.Open(replace(clear, '/Filter[/Crypt]', ''), { password: 'owner' }));
  });

  it('refuses missing and incorrect credentials', () => {
    expect(() => Document.Open(encrypted)).toThrow(InvalidPasswordError);
    expect(() => Document.Open(clear, { password: 'wrong' })).toThrow(InvalidPasswordError);
  });

  it.each([
    ['/V 6', '/V 5'], ['/R 7', '/R 6'], ['/AESV4', '/AESV3'], ['/StmF/StdCF', '/StmF/Bogus'],
    ['/Length 256', '/Length 128'], ['/Length 32', '/Length 16'], ['/StrF/StdCF', '/StrF false'],
  ])('refuses incompatible %s replaced with %s', (before, after) => {
    const bytes = replace(encrypted, before, after);
    expect(() => Document.Open(bytes, reader)).toThrow(UnsupportedFeatureError);
  });

  it('rejects AESV4 even when paired with otherwise valid V5/R6 credentials', () => {
    const bytes = replace(replace(encrypted, '/V 6', '/V 5'), '/R 7', '/R 6');
    expect(() => Document.Open(bytes, reader)).toThrow(UnsupportedFeatureError);
  });

  it('authenticates named /Crypt and /EFF even with both defaults set to Identity', () => {
    const doc = Document.Open(encrypted, reader);
    const enc = doc.resolve(doc.trailer.get('Encrypt'));
    if (!isDict(enc)) throw new Error('missing /Encrypt');
    const settings = new Map(enc);
    settings.set('StmF', name('Identity')).set('StrF', name('Identity')).set('EFF', name('StdCF'));
    const resolve = (o: PdfObject | undefined) => o ?? null;
    expect(() => buildDecryptor(settings, undefined, 'wrong', resolve)).toThrow(InvalidPasswordError);
    const decryptor = buildDecryptor(settings, undefined, 'reader', resolve)!;
    const hex = /\/Probe<([0-9a-f]+)>/i.exec(encrypted.toString('latin1'))![1];
    const raw = Buffer.from(hex, 'hex');
    const explicit: PdfDict = new Map<string, PdfObject>([
      ['Filter', name('Crypt')], ['DecodeParms', new Map([['Name', name('StdCF')]])],
    ]);
    for (const dict of [explicit, new Map([['Type', name('EmbeddedFile')]])]) {
      const stream = decryptor.decryptObject({ kind: 'stream', raw, dict }, 91, 0);
      expect(isStream(stream) && Buffer.from(stream.raw).toString()).toBe('GCM string');
    }
  });

  it('rejects a changed metadata exemption or permissions', () => {
    expect(() => Document.Open(replace(clear, '/EncryptMetadata false', '/EncryptMetadata true'))).toThrow(PdfParseError);
    expect(() => Document.Open(replace(encrypted, '/P -', '/P  '), reader)).toThrow(PdfParseError);
  });

  it.each(['iv', 'body', 'tag'] as const)('rejects changed stream %s during open', part => {
    const bad = corruptStream(encrypted, '/Filter/FlateDecode', part);
    expect(() => Document.Open(bad, reader)).toThrow(/AESV4 authentication/i);
  });

  it('does not salvage an unauthenticated object stream or discard a damaged metadata stream', () => {
    expect(() => Document.Open(corruptStream(clear, '/Type/ObjStm', 'tag'))).toThrow(/AESV4 authentication/i);
    const bad = corruptStream(encrypted, '/Type/Metadata', 'tag');
    expect(() => Document.Open(replace(bad, 'startxref', 'brokenref'), reader)).toThrow(/AESV4 authentication/i);
  });

  it('rejects a bad string tag and truncated framing even on an unused page property', () => {
    const probe = /\/Probe<([0-9a-f]+)>/i.exec(encrypted.toString('latin1'))![1];
    const changed = probe.slice(0, -1) + (probe.endsWith('0') ? '1' : '0');
    for (const hex of [changed, probe.slice(0, 54), '']) {
      const bad = replace(encrypted, '<' + probe + '>', '<' + hex + '>');
      expect(() => Document.Open(bad, reader)).toThrow(/AESV4 authentication/i);
    }
  });

  it('authenticates file-backed ranges on open and decrypts them on demand', () => {
    const doc = Document.openMergeInput(join(dir, 'encrypted-xmp.pdf'), reader);
    try { checkContents(doc); } finally { doc.Close(); }
    const temp = mkdtempSync(join(tmpdir(), 'aesv4-'));
    try {
      const path = join(temp, 'bad.pdf');
      writeFileSync(path, corruptStream(encrypted, '/Filter/FlateDecode', 'body'));
      expect(() => Document.openMergeInput(path, reader)).toThrow(/AESV4 authentication/i);
    } finally { rmSync(temp, { recursive: true, force: true }); }
  });

  it('requires an explicit output choice and never preserves AESV4 on edits', () => {
    const doc = Document.Open(encrypted, reader);
    expect(() => doc.Save()).toThrow(UnsupportedFeatureError);
    expect(() => doc.Save({ compressed: true })).toThrow(UnsupportedFeatureError);
    expect(() => doc.Save({ incremental: true })).toThrow(UnsupportedFeatureError);
    doc.SetMetadata({ author: 'Changed' });
    expect(() => doc.Save({ incremental: true })).toThrow(UnsupportedFeatureError);
    checkContents(Document.Open(doc.Save({ encrypt: false })));
    const rekeyed = doc.Save({ encrypt: { userPassword: 'new' } });
    expect(() => Document.Open(rekeyed, reader)).toThrow(InvalidPasswordError);
    checkContents(Document.Open(rekeyed, { password: 'new' }));
  });
});
