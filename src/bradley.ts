import { luma } from './colorrule.js';
import { cmykToRgb } from './colorspace.js';
import { UnsupportedFeatureError } from './errors.js';
import { LoadLimits } from './loadlimits.js';
import type { RasterImage } from './rasterimage.js';
import { openTiffFrames, packedStride } from './tiff.js';
import { encodeTiff, type TiffEncodeOptions, type TiffFrame } from './tiffencode.js';

export interface BradleyOptions {
  /** Fraction below the local mean, 0..1, rounded to the nearest percent.
   *  Default 0.15. A sample equal to the resulting cutoff becomes black. */
  threshold?: number;
  /** Integer from 2 through max(2, width, height). Default max(2, floor(width / 8)).
   *  The square extends floor(windowSize / 2) pixels each way, clipped at edges. */
  windowSize?: number;
}

export interface BradleyTiffOptions extends BradleyOptions, TiffEncodeOptions {
  /** Defaults to LoadLimits.defaults. Checks maxFileBytes for the input,
   *  maxImagePixels per frame and maxCanvasPixels across all frames. */
  limits?: LoadLimits;
}

/** Validate and copy once so callbacks cannot change the cutoff between pages. */
export function checkedBradley(options: BradleyOptions): BradleyOptions {
  if (!options || typeof options !== 'object' || Array.isArray(options))
    throw new TypeError('bradley must be an options object');
  const { threshold, windowSize } = options;
  if (threshold !== undefined && (!Number.isFinite(threshold) || threshold < 0 || threshold > 1))
    throw new RangeError('Bradley threshold must be a finite number in 0..1');
  if (windowSize !== undefined && (!Number.isSafeInteger(windowSize) || windowSize < 2))
    throw new RangeError('Bradley windowSize must be an integer of at least 2');
  return { threshold, windowSize };
}

export function checkBradleySize(options: BradleyOptions, width: number, height: number): void {
  if (options.windowSize !== undefined && options.windowSize > Math.max(2, width, height))
    throw new RangeError(`Bradley windowSize exceeds the longer side of ${width} by ${height}`);
}

/** One rolling sum per position on the shorter axis. Traverse wide images
 *  by column so even a single very wide scanline needs only one accumulator.
 *  The comparison uses exact integer products with the default pixel limits. */
export function bradleySamples(
  gray: Uint8Array, width: number, height: number, options: BradleyOptions,
): Uint8Array {
  const size = options.windowSize ?? Math.max(2, Math.floor(width / 8));
  const radius = Math.floor(size / 2);
  const factor = 100 - Math.round((options.threshold ?? 0.15) * 100);
  const stride = packedStride(width, 1);
  const output = new Uint8Array(stride * height);
  const wide = width > height;
  const span = Math.min(width, height), lines = Math.max(width, height);
  const step = wide ? width : 1, pitch = wide ? 1 : width;
  const sums = new Float64Array(span);
  // Negative line numbers prime the sums with the clipped first window.
  for (let line = -radius; line < lines; line++) {
    const enter = line + radius, leave = line - radius - 1;
    if (enter < lines)
      for (let i = 0; i < span; i++) sums[i] += gray[enter * pitch + i * step];
    if (leave >= 0)
      for (let i = 0; i < span; i++) sums[i] -= gray[leave * pitch + i * step];
    if (line < 0) continue;
    const length = Math.min(lines, enter + 1) - Math.max(0, leave + 1);
    let sum = 0;
    for (let i = 0; i < Math.min(radius, span); i++) sum += sums[i];
    for (let i = 0; i < span; i++) {
      if (i + radius < span) sum += sums[i + radius];
      if (i > radius) sum -= sums[i - radius - 1];
      const count = length * (Math.min(span, i + radius + 1) - Math.max(0, i - radius));
      if (gray[line * pitch + i * step] * count * 100 <= sum * factor) {
        const x = wide ? line : i, y = wide ? i : line;
        output[y * stride + (x >> 3)] |= 0x80 >> (x & 7);
      }
    }
  }
  return output;
}

function luminance(image: Exclude<RasterImage, { kind: 'embedded' }>): Uint8Array {
  const { width, height, samples } = image;
  if (image.kind === 'gray' && image.bpc === 8 && !image.alpha) return samples;
  const gray = new Uint8Array(width * height);
  const alpha = 'alpha' in image ? image.alpha : undefined;
  const bits = 'bpc' in image ? image.bpc : 8;
  const stride = packedStride(width, bits), mask = (1 << bits) - 1;
  for (let i = 0; i < gray.length; i++) {
    let v: number;
    if (image.kind === 'rgb') {
      const p = 3 * i;
      v = luma(samples[p] / 255, samples[p + 1] / 255, samples[p + 2] / 255);
    } else if (image.kind === 'cmyk') {
      const p = 4 * i;
      const [r, g, b] = cmykToRgb(samples[p] / 255, samples[p + 1] / 255, samples[p + 2] / 255, samples[p + 3] / 255);
      v = luma(r / 255, g / 255, b / 255);
    } else {
      const bit = (i % width) * bits;
      const p = Math.floor(i / width) * stride + Math.floor(bit / 8);
      const value = (samples[p] >> (8 - bits - bit % 8)) & mask;
      if (image.kind === 'indexed') {
        const k = value * 3, rgb = image.palette;
        v = luma(rgb[k] / 255, rgb[k + 1] / 255, rgb[k + 2] / 255);
      } else v = value / mask;
    }
    gray[i] = Math.round(alpha ? 255 - (1 - v) * alpha[i] : v * 255);
  }
  return gray;
}

/** Convert every frame of a TIFF to one-bit output in file order. Composite
 *  transparency over white and retain pixel dimensions. Output defaults to
 *  Deflate. Pass threshold and windowSize directly in options. */
export function binarizeBradley(data: Uint8Array, options: BradleyTiffOptions = {}): Uint8Array {
  const settings = checkedBradley(options);
  const { limits = LoadLimits.defaults, compression } = options;
  limits.enforce('maxFileBytes', data.length, 'Bradley TIFF input');
  const input = openTiffFrames(data);
  let pixels = 0;
  for (let page = 0; page < input.count; page++) {
    const { width, height } = input.size(page);
    checkBradleySize(settings, width, height);
    limits.enforce('maxImagePixels', width * height, 'Bradley TIFF frame');
    pixels += width * height;
    limits.enforce('maxCanvasPixels', pixels, 'Bradley TIFF output');
  }
  const frames: TiffFrame[] = [];
  for (let page = 0; page < input.count; page++) {
    const image = input.decode(page, limits);
    if (image.kind === 'embedded') throw new UnsupportedFeatureError('Expected decoded TIFF pixels');
    const { width, height } = image;
    const gray = luminance(image);
    frames.push({ kind: 'bilevel', width, height, samples: bradleySamples(gray, width, height, settings) });
  }
  return encodeTiff(frames, { compression });
}
