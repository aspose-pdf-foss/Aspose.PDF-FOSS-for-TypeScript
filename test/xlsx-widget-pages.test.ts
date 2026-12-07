import { describe, expect, it } from 'vitest';
import { Document, PageFormat, TextField } from '../src/index.js';
import { resolveDA } from '../src/da.js';
import { normalEntry } from '../src/appearance.js';
import { parseContentStream } from '../src/content.js';
import { decodeStream } from '../src/filters.js';
import { isStream } from '../src/types.js';
import { writeXlsx } from '../src/xlsxpackage.js';
import { buildXlsxImport } from './helpers/build-xlsx-import.js';

describe('interactive worksheet pages', () => {
  it.each([PageFormat.A4, PageFormat.custom(0.1, 1)])('retains a positive clip and font on a maximum-width sheet', format => {
    const row = '<row r="2"><c r="A2"><v>4</v></c><c r="XFD2"><v>5</v></c></row>';
    const cols = '<cols><col min="1" max="16384" width="255"/></cols>';
    const doc = Document.New();
    doc.AddXlsx(buildXlsxImport(row, cols), { format, margin: 0, interactiveForms: true });
    const saved = Document.Open(doc.Save());
    const field = saved.Form.Get('S2_A2')!;
    const stream = saved.resolve(normalEntry(saved, field.Widgets[0]));
    expect(isStream(stream)).toBe(true);
    if (!isStream(stream)) return;
    const ops = parseContentStream(decodeStream(stream));
    const clip = ops.find(op => op.operator === 're')!.operands;
    const size = ops.find(op => op.operator === 'Tf')!.operands[1] as number;
    const scale = format.width / (16384 * 255 * 5.25);
    expect(Number(clip[3]) / (15 * scale)).toBeCloseTo(1, 2);
    expect(size / (11 * scale)).toBeCloseTo(1, 2);
    expect(resolveDA(saved, field.Dict, saved.Form.Dict!).size).toBe(size);
  });

  it.each([false, true])('paints a sub-point field on a wide sheet before and after an edit (wrap=%s)', wrap => {
    const style = wrap ? ' s="1"' : '';
    const row = `<row r="2"><c r="A2"${style}><v>4</v></c><c r="IV2"><v>5</v></c></row>`;
    const doc = Document.New();
    doc.AddXlsx(buildXlsxImport(row, '', wrap), { interactiveForms: true });

    const saved = Document.Open(doc.Save());
    const page = saved.Pages.at(-1)!;
    page.CropBox = page.Annotations[0].Rect!;
    expect(page.CropBox[3] - page.CropBox[1]).toBeLessThan(1);
    // Render only the cell at high magnification. Its static fill stays in the
    // backdrop, so only ink contributed by the saved appearance counts.
    const backdrop = page.ToPixels({ scale: 80, annotations: false }).data;
    const ink = (data: Uint8Array) => data.reduce((n, v, i) => n + Number(backdrop[i] - v > 100), 0);
    const before = page.ToPixels({ scale: 80 }).data;
    expect(ink(before)).toBeGreaterThan(30);
    saved.Form.Get('S2_A2')!.Value = '888';
    const after = Document.Open(saved.Save()).Pages.at(-1)!.ToPixels({ scale: 80 }).data;
    expect(ink(after)).toBeGreaterThan(ink(before));
  });

  it('places a scaled input and an entire merged input on their own pages', () => {
    const bytes = writeXlsx([{ name: 'Budget', rows: [
      ['Rate', 12],
      [{ value: 0.25, numberFormat: '0%', presentation: { bold: true, align: 'center' } }],
      [],
    ], grid: { columnWidths: [20, 20], rowHeights: [120, 100, 60] },
    merges: [{ row: 1, column: 0, rowSpan: 2, columnSpan: 2 }] }]);
    const doc = Document.New();
    doc.AddXlsx(bytes, { format: PageFormat.custom(125, 100), margin: 10, interactiveForms: true });

    const saved = Document.Open(doc.Save());
    const form = saved.Form;
    expect(form.Fields.map(f => [f.FullName, f.Value, f.ReadOnly])).toEqual([
      ['S0_B1', '12', false], ['S0_A2', '25%', false],
    ]);
    expect(saved.Pages.map(p => p.GetText().trim())).toEqual(['Rate', '']);
    const rects = [[62.5, 30, 115, 90], [10, 10, 115, 90]];
    for (const [i, field] of form.Fields.entries()) {
      const page = saved.Pages[i];
      expect(page.Annotations).toHaveLength(1);
      expect(field.Widgets).toHaveLength(1);
      const [widget] = field.Widgets;
      expect(widget).toBe(page.Annotations[0].Dict);
      expect(saved.resolve(widget.get('P'))).toBe(page.Dict);
      expect(widget.get('Rect')).toEqual(rects[i]);
      expect(page.SearchAnnotations(String(field.Value))).toHaveLength(1);
    }
    const merged = form.Fields[1];
    expect(merged.Dict.get('Q')).toBe(1);
    expect(resolveDA(saved, merged.Dict, form.Dict!)).toMatchObject({ std: 'Helvetica-Bold', size: 5.5 });
    merged.Value = '50%';
    const edited = Document.Open(saved.Save()).Pages[1];
    expect(edited.SearchAnnotations('50%')).toHaveLength(1);
    expect(edited.SearchAnnotations('25%')).toHaveLength(0);
    expect(edited.GetText().trim()).toBe('');
  });

  it('saves the formula cache as a read-only appearance independently of its calculation action', () => {
    const doc = Document.New();
    const extra = '<row r="2" ht="50"><c r="B2" s="1" t="str"><f>"Due soon"</f><v>Due soon</v></c></row>';
    doc.AddXlsx(buildXlsxImport(extra, '', true), { format: PageFormat.custom(240, 100), margin: 10, interactiveForms: true });
    const reopened = Document.Open(doc.Save());
    const form = reopened.Form;
    expect(form.Fields.map(f => [f.FullName, f.Value, f.Type, f.ReadOnly])).toEqual([
      ['S0_A3', '42', 'text', true], ['S2_B2', 'Due soon', 'text', true],
    ]);
    expect(form.Dict?.has('CO')).toBe(true);
    expect(form.Dict?.get('NeedAppearances')).toBeFalsy();
    const final = form.Fields[1];
    expect(final instanceof TextField && final.Multiline).toBe(true);
    expect(resolveDA(reopened, final.Dict, form.Dict!)).toMatchObject({
      std: 'Helvetica-Bold', size: 13, color: [1, 0, 0],
    });
    for (const [i, pageNumber] of [1, 4].entries()) {
      const field = form.Fields[i], page = reopened.Pages[pageNumber - 1];
      expect(field.Actions.calculate?.type).toBe('javascript');
      expect(field.Widgets[0].has('AA')).toBe(false);
      expect(page.Search(String(field.Value))).toHaveLength(0);
      expect(page.SearchAnnotations(i === 0 ? /42/ : /Due\s+soon/)).toHaveLength(1);
    }
  });

  it('keeps hard breaks and spaces in a wrapped cache and right-aligns each edited input line', () => {
    const rows = '<row r="2" ht="60"><c r="A2" s="1" t="str"><f>"First"</f><v>First\nSecond  item</v></c>'
      + '<c r="B2" s="1"><v>123</v></c></row>';
    const cols = '<cols><col min="1" max="2" width="32"/></cols>';
    const doc = Document.New();
    doc.AddXlsx(buildXlsxImport(rows, cols, true), { interactiveForms: true });
    const saved = Document.Open(doc.Save());
    const page = saved.Pages.at(-1)!;
    const hits = page.SearchAnnotations('First\nSecond  item');
    expect(hits).toHaveLength(1);
    expect(hits[0].quads).toHaveLength(2);
    const input = saved.Form.Get('S2_B2')!;
    const rightEdge = page.Annotations[1].Rect![2];
    expect(page.SearchAnnotations('123')[0].quads[0][2]).toBeCloseTo(rightEdge - 2, 1);
    input.Value = '1\r\n12345';
    const edited = Document.Open(saved.Save()).Pages.at(-1)!;
    const [match] = edited.SearchAnnotations('1\n12345');
    expect(match.quads).toHaveLength(2);
    for (const quad of match.quads) expect(quad[2]).toBeCloseTo(rightEdge - 2, 1);
  });
});
