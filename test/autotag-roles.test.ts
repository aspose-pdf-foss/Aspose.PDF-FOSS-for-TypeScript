import { describe, expect, it } from 'vitest';
import { Document } from '../src/document.js';
import { lookupNameTree } from '../src/nametree.js';
import { visitContent } from '../src/text.js';
import { contentsPage, mathPage } from './helpers/build-autotag-roles.js';
import { buildTablePdf, buildTwoPageTablePdf, hline, text, vline } from './helpers/build-table-pdf.js';

// Inspect the ink and the reverse mapping independently of the structure's /K.
function paintedRoles(doc: Document): string[] {
  const tree = doc.GetStructTree()!, roles = new Set<string>();
  for (const page of doc.Pages) {
    const key = page.Dict.get('StructParents') as number;
    visitContent(doc, page, { glyph: g => {
      if (!g.artifact && g.text.trim())
        roles.add(g.mcid === undefined ? 'unmarked' : tree.ElementFor(key, g.mcid)?.Type ?? 'orphan');
    } });
  }
  return [...roles].sort();
}

describe('AutoTag contents entries', () => {
  it('resolves PDF 2.0 entry references only for a matching heading on the stated page', () => {
    const doc = Document.Open(buildTwoPageTablePdf(
      text(20, 230, 'First .... 2') + text(20, 216, 'Last .... 1'),
      text(20, 260, 'First', 18) + text(20, 170, 'Last', 18)));
    doc.ConvertToPdf20();
    doc.AutoTag({ headingStrategy: 'thresholds', headingThresholds: [16] });
    const [toc, first] = Document.Open(doc.Save()).GetStructTree()!.Children;
    expect(toc.Children[0].References).toEqual([first.Ref]);
    expect(toc.Children[1].References).toEqual([]);
  });

  it('keeps split entries whole, in order, with indentation and an attached link', () => {
    const doc = Document.Open(contentsPage());
    doc.Pages[0].AddLink({ rect: [54, 222, 105, 234], action: { type: 'uri', uri: 'https://example.org/' } });
    const original = doc.Pages[0].ToImage({ scale: 0.5 });
    const report = doc.AutoTag();
    const saved = Document.Open(doc.Save()), kids = saved.GetStructTree()!.Children;
    expect(kids.map(e => e.Type)).toEqual(['H1', 'TOC', 'P']);
    const entries = kids[1].Children;
    expect(entries.map(e => e.Type)).toEqual(['TOCI', 'TOCI', 'TOCI', 'TOCI']);
    expect(entries.map(e => e.GetText().replace(/[.\s]+(?=\d+$)/, ' '))).toEqual([
      '1 Introduction 3', '1.1 Materials 5', '2 Results 12', '3 Discussion 20',
    ]);
    expect(entries[1].LayoutAttributes?.startIndent).toBe(12);
    expect(entries[1].Children[0]?.Type).toBe('Link');
    expect(paintedRoles(saved)).toEqual(['H1', 'P', 'TOCI']);
    expect(saved.Pages[0].ToImage({ scale: 0.5 })).toEqual(original);
    expect(report).toMatchObject({ tocs: 1, tables: 0, lists: 0, paragraphs: 1 });
  });

  it('splits a prose block around a run of leaders even with lists and tables disabled', () => {
    const doc = Document.Open(buildTablePdf(text(20, 250, 'Read this first.')
      + text(20, 238, 'Part A .... 3') + text(20, 226, 'Part B .... 7') + text(20, 214, 'More text.')));
    doc.AutoTag({ lists: false, tables: false });
    const kids = Document.Open(doc.Save()).GetStructTree()!.Children;
    expect(kids.map(e => e.Type)).toEqual(['P', 'TOC', 'P']);
    expect(kids[1].GetText()).toBe('Part A .... 3\nPart B .... 7');
  });

  it('leaves a lone ellipsis, numbered headings and ruled cells out of the TOC', () => {
    const grid = [150, 125, 100].map(y => hline(15, 250, y)).join('')
      + [15, 160, 250].map(x => vline(x, 100, 150)).join('')
      + text(20, 132, 'Part A ....') + text(170, 132, '3')
      + text(20, 107, 'Part B ....') + text(170, 107, '7');
    const doc = Document.Open(buildTablePdf(text(20, 265, 'Wait ... 3')
      + text(20, 220, '1. First heading') + text(20, 206, '2. Next heading') + grid));
    doc.AutoTag();
    const kids = Document.Open(doc.Save()).GetStructTree()!.Children;
    expect(kids.some(e => e.Type === 'TOC')).toBe(false);
    expect(kids.at(-1)?.Type).toBe('Table');
  });
});

