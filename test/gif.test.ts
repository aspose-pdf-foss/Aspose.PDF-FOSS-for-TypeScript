import { describe, expect, it } from 'vitest';
import { openGifFrames } from '../src/gif.js';
import { encodeGif } from '../src/gifencode.js';
import { decodeGif } from './helpers/decode-gif.js';
import { LoadLimits } from '../src/loadlimits.js';
import { PdfParseError, ResourceLimitError } from '../src/errors.js';
import type { RasterImage } from '../src/rasterimage.js';

const black = [0, 0, 0], red = [255, 0, 0], green = [0, 255, 0], blue = [0, 0, 255];
const palette = [...black, ...red, ...green, ...blue];
const defaults = LoadLimits.defaults;

function gif(width: number, height: number, ...blocks: number[][]): Uint8Array {
  return Uint8Array.from([...Buffer.from('GIF89a'), width, 0, height, 0, 0x81, 3, 0,
    ...palette, ...blocks.flat(), 0x3b]);
}

function control(disposal: number, transparent = -1): number[] {
  return [0x21, 0xf9, 4, disposal * 4 + Number(transparent >= 0), 0, 0, transparent & 255, 0];
}

function frame(left: number, top: number, width: number, height: number, pixels: number[],
    options: { palette?: number[]; interlaced?: boolean } = {}): number[] {
  // A clear before each literal keeps every code three bits. Split the payload into
  // single-byte sub-blocks so that codes cross both byte and block boundaries.
  const bits = pixels.flatMap(p => [4, p]).concat(5)
    .map(c => c.toString(2).padStart(3, '0').split('').reverse().join('')).join('');
  const blocks = bits.match(/.{1,8}/g)!.flatMap(b => [1, parseInt(b.split('').reverse().join(''), 2)]);
  const flags = (options.palette ? 0x81 : 0) | (options.interlaced ? 0x40 : 0);
  return [0x2c, left, 0, top, 0, width, 0, height, 0, flags, ...(options.palette ?? []), 2, ...blocks, 0];
}

function expectFrame(raster: RasterImage, width: number, height: number, pixels: number[][],
    alpha?: number[]): void {
  expect(raster).toMatchObject({ kind: 'rgb', width, height, samples: Uint8Array.from(pixels.flat()) });
  if (raster.kind !== 'rgb') throw new Error('expected RGB raster');
  expect(raster.alpha).toEqual(alpha ? Uint8Array.from(alpha) : undefined);
}

