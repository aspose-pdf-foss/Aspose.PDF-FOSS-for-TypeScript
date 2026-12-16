import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { decodeJpx, parseCodestream } from '../src/jpx.js';
import { decodeTier2 } from '../src/jpxt2.js';

const marker = (code: number, ...payload: number[]) => Buffer.from([255, code, 0, payload.length + 2, ...payload]);
const quant = [64, 72, 72, 80, 72, 72, 80];

it('uses the tile Maxshift across the full byte range without wrapping at 32 bits', () => {
  const b = readFileSync(new URL('./fixtures/jpx/ext_roi_53.j2k', import.meta.url));
  const original = decodeJpx(b).data;
  const sot = b.indexOf(Buffer.from([255, 0x90]));
  b[b.indexOf(Buffer.from([255, 0x5e])) + 6] = 0;
  const rgn = marker(0x5e, 0, 0, 255);
  b.writeUInt32BE(b.readUInt32BE(sot + 6) + rgn.length, sot + 6);
  // Every coefficient belongs to the ROI here. Extra low planes are zero.
  const bytes = Buffer.concat([b.subarray(0, sot + 12), rgn, b.subarray(sot + 12)]);
  expect(Buffer.compare(decodeJpx(bytes).data, original)).toBe(0);
});

it('uses the component block switches in both packet and codeword decoding', () => {
  const b = readFileSync(new URL('./fixtures/jpx/ext_cblk_all_53.j2k', import.meta.url));
  const original = decodeJpx(b).data;
  const cod = b.indexOf(Buffer.from([255, 0x52]));
  const end = cod + 2 + b.readUInt16BE(cod + 2);
  const coc = marker(0x53, 0, b[cod + 4] & 1, ...b.subarray(cod + 9, end));
  b[cod + 12] = 0;
  const bytes = Buffer.concat([b.subarray(0, end), coc, b.subarray(end)]);
  expect(Buffer.compare(decodeJpx(bytes).data, original)).toBe(0);
});

// Four tiles, three components, two layers. Disable MCT so channel
// comparisons isolate the effect of a single component's quantization.
function stream(main: Buffer[], first: Buffer[]) {
  const b = readFileSync(new URL('./fixtures/jpx/ext_sop_eph.j2k', import.meta.url));
  b[b.indexOf(Buffer.from([255, 0x52])) + 8] = 0;
  const sot = b.indexOf(Buffer.from([255, 0x90]));
  b.writeUInt32BE(b.readUInt32BE(sot + 6) + Buffer.concat(first).length, sot + 6);
  return Buffer.concat([b.subarray(0, sot), ...main, b.subarray(sot, sot + 12), ...first, b.subarray(sot + 12)]);
}

it('resolves coding, quantization and Maxshift independently by tile and component', () => {
  const main = [
    marker(0x53, 1, 0, 1, 3, 3, 4, 1), marker(0x5d, 1, 0x60, ...quant),
    marker(0x5e, 1, 0, 5), marker(0x5e, 2, 0, 6),
  ];
  const tile = [
    marker(0x52, 0, 1, 0, 3, 0, 2, 4, 4, 2, 1), marker(0x5c, 0x80, ...quant),
    marker(0x53, 2, 1, 0, 2, 2, 1, 1, 0x55), marker(0x5d, 2, 0x20, 64),
    marker(0x5e, 1, 0, 0), marker(0x5e, 0, 0, 3),
  ];
  const [a, b] = parseCodestream(stream(main, tile)).tiles;
  expect(a.cod).toMatchObject({ sop: false, eph: false, layers: 3, progression: 1 });
  expect(b.cod).toMatchObject({ sop: true, eph: true, layers: 2, progression: 0 });
  const values = (t: typeof a) => t.params.map(({ coding, quant, roiShift }) =>
    [coding.levels, coding.cbW, coding.codeBlockStyle, quant.guardBits, roiShift]);
  expect(values(a)).toEqual([[2, 64, 2, 4, 3], [2, 64, 2, 4, 0], [0, 16, 1, 1, 6]]);
  expect(a.params[2].coding.precincts).toEqual([{ width: 32, height: 32 }]);
  expect(values(b)).toEqual([[2, 16, 0, 2, 0], [1, 32, 4, 3, 5], [2, 16, 0, 2, 6]]);
});

it('applies QCC only to the selected channel and tile, even when a main QCC is present', () => {
  const before = decodeJpx(stream([], [])).data;
  const after = decodeJpx(stream([marker(0x5d, 1, 0x40, ...quant)], [marker(0x5d, 1, 0x60, ...quant)])).data;
  let changed = 0;
  for (let i = 0; i < before.length; i++) {
    if (before[i] === after[i]) continue;
    expect(i % 3).toBe(1);
    expect(Math.floor(i / 3) % 61).toBeLessThan(32);
    expect(Math.floor(i / (3 * 61))).toBeLessThan(32);
    changed++;
  }
  expect(changed).toBeGreaterThan(0);
});

it('uses component resolution counts and tile layers for packet traversal', () => {
  const cs = parseCodestream(stream([], [
    marker(0x52, 0, 0, 0, 1, 0, 2, 2, 2, 0, 1),
    marker(0x53, 1, 0, 0, 2, 2, 0, 1),
  ]));
  const tile = cs.tiles[0];
  tile.parts[0].data = new Uint8Array(7); // 3 + 1 + 3 empty packets
  expect(decodeTier2(cs, tile).components.map(r => r.length)).toEqual([3, 1, 3]);
});

it('rejects repeated component parameters within a header and mixed wavelets with MCT', () => {
  const roi = marker(0x5e, 1, 0, 5);
  expect(() => parseCodestream(stream([roi, roi], []))).toThrow(/duplicate.*RGN/);
  const cod = marker(0x52, 6, 0, 0, 2, 1, 2, 2, 2, 0, 1);
  expect(() => decodeJpx(stream([], [cod, marker(0x53, 1, 0, 2, 2, 2, 0, 0)]))).toThrow(/MCT/);
});
