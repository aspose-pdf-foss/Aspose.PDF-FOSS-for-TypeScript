import { expect, it } from 'vitest';
import { LinkAnnotation } from '../src/annotation.js';
import { Document } from '../src/document.js';
import { placeElements } from '../src/flowplace.js';
import type { Page } from '../src/page.js';
import { PageFormat } from '../src/pageformat.js';

const links = (page: Page) =>
  page.Annotations.filter((a): a is LinkAnnotation => a instanceof LinkAnnotation);

function xyz(link: LinkAnnotation) {
  const dest = link.Dest;
  expect(dest).toMatchObject({ page: expect.any(Number), view: { type: 'XYZ' } });
  if (dest && 'page' in dest && dest.view?.type === 'XYZ') return { page: dest.page, ...dest.view };
  throw new Error('Expected a local XYZ destination');
}

it('resolves filing-style contents links and backlinks on their printed pages', () => {
  // Chrome 152 printed both forward annotations on page 1 and both backward
  // annotations on page 2. Its named destinations point to the second
  // page's first line (x=24 in paper coordinates) and second cell (x=56.25).
  const doc = Document.New();
  const { skipped } = doc.AddHtml(`
    <style>
      body {margin:0;font-family:"Times New Roman",serif;font-size:12pt;line-height:16pt}
      p {margin:0}
      table {border-spacing:0}
      td {padding:0}
    </style>
    <p><a href="#named">Forward to name</a></p>
    <table><tr><td><a href="#details">Forward to id in cell</a></td><td><a href="#absent">Missing</a></td></tr></table>
    <p style="page-break-before:always"><b><a name="named"></a>Named heading</b></p>
    <table><tr><td>Before</td><td id="details"><a href="#named">Back to name</a></td></tr></table>
    <p><a href="#details">Back to cell</a> <a href="https://example.test/a#b">URI</a></p>
  `, { format: PageFormat.custom(300, 240), marginTop: 24, marginBottom: 24, marginLeft: 24, marginRight: 24 });
  const saved = Document.Open(doc.Save());
  expect(saved.Pages.flatMap(links)).toHaveLength(5);
  expect(saved.Pages).toHaveLength(2);
  const [forward, backward] = saved.Pages.map(links);
  expect(forward).toHaveLength(2);
  expect(backward).toHaveLength(3);
  const named = xyz(forward[0]);
  const cell = xyz(forward[1]);
  expect(xyz(backward.find(a => a.Dest && xyz(a).left === named.left)!)).toEqual(named);
  expect(xyz(backward.find(a => a.Dest && xyz(a).left === cell.left)!)).toEqual(cell);
  expect(backward.find(a => a.Action?.type === 'uri')?.Action).toEqual({ type: 'uri', uri: 'https://example.test/a#b' });
  expect(named).toMatchObject({ page: 2, left: 24, top: 216 });
  expect(cell.page).toBe(2);
  const backlinkInCell = backward.find(a => a.Dest && xyz(a).left === named.left)!;
  expect(cell.left).toBeCloseTo(backlinkInCell.Rect![0], 5);
  expect(cell.top!).toBeLessThan(named.top!);
  expect(cell.top!).toBeGreaterThan(named.top! - 23);
  for (const link of [...forward, ...backward]) {
    const [x0, y0, x1, y1] = link.Rect!;
    expect(x1).toBeGreaterThan(x0);
    expect(y1).toBeGreaterThan(y0);
  }
  expect(skipped.filter(r => r.construct === 'link').map(r => r.detail)).toEqual(['#absent']);
});

it('uses the placed inline anchor in a page rect with a nonzero origin', () => {
  const doc = Document.New();
  const { page } = doc.AddPage(PageFormat.custom(300, 240));
  const structParent = doc.CreateStructTree().Append('Sect');
  const { skipped } = page.AddHtml(`
    <style>body,p {margin:0;font-size:12pt;line-height:16pt}</style>
    <p><a href="#caf%C3%A9">Jump</a></p>
    <p>Start <b id="café">Here</b></p>
  `, [53, 47, 150, 100], { structParent });
  expect(links(page)).toHaveLength(1);
  const [link] = links(page);
  const dest = xyz(link);
  expect(dest.page).toBe(1);
  const here = page.GetTextFragments().find(f => f.text === 'Here')!;
  expect(dest.left).toBeCloseTo(here.quad[0], 5);
  expect(dest.top).toBeCloseTo(131, 5);
  expect(skipped.filter(r => r.construct === 'link')).toEqual([]);
  expect(structParent.Children[0].Children[0].Type).toBe('Link');
  expect(link.Dict.has('StructParent')).toBe(true);
});

it('resolves a forward link when its target is placed from a page remainder', () => {
  const doc = Document.New();
  const format = PageFormat.custom(300, 240);
  const { page: first } = doc.AddPage(format);
  const { page: second } = doc.AddPage(format);
  const { remainder, skipped } = first.AddHtml(`
    <style>body,p {margin:0;font-size:12pt;line-height:16pt}</style>
    <p><a href="#later">Continue</a></p><p id="later">Later</p>
  `, [21, 33, 100, 19]);
  expect(remainder.length).toBeGreaterThan(0);
  expect(links(first)).toHaveLength(0);
  expect(skipped.filter(r => r.construct === 'link')).toEqual([]);
  placeElements(doc, second, remainder, [57, 55, 100, 70]);
  expect(links(first)).toHaveLength(1);
  expect(xyz(links(first)[0])).toMatchObject({ page: 2, left: 57, top: 125 });
});