describe('GIF frames', () => {
  const animation = gif(3, 2,
    control(1, 0), frame(0, 0, 3, 2, [1, 0, 3, 0, 2, 0]),
    control(3, 0), [0x21, 0xfe, 2, 0x2c, 0x3b, 0],
    frame(1, 0, 2, 2, [1, 0, 0, 2], { palette: [...black, ...green, ...red, ...blue] }),
    control(2, 0), frame(0, 1, 2, 1, [1, 2]),
    frame(1, 1, 1, 1, [3]));

  it('draws transparent local-palette rectangles over the prior frame and restores it', () => {
    const reader = openGifFrames(animation, defaults);
    expect(reader.count).toBe(4);
    const first = reader.decode(0);
    expectFrame(reader.decode(1), 3, 2, [red, green, blue, black, green, red], [255, 255, 255, 0, 255, 255]);
    expectFrame(reader.decode(2), 3, 2, [red, black, blue, red, green, black], [255, 0, 255, 255, 255, 0]);
    expectFrame(first, 3, 2, [red, black, blue, black, green, black], [255, 0, 255, 0, 255, 0]);
  });

  it('replays unselected frames, clears just the disposed rectangle and can seek backwards', () => {
    const reader = openGifFrames(animation, defaults);
    expectFrame(reader.decode(3), 3, 2, [red, black, blue, black, blue, black], [255, 0, 255, 0, 255, 0]);
    expectFrame(reader.decode(0), 3, 2, [red, black, blue, black, green, black], [255, 0, 255, 0, 255, 0]);
  });

  it('yields between replayed predecessors, including a skipped corrupt frame', () => {
    const data = gif(2, 1, frame(0, 0, 1, 1, [1]), frame(0, 0, 1, 1, [2, 2]),
      frame(1, 0, 1, 1, [2]));
    const steps = openGifFrames(data, defaults).decodeSteps(2);
    expect(steps.next()).toEqual({ value: undefined, done: false });
    expect(steps.next()).toEqual({ value: undefined, done: false });
    const final = steps.next();
    expect(final.done).toBe(true);
    if (final.done) expectFrame(final.value, 2, 1, [red, green]);
  });

  it('uses the logical background color for opaque initial and disposed areas', () => {
    const reader = openGifFrames(gif(3, 1, control(2), frame(0, 0, 1, 1, [2]),
      frame(2, 0, 1, 1, [1])), defaults);
    expectFrame(reader.decode(0), 3, 1, [green, blue, blue]);
    expectFrame(reader.decode(1), 3, 1, [blue, blue, red]);
  });

  it('places all four interlace passes in top-down order in a GIF87a logical screen', () => {
    const data = gif(2, 11, frame(1, 1, 1, 9, [0, 1, 2, 3, 0, 1, 2, 3, 0], { interlaced: true }));
    data.set(Buffer.from('GIF87a'));
    const rows = [blue, black, red, blue, green, green, blue, black, black, red, blue];
    expectFrame(openGifFrames(data, defaults).decode(0), 2, 11, rows.flatMap(p => [blue, p]));
  });

  it('decodes an independent Windows Imaging Component GIF as dictionary codes grow', () => {
    // GifBitmapEncoder wrote an Indexed2 BitmapSource with each row repeating the four
    // specified colors one position later. WIC supplied only a local color table.
    const data = Buffer.from('R0lGODlhQAAgAHAAACwAAAAAQAAgAIEAAAD/AAAA/wAAAP8CekQ0hprX65iMFNqHWc17Xs99XSSW4QmmI4SuranCR/zW9O24uMzb/W7TjYI/YdECTBqJg6Xy6GM+pcOp1Vm5QrXNLdb7AVPFhrFZy00vv2e2hOyOt+FHNb0Wvyf1+eD8v2MH6NIneMOHyDGY6GFYSMj4GLZIOVEpGVIAADs=', 'base64');
    const colors = [black, red, green, blue];
    expectFrame(openGifFrames(data, defaults).decode(0), 64, 32,
      Array.from({ length: 64 * 32 }, (_, i) => colors[(i + Math.floor(i / 64)) % 4]));
  });

  it('checks logical-screen pixels before allocation', () => {
    expect(() => openGifFrames(animation, defaults.with({ maxImagePixels: 5 })).decode(0))
      .toThrow(expect.objectContaining({ limit: 'maxImagePixels', reached: 6 }));
  });

  it('bounds the input and full logical rasters even when each patch is a single pixel', () => {
    const data = gif(10, 10, frame(0, 0, 1, 1, [1]), frame(0, 1, 1, 1, [2]));
    expect(() => openGifFrames(data, defaults.with({ maxFileBytes: data.length - 1 })))
      .toThrow(ResourceLimitError);
    expect(() => openGifFrames(data, defaults.with({ maxDecodedStreamBytes: 299 })).decode(0))
      .toThrow(ResourceLimitError);
    const reader = openGifFrames(data, defaults.with({ maxTotalDecodedBytes: 599 }));
    reader.decode(0);
    expect(() => reader.decode(1)).toThrow(ResourceLimitError);
  });

  it('passes predecessor resource limits through successive decode calls', () => {
    const full = frame(0, 0, 3, 1, [1, 2, 3]);
    const data = gif(3, 1, full, full, full, full, full, frame(0, 0, 1, 1, [1]));
    const reader = openGifFrames(data, defaults.with({ maxTotalDecodedBytes: 13 }));
    // Four unselected full frames cost 12 bytes. The fifth fails at 15 on
    // every attempt, even if the caller now requests only the final 1px patch.
    const refused = expect.objectContaining({ limit: 'maxTotalDecodedBytes', reached: 15 });
    expect(() => reader.decode(4)).toThrow(refused);
    expect(() => reader.decode(5)).toThrow(refused);
  });

  it('writes a full end code at the final dictionary-width transition and reads older output', () => {
    const samples = Uint8Array.from({ length: 19 * 3 }, (_, i) => i % 12);
    const legacy = Buffer.from('R0lGODlhEwABAIEAAAABAgMEBQYHCAkKCywAAAAAEwABAAACBkQ0hprXUgA7', 'base64');
    expect(decodeGif(encodeGif(19, 1, samples)).rgb).toEqual(samples);
    const frame = openGifFrames(legacy, defaults).decode(0);
    expect(frame).toMatchObject({ kind: 'rgb', samples });
  });

  it('refuses truncated sub-blocks, bad dimensions, bad codes and output size mismatches', () => {
    const badCode = frame(0, 0, 1, 1, [1]);
    badCode[12] = 0x7c; // clear, undefined code 7
    for (const data of [animation.subarray(0, 40), gif(1, 1, frame(1, 0, 1, 1, [1])),
      gif(1, 1, badCode), gif(1, 1, frame(0, 0, 1, 1, [1, 1])),
      gif(2, 1, frame(0, 0, 2, 1, [1]))]) {
      expect(() => openGifFrames(data, defaults).decode(0)).toThrow(PdfParseError);
    }
  });
});
