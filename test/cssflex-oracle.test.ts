import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { Document } from '../src/document.js';
import { PageFormat } from '../src/pageformat.js';
import { Flow } from '../src/flow.js';
import { parseContentStream } from '../src/content.js';
import { encodePng } from '../src/pngencode.js';
import type { Page } from '../src/page.js';

type Rect = [x: number, y: number, width: number, height: number];
const oracle = JSON.parse(readFileSync(new URL('./fixtures/css-flex/goldens.json', import.meta.url), 'utf8')) as {
  chrome: string;
  cases: { id: string; container: string; items: string[]; rects: Rect[] }[];
};
const colors = ['red', 'lime', 'blue', 'magenta'];
const rgb = ['1,0,0', '0,1,0', '0,0,1', '1,0,1'];
const base = '<!doctype html><style>html,body{margin:0}</style>';
const px = 0.75;

function documentFor(html: string, width: number, height: number) {
  const doc = Document.New();
  const result = doc.AddHtml(base + html, {
    format: PageFormat.custom(width * px, height * px),
    marginLeft: 0, marginRight: 0, marginTop: 0, marginBottom: 0,
  });
  return { doc, result };
}

function paintedRects(page: Page, height: number): Map<number, Rect> {
  const result = new Map<number, Rect>();
  const ops = parseContentStream(page.Contents);
  for (let i = 1; i < ops.length; i++) {
    if (ops[i - 1].operator !== 'rg' || ops[i].operator !== 're') continue;
    const color = rgb.indexOf(ops[i - 1].operands.join(','));
    if (color < 0) continue;
    const [x, y, w, h] = ops[i].operands as number[];
    expect(result.has(color), colors[color]).toBe(false);
    result.set(color, [x / px, height - (y + h) / px, w / px, h / px]);
  }
  return result;
}

