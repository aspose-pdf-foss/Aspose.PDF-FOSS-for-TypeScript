import { decodeBmp, parseBmpHeader } from './bmp.js';
import { cmykToRgb } from './colorspace.js';
import { PdfParseError, UnsupportedFeatureError } from './errors.js';
import { openGifFrames } from './gif.js';
import { jpegHeader, openPng, pngSamples, sniffImageFormat } from './imageembed.js';
import { decodeJpeg } from './jpeg.js';
import { LoadLimits } from './loadlimits.js';
import { encodePng } from './pngencode.js';
import type { RasterImage } from './rasterimage.js';
import { openTiffFrames } from './tiff.js';
import { encodeTiff } from './tiffencode.js';

export interface ComposeImagesOptions {
  /** Top-aligned or left-aligned PNG strip, or one TIFF frame per input. */
  mode: 'horizontal' | 'vertical' | 'tiff';
  /** Defaults to LoadLimits.defaults independently of the source document.
   *  maxImagePixels applies per input, maxCanvasPixels to the padded strip
   *  or sum of frame areas. */
  limits?: LoadLimits;
}

interface Still {
  width: number;
  height: number;
  /** Return tightly packed straight RGBA only after the whole layout fits. */
  decode(): Uint8Array;
}

/** Expand one-channel samples, restarting at the next byte on every row.
 * PNG palette transparency indexes the palette, not the pixel position. */
function expandGrayOrIndexed(
  width: number, height: number, samples: Uint8Array, bits: number,
  { palette, trns, alpha }: { palette?: Uint8Array; trns?: Uint8Array; alpha?: Uint8Array } = {},
): Uint8Array {
  const stride = Math.ceil(width * bits / 8), mask = (1 << bits) - 1;
  const out = new Uint8Array(width * height * 4);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const bit = x * bits, i = y * width + x;
      const value = (samples[y * stride + Math.floor(bit / 8)] >> (8 - bits - bit % 8)) & mask;
      if (palette) {
        const p = value * 3;
        if (p + 2 >= palette.length) throw new PdfParseError('composeImages: missing palette entry');
        out[4 * i] = palette[p];
        out[4 * i + 1] = palette[p + 1];
        out[4 * i + 2] = palette[p + 2];
        out[4 * i + 3] = trns?.[value] ?? 255;
      } else {
        out[4 * i] = out[4 * i + 1] = out[4 * i + 2] = value * 255 / mask;
        out[4 * i + 3] = value === trns?.[1] ? 0 : alpha?.[i] ?? 255;
      }
    }
  }
  return out;
}

function rgbSamples(samples: Uint8Array, alpha?: Uint8Array, key?: Uint8Array): Uint8Array {
  const out = new Uint8Array(samples.length / 3 * 4);
  for (let i = 0, p = 0; p < samples.length; i++, p += 3) {
    out[4 * i] = samples[p];
    out[4 * i + 1] = samples[p + 1];
    out[4 * i + 2] = samples[p + 2];
    out[4 * i + 3] = key && samples[p] === key[1] && samples[p + 1] === key[3]
      && samples[p + 2] === key[5] ? 0 : alpha?.[i] ?? 255;
  }
  return out;
}

function pngStill(data: Uint8Array, limits: LoadLimits): Still {
  const png = openPng(data, limits);
  const { width, height, bitDepth, colorType, channels, palette, trns } = png;
  if (bitDepth !== 8 && !(channels === 1 && [1, 2, 4].includes(bitDepth)))
    throw new UnsupportedFeatureError('composeImages: unsupported PNG bit depth');
  if (colorType === 3 && !palette) throw new PdfParseError('composeImages: missing PNG palette');
  function decode() {
    const samples = pngSamples(png, limits, true);
    if (channels === 4) return samples;
    if (channels === 3) return rgbSamples(samples, undefined, trns);
    if (channels === 1)
      return expandGrayOrIndexed(width, height, samples, bitDepth, { palette: colorType === 3 ? palette : undefined, trns });
    const out = new Uint8Array(width * height * 4);
    for (let i = 0; i < width * height; i++) {
      out[4 * i] = out[4 * i + 1] = out[4 * i + 2] = samples[2 * i];
      out[4 * i + 3] = samples[2 * i + 1];
    }
    return out;
  }
  return { width, height, decode };
}

function jpegStill(data: Uint8Array, limits: LoadLimits): Still {
  const { width, height } = jpegHeader(data);
  function decode() {
    const image = decodeJpeg(data, limits);
    if (image.width !== width || image.height !== height)
      throw new PdfParseError('composeImages: JPEG frame size differs from header');
    if (image.comps === 1) return expandGrayOrIndexed(width, height, image.data, 8);
    if (image.comps === 3) return rgbSamples(image.data);
    return cmykSamples(image.data);
  }
  return { width, height, decode };
}

