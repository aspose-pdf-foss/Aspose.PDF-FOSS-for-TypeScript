import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { Document } from '../src/document.js';
import { PageFormat } from '../src/pageformat.js';
import { parseContentStream } from '../src/content.js';
import type { Page } from '../src/page.js';

type Rect = [number, number, number, number];
const oracle = JSON.parse(readFileSync(new URL('./fixtures/css-grid/goldens.json', import.meta.url), 'utf8')) as {
  chrome: string;
  cases: { id: string; container: string; items: string[]; rects: Rect[] }[];
};
const colors = ['red', 'lime', 'blue', 'magenta'];
const rgb = ['1,0,0', '0,1,0', '0,0,1', '1,0,1'];
const head = '<!doctype html><style>html,body{margin:0}</style>';
const px = 0.75;

function render(html: string, width: number, height: number) {
  const doc = Document.New();
  const report = doc.AddHtml(head + html, {
    format: PageFormat.custom(width * px, height * px),
    marginLeft: 0, marginRight: 0, marginTop: 0, marginBottom: 0,
  });
  return { doc, report };
}

function painted(page: Page, height: number): Map<number, Rect> {
  const rects = new Map<number, Rect>();
  const ops = parseContentStream(page.Contents);
  for (let i = 1; i < ops.length; i++) {
    if (ops[i - 1].operator !== 'rg' || ops[i].operator !== 're') continue;
    const color = rgb.indexOf(ops[i - 1].operands.join(','));
    if (color < 0) continue;
    expect(rects.has(color), colors[color]).toBe(false);
    const [x, y, w, h] = ops[i].operands as number[];
    rects.set(color, [x / px, height - (y + h) / px, w / px, h / px]);
  }
  return rects;
}

