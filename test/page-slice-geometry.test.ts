import { describe, expect, it } from 'vitest';
import { Document } from '../src/document.js';
import { ResourceLimitError } from '../src/errors.js';
import { LoadLimits } from '../src/loadlimits.js';
import { previewPageSlices, type PageSliceCut } from '../src/pageslices.js';
import { buildMultiPageTextPdf } from './helpers/build-text-pdf.js';

const source = (...streams: string[]) => Document.Open(buildMultiPageTextPdf(streams));

describe('previewing unequal page slices', () => {
  it.each([
    [0, [[10, 74.75, 110, 80], [10, 57.5, 110, 74.75], [10, 20, 110, 57.5]]],
    [90, [[10, 20, 15.25, 80], [15.25, 20, 32.5, 80], [32.5, 20, 110, 80]]],
    [180, [[10, 20, 110, 25.25], [10, 25.25, 110, 42.5], [10, 42.5, 110, 80]]],
    [270, [[104.75, 20, 110, 80], [87.5, 20, 104.75, 80], [10, 20, 87.5, 80]]],
  ] as const)('measures from the displayed top in page units at %i degrees', (rotation, boxes) => {
    const doc = source('');
    doc.Pages[0].CropBox = [10, 20, 110, 80];
    doc.Pages[0].Rotate = rotation;
    doc.Pages[0].Dict.set('UserUnit', 2);
    expect(previewPageSlices(doc, [{ page: 1, heights: [5.25, 22.5] }])).toEqual(
      boxes.map((box, i) => ({ sourcePage: 1, slice: i + 1, box })));
  });

  it('keeps unsliced pages whole and orders output by source page', () => {
    const doc = source('', '', '', '');
    const cuts = Object.freeze([
      { page: 4, heights: Object.freeze([200]) }, { page: 3, heights: [] }, { page: 1, heights: [100] },
    ]);
    const before = doc.Save();
    expect(previewPageSlices(doc, cuts).map(p => [p.sourcePage, p.slice])).toEqual(
      [[1, 1], [1, 2], [2, undefined], [3, undefined], [4, 1], [4, 2]]);
    expect(previewPageSlices(doc, [])).toEqual([1, 2, 3, 4].map(sourcePage => (
      { sourcePage, box: [0, 0, 300, 300] })));
    expect(doc.Save()).toEqual(before);
  });

  it('preserves exact outer coordinates with reversed corners and widely separated magnitudes', () => {
    const doc = source('');
    doc.Pages[0].CropBox = [0.125, 0.25, -1e18, -1e17];
    doc.Pages[0].Rotate = 180;
    expect(previewPageSlices(doc, [{ page: 1, heights: [64] }]).map(p => p.box)).toEqual([
      [-1e18, -1e17, 0.125, -1e17 + 64], [-1e18, -1e17 + 64, 0.125, 0.25],
    ]);
  });

  it('rejects duplicate or invalid page selections, including an empty second request', () => {
    const doc = source('');
    for (const page of [0, 2, -1, 1.5, NaN, Infinity])
      expect(() => previewPageSlices(doc, [{ page, heights: [] }])).toThrow(RangeError);
    expect(() => previewPageSlices(doc, [{ page: 1, heights: [10] }, { page: 1, heights: [] }])).toThrow(RangeError);
    for (const cuts of [null, {}, [null], [{ page: 1 }], [{ page: 1, heights: '12' }]])
      expect(() => previewPageSlices(doc, cuts as readonly PageSliceCut[])).toThrow(TypeError);
  });

  it('rejects unordered, repeated, nonfinite and exterior cut heights using the rotated CropBox', () => {
    const doc = source('');
    doc.Pages[0].CropBox = [10, 20, 70, 120];
    doc.Pages[0].Rotate = 90;
    for (const heights of [[0], [-4], [60], [65], [8, 8], [5, 3], [NaN], [Infinity]])
      expect(() => previewPageSlices(doc, [{ page: 1, heights }])).toThrow(RangeError);
  });

  it('rejects a cut when distinct heights or an outer edge round to the same source coordinate', () => {
    const doc = source('');
    doc.Pages[0].CropBox = [1e16, 20, 1e16 + 32, 80];
    doc.Pages[0].Rotate = 90;
    for (const heights of [[1], [8, 8.25], [31.75]])
      expect(() => previewPageSlices(doc, [{ page: 1, heights }])).toThrow(RangeError);
  });

  it('rejects empty or unrepresentable CropBox dimensions', () => {
    const doc = source('');
    for (const box of [[1, 1, 2, 1], [-1e308, 0, 1e308, 30]]) {
      doc.Pages[0].CropBox = box;
      expect(() => previewPageSlices(doc, [{ page: 1, heights: [1] }])).toThrow(RangeError);
    }
  });

  it('can copy a whole page with a zero-height CropBox alongside a valid cut', () => {
    const doc = source('', '');
    doc.Pages[0].CropBox = [10, 20, 100, 20];
    const result = doc.SlicePages([{ page: 2, heights: [25] }]);
    expect(result.Pages).toHaveLength(3);
    expect(result.Pages[0].CropBox).toEqual([10, 20, 100, 20]);
    expect(doc.SlicePages([]).Pages[0].CropBox).toEqual([10, 20, 100, 20]);
  });

  it('checks the projected page count against the load limit before walking the cut array', () => {
    const doc = Document.Open(buildMultiPageTextPdf(['', '']), { limits: LoadLimits.defaults.with({ maxObjects: 100 }) });
    expect(() => previewPageSlices(doc, [{ page: 2, heights: new Array<number>(99) }])).toThrow(ResourceLimitError);
  });
});
