import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { Document } from '../src/document.js';
import { PdfParseError, UnsupportedFeatureError } from '../src/errors.js';
import { decodeJpeg, decodeJpegFrame, jpegTransform } from '../src/jpeg.js';
import { buildSvgPdf } from './helpers/build-svg-fixtures.js';
import { encodeLosslessJpeg } from './helpers/build-jpeg-lossless.js';

const fixture = (name: string) => readFileSync(new URL('./fixtures/dctdecode/ext_sof3_' + name, import.meta.url));

describe('SOF3 reference images (fdcy.5)', () => {
  for (const name of ['psv1', 'psv2', 'psv3', 'psv4', 'psv5', 'psv6', 'psv7', '16bit_pt3', 'rgb_restart']) {
    const jpg = fixture(name + '.jpg'), rgba = fixture(name + '.pixels');
    const comps = name === 'rgb_restart' ? 3 : 1;
    it(name + ' reconstructs the exact reference samples', () => {
      const image = decodeJpeg(jpg);
      expect([image.width, image.height, image.comps]).toEqual([37, 29, comps]);
      const expected = rgba.filter((_, i) => i % 4 < comps);
      expect(Buffer.compare(image.data, expected)).toBe(0);
    });

    it(name + ' renders every RGBA byte at native resolution', () => {
      const page = Document.Open(buildSvgPdf({
        mediaBox: [0, 0, 37, 29], resources: '<< /XObject << /Im 5 0 R >> >>',
        content: 'q 37 0 0 29 0 0 cm /Im Do Q',
        extra: { 5: {
          dict: '<< /Type /XObject /Subtype /Image /Width 37 /Height 29 /ColorSpace '
            + (comps === 1 ? '/DeviceGray' : '/DeviceRGB')
            + ' /BitsPerComponent ' + (name === '16bit_pt3' ? 16 : 8)
            + ' /Filter /DCTDecode /Length ' + jpg.length + ' >>',
          raw: jpg,
        } },
      })).Pages[0];
      const image = page.ToPixels({ scale: 1 });
      expect([image.width, image.height, image.stride]).toEqual([37, 29, 37 * 4]);
      expect(Buffer.compare(image.data, rgba)).toBe(0);
    });
  }

  it('uses the RGB component IDs and resets all three planes before conversion', () => {
    const { frame, adobe } = decodeJpegFrame(fixture('rgb_restart.jpg'));
    const ref = fixture('rgb_restart.pixels');
    expect(adobe).toBeUndefined();
    expect(frame.comps.map(c => c.id)).toEqual([82, 71, 66]);
    expect(jpegTransform(frame, adobe)).toBe(0);
    frame.comps.forEach((c, i) => {
      expect(c.samples!.findIndex((v, j) => v !== ref[4 * j + i])).toBe(-1);
    });
  });
});

// Independently packed one-component streams. The three canonical Huffman
// codes 0, 10 and 110 indicate categories 0, 1 and 16 respectively.
function gray(precision: number, entropy: number[], { height = 1, predictor = 1, pt = 0, interval = 0, category = 16 } = {}) {
  return Uint8Array.of(
    0xff, 0xd8,
    0xff, 0xc3, 0, 11, precision, 0, height, 0, 4, 1, 1, 0x11, 0,
    0xff, 0xc4, 0, 22, 0, 1, 1, 1, ...new Array(13).fill(0), 0, 1, category,
    0xff, 0xdd, 0, 4, 0, interval,
    0xff, 0xda, 0, 8, 1, 1, 0, predictor, 0, pt,
    ...entropy, 0xff, 0xd9,
  );
}