describe('print grid geometry measured by Chrome', () => {
  expect(oracle.chrome).toMatch(/^Chrome\//);
  for (const fx of oracle.cases) {
    it(fx.id, () => {
      const items = fx.items.map((style, i) =>
        `<span style="background-color:${colors[i]};${style}"></span>`).join('');
      const { doc, report } = render(`<div style="display:grid;${fx.container}">${items}</div>`, 320, 260);
      expect(report.unsupported).toEqual([]);
      expect(report.skipped).toEqual([]);
      expect(doc.Pages).toHaveLength(1);
      const actual = painted(doc.Pages[0], 260);
      expect(actual.size).toBe(fx.rects.length);
      for (const [i, expected] of fx.rects.entries()) {
        expect(actual.has(i), colors[i]).toBe(true);
        for (const [coordinate, value] of expected.entries()) {
          expect(Math.abs(actual.get(i)![coordinate] - value), `${colors[i]} coordinate ${coordinate}`).toBeLessThan(0.025);
        }
      }
    });
  }
});

it('keeps auto-placed rows intact across page boundaries', () => {
  const items = colors.map((color) => `<span style="background-color:${color}"></span>`).join('');
  const { doc, report } = render(
    `<div style="display:grid;grid-template-columns:1fr 1fr;grid-auto-rows:45px;gap:5px">${items}</div>`, 125, 70);
  expect(report.skipped).toEqual([]);
  expect(doc.Pages).toHaveLength(2);
  expect([...painted(doc.Pages[0], 70)]).toEqual([[0, [0, 0, 60, 45]], [1, [65, 0, 60, 45]]]);
  expect([...painted(doc.Pages[1], 70)]).toEqual([[2, [0, 0, 60, 45]], [3, [65, 0, 60, 45]]]);
});

it('moves rows crossed by a spanning item together', () => {
  const { doc, report } = render('<div style="display:grid;grid-template-columns:1fr 1fr;grid-auto-rows:25px;gap:5px">'
    + '<span style="grid-column:span 2;background:red"></span>'
    + '<span style="grid-row:span 2;background:lime"></span>'
    + '<span style="background:blue"></span><span style="background:magenta"></span></div>', 125, 65);
  expect(report.skipped).toEqual([]);
  expect(doc.Pages).toHaveLength(2);
  expect([...painted(doc.Pages[0], 65)]).toEqual([[0, [0, 0, 125, 25]]]);
  expect([...painted(doc.Pages[1], 65)]).toEqual([
    [1, [0, 0, 60, 55]], [2, [65, 0, 60, 25]], [3, [65, 30, 60, 25]],
  ]);
});

it('preserves a page boundary between an empty explicit track and an occupied row', () => {
  const { doc, report } = render('<div style="display:grid;grid-template-rows:50px 50px;row-gap:5px">'
    + '<span style="grid-row:2;background:red"><b>Second row</b></span></div>', 180, 70);
  expect(report.skipped).toEqual([]);
  expect(doc.Pages).toHaveLength(2);
  expect(doc.Pages[0].GetText()).toBe('');
  expect(doc.Pages[1].GetText()).toContain('Second row');
  expect(painted(doc.Pages[1], 70).get(0)).toEqual([0, 0, 180, 50]);
});

it('measures wrapping before sizing an automatic row', () => {
  const { doc, report } = render('<div style="display:grid;grid-template-columns:52px 1fr;gap:7px">'
    + '<span>Alpha beta gamma delta</span><span>Right</span>'
    + '<span style="grid-column:span 2;height:18px;background:red"></span></div>', 180, 130);
  expect(report.skipped).toEqual([]);
  expect(doc.Pages[0].GetText()).toContain('gamma');
  const [x, y, w, h] = painted(doc.Pages[0], 130).get(0)!;
  expect([x, w, h]).toEqual([0, 180, 18]);
  expect(y).toBeGreaterThan(45);
});

it('keeps fractional tracks within the grid when an unbreakable item spans them', () => {
  const { doc } = render('<div style="display:grid;width:140px;grid-template-columns:1fr 1fr;grid-auto-rows:25px">'
    + '<span style="grid-column:span 2;background:red"><b>LongLongVeryLongUnbrokenWord</b></span>'
    + '<span style="background:lime"></span><span style="background:blue"></span></div>', 180, 130);
  const rects = painted(doc.Pages[0], 130);
  expect(rects.get(0)).toEqual([0, 0, 140, 25]);
  expect(rects.get(1)).toEqual([0, 25, 70, 25]);
  expect(rects.get(2)).toEqual([70, 25, 70, 25]);
});

it('lets an explicit min-content track minimum exceed its stated maximum', () => {
  const { doc } = render('<div style="display:grid;width:250px;grid-template-columns:minmax(min-content,30px) 1fr;grid-auto-rows:25px">'
    + '<span style="background:red"><b>LongUnbrokenWord</b></span><span style="background:lime"></span></div>', 300, 130);
  const rects = painted(doc.Pages[0], 130);
  const firstWidth = rects.get(0)![2];
  expect(firstWidth).toBeGreaterThan(100);
  expect(rects.get(1)![0]).toBeCloseTo(firstWidth, 5);
  expect(rects.get(1)![2] + firstWidth).toBeCloseTo(250, 5);
});

it('places anonymous text, nested flex, and active links through Page.AddHtml', () => {
  const doc = Document.New();
  const { page } = doc.AddPage(PageFormat.custom(240, 150));
  const placed = page.AddHtml(head + '<style>@media print { section { display:grid;grid-template-columns:70px 1fr;gap:10px } }</style>'
    + '<section>Intro<div style="display:flex;gap:15px">'
    + '<a href="https://example.com">Link</a><span>Nested</span></div></section>', [0, 0, 240, 150]);
  expect(placed.remainder).toEqual([]);
  expect(placed.unsupported).toEqual([]);
  expect(placed.skipped).toEqual([]);
  expect(page.GetText()).toContain('Intro');
  expect(page.GetText()).toContain('Nested');
  expect(page.Annotations.map((a) => a.Subtype)).toEqual(['Link']);
  const fragments = page.GetTextFragments();
  expect(fragments.find((f) => f.text.includes('Link'))?.quad[0]).toBeCloseTo(80 * px, 6);
});

it('uses the intrinsic track width for an auto-width floating grid', () => {
  const { doc, report } = render('<div style="float:left;display:grid;grid-template-columns:60px 60px;grid-template-rows:30px">'
    + '<span style="background:red"></span><span style="background:lime"></span></div>'
    + '<div>Text beside the grid</div>', 320, 100);
  expect(report.skipped).toEqual([]);
  expect([...painted(doc.Pages[0], 100)]).toEqual([[0, [0, 0, 60, 30]], [1, [60, 0, 60, 30]]]);
  expect(doc.Pages[0].GetTextFragments()[0].quad[0]).toBeCloseTo(120 * px, 6);
});

it('reports malformed and out-of-range track expressions without discarding content', () => {
  const { doc, report } = render('<div style="display:grid;grid-template-columns:repeat(10000000, 1fr)">'
    + '<span>First</span><span style="grid-column:span 0">Second</span></div>', 180, 130);
  expect(report.unsupported.map(({ property, reason }) => [property, reason])).toEqual([
    ['grid-column', 'unparsable-value'], ['grid-template-columns', 'unparsable-value'],
  ]);
  expect(doc.Pages[0].GetText()).toMatch(/First\s+Second/);
});
