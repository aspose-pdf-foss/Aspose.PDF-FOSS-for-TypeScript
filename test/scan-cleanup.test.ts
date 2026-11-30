import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { Document } from '../src/document.js';
import { renderPageRgb } from '../src/raster.js';
import { LoadLimits } from '../src/loadlimits.js';
import { ResourceLimitError } from '../src/errors.js';
import { buildMultiPageTextPdf } from './helpers/build-text-pdf.js';

const source = (...streams: string[]) => Document.Open(buildMultiPageTextPdf(streams));
const reopen = (d: Document) => Document.Open(d.Save());
const red = '1 0 0 rg 15 30 30 20 re f';
const spread = { columns: 2, rows: 1, gutter: 4 };

describe('scan cleanup and grid extraction', () => {
  it('requires explicit duplicate choices with a surviving pixel-identical page in the selection', () => {
    const d = source(red, '', red + ' BT /F1 12 Tf 3 Tr (OCR) Tj ET', red);
    expect(d.PreviewScanCleanup().map(p => p.sourcePage)).toEqual([1, 2, 3, 4]);
    const options = { dropDuplicates: [1, 4] };
    expect(d.PreviewScanCleanup(options).map(p => p.sourcePage)).toEqual([2, 3]);
    const out = reopen(d.ApplyScanCleanup(options));
    expect(out.Pages).toHaveLength(2);
    expect(out.Pages[1].GetText()).toContain('OCR');
    for (const dropDuplicates of [[2], [1, 3, 4], [0]])
      expect(() => d.ApplyScanCleanup({ dropDuplicates })).toThrow(RangeError);
    expect(() => d.ApplyScanCleanup({ pages: [1, 2], dropDuplicates: [1] })).toThrow(RangeError);
  });

  it('crops to ink plus a clamped margin while preserving blank sheets and editable fields', () => {
    const d = source(red, '', '');
    d.Pages[0].CropBox = [14, 20, 100, 80];
    d.Pages[0].Rotate = 270;
    d.Form.AddTextField({ name: 'comment', page: 3, rect: [20, 20, 100, 50], value: 'draft' });
    const before = d.Save();
    const options = { cropMargin: 3, dpi: 144 };
    const plan = d.PreviewScanCleanup(options);
    expect(plan[0].box).toEqual([14, 27, 48, 53]);
    expect(plan[1].box).toEqual([0, 0, 300, 300]);
    const out = reopen(d.ApplyScanCleanup(options));
    expect(out.Pages.map(p => p.CropBox)).toEqual(plan.map(p => p.box));
    expect(out.Pages[0].Rotate).toBe(270);
    out.Form.Get('comment')!.Value = 'edited';
    expect(reopen(out).Form.Get('comment')?.Value).toBe('edited');
    expect(d.Save()).toEqual(before);
  });

  it('measures newly authored embedded glyphs exactly as they render after saving', () => {
    const make = () => {
      const d = source('');
      const font = d.AddFont(readFileSync('fonts/LiberationSans-Regular.ttf'));
      d.Pages[0].AddText('Monday', 20, 50, { font, fontSize: 26 });
      return d;
    };
    const d = make(), saved = reopen(make());
    const box = saved.InspectScans().pages[0].inkBounds;
    expect(box).not.toBeNull();
    expect(d.InspectScans().pages[0].inkBounds).toEqual(box);
    expect(d.PreviewScanCleanup({ cropMargin: 0 })[0].box).toEqual(box);
    const out = reopen(d.ApplyScanCleanup({ cropMargin: 0 }));
    expect(out.Pages[0].CropBox).toEqual(box);
    expect(out.Pages[0].GetText()).toBe('Monday');
  });

  it.each([
    [0, [10, 20, 58, 80], [62, 20, 110, 80]],
    [90, [10, 20, 110, 48], [10, 52, 110, 80]],
    [180, [62, 20, 110, 80], [10, 20, 58, 80]],
    [270, [10, 52, 110, 80], [10, 20, 110, 48]],
  ] as const)('maps both displayed spread halves through rotation %i and the crop origin', (rotation, left, right) => {
    const d = source(red);
    d.Pages[0].CropBox = [10, 20, 110, 80];
    d.Pages[0].Rotate = rotation;
    const plan = d.PreviewScanCleanup({ grid: spread });
    expect(plan.map(p => p.box)).toEqual([left, right]);
    const out = reopen(d.ApplyScanCleanup({ grid: spread }));
    expect(out.Pages.map(p => p.MediaBox)).toEqual([left, right]);
    expect(out.Pages.map(p => p.CropBox)).toEqual([left, right]);
  });

  it('orders grid cells by displayed row or column after trimming margins', () => {
    const d = source('0 g 50 40 100 40 re f');
    const grid = { columns: 2, rows: 2, gutter: 4 };
    const plan = d.PreviewScanCleanup({ cropMargin: 0, grid });
    expect(plan.map(p => p.box)).toEqual([[50,62,98,80], [102,62,150,80], [50,40,98,58], [102,40,150,58]]);
    const opts = { cropMargin: 0, grid: { ...grid, order: 'column' as const } };
    const columns = d.PreviewScanCleanup(opts);
    expect(columns.map(p => [p.row, p.column])).toEqual([[1,1], [2,1], [1,2], [2,2]]);
    expect(reopen(d.ApplyScanCleanup(opts)).Pages.map(p => p.CropBox)).toEqual(columns.map(p => p.box));
  });

  it('clips visible stamp and widget appearances across the gutter and leaves the source interactive', () => {
    const d = source(red);
    const page = d.Pages[0];
    page.CropBox = [10, 20, 110, 80];
    page.AddStamp({ rect: [25, 52, 90, 72], text: 'STAMP', color: [0, 0, 1] });
    d.Form.AddTextField({ name: 'value', page: 1, rect: [30, 25, 95, 49], value: 'visible' });
    const hidden = page.AddSquare({ rect: [10, 20, 110, 80], fill: [0, 1, 0] });
    hidden.Hidden = true;
    const before = d.Save();
    const original = renderPageRgb(d, page, 1);
    const out = reopen(d.ApplyScanCleanup({ grid: spread }));
    expect(out.Form.Fields).toHaveLength(0);
    for (const [i, cell] of out.Pages.entries()) {
      expect(cell.Annotations).toHaveLength(0);
      const image = renderPageRgb(out, cell, 1);
      expect([image.width, image.height]).toEqual([48, 60]);
      for (let y = 0; y < 60; y++) {
        const offset = (y * 100 + i * 52) * 3;
        expect(Buffer.compare(image.rgb.subarray(y * 144, (y + 1) * 144), original.rgb.subarray(offset, offset + 144))).toBe(0);
      }
    }
    // Expanding the output boxes must not reveal the neighboring cell or gutter.
    out.Pages[1].MediaBox = page.CropBox;
    out.Pages[1].CropBox = page.CropBox;
    const expanded = renderPageRgb(out, out.Pages[1], 1);
    for (let y = 0; y < 60; y++)
      expect(expanded.rgb.subarray(y * 300, y * 300 + 52 * 3).every(v => v === 255)).toBe(true);
    expect(d.Form.Get('value')?.Value).toBe('visible');
    expect(d.Save()).toEqual(before);
  });

  it('validates selections and geometry before copying', () => {
    const d = source(red);
    expect(d.PreviewScanCleanup({ pages: [] })).toEqual([]);
    expect(d.ApplyScanCleanup({ pages: [] }).Pages).toHaveLength(0);
    for (const grid of [{ rows: 0, columns: 2 }, { rows: 1, columns: 2, gutter: 300 }, { rows: 1, columns: 2, gutter: -1 }])
      expect(() => d.ApplyScanCleanup({ grid })).toThrow(RangeError);
    expect(() => d.ApplyScanCleanup({ cropMargin: -1 })).toThrow(RangeError);
    const bounded = Document.Open(d.Save(), { limits: LoadLimits.defaults.with({ maxObjects: 100 }) });
    expect(() => bounded.PreviewScanCleanup({ grid: { rows: 11, columns: 10 } })).toThrow(ResourceLimitError);
    d.Pages[0].CropBox = [1e16, 0, 1e16 + 2, 10];
    expect(() => d.PreviewScanCleanup({ grid: { rows: 1, columns: 2 } })).toThrow(RangeError);
  });

  it('bakes a visible barcode before removing the page supplying its field values', () => {
    const d = source('', '');
    d.Form.AddTextField({ name: 'zip', page: 1, rect: [5, 5, 90, 35], value: '90210' });
    d.Form.AddBarcodeField({ name: 'code', page: 2, rect: [10, 30, 290, 120] });
    const expected = renderPageRgb(d, d.Pages[1], 1).rgb;
    expect(expected.some(v => v < 100)).toBe(true);
    const out = reopen(d.ApplyScanCleanup({ pages: [2], grid: { columns: 1, rows: 1 } }));
    expect(Buffer.compare(renderPageRgb(out, out.Pages[0], 1).rgb, expected)).toBe(0);
  });
});
