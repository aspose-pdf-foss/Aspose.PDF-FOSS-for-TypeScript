import { describe, expect, it } from 'vitest';
import { parseContentStream } from '../src/content.js';
import { Document, LinkAnnotation, PageFormat } from '../src/index.js';
import type { Page } from '../src/page.js';

const px = 0.75;
const pageWidth = 256;
// Chrome/152.0.7977.54 Page.printToPDF with printBackground, 256 × 96 CSS px
// paper (256 × 160 for pagination), and zero margins. Coordinates are CSS px
// from each page's top left. The 0.75px tolerance admits differences in font
// advances and Chrome's integer snapping of background fills.
const style = `<!doctype html><style>
  html, body { margin: 0 }
  body { font: 12px/16px Arial }
  table { width: 240px; border-spacing: 0 }
  td { padding: 0; vertical-align: top }
  .first { width: 80px }
  .second { padding: 4px 12px }
  .box { width: 75%; gap: 6px; vertical-align: top }
  .flex { display: inline-flex }
  .flex > * { flex: 1 1 0 }
  .grid { display: inline-grid; grid-template-columns: 2fr 1fr }
  .red { height: 24px; background: red }
  .lime { height: 24px; background: lime }
</style>`;

const autoColumns = `<table><tr>
  <td style="background:blue"><span class="box flex" style="width:60px"><span class="red"></span></span></td>
  <td style="background:magenta"><span class="box grid" style="width:120px"><span class="lime"></span></span></td>
</tr></table>`;

function render(html: string, pageHeight = 96) {
  const doc = Document.New();
  const result = doc.AddHtml(style + html, {
    format: PageFormat.custom(pageWidth * px, pageHeight * px),
    marginLeft: 0, marginRight: 0, marginTop: 0, marginBottom: 0,
  });
  return { doc, ...result };
}

function paintedRects(page: Page, color: string) {
  const ops = parseContentStream(page.Contents);
  return ops.flatMap(({ operator, operands }, i) => {
    if (operator !== 're' || ops[i - 1]?.operator !== 'rg' || ops[i - 1].operands.join(',') !== color) return [];
    const [x, y, width, height] = operands as number[];
    return [[x / px, (page.MediaBox[3] - y - height) / px, width / px, height / px]];
  });
}

function expectCoordinates(actual: number[], expected: number[]) {
  expect(actual).toHaveLength(expected.length);
  for (const [i, coordinate] of expected.entries()) {
    expect(Math.abs(actual[i] - coordinate), `coordinate ${i}`).toBeLessThan(0.75);
  }
}

function expectPaintedRects(page: Page, color: string, expected: number[][]) {
  const actual = paintedRects(page, color);
  expect(actual, `rectangles with fill ${color}`).toHaveLength(expected.length);
  for (const [i, rect] of expected.entries()) expectCoordinates(actual[i], rect);
}

function expectLinks(page: Page, ids: string[]) {
  const links = page.Annotations.filter(a => a instanceof LinkAnnotation);
  expect(links.map(a => a.Action)).toEqual(ids.map(id => ({ type: 'uri', uri: `https://example.com/${id}` })));
  const labels = page.GetTextFragments().filter(f => f.text === 'Link');
  expect(labels).toHaveLength(ids.length);
  for (const [i, link] of links.entries()) {
    expect(link.Rect).toBeDefined();
    const [left, bottom, right, top] = link.Rect!;
    const { quad } = labels[i];
    expect(left).toBeCloseTo(quad[0], 3);
    expect(right).toBeCloseTo(quad[2], 3);
    expect(bottom).toBeLessThan(quad[1]);
    expect(top).toBeGreaterThan(quad[1]);
  }
}

function row(kind: string, label: string, id: string) {
  return `<tr><td class="first">${label}</td><td class="second">`
    + `A <span class="box ${kind}"><a class="red" href="https://example.com/${id}">Link</a>`
    + '<span class="lime">Item</span></span> Z</td></tr>';
}

