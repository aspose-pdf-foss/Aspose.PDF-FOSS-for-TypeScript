import { mkdtempSync, renameSync, rmSync, truncateSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, it } from 'vitest';
import { byteAt, copyForSerialization, FileByteSource, streamRange, streamRawLength } from '../src/bytesource.js';
import { Lexer } from '../src/lexer.js';
import { ObjectParser } from '../src/object-parser.js';
import { isStream, name, type PdfObject } from '../src/types.js';
import { buildEncryptor } from '../src/encrypt.js';
import { buildDecryptor } from '../src/crypto.js';
import { buildPubSecDecryptor, buildPubSecEncryptor } from '../src/pubsec.js';
import { buildRsaSigner } from './helpers/build-signer.js';
import { LoadLimits } from '../src/loadlimits.js';
import { ResourceLimitError, rethrowLimit } from '../src/errors.js';

function withFile(text: string, run: (source: FileByteSource, path: string) => void): void {
  const dir = mkdtempSync(join(tmpdir(), 'pdf-byte-source-'));
  const path = join(dir, 'input.pdf');
  try {
    writeFileSync(path, text, 'latin1');
    const source = FileByteSource.open(path);
    try { run(source, path); } finally { source.close(); }
  } finally { rmSync(dir, { recursive: true, force: true }); }
}

it('tokenizes across a read window at absolute offsets and preserves numeric lookahead', () => {
  const offset = 65534;
  const text = ' '.repeat(offset) + '12.5 /A#80B (x\\101) 5 0 R';
  withFile(text, source => {
    const lx = new Lexer(source, offset);
    expect(lx.next()).toEqual({ t: 'num', v: 12.5, pos: offset });
    expect(lx.next()).toEqual({ t: 'name', v: 'A\x80B', pos: offset + 5 });
    expect(lx.next()).toEqual({ t: 'str', v: Uint8Array.of(120, 65), pos: offset + 12 });
    expect(new ObjectParser(lx).parseObject()).toEqual({ kind: 'ref', num: 5, gen: 0 });
    expect(byteAt(source, source.length)).toBeUndefined();
    expect(byteAt(source, 1.5)).toBeUndefined();
    expect(source.subarray(-3)).toEqual(Uint8Array.of(48, 32, 82));
  });
});

it('retains a writable payload after first access and defers untouched payloads until read', () => {
  const text = '1 0 obj << /Length 3 >> stream\r\nabc\rendstream\nendobj';
  withFile(text, source => {
    const first = new ObjectParser(new Lexer(source)).parseSourceIndirectObject().value;
    const second = new ObjectParser(new Lexer(source)).parseIndirectObject().value;
    if (!isStream(first) || !isStream(second)) throw new Error('expected two streams');
    expect(Object.keys(first)).toContain('raw');
    const bytes = first.raw;
    expect(bytes).toEqual(Uint8Array.of(97, 98, 99));
    bytes[0] = 100;
    expect(source.subarray(32, 35)).toEqual(Uint8Array.of(97, 98, 99));
    source.close();
    source.close();
    expect(first.raw).toBe(bytes);
    expect(first.raw[0]).toBe(100);
    expect(() => second.raw).toThrow(/closed/i);
  });
});

it('recovers a broken length when the endstream marker crosses a window', () => {
  const body = '<< /Length 1 >> stream\nabc\r\n';
  const offset = 65534 - body.length;
  withFile(' '.repeat(offset) + body + 'endstream\nendobj', source => {
    const lexer = new Lexer(source, offset);
    const stream = new ObjectParser(lexer).parseObject();
    if (!isStream(stream)) throw new Error('expected stream');
    expect(stream.raw).toEqual(Uint8Array.of(97, 98, 99));
    expect(lexer.next()).toEqual({ t: 'kw', v: 'endobj', pos: 65544 });
  });
});

it('reads from the original descriptor when the path is replaced', () => {
  withFile('a'.repeat(70000) + 'z', (source, path) => {
    expect(byteAt(source, 0)).toBe(97);
    renameSync(path, path + '.old');
    writeFileSync(path, 'b'.repeat(70001));
    expect(byteAt(source, 70000)).toBe(122);
    const replacement = FileByteSource.open(path);
    try {
      source.close();
      expect(byteAt(replacement, 70000)).toBe(98);
    } finally { replacement.close(); }
  });
});

it('propagates external truncation past parser recovery without returning mixed bytes', () => {
  withFile('a'.repeat(150000), (source, path) => {
    expect(byteAt(source, 0)).toBe(97);
    truncateSync(path, 70000);
    expect(() => {
      try { source.subarray(65000, 80000); } catch (e) { rethrowLimit(e); }
    }).toThrow();
  });
});

it('allows a write plan to read an untouched range without retaining its bytes on the document', () => {
  withFile('<< /Length 3 >> stream\nabc\nendstream', source => {
    const stream = new ObjectParser(new Lexer(source)).parseObject();
    if (!isStream(stream)) throw new Error('expected stream');
    const dict = new Map(stream.dict);
    const copy = copyForSerialization(stream, dict);
    expect(copy.dict).toBe(dict);
    expect(copy.raw).toEqual(Uint8Array.of(97, 98, 99));
    source.close();
    expect(streamRawLength(stream)).toBe(3);
    expect(() => stream.raw).toThrow(/closed/i);
  });
});

