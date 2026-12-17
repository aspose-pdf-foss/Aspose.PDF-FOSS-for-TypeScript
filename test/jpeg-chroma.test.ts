import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { Document } from '../src/document.js';
import { combinePlanes, decodeJpeg, parseSof } from '../src/jpeg.js';
import { psnr } from './helpers/build-raster.js';
import { buildSvgPdf } from './helpers/build-svg-fixtures.js';

const fixture = (name: string) => readFileSync(new URL('./fixtures/dctdecode/' + name, import.meta.url));

// Match dct_ext_smoke_test.cpp. Alpha is always opaque and must not inflate RGB PSNR.
const rgb = (rgba: Uint8Array) => rgba.filter((_, i) => i % 4 !== 3);

describe('JPEG colour reconstruction (fdcy.4)', () => {
  for (const [name, comps, threshold] of [
    ['ext_progressive_odd', 3, 40],
    ['ext_sof1_8bit', 3, 40],
    ['ext_sof1_12bit_ycc420', 3, 35],
    ['ext_sof1_12bit_gray', 1, 40],
    ['ext_rgb_adobe', 3, 40],
  ] as const) {
    const jpg = fixture(name + '.jpg');
    const expected = rgb(fixture(name + '.pixels'));
    it(name + ' meets the reference RGB threshold', () => {
      const image = decodeJpeg(jpg);
      expect([image.width, image.height, image.comps]).toEqual([37, 29, comps]);
      const samples = comps === 1 ? expected.map((_, i) => image.data[Math.floor(i / 3)]) : image.data;
      expect(image.data.length).toBe(37 * 29 * comps);
      expect(psnr(samples, expected)).toBeGreaterThanOrEqual(threshold);
    });

    it(name + ' preserves the JPEG stream and renders at native resolution', () => {
      const page = Document.Open(buildSvgPdf({
        mediaBox: [0, 0, 37, 29], resources: '<< /XObject << /Im 5 0 R >> >>',
        content: 'q 37 0 0 29 0 0 cm /Im Do Q',
        extra: { 5: {
          dict: '<< /Type /XObject /Subtype /Image /Width 37 /Height 29 /ColorSpace '
            + (comps === 1 ? '/DeviceGray' : '/DeviceRGB')
            + ' /BitsPerComponent 8 /Filter /DCTDecode /Length ' + jpg.length + ' >>',
          raw: jpg,
        } },
      })).Pages[0];
      expect(page.Images[0].Decode()).toEqual(new Uint8Array(jpg));
      const image = page.ToPixels({ scale: 1 });
      expect([image.width, image.height, image.stride]).toEqual([37, 29, 37 * 4]);
      expect(psnr(rgb(image.data), expected)).toBeGreaterThanOrEqual(threshold);
    });
  }
});

// A 2x2 component padded to a full block. Transform 0 exposes the interleaved
// samples directly so a colour conversion cannot mask a half-sample shift.
function component(width: number, height: number, sampling: number): number[] {
  const sof = Uint8Array.of(8, 0, height, 0, width, 3, 1, sampling, 0, 2, 0x11, 0, 3, 0x11, 0);
  const frame = parseSof(sof, 0, 0xc0, []);
  const planes = frame.comps.map(({ h, v, bpl, bpc }) => {
    const pw = bpl * 8, ph = bpc * 8;
    const plane = new Uint8Array(pw * ph).fill(255);
    plane.set([0, 40]);
    plane.set([80, 122], pw);
    return { plane, pw, ph, h, v };
  });
  return [...combinePlanes(frame, planes, 0).data.filter((_, i) => i % 3 === 1)];
}

describe('centred JPEG component sampling before colour conversion', () => {
  it('uses the last sample on odd edges and rounds only after both axes', () => {
    expect(component(3, 3, 0x22)).toEqual([
       0, 10, 30,
      20, 30, 50,
      60, 70, 91,
    ]);
  });

  it('extends the active edge on even dimensions without reading block padding', () => {
    expect(component(4, 4, 0x22)).toEqual([
       0, 10,  30,  40,
      20, 30,  50,  61,
      60, 70,  91, 102,
      80, 91, 112, 122,
    ]);
  });

  it('handles horizontal and vertical sampling independently', () => {
    expect(component(4, 1, 0x21)).toEqual([0, 10, 30, 40]);
    expect(component(1, 4, 0x12)).toEqual([0, 20, 60, 80]);
  });
});
