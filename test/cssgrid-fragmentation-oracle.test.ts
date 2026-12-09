import { describe, expect, it } from 'vitest';
import { parseContentStream } from '../src/content.js';
import { Document } from '../src/document.js';
import { placeElements } from '../src/flowplace.js';
import type { Page } from '../src/page.js';
import { PageFormat } from '../src/pageformat.js';

// Chrome/152.0.7977.54 Page.printToPDF with printBackground, a 200x100px
// @page, and zero margins. Rectangles use CSS pixels from each page's top.
const head = '<!doctype html><style>html,body{margin:0}body{font:12px/20px Arial}</style>';
const format = PageFormat.custom(150, 75);
const colors = new Map([
  ['1,0,0', 'red'], ['0,1,0', 'lime'], ['0,0,1', 'blue'], ['1,0,1', 'magenta'],
]);

function documentFor(html: string) {
  const doc = Document.New();
  const report = doc.AddHtml(head + html, {
    format, marginLeft: 0, marginRight: 0, marginTop: 0, marginBottom: 0,
  });
  expect(report.skipped).toEqual([]);
  expect(report.unsupported).toEqual([]);
  return doc;
}

function rects(page: Page) {
  return parseContentStream(page.Contents).flatMap(({ operator, operands }, i, ops) => {
    const color = colors.get(ops[i - 1]?.operands.join(','));
    if (operator !== 're' || ops[i - 1]?.operator !== 'rg' || color === undefined) return [];
    const [x, y, w, h] = operands as number[];
    return [[color, [x / 0.75, (75 - y - h) / 0.75, w / 0.75, h / 0.75]]];
  }).sort((a, b) => String(a[0]).localeCompare(String(b[0])));
}

function text(page: Page) {
  return page.GetTextFragments().map(({ text, quad }) => [text.trim(), quad[0] / 0.75]);
}

const lines = Array.from({ length: 7 }, (_, i) => `<div style="height:20px">Line${i + 1}</div>`).join('');