function cmykSamples(samples: Uint8Array): Uint8Array {
  const out = new Uint8Array(samples.length);
  for (let i = 0; i < samples.length; i += 4) {
    out.set(cmykToRgb(samples[i] / 255, samples[i + 1] / 255, samples[i + 2] / 255, samples[i + 3] / 255), i);
    out[i + 3] = 255;
  }
  return out;
}

function rasterStill(
  { width, height }: { width: number; height: number }, read: () => RasterImage, limits: LoadLimits,
): Still {
  function decode() {
    const image = read();
    if (image.kind === 'embedded') {
      const inner = image.format === 'jpeg' ? jpegStill(image.payload, limits) : pngStill(image.payload, limits);
      if (inner.width !== width || inner.height !== height)
        throw new PdfParseError('composeImages: embedded image dimensions differ from container');
      return inner.decode();
    }
    if (image.kind === 'rgb') return rgbSamples(image.samples, image.alpha);
    if (image.kind === 'cmyk') return cmykSamples(image.samples);
    return expandGrayOrIndexed(width, height, image.samples, image.bpc, image);
  }
  return { width, height, decode };
}

function openStill(data: Uint8Array, limits: LoadLimits): Still {
  if (!(data instanceof Uint8Array)) throw new TypeError('composeImages: expected Uint8Array inputs');
  limits.enforce('maxFileBytes', data.length, 'composeImages input');
  const signature = String.fromCharCode(...data.subarray(0, 6));
  if (signature === 'GIF87a' || signature === 'GIF89a') {
    const gif = openGifFrames(data, limits);
    return rasterStill(gif, () => gif.decode(0), limits);
  }
  switch (sniffImageFormat(data, 'composeImages: expected JPEG, PNG, GIF, BMP or TIFF')) {
    case 'png': return pngStill(data, limits);
    case 'jpeg': return jpegStill(data, limits);
    case 'bmp': return rasterStill(parseBmpHeader(data, limits), () => decodeBmp(data, limits), limits);
    case 'tiff': {
      const tiff = openTiffFrames(data);
      return rasterStill(tiff.size(0), () => tiff.decode(0, limits), limits);
    }
  }
}

/** Combine a nonempty array of encoded PNG, JPEG, BMP, GIF or TIFF files.
 *  Preserve input order and stored pixel dimensions. GIF and TIFF supply
 *  their first frame. PNG strips use transparent padding. TIFF keeps each
 *  frame at native size. The result is an encoded file.
 *  Expanded hierarchical JPEGs can raise PdfParseError when the first
 *  frame is smaller than the decoded picture (0gjz).
 *  Check `maxFileBytes` per file, `maxImagePixels` per input and
 *  `maxCanvasPixels` for the layout before decoding pixels. */
export function composeImages(inputs: readonly Uint8Array[], options: ComposeImagesOptions): Uint8Array {
  if (!Array.isArray(inputs)) throw new TypeError('composeImages: expected an array of images');
  if (!inputs.length) throw new RangeError('composeImages: at least one image is required');
  const { mode, limits = LoadLimits.defaults } = options;
  if (mode !== 'horizontal' && mode !== 'vertical' && mode !== 'tiff')
    throw new TypeError('composeImages: expected horizontal, vertical or tiff');

  const images: Still[] = [];
  let width = 0, height = 0, pixels = 0;
  for (const data of inputs) {
    const image = openStill(data, limits);
    const { width: w, height: h } = image;
    if (!(w > 0 && h > 0)) throw new PdfParseError('composeImages: invalid image dimensions');
    limits.enforce('maxImagePixels', w * h, 'composeImages input');
    width = mode === 'horizontal' ? width + w : Math.max(width, w);
    height = mode === 'vertical' ? height + h : Math.max(height, h);
    pixels = mode === 'tiff' ? pixels + w * h : width * height;
    limits.enforce('maxCanvasPixels', pixels, 'composeImages output');
    if (width > 0x7fffffff || height > 0x7fffffff || !Number.isSafeInteger(pixels * 4 + height))
      throw new RangeError('composeImages: output too large to encode');
    images.push(image);
  }
  if (mode === 'tiff') {
    return encodeTiff(images.map(({ width, height, decode }) =>
      ({ width, height, kind: 'rgba', samples: decode() })));
  }

  const strip = new Uint8Array(pixels * 4);
  let x = 0, y = 0;
  for (const image of images) {
    const rgba = image.decode(), stride = image.width * 4;
    for (let row = 0; row < image.height; row++)
      strip.set(rgba.subarray(row * stride, (row + 1) * stride), ((y + row) * width + x) * 4);
    if (mode === 'horizontal') x += image.width;
    else y += image.height;
  }
  return encodePng(width, height, strip, 'rgba');
}
