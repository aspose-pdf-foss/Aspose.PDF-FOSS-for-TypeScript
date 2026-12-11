import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { parseContentStream } from '../src/content.js';
import { Document } from '../src/document.js';
import { placeElements } from '../src/flowplace.js';
import type { Page } from '../src/page.js';
import { PageFormat } from '../src/pageformat.js';
import { visitContent } from '../src/text.js';

const colors = new Map([
  ['1,0,0', 'red'], ['0,1,0', 'lime'], ['0,0,1', 'blue'],
  ['1,0,1', 'magenta'], ['0,1,1', 'cyan'],
]);
const head = '<!doctype html><style>html,body{margin:0}</style>';
const format = PageFormat.custom(150, 90);

function paintedColors(page: Page) {
  return parseContentStream(page.Contents).flatMap(({ operator, operands }) => {
    const color = colors.get(operands.join(','));
    return operator === 'rg' && color !== undefined ? [color] : [];
  });
}

// Chrome 152 print at 200 x 120 CSS px with zero margins and backgrounds.
const cases = [
  {
    name: 'sorts overlapping positioned siblings by z-index',
    html: '<div style="position:relative;z-index:9;width:90px;height:60px;background:red"></div>'
      + '<div style="position:relative;z-index:2;left:20px;margin-top:-35px;width:90px;height:60px;background:lime"></div>',
    colors: ['lime', 'red'],
  },
  {
    name: 'paints negative layers above the context background and below its flow',
    html: '<div style="position:relative;z-index:0;width:150px;height:80px;background:red">'
      + '<div style="position:absolute;z-index:4;left:30px;top:15px;width:100px;height:30px;background:magenta"></div>'
      + '<div style="width:110px;height:42px;background:blue"></div>'
      + '<div style="position:absolute;z-index:-3;left:10px;top:10px;width:110px;height:50px;background:lime"></div>'
      + '<div style="position:absolute;z-index:4;left:40px;top:25px;width:80px;height:30px;background:cyan"></div></div>',
    colors: ['red', 'lime', 'blue', 'magenta', 'cyan'],
  },
  {
    name: 'keeps a high descendant layer inside its transformed stacking context',
    html: '<div style="position:relative;z-index:2;width:90px;height:60px;background:blue"></div>'
      + '<div style="position:relative;z-index:1;transform:translateX(10px);margin-top:-55px;'
      + 'width:140px;height:60px;background:red">'
      + '<div style="position:absolute;z-index:99;left:10px;top:10px;width:110px;height:40px;background:lime"></div></div>',
    colors: ['red', 'lime', 'blue'],
  },
  {
    name: 'sorts overlapping grid items with z-index and static position',
    html: '<div style="display:grid;grid-template-columns:130px;grid-template-rows:55px">'
      + '<div style="grid-area:1/1;z-index:8;background:red;margin-right:20px"></div>'
      + '<div style="grid-area:1/1;z-index:1;background:lime;margin-left:20px"></div></div>',
    colors: ['lime', 'red'],
  },
  {
    name: 'keeps source order when an earlier absolute box ties a relative box',
    html: '<div style="position:absolute;left:20px;top:15px;width:90px;height:60px;background:lime"></div>'
      + '<div style="position:relative;width:90px;height:60px;background:red"></div>',
    colors: ['lime', 'red'],
  },
  {
    name: 'keeps a positioned float in front of a lower absolute layer',
    html: '<div style="position:relative;z-index:5;float:left;width:90px;height:60px;background:red"></div>'
      + '<div style="position:absolute;z-index:3;left:20px;top:15px;width:90px;height:60px;background:lime"></div>',
    colors: ['lime', 'red'],
  },
  {
    name: 'contains a high descendant layer inside an automatic sticky context',
    html: '<div style="position:sticky;width:120px;height:60px;background:red">'
      + '<div style="position:relative;z-index:99;width:90px;height:40px;background:lime"></div></div>'
      + '<div style="position:relative;z-index:2;margin-top:-50px;width:90px;height:60px;background:blue"></div>',
    colors: ['red', 'lime', 'blue'],
  },
];

