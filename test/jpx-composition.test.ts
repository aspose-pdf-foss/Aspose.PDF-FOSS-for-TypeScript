import { readFileSync } from 'node:fs';
import { deflateSync } from 'node:zlib';
import { expect, it } from 'vitest';
import { Document, LoadLimits, ResourceLimitError } from '../src/index.js';
import { encodeJpeg } from '../src/jpegencode.js';
import { buildSingleImagePdfWithCm, emitObjs, type Obj } from './helpers/build-image-pdf.js';
import { decodePng, type DecodedPng } from './helpers/decode-png.js';

const fixture = (file: string) => readFileSync(new URL(`./fixtures/jpx/ext_${file}`, import.meta.url));
const rgba = fixture('rgba_cdef.jp2');
const rgb = fixture('offsets_53.pixels');
const alpha = fixture('rgba_cdef.alpha');
const pixels = 61 * 47;

// Place the image 1:1, so that each pixel centre samples one source pixel.
// JPX images may omit both /ColorSpace and /BitsPerComponent.
function pdf(raw: Uint8Array, extra = '', mask?: Obj, filter = '/JPXDecode') {
  const content = Buffer.from('q 61 0 0 47 0 0 cm /Im0 Do Q');
  const objects: Obj[] = ['', '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Count 1 /Kids [3 0 R] >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 61 47] /Resources << /XObject << /Im0 4 0 R >> >> /Contents 5 0 R >>',
    { dict: `<< /Type /XObject /Subtype /Image /Width 61 /Height 47 /Filter ${filter} ${extra} /Length ${raw.length} >>`, raw },
    { dict: `<< /Length ${content.length} >>`, raw: content }];
  if (mask) objects.push(mask);
  return emitObjs(objects, objects.length - 1);
}

function compare(png: DecodedPng, expected: (i: number, k: number) => number, tolerance = 0) {
  expect([png.width, png.height]).toEqual([61, 47]);
  let worst = 0;
  for (let i = 0; i < pixels; i++) {
    const actual = png.at(i % 61, Math.floor(i / 61));
    for (let k = 0; k < 4; k++) worst = Math.max(worst, Math.abs(actual[k] - expected(i, k)));
  }
  expect(worst).toBeLessThanOrEqual(tolerance);
}

it.each([undefined, 0, 1])('renders JP2 opacity with SMaskInData %s on black and white', mode => {
  const doc = Document.Open(pdf(rgba, mode === undefined ? '' : `/SMaskInData ${mode}`));
  const page = doc.Pages[0], image = page.Images[0];
  for (const bg of [0, 1]) {
    const rendered = decodePng(page.ToImage({ background: [bg, bg, bg] }));
    compare(rendered, (i, k) => {
      const a = mode === 1 ? alpha[i] : 255;
      return k === 3 ? 255 : Math.round(rgb[4 * i + k] * a / 255 + bg * (255 - a));
    }, 1);
  }
  const saved = decodePng(image.Save().bytes);
  compare(saved, (i, k) => k === 3 && mode === 1 ? alpha[i] : rgb[4 * i + k]);
  expect(Buffer.compare(image.Decode(), rgb.filter((_, i) => i % 4 !== 3))).toBe(0);
  expect(Buffer.compare(image.DecodeJpx().alpha!, alpha)).toBe(0);
  expect(image.RawData).toEqual(new Uint8Array(rgba));
  doc.Close();
});

