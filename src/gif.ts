import { DecodeBudget } from './decodebudget.js';
import { PdfParseError, rethrowLimit } from './errors.js';
import type { LoadLimits } from './loadlimits.js';
import { finishSteps } from './operation.js';
import type { RasterImage } from './rasterimage.js';

interface Frame {
  left: number; top: number; width: number; height: number;
  palette?: Uint8Array;
  interlaced: boolean;
  transparent: number;
  disposal: number;
  minBits: number;
  blocks: number;
  encoded: number;
}

function readDirectory(data: Uint8Array, limits: LoadLimits) {
  limits.enforce('maxFileBytes', data.length, 'GIF input');
  let pos = 0;
  function take(n: number): number {
    if (pos + n > data.length) throw new PdfParseError('GIF: truncated block');
    const start = pos;
    pos += n;
    return start;
  }
  const byte = () => data[take(1)];
  const word = () => byte() + byte() * 256;
  const colorTable = (flags: number) => {
    if (!(flags & 0x80)) return undefined;
    const start = take(3 * (2 << (flags & 7)));
    return data.subarray(start, pos);
  };
  function subBlocks(): number {
    let encoded = 0;
    for (let size = byte(); size; size = byte()) {
      take(size);
      encoded += size;
    }
    return encoded;
  }

  take(6);
  const version = String.fromCharCode(...data.subarray(0, 6));
  if (version !== 'GIF87a' && version !== 'GIF89a') throw new PdfParseError('GIF: invalid signature');
  const width = word(), height = word();
  if (!width || !height) throw new PdfParseError('GIF: empty logical screen');
  limits.enforce('maxImagePixels', width * height, 'GIF logical screen');
  const flags = byte(), backgroundIndex = byte();
  take(1); // Pixel aspect ratio
  const global = colorTable(flags);
  const background = global && backgroundIndex * 3 < global.length ? rgb(global, backgroundIndex) : 0;
  const frames: Frame[] = [];
  let disposal = 0, transparent = -1;
  for (;;) {
    const block = byte();
    if (block === 0x3b) break;
    if (block === 0x21) {
      const label = byte();
      if (label === 0xf9) {
        if (byte() !== 4) throw new PdfParseError('GIF: invalid graphic control size');
        const control = byte();
        take(2); // Delay has no effect on a still PDF page.
        const index = byte();
        transparent = (control & 1) ? index : -1;
        disposal = (control >> 2) & 7;
        if (byte() !== 0) throw new PdfParseError('GIF: unterminated graphic control');
      } else {
        subBlocks();
        // Plain Text is a graphic and consumes its control, unlike a comment or loop extension.
        if (label === 0x01) { disposal = 0; transparent = -1; }
      }
      continue;
    }
    if (block !== 0x2c) throw new PdfParseError('GIF: expected an image or extension block');
    const left = word(), top = word(), w = word(), h = word(), packed = byte();
    const palette = colorTable(packed) ?? global;
    const minBits = byte(), blocks = pos;
    const encoded = subBlocks();
    limits.enforce('maxContainerItems', frames.length + 1, 'GIF frame table');
    frames.push({ left, top, width: w, height: h, interlaced: !!(packed & 0x40), palette,
      transparent, disposal, minBits, blocks, encoded });
    disposal = 0;
    transparent = -1;
  }
  if (!frames.length) throw new PdfParseError('GIF: no image frames');
  return { width, height, background, frames };
}

/** GIF LZW is LSB-first with a variable root size. Prefix/suffix chains bound
 * the entire dictionary to 4096 entries, including when a full table is frozen. */
function decodeIndices(data: Uint8Array, f: Frame, budget: DecodeBudget): Uint8Array {
  if (f.minBits < 2 || f.minBits > 8) throw new PdfParseError('GIF: invalid LZW code size');
  if (!f.palette) throw new PdfParseError('GIF: image has no color table');
  const count = f.width * f.height;
  budget.check(count, f.encoded, undefined, 'GIF image data');
  const indices = new Uint8Array(count);
  const prefix = new Uint16Array(4096), suffix = new Uint8Array(4096), stack = new Uint8Array(4096);
  const clear = 1 << f.minBits, end = clear + 1;
  let next = end + 1, width = f.minBits + 1, previous = -1, first = 0;
  let pos = f.blocks, remaining = 0, bits = 0, buffer = 0, written = 0;
  codes: for (;;) {
    while (bits < width) {
      if (!remaining) {
        remaining = data[pos++];
        if (!remaining) {
          // Legacy encodeGif wrote EOI at the old width when the final data code
          // grew the dictionary. Accept only that complete pixel count and exact
          // short EOI at the transition.
          if (written === count && next === 1 << (width - 1) && bits === width - 1 && buffer === end)
            break codes;
          throw new PdfParseError('GIF: missing LZW end code');
        }
      }
      buffer |= data[pos++] << bits;
      bits += 8;
      remaining--;
    }
    const code = buffer & ((1 << width) - 1);
    buffer >>>= width;
    bits -= width;
    if (code === end) break;
    if (code === clear) {
      next = end + 1; width = f.minBits + 1; previous = -1;
      continue;
    }
    if (code > next || (code === next && previous < 0))
      throw new PdfParseError('GIF: undefined LZW code');
    let current = code, depth = 0;
    if (current === next) {
      stack[depth++] = first;
      current = previous;
    }
    while (current > end) {
      stack[depth++] = suffix[current];
      current = prefix[current];
    }
    first = current;
    if (first * 3 >= f.palette.length && first !== f.transparent)
      throw new PdfParseError('GIF: palette index outside color table');
    if (written + depth + 1 > count) throw new PdfParseError('GIF: too many image pixels');
    indices[written++] = first;
    while (depth) indices[written++] = stack[--depth];
    if (previous >= 0 && next < 4096) {
      prefix[next] = previous;
      suffix[next++] = first;
      if (next === (1 << width) && width < 12) width++;
    }
    previous = code;
  }
  if (written !== count) throw new PdfParseError('GIF: incomplete image pixels');
  budget.chargeBytes(written);
  return indices;
}

