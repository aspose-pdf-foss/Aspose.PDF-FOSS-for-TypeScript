import { expect, it } from 'vitest';
import { resolveAppearance } from '../src/annotappearance.js';
import { rectToQuad } from '../src/annotation.js';
import { planColumnHighlights } from '../src/columnhighlights.js';
import type { ColumnBand, ColumnRun } from '../src/columnlayout.js';
import { Document } from '../src/document.js';
import { name, type PdfArray } from '../src/types.js';

function columns() {
  const doc = Document.New();
  const page = doc.AddPage().page;
  const bands: ColumnBand[] = [
    { lines: [{ runs: [0], bounds: [20, 200, 125, 212] },
      { runs: [3], bounds: [20, 180, 90, 192] }], dx: 0, dy: 0 },
    { lines: [{ runs: [1], bounds: [220, 200, 310, 212] },
      { runs: [2], bounds: [220, 180, 300, 192] }], dx: -200, dy: -45 },
  ];
  const runs: Pick<ColumnRun, 'ink'>[] = [
    { ink: [21, 200, 123, 212] }, { ink: [221, 200, 309, 212] },
    { ink: [221, 180, 299, 192] }, { ink: [21, 177, 88, 192] },
  ];
  const plan = () => planColumnHighlights(doc, page, bands, [0, 40, 350, 240], runs);
  return { doc, page, plan };
}

it('stages multiline highlight geometry and moves its normal appearance by the same translation', () => {
  const { doc, page, plan } = columns();
  const left = page.AddHighlight({ quads: rectToQuad([30, 200, 75, 211]) });
  const right = page.AddHighlight({ quads: [...rectToQuad([225, 200, 270, 211]), ...rectToQuad([220, 180, 250, 192])] });
  right.Dict.set('Rect', [218, 179, 273, 213]);
  const originalAppearance = resolveAppearance(doc, right.Dict)!;
  const other = doc.AddPage().page.AddHighlight({ quads: rectToQuad([225, 200, 270, 211]) });
  for (const key of ['Rect', 'QuadPoints', 'AP']) other.Dict.set(key, right.Dict.get(key)!);
  const before = doc.Save();
  const apply = plan();
  expect(typeof apply).toBe('function');
  expect(doc.Save()).toEqual(before);
  if (typeof apply !== 'function') throw Error('expected eligible highlights');
  apply();
  expect(left.Rect).toEqual([30, 200, 75, 211]);
  expect(right.QuadPoints).toEqual([...rectToQuad([25, 155, 70, 166]), ...rectToQuad([20, 135, 50, 147])]);
  expect(right.Rect).toEqual([18, 134, 73, 168]);
  const appearance = resolveAppearance(doc, right.Dict)!;
  expect(appearance.stream).toBe(originalAppearance.stream);
  expect(appearance.place[4] - originalAppearance.place[4]).toBe(-200);
  expect(appearance.place[5] - originalAppearance.place[5]).toBe(-45);
  expect(other.Rect).toEqual([218, 179, 273, 213]);
  expect(other.QuadPoints).toEqual([...rectToQuad([225, 200, 270, 211]), ...rectToQuad([220, 180, 250, 192])]);
});

it.each(['across gutter', 'different bands', 'between lines', 'shared owner', 'popup', 'text note'] as const)(
  'skips every edit for a highlight with %s', invalid => {
    const { doc, page, plan } = columns();
    page.AddHighlight({ quads: rectToQuad([220, 200, 260, 212]) });
    if (invalid === 'across gutter') page.AddHighlight({ quads: rectToQuad([50, 200, 240, 212]) });
    if (invalid === 'different bands') page.AddHighlight({
      quads: [...rectToQuad([50, 200, 70, 212]), ...rectToQuad([220, 180, 240, 192])],
    });
    if (invalid === 'between lines') page.AddHighlight({ quads: rectToQuad([220, 193, 240, 199]) });
    if (invalid === 'shared owner') doc.AddPage().page.Dict.set('Annots', page.Dict.get('Annots')!);
    if (invalid === 'popup') page.AddHighlight({ quads: rectToQuad([220, 200, 260, 212]), popup: {} });
    if (invalid === 'text note') page.AddTextNote({ rect: [220, 200, 240, 212] });
    const before = doc.Save();
    expect(plan()).toBe('annotations');
    expect(doc.Save()).toEqual(before);
  });

it('permits whole-page views and unrelated positioned targets, and refuses a positioned named target', () => {
  const { doc, page, plan } = columns();
  const other = doc.AddPage().page;
  const link = other.AddLink({ rect: [10, 10, 40, 30], action: { type: 'goto', page: 1 } });
  link.Dict.delete('A');
  link.Dict.set('Dest', name('chapter'));
  const target: PdfArray = [doc.pageRef(page.Number), name('Fit')];
  doc.catalog().set('Dests', new Map([['chapter', new Map([['D', target]])]]));
  doc.catalog().set('OpenAction', [doc.pageRef(other.Number), name('FitV'), 225]);
  expect(typeof plan()).toBe('function');
  target.splice(1, 1, name('FitV'), 225);
  expect(plan()).toBe('destination');
});

it('skips opaque actions reached through other pages and named document scripts', () => {
  const { doc, plan } = columns();
  const other = doc.AddPage().page;
  other.Dict.set('AA', new Map([['O', new Map([['S', name('JavaScript')]])]]));
  expect(plan()).toBe('destination');
  other.Dict.delete('AA');
  doc.catalog().set('Names', new Map([['JavaScript', new Map()]]));
  expect(plan()).toBe('destination');
});

it.each(['source', 'stacked ink'] as const)('skips a highlight rectangle overlapping another column (%s)', kind => {
  const { doc, page, plan } = columns();
  const mark = page.AddHighlight({ quads: rectToQuad(kind === 'source' ? [20, 200, 80, 212] : [220, 200, 280, 212]) });
  if (kind === 'source') mark.Dict.set('Rect', [19, 199, 245, 213]);
  if (kind === 'stacked ink') mark.Dict.set('Rect', [219, 199, 281, 223]);
  const before = doc.Save();
  expect(plan()).toBe('annotations');
  expect(doc.Save()).toEqual(before);
});
