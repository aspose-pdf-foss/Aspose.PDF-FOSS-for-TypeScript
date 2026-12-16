import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { Document, PdfParseError, UnsupportedFeatureError } from '../src/index.js';
import { decodeJpx, extractCodestream, JpxWork } from '../src/jpx.js';
import { buildSingleImagePdfWithCm } from './helpers/build-image-pdf.js';

function fixture(name: string) {
  return readFileSync(new URL(`./fixtures/jpx/ext_${name}`, import.meta.url));
}
// The reordered colour reference is byte-identical to ext_offsets_53.
const rgb = (name: string) => fixture((name === 'rgba_cdef' ? 'offsets_53' : name) + '.pixels').filter((_, i) => i % 4 < 3);

it.each(['palette', 'rgba_cdef'])('extracts ext_%s colour separately from opacity through the PDF API', name => {
  const raw = fixture(name + '.jp2');
  const doc = Document.Open(buildSingleImagePdfWithCm({
    width: 61, height: 47, colorSpace: 'DeviceRGB', bits: 8, filter: 'JPXDecode', raw, cm: '61 0 0 47 0 0',
  }));
  const image = doc.Pages[0].Images[0];
  const expected = rgb(name);
  expect(Buffer.compare(image.Decode(), expected)).toBe(0);
  for (const recover of [false, true]) {
    const result = image.DecodeJpx({ recover });
    expect(result).toMatchObject({ width: 61, height: 47, comps: 3, bitDepth: 8 });
    expect(Buffer.compare(result.data, expected)).toBe(0);
    if (name === 'rgba_cdef') {
      expect(result.alpha).toHaveLength(61 * 47);
      expect(Buffer.compare(result.alpha!, fixture(name + '.alpha'))).toBe(0);
      expect(result.premultiplied).toBe(false);
    } else {
      expect(result.alpha).toBeUndefined();
      expect(result.premultiplied).toBeUndefined();
    }
  }
  expect(image.RawData).toEqual(new Uint8Array(raw));
  doc.Close();
});

function box(type: string, data: Uint8Array) {
  const header = Buffer.alloc(8);
  header.writeUInt32BE(8 + data.length);
  header.write(type, 4);
  return Buffer.concat([header, data]);
}

// Keep the signature, ftyp, ihdr and codestream. Replace the colour boxes.
function wrap(name: string, ...children: Buffer[]) {
  const b = fixture(name + '.jp2');
  const start = b.indexOf('jp2h') - 4, end = b.indexOf('jp2c') - 4;
  const ihdr = b.subarray(start + 8, b.indexOf('colr') - 4);
  return Buffer.concat([b.subarray(0, start), box('jp2h', Buffer.concat([ihdr, ...children])), b.subarray(end)]);
}

function icc(space: string, method = 2) {
  const profile = Buffer.alloc(128);
  profile.writeUInt32BE(profile.length);
  profile.write(space, 16);
  profile.write('acsp', 36);
  return box('colr', Buffer.concat([Buffer.from([method, 0, 0]), profile]));
}

it('keeps four colour components for bare, enumerated and ICC CMYK without inferring alpha', () => {
  const raw = extractCodestream(fixture('rgba_cdef.jp2'));
  const expected = Buffer.alloc(61 * 47 * 4);
  const color = rgb('rgba_cdef'), alpha = fixture('rgba_cdef.alpha');
  for (let i = 0; i < alpha.length; i++)
    expected.set([alpha[i], color[3 * i + 2], color[3 * i + 1], color[3 * i]], 4 * i);
  for (const bytes of [raw, wrap('rgba_cdef', box('colr', Buffer.from([1, 0, 0, 0, 0, 0, 12]))),
    wrap('rgba_cdef', icc('CMYK', 3))]) {
    const image = decodeJpx(bytes);
    expect(image.comps).toBe(4);
    expect(Buffer.compare(image.data, expected)).toBe(0);
    expect(image.alpha).toBeUndefined();
  }
});

it('applies channel definitions after direct component mapping and reports associated opacity', () => {
  const map = box('cmap', Buffer.from([0, 3, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0, 2, 0, 0]));
  // Mapped channels are R, A, B, G. Describe them in a different order.
  const def = box('cdef', Buffer.from([0, 4, 0, 2, 0, 0, 0, 3, 0, 1, 0, 2, 0, 0,
    0, 0, 0, 0, 0, 1, 0, 3, 0, 0, 0, 2]));
  const image = decodeJpx(wrap('rgba_cdef', icc('RGB '), icc('Lab '), map, def));
  expect(Buffer.compare(image.data, rgb('rgba_cdef'))).toBe(0);
  expect(Buffer.compare(image.alpha!, fixture('rgba_cdef.alpha'))).toBe(0);
  expect(image.premultiplied).toBe(true);
});

