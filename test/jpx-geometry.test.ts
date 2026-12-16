import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { PdfParseError, UnsupportedFeatureError } from '../src/errors.js';
import { decodeJpx, JpxWork, parseCodestream } from '../src/jpx.js';
import { decodeTier2 } from '../src/jpxt2.js';
import { resolutionGrid, visitPackets } from '../src/jpxgrid.js';
import { lossless_gray_j2k } from './helpers/jpx-fixtures.js';

function fixture(name: string) {
  return readFileSync(new URL(`./fixtures/jpx/ext_${name}`, import.meta.url));
}

// All four lossless inputs encode the same RGB pattern.
const exact = fixture('offsets_53.pixels').filter((_, i) => i % 4 !== 3);
it.each(['offsets_53', 'prog_rpcl', 'prog_pcrl', 'prog_cprl'])(
  'decodes every RGB sample of ext_%s', name => {
    const bytes = fixture(`${name}.j2k`);
    const work = new JpxWork();
    const image = decodeJpx(bytes, undefined, {}, work);
    expect(image).toMatchObject({ width: 61, height: 47, comps: 3 });
    expect(Buffer.compare(image.data, exact)).toBe(0);
    // Nine tiles × four resolutions × three components, or seven precincts
    // (1+1+1+4) × three components × three layers.
    expect(work.packets).toBe(name === 'offsets_53' ? 108 : 63);
    expect(work.markerBytes + work.packetBytes).toBe(bytes.length - 2);
  },
);

it('meets the 60 dB gate for the irreversible transform with odd tile origins', () => {
  const { data } = decodeJpx(fixture('offsets_97.j2k'));
  const rgb = fixture('offsets_97.pixels').filter((_, i) => i % 4 !== 3);
  expect(data).toHaveLength(61 * 47 * 3);
  const error = data.reduce((sum, v, i) => sum + (v - rgb[i]) ** 2, 0);
  expect(10 * Math.log10(255 ** 2 * data.length / error)).toBeGreaterThanOrEqual(60);
});

it('places clipped tiles by Isot even when they arrive in a different order', () => {
  const bytes = fixture('offsets_53.j2k');
  const a = bytes.indexOf(Buffer.from([0xff, 0x90]));
  const b = a + bytes.readUInt32BE(a + 6), c = b + bytes.readUInt32BE(b + 6);
  const swapped = Buffer.concat([bytes.subarray(0, a), bytes.subarray(b, c), bytes.subarray(a, b), bytes.subarray(c)]);
  expect(Buffer.compare(decodeJpx(swapped).data, exact)).toBe(0);
  expect(() => decodeJpx(bytes.subarray(0, b), undefined, { recover: true })).toThrow(PdfParseError);
  bytes.writeUInt16BE(0, b + 4);
  expect(() => decodeJpx(bytes)).toThrow(/duplicate tile/);
  bytes.writeUInt16BE(9, b + 4);
  expect(() => decodeJpx(bytes)).toThrow(/tile index/);
});

it('reads precincts on the sampled component grids before color reconstruction', () => {
  const bytes = fixture('sub422_cprl.j2k');
  const cs = parseCodestream(bytes);
  const work = new JpxWork();
  const { components } = decodeTier2(cs, cs.tiles[0], work);
  expect(components.map(res => res.map(r => [r.x1, r.y1]))).toEqual([
    [[16, 12], [31, 24], [61, 47]],
    [[8, 12], [16, 24], [31, 47]],
    [[8, 12], [16, 24], [31, 47]],
  ]);
  expect(work.packets).toBe(35);
  expect(work.packetBytes).toBe(cs.tiles[0].parts[0].data.length);
  expect(() => decodeJpx(bytes)).toThrow(UnsupportedFeatureError);
});

it('skips empty resolutions and bands on a one-pixel odd edge', () => {
  const bytes = Buffer.from(lossless_gray_j2k);
  for (const offset of [8, 12, 24, 28]) bytes.writeUInt32BE(2, offset);
  for (const offset of [16, 20]) bytes.writeUInt32BE(1, offset);
  const sot = bytes.indexOf(Buffer.from([0xff, 0x90]));
  bytes.writeUInt32BE(15, sot + 6);
  bytes[sot + 14] = 0; // just one empty packet, no lower resolutions
  const work = new JpxWork();
  expect(decodeJpx(bytes.subarray(0, sot + 15), undefined, {}, work).data).toEqual(Uint8Array.of(128));
  expect(work.packets).toBe(1);
  // The only nonempty intersection is HH. Its one code-block starts
  // immediately after the packet-present bit, with no preceding tag trees.
  bytes.writeUInt32BE(16, sot + 6);
  bytes.set([0xe1, 0x42], sot + 14);
  const cs = parseCodestream(bytes.subarray(0, sot + 16));
  const [res] = decodeTier2(cs, cs.tiles[0]).components;
  expect(res.map(r => r.count)).toEqual([0, 0, 0, 1]);
  expect(res[3].subbands.map(sb => sb.blocks.length)).toEqual([0, 0, 1]);
});

