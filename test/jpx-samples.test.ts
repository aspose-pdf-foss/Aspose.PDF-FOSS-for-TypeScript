import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { PdfParseError, UnsupportedFeatureError } from '../src/errors.js';
import { decodeJpx, extractCodestream, JpxWork } from '../src/jpx.js';
import { lossless_gray_j2k, lossless_gray_rgb } from './helpers/jpx-fixtures.js';

function fixture(name: string) {
  return readFileSync(new URL(`./fixtures/jpx/ext_${name}`, import.meta.url));
}

it.each([
  ['gray12', 'j2k', 1, 12], ['sub422_cprl', 'j2k', 3, 8], ['sycc420', 'jp2', 3, 8],
] as const)('matches every OpenJPEG sample for ext_%s', (name, ext, comps, bitDepth) => {
  const raw = fixture(`${name}.${ext}`);
  const image = decodeJpx(raw);
  expect(image).toMatchObject({ width: 61, height: 47, comps, bitDepth });
  const expected = fixture(`${name}.pixels`).filter((_, i) => i % 4 < comps);
  expect(image.data).toHaveLength(61 * 47 * comps);
  expect(image.data.reduce((n, v, i) => n + Number(v !== expected[i]), 0)).toBe(0);
});

it('preserves signed values on both sides of zero in an 8-bit ramp', () => {
  const signed = Buffer.from(lossless_gray_j2k);
  signed[42] |= 0x80;
  expect(decodeJpx(signed).data).toEqual(lossless_gray_rgb.data);
});

it('scales the full sample range for low precision and rounds to nearest', () => {
  const bytes = Buffer.from(lossless_gray_j2k);
  bytes[42] = 4; // five bits, keep the same centred wavelet coefficients
  const expected = lossless_gray_rgb.data.map(v => Math.round(Math.max(0, Math.min(31, v - 112)) * 255 / 31));
  expect(decodeJpx(bytes).data).toEqual(expected);
});

// One pixel per tile, no DWT. Component 0 has an empty packet. At even
// reference coordinates the other two components each have a one-pass
// 1x1 block (MQ bytes 00 and 05 give +192 and -192 before clipping).
function oddOrigin() {
  const main = [
    255, 79, 255, 81, 0, 47, 0, 0,
    ...[6, 6, 1, 1, 1, 1, 1, 1].flatMap(n => [0, 0, 0, n]), 0, 3, 7, 1, 1, 7, 2, 2, 7, 2, 2,
    255, 82, 0, 12, 0, 0, 0, 1, 0, 0, 2, 2, 0, 1,
    255, 92, 0, 4, 0x20, 64,
  ];
  const parts: number[] = [];
  for (let y = 1; y <= 5; y++) for (let x = 1; x <= 5; x++) {
    const data = [0];
    if (!(x % 2 || y % 2)) data.push(0xe1, x === 2 ? 0 : 5, 0xe1, y === 2 ? 5 : 0);
    parts.push(255, 144, 0, 10, 0, (y - 1) * 5 + x - 1, 0, 0, 0, 14 + data.length, 0, 1, 255, 147, ...data);
  }
  return Buffer.from([...main, ...parts, 255, 217]);
}

it('extends edge samples and covers adjacent tiles from absolute grid positions', () => {
  const { data } = decodeJpx(oddOrigin());
  const expected = [];
  // Floor-divide by two, clamping the leading partial cell to sample 1.
  for (let y = 1; y <= 5; y++) for (let x = 1; x <= 5; x++)
    expected.push(128, x < 4 ? 255 : 0, y < 4 ? 0 : 255);
  expect(data).toEqual(Uint8Array.from(expected));
});

function boxedOddOrigin(bits: number) {
  const boxed = fixture('sycc420.jp2');
  const header = boxed.subarray(0, boxed.indexOf('jp2c') + 4);
  const raw = oddOrigin();
  for (const offset of [42, 45, 48]) raw[offset] = bits - 1;
  header.writeUInt32BE(5, header.indexOf('ihdr') + 4);
  header.writeUInt32BE(5, header.indexOf('ihdr') + 8);
  header[header.indexOf('ihdr') + 14] = bits - 1;
  header.writeUInt32BE(raw.length + 8, header.length - 8);
  return Buffer.concat([header, raw]);
}

it('applies sYCC only for enumerated JP2 colour space 18, clipping saturated RGB', () => {
  const bytes = boxedOddOrigin(8);
  const image = decodeJpx(bytes);
  expect([...image.data.slice(0, 3)]).toEqual([0, 176, 255]);
  expect([...image.data.slice(-3)]).toEqual([255, 81, 0]);
  bytes.writeUInt32BE(16, bytes.indexOf('colr') + 7);
  const raw = oddOrigin();
  expect(decodeJpx(bytes).data).toEqual(decodeJpx(raw).data);
  expect(Buffer.compare(extractCodestream(bytes), raw)).toBe(0);
});

it('keeps 12-bit sYCC until the matrix has been applied in source units', () => {
  const image = decodeJpx(boxedOddOrigin(12));
  // Y = 2048, Cb = +192 and Cr = -192 give (1779, 2119, 2388)
  // before scaling by 255/4095. The opposite corner flips both signs.
  expect([...image.data.slice(0, 3)]).toEqual([111, 132, 149]);
  expect([...image.data.slice(-3)]).toEqual([144, 123, 106]);
});

it('rejects a component with no sample anywhere in the image', () => {
  const raw = oddOrigin();
  raw[46] = 8; // [1,6) has no multiple of eight
  expect(() => decodeJpx(raw)).toThrow(/empty component grid/);
});

it('keeps JP2 colour metadata for extended-length and open-ended codestream boxes', () => {
  const b = fixture('sycc420.jp2');
  const start = b.indexOf('jp2c') - 4;
  const xl = Buffer.alloc(8);
  xl.writeUInt32BE(b.length - start + 8, 4);
  const expected = decodeJpx(b).data;
  b.writeUInt32BE(1, start);
  const extended = Buffer.concat([b.subarray(0, start + 8), xl, b.subarray(start + 8)]);
  expect(Buffer.compare(decodeJpx(extended).data, expected)).toBe(0);
  b.writeUInt32BE(0, start);
  expect(Buffer.compare(decodeJpx(b).data, expected)).toBe(0);
});

it('rejects invalid precision and mismatched MCT grids before reading packets', () => {
  const high = fixture('gray12.j2k');
  high[42] = 16;
  const mixed = fixture('sub422_cprl.j2k');
  mixed[mixed.indexOf(Buffer.from([255, 82])) + 8] = 1;
  for (const raw of [high, mixed]) {
    const work = new JpxWork();
    expect(() => decodeJpx(raw, undefined, { recover: true }, work)).toThrow(UnsupportedFeatureError);
    expect(work.packets).toBe(0);
  }
});

it('keeps JP2 colour boxes inside their parent, even in recovery mode', () => {
  const b = fixture('sycc420.jp2');
  const at = b.indexOf('colr') - 4;
  for (const length of [1, 7, 14, 16, 0xffffffff]) {
    b.writeUInt32BE(length, at);
    expect(() => decodeJpx(b, undefined, { recover: true })).toThrow(PdfParseError);
  }
});
