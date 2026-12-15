import { describe, expect, it } from 'vitest';
import { Document } from '../src/document.js';
import type { Rect } from '../src/text.js';
import { ruledRows } from './helpers/build-autotag-tables.js';
import { buildOcgRenderPdf } from './helpers/build-ocg-render-pdf.js';
import { buildTablePdf, buildTwoPageTablePdf, rotate, text } from './helpers/build-table-pdf.js';

const doc = (stream: string) => Document.Open(buildTablePdf(stream));
const upper: Rect = [0, 255, 300, 275], lower: Rect = [0, 235, 300, 250];

describe('CompareText area filters', () => {
  const before = () => doc(text(20, 260, 'Heading') + text(20, 240, 'old') + text(20, 220, 'Footer'));
  const after = () => doc(text(20, 260, 'new') + text(20, 240, 'Moved') + text(20, 220, 'Footer'));

  it.each(['document', 'pages'] as const)('excludes a moved header and a common footer in %s mode', mode => {
    const exclude: Rect[] = [[0, 215, 300, 230]];
    const result = before().CompareText(after(), { mode, exclude, oldExclude: [upper], newExclude: [lower] });
    expect(result.changes.map(c => [c.oldText, c.newText])).toEqual([['old', ''], ['', 'new']]);
    expect(exclude).toHaveLength(1);
  });

  it('overrides the shared region only on the specified side', () => {
    for (const options of [{ region: lower, newRegion: upper }, { region: upper, oldRegion: lower }]) {
      const r = before().CompareText(after(), { ...options, granularity: 'character' });
      expect(r.stats).toMatchObject({ oldTokens: 3, newTokens: 3 });
      expect(r.changes.map(c => [c.oldText, c.newText])).toEqual([['old', ''], ['', 'new']]);
    }
  });

  it('validates filters even with no pages', () => {
    const empty = Document.New();
    for (const [name, value] of Object.entries({
      oldRegion: [0, 0, 3], newRegion: [0, 0, Infinity, 4], oldExclude: upper,
      newExclude: [new Array(4)], excludeTables: 1,
    })) {
      expect(() => empty.CompareText(empty, { [name]: value })).toThrow(new RegExp(name));
    }
  });
});

describe('CompareText table exclusion', () => {
  it('detects each table independently and preserves adjacent prose and its review marks', () => {
    const a = doc(ruledRows(200, [['Item', 'Price'], ['Apple', '20']]) + text(230, 185, 'old'));
    const b = doc(ruledRows(200, [['Item', 'Price'], ['Pear', '25']], -20) + text(210, 185, 'new'));
    expect(a.CompareText(b).stats).toMatchObject({ oldTokens: 5, newTokens: 5 });
    const compare = { excludeTables: true };
    const r = a.CompareText(b, compare);
    expect(r.stats).toMatchObject({ oldTokens: 1, newTokens: 1 });
    expect(r.changes[0].old).toEqual([{ page: 1, text: 'old', quads: a.Pages[0].Search('old')[0].quads }]);
    expect(r.changes[1].new).toEqual([{ page: 1, text: 'new', quads: b.Pages[0].Search('new')[0].quads }]);
    expect(a.CompareSideBySide(b, { compare }).document.Pages[0].Annotations.map(m => m.Contents))
      .toEqual(['Deleted: old', 'Inserted: new']);
    expect(a.CompareMarkup(b, { compare }).comparison).toEqual(r);
  });

  it('detects the full grid even when the comparison region covers just one cell', () => {
    const a = doc(ruledRows(200, [['Item', 'Price'], ['Apple', '20']]));
    const oldRegion: Rect = [28, 180, 62, 198];
    const empty = Document.New();
    expect(a.CompareText(empty, { oldRegion }).changes[0].oldText).toBe('Item');
    expect(a.CompareText(empty, { oldRegion, excludeTables: true }).changes).toEqual([]);
  });

  it('keeps prose inside the bounding box but outside the rotated grid', () => {
    const a = doc(rotate(30, 75, 0, ruledRows(160, [['A', 'B'], ['C', 'D']]) + text(228, 145, 'side')));
    const r = a.CompareText(Document.New(), { excludeTables: true });
    expect(r.changes.map(c => c.oldText)).toEqual(['side']);
  });

  it('uses the comparison visibility setting when detecting tables', () => {
    const grid = ruledRows(180, [['A', 'B'], ['C', 'D']], -25);
    const a = Document.Open(buildOcgRenderPdf('/OC /OCHid BDC\n' + grid + 'EMC\n' + text(50, 165, 'visible')));
    const b = Document.New();
    expect(a.CompareText(b, { excludeTables: true }).stats.oldTokens).toBe(1);
    expect(a.CompareText(b, { excludeTables: true, includeHidden: true }).stats.oldTokens).toBe(0);
  });

  it('uses page-local bounds for a tagged table spanning a page break', () => {
    const a = Document.Open(buildTwoPageTablePdf(
      ruledRows(100, [['Item', 'Count'], ['Pens', '3'], ['Paper', '14']]),
      ruledRows(275, [['Books', '6'], ['Ink', '4']]),
    ));
    a.AutoTag();
    const saved = Document.Open(a.Save());
    expect(saved.GetTables()[0].pageSpans).toHaveLength(2);
    saved.Pages[0].AddText('intro', 40, 160);
    const r = saved.CompareText(Document.New(), { excludeTables: true, mode: 'pages' });
    expect(r.pages!.map(p => p.changes.map(c => c.oldText))).toEqual([['intro'], []]);
  });
});
