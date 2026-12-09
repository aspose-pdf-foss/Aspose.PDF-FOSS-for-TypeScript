import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { Document } from '../src/document.js';
import { PageFormat } from '../src/pageformat.js';
import { Flow } from '../src/flow.js';
import { placeElements } from '../src/flowplace.js';
import { parseContentStream } from '../src/content.js';
import { encodePng } from '../src/pngencode.js';
import type { Page } from '../src/page.js';

type Rect = [x: number, y: number, width: number, height: number];
const oracle = JSON.parse(readFileSync(new URL('./fixtures/css-flex/goldens.json', import.meta.url), 'utf8')) as {
  chrome: string;
  cases: { id: string; container: string; items: string[]; rects: Rect[] }[];
  inlineCases: { id: string; html: string; items: string[]; rects: Rect[] }[];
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
  for (const fx of oracle.inlineCases) {
    it(fx.id, () => {
      const { doc, result } = documentFor(fx.html, 320, 260);
      expect(result.unsupported).toEqual([]);
      expect(result.skipped).toEqual([]);
      const actual = paintedRects(doc.Pages[0], 260);
      expect(actual.size).toBe(fx.rects.length);
      for (const [i, expected] of fx.rects.entries()) {
        const color = colors.indexOf(fx.items[i]);
        for (const [coordinate, value] of expected.entries()) {
          expect(Math.abs(actual.get(color)![coordinate] - value), `${fx.items[i]} coordinate ${coordinate}`).toBeLessThan(0.025);
        }
      }
    });
  }
});

it('aligns the last text baselines of flex items with different line counts', () => {
  const { doc, result } = documentFor('<div style="display:flex;align-items:last baseline;font-size:12px;line-height:16px">'
    + '<div style="width:60px"><div>First</div><div>Last</div></div><div style="padding-top:2px">One</div></div>', 180, 90);
  expect(result.unsupported).toEqual([]);
  const fragments = doc.Pages[0].GetTextFragments();
  const baseline = (s: string) => fragments.find(f => f.text.trim() === s)!.quad[1];
  expect(baseline('Last')).toBeCloseTo(baseline('One'), 5);
  expect(baseline('First')).toBeGreaterThan(baseline('Last'));
});

