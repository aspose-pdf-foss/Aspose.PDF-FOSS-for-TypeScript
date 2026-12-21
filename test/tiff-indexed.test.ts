import { describe, expect, it } from 'vitest';
import { encodeTiff, tiffPageCount, type TiffFrame } from '../src/index.js';
import { decodeTiff } from '../src/tiff.js';

const palette = Uint8Array.of(0, 0, 0, 255, 128, 1, 9, 20, 33);
const frame = {
  kind: 'indexed', width: 3, height: 2, bpc: 4, palette,
  samples: Uint8Array.of(1, 2, 1, 2, 0, 1),
} as const satisfies TiffFrame;

describe('indexed TIFF frames', () => {
  it('packs high nibble first and pads each odd-width row and short color plane with zero', () => {
    const bytes = encodeTiff([frame], { compression: 'none' });
    const v = new DataView(bytes.buffer, bytes.byteOffset);
    const ifd = v.getUint32(4, true);
    const fields = new Map<number, number>();
    for (let i = 0; i < v.getUint16(ifd, true); i++) {
      const entry = ifd + 2 + i * 12;
      fields.set(v.getUint16(entry, true), entry);
    }
    const value = (tag: number) => v.getUint32(fields.get(tag)! + 8, true);
    const start = value(273);
    expect(value(279)).toBe(4);
    expect([...bytes.slice(start, start + 4)]).toEqual([0x12, 0x10, 0x20, 0x10]);
    const map = fields.get(320)!;
    expect([v.getUint16(map + 2, true), v.getUint32(map + 4, true)]).toEqual([3, 48]);
    const plane = (n: number) => Array.from({ length: 16 }, (_, i) =>
      v.getUint16(value(320) + n * 32 + i * 2, true));
    const pad = new Array(13).fill(0);
    expect(plane(0)).toEqual([0, 65535, 9 * 257, ...pad]);
    expect(plane(1)).toEqual([0, 0x8080, 20 * 257, ...pad]);
    expect(plane(2)).toEqual([0, 257, 33 * 257, ...pad]);
    expect([...frame.samples]).toEqual([1, 2, 1, 2, 0, 1]);
  });

  it('mixes indexed and direct frames with default Deflate and single-pixel rows', () => {
    const frames: TiffFrame[] = [
      { ...frame, width: 1, samples: Uint8Array.of(2, 1) },
      { kind: 'gray', width: 1, height: 1, samples: Uint8Array.of(73) },
      { ...frame, bpc: 8, palette: Uint8Array.of(11, 22, 33), samples: new Uint8Array(6) },
    ];
    const bytes = encodeTiff(frames);
    expect(bytes).toEqual(encodeTiff(frames, { compression: 'deflate' }));
    expect(tiffPageCount(bytes)).toBe(3);
    const first = decodeTiff(bytes, 0);
    if (first.kind !== 'indexed') throw new Error('Expected indexed frame');
    expect([...first.samples]).toEqual([0x20, 0x10]);
    expect(decodeTiff(bytes, 1)).toMatchObject({ kind: 'gray', samples: Uint8Array.of(73) });
    const last = decodeTiff(bytes, 2);
    if (last.kind !== 'indexed') throw new Error('Expected indexed frame');
    expect(last.palette.length).toBe(768);
    expect([...last.palette.slice(0, 6)]).toEqual([11, 22, 33, 0, 0, 0]);
  });

  it('uses the entire last byte of even-width rows and respects input view offsets', () => {
    const samples = Uint8Array.of(99, 2, 1, 0, 2, 99).subarray(1, 5);
    const file = encodeTiff([{ ...frame, width: 2, samples }]);
    const decoded = decodeTiff(file);
    if (decoded.kind !== 'indexed') throw new Error('Expected indexed frame');
    expect([...decoded.samples]).toEqual([0x21, 0x02]);
  });

  it('rejects invalid depths, palettes, counts and indices against the supplied colors', () => {
    const write = (change: Record<string, unknown>) => () => encodeTiff([frame, { ...frame, ...change }]);
    for (const bpc of [undefined, 1, 5, '4']) expect(write({ bpc })).toThrow(/frame 1.*bpc/);
    for (const colors of [undefined, [0, 0, 0], new Uint8Array(0), new Uint8Array(4), new Uint8Array(51)])
      expect(write({ palette: colors })).toThrow(/frame 1.*palette/);
    expect(write({ bpc: 8, palette: new Uint8Array(771) })).toThrow(/frame 1.*palette/);
    expect(write({ samples: new Uint8Array(4) })).toThrow(/frame 1.*6 samples/);
    expect(write({ samples: [0, 0, 0, 0, 0, 0] })).toThrow(/frame 1.*Uint8Array/);
    expect(write({ samples: Uint8Array.of(0, 0, 0, 0, 0, 3) })).toThrow(/frame 1.*index 3.*pixel 5/);
    expect(write({ bpc: 8, samples: Uint8Array.of(255, 0, 0, 0, 0, 0) })).toThrow(/frame 1.*index 255/);
    expect(write({ palette: new Uint8Array(48), samples: new Uint8Array(6).fill(16) })).toThrow(/frame 1.*index 16/);
  });

  it.each(['g3', 'g4'] as const)('rejects %s even with only black and white palette entries', compression => {
    const samples = Uint8Array.of(0);
    expect(() => encodeTiff([
      { width: 1, height: 1, kind: 'bilevel', samples },
      { ...frame, width: 1, height: 1, samples, palette: Uint8Array.of(0, 0, 0, 255, 255, 255) },
    ], { compression })).toThrow(/bilevel.*frame 1.*indexed/);
  });
});