describe('print flex geometry measured by Chrome', () => {
  expect(oracle.chrome).toMatch(/^Chrome\//);
  for (const fx of oracle.cases) {
    it(fx.id, () => {
      const items = fx.items.map((style, i) =>
        `<span style="background-color:${colors[i]};${style}"></span>`).join('');
      const { doc } = documentFor(`<div style="display:flex;${fx.container}">${items}</div>`, 320, 260);
      expect(doc.Pages).toHaveLength(1);
      const actual = paintedRects(doc.Pages[0], 260);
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

it('preserves direct text, nested flex content, and hyperlinks in a page rect', () => {
  const doc = Document.New();
  const { page } = doc.AddPage(PageFormat.custom(240, 195));
  const placed = page.AddHtml(base + `<div style="display:flex;gap:12px">
    Intro<span style="display:none">hidden</span>ductory
    <div style="display:flex;flex-direction:column">
      <a href="https://example.com"><span style="display:block">Link</span></a><span>Nested</span>
    </div>
  </div>`, [0, 0, 240, 195]);
  expect(placed.remainder).toEqual([]);
  expect(placed.skipped).toEqual([]);
  expect(page.GetText()).toContain('Introductory');
  expect(page.GetText()).toContain('Nested');
  expect(page.GetText()).not.toContain('hidden');
  expect(page.Annotations.map((a) => a.Subtype)).toEqual(['Link']);
});

it('measures a nested block’s explicit height before laying out its siblings', () => {
  const { doc, result } = documentFor(
    '<div style="display:flex"><div style="background-color:red">'
    + '<div style="height:50px">First</div><div>Second</div></div></div>', 180, 120);
  expect(result.skipped).toEqual([]);
  expect(doc.Pages[0].GetText()).toContain('Second');
  expect(paintedRects(doc.Pages[0], 120).get(0)![3]).toBeGreaterThan(50);
});

it('uses the intrinsic raster size and honors a flex item’s specified height', () => {
  const png = encodePng(8, 4, new Uint8Array(8 * 4 * 3), 'rgb');
  const doc = Document.New();
  const { page } = doc.AddPage(PageFormat.custom(240, 195));
  const requests: string[] = [];
  const { skipped } = page.AddHtml(base + '<div style="display:flex;align-items:start;gap:4px">'
    + '<img src="first.png"><img src="second.png" style="width:20px;height:40px"></div>',
  [0, 0, 240, 195], { resolveImage: (src) => { requests.push(src); return png; } });
  const ops = parseContentStream(page.Contents);
  const sizes = ops.flatMap((op, i) => op.operator === 'cm' && ops[i + 1]?.operator === 'Do'
    ? [[op.operands[0], op.operands[3]]] : []);
  expect(sizes).toEqual([[6, 3], [15, 30]]);
  expect(requests).toEqual(['first.png', 'second.png']);
  expect(skipped).toEqual([]);
});

it('uses content for a zero percentage basis on an indefinite column', () => {
  const { doc } = documentFor(
    '<div style="display:flex;flex-direction:column">'
    + '<span style="flex:1;min-height:0;background-color:red">Content</span>'
    + '<span style="height:10px;background-color:blue"></span></div>', 180, 120);
  const rects = paintedRects(doc.Pages[0], 120);
  expect(rects.get(0)?.[3]).toBeGreaterThan(0);
  expect(rects.get(2)?.[1]).toBeCloseTo(rects.get(0)![3], 4);
});

it('uses nested gaps for intrinsic width and the allocated height for alignment', () => {
  const { doc } = documentFor(
    '<div style="display:flex;min-height:100px">'
    + '<div style="display:flex;flex-direction:column;justify-content:center">'
    + '<div style="display:flex;gap:40px"><span style="width:25px;height:20px;background:red"></span>'
    + '<span style="width:25px;height:20px;background:lime"></span></div></div>'
    + '<span style="width:30px;height:20px;background:blue"></span></div>', 180, 130);
  expect([...paintedRects(doc.Pages[0], 130)]).toEqual([
    [0, [0, 40, 25, 20]], [1, [65, 40, 25, 20]], [2, [90, 0, 30, 20]],
  ]);
});

it('retains visible overflow from zero-size items', () => {
  const { doc } = documentFor(
    '<div style="display:flex;width:80px"><span style="flex:none;width:80px">First</span>'
    + '<span style="min-width:0;height:0">Second</span></div>'
    + '<div style="display:flex"><span style="height:0">Overflow</span></div><div>After</div>', 200, 150);
  const text = doc.Pages[0].GetText({ mode: 'raw' });
  for (const word of ['First', 'Second', 'Overflow', 'After']) expect(text).toContain(word);
});

it('keeps a wrapping column’s final reports and resolves each image once', () => {
  const doc = Document.New();
  const { page } = doc.AddPage(PageFormat.custom(240, 195));
  const seen: string[] = [];
  const result = page.AddHtml(base + '<div style="display:flex;flex-flow:column wrap;width:200px;height:70px">'
    + '<div><img src="missing"></div><div style="height:25px;width:50px">Other</div></div>', [0, 0, 240, 195],
  { resolveImage: (src) => { seen.push(src); return undefined; } });
  expect(seen).toEqual(['missing']);
  expect(result.skipped.map((r) => r.construct)).toEqual(['image']);
});

it('continues below a float when its channel is narrower than the flex layout', () => {
  const { doc } = documentFor(
    '<div style="float:left;width:60px;height:30px;background:blue"></div>'
    + '<div style="display:flex"><span style="width:150px;height:20px;background:red"></span>'
    + '<span style="width:150px;height:20px;background:lime"></span></div>', 320, 100);
  const rects = paintedRects(doc.Pages[0], 100);
  expect(rects.get(0)).toEqual([0, 30, 150, 20]);
  expect(rects.get(1)).toEqual([150, 30, 150, 20]);
});

it('keeps direct ordered-list markers in source numbering order', () => {
  const { doc } = documentFor('<ol style="display:flex;gap:40px" start="4">'
    + '<li style="width:80px">Apples</li><li style="width:80px">Bananas</li></ol>', 300, 120);
  const text = doc.Pages[0].GetText();
  expect(text).toMatch(/4\.\s*Apples/);
  expect(text).toMatch(/5\.\s*Bananas/);
});

it('moves a whole flex row to the next page and paints it once', () => {
  const item = (color: string) => `<span style="width:60px;height:45px;background-color:${color}"></span>`;
  const { doc, result } = documentFor(
    `<div style="display:flex;flex-wrap:wrap;gap:5px">${colors.map(item).join('')}</div>`, 130, 70);
  expect(result.skipped).toEqual([]);
  expect(doc.Pages).toHaveLength(2);
  expect([...paintedRects(doc.Pages[0], 70)]).toEqual([[0, [0, 0, 60, 45]], [1, [65, 0, 60, 45]]]);
  expect([...paintedRects(doc.Pages[1], 70)]).toEqual([[2, [0, 0, 60, 45]], [3, [65, 0, 60, 45]]]);
});

it('advances past an oversized flex row with a single overflow report in Flow', () => {
  const doc = Document.New();
  const flow = new Flow(doc, {
    format: PageFormat.custom(100, 40), marginLeft: 0, marginRight: 0, marginTop: 0, marginBottom: 0,
  });
  const compromises: string[] = [];
  flow.AddHtml(base + '<div style="display:flex"><div style="height:80px">Tall</div></div>', {
    onNotRendered: (r) => compromises.push(r.construct),
  });
  flow.Render();
  expect(doc.Pages).toHaveLength(1);
  expect(doc.Pages[0].GetText()).toContain('Tall');
  expect(compromises).toEqual(['overflow']);
});
