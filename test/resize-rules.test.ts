import { describe, expect, it } from 'vitest';
import { Document, type PageMargins, type PageResizeRules } from '../src/index.js';
import { renderPageRgb } from '../src/raster.js';
import { buildMultiPageTextPdf } from './helpers/build-text-pdf.js';

function fixture() {
  // Paint across the crop edges. Enlarging the sheet must not uncover the bleed.
  const paint = '1 0 0 rg 0 0 300 300 re f 0 0 1 rg 20 30 10 20 re f';
  const doc = Document.Open(buildMultiPageTextPdf([paint, paint, '']));
  doc.Pages[0].CropBox = [10, 20, 110, 80];
  doc.Pages[1].CropBox = [25, 30, 75, 110];
  return doc;
}

describe('displayed page margins', () => {
  it.each([0, 90, 180, 270])('adds mixed margins without scaling or uncovering content at %i degrees', rotate => {
    const doc = fixture(), page = doc.Pages[0];
    page.Rotate = rotate;
    const original = renderPageRgb(doc, page, 1);
    const margins: PageMargins = { left: { percent: 10 }, right: 7, top: 8, bottom: { percent: 10 } };
    doc.AddPageMargins([1, 1], margins);
    const out = Document.Open(doc.Save());
    const image = renderPageRgb(out, out.Pages[0], 1);
    const left = original.width / 10, bottom = original.height / 10;
    const width = left + original.width + 7, height = 8 + original.height + bottom;
    expect([image.width, image.height, out.Pages[0].Rotate]).toEqual([width, height, rotate]);
    const expected = new Uint8Array(3 * width * height).fill(255);
    const stride = 3 * original.width;
    for (let y = 0; y < original.height; y++)
      expected.set(original.rgb.subarray(y * stride, (y + 1) * stride), 3 * ((8 + y) * width + left));
    expect(Buffer.compare(image.rgb, expected)).toBe(0);
    expect(out.Pages[1].CropBox).toEqual([25, 30, 75, 110]);
  });

  it('moves a link and the target of an incoming link with the expanded page', () => {
    const doc = fixture();
    doc.Pages[0].AddLink({ rect: [20, 30, 40, 50], action: { type: 'uri', uri: 'https://example.org/' } });
    doc.Pages[2].AddLink({ rect: [1, 2, 3, 4], action: { type: 'goto', page: 1, view: { type: 'FitH', top: 50 } } });
    doc.AddPageMargins([1], { left: 15, bottom: 4 });
    const [page, , incoming] = Document.Open(doc.Save()).Pages;
    expect(page.CropBox).toEqual([0, 0, 115, 64]);
    expect(page.Annotations[0].Rect).toEqual([25, 14, 45, 34]);
    expect(incoming.Annotations[0]).toMatchObject({ Rect: [1, 2, 3, 4], Action: { page: 1, view: { type: 'FitH', top: 34 } } });
  });
});

