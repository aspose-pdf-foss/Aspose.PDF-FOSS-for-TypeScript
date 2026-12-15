import { inflateSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import {
  composeImages, LoadLimits, PdfParseError, ResourceLimitError, UnsupportedFeatureError,
} from '../src/index.js';
import { buildBmp } from './helpers/build-bmp.js';
import { buildPng, buildPngPaletteTrns } from './helpers/build-embed-images.js';
import { encodeBaselineJpeg } from './helpers/build-jpeg.js';
import { baseTags, buildTiff } from './helpers/build-tiff.js';
import { decodePng } from './helpers/decode-png.js';

const red = [255, 0, 0, 127], green = [0, 255, 0, 255], blue = [0, 0, 255, 255];
const clear = [0, 0, 0, 0], white = [255, 255, 255, 255];
const wide = buildPng(2, 1, 6, [...red, ...green]);
const tall = buildBmp({ width: 1, height: 2, bpp: 24, rows: [[255, 0, 0], [255, 255, 255]] });

// Independent reader for these tiny, single-strip RGBA fixtures. Follow the
// actual IFD links and inflate each strip without the library's TIFF decoder.
function readFrames(bytes: Uint8Array) {
  const file = Buffer.from(bytes);
  expect(file.readUInt32LE(0)).toBe(0x002a4949);
  const frames = [];
  const seen = new Set<number>();
  let at = file.readUInt32LE(4);
  while (at) {
    expect(seen.has(at)).toBe(false);
    seen.add(at);
    const count = file.readUInt16LE(at);
    at += 2;
    const tags = new Map<number, number>();
    for (let i = 0; i < count; i++, at += 12)
      tags.set(file.readUInt16LE(at), file.readUInt32LE(at + 8));
    expect([tags.get(259), tags.get(262), tags.get(277), tags.get(338)]).toEqual([8, 2, 4, 2]);
    const start = tags.get(273)!;
    const pixels = inflateSync(file.subarray(start, start + tags.get(279)!));
    frames.push([tags.get(256), tags.get(257), [...pixels]]);
    at = file.readUInt32LE(at);
  }
  return frames;
}

describe('composeImages', () => {
  it('aligns a horizontal strip at the top and preserves straight alpha and repeats', () => {
    const png = decodePng(composeImages([wide, tall, wide], { mode: 'horizontal' }));
    expect([png.width, png.height]).toEqual([5, 2]);
    expect([...png.data]).toEqual([red, green, blue, red, green, clear, clear, white, clear, clear].flat());
  });

  it('aligns a vertical strip at the left with transparent padding', () => {
    const png = decodePng(composeImages([tall, wide], { mode: 'vertical' }));
    expect([png.width, png.height]).toEqual([2, 3]);
    expect([...png.data]).toEqual([blue, clear, white, clear, red, green].flat());
  });

  it('keeps one native-sized TIFF frame per input in order, without strip padding', () => {
    const bytes = composeImages([wide, tall, wide], { mode: 'tiff' });
    expect(readFrames(bytes)).toEqual([
      [2, 1, [...red, ...green]], [1, 2, [...blue, ...white]], [2, 1, [...red, ...green]],
    ]);
  });

  it('reads the first TIFF frame with byte-padded rows, a grayscale JPEG and a GIF', () => {
    const tiff = buildTiff({ le: false, pages: [
      { tags: baseTags(1, 2, 1), blocks: [Uint8Array.of(128, 0)] },
      { tags: baseTags(1, 1, 1), blocks: [Uint8Array.of(0)] },
    ] });
    const jpeg = encodeBaselineJpeg({ width: 1, height: 1, comps: 1, pixels: [80] });
    const gif = Buffer.from('R0lGODlhAQABAIAAAAAAAP///ywAAAAAAQABAAACAkQBADs=', 'base64');
    const png = decodePng(composeImages([tiff, jpeg, gif], { mode: 'vertical' }));
    const black = [0, 0, 0, 255];
    expect([...png.data]).toEqual([white, black, [80, 80, 80, 255], black].flat());
  });

  it('keeps palette transparency, including the implicit opaque tail', () => {
    const png = decodePng(composeImages([buildPngPaletteTrns().png], { mode: 'horizontal' }));
    expect([...png.data]).toEqual([255, 0, 0, 0, 0, 255, 0, 128, ...blue]);
  });

  it('distinguishes grayscale alpha from grayscale and RGB color keys', () => {
    const png = decodePng(composeImages([
      buildPng(1, 1, 4, [90, 12]),
      buildPng(1, 1, 0, [90], { trns: [0, 90] }),
      buildPng(2, 1, 2, [1, 2, 3, 1, 2, 4], { trns: [0, 1, 0, 2, 0, 3] }),
    ], { mode: 'horizontal' }));
    expect([...png.data]).toEqual([90, 90, 90, 12, 90, 90, 90, 0, 1, 2, 3, 0, 1, 2, 4, 255]);
  });

  it('uses the payload of a PNG-wrapped BMP only when the dimensions agree', () => {
    const wrapped = (width: number) => buildBmp({
      width, height: 1, bpp: 32, compression: 5, rows: [], rawPixels: wide,
    });
    expect([...decodePng(composeImages([wrapped(2)], { mode: 'vertical' })).data]).toEqual([...red, ...green]);
    expect(() => composeImages([wrapped(1)], { mode: 'tiff' })).toThrow(PdfParseError);
  });

  it('refuses truncated Adam7 passes instead of inventing transparent pixels', () => {
    const truncated = buildPng(1, 1, 6, []);
    truncated[28] = 1; // IHDR interlace
    expect(() => composeImages([truncated], { mode: 'horizontal' })).toThrow(PdfParseError);
  });

  it.each(['horizontal', 'vertical', 'tiff'] as const)('bounds the full %s output before decoding', mode => {
    const pixels = mode === 'tiff' ? 4 : 6;
    const limits = LoadLimits.defaults.with({ maxImagePixels: 2, maxCanvasPixels: pixels });
    expect(composeImages([wide, tall], { mode, limits }).length).toBeGreaterThan(0);
    // IHDR only. Attempting to inflate this before checking the layout would fail differently.
    expect(() => composeImages([wide.subarray(0, 33), tall], {
      mode, limits: limits.with({ maxCanvasPixels: pixels - 1 }),
    })).toThrow(expect.objectContaining({ limit: 'maxCanvasPixels', reached: pixels }));
  });

  it('checks individual inputs and propagates decoder limits', () => {
    const limits = LoadLimits.defaults.with({ maxImagePixels: 1 });
    expect(() => composeImages([wide], { mode: 'tiff', limits })).toThrow(/maxImagePixels/);
    expect(() => composeImages([wide], {
      mode: 'vertical', limits: LoadLimits.defaults.with({ maxDecodedStreamBytes: 8 }),
    })).toThrow(ResourceLimitError);
  });

  it('refuses empty batches, invalid modes, unknown inputs and incomplete scanlines', () => {
    expect(() => composeImages([], { mode: 'vertical' })).toThrow(RangeError);
    // @ts-expect-error Invalid mode from a JavaScript caller.
    expect(() => composeImages([wide], { mode: 'grid' })).toThrow(TypeError);
    expect(() => composeImages([tall, Uint8Array.of(0)], { mode: 'tiff' })).toThrow(UnsupportedFeatureError);
    expect(() => composeImages([buildPng(2, 1, 6, red)], { mode: 'vertical' })).toThrow(PdfParseError);
  });
});