it('orders precincts by reference position when component sample spacing differs', () => {
  const cs = parseCodestream(fixture('sub422_cprl.j2k'));
  const tile = { ...cs.tiles[0], x0: 3, x1: 35, y1: 1 };
  const cod = { ...cs.cod, levels: 0, progression: 3 as const };
  const components = cs.comps.map((comp, i) => [resolutionGrid(tile, comp, i, cod, 0)]);
  const order: string[] = [];
  visitPackets(tile, cod, components, (r, p) => order.push(`${r.component}.${p}`));
  // x=3 at the clipped left edge, x=16 on the full grid, x=32 on both.
  expect(order).toEqual(['0.0', '1.0', '2.0', '0.1', '0.2', '1.1', '2.1']);
});

it('interleaves resolutions within a component for CPRL', () => {
  const cs = parseCodestream(fixture('prog_cprl.j2k'));
  const tile = { ...cs.tiles[0], x0: 3, x1: 41, y1: 1 };
  const cod = { ...cs.cod, layers: 1, levels: 1 };
  const resolutions = [0, 1].map(level => resolutionGrid(tile, cs.comps[0], 0, cod, level));
  const order: string[] = [];
  visitPackets(tile, cod, [resolutions], (r, p) => order.push(`${r.level}.${p}`));
  // Both start at the clipped origin, then only the finer level at x=16,
  // then both again at x=32, with the coarser level first.
  expect(order).toEqual(['0.0', '1.0', '1.1', '0.1', '1.2']);
});

it('keeps unreferenced blocks out of the coefficient pass for a sparse precinct', () => {
  const cs = parseCodestream(lossless_gray_j2k);
  const tile = { ...cs.tiles[0], x1: 1024, y1: 1024,
    parts: [{ ...cs.tiles[0].parts[0], data: Uint8Array.of(0x80) }] };
  // A single zero at the inclusion tree root excludes every leaf.
  Object.assign(cs.cod, { levels: 0, cbW: 4, cbH: 4 });
  const [res] = decodeTier2(cs, tile).components;
  expect(res[0].subbands[0].blocks.length).toBe(0);
});

it.each([[24, 0], [28, 0], [32, 6], [36, 4], [24, 3], [28, 2]])(
  'rejects a tile grid that misses the image origin (SIZ byte %i = %i)', (offset, value) => {
    const bytes = fixture('offsets_53.j2k');
    bytes.writeUInt32BE(value, offset);
    expect(() => parseCodestream(bytes)).toThrow(/invalid tile grid/);
  },
);

it('validates precinct exponents and counts packets before allocating precincts', () => {
  const bytes = fixture('prog_rpcl.j2k');
  const cod = bytes.indexOf(Buffer.from([0xff, 0x52]));
  bytes[cod + 17] = 0x40; // detail precinct cannot be one sample wide
  expect(() => decodeJpx(bytes)).toThrow(PdfParseError);
  bytes[cod + 17] = 0x11; // 31 × 24 precincts at full resolution
  const work = new JpxWork();
  expect(() => decodeJpx(bytes, undefined, {}, work)).toThrow(/short tile/);
  expect(work.packets).toBe(0);
  bytes.writeUInt16BE(15, cod + 2);
  expect(() => parseCodestream(bytes)).toThrow(/precinct/);
});

it.each([
  ['poc', 24], ['ppm', 72], ['ppt', 72], ['sop_eph', 72], ['tileparts', 36],
] as const)('decodes every packet and RGB sample of ext_%s', (name, count) => {
  const bytes = fixture(`${name}.j2k`);
  const work = new JpxWork();
  const image = decodeJpx(bytes, undefined, {}, work);
  expect(Buffer.compare(image.data, exact)).toBe(0);
  expect(work.packets).toBe(count);
  expect(work.markerBytes + work.packetBytes).toBe(bytes.length - 2);
});