it('bases the link and destination on independently transformed blocks', () => {
  const doc = Document.New();
  const { page } = doc.AddPage(PageFormat.custom(300, 240));
  page.AddHtml(`
    <style>body,p {margin:0;font-size:12pt;line-height:16pt}</style>
    <p style="transform:translate(20pt,5pt)"><a href="#target">Go</a></p>
    <p id="target" style="transform:translate(33pt,7pt)">Target</p>
  `, [53, 47, 150, 100]);
  expect(links(page)).toHaveLength(1);
  const [link] = links(page);
  const [source, target] = page.GetTextFragments();
  expect(source.text).toBe('Go');
  expect(target.text).toBe('Target');
  expect(link.Rect?.[0]).toBeCloseTo(source.quad[0], 5);
  expect(xyz(link).left).toBeCloseTo(target.quad[0], 5);
  expect(xyz(link).top! - target.quad[1]).toBeCloseTo(12, 5);
});

it('places an inline target with its first line when a paragraph is split', () => {
  const doc = Document.New();
  const format = PageFormat.custom(300, 240);
  const { page: first } = doc.AddPage(format);
  const { page: second } = doc.AddPage(format);
  const { remainder } = first.AddHtml(`
    <style>body,p {margin:0;font-size:12pt;line-height:16pt}</style>
    <p><a href="#later">Continue</a><br><span id="later">Later</span></p>
  `, [21, 33, 100, 19]);
  expect(links(first)).toHaveLength(0);
  expect(remainder.length).toBeGreaterThan(0);
  placeElements(doc, second, remainder, [57, 55, 100, 70]);
  expect(links(first)).toHaveLength(1);
  expect(xyz(links(first)[0])).toMatchObject({ page: 2, left: 57, top: 125 });
});

it('keeps a standalone named anchor at its source position without drawing a line', () => {
  const doc = Document.New();
  const { page } = doc.AddPage(PageFormat.custom(300, 240));
  const { usedHeight } = page.AddHtml(`
    <style>body,p {margin:0;font-size:12pt;line-height:16pt}</style>
    <p style="margin-bottom:20pt"><a href="#standalone">Jump</a></p>
    <a name="standalone"></a>
    <p>Later</p>
  `, [53, 47, 150, 100]);
  expect(links(page)).toHaveLength(1);
  expect(xyz(links(page)[0])).toMatchObject({ page: 1, left: 53, top: 131 });
  expect(usedHeight).toBeCloseTo(52, 5);
});

it('keeps a linked inline SVG on the lone-figure rendering path', () => {
  const doc = Document.New();
  const { page } = doc.AddPage(PageFormat.custom(300, 240));
  page.AddHtml(`
    <style>body,p {margin:0;font-size:12pt;line-height:16pt}</style>
    <p><a href="#figure">Show figure</a></p>
    <svg id="figure" viewBox="0 0 20 20" width="40" height="40">
      <rect width="20" height="20" fill="red"/>
    </svg>
  `, [53, 47, 150, 100]);
  expect(new TextDecoder().decode(page.Contents)).toMatch(/\/Fm\d+ Do/);
  expect(links(page)).toHaveLength(1);
  expect(xyz(links(page)[0])).toMatchObject({ page: 1, left: 53, top: 131 });
});

it('reports destinations outside the rendered HTML formatting tree', () => {
  const doc = Document.New();
  const { page } = doc.AddPage(PageFormat.custom(300, 240));
  const { skipped } = page.AddHtml(`
    <p><a href="#hidden">Hidden</a> <a href="#shape">Shape</a> <a href="#option">Option</a></p>
    <div style="display:none"><p id="hidden">Hidden</p></div>
    <svg viewBox="0 0 20 20" width="40" height="40">
      <rect id="shape" width="20" height="20" fill="red"/>
    </svg>
    <select><option id="option">Choice</option></select>
  `, [53, 47, 150, 100]);
  expect(links(page)).toHaveLength(0);
  expect(skipped.filter(r => r.construct === 'link').map(r => r.detail))
    .toEqual(['#hidden', '#shape', '#option']);
});

it('matches a flattened cell target to its painted text', () => {
  const doc = Document.New();
  const { page } = doc.AddPage(PageFormat.custom(300, 240));
  page.AddHtml(`
    <p><a href="#cell-anchor">Jump</a></p>
    <table style="width:100%" cellpadding="0"><tr><td>Before <b id="cell-anchor"
      style="position:relative;left:50%">Target</b></td></tr></table>
  `, [53, 47, 150, 100]);
  expect(links(page)).toHaveLength(1);
  const target = page.GetTextFragments().find(f => f.text === 'Target')!;
  expect(xyz(links(page)[0]).left).toBeCloseTo(target.quad[0], 5);
});