it('serializes previously materialized edits even after the input descriptor closes', () => {
  withFile('<< /Length 3 >> stream\nabc\nendstream', source => {
    const stream = new ObjectParser(new Lexer(source)).parseObject();
    if (!isStream(stream)) throw new Error('expected stream');
    stream.raw[2] = 100;
    source.close();
    const copy = copyForSerialization(stream, new Map(stream.dict));
    expect(copy.raw).toBe(stream.raw);
    expect(copy.raw).toEqual(Uint8Array.of(97, 98, 100));
  });
});

it('refuses an over-limit stream even when the endstream marker is missing', () => {
  const data = Buffer.from('<< >> stream\n' + 'x'.repeat(128));
  const limits = LoadLimits.defaults.with({ maxObjectBytes: 32 });
  expect(() => new ObjectParser(new Lexer(data), undefined, limits).parseObject()).toThrow(ResourceLimitError);
});

const resolveDirect = (value: PdfObject | undefined): PdfObject => value ?? null;

for (const handler of ['Standard', 'PubSec'] as const) {
  for (const algorithm of ['rc4', 'aes128', 'aes256'] as const) {
    it(`defers ${handler} ${algorithm} stream decryption and retains the plaintext size`, () => {
      const id = new Uint8Array(16);
      const recipient = handler === 'PubSec' ? buildRsaSigner('Reader') : undefined;
      const writer = recipient
        ? buildPubSecEncryptor({ recipients: [recipient], algorithm })
        : buildEncryptor({ algorithm, userPassword: 'reader' }, id);
      const reader = recipient
        ? buildPubSecDecryptor(writer.encryptDict, recipient, resolveDirect)
        : buildDecryptor(writer.encryptDict, id, 'reader', resolveDirect)!;
      const plain = Buffer.from('A plaintext stream longer than the final AES block.');
      const dict = new Map<string, PdfObject>([['Label', { kind: 'string', bytes: Uint8Array.of(65) }]]);
      const encrypted = writer.encryptObject({ kind: 'stream', dict, raw: plain }, 13, 2);
      if (!isStream(encrypted)) throw new Error('expected stream');
      withFile(Buffer.from(encrypted.raw).toString('latin1'), source => {
        const wire = streamRange(encrypted.dict, source, 0, source.length);
        const stream = reader.decryptObject(wire, 13, 2);
        if (!isStream(stream)) throw new Error('expected stream');
        expect(stream.dict.get('Label')).toEqual({ kind: 'string', bytes: Uint8Array.of(65) });
        expect(streamRawLength(stream)).toBe(plain.length);
        const copy = copyForSerialization(stream, new Map(stream.dict));
        expect(Buffer.from(copy.raw)).toEqual(plain);
        copy.raw[0] = 90;
        source.close();
        expect(copy.raw[0]).toBe(90);
        expect(() => stream.raw).toThrow(/closed/i);
      });
    });
  }
}

it('keeps cleartext Standard metadata deferred after an unmarked XMP packet is recognized', () => {
  const id = new Uint8Array(16);
  const writer = buildEncryptor({ algorithm: 'aes128', encryptMetadata: false }, id);
  const reader = buildDecryptor(writer.encryptDict, id, '', resolveDirect)!;
  const text = '\xef\xbb\xbf' + ' '.repeat(65534) + '<x:xmpmeta>title</x:xmpmeta>';
  withFile(text, source => {
    const stream = streamRange(new Map([['Type', name('Metadata')]]), source, 0, source.length);
    const result = reader.decryptObject(stream, 7, 0);
    if (!isStream(result)) throw new Error('expected metadata stream');
    expect(streamRawLength(result)).toBe(text.length);
    source.close();
    expect(() => result.raw).toThrow(/closed/i);
  });
});

it('matches eager AES padding validation before exposing a file-backed stream', () => {
  const id = new Uint8Array(16);
  const writer = buildEncryptor({ algorithm: 'aes128' }, id);
  const reader = buildDecryptor(writer.encryptDict, id, '', resolveDirect)!;
  const encrypted = writer.encryptStreamRaw(new Uint8Array(48), 9, 0);
  // CBC: changing this byte in the preceding block changes the final
  // plaintext padding byte from 0x10 to 0xef, which cannot be PKCS#7.
  encrypted[encrypted.length - 17] ^= 0xff;
  for (const damaged of [encrypted, encrypted.subarray(0, encrypted.length - 1)]) {
    withFile(Buffer.from(damaged).toString('latin1'), source => {
      expect(() => reader.decryptObject(streamRange(new Map(), source, 0, source.length), 9, 0)).toThrow();
    });
  }
  withFile('short', source => {
    const stream = reader.decryptObject(streamRange(new Map(), source, 0, source.length), 9, 0);
    if (!isStream(stream)) throw new Error('expected stream');
    expect(streamRawLength(stream)).toBe(0);
    expect(stream.raw).toHaveLength(0);
  });
});