describe('Document.ResizePageContents', () => {
  it('solves each offset crop separately, centring fixed content between auto margins', () => {
    const doc = fixture();
    const rules: PageResizeRules = {
      pageWidth: { percent: 200 }, left: { percent: 20 }, contentWidth: 'auto', right: 10,
      contentHeight: { percent: 50 }, bottom: 'auto',
    };
    doc.ResizePageContents([2, 1, 2], rules);
    const out = Document.Open(doc.Save());
    for (const [i, width, height, left] of [[0, 200, 60, 40], [1, 100, 80, 20]]) {
      const page = out.Pages[i];
      expect(page.MediaBox).toEqual([0, 0, width, height]);
      expect(page.CropBox).toEqual(page.MediaBox);
      const { rgb } = renderPageRgb(out, page, 1);
      const pixel = (x: number, y: number) => rgb[3 * (width * y + x) + 1]; // green only on white
      expect([pixel(left - 1, height / 2), pixel(left, height / 2), pixel(width - 11, height / 2),
        pixel(width - 10, height / 2)]).toEqual([255, 0, 0, 255]);
      expect([pixel(left, height / 4 - 1), pixel(left, height / 4), pixel(left, height * 3 / 4 - 1),
        pixel(left, height * 3 / 4)]).toEqual([255, 0, 0, 255]);
    }
  });

  it('keeps links, incoming destinations and editable widgets aligned after a rotated resize', () => {
    const doc = fixture(), page = doc.Pages[0];
    page.Rotate = 90;
    page.AddLink({ rect: [20, 30, 40, 50], action: { type: 'uri', uri: 'https://example.org/' } });
    doc.Form.AddTextField({ name: 'code', page: 1, rect: [50, 40, 90, 60], value: 'A' });
    const view = { type: 'XYZ', left: 40, top: 50, zoom: 2 } as const;
    doc.SetNamedDestination('here', { page: 1, view });
    doc.Pages[2].AddLink({ rect: [1, 2, 3, 4], action: { type: 'goto', page: 1, view } });
    doc.ResizePageContents([1], {
      pageWidth: { percent: 200 }, pageHeight: 160, left: { percent: 10 }, right: 18,
      top: 20, contentHeight: 100, bottom: 'auto',
    });
    const out = Document.Open(doc.Save()), [first, , third] = out.Pages;
    // Display 60x100 -> 120x160. Raw X starts at the top margin, raw Y at the left.
    expect(first.CropBox).toEqual([0, 0, 160, 120]);
    expect(first.Rotate).toBe(90);
    expect(first.Annotations[0].Rect).toEqual([30, 27, 50, 57]);
    expect(out.Form.Get('code')?.Widgets[0].get('Rect')).toEqual([60, 42, 100, 72]);
    expect(out.Form.FindWidgets(1, [42, 60, 72, 100], { space: 'visual' })[0].field.Value).toBe('A');
    const target = { page: 1, view: { type: 'XYZ', left: 50, top: 57, zoom: 2 } };
    expect(out.GetNamedDestinations()[0].dest).toEqual(target);
    expect(third.Annotations[0]).toMatchObject({ Rect: [1, 2, 3, 4], Action: target });
  });

  it('resolves a leading auto margin and accepts consistent explicit dimensions', () => {
    const doc = fixture();
    doc.Pages[0].AddLink({ rect: [10, 20, 110, 80], action: { type: 'goto', page: 1 } });
    doc.ResizePageContents([1], { left: 'auto', contentWidth: 70, right: 10, top: 5, contentHeight: 50, bottom: 5 });
    expect(Document.Open(doc.Save()).Pages[0].Annotations[0].Rect).toEqual([20, 5, 90, 55]);
  });

  it('rejects margins that consume the whole axis even when rounding leaves a sliver', () => {
    const doc = fixture(), before = doc.Save();
    expect(() => doc.ResizePageContents([1], { left: { percent: 42 }, right: { percent: 58 } })).toThrow(RangeError);
    expect(doc.Save()).toEqual(before);
  });

  it('rejects invalid values and over- or under-constrained axes before any edit', () => {
    const doc = fixture();
    const before = doc.Save(), count = [...doc.objectEntries()].length;
    for (const bad of [{ left: -1 }, { top: { percent: NaN } }, { right: '4' }, { left: null },
      { pageWidth: Infinity }, { contentWidth: 0 }, { pageHeight: 0 }, { contentHeight: { percent: 101 } },
      { left: 30, right: 20 }, // only the second page has no space left
      { left: 10, right: 5, contentWidth: 80 }, { top: 5, bottom: 15, contentHeight: 50 }]) {
      expect(() => doc.ResizePageContents([1, 2], bad as never)).toThrow(/dimension|margin|axis|positive/i);
    }
    expect(() => doc.AddPageMargins([1, 2], { left: -10 })).toThrow(RangeError);
    expect(() => doc.ResizePageContents([1, 4], { left: 1 })).toThrow(RangeError);
    doc.ResizePageContents([], { left: 10 });
    expect([...doc.objectEntries()].length).toBe(count);
    expect(doc.Save()).toEqual(before);
  });
});
