import { describe, expect, it } from 'vitest';
import { Document } from '../src/document.js';
import { buildTextStatePdf } from './helpers/build-text-state-pdf.js';
import { LoadLimits } from '../src/loadlimits.js';
import { ResourceLimitError } from '../src/errors.js';
import { name } from '../src/types.js';

const line = (x: number, y: number, text: string) => `BT /F1 12 Tf ${x} ${y} Td (${text}) Tj ET`;
const single = (ops: string) => Document.Open(buildTextStatePdf(ops));
const columnNames = ['Alpha', 'Bravo', 'Charlie'];
const starts = [60, 240, 420];
const y = (row: number) => 660 - 18 * row;
const label = (col: number, row: number) => `${columnNames[col]} line ${row + 1}`;
const quads = (x: number, y: number) => [x, y + 12, x + 24, y + 12, x, y, x + 24, y];
function columns(count: number, rows = 4) {
  const ops: string[] = [];
  for (let r = 0; r < rows; r++) for (let c = 0; c < count; c++) ops.push(line(starts[c], y(r), label(c, r)));
  return ops.join('\n');
}

describe('stacking existing page columns', () => {
  it.each([2, 3])('reopens %i interleaved columns in exact reading order with highlights on the corresponding lines', count => {
    const doc = single(columns(count)), p = doc.Pages[0];
    p.AddHighlight({ quads: quads(starts[count - 1], y(1)), contents: 'Review this' });
    const before = doc.Save();
    const report = p.AnalyzeColumns();
    expect(report.skipped).toBeUndefined();
    expect(report.columns.map(c => [c.lines, c.dx, c.dy])).toEqual(starts.slice(0, count).map((x, c) =>
      [4, starts[0] - x, c === 0 ? 0 : -72 * c]));
    expect(doc.Save()).toEqual(before);
    expect(p.StackColumns()).toEqual(report);
    const reopened = Document.Open(doc.Save()).Pages[0];
    const expectedLines = Array.from({ length: 4 * count }, (_, n) => label(Math.floor(n / 4), n % 4));
    const reference = single(expectedLines.map((s, n) => line(starts[0], y(n), s)).join('\n')).Pages[0];
    const targetQuads = quads(starts[0], y(4 * (count - 1) + 1));
    reference.AddHighlight({ quads: targetQuads, contents: 'Review this' });
    expect(reopened.GetText().replace(/\s+/g, ' ').trim()).toBe(expectedLines.join(' '));
    expect(reopened.GetTextFragments().map(f => [f.text, f.quad])).toEqual(reference.GetTextFragments().map(f => [f.text, f.quad]));
    expect(reopened.Annotations[0]).toMatchObject({ Contents: 'Review this', QuadPoints: targetQuads, Rect: reference.Annotations[0].Rect });
    expect(Buffer.compare(reopened.ToImage(), reference.ToImage())).toBe(0);
    expect(reopened.StackColumns().skipped).toBe('ambiguous-columns');
  });

  it('refuses a full-width heading and a stack that would overflow the body', () => {
    const cases = [
      [line(60, 685, 'Full width heading spanning both columns of this mixed test page') + '\n' + columns(2), 'ambiguous-columns'],
      [columns(2, 22), 'insufficient-space'],
    ] as const;
    for (const [ops, reason] of cases) {
      const doc = single(ops), before = doc.Save();
      expect(doc.Pages[0].StackColumns().skipped).toBe(reason);
      expect(doc.Save()).toEqual(before);
    }
  });

  it('keeps an unruled price table in row order', () => {
    const items = ['Item', 'Pencil', 'Notebook', 'Total'];
    const values = ['Amount', '$2.00', '$5.00', '$7.00'];
    const doc = single(items.flatMap((item, r) => [line(60, y(r), item), line(240, y(r), values[r])]).join('\n'));
    const before = doc.Save();
    expect(doc.Pages[0].StackColumns().skipped).toBe('ambiguous-columns');
    expect(doc.Save()).toEqual(before);
  });

  it('respects a declared right-to-left reading direction', () => {
    const doc = single(columns(2));
    doc.SetViewerPreferences({ direction: 'R2L' });
    const before = doc.Save();
    expect(doc.Pages[0].StackColumns().skipped).toBe('complex-layout');
    expect(doc.Save()).toEqual(before);
  });

  it('reanalyzes the live page and skips a newly added highlight spanning the gutter', () => {
    const doc = single(columns(2)), p = doc.Pages[0];
    expect(p.AnalyzeColumns().columns).toHaveLength(2);
    p.AddHighlight({ quads: [60, 672, 266, 672, 60, 660, 266, 660] });
    const before = doc.Save();
    expect(p.StackColumns().skipped).toBe('annotations');
    expect(doc.Save()).toEqual(before);
  });

  it('keeps content shared by another page in its original layout', () => {
    const doc = single(columns(2)), p = doc.Pages[0], other = doc.AddPage().page;
    other.Dict.set('Resources', p.Resources!);
    other.Dict.set('Contents', p.Dict.get('Contents')!);
    const original = other.ToImage();
    expect(p.StackColumns().skipped).toBeUndefined();
    const reopened = Document.Open(doc.Save());
    expect(Buffer.compare(reopened.Pages[1].ToImage(), original)).toBe(0);
    expect(reopened.Pages[1].AnalyzeColumns().columns).toHaveLength(2);
  });

  it('accepts a reopened document authored with AddText and preserves span styling', () => {
    const source = Document.New(), p = source.AddPage().page;
    for (let r = 0; r < 4; r++) for (let c = 0; c < 2; c++) {
      p.AddText(label(c, r), starts[c], y(r), { fontSize: 12, color: c ? [1, 0, 0] : [0, 0, 1] });
    }
    const doc = Document.Open(source.Save());
    expect(doc.Pages[0].StackColumns().columns).toHaveLength(2);
    const result = Document.Open(doc.Save()).Pages[0];
    const reference = Document.New().AddPage().page;
    for (let c = 0; c < 2; c++) for (let r = 0; r < 4; r++)
      reference.AddText(label(c, r), starts[0], y(c * 4 + r), { fontSize: 12, color: c ? [1, 0, 0] : [0, 0, 1] });
    expect(Buffer.compare(result.ToImage(), reference.ToImage())).toBe(0);
  });

  it('refuses tagged geometry, then rechecks positioned navigation before replacing any stream', () => {
    const doc = single(columns(2)), p = doc.Pages[0];
    p.Dict.set('StructParents', 0);
    expect(p.StackColumns().skipped).toBe('tagged-geometry');
    p.Dict.delete('StructParents');
    doc.catalog().set('OpenAction', [doc.pageRef(1), name('XYZ'), starts[1], y(0), null]);
    const before = doc.Save();
    expect(p.StackColumns().skipped).toBe('destination');
    expect(doc.Save()).toEqual(before);
  });

  it('preflights the output content budget for preview and apply', () => {
    const ops = columns(2);
    const doc = Document.Open(buildTextStatePdf(ops), { limits: LoadLimits.defaults.with({ maxContentBytes: ops.length }) });
    const before = doc.Save();
    expect(doc.Pages[0].GetTextFragments()).toHaveLength(8);
    expect(() => doc.Pages[0].AnalyzeColumns()).toThrow(ResourceLimitError);
    expect(() => doc.Pages[0].StackColumns()).toThrow(ResourceLimitError);
    expect(doc.Save()).toEqual(before);
  });

  it('lets a merged document compact two normalized pages in their original page order', () => {
    const doc = Document.Merge(single(columns(2)), single(columns(2).replaceAll('line', 'continued')));
    for (const p of doc.Pages) expect(p.StackColumns().columns).toHaveLength(2);
    expect(doc.CompactPagePair(1).skipped).toBeUndefined();
    const reopened = Document.Open(doc.Save());
    expect(reopened.Pages).toHaveLength(1);
    const first = Array.from({ length: 8 }, (_, n) => label(Math.floor(n / 4), n % 4));
    expect(reopened.Pages[0].GetTextFragments().map(f => f.text)).toEqual([...first, ...first.map(s => s.replace('line', 'continued'))]);
  });
});
