import { describe, expect, it } from 'vitest';
import { Document, encodeTextBytes, UnsupportedFeatureError, type TextByteOptions } from '../src/index.js';

function hex(text: string, options?: TextByteOptions): string {
  const bytes = encodeTextBytes(text, options);
  expect(bytes).toBeInstanceOf(Uint8Array);
  return Buffer.from(bytes).toString('hex');
}

describe('encodeTextBytes', () => {
  it('defaults to UTF-8 without a BOM and preserves mixed line endings', () => {
    expect(hex('“€😀”\r\n\r\n\n\r')).toBe('e2809ce282acf09f9880e2809d0d0a0d0a0a0d');
    expect(hex('')).toBe('');
  });

  it.each([
    ['utf-8', 'efbbbf', '41e282acf09f9880'],
    ['utf-16le', 'fffe', '4100ac203dd800de'],
    ['utf-16be', 'feff', '004120acd83dde00'],
  ] as const)('writes exact %s bytes with an optional BOM', (encoding, bom, body) => {
    expect(hex('A€😀', { encoding, unmappable: 'error' })).toBe(body);
    expect(hex('A€😀', { encoding, bom: true })).toBe(bom + body);
    expect(hex('', { encoding, bom: true })).toBe(bom);
    expect(hex('\ufeff', { encoding, bom: false })).toBe(bom);
  });

  it('preserves ASCII control bytes and encodes the Windows-1252 extension', () => {
    const options = { encoding: 'windows-1252', unmappable: 'error' } as const;
    expect(hex('\0\t\r\n\x7f\u00a0ÿ', options)).toBe('00090d0a7fa0ff');
    expect(hex('€‚ƒ„…†‡ˆ‰Š‹ŒŽ‘’“”•–—˜™š›œžŸ', options))
      .toBe('8082838485868788898a8b8c8e9192939495969798999a9b9c9e9f');
  });

  it('keeps Latin-1 controls distinct from Windows-1252 and replaces once per code point', () => {
    const text = '\x80\x81\x9f€“”é😀中';
    expect(hex(text, { encoding: 'latin1' })).toBe('80819f3f3f3fe93f3f');
    expect(hex(text, { encoding: 'windows-1252' })).toBe('3f3f3f809394e93f3f');
    expect(hex('\u0081\u008d\u008f\u0090\u009d\ufffd', { encoding: 'windows-1252', unmappable: 'replace' }))
      .toBe('3f3f3f3f3f3f');
  });

  it('reports the first unmappable code point in strict mode', () => {
    const strict = { encoding: 'windows-1252', unmappable: 'error' } as const;
    expect(() => encodeTextBytes('€😀中', strict)).toThrow(UnsupportedFeatureError);
    expect(() => encodeTextBytes('€😀中', strict)).toThrow(/U\+1F600/);
    expect(() => encodeTextBytes('€', { ...strict, encoding: 'latin1' })).toThrow(/U\+20AC/);
  });

  it('replaces isolated surrogates consistently or rejects them in strict mode', () => {
    const malformed = '\ud800A\udc00';
    expect(hex(malformed)).toBe('efbfbd41efbfbd');
    expect(hex(malformed, { encoding: 'utf-16be' })).toBe('fffd0041fffd');
    expect(hex(malformed, { encoding: 'utf-16le' })).toBe('fdff4100fdff');
    expect(hex(malformed, { encoding: 'windows-1252' })).toBe('3f413f');
    for (const encoding of ['utf-8', 'utf-16be', 'utf-16le', 'latin1', 'windows-1252'] as const) {
      expect(() => encodeTextBytes(malformed, { encoding, unmappable: 'error' })).toThrow(/U\+D800/);
    }
  });

  it('converts only CRLF, LF and CR before encoding and preserves trailing breaks', () => {
    const mixed = 'a\r\nb\rc\n';
    expect(hex(mixed, { lineEndings: 'preserve' })).toBe('610d0a620d630a');
    expect(hex(mixed, { lineEndings: 'lf', encoding: 'windows-1252' })).toBe('610a620a630a');
    expect(hex(mixed, { lineEndings: 'cr' })).toBe('610d620d630d');
    expect(hex(mixed, { lineEndings: 'crlf', encoding: 'utf-16be' })).toBe('0061000d000a0062000d000a0063000d000a');
    expect(hex('\f\u2028', { lineEndings: 'lf' })).toBe('0ce280a8');
  });

  it('rejects invalid policies and legacy BOMs even for empty input', () => {
    for (const bad of [null, 'utf-8', [], { encoding: 'unknown' }, { lineEndings: 'native' },
      { unmappable: 'drop' }, { bom: 1 }, { encoding: 'latin1', bom: true }, { encoding: 'windows-1252', bom: true }]) {
      expect(() => encodeTextBytes('', bad as never)).toThrow(TypeError);
      expect(() => encodeTextBytes('', bad as never)).toThrow(/options|encoding|lineEndings|unmappable|bom/);
    }
    expect(() => encodeTextBytes(42 as never)).toThrow(/string/);
  });

  it('takes an extracted string and leaves the page unchanged', () => {
    const doc = Document.New();
    doc.AddPage().page.AddText('“€”', 40, 100);
    const page = Document.Open(doc.Save()).Pages[0];
    const text = page.GetText();
    expect(hex(text.trimEnd(), { encoding: 'windows-1252' })).toBe('938094');
    expect(page.GetText()).toBe(text);
  });
});