describe('inline formatting boxes in HTML tables', () => {
  it('uses the intrinsic widths of boxes in otherwise empty auto-width cells', () => {
    const { doc, skipped, unsupported } = render(autoColumns);
    expect(skipped).toEqual([]);
    expect(unsupported).toEqual([]);
    const { Pages: pages } = Document.Open(doc.Save());
    expect(pages).toHaveLength(1);
    expectPaintedRects(pages[0], '0,0,1', [[0, 0, 80, 24]]);
    expectPaintedRects(pages[0], '1,0,1', [[80, 0, 160, 24]]);
    expectPaintedRects(pages[0], '1,0,0', [[0, 0, 60, 24]]);
    expectPaintedRects(pages[0], '0,1,0', [[80, 0, 76, 24]]);
  });

  it('widens an undersized table to fit the inline box across two columns', () => {
    const html = '<table style="width:90px;border-spacing:6px"><tr>'
      + '<td colspan="2" style="padding:0 4px;background:blue"><span class="box grid" style="width:96px">'
      + '<span class="red"></span><span class="lime"></span></span></td>'
      + '<td style="background:magenta">R</td></tr></table>';
    const { pages, skipped, unsupported } = render(html);
    expect(pages).toHaveLength(1);
    expectPaintedRects(pages[0], '0,0,1', [[6, 6, 104, 24]]);
    expectPaintedRects(pages[0], '1,0,0', [[10, 6, 60, 24]]);
    expectPaintedRects(pages[0], '0,1,0', [[76, 6, 30, 24]]);
    const [label] = pages[0].GetTextFragments();
    expect(label.text).toBe('R');
    expectCoordinates([label.quad[0] / px], [116]);
    expect(skipped).toEqual([]);
    expect(unsupported).toEqual([]);
  });

  it.each([
    { kind: 'flex', red: [103, 4, 48, 24], lime: [157, 4, 48, 24], itemX: 156.69 },
    { kind: 'grid', red: [103, 4, 64, 24], lime: [173, 4, 32, 24], itemX: 172.69 },
  ])('paints an inline-$kind box at its cell width', ({ kind, red, lime, itemX }) => {
    const { pages, skipped, unsupported } = render(`<table>${row(kind, 'Side', kind)}</table>`);
    expect(pages).toHaveLength(1);
    const [page] = pages;
    expectPaintedRects(page, '1,0,0', [red]);
    expectPaintedRects(page, '0,1,0', [lime]);
    expect(skipped).toEqual([]);
    expect(unsupported).toEqual([]);
    const text = page.GetTextFragments().sort((a, b) => a.quad[0] - b.quad[0]);
    expect(text.map(f => f.text.trim())).toEqual(['Side', 'A', 'Link', 'Item', 'Z']);
    expectCoordinates(text.map(f => f.quad[0] / px), [0, 92, 102.69, itemX, 204.69]);
    expectCoordinates(text.map(f => (page.MediaBox[3] - f.quad[1]) / px), [12, 16, 16, 16, 16]);
    expectLinks(page, [kind]);
  });

  it('paints repeated header boxes and continued body boxes on their own pages', () => {
    const body = ['One', 'Two', 'Three', 'Four', 'Five'].map((label, index) =>
      row(index % 2 === 0 ? 'grid' : 'flex', label, label.toLowerCase())).join('');
    const html = `<table><thead>${row('flex', 'Head', 'header')}</thead><tbody>`
      + body + '</tbody></table>';
    const { pages, skipped, unsupported } = render(html, 160);
    expect(pages).toHaveLength(2);
    const [first, second] = pages;
    expectPaintedRects(first, '1,0,0', [
      [103, 4, 48, 24], [103, 36, 64, 24], [103, 68, 48, 24], [103, 100, 64, 24], [103, 132, 48, 24],
    ]);
    expectPaintedRects(second, '1,0,0', [[103, 4, 48, 24], [103, 36, 64, 24]]);
    expectPaintedRects(second, '0,1,0', [[157, 4, 48, 24], [173, 36, 32, 24]]);
    expect(pages.map(page => page.GetTextFragments().filter(f => f.quad[0] === 0).map(f => f.text)))
      .toEqual([['Head', 'One', 'Two', 'Three', 'Four'], ['Head', 'Five']]);
    expectLinks(first, ['header', 'one', 'two', 'three', 'four']);
    expectLinks(second, ['header', 'five']);
    expect(skipped).toEqual([]);
    expect(unsupported).toEqual([]);
  });
});
