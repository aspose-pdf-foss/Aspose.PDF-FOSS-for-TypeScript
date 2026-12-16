import { readFileSync } from 'node:fs';
import { deflateSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { Document, LoadLimits, PdfParseError, ResourceLimitError, UnsupportedFeatureError } from '../src/index.js';
import { name } from '../src/types.js';
import { buildSingleImagePdfWithCm } from './helpers/build-image-pdf.js';
import { jp2box_j2k, lossless_gray_j2k, lossless_gray_rgb } from './helpers/jpx-fixtures.js';

const sample = readFileSync(new URL('./fixtures/jpx/ext_truncated.j2k', import.meta.url));
const oracle = readFileSync(new URL('./fixtures/jpx/ext_truncated.pixels', import.meta.url));

const rgb = { width: 61, height: 47, colorSpace: 'DeviceRGB' };
const gray = { width: 16, height: 16, colorSpace: 'DeviceGray' };

function image(raw: Uint8Array, limits = LoadLimits.defaults, geometry = rgb) {
  const pdf = buildSingleImagePdfWithCm({
    ...geometry, bits: 8, filter: 'JPXDecode', raw, cm: '61 0 0 47 0 0',
  });
  return Document.Open(pdf, { limits }).Pages[0].Images[0];
}

describe('explicit JPX recovery', () => {
  it('keeps strict extraction deterministic and meets the full OpenJPEG RGB quality gate', () => {
    const img = image(sample);
    expect(() => img.Decode()).toThrow(PdfParseError);
    expect(() => img.DecodeJpx()).toThrow(PdfParseError);
    const result = img.DecodeJpx({ recover: true });
    expect(result).toMatchObject({
      width: 61, height: 47, comps: 3, bitDepth: 8,
      recovery: { reason: 'truncated-body', completePackets: 23, totalPackets: 27, packetOffset: 825 },
    });
    expect(result.data).toHaveLength(61 * 47 * 3);
    expect(oracle).toHaveLength(61 * 47 * 4);
    let squaredError = 0;
    for (let i = 0; i < result.data.length; i++) {
      // The reference is RGBA. Score all RGB samples, skipping only alpha.
      squaredError += (result.data[i] - oracle[i + Math.floor(i / 3)]) ** 2;
    }
    const psnr = 10 * Math.log10(255 ** 2 * result.data.length / squaredError);
    expect(psnr).toBeGreaterThanOrEqual(22);
    expect(() => img.DecodeJpx({ recover: false })).toThrow(PdfParseError);
    expect(() => img.Decode()).toThrow(PdfParseError);
    expect(img.RawData).toEqual(new Uint8Array(sample));
  });

  it('leaves complete JP2 samples alone and refuses a different terminal codec', () => {
    const img = image(jp2box_j2k, LoadLimits.defaults, gray);
    const result = img.DecodeJpx({ recover: true });
    expect(result.recovery).toBeUndefined();
    expect(result.data).toEqual(lossless_gray_rgb.data);
    img.Dict.set('Filter', name('DCTDecode'));
    expect(() => img.DecodeJpx({ recover: true })).toThrow(UnsupportedFeatureError);
  });

  it('distinguishes an open-ended tile from a packet too long for its declared tile', () => {
    const bytes = Buffer.from(sample);
    bytes.writeUInt32BE(0, 123 + 6);
    expect(image(bytes).DecodeJpx({ recover: true }).recovery?.completePackets).toBe(23);
    // Packet 24 needs 57 more bytes. Even if the file ends a byte early,
    // this packet would still cross the tile boundary.
    for (const missing of [0, 1]) {
      bytes.writeUInt32BE(bytes.length - 123 + missing, 123 + 6);
      expect(() => image(bytes).DecodeJpx({ recover: true })).toThrow(PdfParseError);
    }
  });

  it('honors PDF and SIZ pixel limits even when Psot claims four gigabytes', () => {
    const forged = Buffer.from(sample);
    forged.writeUInt32BE(0xffffffff, 123 + 6);
    const limits = LoadLimits.defaults.with({ maxImagePixels: 61 * 47 - 1 });
    expect(() => image(forged, limits, { ...rgb, width: 1, height: 1 }).DecodeJpx({ recover: true }))
      .toThrow(ResourceLimitError);
    expect(() => image(lossless_gray_j2k, limits).DecodeJpx({ recover: true })).toThrow(ResourceLimitError);
  });

  it('uses the normal filter budget before recovery', () => {
    const wrapped = (limits: LoadLimits) => {
      const img = image(deflateSync(sample), limits);
      img.Dict.set('Filter', [name('FlateDecode'), name('JPXDecode')]);
      return img.DecodeJpx({ recover: true });
    };
    expect(wrapped(LoadLimits.defaults).recovery?.completePackets).toBe(23);
    expect(() => wrapped(LoadLimits.defaults.with({ maxDecodedStreamBytes: 1040 }))).toThrow(ResourceLimitError);
    expect(() => wrapped(LoadLimits.defaults.with({ maxFilterChain: 1 }))).toThrow(ResourceLimitError);
  });
});