describe('fragmented grid print measured by Chrome', () => {
  it('slices a tall row and puts each container border on its end page', () => {
    const doc = documentFor('<div style="line-height:30px">Lead</div>'
      + '<div style="display:grid;grid-template-columns:70px 60px;column-gap:12px;align-items:start;'
      + 'border-top:4px solid blue;border-bottom:4px solid magenta">'
      + '<div style="height:180px;background:red">Tall</div><div style="height:20px;background:lime">Short</div>'
      + '</div><div>After</div>');
    expect(doc.Pages.map(rects)).toEqual([
      [['blue', [0, 30, 200, 4]], ['lime', [82, 34, 60, 20]], ['red', [0, 34, 70, 66]]],
      [['red', [0, 0, 70, 100]]],
      [['magenta', [0, 14, 200, 4]], ['red', [0, 0, 70, 14]]],
    ]);
    expect(doc.Pages.map(text)).toEqual([
      [['Lead', 0], ['Tall', 0], ['Short', 82]], [], [['After', 0]],
    ]);
  });

  it('keeps an internal gap before a fragmented row and drops a gap across a break', () => {
    const doc = documentFor('<div style="display:grid;grid-template-rows:35px 140px 35px;row-gap:15px">'
      + '<div style="background:lime">First</div><div style="background:red">Tall</div>'
      + '<div style="background:blue">Last</div></div><div>After</div>');
    expect(doc.Pages.map(rects)).toEqual([
      [['lime', [0, 0, 200, 35]], ['red', [0, 50, 200, 50]]],
      [['red', [0, 0, 200, 90]]],
      [['blue', [0, 0, 200, 35]]],
    ]);
    expect(doc.Pages.map(text)).toEqual([[['First', 0], ['Tall', 0]], [], [['Last', 0], ['After', 0]]]);
  });

  it('preserves both crossing and adjacent items through a break inside a spanned row', () => {
    const doc = documentFor('<div style="height:20px">Lead</div>'
      + '<div style="display:grid;grid-template-columns:70px 60px;grid-template-rows:45px 45px 45px;gap:10px">'
      + '<div style="grid-row:span 3;background:red">Span</div>'
      + '<div style="background:lime">First</div><div style="background:blue">Second</div>'
      + '<div style="background:magenta">Third</div></div><div>After</div>');
    expect(doc.Pages.map(rects)).toEqual([
      [['blue', [80, 75, 60, 25]], ['lime', [80, 20, 60, 45]], ['red', [0, 20, 70, 80]]],
      [['blue', [80, 0, 60, 20]], ['magenta', [80, 30, 60, 45]], ['red', [0, 0, 70, 75]]],
    ]);
    expect(doc.Pages.map(text)).toEqual([
      [['Lead', 0], ['Span', 0], ['First', 80], ['Second', 80]], [['Third', 80], ['After', 0]],
    ]);
  });

  it('moves content that cannot start in a spanning band and keeps the following row gap', () => {
    const doc = documentFor('<div style="line-height:30px">Lead</div>'
      + '<div style="display:grid;grid-template-columns:70px 60px;grid-template-rows:45px 45px 45px;gap:10px">'
      + `<div style="grid-row:span 3;background:red">${lines}</div>`
      + '<div style="background:lime">First</div><div style="background:blue">Second</div>'
      + '<div style="background:magenta">Third</div></div><div>After</div>');
    expect(doc.Pages.map(rects)).toEqual([
      [['lime', [80, 30, 60, 45]], ['red', [0, 30, 70, 70]]],
      [['blue', [80, 0, 60, 45]], ['magenta', [80, 55, 60, 45]], ['red', [0, 0, 70, 85]]],
      [],
    ]);
    expect(doc.Pages.map(text)).toEqual([
      [['Lead', 0], ['Line1', 0], ['Line2', 0], ['Line3', 0], ['First', 80]],
      [['Line4', 0], ['Line5', 0], ['Line6', 0], ['Line7', 0], ['Second', 80], ['Third', 80]],
      [['After', 0]],
    ]);
  });

  it('lets the first stretched track on a continuation absorb the gap at the break', () => {
    const doc = documentFor('<div style="display:grid;grid-template-columns:70px 60px;'
      + 'grid-template-rows:45px 45px 45px;gap:10px">'
      + '<div style="grid-row:span 3;background:red">Span</div>'
      + '<div style="background:lime">First</div><div style="background:blue">Second</div>'
      + '<div style="background:magenta">Third</div></div><div>After</div>');
    expect(doc.Pages.map(rects)).toEqual([
      [['blue', [80, 55, 60, 45]], ['lime', [80, 0, 60, 45]], ['red', [0, 0, 70, 100]]],
      [['magenta', [80, 0, 60, 55]], ['red', [0, 0, 70, 55]]],
    ]);
    expect(doc.Pages.map(text)).toEqual([
      [['Span', 0], ['First', 80], ['Second', 80]], [['Third', 80], ['After', 0]],
    ]);
  });

  it('continues grid item text and end borders through Page.AddHtml rect remainders', () => {
    const doc = Document.New();
    const { page: first } = doc.AddPage(format);
    const rect: [number, number, number, number] = [0, 0, 150, 75];
    const result = first.AddHtml(head + '<div style="line-height:40px">Lead</div>'
      + '<div style="display:grid;grid-template-columns:78px 70px;column-gap:12px;align-items:start">'
      + `<div style="background:red;border-top:4px solid blue;border-bottom:4px solid magenta;padding:4px">${lines}</div>`
      + '<div style="height:30px;background:lime">Short</div></div><div>After</div>', rect);
    const { page: second } = doc.AddPage(format);
    const next = placeElements(doc, second, result.remainder, rect);
    const { page: third } = doc.AddPage(format);
    expect(placeElements(doc, third, next.remainder, rect).remainder).toEqual([]);
    expect(result.skipped).toEqual([]);
    expect(result.unsupported).toEqual([]);
    expect(doc.Pages.map(rects)).toEqual([
      [['blue', [0, 40, 78, 4]], ['lime', [90, 40, 70, 30]], ['red', [0, 40, 78, 60]]],
      [['red', [0, 0, 78, 100]]],
      [['magenta', [0, 24, 78, 4]], ['red', [0, 0, 78, 28]]],
    ]);
    expect(doc.Pages.map(text)).toEqual([
      [['Lead', 0], ['Line1', 4], ['Line2', 4], ['Short', 90]],
      [['Line3', 4], ['Line4', 4], ['Line5', 4], ['Line6', 4]],
      [['Line7', 4], ['After', 0]],
    ]);
  });
});