it('keeps JPX opacity aligned through rotation, translation and nonuniform scaling', () => {
  // The 61 columns become 122 rows, running bottom to top. The 47 rows
  // become columns from left to right. Leave a margin on every side.
  const doc = Document.Open(buildSingleImagePdfWithCm({
    width: 61, height: 47, colorSpace: 'DeviceRGB', bits: 8, filter: 'JPXDecode',
    raw: rgba, extra: '/SMaskInData 1', cm: '0 122 -47 0 50 2', mediaBox: '0 0 53 128',
  }));
  const bg = [17, 102, 187] as const;
  const png = decodePng(doc.Pages[0].ToImage({ background: [bg[0] / 255, bg[1] / 255, bg[2] / 255] }));
  expect([png.width, png.height]).toEqual([53, 128]);
  let worst = 0;
  for (let y = 0; y < 128; y++) {
    for (let x = 0; x < 53; x++) {
      const actual = png.at(x, y);
      if (x < 3 || x >= 50 || y < 4 || y >= 126) {
        for (let k = 0; k < 3; k++) worst = Math.max(worst, Math.abs(actual[k] - bg[k]));
        continue;
      }
      // At 2x scale the two pixel centres lie a quarter sample either
      // side of the source centre. Clamp the neighbour at each edge.
      const row = 125 - y, col = Math.floor(row / 2);
      const adjacent = Math.max(0, Math.min(60, col + (row % 2 ? 1 : -1)));
      const i = (x - 3) * 61 + col, j = (x - 3) * 61 + adjacent;
      const a = (3 * alpha[i] + alpha[j]) / (4 * 255);
      for (let k = 0; k < 3; k++) {
        const colour = (3 * rgb[4 * i + k] + rgb[4 * j + k]) / 4;
        const expected = Math.round(colour * a + bg[k] * (1 - a));
        worst = Math.max(worst, Math.abs(actual[k] - expected));
      }
    }
  }
  expect(worst).toBeLessThanOrEqual(1);
  doc.Close();
});

it('flattens enabled JPX opacity onto white for JPEG export', () => {
  const doc = Document.Open(pdf(rgba, '/SMaskInData 1'));
  const white = Uint8Array.from({ length: pixels * 3 }, (_, offset) => {
    const i = Math.floor(offset / 3);
    return Math.round(rgb[i * 4 + offset % 3] * alpha[i] / 255 + 255 - alpha[i]);
  });
  const jpeg = doc.Pages[0].Images[0].Save({ format: 'jpeg', quality: 94 });
  expect(Buffer.compare(jpeg.bytes, encodeJpeg(61, 47, white, 'rgb', { quality: 94 }))).toBe(0);
  doc.Close();
});

it('uses the codestream grid when the PDF dimensions disagree', () => {
  const doc = Document.Open(pdf(rgba));
  const page = doc.Pages[0], image = page.Images[0];
  image.Dict.set('Width', 1);
  image.Dict.set('Height', 1);
  for (const bytes of [page.ToImage(), image.Save().bytes])
    compare(decodePng(bytes), (i, k) => rgb[i * 4 + k]);
  doc.Close();
});

it.each([
  ['gray12.j2k', 'gray12', '/ColorSpace /DeviceGray /BitsPerComponent 12'],
  ['sub422_cprl.j2k', 'sub422_cprl', ''], ['sycc420.jp2', 'sycc420', ''],
  ['palette.jp2', 'palette', '/SMaskInData 1'],
])('uses decoded precision and channel count for %s in rendering and PNG export', (file, name, extra) => {
  const doc = Document.Open(pdf(fixture(file), extra));
  const page = doc.Pages[0], ref = fixture(name + '.pixels');
  for (const bytes of [page.ToImage(), page.Images[0].Save().bytes]) {
    compare(decodePng(bytes), (i, k) => ref[i * 4 + k]);
  }
  doc.Close();
});

function box(type: string, values: number[]) {
  const b = Buffer.alloc(8);
  b.writeUInt32BE(8 + values.length);
  b.write(type, 4);
  return Buffer.concat([b, Buffer.from(values)]);
}

// Preserve the index stream and replace the palette with premultiplied
// orange at four opacities, including fully transparent and fully opaque.
const opacity = (index: number) => [0, 64, 128, 255][index % 4];
const paletteAlpha = fixture('palette.pixels').filter((_, i) => i % 4 === 0).map(v => opacity(v / 16));
function associated(type: number) {
  const b = fixture('palette.jp2');
  const head = b.subarray(0, b.indexOf('pclr') - 4);
  const table = [0, 16, 4, 7, 7, 7, 7];
  for (let i = 0; i < 16; i++) {
    const a = opacity(i);
    table.push(a, Math.round(a / 2), 0, a);
  }
  const pclr = box('pclr', table);
  const cmap = box('cmap', [0, 1, 2, 3].flatMap(c => [0, 0, 1, c]));
  const cdef = box('cdef', [0, 1, 0, 3, 0, type, 0, 0]);
  const header = Buffer.concat([head, pclr, cmap, cdef]);
  const p = header.indexOf('jp2h') - 4;
  header.writeUInt32BE(header.length - p, p);
  return Buffer.concat([header, b.subarray(b.indexOf('jp2c') - 4)]);
}

