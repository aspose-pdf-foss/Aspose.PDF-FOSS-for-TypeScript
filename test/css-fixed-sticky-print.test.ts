import { describe, expect, it } from 'vitest';
import { Document } from '../src/document.js';
import { placeElements } from '../src/flowplace.js';
import type { Page } from '../src/page.js';
import { PageFormat } from '../src/pageformat.js';
import { visitContent } from '../src/text.js';

// Chrome/152.0.7977.54 Page.printToPDF with printBackground, 4x3in paper,
// 24pt side margins, 18pt vertical margins, and a 320x240px emulated viewport.
// Coordinates below are in points from the physical page's top-left corner.
const head = '<!doctype html><style>body{margin:0;font:10px/14px sans-serif}</style>';
const body = '<div style="line-height:60px">Ordinary</div>'.repeat(9);
const format = PageFormat.custom(288, 216);
const paper = { format, marginLeft: 24, marginRight: 24, marginTop: 18, marginBottom: 18 };

function box(position: string, insets: string, label: string, width = 32): string {
  return `<div style="position:${position};${insets};width:${width}px;height:16px;background:red">${label}</div>`;
}

function rectangles(doc: Document, page: Page, ordinaryBackground = false) {
  const result: number[][] = [];
  visitContent(doc, page, { path(path) {
    if (!path.fill) return;
    const xs = path.segments.flatMap(([x1, , x2]) => [x1, x2]);
    const ys = path.segments.flatMap(([, y1, , y2]) => [y1, y2]);
    const left = Math.min(...xs), right = Math.max(...xs);
    const bottom = Math.min(...ys), top = Math.max(...ys);
    if (Math.abs(top - bottom - 12) > 0.001 && !(ordinaryBackground && right - left === 240)) return;
    result.push([left, format.height - top, right - left, top - bottom].map(n => Number(n.toFixed(2))));
  } });
  return result;
}

function render(body: string) {
  const doc = Document.New();
  const report = doc.AddHtml(head + body, paper);
  expect(report.skipped).toEqual([]);
  expect(report.unsupported).toEqual([]);
  return { doc, rects: doc.Pages.map(page => rectangles(doc, page)) };
}

it('starts an HTML absolute overlay on the page reached by a queued Flow break', () => {
  const doc = Document.New();
  const flow = doc.NewFlow(paper);
  flow.AddParagraph('BEFORE').AddColumnBreak();
  flow.AddHtml(head + '<div style="position:absolute;top:15px;left:15px">ABSOLUTE</div><div>AFTER</div>');
  expect(flow.Render().map(page => page.GetText().trim().split(/\s+/).sort())).toEqual([
    ['BEFORE'], ['ABSOLUTE', 'AFTER'],
  ]);
});

