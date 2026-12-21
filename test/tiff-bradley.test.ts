import { expect, it, vi } from 'vitest';
import {
  binarizeBradley, Document, encodeTiff, LoadLimits, PageFormat, ResourceLimitError,
  tiffPageCount, UnsupportedFeatureError, type RasterBackend,
} from '../src/index.js';
import { decodeTiff } from '../src/tiff.js';

function gray(width: number, values: number[]) {
  return { kind: 'gray' as const, width, height: values.length / width, samples: Uint8Array.from(values) };
}

function blackPixels(bytes: Uint8Array, page = 0) {
  const frame = decodeTiff(bytes, page);
  if (frame.kind !== 'gray' || frame.bpc !== 1) throw new Error('Expected bilevel TIFF');
  const { width, height, samples } = frame;
  return Array.from({ length: width * height }, (_, i) => {
    const x = i % width, row = Math.floor(i / width) * Math.ceil(width / 8);
    return (samples[row + (x >> 3)] & (128 >> (x & 7))) === 0;
  });
}

// Deliberately rescan each clipped square independently of the rolling sums.
it.each([[13, 7, 2], [7, 13, 5], [1, 11, 11], [17, 1, 8], [41, 5, undefined]] as const)(
  'matches local means at every edge of %ix%i with window %s', (width, height, windowSize) => {
    const values = Array.from({ length: width * height }, (_, i) => (i * 73 + i * i) % 256);
    const radius = Math.floor((windowSize ?? 5) / 2);
    const expected = values.map((value, i) => {
      const x = i % width, y = Math.floor(i / width);
      let sum = 0, count = 0;
      for (let j = Math.max(0, y - radius); j <= Math.min(height - 1, y + radius); j++)
        for (let k = Math.max(0, x - radius); k <= Math.min(width - 1, x + radius); k++) {
          sum += values[j * width + k];
          count++;
        }
      return value * count * 100 <= sum * 85;
    });
    const input = encodeTiff([gray(width, values)]);
    expect(blackPixels(binarizeBradley(input, { windowSize }))).toEqual(expected);
  });

it('keeps ties black, rounds to percent and handles constant images at both endpoints', () => {
  const input = encodeTiff([gray(1, [0]), gray(3, [150, 150, 150]), gray(1, [255])]);
  for (const threshold of [0, 0.15, 1]) {
    const out = binarizeBradley(input, { threshold });
    expect(tiffPageCount(out)).toBe(3);
    expect(blackPixels(out)).toEqual([true]);
    expect(blackPixels(out, 1)).toEqual(Array(3).fill(threshold === 0));
    expect(blackPixels(out, 2)).toEqual([threshold === 0]);
  }
  const pair = encodeTiff([gray(2, [85, 115])]);
  expect(blackPixels(binarizeBradley(pair, { threshold: 0.154 }))).toEqual([true, false]);
  expect(blackPixels(binarizeBradley(pair, { threshold: 0.155 }))).toEqual([false, false]);
});

it('reads packed palette, straight alpha and fax frames in order and writes G4', () => {
  const input = encodeTiff([
    { kind: 'indexed', width: 3, height: 2, bpc: 4, palette: Uint8Array.of(255, 0, 0, 0, 255, 0),
      samples: Uint8Array.of(0, 1, 1, 1, 1, 0) },
    { kind: 'rgba', width: 2, height: 1, samples: Uint8Array.of(0, 0, 0, 0, 0, 0, 0, 255) },
  ], { compression: 'lzw' });
  const result = binarizeBradley(input, { compression: 'g4' });
  expect(blackPixels(result)).toEqual([true, false, false, false, false, true]);
  expect(blackPixels(result, 1)).toEqual([false, true]);
  expect(blackPixels(binarizeBradley(result))).toEqual(blackPixels(result));
});

it('handles uneven lighting through both render paths and leaves global thresholding intact', async () => {
  const row = [80, 40, 80, 80, 140, 220, 160, 220, 220];
  const data = Uint8Array.from(row.flatMap(v => [v, v, v, 255]));
  const backend: RasterBackend = ({ width, height }) => ({ width, height, stride: width * 4, data });
  const doc = Document.New();
  const { page } = doc.AddPage(PageFormat.custom(9, 1));
  const options = { mode: 'bilevel', format: 'tiff', backend } as const;
  const local = { ...options, bradley: {} };
  const expected = binarizeBradley(encodeTiff([gray(9, row)]));
  expect(blackPixels(expected)).toEqual([false, true, false, true, false, false, true, false, false]);
  expect(page.ToImage(local)).toEqual(expected);
  expect(await doc.ToTiffAsync(local)).toEqual(expected);
  expect(page.ToImage(options)).toEqual(page.ToImage({ ...options, threshold: 128, dither: 'none' }));
  expect(blackPixels(page.ToImage(options))).toEqual(row.map(v => v < 128));
});

it('snapshots the local threshold before progress callbacks can alter later pages', async () => {
  const doc = Document.New();
  for (const width of [3, 5]) doc.AddPage(PageFormat.custom(width, 1));
  const bradley = { threshold: 0 };
  const out = await doc.ToTiffAsync({
    mode: 'bilevel', bradley, onProgress() { bradley.threshold = 1; },
  });
  expect(bradley.threshold).toBe(1);
  expect(blackPixels(out)).toEqual(Array(3).fill(true));
  expect(blackPixels(out, 1)).toEqual(Array(5).fill(true));
});

it('rejects invalid parameters, incompatible modes and ambiguous cutoffs before rendering', () => {
  const { page } = Document.New().AddPage(PageFormat.custom(3, 2));
  const backend = vi.fn(() => { throw new Error('unexpected render'); });
  const opts = { format: 'tiff', mode: 'bilevel', backend, bradley: {} } as const;
  for (const bradley of [null, true, { threshold: NaN }, { threshold: 1.01 }, { threshold: -0.01 },
    { windowSize: 1 }, { windowSize: 2.5 }, { windowSize: 4 }]) {
    expect(() => page.ToImage({ ...opts, bradley: bradley as {} })).toThrow(/bradley/i);
  }
  for (const change of [{ mode: 'gray' }, { format: 'png' }, { threshold: 128 }, { dither: 'floyd-steinberg' }] as const)
    expect(() => page.ToImage({ ...opts, ...change })).toThrow(UnsupportedFeatureError);
  expect(backend).not.toHaveBeenCalled();
});

it('bounds input bytes, each frame, the batch and explicitly sized canvases', () => {
  const frame = gray(3, [1, 2, 3]);
  const input = encodeTiff([frame, frame]);
  for (const limit of [{ maxFileBytes: input.length - 1 }, { maxImagePixels: 2 }, { maxCanvasPixels: 5 }])
    expect(() => binarizeBradley(input, { limits: LoadLimits.defaults.with(limit) })).toThrow(ResourceLimitError);
  expect(() => binarizeBradley(input, { windowSize: 4 })).toThrow(/windowSize/);
  const doc = Document.New();
  doc.AddPage(PageFormat.custom(3, 1));
  const limited = Document.Open(doc.Save(), { limits: LoadLimits.defaults.with({ maxCanvasPixels: 2 }) });
  expect(() => limited.ToTiff({ width: 3, height: 1, mode: 'bilevel', bradley: {} })).toThrow(ResourceLimitError);
});
