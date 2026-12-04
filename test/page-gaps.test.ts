import { describe, expect, it } from 'vitest';
import { Document } from '../src/document.js';
import { buildTextStatePdf } from './helpers/build-text-state-pdf.js';
import { name } from '../src/types.js';
import { streamOf } from '../src/pagecontent.js';

const line = (y: number, label: string, x = 70) => `BT /F1 12 Tf ${x} ${y} Td (${label}) Tj ET`;
const page = (ops: string) => Document.Open(buildTextStatePdf(ops));
const body = (ys: number[]) => ys.map((y, i) => line(y, 'Line ' + (i + 1))).join('\n');
const top = line(755, 'Header');
const bottom = line(32, 'Footer');
const sparse = [650, 632, 614, 520, 502, 484, 390, 372];
const packed = [650, 632, 614, 596, 578, 560, 542, 524];
const documentWith = (ys: number[]) => page([top, body(ys), bottom].join('\n'));

describe('within-page gap compaction', () => {
  it('compacts the selected imported page of a merged document', () => {
    const source = Document.New(), sourcePage = source.AddPage().page;
    for (const [i, y] of sparse.entries()) sourcePage.AddText('Line ' + (i + 1), 70, y, { fontSize: 12 });
    const merged = Document.Merge(documentWith(packed), Document.Open(source.Save()));
    const other = merged.Pages[0].ToImage();
    expect(merged.Pages[1].CompactGaps().moves).toHaveLength(2);
    const reopened = Document.Open(merged.Save());
    expect(reopened.Pages).toHaveLength(2);
    expect(reopened.Pages[1].GetTextFragments().map(f => f.quad[1])).toEqual(packed);
    expect(Buffer.compare(reopened.Pages[0].ToImage(), other)).toBe(0);
  });

  it('previews cumulative moves without mutation, and reproduces independently drawn pixels after reopening', () => {
    const doc = documentWith(sparse), p = doc.Pages[0];
    const original = doc.Save();
    const report = p.AnalyzeGaps();
    expect(Buffer.compare(original, doc.Save())).toBe(0);
    expect(report.normalGap).toBe(6);
    expect(report.moves.map(m => [m.gapBefore, m.removed, m.shift, m.from[1], m.to[1]])).toEqual([
      [82, 76, 76, 484, 560], [82, 76, 152, 372, 524],
    ]);
    expect(report.skipped.filter(s => s.reason === 'fixed-content')).toHaveLength(2);
    expect(p.CompactGaps()).toEqual(report);
    const reopened = Document.Open(doc.Save()).Pages[0], expected = documentWith(packed).Pages[0];
    expect(reopened.GetText()).toBe(documentWith(sparse).Pages[0].GetText());
    expect(reopened.GetTextFragments().map(f => f.quad)).toEqual(expected.GetTextFragments().map(f => f.quad));
    expect(Buffer.compare(reopened.ToImage(), expected.ToImage())).toBe(0);
    expect(reopened.CompactGaps().moves).toEqual([]);
  });

  it('moves a relative-positioned multiline text object and preserves the next text object', () => {
    const draw = (gap: number) => `BT /F1 12 Tf 70 650 Td 18 TL (Alpha) Tj (Bravo) ' (Charlie) ' 0 -${gap} Td [(Delta) 40 (x)] TJ (Echo) ' ET ` + bottom;
    const doc = page(draw(94));
    expect(doc.Pages[0].CompactGaps().moves).toHaveLength(1);
    expect(Buffer.compare(Document.Open(doc.Save()).Pages[0].ToImage(), page(draw(18)).Pages[0].ToImage())).toBe(0);
  });

  it.each([
    ['ambiguous-spacing', body([600, 580, 540, 480, 400])],
    ['complex-layout', body(sparse) + ' ' + line(632, 'Second column', 340)],
    ['complex-content', body(sparse) + ' 20 20 30 40 re f'],
    ['fixed-obstacle', body(sparse) + ' /Artifact BMC ' + line(550, 'Fixed mark') + ' EMC'],
  ])('explains %s and leaves the page untouched', (reason, ops) => {
    const doc = page(ops), before = doc.Save();
    const report = doc.Pages[0].CompactGaps();
    expect(report.moves).toHaveLength(0);
    expect(report.skipped.some(s => s.reason === reason)).toBe(true);
    expect(Buffer.compare(before, doc.Save())).toBe(0);
  });

  it.each(['240 Tw (Left Right)', '0 Tw (Left                                                  Right)', '50 Tc (ABC)'])(
    'detects a wide gutter inside a text-show operator: %s', show => {
      const ops = sparse.map(y => `BT /F1 12 Tf 70 ${y} Td ${show} Tj ET`).join('\n');
      const report = page(ops).Pages[0].AnalyzeGaps();
      expect(report.moves).toHaveLength(0);
      expect(report.skipped.at(-1)?.reason).toBe('complex-layout');
    });

  it('uses printed lines as spacing evidence', () => {
    const ops = [650, 632, 614, 520, 502].map((y, i) => line(y, i < 4 ? ' ' : 'Only printed line')).join('\n');
    const report = page(ops).Pages[0].AnalyzeGaps();
    expect(report.moves).toHaveLength(0);
    expect(report.skipped.at(-1)?.reason).toBe('ambiguous-spacing');
  });

  it('finds a clear majority spacing with nearby outliers on either side', () => {
    const report = page(body([650, 633.5, 616.25, 599, 581.75, 564.5, 546.5, 452.5])).Pages[0].AnalyzeGaps();
    expect(report.normalGap).toBe(5.25);
    expect(report.moves.map(m => m.removed)).toEqual([76.75]);
  });

  it('keeps moved content in its own page when two /Contents entries share the same source', () => {
    const doc = documentWith(sparse);
    const second = doc.AddPage().page;
    second.Dict.set('Resources', doc.Pages[0].Resources!);
    second.Dict.set('Contents', doc.Pages[0].Dict.get('Contents')!);
    const original = second.ToImage();
    expect(doc.Pages[0].CompactGaps().moves).toHaveLength(2);
    expect(Buffer.compare(Document.Open(doc.Save()).Pages[1].ToImage(), original)).toBe(0);
  });

  it('respects a caller-defined body and validates it before applying', () => {
    const doc = documentWith(sparse);
    const p = doc.Pages[0], before = doc.Save();
    expect(() => p.CompactGaps({ body: [0, 100, 200, 80] })).toThrow(RangeError);
    expect(Buffer.compare(before, doc.Save())).toBe(0);
    const report = p.CompactGaps({ body: [0, 450, 600, 700] });
    expect(report.moves).toHaveLength(1);
    expect(p.GetTextFragments().find(f => f.text === 'Line 7')?.quad[1]).toBe(390);
  });

  it('rechecks the live page, including annotations and incoming positioned destinations', () => {
    const doc = documentWith(sparse), p = doc.Pages[0];
    expect(p.AnalyzeGaps().moves).toHaveLength(2);
    doc.catalog().set('OpenAction', [doc.pageRef(1), name('XYZ'), 70, 520, null]);
    const saved = doc.Save();
    expect(p.CompactGaps().skipped.at(-1)?.reason).toBe('destination');
    expect(Buffer.compare(saved, doc.Save())).toBe(0);
    doc.catalog().delete('OpenAction');
    p.Dict.set('Annots', [new Map([['Subtype', name('Text')]])]);
    expect(p.CompactGaps().skipped.at(-1)?.reason).toBe('annotations');
  });

  it('preserves scaled text, a preexisting rise, and state across content streams', () => {
    const make = (ys: number[]) => {
      const doc = page(''), p = doc.Pages[0];
      p.Dict.set('Contents', ['q 1 0 0 2 0 0 cm 1 Ts', ...ys.map((y, i) => line(y / 2 - 1, 'Row ' + i)), 'Q', bottom]
        .map(s => doc.allocObject(streamOf(new TextEncoder().encode(s)))));
      return doc;
    };
    const doc = make([650, 618, 586, 450, 418]);
    expect(doc.Pages[0].CompactGaps().normalGap).toBe(8);
    const expected = make([650, 618, 586, 554, 522]).Pages[0];
    expect(Buffer.compare(Document.Open(doc.Save()).Pages[0].ToImage(), expected.ToImage())).toBe(0);
  });

  it('skips operands that continue in the next stream and would place body text in the footer', () => {
    const doc = page(''), p = doc.Pages[0];
    p.Dict.set('Contents', ['q 1 0 0 1 0 -450', 'cm ' + body([650, 632, 614, 520, 502]) + ' Q']
      .map(s => doc.allocObject(streamOf(new TextEncoder().encode(s)))));
    const before = doc.Save();
    expect(p.CompactGaps().skipped.at(-1)?.reason).toBe('complex-content');
    expect(Buffer.compare(before, doc.Save())).toBe(0);
  });
});
