import { describe, expect, it } from 'vitest';
import { LinkAnnotation } from '../src/annotation.js';
import { Document } from '../src/document.js';
import { renderPageRgb } from '../src/raster.js';
import { buildMultiPageTextPdf } from './helpers/build-text-pdf.js';

const source = (...streams: string[]) => Document.Open(buildMultiPageTextPdf(streams));
const text = (s: string, y: number) => `BT /F1 8 Tf 20 ${y} Td (${s}) Tj ET`;
// Asymmetry in both axes detects reversed bands as well as a lost rotation.
const paint = '0.2 0.6 0.8 rg 10 20 100 80 re f 1 0 0 rg 10 26 40 31 re f 0 0 1 rg 52 62 47 24 re f';

describe('displayed horizontal page cuts', () => {
  it.each([0, 90, 180, 270])('matches the source pixels in top-to-bottom order after reopening at rotation %i', rotate => {
    const doc = source(text('Cover', 140), paint, text('End', 140));
    const p = doc.Pages[1];
    p.CropBox = [10, 20, 110, 100];
    p.Rotate = rotate;
    const cuts = [{ page: 2, heights: [13, 51] }];
    const before = doc.Save();
    const original = renderPageRgb(doc, p, 1);
    const plan = doc.PreviewPageSlices(cuts);
    expect(plan.map(e => [e.sourcePage, e.slice])).toEqual([[1, undefined], [2, 1], [2, 2], [2, 3], [3, undefined]]);
    const out = Document.Open(doc.SlicePages(cuts).Save());
    expect(out.Pages.map(page => page.CropBox)).toEqual(plan.map(e => e.box));
    expect(out.Pages[0].GetText()).toBe('Cover');
    expect(out.Pages[4].GetText()).toBe('End');
    const edges = [0, ...cuts[0].heights, original.height];
    for (let i = 0; i < 3; i++) {
      const band = out.Pages[i + 1], image = renderPageRgb(out, band, 1);
      expect(band.MediaBox).toEqual(band.CropBox);
      expect(band.Rotate).toBe(rotate);
      expect([image.width, image.height]).toEqual([original.width, edges[i + 1] - edges[i]]);
      const stride = original.width * 3;
      expect(Buffer.compare(image.rgb, original.rgb.subarray(edges[i] * stride, edges[i + 1] * stride))).toBe(0);
    }
    // Enlarging the output boxes still leaves the other bands clipped away.
    const middle = out.Pages[2];
    middle.CropBox = p.CropBox;
    middle.MediaBox = p.CropBox;
    const expanded = renderPageRgb(out, middle, 1), stride = original.width * 3;
    expect(expanded.rgb.subarray(0, 13 * stride).every(v => v === 255)).toBe(true);
    expect(expanded.rgb.subarray(51 * stride).every(v => v === 255)).toBe(true);
    expect(Buffer.compare(expanded.rgb.subarray(13 * stride, 51 * stride), original.rgb.subarray(13 * stride, 51 * stride))).toBe(0);
    expect(doc.Save()).toEqual(before);
  });

  it('points links and bookmarks at the first band after earlier source pages have split', () => {
    const doc = source('', '', '');
    doc.Pages[2].AddLink({ rect: [1, 2, 20, 30], action: { type: 'goto', page: 2 } });
    doc.SetOutlines([{ Title: 'Middle sheet', Dest: { page: 2 } }]);
    const out = Document.Open(doc.SlicePages([{ page: 2, heights: [30] }, { page: 1, heights: [50] }]).Save());
    const link = out.Pages[4].Annotations.find(a => a instanceof LinkAnnotation);
    expect(link?.Action).toMatchObject({ type: 'goto', page: 3 });
    expect(out.GetOutlines()[0].Dest).toMatchObject({ page: 3 });
  });

  it('keeps off-band text in the copied content stream', () => {
    const doc = source(text('Top', 240) + '\n' + text('Bottom', 40));
    const result = Document.Open(doc.SlicePages([{ page: 1, heights: [120] }]).Save());
    for (const p of result.Pages) expect(p.GetText()).toMatch(/Top\s+Bottom/);
    expect(result.Pages.map(p => p.GetText({ limitToPageBounds: true }))).toEqual(['Top', 'Bottom']);
  });

  it('returns an independent copy when there are no cuts, including for an empty document', () => {
    const doc = source(text('Original', 150));
    const copy = doc.SlicePages([{ page: 1, heights: [] }]);
    copy.Pages[0].AddText('Extra', 20, 120);
    expect(doc.Pages[0].GetText()).toBe('Original');
    expect(copy.Pages[0].GetText()).toContain('Extra');
    const empty = Document.New();
    expect(empty.PreviewPageSlices([])).toEqual([]);
    expect(empty.SlicePages([]).Pages).toHaveLength(0);
  });

  it('validates every page request before copying or changing the source', () => {
    const doc = source(paint, paint), before = doc.Save();
    expect(() => doc.SlicePages([{ page: 1, heights: [30] }, { page: 2, heights: [600] }])).toThrow(RangeError);
    expect(doc.Save()).toEqual(before);
  });
});
