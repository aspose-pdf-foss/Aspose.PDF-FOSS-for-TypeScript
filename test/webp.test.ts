import { describe, expect, it } from 'vitest';
import { PdfParseError, ResourceLimitError, UnsupportedFeatureError } from '../src/errors.js';
import { LoadLimits } from '../src/loadlimits.js';
import { encodeWebp, openWebpFrames } from '../src/webp.js';

const limits = LoadLimits.defaults;
const missing = 'nonexistent-magick-for-webp-tests';
const executable = process.env.WEBP_MAGICK;
// ImageMagick 7: -size 1x1 'xc:srgba(255,255,255,0.5)' -quality 75 webp:-
// A VP8X envelope containing ALPH + lossy VP8, independent of our lossless writer.
const halfWhite = Buffer.from('UklGRkAAAABXRUJQVlA4WAoAAAAQAAAAAAAAAAAAQUxQSAIAAAAAgFZQOCAYAAAAMAEAnQEqAQABAAIANCWkAANwAP77lAAA', 'base64');

function chunk(tag: string, data: Uint8Array): Buffer {
  const header = Buffer.alloc(8);
  header.write(tag);
  header.writeUInt32LE(data.length, 4);
  return Buffer.concat([header, data, Buffer.alloc(data.length % 2)]);
}

function riff(...chunks: Buffer[]): Buffer {
  return chunk('RIFF', Buffer.concat([Buffer.from('WEBP'), ...chunks]));
}

// VP8L's five-byte header alone is sufficient to check dimensions before starting a codec.
function header(width: number, height: number): Buffer {
  const bytes = Buffer.alloc(5);
  bytes[0] = 0x2f;
  bytes.writeUInt32LE(width - 1 + (height - 1) * 16384, 1);
  return chunk('VP8L', bytes);
}

function extended(width: number, height: number, flags: number): Buffer {
  const data = Buffer.alloc(10);
  data[0] = flags;
  data.writeUIntLE(width - 1, 4, 3);
  data.writeUIntLE(height - 1, 7, 3);
  return chunk('VP8X', data);
}

function frame(x: number, width: number, flags: number, image: Buffer): Buffer {
  const data = Buffer.alloc(16);
  data.writeUIntLE(x / 2, 0, 3);
  data.writeUIntLE(width - 1, 6, 3);
  data[15] = flags;
  return chunk('ANMF', Buffer.concat([data, image]));
}

function animation(...frames: Buffer[]): Buffer {
  return riff(extended(3, 1, 0x12), chunk('ANIM', Buffer.alloc(6)), ...frames);
}

it('explains the missing optional codec on both paths', () => {
  const still = riff(header(1, 1));
  for (const codec of [undefined, missing, process.execPath]) {
    expect(() => openWebpFrames(still, codec, limits).decode(0)).toThrow(UnsupportedFeatureError);
    expect(() => encodeWebp(1, 1, new Uint8Array(4), codec)).toThrow(UnsupportedFeatureError);
  }
});

it('checks file, pixel, decoded-byte and frame-count limits before running the codec', () => {
  const still = riff(header(3, 2));
  const anim = animation(frame(0, 1, 0, header(1, 1)), frame(2, 1, 0, header(1, 1)));
  for (const [bytes, patch] of [
    [still, { maxFileBytes: still.length - 1 }], [still, { maxImagePixels: 5 }],
    [still, { maxDecodedStreamBytes: 23 }], [anim, { maxContainerItems: 1 }],
  ] as const) {
    expect(() => openWebpFrames(bytes, missing, limits.with(patch))).toThrow(ResourceLimitError);
  }
});

it('rejects damaged RIFF boundaries and inconsistent still-image dimensions', () => {
  const still = riff(header(1, 1));
  const chunkBeyondEnd = Buffer.from(still);
  chunkBeyondEnd.writeUInt32LE(99, 16);
  for (const bytes of [
    Buffer.alloc(12), still.subarray(0, -1), chunkBeyondEnd,
    riff(extended(1, 1, 0), header(2, 1)),
  ]) {
    expect(() => openWebpFrames(bytes, missing, limits)).toThrow(PdfParseError);
  }
});

