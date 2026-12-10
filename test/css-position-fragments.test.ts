import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { parseContentStream } from '../src/content.js';
import { Document } from '../src/document.js';
import { ResourceLimitError } from '../src/errors.js';
import { placeElements } from '../src/flowplace.js';
import type { Page } from '../src/page.js';
import { PageFormat } from '../src/pageformat.js';
import { visitContent, type GlyphEvent } from '../src/text.js';

interface PrintedPage {
  text: string;
  words: Record<string, [x: number, baseline: number]>;
  links: [number, number, number, number][];
}

// Chrome/152.0.7977.54 Page.printToPDF using the embedded @page with
// preferCSSPageSize and printBackground, and no headers or footers.
const oracle = JSON.parse(readFileSync(new URL('./fixtures/css-transform/fragment-goldens.json', import.meta.url), 'utf8')) as {
  chrome: string;
  paper: { width: number; height: number };
  cases: Record<'transformed' | 'nested' | 'root' | 'widget' | 'shortOverflow' | 'shortScaledOverflow'
    | 'shortStaticOverflow' | 'shortInsetOverflow' | 'zeroOverflow', { html: string; pages: PrintedPage[] }>;
  nestedCarry: {
    html: string;
    paper: { width: number; height: number };
    pages: { text: string; linkLeft: number[] }[];
  };
};
const { width, height } = oracle.paper;
const format = PageFormat.custom(width, height);
const rect: [number, number, number, number] = [0, 0, width, height];
const printStyle = '@page{size:320px 200px;margin:0}';

function assertPrintedPage(doc: Document, page: Page, expected: PrintedPage) {
  const words = page.GetTextFragments().flatMap(fragment => fragment.text.trim().split(/\s+/));
  expect(words.sort()).toEqual(expected.text.split(/\s+/).sort());
  const glyphs: GlyphEvent[] = [];
  visitContent(doc, page, { glyph: (glyph) => glyphs.push(glyph) });
  const text = glyphs.map((glyph) => glyph.text).join('');
  for (const [word, [x, baseline]] of Object.entries(expected.words)) {
    const index = text.indexOf(word);
    expect(index, word).toBeGreaterThanOrEqual(0);
    expect(glyphs[index].quad[0], word).toBeCloseTo(x, 2);
    // Both use the same line height. Chrome's Courier New font metrics
    // put its glyph baselines slightly higher than the built-in Courier.
    expect(Math.abs(height - glyphs[index].quad[1] - baseline), word).toBeLessThan(1.6);
  }
  const links = page.Annotations.filter((annotation) => annotation.Subtype === 'Link');
  expect(links).toHaveLength(expected.links.length);
  for (const [i, [left, bottom, right, top]] of expected.links.entries()) {
    const rect = links[i].Rect!;
    expect(rect[0]).toBeCloseTo(left, 2);
    // Chromium rounds the printed link edge to an integral CSS pixel.
    expect(Math.abs(rect[2] - right)).toBeLessThan(0.4);
    expect(Math.abs((rect[1] + rect[3] - bottom - top) / 2)).toBeLessThan(2);
  }
}

function renderPrintedCase(name: keyof typeof oracle.cases) {
  expect(oracle.chrome).toBe('Chrome/152.0.7977.54');
  const { html, pages } = oracle.cases[name];
  const doc = Document.New();
  const result = doc.AddHtml(html.replace(printStyle, ''), {
    format, marginLeft: 0, marginRight: 0, marginTop: 0, marginBottom: 0, interactiveForms: true,
  });
  expect(doc.Pages).toHaveLength(pages.length);
  expect(result.skipped).toEqual([]);
  expect(result.unsupported).toEqual([]);
  pages.forEach((expected, i) => assertPrintedPage(doc, doc.Pages[i], expected));
  return doc;
}

const overflowHtml = (boxHeight: number, precedingLines = 0, html = oracle.cases.shortOverflow.html) =>
  html.replace(printStyle, '').replace('height:40px', `height:${boxHeight}px`)
    .replace('</style>', '</style>' + '<p>Lead</p>'.repeat(precedingLines));
const overflowNames = (doc: Document) => doc.Pages.map(page => page.GetTextFragments()
  .map(f => f.text).filter(text => text !== 'Lead').sort());
const lineNames = (first: number, last: number) => Array.from({ length: last - first + 1 },
  (_, i) => `Line${String(i + first).padStart(2, '0')}`);