describe('AutoTag display formulas', () => {
  it('keeps the indices, expression and equation number together, leaving inline math in prose', () => {
    const doc = mathPage();
    const original = doc.Pages[0].ToImage({ scale: 0.5 });
    const report = doc.AutoTag();
    const saved = Document.Open(doc.Save()), kids = saved.GetStructTree()!.Children;
    expect(kids.map(e => e.Type)).toEqual(['P', 'Formula', 'P']);
    const formula = kids[1];
    expect(formula.GetText()).toContain('x = a');
    expect(formula.ActualText).toBe('f^n x = a_k + b (1)');
    expect(formula.GetText().replace(/\s/g, '').split('').sort()).toEqual('fnx=ak+b(1)'.split('').sort());
    expect(formula.LayoutAttributes?.bbox).toEqual(formula.GetBBox());
    expect(formula.LayoutAttributes?.bbox?.slice(0, 2)).toEqual([105, 201]);
    expect(kids[2].GetText()).toContain('The value of x is positive.');
    expect(paintedRoles(saved)).toEqual(['Formula', 'P']);
    expect(saved.Pages[0].ToImage({ scale: 0.5 })).toEqual(original);
    expect(report).toMatchObject({ formulas: 1, paragraphs: 2 });
  });

  it('recognizes a plain centered equation but leaves prose and underlines alone', () => {
    const doc = Document.Open(buildTablePdf(text(20, 265, 'In this case x = 3 and y = 4.')
      + text(20, 240, 'A + B is the label.') + hline(20, 50, 238)
      + text(120, 185, 'E = mc^2') + text(20, 100, 'Contact: a+b@example.org')));
    doc.AutoTag();
    const saved = Document.Open(doc.Save()), kids = saved.GetStructTree()!.Children;
    expect(kids.filter(e => e.Type === 'Formula').map(e => e.GetText())).toEqual(['E = mc^2']);
    expect(kids[2].ActualText).toBe('E = mc^2');
    expect(saved.ValidatePdfUa().Issues.map(i => i.rule)).not.toContain('IllustrationAlt');
  });

  it('owns all three lines and the short rule of a stacked calculation', () => {
    const doc = Document.Open(buildTablePdf(text(20, 260, 'Start with the amount on the first line.')
      + text(120, 190, 'Amount (line 1)', 9) + text(100, 178, 'x      0.124', 9)
      + hline(100, 155, 176) + text(120, 166, 'Result (line 2)', 9)
      + text(20, 105, 'Carry this result over.') + hline(20, 70, 103)));
    doc.AutoTag();
    const saved = Document.Open(doc.Save()), tree = saved.GetStructTree()!;
    expect(tree.Children.map(e => e.Type)).toEqual(['P', 'Formula', 'P']);
    const formula = tree.Children[1];
    expect(formula.GetText().replace(/\s+/g, ' ')).toBe('Amount (line 1) x 0.124 Result (line 2)');
    expect(formula.LayoutAttributes?.textAlign).toBe('Center');
    const page = saved.Pages[0], key = page.Dict.get('StructParents') as number;
    const owners: (string | undefined)[] = [];
    visitContent(saved, page, { path: p => owners.push(p.mcid === undefined ? undefined : tree.ElementFor(key, p.mcid)?.Type) });
    expect(owners).toEqual(['Formula', undefined]);
  });
});