describe('CSS layer order measured in Chrome print PDFs', () => {
  for (const { name, html, colors: expected } of cases) {
    it(name, () => {
      const doc = Document.New();
      const result = doc.AddHtml(head + html, {
        format, marginLeft: 0, marginTop: 0, marginRight: 0, marginBottom: 0,
      });
      expect(doc.Pages).toHaveLength(1);
      expect(paintedColors(doc.Pages[0])).toEqual(expected);
      expect(result.unsupported).toEqual([]);
      expect(result.skipped).toEqual([]);
    });
  }

  it('keeps content already on a caller-owned page below the HTML layers', () => {
    const doc = Document.New();
    const { page } = doc.AddPage(format);
    page.AddHtml(head + '<div style="width:200px;height:100px;background:cyan"></div>', [0, 0, 150, 90]);
    const result = page.AddHtml(head + cases[0].html, [0, 0, 150, 90]);
    expect(result.remainder).toEqual([]);
    expect(paintedColors(page)).toEqual(['cyan', 'lime', 'red']);
  });
});

interface PrintedLayers { colors: string[]; rectangles: number[][] }

const detached = JSON.parse(readFileSync(new URL('./fixtures/css-transform/detached-goldens.json', import.meta.url), 'utf8')) as {
  chrome: string;
  cases: Record<string, { html: string; pages: PrintedLayers[] }>;
};

function expectLayers(doc: Document, page: Page, expected: PrintedLayers) {
  expect(paintedColors(page)).toEqual(expected.colors);
  const rectangles: number[][] = [];
  visitContent(doc, page, { path(path) {
    if (!path.fill) return;
    const xs = path.segments.flatMap(([x1, , x2]) => [x1, x2]);
    const ys = path.segments.flatMap(([, y1, , y2]) => [y1, y2]);
    const left = Math.min(...xs), top = Math.max(...ys);
    rectangles.push([left, format.height - top, Math.max(...xs) - left, top - Math.min(...ys)]);
  } });
  expect(rectangles).toHaveLength(expected.rectangles.length);
  for (const [i, rect] of rectangles.entries())
    rect.forEach((value, j) => expect(value).toBeCloseTo(expected.rectangles[i][j], 4));
}

describe('detached CSS layers measured in Chrome print PDFs', () => {
  it.each(Object.entries(detached.cases))('matches paint order and placement for %s', (_name, fixture) => {
    expect(detached.chrome).toBe('Chrome/152.0.7977.54');
    const doc = Document.New();
    const result = doc.AddHtml(head + fixture.html, {
      format, marginLeft: 0, marginTop: 0, marginRight: 0, marginBottom: 0,
    });
    expect(result.unsupported).toEqual([]);
    expect(result.skipped).toEqual([]);
    expect(doc.Pages).toHaveLength(fixture.pages.length);
    doc.Pages.forEach((page, i) => expectLayers(doc, page, fixture.pages[i]));
  });

  it('restores a repeated fixed box’s stacking context in a continued caller rectangle', () => {
    const { html, pages } = detached.cases.repeat;
    const doc = Document.New();
    const first = doc.AddPage(format).page;
    const rect: [number, number, number, number] = [0, 0, 150, 90];
    const placed = first.AddHtml(head + html, rect);
    expect(placed.remainder.length).toBeGreaterThan(0);
    const second = doc.AddPage(format).page;
    expect(placeElements(doc, second, placed.remainder, rect).remainder).toEqual([]);
    doc.Pages.forEach((page, i) => expectLayers(doc, page, pages[i]));
  });
});

const fixedNegative = (width: number) => '<div style="position:fixed;z-index:-3;left:25px;top:20px;'
  + `width:${width}px;height:35px;background:lime"></div>`;
const columnChildren = '<div style="width:25px;height:50px;background:magenta"></div>'
  + '<div style="width:25px;height:100px;background:cyan"></div>';

