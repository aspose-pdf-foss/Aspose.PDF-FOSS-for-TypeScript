import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { parseContentStream } from '../src/content.js';
import { LinkAnnotation } from '../src/annotation.js';
import type { StructElement } from '../src/struct.js';
import { Document } from '../src/document.js';
import { ResourceLimitError } from '../src/errors.js';
import { placeElements } from '../src/flowplace.js';
import type { Page } from '../src/page.js';
import { PageFormat } from '../src/pageformat.js';
import { apply, IDENTITY, mul, visitContent, type GlyphEvent, type Matrix } from '../src/text.js';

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
const floatedOverflow = (side: 'left' | 'right' = 'left') => overflowHtml(40)
  .replace('<div style="width:220px', `<div style="float:${side};width:260px"><div style="width:220px`)
  .replace('</div><p>After</p>', '</div></div><p>After</p>');
const overflowNames = (doc: Document) => doc.Pages.map(page => page.GetTextFragments()
  .map(f => f.text).filter(text => text !== 'Lead').sort());
const lineNames = (first: number, last: number) => Array.from({ length: last - first + 1 },
  (_, i) => `Line${String(i + first).padStart(2, '0')}`);
const grayFills = (page: Page) => parseContentStream(page.Contents).flatMap(({ operator, operands }, i, ops) =>
  operator === 're' && ops[i - 1]?.operator === 'rg' && ops[i - 1].operands.every(channel => Number(channel) > 0.9)
    ? [operands] : []);
