import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { PdfParseError } from '../src/errors.js';
import { decodeJpx, JpxWork } from '../src/jpx.js';
import { lossless_gray_j2k } from './helpers/jpx-fixtures.js';

function fixture(name: string) {
  return readFileSync(new URL(`./fixtures/jpx/ext_${name}`, import.meta.url));
}

function unsupported(bytes: Uint8Array, reason: RegExp) {
  for (const recover of [false, true]) {
    const work = new JpxWork();
    expect(() => decodeJpx(bytes, undefined, { recover }, work)).toThrow(
      expect.objectContaining({ name: 'UnsupportedFeatureError', message: expect.stringMatching(reason) }),
    );
    expect(work.packets).toBe(0);
  }
}

it.each([
  ['comp_overrides', /main.*COC.*component 0/],
  ['tile_overrides', /tile.*COD/],
  ['roi_53', /RGN.*component 0.*Maxshift 5/],
  ['roi_97', /RGN.*component 0.*Maxshift 6/],
] as const)('rejects ext_%s before reading any packets', (name, reason) => {
  unsupported(fixture(`${name}.j2k`), reason);
});

it('reaches at least 60 dB for all six styles together across three 9/7 layers', () => {
  const { data } = decodeJpx(fixture('cblk_all_97.j2k'));
  const rgba = fixture('cblk_all_97.pixels');
  expect(data).toHaveLength(61 * 47 * 3);
  let sum = 0;
  for (let i = 0; i < data.length; i++) sum += (data[i] - rgba[i + Math.floor(i / 3)]) ** 2;
  expect(10 * Math.log10(255 ** 2 * data.length / sum)).toBeGreaterThanOrEqual(60);
});

it('rejects a missing cleanup segmentation symbol even during recovery', () => {
  const bytes = Buffer.from(lossless_gray_j2k);
  bytes[bytes.indexOf(Buffer.from([0xff, 0x52])) + 12] = 0x20;
  expect(() => decodeJpx(bytes, undefined, { recover: true })).toThrow(/segmentation symbol/);
});

// Insert a single marker into an otherwise decodable one-tile file. The real
// override fixtures hit COD or COC before reaching the other cases.
function insert(marker: number, payload: readonly number[], tile: boolean) {
  const gray = Buffer.from(lossless_gray_j2k);
  const sot = gray.indexOf(Buffer.from([0xff, 0x90]));
  const pos = tile ? sot + 12 : sot;
  const bytes = Buffer.from([0xff, marker, 0, payload.length + 2, ...payload]);
  if (tile) gray.writeUInt32BE(gray.readUInt32BE(sot + 6) + bytes.length, sot + 6);
  return Buffer.concat([gray.subarray(0, pos), bytes, gray.subarray(pos)]);
}

it.each([
  [0x5d, [0, 0x40, 64, 72, 72, 80, 72, 72, 80, 72, 72, 80], false, /main.*QCC.*component 0/],
  [0x53, [0, 0, 3, 4, 4, 2, 1], true, /tile.*COC.*component 0/],
  [0x5d, [0, 0x40, 64, 72, 72, 80, 72, 72, 80, 72, 72, 80], true, /tile.*QCC.*component 0/],
  [0x52, [0, 0, 0, 1, 0, 2, 4, 4, 0, 1], true, /tile.*COD/],
  [0x5c, [0x40, 64, 72, 72, 80, 72, 72, 80, 72, 72, 80], true, /tile.*QCD/],
  [0x5e, [0, 0, 3], true, /tile.*RGN.*component 0.*Maxshift 3/],
] as const)('identifies the marker and scope of %s (%s, tile=%s)', (marker, payload, tile, reason) => {
  unsupported(insert(marker, payload, tile), reason);
});

it('rejects packed markers in the wrong header', () => {
  expect(() => decodeJpx(insert(0x60, [0], true))).toThrow(/PPM outside main/);
  expect(() => decodeJpx(insert(0x61, [0], false))).toThrow(/PPT outside tile/);
});

it.each([1, 3])('refuses unsupported QCD style %i', style => {
  const bytes = Buffer.from(lossless_gray_j2k);
  bytes[bytes.indexOf(Buffer.from([0xff, 0x5c])) + 4] = 0x40 | style;
  unsupported(bytes, /QCD.*style/);
});

it('distinguishes malformed component markers from unsupported features', () => {
  for (const bytes of [insert(0x5e, [0, 0], false), insert(0x53, [], true), insert(0x5d, [1, 0, 64], false)]) {
    expect(() => decodeJpx(bytes)).toThrow(PdfParseError);
  }
});

it.each([
  [4, 8, /Scod/i],
  [5, 5, /progression/i], [8, 2, /MCT/],
  [12, 0x40, /code-block.*0x40/], [12, 0x80, /code-block.*0x80/],
  [13, 2, /transform/],
] as const)('rejects unsupported COD byte %i value %i', (offset, value, reason) => {
  const bytes = Buffer.from(lossless_gray_j2k);
  bytes[bytes.indexOf(Buffer.from([0xff, 0x52])) + offset] = value;
  unsupported(bytes, reason);
});

it.each(['bypass', 'reset', 'termall', 'vsc', 'pterm', 'segsym', 'all'])(
  'decodes ext_cblk_%s_53 exactly', style => {
    const image = decodeJpx(fixture(`cblk_${style}_53.j2k`));
    // All seven OpenJPEG fixtures have byte-identical reference pixels.
    const rgba = fixture('cblk_pterm_53.pixels');
    expect(image).toMatchObject({ width: 61, height: 47, comps: 1 });
    expect(rgba).toHaveLength(61 * 47 * 4);
    expect(image.data).toEqual(new Uint8Array(rgba.filter((_, i) => i % 4 === 0)));
  },
);