describe('fixed and sticky boxes in print', () => {
  it('repeats fixed headers and footers in the page area without adding flow height', () => {
    const { doc, rects } = render(box('fixed', 'top:10%;right:5%', 'Header')
      + box('fixed', 'left:25%;bottom:10%', 'Footer', 44) + body);
    expect(rects).toEqual(Array.from({ length: 3 }, () => [[228, 36, 24, 12], [84, 168, 33, 12]]));
    expect(doc.Pages.map(page => page.GetText().match(/Ordinary/g)?.length)).toEqual([4, 4, 1]);
  });

  it('uses the transformed padding box even through an intervening relative ancestor', () => {
    const { rects } = render('<div style="line-height:30px">Lead</div>'
      + '<div style="transform:translate(20px,12px);margin-left:40px;width:104px;height:72px;padding:8px;border:2px solid blue">'
      + '<div style="position:relative;width:45px;height:20px;margin-top:8px;margin-left:10px">'
      + box('fixed', 'right:10%;bottom:25%', 'Captured') + '</div></div>' + body);
    expect(rects).toEqual([[[127.5, 88.5, 24, 12]], [], []]);
  });

  it('uses the whole Flow print area once per page across columns', () => {
    const doc = Document.New();
    const flow = doc.NewFlow({ ...paper, columns: 2, columnGap: 12 });
    flow.AddHtml(head + box('fixed', 'top:10%;right:5%', 'Header'));
    flow.AddParagraph('Column one').AddColumnBreak().AddParagraph('Column two')
      .AddColumnBreak().AddParagraph('Next page');
    const pages = flow.Render();
    expect(pages.map(page => rectangles(doc, page))).toEqual([[[228, 36, 24, 12]], [[228, 36, 24, 12]]]);
  });

  it('anchors fixed boxes to a Page.AddHtml rect and repeats them in its continued rect', () => {
    const doc = Document.New();
    const { page: first } = doc.AddPage(format);
    const result = first.AddHtml(head + box('fixed', 'top:10%;right:5%', 'Header') + body, [24, 18, 240, 180]);
    expect(result.usedHeight).toBe(180);
    expect(result.remainder.length).toBeGreaterThan(0);
    const { page: second } = doc.AddPage(format);
    placeElements(doc, second, result.remainder, [48, 36, 180, 90]);
    expect(rectangles(doc, first)).toEqual([[228, 36, 24, 12]]);
    expect(rectangles(doc, second)).toEqual([[195, 99, 24, 12]]);
  });

  it('repeats an auto-top fixed box beginning on its static-position page', () => {
    const { rects } = render(body + '<div style="margin-left:40px;padding-left:4px"><div style="line-height:25px">Lead</div>'
      + box('fixed', '', 'Auto') + '</div>' + body);
    expect(rects).toEqual([[], [], [[57, 81.75, 24, 12]], [[57, 81.75, 24, 12]], [[57, 81.75, 24, 12]]]);
  });

  it('repeats a fixed box before its source page when its top is explicit', () => {
    const { rects } = render(body + '<div style="margin-left:40px;padding-left:4px"><div style="line-height:25px">Lead</div>'
      + box('fixed', 'top:75px', 'Auto') + '</div>' + body);
    expect(rects).toEqual(Array.from({ length: 5 }, () => [[57, 74.25, 24, 12]]));
  });

  it('shifts sticky ink by the insets while retaining normal flow and never repeating', () => {
    const html = '<div style="line-height:20px">Lead</div>' + box('sticky', 'top:90px;left:45px', 'Sticky') + body;
    const { doc, rects } = render(html);
    expect(rects).toEqual([[[57.75, 85.5, 24, 12]], [], []]);
    const natural = render(html.replace('position:sticky', 'position:static')).doc;
    function ordinaryY(doc: Document) {
      return doc.Pages.map(page => page.GetTextFragments().filter(({ text }) => text === 'Ordinary')
        .map(({ quad }) => quad[1]));
    }
    expect(ordinaryY(doc)).toEqual(ordinaryY(natural));
  });

  it('clamps sticky ink to its containing block', () => {
    const { rects } = render('<div style="line-height:20px">Lead</div><div style="height:50px;width:55px;margin-left:20px">'
      + box('sticky', 'top:90px;left:45px', 'Sticky') + '</div>' + body);
    expect(rects).toEqual([[[56.25, 58.5, 24, 12]], [], []]);
  });

  it('uses the print viewport for a bottom inset even when the source is several pages later', () => {
    const { rects } = render(body + box('sticky', 'bottom:100px', 'Sticky') + body);
    expect(rects).toEqual([[[24, 111, 24, 12]], [], [], [], []]);
  });

  it('paints a bottom-sticky with negative z-index under ordinary ink on the earlier page', () => {
    const ordinary = body.replaceAll('line-height:60px', 'line-height:60px;background:lime');
    const { doc } = render(ordinary + box('sticky', 'bottom:100px;z-index:-1', 'Sticky') + body);
    expect(rectangles(doc, doc.Pages[0], true)).toEqual([
      [24, 111, 24, 12], [24, 18, 240, 45], [24, 63, 240, 45], [24, 108, 240, 45], [24, 153, 240, 45],
    ]);
  });

  it('applies sticky insets to a grid item without moving its grid sibling', () => {
    const { rects, doc } = render('<div style="line-height:20px">Lead</div>'
      + '<div style="display:grid;grid-template-columns:90px 90px;grid-template-rows:80px">'
      + box('sticky', 'top:70px;left:45px', 'Sticky') + '<div>Beside</div></div>' + body);
    expect(rects).toEqual([[[57.75, 70.5, 24, 12]], [], []]);
    expect(doc.Pages[0].GetTextFragments().find(({ text }) => text === 'Beside')?.quad[0]).toBe(91.5);
  });

  it('shifts absolute children along with their sticky containing block', () => {
    const { rects } = render('<div style="line-height:20px">Lead</div>'
      + '<div style="position:sticky;top:90px;left:45px;height:50px;width:120px;margin-left:20px">'
      + box('absolute', 'top:10px;left:15px', 'Child') + '</div>' + body);
    expect(rects).toEqual([[[69, 93, 24, 12]], [], []]);
  });
});
