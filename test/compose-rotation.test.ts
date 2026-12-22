import { describe, expect, it } from 'vitest';
import { Document, PageFormat } from '../src/index.js';
import { renderPageRgb } from '../src/raster.js';
import { buildMultiPageTextPdf } from './helpers/build-text-pdf.js';

// A 100 × 70 crop with a red mark 10 units from the left and 20 from the bottom.
// Neither the crop nor the mark is symmetric under a half turn.
function source(rotation: number): Document {
  const doc = Document.Open(buildMultiPageTextPdf(['1 0 0 rg 21 43 20 10 re f']));
  doc.Pages[0].CropBox = [11, 23, 111, 93];
  doc.Pages[0].Rotate = rotation;
  return doc;
}

function reopenedPixels(doc: Document) {
  const out = Document.Open(doc.Save());
  return renderPageRgb(out, out.Pages[0], 1);
}

describe('displayed orientation of imported pages', () => {
  it.each([0, 90, 180, 270])('matches every source pixel after NUp at %i°', rotation => {
    const doc = source(rotation);
    const original = renderPageRgb(doc, doc.Pages[0], 1);
    const pageSize: [number, number] = rotation === 90 || rotation === 270 ? [70, 100] : [100, 70];
    const sheet = reopenedPixels(doc.NUp(1, 1, { pageSize }));
    expect([sheet.width, sheet.height]).toEqual(pageSize);
    expect(Buffer.compare(sheet.rgb, original.rgb)).toBe(0);
  });

  it('places page one clockwise in the right cell of a booklet cover', () => {
    const cover = reopenedPixels(source(90).Booklet({ pageSize: [140, 100] }));
    // At 90° the mark covers columns 20..29 and rows 10..29 within its cell.
    const pixel = (15 * cover.width + 70 + 25) * 3;
    expect([...cover.rgb.subarray(pixel, pixel + 3)]).toEqual([255, 0, 0]);
  });

  it('overlays a 270° page at its displayed orientation', () => {
    const doc = source(270);
    const target = Document.New(PageFormat.custom(70, 100));
    target.Overlay(doc);
    expect(Buffer.compare(reopenedPixels(target).rgb, renderPageRgb(doc, doc.Pages[0], 1).rgb)).toBe(0);
  });

  it('adds a stamp rotation to the source rotation', () => {
    const doc = source(270);
    const target = Document.New(PageFormat.custom(100, 70));
    target.Pages[0].StampWith(doc.Pages[0], { rotate: 90 });
    const upright = source(0);
    expect(Buffer.compare(reopenedPixels(target).rgb, renderPageRgb(upright, upright.Pages[0], 1).rgb)).toBe(0);
  });
});
