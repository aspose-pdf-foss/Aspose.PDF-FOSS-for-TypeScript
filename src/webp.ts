import { spawnSync } from 'node:child_process';
import { DecodeBudget } from './decodebudget.js';
import { PdfParseError, rethrowLimit, UnsupportedFeatureError } from './errors.js';
import type { LoadLimits } from './loadlimits.js';
import { finishSteps } from './operation.js';
import type { RasterImage } from './rasterimage.js';

const codecHint = 'WebP requires webpExecutable pointing to ImageMagick 7 with its WebP delegate';
const timeout = 30_000;

export function requireWebpExecutable(executable: string | undefined): string {
  if (typeof executable !== 'string' || !executable.trim() || executable.includes('\0'))
    throw new UnsupportedFeatureError(codecHint);
  return executable;
}

function run(executable: string, args: string[], input: Uint8Array, outputBytes: number): Buffer {
  const result = spawnSync(executable, args, {
    input, shell: false, windowsHide: true, timeout, killSignal: 'SIGKILL',
    maxBuffer: Math.max(64 * 1024, outputBytes),
  });
  if (result.error) {
    throw new UnsupportedFeatureError(`${codecHint} (${result.error.message})`);
  }
  if (result.status !== 0) {
    const why = result.stderr.toString('utf8', 0, 2048).trim() || 'codec stopped';
    if (args[0] === '-version' || /delegate|module.*(?:load|open)|security policy/i.test(why))
      throw new UnsupportedFeatureError(`${codecHint} (${why})`);
    throw new PdfParseError(`WebP codec: ${why}`);
  }
  return result.stdout;
}

function verifyCodec(executable: string): void {
  const version = run(executable, ['-version'], new Uint8Array(), 65536).toString();
  if (!/^Version: ImageMagick 7\./m.test(version) || !/^Delegates[^\r\n]*\bwebp\b/im.test(version))
    throw new UnsupportedFeatureError(codecHint);
}

// Keep ImageMagick's pixel cache in memory and give it room for a Q16/HDRI cache.
function resourceArgs(pixels: number): string[] {
  const memoryMiB = 16 + Math.ceil(pixels * 32 / (1024 * 1024));
  return ['-limit', 'memory', `${memoryMiB}MiB`, '-limit', 'map', '0', '-limit', 'disk', '0',
    '-limit', 'thread', '2'];
}

function invalid(reason: string): never { throw new PdfParseError(`WebP: ${reason}`); }

interface Size { width: number; height: number }
interface Chunk { tag: string; data: Buffer; bytes: Buffer }

function* chunks(bytes: Buffer): Generator<Chunk> {
  for (let at = 0; at < bytes.length;) {
    if (at + 8 > bytes.length) invalid('truncated chunk header');
    const size = bytes.readUInt32LE(at + 4);
    const end = at + 8 + size, next = end + size % 2;
    if (next > bytes.length) invalid('truncated chunk payload');
    yield { tag: bytes.toString('latin1', at, at + 4), data: bytes.subarray(at + 8, end),
      bytes: bytes.subarray(at, next) };
    at = next;
  }
}

function bitstreamSize({ tag, data }: Chunk): Size {
  if (tag === 'VP8L') {
    if (data.length < 5 || data[0] !== 0x2f) invalid('invalid VP8L header');
    const bits = data.readUInt32LE(1);
    return { width: (bits & 0x3fff) + 1, height: ((bits >>> 14) & 0x3fff) + 1 };
  }
  if (data.length < 10 || (data[0] & 1) || data.readUIntBE(3, 3) !== 0x9d012a)
    invalid('invalid VP8 key frame');
  const width = data.readUInt16LE(6) & 0x3fff, height = data.readUInt16LE(8) & 0x3fff;
  if (!width || !height) invalid('zero VP8 dimension');
  return { width, height };
}

function sameSize(a: Size, b: Size): boolean { return a.width === b.width && a.height === b.height; }
function dimensions(data: Buffer, at: number): Size {
  return { width: data.readUIntLE(at, 3) + 1, height: data.readUIntLE(at + 3, 3) + 1 };
}

interface Frame extends Size {
  x: number; y: number; dispose: boolean; replace: boolean;
  image: Buffer; alpha?: Buffer;
}

