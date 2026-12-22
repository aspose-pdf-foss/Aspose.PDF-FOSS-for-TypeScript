import { describe, expect, it } from 'vitest';
import { Document, type PageSliceOptions } from '../src/index.js';
import { renderPageRgb } from '../src/raster.js';
import { buildMultiPageTextPdf } from './helpers/build-text-pdf.js';

const full: PageSliceOptions = { mode: 'fullSheet' };
const cuts = [{ page: 2, heights: [13.5, 51.5] }];

function fixture(rotation: number) {
  // At scale 2 place a black pixel row just above each break and a yellow
  // one just below. A square appearance also straddles the second seam.
  function row(distance: number): string {
    switch (rotation) {
      case 90: return `${10 + distance} 20 0.5 80 re f`;
      case 180: return `10 ${20 + distance} 100 0.5 re f`;
      case 270: return `${110 - distance - 0.5} 20 0.5 80 re f`;
      default: return `10 ${100 - distance - 0.5} 100 0.5 re f`;
    }
  }
  const paint = '0.2 0.6 0.8 rg 0 0 200 200 re f 1 0 0 rg 10 26 40 31 re f 0 0 1 rg 52 62 47 24 re f'
    + cuts[0].heights.map(d => ` 0 g ${row(d - 0.5)} 1 1 0 rg ${row(d)}`).join('');
  const doc = Document.Open(buildMultiPageTextPdf(['', paint, '']));
  const sheet = doc.Pages[1];
  sheet.CropBox = [10, 20, 110, 100];
  sheet.TrimBox = [11, 21, 109, 99];
  sheet.Rotate = rotation;
  sheet.AddSquare({ rect: [42, 42, 75, 78], fill: [0, 1, 0] });
  return doc;
}

describe('full-size continuation sheets', () => {
  it.each([
    [0, [0, 13.5], [0, 51.5]],
    [90, [-13.5, 0], [-51.5, 0]],
    [180, [0, -13.5], [0, -51.5]],
    [270, [13.5, 0], [51.5, 0]],
  ] as const)('top-aligns every band without losing or repeating seam pixels at %i degrees', (rotation, second, third) => {
    const doc = fixture(rotation), page = doc.Pages[1];
    const before = doc.Save();
    const cropped = doc.PreviewPageSlices(cuts);
    expect(doc.PreviewPageSlices(cuts, { mode: 'crop' })).toEqual(cropped);
    const plan = doc.PreviewPageSlices(cuts, full);
    expect(plan.map(({ sheet, ...entry }) => entry)).toEqual(cropped);
    expect(plan.map(p => p.sheet)).toEqual([
      undefined, ...[[0, 0], second, third].map(offset => ({ box: page.CropBox, offset })), undefined,
    ]);
    const original = renderPageRgb(doc, page, 2);
    const out = Document.Open(doc.SlicePages(cuts, full).Save());
    expect(out.Pages).toHaveLength(5);
    const rows = [0, 27, 103, original.height], stride = original.width * 3;
    for (const boundary of rows.slice(1, -1)) {
      expect([...original.rgb.subarray((boundary - 1) * stride, (boundary - 1) * stride + 3)]).toEqual([0, 0, 0]);
      expect([...original.rgb.subarray(boundary * stride, boundary * stride + 3)]).toEqual([255, 255, 0]);
    }
    for (let i = 0; i < 3; i++) {
      const current = out.Pages[i + 1];
      expect(current.MediaBox).toEqual(page.MediaBox);
      expect(current.CropBox).toEqual(page.CropBox);
      expect(current.TrimBox).toEqual(page.TrimBox);
      expect(current.Rotate).toBe(rotation);
      expect(current.Annotations).toHaveLength(0);
      const image = renderPageRgb(out, current, 2);
      expect([image.width, image.height]).toEqual([original.width, original.height]);
      const expected = new Uint8Array(original.rgb.length).fill(255);
      expected.set(original.rgb.subarray(rows[i] * stride, rows[i + 1] * stride));
      expect(Buffer.compare(image.rgb, expected), 'all pixels on band ' + (i + 1)).toBe(0);
    }
    expect(doc.Save()).toEqual(before);
  });

  it('retains the first-band destination and the editable field on a whole page', () => {
    const doc = fixture(90);
    doc.Form.AddTextField({ name: 'cut', page: 2, rect: [15, 25, 55, 45], value: 'A' });
    doc.Form.AddTextField({ name: 'whole', page: 3, rect: [10, 40, 100, 60], value: 'B' });
    doc.Pages[2].AddLink({ rect: [1, 1, 10, 10], action: { type: 'goto', page: 2 } });
    doc.SetOutlines([{ Title: 'Part', Dest: { page: 2 } }]);
    const out = Document.Open(doc.SlicePages([...cuts, { page: 1, heights: [50] }], full).Save());
    expect(out.Pages).toHaveLength(6);
    expect(out.GetOutlines()[0].Dest).toMatchObject({ page: 3 });
    expect(out.Pages[5].Annotations).toContainEqual(expect.objectContaining({ Action: expect.objectContaining({ page: 3 }) }));
    expect(out.Form.Get('cut')).toBeUndefined();
    out.Form.Get('whole')!.Value = 'Edited';
    expect(Document.Open(out.Save()).Form.Get('whole')?.Value).toBe('Edited');
    expect(doc.Form.Get('whole')?.Value).toBe('B');
  });

  it('validates modes and every cut against the displayed page before copying', () => {
    const doc = fixture(270), before = doc.Save();
    for (const heights of [[0], [-1], [100], [101], [5, 5], [10, 5], [NaN], [Infinity]]) {
      const invalid = [{ page: 1, heights: [20] }, { page: 2, heights }];
      expect(() => doc.PreviewPageSlices(invalid, full)).toThrow(RangeError);
      expect(() => doc.SlicePages(invalid, full)).toThrow(RangeError);
    }
    for (const bad of [null, [], { mode: 'stretch' }, { mode: null }]) {
      expect(() => doc.PreviewPageSlices([], bad as never)).toThrow(TypeError);
      expect(() => doc.SlicePages(cuts, bad as never)).toThrow(TypeError);
    }
    expect(doc.PreviewPageSlices([{ page: 2, heights: [] }], full)).toEqual(doc.PreviewPageSlices([]));
    expect(doc.Save()).toEqual(before);
  });
});