const grayFills = (page: Page) => parseContentStream(page.Contents).flatMap(({ operator, operands }, i, ops) =>
  operator === 're' && ops[i - 1]?.operator === 'rg' && Number(ops[i - 1].operands[0]) > 0.9 ? [operands] : []);
const baseline = (page: Page, name: string) => page.GetTextFragments().find(f => f.text === name)!.quad[1];

function renderOverflow(html: string) {
  const doc = Document.New();
  const result = doc.AddHtml(html, { format, marginLeft: 0, marginRight: 0, marginTop: 0, marginBottom: 0 });
  expect(result.skipped).toEqual([]);
  expect(result.unsupported).toEqual([]);
  return doc;
}

describe('fragmented positioned HTML', () => {
  it.each(['position:absolute;top:800px;height:20px', 'transform:translateX(10px);height:800px'])(
    'checks the document object budget before creating positioned pages for %s', style => {
      const doc = Document.New();
      doc.loadLimits = doc.loadLimits.with({ maxObjects: 3 });
      expect(() => doc.AddHtml(`<!doctype html><style>body{margin:0}</style><div style="${style};background:red"></div>`, {
        format, marginLeft: 0, marginRight: 0, marginTop: 0, marginBottom: 0,
      })).toThrow(expect.objectContaining({ name: ResourceLimitError.name, message: expect.stringContaining('positioned HTML pages') }));
      expect(doc.Pages).toHaveLength(1);
    },
  );

  it('uses the space remaining on the first page and each fragment’s own transform origin', () => {
    renderPrintedCase('transformed');
  });

  it('continues a short transformed box’s text without moving its following block', () => {
    const doc = renderPrintedCase('shortOverflow');
    const first = doc.Pages[0].GetTextFragments();
    expect(first.find(f => f.text === 'After')?.quad[1]).toBe(first.find(f => f.text === 'Line03')?.quad[1]);
    expect(doc.Pages.map(grayFills)).toEqual([[[0, 120, 165, 30]], []]);
  });

  it('starts a 40px overflowing box in the final 20px of the first page', () => {
    const doc = renderOverflow(overflowHtml(40, 9));
    expect(overflowNames(doc)).toEqual([['Line01'], ['After', ...lineNames(2, 11)], lineNames(12, 16)]);
    expect(doc.Pages.map(grayFills)).toEqual([[[0, 0, 165, 15]], [[0, 135, 165, 15]], []]);
    expect(baseline(doc.Pages[1], 'Line02') - baseline(doc.Pages[1], 'After')).toBeCloseTo(15);
    expect(doc.Pages.map(page => page.Annotations.filter(a => a.Subtype === 'Link').length)).toEqual([0, 1, 0]);
  });

  it('uses the 40px continuation of a 240px box for normal flow', () => {
    const html = overflowHtml(240).replace('<p>Line16</p>', '<p>Line16</p>'
      + Array.from({ length: 11 }, (_, i) => `<p>Extra${String(i + 1).padStart(2, '0')}</p>`).join(''));
    const doc = renderOverflow(html);
    const extra = Array.from({ length: 11 }, (_, i) => `Extra${String(i + 1).padStart(2, '0')}`);
    expect(overflowNames(doc)).toEqual([lineNames(1, 10), ['After', ...extra.slice(0, 4), ...lineNames(11, 16)], extra.slice(4)]);
    expect(doc.Pages.map(grayFills)).toEqual([[[0, 0, 165, 150]], [[0, 120, 165, 30]], []]);
    expect(baseline(doc.Pages[1], 'Line13')).toBeCloseTo(baseline(doc.Pages[1], 'After'));
  });

  it('resolves percentage translations against the frame height of each segment', () => {
    const html = overflowHtml(80, 8).replace('translateX(20px)', 'translate(20px,10%)');
    const doc = renderOverflow(html);
    expect(overflowNames(doc)).toEqual([lineNames(1, 2), ['After', ...lineNames(3, 12)], lineNames(13, 16)]);
    expect(height - baseline(doc.Pages[0], 'Line01')).toBeCloseTo(135);
    expect(height - baseline(doc.Pages[1], 'Line03')).toBeCloseTo(15);
    expect(height - baseline(doc.Pages[2], 'Line13')).toBeCloseTo(12);
  });

  it('continues a scaled split box through caller-owned rectangles', () => {
    const doc = Document.New();
    const html = overflowHtml(40, 9, oracle.cases.shortScaledOverflow.html);
    let remaining = doc.AddPage(format).page.AddHtml(html, rect).remainder;
    for (let i = 0; i < 2; i++) remaining = placeElements(doc, doc.AddPage(format).page, remaining, rect).remainder;
    expect(remaining).toEqual([]);
    expect(overflowNames(doc)).toEqual([['Line01'], ['After', ...lineNames(2, 11)], lineNames(12, 16)]);
    for (const [i, name] of ['Line01', 'Line02', 'Line12'].entries()) {
      const line = doc.Pages[i].GetTextFragments().find(f => f.text === name)!;
      expect(line.quad[0]).toBeCloseTo(41.25);
      expect(height - line.quad[1]).toBeCloseTo([144.75, 9.75, 6][i]);
    }
  });

  it('moves a short overflowing box when its inset leaves no room for the first line', () => {
    const html = overflowHtml(40, 9).replace('height:40px;', 'height:40px;padding:2px 6px 3px;'
      + 'border-top:2px solid red;border-bottom:3px solid lime;');
    const doc = renderOverflow(html);
    expect(overflowNames(doc)).toEqual([[], ['After', ...lineNames(1, 9)], lineNames(10, 16)]);
  });

  it('checks the page budget before laying out visible overflow from a short box', () => {
    const doc = Document.New();
    doc.loadLimits = doc.loadLimits.with({ maxObjects: 3 });
    const lines = '<p>Line</p>'.repeat(40);
    const html = '<!doctype html><style>body,p{margin:0;line-height:20px}</style>'
      + '<div style="height:40px;transform:translateX(20px)">' + lines + '</div>';
    expect(() => doc.AddHtml(html, {
      format, marginLeft: 0, marginRight: 0, marginTop: 0, marginBottom: 0,
    })).toThrow(expect.objectContaining({ name: ResourceLimitError.name, message: expect.stringContaining('positioned HTML pages') }));
    expect(doc.Pages).toHaveLength(1);
    expect(doc.Pages[0].GetText()).toBe('');
  });

  it('checks the page budget before painting a short box near the page edge', () => {
    const doc = Document.New();
    doc.loadLimits = doc.loadLimits.with({ maxObjects: 3 });
    const html = overflowHtml(40, 9).replace('<p>Line16</p>', '<p>Line16</p>' + '<p>Extra</p>'.repeat(40));
    expect(() => doc.AddHtml(html, {
      format, marginLeft: 0, marginRight: 0, marginTop: 0, marginBottom: 0,
    })).toThrow(expect.objectContaining({ name: ResourceLimitError.name, message: expect.stringContaining('positioned HTML pages') }));
    expect(doc.Pages).toHaveLength(1);
    expect(overflowNames(doc)).toEqual([[]]);
  });

  it.each(['shortScaledOverflow', 'shortStaticOverflow', 'shortInsetOverflow', 'zeroOverflow'] as const)(
    'matches Chrome placement for %s', name => { renderPrintedCase(name); },
  );

  it('returns short transformed overflow after placing the next block in a caller-owned rect', () => {
    const { html, pages } = oracle.cases.shortOverflow;
    const doc = Document.New();
    const first = doc.AddPage(format).page;
    const placed = first.AddHtml(html.replace(printStyle, ''), rect);
    expect(placed.remainder.length).toBeGreaterThan(0);
    assertPrintedPage(doc, first, pages[0]);
    const second = doc.AddPage(format).page;
    expect(placeElements(doc, second, placed.remainder, rect).remainder).toEqual([]);
    assertPrintedPage(doc, second, pages[1]);
  });

  it('keeps tagged overflow before the following sibling in document reading order', () => {
    const doc = Document.New();
    doc.AddHtml(oracle.cases.shortOverflow.html.replace(printStyle, ''), {
      format, marginLeft: 0, marginRight: 0, marginTop: 0, marginBottom: 0, tagged: true,
    });
    const saved = Document.Open(doc.Save());
    const lines = Array.from({ length: 16 }, (_, i) => `Line${String(i + 1).padStart(2, '0')}`);
    expect(saved.GetStructTree()!.GetText().trim().split(/\s+/)).toEqual([...lines, 'After']);
  });

  it('resumes a tall float inside short transformed overflow without repeating its first fragment', () => {
    const { html, pages } = oracle.cases.shortOverflow;
    const doc = Document.New();
    doc.AddHtml(html.replace(printStyle, '')
      .replace('<p>Line01</p>', '<div style="float:left;width:180px"><p>Line01</p>')
      .replace('</div><p>After</p>', '</div></div><p>After</p>'), {
      format, marginLeft: 0, marginRight: 0, marginTop: 0, marginBottom: 0,
      onProgress: ({ pageNumber }) => {
        if (pageNumber !== undefined && pageNumber > 2) throw new Error('float continuation repeated a page');
      },
    });
    expect(doc.Pages).toHaveLength(pages.length);
    doc.Pages.forEach((page, i) => assertPrintedPage(doc, page, pages[i]));
  });

  it('paints transformed overflow inside a float whose local box ends before the page does', () => {
    const { html } = oracle.cases.shortOverflow;
    const doc = Document.New();
    doc.AddHtml(html.replace(printStyle, '')
      .replace('<div style="width:220px', '<div style="float:left;width:260px"><div style="width:220px')
      .replace('</div><p>After</p>', '</div></div><p>After</p>'), {
      format: PageFormat.custom(width, 2 * height), marginLeft: 0, marginRight: 0, marginTop: 0, marginBottom: 0,
    });
    expect(doc.Pages).toHaveLength(1);
    const words = doc.Pages[0].GetTextFragments().map(f => f.text.trim());
    const lines = Array.from({ length: 16 }, (_, i) => `Line${String(i + 1).padStart(2, '0')}`);
    expect(words.sort()).toEqual(['After', ...lines]);
  });

  it('continues a nested absolute box beyond its short containing block', () => {
    renderPrintedCase('nested');
  });

  it('carries both transforms when a nested overlay schedules a later page', () => {
    const { html, paper, pages } = oracle.nestedCarry;
    const doc = Document.New();
    const result = doc.AddHtml(html.replace('@page{size:300px 120px;margin:0}', ''), {
      format: PageFormat.custom(paper.width, paper.height),
      marginLeft: 0, marginRight: 0, marginTop: 0, marginBottom: 0,
    });
    expect(result.skipped).toEqual([]);
    expect(result.unsupported).toEqual([]);
    expect(doc.Pages).toHaveLength(pages.length);
    for (const [i, page] of doc.Pages.entries()) {
      expect(page.GetText().trim().replace(/\s+/g, ' ')).toBe(pages[i].text);
      const links = page.Annotations.filter((annotation) => annotation.Subtype === 'Link');
      // Chromium can emit multiple rectangles at the page cut. Compare the
      // left positions shared by all link fragments on each printed page.
      expect([...new Set(links.map((link) => link.Rect![0]))]).toEqual(pages[i].linkLeft);
    }
  });

  it('continues a root absolute box across the same pages as normal flow', () => {
    renderPrintedCase('root');
  });

  it('creates a transformed absolute widget only on the continued page', () => {
    const rendered = renderPrintedCase('widget');
    const doc = Document.Open(rendered.Save());
    expect(doc.Pages[0].Annotations).toHaveLength(0);
    expect(doc.Pages[1].Annotations.map((annotation) => annotation.Subtype)).toEqual(expect.arrayContaining(['Link', 'Widget']));
    const field = doc.Form.Get('check');
    expect(field?.Value).toBe(true);
    expect(field?.Widgets).toHaveLength(1);
    // Chrome flattens the checkbox. Its 20px by 12px box at (18px, 255px)
    // moves 20px right and rebases y to the second 200px fragment.
    expect(field?.Widgets[0].get('Rect')).toEqual([28.5, 99.75, 43.5, 108.75]);
  });

  it('returns a positioned continuation usable from Page.AddHtml', () => {
    const { html, pages } = oracle.cases.transformed;
    const doc = Document.New();
    const first = doc.AddPage(format).page;
    const second = doc.AddPage(format).page;
    const third = doc.AddPage(format).page;
    const placed = first.AddHtml(html.replace(printStyle, ''), rect);
    expect(placed.remainder.length).toBeGreaterThan(0);
    assertPrintedPage(doc, first, pages[0]);
    const next = placeElements(doc, second, placed.remainder, rect);
    expect(next.remainder.length).toBeGreaterThan(0);
    assertPrintedPage(doc, second, pages[1]);
    expect(placeElements(doc, third, next.remainder, rect).remainder).toEqual([]);
    assertPrintedPage(doc, third, pages[2]);
  });
});