it('uses unscaled palette indices, signed columns and the last row for large indices', () => {
  const raw = extractCodestream(fixture('palette.jp2'));
  const indices = decodeJpx(raw).data;
  // Four entries, a signed 4-bit colour column and a 12-bit opacity column.
  const palette = box('pclr', Buffer.from([0, 4, 2, 0x83, 11,
    0, 0, 0, 0, 0, 0, 0x08, 0, 0, 0x07, 8, 0]));
  const map = box('cmap', Buffer.from([0, 0, 1, 1, 0, 0, 1, 0]));
  const def = box('cdef', Buffer.from([0, 2, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1]));
  const bytes = wrap('palette', icc('GRAY'), palette, map, def);
  const image = decodeJpx(bytes);
  expect(image.comps).toBe(1);
  expect(Math.min(...indices)).toBe(2);
  expect(Math.max(...indices)).toBeGreaterThan(3);
  expect(image.data).toEqual(indices.map(i => i >= 3 ? 255 : 0));
  expect(image.alpha).toEqual(indices.map(i => i >= 3 ? 128 : 0));
});

it('looks up 12-bit indices before scaling and preserves the source bit depth', () => {
  // All indices in this 12-bit pattern exceed 255.
  const raw = fixture('gray12.j2k');
  const entries = Buffer.alloc(1024);
  entries.fill(255, 256);
  const palette = box('pclr', Buffer.concat([Buffer.from([4, 0, 1, 7]), entries]));
  const map = box('cmap', Buffer.from([0, 0, 1, 0]));
  const template = wrap('palette', icc('GRAY'), palette, map);
  template[template.indexOf('ihdr') + 14] = 11;
  const header = template.subarray(0, template.indexOf('jp2c') - 4);
  const result = decodeJpx(Buffer.concat([header, box('jp2c', raw)]));
  expect(result.bitDepth).toBe(12);
  expect(result.data).toEqual(new Uint8Array(61 * 47).fill(255));
});

function refuses(bytes: Buffer, error: typeof PdfParseError | typeof UnsupportedFeatureError, reason: RegExp) {
  for (const recover of [false, true]) {
    const work = new JpxWork();
    expect(() => decodeJpx(bytes, undefined, { recover }, work)).toThrow(
      expect.objectContaining({ name: error.name, message: expect.stringMatching(reason) }));
    expect(work.packets).toBe(0);
  }
}

it('rejects unknown profiles, enumerated colour spaces and methods before decoding packets', () => {
  refuses(wrap('palette', icc('Lab ')), UnsupportedFeatureError, /ICC/);
  refuses(wrap('palette', box('colr', Buffer.from([1, 0, 0, 0, 0, 0, 99]))), UnsupportedFeatureError, /colr/);
  refuses(wrap('palette', icc('RGB ', 9)), UnsupportedFeatureError, /colr/);
  refuses(wrap('palette', box('colr', Buffer.from([2, 0, 0, 0]))), PdfParseError, /ICC/);
});

it('rejects missing and duplicate palette mappings before entropy decoding', () => {
  const palette = box('pclr', Buffer.from([0, 1, 1, 7, 42]));
  const map = box('cmap', Buffer.from([0, 0, 1, 0]));
  refuses(wrap('palette', palette), PdfParseError, /cmap/);
  refuses(wrap('palette', map), PdfParseError, /cmap/);
  refuses(wrap('palette', palette, map, map), PdfParseError, /duplicate cmap/);
  refuses(wrap('palette', palette, palette, map), PdfParseError, /duplicate pclr/);
});

it('rejects a second opacity channel and an association outside the colour channels', () => {
  const b = fixture('rgba_cdef.jp2');
  const base = b.indexOf('cdef') + 4;
  b.writeUInt16BE(4, base + 6);
  refuses(b, PdfParseError, /cdef/);
  b.writeUInt16BE(0, base + 6);
  b.writeUInt16BE(1, base + 10);
  b.writeUInt16BE(0, base + 12);
  refuses(b, PdfParseError, /cdef/);
});

it.each([
  ['palette', 'cmap', 1, 1], ['palette', 'cmap', 3, 3], ['palette', 'cmap', 2, 2],
  ['palette', 'pclr', 0, 255], ['palette', 'pclr', 2, 0],
  ['rgba_cdef', 'cdef', 3, 4], ['rgba_cdef', 'cdef', 9, 0],
  ['rgba_cdef', 'cdef', 13, 4], ['rgba_cdef', 'cdef', 13, 2], ['rgba_cdef', 'cdef', 1, 5],
] as const)('rejects invalid %s %s byte %i = %i', (name, type, offset, value) => {
  const bytes = fixture(name + '.jp2');
  bytes[bytes.indexOf(type) + 4 + offset] = value;
  refuses(bytes, PdfParseError, new RegExp(type));
});