function animationFrame(data: Buffer, canvas: Size): Frame {
  if (data.length < 16) invalid('truncated ANMF header');
  const size = dimensions(data, 6);
  const x = data.readUIntLE(0, 3) * 2, y = data.readUIntLE(3, 3) * 2;
  if (x + size.width > canvas.width || y + size.height > canvas.height) invalid('frame outside canvas');
  let alpha: Buffer | undefined, image: Buffer | undefined;
  for (const part of chunks(data.subarray(16))) {
    if (part.tag === 'ALPH') {
      if (alpha || image) invalid('misplaced frame alpha');
      alpha = part.bytes;
    }
    if (part.tag === 'VP8L' || part.tag === 'VP8 ') {
      if (image || !sameSize(size, bitstreamSize(part))) invalid('frame size disagrees with bitstream');
      image = part.bytes;
    }
  }
  if (!image) invalid('frame has no image');
  return { ...size, x, y, dispose: !!(data[15] & 1), replace: !!(data[15] & 2), image, alpha };
}

function inspect(data: Buffer, limits: LoadLimits) {
  if (data.length < 12 || data.toString('latin1', 0, 4) !== 'RIFF'
    || data.toString('latin1', 8, 12) !== 'WEBP') invalid('invalid RIFF header');
  const end = data.readUInt32LE(4) + 8;
  if (end > data.length || end < 12) invalid('invalid RIFF length');
  let canvas: Size | undefined, still: Size | undefined, animated = false;
  let background: Uint8Array | undefined;
  const frames: Buffer[] = [];
  for (const part of chunks(data.subarray(12, end))) {
    switch (part.tag) {
      case 'VP8X':
        if (canvas || still || part.data.length !== 10) invalid('invalid VP8X header');
        canvas = dimensions(part.data, 4);
        animated = !!(part.data[0] & 2);
        limits.enforce('maxImagePixels', canvas.width * canvas.height, 'WebP canvas');
        break;
      case 'ANIM':
        if (!animated || background || part.data.length !== 6) invalid('invalid ANIM header');
        background = Uint8Array.of(part.data[2], part.data[1], part.data[0], part.data[3]);
        break;
      case 'ANMF':
        if (!canvas || !background) invalid('missing animation header');
        limits.enforce('maxContainerItems', frames.length + 1, 'WebP frames');
        frames.push(part.data);
        break;
      case 'VP8 ':
      case 'VP8L':
        if (still || animated) invalid('unexpected image bitstream');
        still = bitstreamSize(part);
        if (canvas && !sameSize(canvas, still)) invalid('canvas size disagrees with bitstream');
        break;
    }
  }
  if (animated ? !frames.length : !still) invalid('missing image bitstream');
  const size = canvas ?? still!;
  limits.enforce('maxImagePixels', size.width * size.height, 'WebP canvas');
  return { size, still: data.subarray(0, end), background, frames };
}

// The WebP delegate returns animation rectangles. Give it a still container for one
// rectangle so importing a selected frame never allocates all frames in ImageMagick.
function standalone(frame: Frame): Buffer {
  const parts: Buffer[] = [];
  if (frame.alpha) {
    const extended = Buffer.alloc(18);
    extended.write('VP8X');
    extended.writeUInt32LE(10, 4);
    extended[8] = 0x10;
    extended.writeUIntLE(frame.width - 1, 12, 3);
    extended.writeUIntLE(frame.height - 1, 15, 3);
    parts.push(extended, frame.alpha);
  }
  parts.push(frame.image);
  const riff = Buffer.alloc(12);
  riff.write('RIFF');
  riff.writeUInt32LE(parts.reduce((n, part) => n + part.length, 4), 4);
  riff.write('WEBP', 8);
  return Buffer.concat([riff, ...parts]);
}

function decodePixels(executable: string, data: Buffer, size: Size): Buffer {
  const pixels = size.width * size.height;
  const rgba = run(executable, [...resourceArgs(pixels), 'webp:-', '-depth', '8', 'rgba:-'], data, pixels * 4);
  if (rgba.length !== pixels * 4) invalid('codec returned an incomplete RGBA frame');
  return rgba;
}

function paint(canvas: Buffer, stride: number, frame: Frame, image: Buffer): void {
  for (let y = 0; y < frame.height; y++) {
    let dest = ((frame.y + y) * stride + frame.x) * 4;
    let src = y * frame.width * 4;
    const end = src + frame.width * 4;
    if (frame.replace) { image.copy(canvas, dest, src, end); continue; }
    for (; src < end; src += 4, dest += 4) {
      const alpha = image[src + 3];
      if (alpha === 0) continue;
      const previous = canvas[dest + 3] * (1 - alpha / 255);
      const combined = alpha + previous;
      for (let c = 0; c < 3; c++)
        canvas[dest + c] = Math.round((image[src + c] * alpha + canvas[dest + c] * previous) / combined);
      canvas[dest + 3] = Math.round(combined);
    }
  }
}