// A numeric packed pixel keeps palette changes local to the frame that uses them.
// Zero is transparent. The opaque marker is independent of CPU byte order.
function rgb(table: Uint8Array, index: number): number {
  const p = index * 3;
  return 0x1000000 | (table[p] << 16) | (table[p + 1] << 8) | table[p + 2];
}

function draw(canvas: Uint32Array, stride: number, f: Frame, indices: Uint8Array) {
  let src = 0;
  function rows(start: number, step: number) {
    for (let y = start; y < f.height; y += step) {
      const row = (f.top + y) * stride + f.left;
      for (let x = 0; x < f.width; x++) {
        const index = indices[src++];
        if (index !== f.transparent) canvas[row + x] = rgb(f.palette!, index);
      }
    }
  }
  if (f.interlaced) { rows(0, 8); rows(4, 8); rows(2, 4); rows(1, 2); }
  else rows(0, 1);
}

function raster(canvas: Uint32Array, width: number, height: number, budget: DecodeBudget, encoded: number): RasterImage {
  const transparent = canvas.includes(0);
  const byteCount = canvas.length * (transparent ? 4 : 3);
  budget.check(byteCount, encoded, undefined, 'GIF displayed frame');
  const samples = new Uint8Array(canvas.length * 3);
  const alpha = transparent ? new Uint8Array(canvas.length) : undefined;
  for (let i = 0; i < canvas.length; i++) {
    const pixel = canvas[i];
    samples[i * 3] = pixel >> 16;
    samples[i * 3 + 1] = pixel >> 8;
    samples[i * 3 + 2] = pixel;
    if (alpha) alpha[i] = pixel ? 255 : 0;
  }
  budget.chargeBytes(byteCount);
  return { kind: 'rgb', width, height, samples, alpha };
}

/** The retained screen is ready for the NEXT frame (disposal already applied).
 * A forward selection decodes each predecessor once. Only requested frames
 * become full RGB rasters, and callers own those samples after decoding. */
export function openGifFrames(data: Uint8Array, limits: LoadLimits) {
  const { width, height, background, frames } = readDirectory(data, limits);
  let canvas: Uint32Array | undefined;
  let nextFrame = 0, budget = new DecodeBudget(limits);
  function* decodeSteps(index: number): Generator<undefined, RasterImage, void> {
    if (!Number.isInteger(index) || index < 0 || index >= frames.length)
      throw new RangeError(`GIF: frame ${index} out of range`);
    if (!canvas || index < nextFrame) {
      budget = new DecodeBudget(limits);
      budget.check(width * height * 4, data.length, undefined, 'GIF logical screen');
      canvas ??= new Uint32Array(width * height);
      canvas.fill(frames[0].transparent >= 0 ? 0 : background);
      nextFrame = 0;
    }
    for (;;) {
      const current = nextFrame;
      const frame = frames[current], wanted = current === index;
      let indices: Uint8Array;
      try {
        if (!frame.width || !frame.height || frame.left + frame.width > width || frame.top + frame.height > height)
          throw new PdfParseError('GIF: frame rectangle outside logical screen');
        indices = decodeIndices(data, frame, budget);
      } catch (e) {
        rethrowLimit(e);
        // A bad frame paints/disposes nothing. An independently decodable successor
        // can still be imported against the last good screen.
        if (!(e instanceof PdfParseError)) throw e;
        nextFrame++;
        if (wanted) throw e;
        yield undefined;
        continue;
      }
      // Disposal 3 draws only into a display copy: the retained screen already
      // represents the pixels to restore. Unselected temporary drawings can be skipped.
      const display = frame.disposal === 3 && wanted ? canvas.slice() : canvas;
      if (wanted || (frame.disposal !== 3 && frame.disposal !== 2)) draw(display, width, frame, indices);
      const result = wanted ? raster(display, width, height, budget, data.length) : undefined;
      if (frame.disposal === 2) {
        const fill = frame.transparent >= 0 ? 0 : background;
        for (let y = frame.top; y < frame.top + frame.height; y++) {
          const row = y * width + frame.left;
          canvas.fill(fill, row, row + frame.width);
        }
      }
      nextFrame++;
      if (result) return result;
      yield undefined;
    }
  }
  return { width, height, count: frames.length, decodeSteps, decode: (index: number) => finishSteps(decodeSteps(index)) };
}
