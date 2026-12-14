import { describe, expect, it } from 'vitest';
import { Document } from '../src/document.js';
import { visitContent } from '../src/text.js';
import { readXlsx } from '../src/xlsxread.js';
import { ruledRows } from './helpers/build-autotag-tables.js';
import { buildTablePdf, buildTwoPageTablePdf, text } from './helpers/build-table-pdf.js';
import { buildNestedHeaderPdf, buildXlsxTablePdf } from './helpers/build-xlsx-table-pdf.js';

const head: [string, string] = ['Item', 'Count'];
const start = ruledRows(100, [head, ['Pens', '3'], ['Paper', '14']]);
const finish = ruledRows(275, [head, ['Books', '6']]);

describe('AutoTag across a table page break', () => {
  it('uses the printed header positions for a borderless table when wider data moves the whitespace cuts', () => {
    const first = text(25, 82, 'Item') + text(140, 82, 'Count')
      + text(25, 62, 'Pens') + text(140, 62, '15') + text(25, 42, 'Ink') + text(140, 42, '10');
    const rest = (x: number) => text(25, 265, 'Item') + text(x, 265, 'Count')
      + text(25, 245, 'Large envelopes') + text(x, 245, '32');
    const doc = Document.Open(buildTwoPageTablePdf(first, rest(140)));
    doc.AutoTag();
    const tree = Document.Open(doc.Save()).GetStructTree()!;
    expect(tree.Children.map(e => e.Type)).toEqual(['Table']);
    expect(tree.Children[0].Children.map(r => r.GetText())).toEqual([
      'Item\nCount', 'Pens\n15', 'Ink\n10', 'Large envelopes\n32',
    ]);
    const shifted = Document.Open(buildTwoPageTablePdf(first, rest(185)));
    expect(shifted.AutoTag().tables).toBe(2);
  });

  it('allows tagged pagination artifacts across the break, but counts the repeated header only once', () => {
    const doc = Document.Open(buildTwoPageTablePdf(start + text(135, 5, 'Page 1'), finish + text(135, 5, 'Page 2')));
    const report = doc.AutoTag({ furniture: true });
    const tree = Document.Open(doc.Save()).GetStructTree()!;
    expect(report).toMatchObject({ tables: 1, artifacts: 3 });
    expect(tree.Children.map(e => e.Type)).toEqual(['Table']);
    expect(tree.GetText()).toBe('Item\nCount\nPens\n3\nPaper\n14\nBooks\n6');
  });

  it('does not drop a nested grid just because its enclosing header repeats', () => {
    const doc = Document.Open(buildNestedHeaderPdf());
    doc.AutoTag();
    const tree = Document.Open(doc.Save()).GetStructTree()!;
    expect(tree.GetText()).toContain('P1');
    expect(tree.GetText()).toContain('P2');
  });

  it('extracts one logical table without re-detecting its continuation as a second grid', () => {
    const doc = Document.Open(buildTwoPageTablePdf(start, finish));
    doc.AutoTag();
    const saved = Document.Open(doc.Save()), tables = saved.GetTables();
    expect(tables).toHaveLength(1);
    expect(tables[0].rows.map(r => r.cells.map(c => c.text))).toEqual([
      head, ['Pens', '3'], ['Paper', '14'], ['Books', '6'],
    ]);
    expect(tables[0].pageSpans?.map(s => s.page)).toEqual([0, 1]);
    expect(tables[0].quad).toEqual(tables[0].pageSpans![0].quad);
    expect(tables[0].rows[3].cells[0].quad[1]).toBeGreaterThan(220);
    expect(saved.GetTables({ stitch: false }).map(t => t.rowCount)).toEqual([3, 1]);
    expect(saved.GetTables({ structure: 'off', stitch: false }).map(t => t.rowCount)).toEqual([3, 2]);
  });

  it('does not append empty copies of a stitched table when tagging again', () => {
    const doc = Document.Open(buildTwoPageTablePdf(start, finish));
    doc.AutoTag();
    const saved = Document.Open(doc.Save());
    const second = saved.AutoTag({ force: true });
    const tree = Document.Open(saved.Save()).GetStructTree()!;
    expect(tree.Children.map(e => e.Type)).toEqual(['Table']);
    expect(tree.GetText()).toBe('Item\nCount\nPens\n3\nPaper\n14\nBooks\n6');
    expect(second.tables).toBe(0);
  });

  it.each([false, true])('exports stitched rows once to XLSX (presentation %s)', presentation => {
    const doc = Document.Open(buildTwoPageTablePdf(start, finish));
    doc.AutoTag();
    const saved = Document.Open(doc.Save());
    const { sheets } = readXlsx(saved.ToXlsx({ presentation }));
    expect(sheets).toHaveLength(1);
    expect(sheets[0].cells.filter(c => c.column === 0).map(c => c.value)).toEqual(['Item', 'Pens', 'Paper', 'Books']);
    const selected = readXlsx(saved.ToXlsx({ pages: [2], presentation }));
    expect(selected.sheets[0].cells.map(c => c.value)).toEqual(['Books', '6']);
  });

  it('respects distinct structure owners even when column positions and cell widths match', () => {
    const doc = Document.Open(buildTwoPageTablePdf(start, start));
    doc.AutoTag();
    const saved = Document.Open(doc.Save());
    expect(saved.GetStructTree()!.Children).toHaveLength(2);
    expect(saved.GetTables()).toHaveLength(2);
    expect(readXlsx(saved.ToXlsx()).sheets).toHaveLength(2);
  });

  it('keeps a linked reprint accessible instead of marking its link label as an artifact', () => {
    const doc = Document.Open(buildTwoPageTablePdf(start, finish));
    doc.Pages[1].AddLink({ rect: [27, 257, 65, 272], action: { type: 'uri', uri: 'https://example.org/items' } });
    doc.AutoTag();
    const tree = Document.Open(doc.Save()).GetStructTree()!;
    expect(tree.Children).toHaveLength(1);
    const header = tree.Children[0].Children[3].Children[0];
    expect(header.Type).toBe('TH');
    expect(header.Children[0].Type).toBe('Link');
    expect(header.Children[0].Alt).toBe('Item');
  });

  it('rejects invalid stitch options before editing the document', () => {
    const doc = Document.Open(buildTwoPageTablePdf(start, finish));
    expect(() => doc.AutoTag({ stitch: 1 as unknown as boolean })).toThrow(TypeError);
    expect(doc.IsTagged).toBe(false);
  });

  it('reopens one table between the surrounding prose with page-local cells and a working link', () => {
    const doc = Document.Open(buildTwoPageTablePdf(text(25, 180, 'Inventory follows.') + start,
      finish + text(25, 170, 'End of inventory.')));
    doc.Pages[1].AddLink({ rect: [27, 233, 70, 249], action: { type: 'uri', uri: 'https://example.org/books' } });
    const images = doc.Pages.map(p => p.ToImage({ scale: 0.5 }));
    const report = doc.AutoTag();
    const saved = Document.Open(doc.Save()), tree = saved.GetStructTree()!;
    expect(tree.Children.map(e => e.Type)).toEqual(['P', 'Table', 'P']);
    const rows = tree.Children[1].Children;
    expect(rows.map(r => r.Children.map(c => c.GetText()))).toEqual([
      head, ['Pens', '3'], ['Paper', '14'], ['Books', '6'],
    ]);
    expect(rows.map(r => r.Children.map(c => c.Type))).toEqual([
      ['TH', 'TH'], ['TD', 'TD'], ['TD', 'TD'], ['TD', 'TD'],
    ]);
    expect(rows[0].Children[0].TableAttributes?.scope).toBe('Column');
    expect(rows[3].Children[0].Children[0]?.Type).toBe('Link');
    expect(rows[3].Children[0].Children[0]?.Alt).toBe('Books');
    expect(rows.map(r => r.Children[0].Page?.Number)).toEqual([1, 1, 1, 2]);
    for (const cell of rows.flatMap(r => r.Children)) {
      const key = cell.Page!.Dict.get('StructParents') as number;
      const item = cell.ContentItems[0];
      expect(item.kind === 'mcid' && tree.ElementFor(key, item.mcid)?.Dict).toBe(cell.Dict);
    }
    const artifacts: string[] = [];
    visitContent(saved, saved.Pages[1], { glyph: g => {
      if (g.artifact) artifacts.push(g.text);
      else expect(g.mcid).toBeDefined();
    } });
    expect(artifacts.join('')).toBe('CountItem');
    expect(saved.Pages.map(p => p.ToImage({ scale: 0.5 }))).toEqual(images);
    expect(report).toMatchObject({ tables: 1, paragraphs: 2, artifacts: 1, annotations: 1 });
    expect(saved.ToHtml().match(/<table\b/g)).toHaveLength(1);
  });

  it('continues through a headerless page and matches a later repeat against the original header', () => {
    const doc = Document.New();
    for (const source of [start, ruledRows(275, [['Ink', '4'], ['Tape', '9']], 2, 125), finish])
      doc.AddPage(Document.Open(buildTablePdf(source)).Pages[0]);
    doc.AutoTag();
    const tree = Document.Open(doc.Save()).GetStructTree()!;
    expect(tree.Children).toHaveLength(1);
    const rows = tree.Children[0].Children;
    expect(rows.map(r => r.GetText())).toEqual(['Item\nCount', 'Pens\n3', 'Paper\n14', 'Ink\n4', 'Tape\n9', 'Books\n6']);
    expect(rows.map(r => r.Children[0].Type)).toEqual(['TH', 'TD', 'TD', 'TD', 'TD', 'TD']);
  });

  it('joins only the adjacent pair among four tables with the same columns', () => {
    const doc = Document.Open(buildTwoPageTablePdf(ruledRows(270, [head, ['Before', '1']]) + start,
      finish + ruledRows(90, [head, ['After', '7']])));
    doc.AutoTag();
    const tables = Document.Open(doc.Save()).GetStructTree()!.Children;
    expect(tables.map(t => t.Children.map(r => r.Children[0].GetText()))).toEqual([
      ['Item', 'Before'], ['Item', 'Pens', 'Paper', 'Books'], ['Item', 'After'],
    ]);
  });

  it('keeps a spanning column header once with its original scope', () => {
    const doc = Document.Open(buildXlsxTablePdf());
    doc.AutoTag();
    const [table] = Document.Open(doc.Save()).GetStructTree()!.Children;
    expect(table.Children.map(r => r.GetText())).toEqual(['Register', '00123\n=1+2', '00456\nFinal']);
    expect(table.Children[0].Children[0].TableAttributes).toMatchObject({ colSpan: 2, scope: 'Column' });
  });

  it.each([
    ['new headings', start, ruledRows(275, [['City', 'Country'], ['Lima', 'Peru']])],
    ['partial header match', start, ruledRows(275, [['Item', 'Cost'], ['Pens', '4']])],
    ['changed columns', start, ruledRows(275, [head, ['Books', '6']], 15)],
    ['closing prose', start + text(20, 6, 'The end.'), finish],
    ['opening prose', start, text(25, 286, 'Next chapter') + finish],
    ['two isolated grids', ruledRows(235, [head, ['Pens', '3']]), finish],
  ])('keeps distinct tables separate with %s', (_, first, second) => {
    const doc = Document.Open(buildTwoPageTablePdf(first, second));
    doc.AutoTag();
    const tree = Document.Open(doc.Save()).GetStructTree()!;
    expect(tree.Children.filter(e => e.Type === 'Table')).toHaveLength(2);
  });

  it('breaks a chain on an empty page', () => {
    const doc = Document.New();
    for (const source of [start, '', finish]) doc.AddPage(Document.Open(buildTablePdf(source)).Pages[0]);
    expect(doc.AutoTag().tables).toBe(2);
  });

  it('can keep two independently announced tables', () => {
    const doc = Document.Open(buildTwoPageTablePdf(start, finish));
    expect(doc.AutoTag({ stitch: false })).toMatchObject({ tables: 2, artifacts: 0 });
    expect(Document.Open(doc.Save()).GetStructTree()!.Children.map(e => e.Children[0].GetText()))
      .toEqual(['Item\nCount', 'Item\nCount']);
  });
});