function raster({ width, height }: Size, rgba: Buffer): RasterImage {
  const pixels = width * height, samples = new Uint8Array(pixels * 3);
  let alpha: Uint8Array | undefined;
  for (let i = 0; i < pixels; i++) {
    const s = 4 * i, d = 3 * i;
    samples[d] = rgba[s]; samples[d + 1] = rgba[s + 1]; samples[d + 2] = rgba[s + 2];
    if (rgba[s + 3] !== 255) {
      alpha ??= new Uint8Array(pixels).fill(255);
      alpha[i] = rgba[s + 3];
    }
  }
  return { kind: 'rgb', width, height, samples, ...(alpha && { alpha }) };
}

export function openWebpFrames(data: Uint8Array, executable: string | undefined, limits: LoadLimits) {
  const codec = requireWebpExecutable(executable);
  limits.enforce('maxFileBytes', data.length, 'WebP input');
  const { size, still, frames, background } = inspect(Buffer.from(data.buffer, data.byteOffset, data.byteLength), limits);
  const bytes = size.width * size.height * 4;
  const budget = new DecodeBudget(limits);
  budget.check(bytes, data.length, undefined, 'WebP canvas');
  verifyCodec(codec);
  const count = frames.length || 1;
  let canvas: Buffer | undefined, next = 0;
  function* decodeSteps(index: number): Generator<undefined, RasterImage, void> {
    if (!Number.isInteger(index) || index < 0 || index >= count) throw new RangeError('WebP frame out of range');
    if (!background) return raster(size, decodePixels(codec, still, size));
    if (!canvas || index < next) {
      canvas ??= Buffer.alloc(bytes);
      canvas.fill(background);
      next = 0;
    }
    for (;;) {
      const wanted = next === index;
      let frame: Frame, pixels: Buffer;
      try {
        frame = animationFrame(frames[next], size);
        const rawBytes = frame.width * frame.height * 4;
        budget.check(rawBytes, frame.image.length + (frame.alpha?.length ?? 0), undefined, 'WebP animation');
        // A predecessor costs its decoded rectangle. A requested frame yields a whole canvas.
        const charge = wanted ? bytes : rawBytes;
        limits.enforce('maxTotalDecodedBytes', budget.decoded + charge, 'WebP animation');
        pixels = decodePixels(codec, standalone(frame), frame);
        budget.chargeBytes(charge);
      } catch (e) {
        rethrowLimit(e);
        if (!(e instanceof PdfParseError)) throw e;
        // As with GIF, an unreadable rectangle neither paints nor disposes.
        next++;
        if (wanted) throw e;
        yield undefined;
        continue;
      }
      paint(canvas, size.width, frame, pixels);
      const result = wanted ? raster(size, canvas) : undefined;
      if (frame.dispose) {
        for (let y = frame.y; y < frame.y + frame.height; y++) {
          const at = (y * size.width + frame.x) * 4;
          canvas.fill(background, at, at + frame.width * 4);
        }
      }
      next++;
      if (result) return result;
      yield undefined;
    }
  }
  return { count, decodeSteps, decode: (index: number) => finishSteps(decodeSteps(index)) };
}

export function encodeWebp(width: number, height: number, rgba: Uint8Array, executable: string | undefined): Uint8Array {
  const codec = requireWebpExecutable(executable);
  if (!Number.isInteger(width) || !Number.isInteger(height) || width < 1 || height < 1
    || width > 16383 || height > 16383 || rgba.length !== width * height * 4)
    throw new RangeError('WebP requires RGBA pixels and dimensions between 1 and 16383');
  verifyCodec(codec);
  const bytes = run(codec, [...resourceArgs(width * height), '-size', `${width}x${height}`, '-depth', '8', 'rgba:-',
    '-define', 'webp:lossless=true', '-define', 'webp:exact=true', 'webp:-'], rgba, rgba.length * 2 + 65536);
  if (bytes.length < 12 || bytes.toString('latin1', 0, 4) !== 'RIFF' || bytes.toString('latin1', 8, 12) !== 'WEBP'
    || bytes.readUInt32LE(4) + 8 !== bytes.length) invalid('codec returned an invalid WebP image');
  return new Uint8Array(bytes.buffer, bytes.byteOffset, bytes.byteLength);
}