describe('AutoTag footnotes', () => {
  const body = text(20, 230, 'The survey covers the first two districts.', 12)
    + text(20, 216, 'The figures include the spring estimates.', 12);
  const notes = text(25, 62, ' 1.  Measurements were made', 8)
    + text(25, 52, '      in the early morning.', 8)
    + text(25, 42, ' 2.  Figures are provisional.', 8)
    + text(5, 32, 'r=revised.', 8);

  it('keeps wrapped lines with each label, ahead of a separate legend', () => {
    const doc = Document.Open(buildTablePdf(body + notes));
    const report = doc.AutoTag();
    const saved = Document.Open(doc.Save()), kids = saved.GetStructTree()!.Children;
    expect(kids.map(e => e.Type)).toEqual(['P', 'Note', 'Note', 'P']);
    expect(kids.slice(1).map(e => e.GetText().replace(/\s+/g, ' ').trim())).toEqual([
      '1. Measurements were made in the early morning.', '2. Figures are provisional.', 'r=revised.',
    ]);
    expect(kids[1].ID).toBeTruthy();
    expect(kids[2].ID).not.toBe(kids[1].ID);
    for (const note of kids.slice(1, 3))
      expect(lookupNameTree(saved, saved.GetStructTree()!.Dict.get('IDTree')!, note.ID!)).toEqual(note.Ref);
    expect(paintedRoles(saved)).toEqual(['Note', 'P']);
    expect(report).toMatchObject({ paragraphs: 2, lists: 0, notes: 2 });
  });

  it('uses the PDF 2.0 FENote namespace and footnote attribute', () => {
    const doc = Document.Open(buildTablePdf(body + text(20, 46, '1 The dataset is public.', 8)));
    doc.ConvertToPdf20();
    doc.AutoTag();
    const saved = Document.Open(doc.Save()), note = saved.GetStructTree()!.Children.at(-1)!;
    expect(note.Type).toBe('FENote');
    expect(note.Namespace).toBe('http://iso.org/pdf2/ssn');
    expect(note.Attributes.A).toContainEqual(new Map([
      ['O', { kind: 'name', name: 'FENote' }], ['NoteType', { kind: 'name', name: 'Footnote' }],
    ]));
    expect(note.GetText()).toBe('1 The dataset is public.');
    expect(paintedRoles(saved)).toEqual(['FENote', 'P']);
    expect(saved.ValidatePdfUa(2).Issues.map(i => i.rule)).not.toContain('StandardType');
    expect(saved.ValidatePdfUa(1).Issues.map(i => i.rule)).toContain('StandardType');
  });

  it.each([false, true])('distinguishes changing running footers from genuine notes (furniture %s)', furniture => {
    const page = (n: number) => body + text(20, 47, n + ' From survey ' + n + '.', 8)
      + text(20, 9, n + ' Survey office', 8);
    const doc = Document.Open(buildTwoPageTablePdf(page(1), page(2)));
    doc.AutoTag({ furniture });
    const kids = Document.Open(doc.Save()).GetStructTree()!.Children;
    expect(kids.filter(e => e.Type === 'Note').map(e => e.GetText())).toEqual([
      '1 From survey 1.', '2 From survey 2.',
    ]);
  });

  it('rejects a label above later body text and a lone page number', () => {
    const doc = Document.Open(buildTablePdf(body + text(20, 67, '1 A small aside.', 8)
      + text(20, 38, 'More text follows.', 12) + text(150, 8, '3', 8)));
    doc.AutoTag();
    const saved = Document.Open(doc.Save());
    expect(paintedRoles(saved)).toEqual(['P']);
  });

  it('does not interpret a folio with a page count as a note', () => {
    const doc = Document.Open(buildTablePdf(body + text(130, 12, '1 of 3', 8)));
    doc.AutoTag();
    expect(paintedRoles(Document.Open(doc.Save()))).toEqual(['P']);
  });
});
