import { describe, expect, it } from 'vitest';
import { Document, LoadLimits, ResourceLimitError } from '../src/index.js';
import { buildMultiPageTextPdf } from './helpers/build-text-pdf.js';
import { decodePng, type DecodedPng } from './helpers/decode-png.js';

const open = (...streams: string[]) => Document.Open(buildMultiPageTextPdf(streams));
const ink = (png: DecodedPng, left: number, top: number, width: number, height: number) =>
  Array.from({ length: height }, (_, y) =>
    Array.from({ length: width }, (_, x) => png.at(left + x, top + y)[0] < 128));

describe('Document.ToContactSheet', () => {
  it('lays out ordered and repeated pages with margins and original page labels', () => {
    const doc = open('1 0 0 rg 0 0 300 300 re f', '0 0 1 rg 0 0 300 300 re f');
    doc.SetPageLabels([{ startIndex: 0, style: 'decimal', prefix: 'Cover-' }, { startIndex: 1, prefix: 'Appendix' }]);
    const options = { pages: [2, 1, 2], columns: 2, maxSize: 64, margin: 4 };
    const png = decodePng(doc.ToContactSheet(options));
    expect(png.colorType).toBe(2);
    expect([png.width, png.height]).toEqual([140, 180]);
    expect(png.at(0, 0)).toEqual([240, 240, 240, 255]);
    expect(png.at(68, 20)).toEqual([240, 240, 240, 255]);
    expect(png.at(10, 10)).toEqual([0, 0, 255, 255]);
    expect(png.at(80, 10)).toEqual([255, 0, 0, 255]);
    expect(png.at(10, 100)).toEqual([0, 0, 255, 255]);
    expect(png.at(80, 100)).toEqual([240, 240, 240, 255]);
    const appendix = ink(png, 4, 68, 64, 20);
    expect(appendix.flat()).toContain(true);
    expect(appendix).toEqual(ink(png, 4, 156, 64, 20));
    expect(appendix).not.toEqual(ink(png, 72, 68, 64, 20));
    doc.SetPageLabels([]);
    const numbered = decodePng(doc.ToContactSheet(options));
    expect(appendix).not.toEqual(ink(numbered, 4, 68, 64, 20));
    expect(ink(numbered, 4, 68, 64, 20).flat()).toContain(true);
  });

  it('fits a rotated CropBox and clips surrounding artwork', () => {
    const doc = open('1 0 0 rg 0 0 300 300 re f 1 g 40 60 160 80 re f 0 g 40 60 40 40 re f');
    doc.Pages[0].Dict.set('CropBox', [40, 60, 200, 140]);
    doc.Pages[0].Rotate = 90;
    const png = decodePng(doc.ToContactSheet({ columns: 1, maxSize: 64, margin: 4 }));
    expect([png.width, png.height]).toEqual([72, 92]);
    expect(png.at(19, 10)).toEqual([240, 240, 240, 255]);
    expect(png.at(22, 10)).toEqual([0, 0, 0, 255]);
    expect(png.at(45, 10)).toEqual([255, 255, 255, 255]);
    expect(png.at(22, 30)).toEqual([255, 255, 255, 255]);
  });

  it('uses the physical number when Helvetica can only render part of a label', () => {
    const doc = open('');
    const numbered = doc.ToContactSheet({ maxSize: 64 });
    doc.SetPageLabels([{ startIndex: 0, prefix: '付録-42' }]);
    expect(doc.ToContactSheet({ maxSize: 64 })).toEqual(numbered);
  });

  it('charges margins, captions and repeated pages to the aggregate pixel limit', () => {
    const bytes = buildMultiPageTextPdf(['']);
    const options = { pages: [1, 1], columns: 2, maxSize: 64, margin: 4 };
    const tooSmall = Document.Open(bytes, { limits: LoadLimits.defaults.with({ maxCanvasPixels: 12879 }) });
    expect(() => tooSmall.ToContactSheet(options)).toThrow(ResourceLimitError);
    expect(() => tooSmall.ToContactSheet(options)).toThrow(expect.objectContaining({
      limit: 'maxCanvasPixels', reached: 12880, allowed: 12879,
    }));
    const exactly = Document.Open(bytes, { limits: LoadLimits.defaults.with({ maxCanvasPixels: 12880 }) });
    expect(decodePng(exactly.ToContactSheet(options)).width).toBe(140);
  });

  it.each([{ pages: [] }, { pages: [0] }, { pages: [2] }, { columns: 1.5 },
    { maxSize: Infinity }, { margin: -1 }])('rejects invalid selection or sizing %j', options => {
    expect(() => open('').ToContactSheet(options)).toThrow(/ToContactSheet:/);
  });

  it('rejects an empty document', () => {
    expect(() => open().ToContactSheet()).toThrow(RangeError);
  });
});