it('aligns inline flex text with neighboring text and keeps its link selectable', () => {
  const { doc, result } = documentFor('<div style="font-size:12px;line-height:16px">Before '
    + '<span style="display:inline-flex;background:red;padding:2px 3px">'
    + '<a href="https://example.com" style="font-size:18px">Inside</a></span> After</div>', 240, 100);
  expect(result.unsupported).toEqual([]);
  expect(result.skipped).toEqual([]);
  const page = doc.Pages[0];
  const fragments = page.GetTextFragments();
  const find = (s: string) => fragments.find(f => f.text.trim() === s)!;
  expect(find('Before').quad[0]).toBeLessThan(find('Inside').quad[0]);
  expect(find('Inside').quad[2]).toBeLessThan(find('After').quad[0]);
  expect(find('Inside').quad[1]).toBeCloseTo(find('Before').quad[1], 5);
  expect(find('After').quad[1]).toBeCloseTo(find('Before').quad[1], 5);
  expect(page.Annotations.map(a => a.Subtype)).toEqual(['Link']);
  expect(page.Annotations[0].Rect?.[0]).toBeCloseTo(find('Inside').quad[0], 5);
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

it('retains the image and form fallback of replaced elements styled inline-flex', () => {
  const png = encodePng(8, 4, new Uint8Array(8 * 4 * 3), 'rgb');
  const src = `data:image/png;base64,${Buffer.from(png).toString('base64')}`;
  const { doc, result } = documentFor('<p>Before '
    + `<img style="display:inline-flex" src="${src}">`
    + '<input style="display:inline-flex" value="Value">'
    + '<select style="display:inline-flex"><option>Unselected</option><option selected>Selected</option></select>'
    + ' After</p>', 260, 100);
  expect(parseContentStream(doc.Pages[0].Contents).filter(op => op.operator === 'Do')).toHaveLength(1);
  expect(doc.Pages[0].GetText()).toContain('Value');
  expect(doc.Pages[0].GetText()).toContain('Selected');
  expect(doc.Pages[0].GetText()).not.toContain('Unselected');
  expect(result.skipped.map(r => r.construct)).toEqual(['input', 'select']);
});

it('tags a paragraph containing only inline flex content and its link', () => {
  const doc = Document.New();
  doc.AddHtml('<p><span style="display:inline-flex;background:red"><a href="https://example.com">Link</a></span></p>',
    { tagged: true });
  const section = doc.GetStructTree()!.Children[0];
  const paragraph = section.Children.find(child => child.Type === 'P')!;
  expect(paragraph.Children.map(child => child.Type)).toEqual(['Span']);
  expect(paragraph.Children[0].Children.map(child => child.Type)).toEqual(['Link']);
  expect(doc.ValidatePdfUa().Issues.filter(issue => issue.rule === 'UntaggedContent')).toEqual([]);
});

it('uses the first list line as a flex item baseline', () => {
  const { doc } = documentFor('<div style="display:flex;align-items:first baseline">'
    + '<div style="width:60px"><ol style="margin:0;padding:0"><li>Listed</li></ol></div>'
    + '<div style="padding-top:2px">Ordinary</div></div>', 200, 100);
  const text = doc.Pages[0].GetTextFragments();
  const baseline = (s: string) => text.find(f => f.text.includes(s))!.quad[1];
  expect(baseline('Listed')).toBeCloseTo(baseline('Ordinary'), 5);
});

it('shrink-wraps a floated inline flex before reserving its channel', () => {
  const { doc } = documentFor('<span style="display:inline-flex;float:left;background:blue">'
    + '<span style="background:red;width:40px;height:20px;flex:none"></span>'
    + '<span style="background:lime;width:40px;height:20px;flex:none"></span></span><div>After</div>', 200, 100);
  const page = doc.Pages[0];
  expect(paintedRects(page, 100).get(2)).toEqual([0, 0, 80, 20]);
  expect(page.GetTextFragments().find(f => f.text === 'After')?.quad[0]).toBe(60);
});

it('keeps an inline flex item with its list marker', () => {
  const { doc, result } = documentFor('<ol style="margin:0"><li>Before '
    + '<span style="display:inline-flex"><span style="background:red;width:45px">Inside</span></span> After</li></ol>', 180, 90);
  expect(result.skipped).toEqual([]);
  expect(doc.Pages[0].GetText()).toMatch(/1\.\s+Before\s+Inside\s+After/);
  expect(paintedRects(doc.Pages[0], 90).get(0)?.[2]).toBe(45);
});

it('preserves inline flex words when a table cell flattens its content', () => {
  const { doc, result } = documentFor('<table><tr><td>Before '
    + '<span style="display:inline-flex"><span>Inside</span></span> After</td></tr></table>', 180, 90);
  expect(doc.Pages[0].GetText()).toMatch(/Before\s+Inside\s+After/);
  expect(result.skipped.map(r => r.construct)).toContain('table-cell-blocks');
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

describe.each(['document', 'page'] as const)('flex beside floats in a %s', (entry) => {
  // Item backgrounds in Chrome 152 print output at 320 × 100 CSS px.
  const cases: {
    name: string; side: 'left' | 'right'; style: string; items: string[]; rects: Rect[]; otherFloat?: string;
  }[] = [
    {
      name: 'shrinks items beside a left float', side: 'left', style: '',
      items: ['width:150px;height:20px', 'width:150px;height:20px'],
      rects: [[60, 0, 130, 20], [190, 0, 130, 20]],
    },
    {
      name: 'wraps and grows against a right float channel shorter than the flex box',
      side: 'right', style: 'flex-wrap:wrap;gap:4px',
      items: Array<string>(3).fill('flex:1 1 125px;height:25px'),
      rects: [[0, 0, 128, 25], [132, 0, 128, 25], [0, 29, 260, 25]],
    },
    {
      name: 'keeps a percentage width resolved against the containing block',
      side: 'left', style: 'width:70%;margin-left:5%',
      items: ['flex:1;height:50px', 'flex:1;height:25px'],
      rects: [[60, 0, 112, 50], [172, 0, 112, 25]],
    },
    {
      name: 'continues below a float when the container minimum cannot fit',
      side: 'left', style: 'min-width:280px',
      items: ['flex:1;height:50px', 'flex:1;height:25px'],
      rects: [[0, 30, 160, 50], [160, 30, 160, 25]],
    },
    {
      name: 'honors clear before sizing the flex box', side: 'left', style: 'clear:left',
      items: ['flex:1;height:50px', 'flex:1;height:25px'],
      rects: [[0, 30, 160, 50], [160, 30, 160, 25]],
    },
    {
      name: 'starts in the next sufficient channel while the taller float is still active',
      side: 'left', style: 'min-width:255px', otherFloat: 'float:right;width:24px;height:60px;background:yellow',
      items: ['flex:1;height:45px', 'flex:1;height:25px'],
      rects: [[0, 30, 148, 45], [148, 30, 148, 25]],
    },
    {
      name: 'keeps the taller float active when retrying a flex box with a negative margin',
      side: 'left', style: 'margin-top:-10px;min-width:300px',
      otherFloat: 'float:right;width:40px;height:35px;background:yellow',
      items: ['flex:1;height:20px', 'flex:1;height:20px'],
      rects: [[0, 35, 160, 20], [160, 35, 160, 20]],
    },
  ];
  for (const { name, side, style, items, rects, otherFloat } of cases) {
    it(name, () => {
      const itemColors = ['red', 'lime', 'magenta'];
      const html = `<div style="float:${side};width:60px;height:30px;background:blue"></div>`
        + (otherFloat === undefined ? '' : `<div style="${otherFloat}"></div>`)
        + `<div style="display:flex;${style}">${items.map((item, i) =>
          `<span style="background:${itemColors[i]};${item}"></span>`).join('')}</div>`;
      const doc = entry === 'document' ? documentFor(html, 320, 100).doc : Document.New();
      if (entry === 'page') {
        const { page } = doc.AddPage(PageFormat.custom(240, 75));
        const result = page.AddHtml(base + html, [0, 0, 240, 75]);
        expect(result.remainder).toEqual([]);
        expect(result.skipped).toEqual([]);
      }
      expect(doc.Pages).toHaveLength(1);
      const actual = paintedRects(doc.Pages[0], 100);
      expect(actual.size).toBe(rects.length + 1);
      expect(rects.map((_, i) => actual.get(i === 2 ? 3 : i))).toEqual(rects);
    });
  }
});

it('keeps the first float channel width when a flex row continues on a fresh page', () => {
  const items = ['red', 'lime', 'magenta'].map((color) =>
    `<span style="flex:1 1 125px;height:60px;background:${color}"></span>`).join('');
  const { doc, result } = documentFor('<div style="float:left;width:60px;height:30px;background:blue"></div>'
    + `<div style="display:flex;flex-wrap:wrap;gap:4px">${items}</div>`, 320, 64);
  expect(result.skipped).toEqual([]);
  expect(doc.Pages).toHaveLength(2);
  const first = paintedRects(doc.Pages[0], 64);
  const second = paintedRects(doc.Pages[1], 64);
  // Chrome's second fragment starts at x=0 and retains the 260px flex width.
  expect([...first]).toEqual([[2, [0, 0, 60, 30]], [0, [60, 0, 128, 60]], [1, [192, 0, 128, 60]]]);
  expect([...second]).toEqual([[3, [0, 0, 260, 60]]]);
});

it('resolves foreground and background images once when flex reflows beside a float', () => {
  const doc = Document.New();
  const { page } = doc.AddPage(PageFormat.custom(240, 75));
  const requests: string[] = [];
  const result = page.AddHtml(base + '<div style="float:left;width:60px;height:30px;background:blue"></div>'
    + '<div style="display:flex;background-image:url(missing-bg.png)">'
    + '<span style="flex:1;min-width:0;height:20px;background:red"><img src="missing.png"></span>'
    + '<span style="flex:1;min-width:0;height:20px;background:lime"></span></div>', [0, 0, 240, 75],
  { resolveImage: (src) => { requests.push(src); return undefined; } });
  expect(result.remainder).toEqual([]);
  expect(requests.sort()).toEqual(['missing-bg.png', 'missing.png']);
  expect(result.skipped.map((r) => r.detail).sort()).toEqual(['background-image: missing-bg.png', 'missing.png']);
  expect(paintedRects(page, 100).get(0)).toEqual([60, 0, 130, 20]);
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

// Chrome/152.0.7977.54 Page.printToPDF with printBackground, a 200x100px
// @page, and zero margins. Its PDF drawing coordinates have been rebased to
// each page's top edge.
const paginationStyle = '<style>body{font:12px/20px Arial}</style>';
const paginationRow = '<div style="display:flex;align-items:start;gap:12px">';

it('slices an explicitly tall flex item from the current page and paints a short sibling once', () => {
  const doc = Document.New();
  const flow = new Flow(doc, {
    format: PageFormat.custom(150, 75), marginLeft: 0, marginRight: 0, marginTop: 0, marginBottom: 0,
  });
  const compromises: string[] = [];
  flow.AddHtml(base + paginationStyle + '<div style="line-height:30px">Lead</div>' + paginationRow
    + '<div style="height:180px;width:70px;background:red">Tall</div>'
    + '<div style="height:20px;width:70px;background:lime">Short</div></div><div>After</div>',
  { onNotRendered: (r) => compromises.push(r.construct) });
  flow.Render();
  expect(doc.Pages.map((page) => page.GetText().trim().split(/\s+/).filter(Boolean))).toEqual([
    ['Lead', 'Tall', 'Short'], [], ['After'],
  ]);
  expect(doc.Pages.map((page) => [...paintedRects(page, 100)])).toEqual([
    [[0, [0, 30, 70, 70]], [1, [82, 30, 70, 20]]],
    [[0, [0, 0, 70, 100]]],
    [[0, [0, 0, 70, 10]]],
  ]);
  expect(compromises).toEqual([]);
});

it('continues the content of an auto-height flex item across pages', () => {
  const lines = Array.from({ length: 7 }, (_, i) => `<div style="height:20px">Line${i + 1}</div>`).join('');
  const { doc, result } = documentFor(
    paginationStyle + '<div style="line-height:40px">Lead</div>' + paginationRow
    + `<div style="width:70px;background:red">${lines}</div>`
    + '<div style="height:40px;width:70px;background:lime">Short</div></div><div>After</div>', 200, 100);
  expect(doc.Pages.map((page) => page.GetText().trim().split(/\s+/).sort())).toEqual([
    ['Lead', 'Line1', 'Line2', 'Line3', 'Short'],
    ['After', 'Line4', 'Line5', 'Line6', 'Line7'],
  ]);
  expect(doc.Pages.map((page) => [...paintedRects(page, 100)])).toEqual([
    [[0, [0, 40, 70, 60]], [1, [82, 40, 70, 40]]],
    [[0, [0, 0, 70, 80]]],
  ]);
  expect(result.skipped).toEqual([]);
});

it('continues an item’s padding and positioned sibling through page rect remainders', () => {
  const lines = Array.from({ length: 7 }, (_, i) => `<div style="height:20px">Line${i + 1}</div>`).join('');
  const html = paginationStyle + '<div style="line-height:40px">Lead</div>' + paginationRow
    + `<div style="width:70px;background:red;border-top:4px solid blue;border-bottom:4px solid magenta;padding:4px">${lines}</div>`
    + '<div style="height:30px;margin-top:100px;width:70px;background:lime">Late</div></div><div>After</div>';
  const doc = Document.New();
  const format = PageFormat.custom(150, 75);
  const rect = [0, 0, 150, 75] as [number, number, number, number];
  const { page: first } = doc.AddPage(format);
  const firstResult = first.AddHtml(base + html, rect);
  const { page: second } = doc.AddPage(format);
  const secondResult = placeElements(doc, second, firstResult.remainder, rect);
  const { page: third } = doc.AddPage(format);
  expect(placeElements(doc, third, secondResult.remainder, rect).remainder).toEqual([]);
  expect(doc.Pages.map((page) => page.GetText().trim().split(/\s+/).sort())).toEqual([
    ['Lead', 'Line1', 'Line2'],
    ['Late', 'Line3', 'Line4', 'Line5', 'Line6'],
    ['After', 'Line7'],
  ]);
  expect(doc.Pages.map((page) => [...paintedRects(page, 100)])).toEqual([
    [[0, [0, 40, 78, 60]], [2, [0, 40, 78, 4]]],
    [[0, [0, 0, 78, 100]], [1, [90, 40, 70, 30]]],
    [[0, [0, 0, 78, 28]], [3, [0, 24, 78, 4]]],
  ]);
  expect(firstResult.skipped).toEqual([]);
});

it('keeps the text following an oversized indivisible SVG within a page', () => {
  const { doc, result } = documentFor(paginationStyle + paginationRow
    + '<div style="width:70px"><svg style="display:block" width="70" height="160">'
    + '<rect width="70" height="160" fill="blue"/></svg>Below</div>'
    + '<div style="height:20px;width:70px">Short</div></div><div>After</div>', 200, 100);
  const text = doc.Pages.map((page) => page.GetTextFragments());
  expect(text.map((page) => page.map((fragment) => fragment.text))).toEqual([['Short'], ['Below', 'After']]);
  expect(text.flat().every(({ quad }) => quad[1] >= 0 && quad[3] <= 75)).toBe(true);
  const images = doc.Pages.flatMap((page) => parseContentStream(page.Contents)).filter((op) => op.operator === 'Do');
  expect(images).toHaveLength(1);
  expect(result.skipped.map((r) => r.construct)).toEqual(['overflow']);
});

it('draws the flex container’s end borders on their own fragments', () => {
  const { doc } = documentFor(paginationStyle
    + '<div style="display:flex;border-top:4px solid blue;border-bottom:4px solid magenta">'
    + '<div style="height:170px;width:70px;background:red">Tall</div></div><div>After</div>', 200, 100);
  expect(doc.Pages.map((page) => page.GetText().trim())).toEqual(['Tall', 'After']);
  expect(doc.Pages.map((page) => [...paintedRects(page, 100)])).toEqual([
    [[2, [0, 0, 200, 4]], [0, [0, 4, 70, 96]]],
    [[3, [0, 74, 200, 4]], [0, [0, 0, 70, 74]]],
  ]);
});

it('consumes an item’s oversized bottom padding across a finite number of rects', () => {
  const doc = Document.New();
  const format = PageFormat.custom(150, 75);
  const rect: [number, number, number, number] = [0, 0, 150, 75];
  const { page: first } = doc.AddPage(format);
  const initial = first.AddHtml(base + paginationStyle + paginationRow
    + '<div style="width:70px;padding-bottom:220px;background:red">Padding</div></div><div>After</div>', rect);
  let remainder = initial.remainder;
  for (let i = 0; i < 2; i++) {
    const { page } = doc.AddPage(format);
    ({ remainder } = placeElements(doc, page, remainder, rect));
  }
  expect(remainder).toEqual([]);
  expect(doc.Pages.map((page) => page.GetText().trim())).toEqual(['Padding', '', 'After']);
});

it.each([
  { height: 70, size: [45, 52.5], reports: [] },
  { height: 130, size: [34.615385, 75], reports: ['image'] },
])('uses a fresh region for a $height px raster while continuing the other item', ({ height, size, reports }) => {
  const image = encodePng(8, 4, new Uint8Array(8 * 4 * 3), 'rgb');
  const lines = Array.from({ length: 7 }, (_, i) => `<div style="height:20px">Line${i + 1}</div>`).join('');
  const doc = Document.New();
  const result = doc.AddHtml(base + paginationStyle + '<div style="line-height:60px">Lead</div>'
    + paginationRow + `<img style="width:60px;height:${height}px" src="image.png">`
    + `<div style="width:65px">${lines}</div></div><div>After</div>`, {
    format: PageFormat.custom(150, 75),
    marginLeft: 0, marginRight: 0, marginTop: 0, marginBottom: 0,
    resolveImage: () => image,
  });
  const sizes = doc.Pages.map((page) => {
    const ops = parseContentStream(page.Contents);
    return ops.flatMap((op, i) => op.operator === 'cm' && ops[i + 1]?.operator === 'Do'
      ? [[op.operands[0], op.operands[3]]] : []);
  });
  expect(sizes).toEqual([[], [size], []]);
  expect(doc.Pages.map((page) => page.GetText().trim().split(/\s+/))).toEqual([
    ['Lead', 'Line1', 'Line2'],
    ['Line3', 'Line4', 'Line5', 'Line6', 'Line7'],
    ['After'],
  ]);
  expect(result.skipped.map((report) => report.construct)).toEqual(reports);
});
