import { describe, expect, it } from 'vitest';
import { Document, LoadLimits, PageFormat, ResourceLimitError } from '../src/index.js';
import { writeXlsx } from '../src/xlsxpackage.js';
import { buildXlsxImport } from './helpers/build-xlsx-import.js';
import { decodePng } from './helpers/decode-png.js';

const layout = { format: PageFormat.custom(240, 100), margin: 10 };

describe('Document.AddXlsx', () => {
  it('creates a static page for an empty worksheet', () => {
    const doc = Document.New();
    const { pages } = doc.AddXlsx(writeXlsx([{ name: 'Blank', rows: [] }]));
    expect(pages).toHaveLength(1);
    const saved = Document.Open(doc.Save());
    expect(saved.Pages).toHaveLength(1);
    expect(saved.Pages[0].GetText().trim()).toBe('');
    expect(saved.Form.Fields).toEqual([]);
  });

  it('preserves existing pages and appends cached values in workbook and row order', () => {
    const doc = Document.New();
    doc.AddPage().page.AddText('Cover', 20, 40);
    const result = doc.AddXlsx(buildXlsxImport(), layout);
    expect(result.pages.map(p => p.Number)).toEqual([2, 3, 4, 5]);
    expect(result.skipped).toEqual([]);

    const saved = Document.Open(doc.Save());
    const texts = saved.Pages.map(p => p.GetText().trim().split(/\s+/));
    expect(texts[0]).toEqual(['Cover']);
    expect(texts[1]).toHaveLength(4);
    expect(texts[1]).toEqual(expect.arrayContaining(['Sales', 'Left', 'Right', '42']));
    expect(texts.slice(2)).toEqual([['Next'], [''], ['Last']]);
    expect(saved.Pages.slice(1).map(p => p.MediaBox)).toEqual(Array(4).fill([0, 0, 240, 100]));
    expect(saved.Form.Fields).toEqual([]);
    expect(saved.Pages.flatMap(p => p.Annotations.filter(a => a.Subtype === 'Widget'))).toEqual([]);
  });

  it('paints the merged range at the worksheet dimensions and keeps its font and RGB colors', () => {
    const doc = Document.New();
    doc.AddXlsx(buildXlsxImport(), layout);
    const page = Document.Open(doc.Save()).Pages[0];
    const fragments = page.GetTextFragments();
    const title = fragments.find(f => f.text === 'Sales')!;
    expect(title.bold).toBe(true);
    expect(title.fontSize).toBeCloseTo(13, 1);
    const left = fragments.find(f => f.text === 'Left')!;
    const right = fragments.find(f => f.text === 'Right')!;
    expect(Math.abs(right.quad[0] - left.quad[0] - 52.5)).toBeLessThan(1);

    const pixels = decodePng(page.ToImage({ scale: 1 }));
    // At 72 dpi the merged fill spans x=10..157 and y=10..36 from the top.
    // The sample at x=150 is well inside column B, far from the title glyphs.
    expect(pixels.at(150, 34)).toEqual([255, 255, 0, 255]);
    expect(pixels.at(150, 38).slice(0, 3)).toEqual([255, 255, 255]);
    expect(pixels.at(162, 34).slice(0, 3)).toEqual([255, 255, 255]);
    let redInk = 0;
    for (let y = 10; y < 36; y++) {
      for (let x = 10; x < 78; x++) {
        const [r, g, b] = pixels.at(x, y);
        if (r > 200 && g < 80 && b < 80) redInk++;
      }
    }
    expect(redInk).toBeGreaterThan(5);
  });

  it('places the picture relative to its cell on the continuation page', () => {
    const doc = Document.New();
    doc.AddXlsx(buildXlsxImport(), layout);
    const pages = Document.Open(doc.Save()).Pages;
    const images = pages.flatMap(p => p.GetImagePlacements());
    expect(images).toHaveLength(1);
    expect(images[0].page).toBe(2);
    // B4 begins at x=62.5 and is the first row on page 2. Add (7,5) pt
    // from that cell's top-left, then convert the 16x9 rectangle to PDF axes.
    const expected = [69.5, 76, 85.5, 85];
    images[0].bounds.forEach((v, i) => expect(Math.abs(v - expected[i])).toBeLessThan(0.5));
    expect(decodePng(pages[1].ToImage({ scale: 1 })).at(77, 19)).toEqual([0, 0, 255, 255]);
  });

  it('keeps a vertical merge and its neighboring rows together on the continuation page', () => {
    const bytes = writeXlsx([{ name: 'Merged', rows: [['First'], ['Group', 'One'], [null, 'Two']],
      merges: [{ row: 1, column: 0, rowSpan: 2, columnSpan: 1 }],
      grid: { rowHeights: [40, 30, 30], columnWidths: [12, 12] } }]);
    const doc = Document.New();
    doc.AddXlsx(bytes, layout);
    const pages = Document.Open(doc.Save()).Pages;
    expect(pages).toHaveLength(2);
    expect(pages[0].GetText().trim()).toBe('First');
    expect(pages[1].GetText().trim().split(/\s+/).sort()).toEqual(['Group', 'One', 'Two']);
  });

  it('reports an unreadable embedded picture without creating pages for its anchor', () => {
    const bytes = writeXlsx([{ name: 'Summary', rows: [['Total']], pictures: [{
      x: 10, y: 200, width: 20, height: 15, angle: 0, flipV: false,
      media: { mediaType: 'image/jpeg', bytes: Uint8Array.of(0xff, 0xd8, 0xff, 0xd9) },
    }] }]);
    const doc = Document.New();
    const result = doc.AddXlsx(bytes, layout);
    expect(result.pages).toHaveLength(1);
    expect(result.skipped).toEqual([{ sheet: 'Summary', reason: expect.stringMatching(/JPEG/i) }]);
    expect(Document.Open(doc.Save()).Pages[0].GetText().trim()).toBe('Total');
  });

  it('reports an unsupported cell and an uncached formula at their worksheet addresses', () => {
    const cells = '<row r="2"><c r="A2" t="future"><v>99</v></c><c r="B2"><f>123+456</f></c></row>';
    const doc = Document.New();
    const { skipped } = doc.AddXlsx(buildXlsxImport(cells), layout);
    expect(skipped).toEqual([
      { sheet: 'End', address: 'A2', reason: 'unsupported-cell-type' },
      { sheet: 'End', address: 'B2', reason: 'uncached-formula' },
    ]);
    expect(Document.Open(doc.Save()).Pages.at(-1)!.GetText().trim()).toBe('Last');
  });

  it('uses the row and column font defaults for populated cells and honors an explicit cell style', () => {
    const rows = '<row r="2" s="1" customFormat="1"><c r="A2" t="str"><v>Row</v></c>'
      + '<c r="B2" s="0" t="str"><v>Plain</v></c></row>'
      + '<row r="3"><c r="B3" t="str"><v>Column</v></c></row>';
    const cols = '<cols><col min="2" max="2" style="1"/></cols>';
    const doc = Document.New();
    doc.AddXlsx(buildXlsxImport(rows, cols), layout);
    const fragments = Document.Open(doc.Save()).Pages.at(-1)!.GetTextFragments();
    for (const label of ['Row', 'Column']) expect(fragments.find(f => f.text === label)?.bold).toBe(true);
    expect(fragments.find(f => f.text === 'Plain')?.bold).toBeFalsy();
  });

  it('refuses an oversized sparse grid on a later sheet before appending any worksheet pages', () => {
    const options = { ...layout, limits: LoadLimits.defaults.with({ maxContainerItems: 256 }) };
    expect(Document.New().AddXlsx(buildXlsxImport(), options).pages).toHaveLength(4);
    const sparse = buildXlsxImport('<row r="1048576"><c r="XFD1048576"><v>1</v></c></row>');
    const doc = Document.New();
    doc.AddPage().page.AddText('Cover', 20, 40);
    expect(() => doc.AddXlsx(sparse, options)).toThrow(ResourceLimitError);
    expect(Document.Open(doc.Save()).Pages.map(p => p.GetText().trim())).toEqual(['Cover']);
  });

  it('rejects margins that are nonfinite, negative, or leave no drawing area before appending pages', () => {
    const bytes = buildXlsxImport();
    const doc = Document.New();
    for (const margin of [NaN, -1, 50]) {
      expect(() => doc.AddXlsx(bytes, { ...layout, margin })).toThrow(/margin/i);
      expect(doc.Pages).toHaveLength(0);
    }
  });
});