describe('CSS stacking contexts with several fragments on the same page', () => {
  it('paints an empty sticky frame beneath its detached negative layer', () => {
    const doc = Document.New();
    doc.AddHtml(head + '<div style="position:sticky;width:100px;height:60px;background:red">'
      + fixedNegative(60) + '</div>', {
      format, marginLeft: 0, marginTop: 0, marginRight: 0, marginBottom: 0,
    });
    expect(doc.Pages).toHaveLength(1);
    expectLayers(doc, doc.Pages[0], {
      colors: ['red', 'lime'], rectangles: [[0, 0, 75, 45], [18.75, 15, 45, 26.25]],
    });
  });

  it('paints all sticky background slices before a detached negative layer', () => {
    const doc = Document.New();
    const result = doc.AddHtml(head + '<div style="position:sticky;width:100px;height:60px;background:red">'
      + fixedNegative(60)
      + '<div style="width:25px;height:30px;background:magenta"></div>'
      + '<div style="width:25px;height:30px;background:cyan"></div></div>'
      + '<div style="position:absolute;z-index:2;left:45px;top:30px;width:80px;height:45px;background:blue"></div>', {
      format, marginLeft: 0, marginTop: 0, marginRight: 0, marginBottom: 0,
    });
    expect(result.unsupported).toEqual([]);
    expect(result.skipped).toEqual([]);
    expect(doc.Pages).toHaveLength(1);
    expectLayers(doc, doc.Pages[0], {
      colors: ['red', 'red', 'lime', 'magenta', 'cyan', 'blue'],
      rectangles: [[0, 0, 75, 22.5], [0, 22.5, 75, 22.5], [18.75, 15, 45, 26.25],
        [0, 0, 18.75, 22.5], [0, 22.5, 18.75, 22.5], [33.75, 22.5, 60, 33.75]],
    });
  });

  it('keeps a detached negative layer above the owner background in both print columns', () => {
    const doc = Document.New();
    const result = doc.AddHtml(head + '<div style="position:relative;z-index:1;width:90px;height:180px;background:red">'
      + fixedNegative(175) + columnChildren + '</div>', {
      format, columns: 2, columnGap: 5, marginLeft: 0, marginTop: 0, marginRight: 0, marginBottom: 0,
    });
    expect(result.unsupported).toEqual([]);
    expect(result.skipped).toEqual([]);
    expect(doc.Pages).toHaveLength(1);
    const saved = Document.Open(doc.Save());
    expectLayers(saved, saved.Pages[0], {
      colors: ['red', 'red', 'lime', 'magenta', 'cyan', 'cyan'],
      rectangles: [[0, 0, 67.5, 90], [77.5, 0, 67.5, 45], [18.75, 15, 131.25, 26.25],
        [0, 0, 18.75, 37.5], [0, 37.5, 18.75, 52.5], [77.5, 0, 18.75, 22.5]],
    });
  });

  it('keeps each column fragment’s transform when their paint phases are combined', () => {
    const doc = Document.New();
    doc.AddHtml(head + '<div style="position:relative;z-index:1;transform:translateX(10px) translateY(20%);'
      + 'width:90px;height:180px;background:red">' + columnChildren + '</div>', {
      format, columns: 2, columnGap: 5, marginLeft: 0, marginTop: 0, marginRight: 0, marginBottom: 0,
    });
    expect(doc.Pages).toHaveLength(1);
    expectLayers(doc, doc.Pages[0], {
      colors: ['red', 'red', 'magenta', 'cyan', 'cyan'],
      rectangles: [[7.5, 18, 67.5, 90], [85, 9, 67.5, 45], [7.5, 18, 18.75, 37.5],
        [7.5, 55.5, 18.75, 52.5], [85, 9, 18.75, 22.5]],
    });
  });
});

it('paints an empty box’s top and bottom borders at the ends of its page fragments', () => {
  const doc = Document.New();
  doc.AddHtml(head + '<div style="width:80px;height:176px;background:red;'
    + 'border-top:4px solid magenta;border-bottom:4px solid blue"></div>', {
    format, marginLeft: 0, marginTop: 0, marginRight: 0, marginBottom: 0,
  });
  expect(doc.Pages).toHaveLength(2);
  expectLayers(doc, doc.Pages[0], {
    colors: ['red', 'magenta'], rectangles: [[0, 0, 60, 90], [0, 0, 60, 3]],
  });
  expectLayers(doc, doc.Pages[1], {
    colors: ['red', 'blue'], rectangles: [[0, 0, 60, 48], [0, 45, 60, 3]],
  });
});
