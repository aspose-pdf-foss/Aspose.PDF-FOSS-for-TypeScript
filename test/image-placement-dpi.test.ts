import { expect, it } from 'vitest';
import { Document, LoadLimits, ResourceLimitError } from '../src/index.js';
import { buildImagePlacementPdf } from './helpers/build-image-placement-pdf.js';

it('measures each draw along its transformed image axes and flags only the enlarged occurrence', () => {
  const [blank, page] = Document.Open(buildImagePlacementPdf()).Pages;
  expect(blank.GetImagePlacements()).toEqual([]);
  expect(page.GetImagePlacements({ minDpi: 72 })).toEqual([
    { page: 2, kind: 'xobject', bounds: [20, 28, 23, 34], dpiX: 72, dpiY: 360, belowMinDpi: false },
    { page: 2, kind: 'inline', bounds: [9, 20, 10, 21], dpiX: 72, dpiY: 72, belowMinDpi: false },
    { page: 2, kind: 'xobject', bounds: [50, 56, 56, 68], dpiX: 36, dpiY: 180, belowMinDpi: true },
  ]);
  expect(page.GetImagePlacements().map(p => p.belowMinDpi)).toEqual([false, false, false]);
});

it('uses the default page unit and compares the vertical axis independently', () => {
  const page = Document.Open(buildImagePlacementPdf()).Pages[1];
  page.Dict.delete('UserUnit');
  page.Images[0].Dict.set('Height', 1);
  expect(page.GetImagePlacements({ minDpi: 100 })[0]).toMatchObject({
    dpiX: 144, dpiY: 36, belowMinDpi: true,
  });
});

it('resolves indirect numeric coefficients in form matrices', () => {
  const page = Document.Open(buildImagePlacementPdf('9 0 R 4 0 -2 0 0')).Pages[1];
  expect(page.GetImagePlacements()[0]).toMatchObject({
    dpiX: 72, dpiY: 360, bounds: [20, 28, 23, 34],
  });
});

it('visits deeply nested forms and raises the configured limit before returning a partial audit', () => {
  const bytes = buildImagePlacementPdf(undefined, 8);
  expect(Document.Open(bytes).Pages[1].GetImagePlacements().map(p => p.dpiX)).toEqual([72, 72, 36]);
  const limited = Document.Open(bytes, { limits: LoadLimits.defaults.with({ maxNestingDepth: 9 }) });
  expect(() => limited.Pages[1].GetImagePlacements()).toThrow(ResourceLimitError);
});

it('keeps an occurrence with an invalid dimension and reports its measurable axis', () => {
  const page = Document.Open(buildImagePlacementPdf()).Pages[1];
  page.Images[0].Dict.delete('Width');
  expect(page.GetImagePlacements({ minDpi: 400 })[0]).toMatchObject({
    dpiX: null, dpiY: 360, belowMinDpi: true,
  });
});

it('reports a collapsed image axis as unmeasurable without flagging the other axis', () => {
  const page = Document.Open(buildImagePlacementPdf('3 4 0 0 0 0')).Pages[1];
  expect(page.GetImagePlacements({ minDpi: 72 })[0]).toMatchObject({
    dpiX: 72, dpiY: null, belowMinDpi: false,
  });
});

it('rejects invalid page units and nonpositive or nonfinite thresholds', () => {
  const page = Document.Open(buildImagePlacementPdf()).Pages[1];
  for (const minDpi of [0, -1, NaN, Infinity]) {
    expect(() => page.GetImagePlacements({ minDpi })).toThrow(RangeError);
  }
  page.Dict.set('UserUnit', 0);
  expect(() => page.GetImagePlacements()).toThrow(RangeError);
});