const baseline = (page: Page, name: string) => page.GetTextFragments().find(f => f.text === name)!.quad[1];
const linkQuads = (link: LinkAnnotation) => link.Dict.get('QuadPoints') as number[];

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

  it.each(['normal flow', 'a transformed float', 'a positioned stacking context'] as const)(
    'carries visible overflow from an untransformed block in %s',
    placement => {
      const floated = placement === 'a transformed float';
      const position = placement === 'a positioned stacking context' ? 'position:relative;z-index:0;' : '';
      const html = (floated ? floatedOverflow() : overflowHtml(40)).replace('transform:translateX(20px);', position)
        .replace('float:left;width:260px', 'float:left;width:260px;transform:translateX(20px)');
      const doc = renderOverflow(html);
      const x = floated ? 15 : 0;
      expect(doc.Pages).toHaveLength(2);
      assertPrintedPage(doc, doc.Pages[0], {
        text: ['After', ...lineNames(1, 10)].join(' '),
        words: { After: floated ? [195, 10.5] : [0, 40.5], Line01: [x, 10.5], Line10: [x, 145.5] },
        links: [],
      });
      assertPrintedPage(doc, doc.Pages[1], {
        text: lineNames(11, 16).join(' '),
        words: { Line11: [x, 10.5], Line16: [x, 85.5] },
        links: [[x, 135.75, x + 43.5, 149.25]],
      });
      expect(doc.Pages.map(grayFills)).toEqual([[[0, 120, 165, 30]], []]);
    },
  );

  it('keeps the ending border at the declared block edge in caller-owned rectangles', () => {
    const doc = Document.New();
    const html = overflowHtml(40).replace('transform:translateX(20px);', 'border-bottom:2px solid red;');
    const first = doc.AddPage(format).page;
    const { remainder } = first.AddHtml(html, rect);
    const second = doc.AddPage(format).page;
    expect(placeElements(doc, second, remainder, rect).remainder).toEqual([]);
    expect(overflowNames(doc)).toEqual([['After', ...lineNames(1, 10)], lineNames(11, 16)]);
    expect(baseline(first, 'Line01') - baseline(first, 'After')).toBeCloseTo(31.5);
    expect(doc.Pages.map(grayFills)).toEqual([[[0, 118.5, 165, 31.5]], []]);
    const borderFills = (page: Page) => parseContentStream(page.Contents).flatMap(({ operator, operands }, i, ops) =>
      operator === 're' && ops[i - 1]?.operator === 'rg' && ops[i - 1].operands.join(',') === '1,0,0' ? [operands] : []);
    expect(doc.Pages.map(borderFills)).toEqual([[[0, 118.5, 165, 1.5]], []]);
    expect(second.Annotations).toHaveLength(1);
  });

  it('carries upward translated line ink and both parts of its link across the cut', () => {
    const doc = renderOverflow(overflowHtml(40).replace('translateX(20px)', 'translate(20px,-15px)'));
    expect(overflowNames(doc)).toEqual([
      ['After', ...lineNames(2, 11)], ['Line11', ...lineNames(12, 16)],
    ]);
    const unshifted = renderOverflow(overflowHtml(40));
    expect(baseline(doc.Pages[0], 'After')).toBeCloseTo(baseline(unshifted.Pages[0], 'After'));
    const links = doc.Pages.map(page => page.Annotations.filter(a => a.Subtype === 'Link'));
    expect(links.map(page => page.length)).toEqual([1, 1]);
    const [before, after] = links.map(([link]) => link.Rect!);
    expect(before[1]).toBe(0);
    expect(after[3]).toBe(height);
    const original = unshifted.Pages[1].Annotations[0].Rect!;
    expect((before[3] - before[1]) + (after[3] - after[1])).toBeCloseTo(original[3] - original[1]);
    expect([before[0], before[2], after[0], after[2]]).toEqual([original[0], original[2], original[0], original[2]]);
  });

  it('carries skewed line ink and slanted link edges across the print cut', () => {
    const doc = renderOverflow(overflowHtml(40).replace('translateX(20px)', 'translate(20px,-15px) skewX(5deg)'));
    expect(overflowNames(doc)).toEqual([
      ['After', ...lineNames(2, 11)], ['Line11', ...lineNames(12, 16)],
    ]);
    const unshifted = renderOverflow(overflowHtml(40));
    expect(baseline(doc.Pages[0], 'After')).toBeCloseTo(baseline(unshifted.Pages[0], 'After'), 6);
    const pages = Document.Open(doc.Save()).Pages;
    const links = pages.map(page => page.Annotations.filter(a => a instanceof LinkAnnotation));
    expect(links.map(annotations => annotations.length)).toEqual([1, 1]);
    const [[before], [after]] = links;
    expect(before.Rect?.[1]).toBeCloseTo(0, 6);
    expect(after.Rect?.[3]).toBeCloseTo(height, 6);
    const seam = (link: LinkAnnotation, y: number) => linkQuads(link).filter((_, i, points) =>
      i % 2 === 0 && Math.abs(points[i + 1] - y) < 1e-6).sort((a, b) => a - b);
    const sourceSeam = seam(before, 0), targetSeam = seam(after, height);
    expect(sourceSeam).toHaveLength(2);
    expect(targetSeam).toHaveLength(2);
    sourceSeam.forEach((value, i) => expect(value).toBeCloseTo(targetSeam[i], 6));
    for (const link of [before, after]) {
      const points = linkQuads(link);
      expect(points).toHaveLength(8);
      const sloped = Array.from({ length: 4 }, (_, i) => {
        const j = (i + 1) % 4;
        return [points[2 * j] - points[2 * i], points[2 * j + 1] - points[2 * i + 1]];
      }).filter(([, dy]) => Math.abs(dy) > 1e-6);
      expect(sloped).toHaveLength(2);
      for (const [dx, dy] of sloped) expect(dx / dy).toBeCloseTo(-Math.tan(5 * Math.PI / 180), 5);
    }
  });

  it.each([
    ['rotated', 'transform-origin:0 0;transform:translate(20px,-8px) rotate(12deg)'],
    ['scaled', 'transform:translate(20px,-12px) scale(.8)'],
  ])('preserves the area and target of a %s link across the cut', (kind, transform) => {
    const html = overflowHtml(40).replace('transform:translateX(20px)', transform)
      .replace('href="https://example.test/overflow"', 'href="#tail"')
      .replace('<p>Line16</p>', '<p id="tail">Line16</p>');
    const control = Document.New();
    const pending = control.AddPage(format).page.AddHtml(html, rect).remainder;
    expect(placeElements(control, control.AddPage(format).page, pending, rect).remainder).toEqual([]);
    const original = control.Pages[1].Annotations.find(a => a instanceof LinkAnnotation)!;
    expect(original.Rect?.[1]).toBeLessThan(height);
    expect(original.Rect?.[3]).toBeGreaterThan(height);

    const doc = Document.New();
    doc.AddHtml(html, { format, tagged: true, marginLeft: 0, marginRight: 0, marginTop: 0, marginBottom: 0 });
    const saved = Document.Open(doc.Save());
    const links = saved.Pages.map(page => page.Annotations.filter(a => a instanceof LinkAnnotation));
    expect(links.map(annotations => annotations.length)).toEqual([1, 1]);
    const [[before], [after]] = links;
    expect(before.Dest).toEqual(after.Dest);
    expect(before.Dest).toMatchObject({ page: 2 });
    expect(before.Rect?.[1]).toBeCloseTo(0, 6);
    expect(after.Rect?.[3]).toBeCloseTo(height, 6);
    if (kind === 'rotated') expect(linkQuads(before).length).toBeGreaterThan(8);
    const area = (link: LinkAnnotation) => {
      const points = linkQuads(link);
      expect(points.length).toBeGreaterThan(0);
      expect(points.length % 8).toBe(0);
      let total = 0;
      for (let i = 0; i < points.length; i += 8) {
        let twice = 0;
        for (let j = 0; j < 8; j += 2) {
          const a = i + j, b = i + (j + 2) % 8;
          twice += points[a] * points[b + 1] - points[b] * points[a + 1];
        }
        expect(twice).toBeGreaterThan(0);
        total += twice / 2;
      }
      return total;
    };
    expect(area(before) + area(after)).toBeCloseTo(area(original), 4);
    expect(saved.GetStructTree()!.GetText().match(/Line11/g)).toEqual(['Line11']);
    expect([before, after].every(link => link.Dict.has('StructParent'))).toBe(true);
  });

  it('clips skewed ink to the print margins in physical coordinates', () => {
    const doc = Document.New();
    doc.AddHtml('<style>body,p{margin:0;font:10pt/12pt serif}</style>'
      + '<p style="transform-origin:0 0;transform:translate(12pt,36pt) skewX(5deg)">Across</p>', {
      format: PageFormat.custom(120, 60), marginLeft: 10, marginRight: 10, marginTop: 10, marginBottom: 10,
    });
    expect(doc.Pages).toHaveLength(2);
    for (const page of doc.Pages) {
      let matrix = IDENTITY;
      const stack: Matrix[] = [];
      let path: [number, number][] = [];
      const clips: [number, number][][] = [];
      for (const { operator, operands } of parseContentStream(page.Contents)) {
        if (operator === 'q') stack.push(matrix);
        else if (operator === 'Q') matrix = stack.pop()!;
        else if (operator === 'cm') matrix = mul(operands as Matrix, matrix);
        else if (operator === 'm') path = [apply(matrix, ...(operands as [number, number]))];
        else if (operator === 'l') path.push(apply(matrix, ...(operands as [number, number])));
        else if (operator === 'W') clips.push(path);
      }
      expect(clips.some(clip => clip.length === 4 && [[10, 10], [110, 10], [110, 50], [10, 50]].every(([x, y]) =>
        clip.some(([px, py]) => Math.abs(x - px) < 1e-5 && Math.abs(y - py) < 1e-5)))).toBe(true);
    }
  });

  it('creates no destination page for skewed ink outside the print width', () => {
    const doc = Document.New();
    doc.loadLimits = doc.loadLimits.with({ maxObjects: 3 });
    doc.AddHtml('<div style="transform:translate(1000pt,1000pt) skewX(5deg)">Far</div>', {
      format, marginLeft: 0, marginRight: 0, marginTop: 0, marginBottom: 0,
    });
    expect(doc.Pages).toHaveLength(1);
  });

  it.each([[6, 1], [15, 1], [18, 0]])('carries ink and links translated down by %dpx', (offset, sourceLinks) => {
    const html = overflowHtml(40).replace('translateX(20px)', `translate(20px,${offset}px)`)
      .replace('<p>Line10</p>', '<p><a href="https://example.test/ten">Line10</a></p>');
    const doc = renderOverflow(html);
    expect(doc.Pages[1].GetTextFragments().some(f => f.text === 'Line10')).toBe(true);
    const unshifted = renderOverflow(overflowHtml(40));
    expect(height - baseline(doc.Pages[1], 'Line10')).toBeCloseTo(offset * 0.75 - baseline(unshifted.Pages[0], 'Line10'));
    const links = doc.Pages.map(page => page.Annotations.filter(a => a.Subtype === 'Link').map(a => a.Rect!));
    expect(links.map(page => page.length)).toEqual([sourceLinks, 2]);
    if (sourceLinks > 0) {
      expect(links[0][0][1]).toBe(0);
      expect(links[1].some(rect => rect[3] === height)).toBe(true);
    }
    expect(links.flat().every(rect => rect[1] >= 0 && rect[3] <= height && rect[3] > rect[1])).toBe(true);
  });

  it('retains the translated fragment target and tags the split link text once', () => {
    const html = overflowHtml(40).replace('translateX(20px)', 'translate(20px,-15px)')
      .replace('<a href="https://example.test/overflow">', '<a id="cut" href="#tail">')
      .replace('<p>Line16</p>', '<p id="tail">Line16</p>')
      .replace('<p>After</p>', '<p><a href="#cut">After</a></p>');
    const doc = Document.New();
    doc.AddHtml(html, { format, tagged: true, marginLeft: 0, marginRight: 0, marginTop: 0, marginBottom: 0 });
    const saved = Document.Open(doc.Save());
    const tree = saved.GetStructTree()!;
    expect(tree.GetText().trim().split(/\s+/)).toEqual([...lineNames(2, 16), 'After']);
    const linkTags = (element: StructElement): StructElement[] => element.Type === 'Link'
      ? [element] : element.Children.flatMap(linkTags);
    expect(tree.Children.flatMap(linkTags).map(tag => tag.GetText().trim())).toEqual(['Line11', 'After']);
    const links = saved.Pages.map(page => page.Annotations.filter(a => a instanceof LinkAnnotation));
    expect(links[0]).toHaveLength(2);
    expect(links[1]).toHaveLength(1);
    expect(links[0].find(link => link.Rect![0] === 0)?.Dest).toMatchObject({
      page: 1, view: { type: 'XYZ', left: 15, top: 11.25 },
    });
    expect(links[0].find(link => link.Rect![0] === 15)?.Dest).toEqual(links[1][0].Dest);
    expect(links.flat().every(link => link.Dict.has('StructParent'))).toBe(true);
  });

  it('moves an ordinary line even if an earlier line has an inline grid', () => {
    const body = lineNames(1, 16).map(name => name === 'Line01'
      ? `${name} <span style="display:inline-grid">Box</span>`
      : name === 'Line10' ? '<a href="https://example.test/ten">Line10</a>' : name).join('<br>');
    const html = overflowHtml(40).replace('translateX(20px)', 'translate(20px,15px)')
      .replace(/<p>Line01<\/p>.*<p>Line16<\/p>/, `<p>${body}</p>`);
    const doc = renderOverflow(html);
    expect(doc.Pages[0].GetText()).toContain('Box');
    expect(doc.Pages[1].GetText()).toContain('Line10');
    expect(doc.Pages[1].Annotations.some(a => a instanceof LinkAnnotation
      && a.Action?.type === 'uri' && a.Action.uri === 'https://example.test/ten')).toBe(true);
  });

  it('places an inline grid only once when its line crosses the cut', () => {
    const doc = renderOverflow(overflowHtml(40).replace('translateX(20px)', 'translate(20px,-15px)')
      .replace('>Line11</a></p>', '>Line11</a> <span style="display:inline-grid">Box</span></p>'));
    expect(doc.Pages[0].GetText()).toContain('Box');
    expect(doc.Pages[1].GetText()).not.toContain('Box');
    expect(doc.Pages.map(page => page.Annotations.filter(a => a instanceof LinkAnnotation).length)).toEqual([1, 1]);
  });

  it('keeps whole lines together in the paint stream when one line crosses the cut', () => {
    const lines = Array.from({ length: 150 }, (_, i) => `Line${String(i + 1).padStart(3, '0')}`).join('<br>');
    const doc = renderOverflow('<style>body,p{margin:0;font:1pt/1pt monospace}</style>'
      + `<div style="height:10pt;transform:translateY(0.75pt)"><p>${lines}</p></div>`);
    expect(doc.Pages).toHaveLength(2);
    expect(doc.Pages[1].GetText()).toContain('Line150');
    const blocks = doc.Pages.flatMap(page => parseContentStream(page.Contents).filter(op => op.operator === 'BT'));
    expect(blocks.length).toBeLessThan(6);
  });

  it('checks the page budget before allocating pages for translated ink', () => {
    const doc = Document.New();
    doc.loadLimits = doc.loadLimits.with({ maxObjects: 3 });
    expect(() => doc.AddHtml('<div style="transform:translateY(10000px)">Far</div>', {
      format, marginLeft: 0, marginRight: 0, marginTop: 0, marginBottom: 0,
    })).toThrow(expect.objectContaining({ name: ResourceLimitError.name, message: expect.stringContaining('translated HTML pages') }));
    expect(doc.Pages).toHaveLength(1);
  });

  it('starts a 40px overflowing box in the final 20px of the first page', () => {
    const doc = renderOverflow(overflowHtml(40, 9));
    expect(overflowNames(doc)).toEqual([['Line01'], ['After', ...lineNames(2, 11)], lineNames(12, 16)]);
    expect(doc.Pages.map(grayFills)).toEqual([[[0, 0, 165, 15]], [[0, 135, 165, 15]], []]);
    expect(baseline(doc.Pages[1], 'Line02') - baseline(doc.Pages[1], 'After')).toBeCloseTo(15);
    expect(doc.Pages.map(page => page.Annotations.filter(a => a.Subtype === 'Link').length)).toEqual([0, 1, 0]);
  });

  it.each(['height:10px', 'padding-top:10px'])('counts an unpainted spacer with %s at the page edge', (style) => {
    const html = overflowHtml(12, 9).replace('<div style="width:220px',
      `<div style="${style}"></div><div style="width:220px`);
    const doc = renderOverflow(html);
    expect(overflowNames(doc)).toEqual([[], ['After', ...lineNames(1, 10)], lineNames(11, 16)]);
    expect(baseline(doc.Pages[1], 'Line01') - baseline(doc.Pages[1], 'After')).toBeCloseTo(9);
    expect(grayFills(doc.Pages[0])).toEqual([]);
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
    const html = overflowHtml(80, 8);
    const unshifted = renderOverflow(html);
    const doc = renderOverflow(html.replace('translateX(20px)', 'translate(20px,8%)'));
    expect(overflowNames(doc)).toEqual([lineNames(1, 2), ['After', ...lineNames(3, 12)], lineNames(13, 16)]);
    for (const [i, name] of ['Line01', 'Line03', 'Line13'].entries()) {
      expect(baseline(unshifted.Pages[i], name) - baseline(doc.Pages[i], name)).toBeCloseTo(i === 2 ? 0 : 2.4);
    }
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
      expect(height - line.quad[1]).toBeCloseTo([144, 9, 5.25][i]);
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
    const doc = Document.New();
    doc.AddHtml(floatedOverflow(), {
      format: PageFormat.custom(width, 2 * height), marginLeft: 0, marginRight: 0, marginTop: 0, marginBottom: 0,
    });
    expect(doc.Pages).toHaveLength(1);
    const words = doc.Pages[0].GetTextFragments().map(f => f.text.trim());
    const lines = Array.from({ length: 16 }, (_, i) => `Line${String(i + 1).padStart(2, '0')}`);
    expect(words.sort()).toEqual(['After', ...lines]);
  });

  it.each(['left', 'right', 'nested', 'transformed'] as const)('carries ink and links out of a %s float across pages', placement => {
    const right = placement === 'right';
    let html = placement === 'transformed' ? overflowHtml(40).replace('width:220px', 'float:left;width:260px')
      : floatedOverflow(right ? 'right' : 'left');
    if (placement === 'nested')
      html = html.replace('</style>', '</style><section style="position:relative;z-index:0">') + '</section>';
    const doc = renderOverflow(html);
    const x = right ? 60 : 15;
    expect(doc.Pages).toHaveLength(2);
    assertPrintedPage(doc, doc.Pages[0], {
      text: ['After', ...lineNames(1, 10)].join(' '),
      words: { After: [right ? 0 : 195, 10.5], Line01: [x, 10.5], Line10: [x, 145.5] },
      links: [],
    });
    assertPrintedPage(doc, doc.Pages[1], {
      text: lineNames(11, 16).join(' '),
      words: { Line11: [x, 10.5], Line16: [x, 85.5] },
      links: [[x, 135.75, x + 43.5, 149.25]],
    });
  });

  it('carries transformed ink alongside the continued layout content of a split float', () => {
    const doc = renderOverflow(floatedOverflow()
      .replace('</div></div><p>After</p>', `</div>${'<p>Tail00</p>'.repeat(9)}</div><p>After</p>`));
    expect(doc.Pages).toHaveLength(2);
    const words = doc.Pages.map(page => {
      const glyphs: string[] = [];
      visitContent(doc, page, { glyph: glyph => glyphs.push(glyph.text) });
      return glyphs.join('').match(/Line\d\d|After|Tail00/g)?.sort();
    });
    expect(words).toEqual([
      ['After', ...lineNames(1, 10), ...Array<string>(8).fill('Tail00')],
      [...lineNames(11, 16), 'Tail00'],
    ]);
    expect(doc.Pages[0].Annotations).toHaveLength(0);
    expect(doc.Pages[1].Annotations).toHaveLength(1);
    expect(doc.Pages[1].Annotations[0].Rect?.[0]).toBe(15);
  });

  it('paints float overflow behind a later stacking layer on the destination page', () => {
    const doc = renderOverflow(floatedOverflow()
      .replace('width:220px;height:40px;', 'position:relative;z-index:-1;width:220px;height:40px;')
      + '<p style="break-before:page;position:relative;z-index:0;background:#f00">Later</p>');
    expect(doc.Pages).toHaveLength(2);
    const glyphs: string[] = [];
    visitContent(doc, doc.Pages[1], { glyph: glyph => glyphs.push(glyph.text) });
    expect(glyphs.join('')).toBe([...lineNames(11, 16), 'Later'].join(''));
    expect(doc.Pages[1].Annotations).toHaveLength(1);
    expect(doc.Pages[0].Annotations).toHaveLength(0);
  });

  it.each(['direct', 'nested'] as const)('keeps translated ink in its %s stacking layer on the destination page', placement => {
    const nested = placement === 'nested';
    let html = floatedOverflow()
      .replace('width:220px;height:40px;', `position:relative;z-index:${nested ? -1 : 5};width:220px;height:40px;`)
      .replace('translateX(20px)', 'translate(20px,20px)');
    if (nested) html = html.replace('</style>', '</style><section style="position:relative;z-index:5;transform:translateX(4px)">')
      + '</section>';
    const doc = renderOverflow(html + '<p style="break-before:page;position:relative;z-index:0;background:#f00">Later</p>');
    expect(doc.Pages).toHaveLength(2);
    const glyphs: GlyphEvent[] = [];
    visitContent(doc, doc.Pages[1], { glyph: glyph => glyphs.push(glyph) });
    expect(glyphs.map(glyph => glyph.text).join('')).toBe(['Later', ...lineNames(10, 16)].join(''));
    const x = nested ? 18 : 15;
    expect(glyphs[5].quad[0]).toBeCloseTo(x);
    expect(doc.Pages[1].Annotations[0].Rect?.[0]).toBeCloseTo(x);
  });

  it('does not create new print pages for translated floats in a repeating fixed box', () => {
    const doc = Document.New();
    doc.AddHtml('<aside style="position:fixed;left:0;top:0;width:300px;height:40px">'
      + '<div style="float:left;width:260px"><div style="width:220px;height:40px;transform:translate(20px,260px)">'
      + '<p>Fixed</p></div></div></aside><p>Body</p>', {
      format, marginLeft: 0, marginRight: 0, marginTop: 0, marginBottom: 0,
      onProgress: ({ pageNumber }) => {
        if (pageNumber !== undefined && pageNumber > 2) throw new Error('fixed float allocated extra pages');
      },
    });
    expect(doc.Pages).toHaveLength(1);
    expect(doc.Pages[0].GetText().match(/Body/g)).toEqual(['Body']);
  });

  it('keeps an inline box with the translated slice of its negative stacking layer', () => {
    const doc = renderOverflow(floatedOverflow()
      .replace('width:220px;height:40px;', 'position:relative;z-index:-5;width:220px;height:40px;')
      .replace('translateX(20px)', 'translate(20px,20px)')
      .replace('<p>Line10</p>', '<p>Line10 <span style="display:inline-grid;position:relative;z-index:9">Inline</span></p>')
      + '<p style="break-before:page;position:relative;z-index:0;background:#f00">Later</p>');
    const glyphs: string[] = [];
    visitContent(doc, doc.Pages[1], { glyph: glyph => glyphs.push(glyph.text) });
    const text = glyphs.join('');
    expect(text.match(/Inline/g)).toEqual(['Inline']);
    expect(text).toMatch(/Inline.*Later/);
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