it.each([[2, 1], [2, 2], [1, 2]])('unassociates colour once for SMaskInData %i and cdef type %i', (mode, type) => {
  const raw = associated(type);
  const doc = Document.Open(pdf(raw, `/SMaskInData ${mode} /ColorSpace /DeviceRGB`));
  const page = doc.Pages[0], image = page.Images[0];
  const a = paletteAlpha;
  expect(new Set(a).size).toBe(4);
  for (const bg of [0, 1]) {
    compare(decodePng(page.ToImage({ background: [bg, bg, bg] })), (i, k) =>
      k === 3 ? 255 : [a[i], Math.round(a[i] / 2), 0][k] + bg * (255 - a[i]), 1);
  }
  const straight = (i: number, k: number) => a[i] ? [255, 128, 0, a[i]][k] : 0;
  compare(decodePng(image.Save().bytes), straight);
  const uri = page.ToSvg().match(/data:image\/png;base64,([A-Za-z0-9+/=]+)/);
  expect(uri).toBeTruthy();
  compare(decodePng(Buffer.from(uri![1], 'base64')), straight);
  // Extraction still exposes the stored, associated samples.
  expect(Buffer.compare(image.Decode().filter((_, i) => i % 3 === 0), a)).toBe(0);
  expect(image.DecodeJpx().premultiplied).toBe(type === 2);
  doc.Close();
});

it('replaces embedded opacity with an explicit soft mask through a filter chain', () => {
  const mask = { dict: '<< /Subtype /Image /Width 1 /Height 1 /ColorSpace /DeviceGray /BitsPerComponent 8 /Length 1 >>',
    raw: Uint8Array.of(91) };
  const input = pdf(deflateSync(rgba), '/SMaskInData 1 /SMask 6 0 R /Mask [0 255 0 255 0 255]',
    mask, '[/FlateDecode /JPXDecode]');
  const doc = Document.Open(input);
  const page = doc.Pages[0];
  for (const bytes of [page.ToImage({ background: 'transparent' }), page.Images[0].Save().bytes])
    compare(decodePng(bytes), (i, k) => k === 3 ? 91 : rgb[i * 4 + k]);
  expect(Buffer.compare(page.Images[0].DecodeJpx().alpha!, alpha)).toBe(0);
  doc.Close();
});

it('uses embedded alpha to recover colour before applying a 12-bit JPX soft mask', () => {
  const gray = fixture('gray12.j2k'), ref = fixture('gray12.pixels');
  const mask = { dict: `<< /Subtype /Image /ColorSpace /DeviceGray /Width 61 /Height 47
    /BitsPerComponent 12 /Filter /JPXDecode /Length ${gray.length} >>`, raw: gray };
  const doc = Document.Open(pdf(associated(2), '/SMaskInData 2 /SMask 6 0 R', mask));
  const page = doc.Pages[0];
  for (const bytes of [page.ToImage({ background: 'transparent' }), page.Images[0].Save().bytes])
    compare(decodePng(bytes), (i, k) => k === 3 ? ref[i * 4] : paletteAlpha[i] ? [255, 128, 0][k] : 0);
  doc.Close();
});

it('uses a stencil or colour key before embedded opacity', () => {
  const mask = { dict: '<< /Subtype /Image /Width 1 /Height 1 /ImageMask true /Length 1 >>', raw: Uint8Array.of(0) };
  for (const entry of ['6 0 R', '[0 0 0 0 0 0]']) {
    const doc = Document.Open(pdf(rgba, `/SMaskInData 1 /Mask ${entry}`, mask));
    compare(decodePng(doc.Pages[0].Images[0].Save().bytes), (i, k) => rgb[i * 4 + k]);
    doc.Close();
  }
});

it('propagates image limits through the JPX renderer and file encoder', () => {
  const doc = Document.Open(pdf(rgba, '/SMaskInData 1'), { limits: LoadLimits.defaults.with({ maxImagePixels: pixels - 1 }) });
  expect(() => doc.Pages[0].ToImage()).toThrow(ResourceLimitError);
  expect(() => doc.Pages[0].Images[0].Save()).toThrow(ResourceLimitError);
  doc.Pages[0].Images[0].Dict.set('Width', 1);
  expect(() => doc.Pages[0].Images[0].Save()).toThrow(ResourceLimitError);
  doc.Close();
});