describe('SOF3 precision and point transforms', () => {
  for (let p = 2; p <= 16; p++) {
    it('scales ' + p + '-bit samples over the full range', () => {
      // Differences 0, +1, -1, -1. Check both raw and rounded samples.
      const bytes = gray(p, [0x59, 0x3f]);
      const mid = 2 ** (p - 1), values = [mid, mid + 1, mid, mid - 1];
      expect([...decodeJpegFrame(bytes).frame.comps[0].samples!]).toEqual(values);
      expect([...decodeJpeg(bytes).data]).toEqual(values.map(v => Math.round(v * 255 / (2 ** p - 1))));
    });
  }

  it('decodes category 16 without extra bits and wraps signed differences', () => {
    // Differences +32768, -1, +1, 0.
    const bytes = gray(16, [0xd2, 0xbf]);
    expect([...decodeJpegFrame(bytes).frame.comps[0].samples!]).toEqual([0, 65535, 0, 0]);
    expect([...decodeJpeg(bytes).data]).toEqual([0, 255, 0, 0]);
  });

  it('undoes the largest point transform after prediction', () => {
    // Differences 0, -1, +1, 0 in a one-bit prediction domain.
    const bytes = gray(16, [0x4a], { pt: 15 });
    expect([...decodeJpegFrame(bytes).frame.comps[0].samples!]).toEqual([32768, 0, 32768, 32768]);
    expect([...decodeJpeg(bytes).data]).toEqual([128, 0, 128, 128]);
  });

  it.each([1, 17])('rejects invalid precision %i', p => {
    expect(() => decodeJpeg(gray(p, [0]))).toThrow(UnsupportedFeatureError);
  });

  it('rejects an invalid transform, predictor or difference category before reconstruction', () => {
    expect(() => decodeJpeg(gray(8, [0], { pt: 8 }))).toThrow(PdfParseError);
    expect(() => decodeJpeg(gray(8, [0], { predictor: 0 }))).toThrow(PdfParseError);
    expect(() => decodeJpeg(gray(8, [0], { predictor: 8 }))).toThrow(PdfParseError);
    expect(() => decodeJpeg(gray(8, [0xc0, 0, 0], { category: 17 }))).toThrow(PdfParseError);
  });
});

describe('lossless JPEG restart boundaries', () => {
  it('uses the left sample for the rest of a partial restart row, then resumes predictor 2', () => {
    // Six samples per interval. RST0 starts at (2,1) with +1 and RST1
    // starts at (0,3) with -1. Every other difference is zero.
    const jpg = gray(8, [0x03, 0xff, 0xd0, 0xa0, 0xff, 0xd1, 0x83],
      { height: 4, predictor: 2, interval: 6 });
    expect([...decodeJpeg(jpg).data]).toEqual([
      128, 128, 128, 128,
      128, 128, 129, 129,
      128, 128, 129, 129,
      127, 127, 127, 127,
    ]);
  });

  it.each(['huffman', 'arithmetic'] as const)('handles repeated mid-row RGB restarts with %s coding', mode => {
    const pixels = Uint8Array.from({ length: 7 * 9 * 3 }, (_, i) => (i * 13 + 19) & 255);
    const jpg = encodeLosslessJpeg({ width: 7, height: 9, comps: 3, pixels, mode, predictor: 6, restartInterval: 5 });
    expect(decodeJpeg(jpg).data).toEqual(pixels);
  });

  it('allows marker fill but rejects a restart before the interval is complete', () => {
    const filled = gray(8, [0x3f, 0xff, 0xff, 0xd0, 0x3f], { interval: 2 });
    expect([...decodeJpeg(filled).data]).toEqual([128, 128, 128, 128]);
    const early = gray(8, [0xff, 0xd0, 0x3f], { interval: 2 });
    expect(() => decodeJpeg(early)).toThrow(PdfParseError);
  });

  it('rejects missing and out-of-order Huffman restart markers', () => {
    for (const marker of [[], [0xff, 0xd1]]) {
      expect(() => decodeJpeg(gray(8, [0x3f, ...marker, 0x3f], { interval: 2 }))).toThrow(PdfParseError);
    }
  });
});
