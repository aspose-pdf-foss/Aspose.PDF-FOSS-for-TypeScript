import { readFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
import { Document, UnsupportedFeatureError } from '../src/index.js';
import { buildDecryptor } from '../src/crypto.js';
import { buildEncryptorFromKeys } from '../src/encrypt.js';
import { appendIncrementalUpdate } from '../src/incremental.js';
import { isArray, isDict, isString, type PdfObject } from '../src/types.js';

const fixture = (path: string) => readFileSync(new URL('./fixtures/' + path, import.meta.url));
const standard = fixture('qpdf-xmp/aes128.pdf');
const pubsec = fixture('pubsec-go/aes128.pdf');

// Same-width changes preserve every xref offset.
function replace(input: Buffer, from: string, to: string): Buffer {
  expect(to.length).toBe(from.length);
  const at = input.indexOf(from);
  expect(at).toBeGreaterThanOrEqual(0);
  const copy = Buffer.from(input);
  copy.write(to, at, 'ascii');
  return copy;
}

describe('security handler qualification (9w91.4)', () => {
  it('rejects an unknown /Filter even with valid Standard credentials and during xref recovery', () => {
    expect(Document.Open(standard, { password: 'owner' }).Pages).toHaveLength(1);
    const unknown = replace(standard, '/Filter /Standard', '/Filter /TestOnly');
    for (const input of [unknown, replace(unknown, 'startxref', 'brokenref')]) {
      expect(() => Document.Open(input)).toThrow(UnsupportedFeatureError);
      expect(() => Document.Open(input, { password: 'owner' })).toThrow(UnsupportedFeatureError);
    }
  });

  it('never sends an unknown handler to a PubSec key provider', async () => {
    const input = replace(pubsec, '/Filter /Adobe.PubSec', '/Filter /Test.Unknown');
    const certificate = fixture('pubsec-go/recipient-cert.pem').toString('ascii');
    const algorithm = 'rsa-pkcs1-v1_5' as const;
    const unwrapKey = vi.fn(() => { throw new Error('unexpected key request'); });
    expect(() => Document.Open(input, { recipient: { certificate, keyTransport: { algorithm, unwrapKey } } }))
      .toThrow(UnsupportedFeatureError);
    await expect(Document.OpenAsync(input, { recipient: { certificate, keyTransportAsync: { algorithm, unwrapKey } } }))
      .rejects.toThrow(UnsupportedFeatureError);
    expect(unwrapKey).not.toHaveBeenCalled();
  });

  it('passes the original number and generation to the per-append encryptor and isolates a failed write', () => {
    // The qpdf page has no encrypted values before the edit. Move only that
    // page to generation 7 so using generation zero would corrupt its new string.
    let base = replace(standard, '5 0 obj', '5 7 obj');
    base = replace(base, '/Kids [ 5 0 R ]', '/Kids [ 5 7 R ]');
    base = replace(base, '0000000770 00000 n', '0000000770 00007 n');
    const before = Buffer.from(base);
    const doc = Document.Open(base);
    expect(doc.recovery).toBeUndefined();
    const enc = doc.resolve(doc.trailer.get('Encrypt'));
    const id = doc.trailer.get('ID');
    if (!isDict(enc) || !isArray(id) || !isString(id[0])) throw new Error('missing fixture encryption data');
    const decryptor = buildDecryptor(enc, id[0].bytes, '', value => doc.resolve(value))!;
    const original = buildEncryptorFromKeys(decryptor.keys, enc);
    const page = new Map(doc.Pages[0].Dict);
    page.set('Probe', { kind: 'string', bytes: Buffer.from('generation seven') });
    const raw = Buffer.from('BT /F0 12 Tf 10 20 Td (updated stream) Tj ET');
    const objects = new Map<number, PdfObject>([
      [5, page], [6, { kind: 'stream', dict: new Map(), raw }],
    ]);
    const failure = new Error('refused second object');
    const fail = vi.fn(original.encryptObject).mockImplementationOnce(original.encryptObject)
      .mockImplementationOnce(() => { throw failure; });
    expect(() => appendIncrementalUpdate(base, { objects, encryptor: { ...original, encryptObject: fail } }))
      .toThrow(failure);
    expect(fail.mock.calls.map(([, num, gen]) => [num, gen])).toEqual([[5, 7], [6, 0]]);
    expect(base).toEqual(before);

    const saved = appendIncrementalUpdate(base, { objects, encryptor: original });
    expect(Buffer.from(saved.subarray(0, base.length))).toEqual(before);
    const reopened = Document.Open(saved);
    expect(reopened.recovery).toBeUndefined();
    const probe = reopened.Pages[0].Dict.get('Probe');
    expect(isString(probe) && Buffer.from(probe.bytes).toString()).toBe('generation seven');
    expect(reopened.Pages[0].GetText()).toContain('updated stream');
  });
});