describe.skipIf(!executable)('ImageMagick 7 with its WebP delegate', { timeout: 30_000 }, () => {
  it('encodes lossless WebP and decodes straight alpha', () => {
    const bytes = encodeWebp(2, 1, Uint8Array.of(12, 34, 56, 128, 65, 87, 109, 255), executable);
    const copy = bytes.slice();
    copy[0] = 0;
    expect(Buffer.from(bytes).toString('ascii', 0, 4)).toBe('RIFF');
    expect(Buffer.from(bytes).includes(Buffer.from('VP8L'))).toBe(true);
    const frames = openWebpFrames(bytes, executable, limits);
    expect(frames.count).toBe(1);
    expect(frames.decode(0)).toEqual({ kind: 'rgb', width: 2, height: 1,
      samples: Uint8Array.of(12, 34, 56, 65, 87, 109), alpha: Uint8Array.of(128, 255) });
  });

  it('decodes lossy WebP with a separate alpha chunk, standalone and in a partial frame', () => {
    expect(openWebpFrames(halfWhite, executable, limits).decode(0)).toEqual({ kind: 'rgb', width: 1, height: 1,
      samples: Uint8Array.of(255, 255, 255), alpha: Uint8Array.of(128) });
    const anim = riff(extended(3, 1, 0x12), chunk('ANIM', Buffer.from([25, 50, 75, 255, 0, 0])),
      frame(2, 1, 2, halfWhite.subarray(30)));
    expect(openWebpFrames(anim, executable, limits).decode(0)).toEqual({ kind: 'rgb', width: 3, height: 1,
      samples: Uint8Array.of(75, 50, 25, 75, 50, 25, 255, 255, 255), alpha: Uint8Array.of(255, 255, 128) });
  });

  it('charges each selected full canvas when small patches become pages', () => {
    const data = animation(frame(0, 1, 2, halfWhite.subarray(30)), frame(2, 1, 2, halfWhite.subarray(30)));
    const frames = openWebpFrames(data, executable, limits.with({ maxTotalDecodedBytes: 23 }));
    expect(frames.decode(0).kind).toBe('rgb');
    expect(() => frames.decode(1)).toThrow(ResourceLimitError);
  });

  it('can import the next frame after a damaged bitstream', () => {
    const frames = openWebpFrames(animation(frame(0, 1, 2, header(1, 1)),
      frame(2, 1, 2, halfWhite.subarray(30))), executable, limits);
    expect(() => frames.decode(0)).toThrow(PdfParseError);
    expect(frames.decode(1)).toEqual({ kind: 'rgb', width: 3, height: 1,
      samples: Uint8Array.of(0, 0, 0, 0, 0, 0, 255, 255, 255), alpha: Uint8Array.of(0, 0, 128) });
  });

  it('can select frames on either side of damaged ANMF data', () => {
    const good = frame(2, 1, 2, halfWhite.subarray(30));
    for (const bad of [frame(0, 1, 0, header(2, 1)), frame(2, 2, 0, header(2, 1)), chunk('ANMF', Buffer.alloc(5))]) {
      const frames = openWebpFrames(animation(good, bad, good), executable, limits);
      const last = frames.decode(2);
      expect(frames.decode(0)).toEqual(last);
      expect(() => frames.decode(1)).toThrow(PdfParseError);
    }
  });

  it('composites omitted frames, source replacement, alpha blending and background disposal', () => {
    function image(...rgba: number[]): Buffer {
      const bytes = Buffer.from(encodeWebp(rgba.length / 4, 1, Uint8Array.from(rgba), executable));
      const at = bytes.indexOf('VP8L', 12);
      expect(at).toBeGreaterThanOrEqual(12);
      return bytes.subarray(at, at + 8 + bytes.readUInt32LE(at + 4) + (bytes.readUInt32LE(at + 4) % 2));
    }
    const red = [255, 0, 0, 255];
    const frames = openWebpFrames(animation(
      frame(0, 3, 2, image(...red, ...red, ...red)),
      frame(2, 1, 2, image(0, 0, 0, 0)),
      frame(0, 1, 1, image(0, 0, 255, 128)),
      frame(2, 1, 2, image(0, 255, 0, 255)),
    ), executable, limits);
    expect(frames.count).toBe(4);
    expect(frames.decode(2)).toEqual({ kind: 'rgb', width: 3, height: 1,
      samples: Uint8Array.of(127, 0, 128, 255, 0, 0, 0, 0, 0), alpha: Uint8Array.of(255, 255, 0) });
    expect(frames.decode(3)).toEqual({ kind: 'rgb', width: 3, height: 1,
      samples: Uint8Array.of(0, 0, 0, 255, 0, 0, 0, 255, 0), alpha: Uint8Array.of(0, 255, 255) });
    expect(frames.decode(0)).toEqual({ kind: 'rgb', width: 3, height: 1,
      samples: Uint8Array.of(255, 0, 0, 255, 0, 0, 255, 0, 0) });
  });
});
