import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { parseContentStream } from '../src/content.js';
import { Document } from '../src/document.js';
import { placeElements } from '../src/flowplace.js';
import { PageFormat } from '../src/pageformat.js';
import { apply, IDENTITY, mul, visitContent, type GlyphEvent, type Matrix } from '../src/text.js';

const format = PageFormat.custom(240, 195);
const head = '<!doctype html><style>body{margin:0;font:16px/20px Arial}</style>';

type Rect = [number, number, number, number];
const staticOracle = JSON.parse(readFileSync(new URL('./fixtures/css-transform/static-goldens.json', import.meta.url), 'utf8')) as {
  chrome: string;
  cases: Record<string, {
    html: string; pages: Rect[][]; paper?: [number, number]; color?: string; link?: boolean; verticalTolerance?: number;
  }>;
};

function positionedFills(doc: Document, color: string) {
  return doc.Pages.map(page => {
    const stack: { matrix: Matrix; fill: string }[] = [];
    let state = { matrix: IDENTITY, fill: '' };
    let rect: Rect | undefined;
    const fills: Rect[] = [];
    for (const { operator, operands } of parseContentStream(page.Contents)) {
      if (operator === 'q') stack.push(state);
      if (operator === 'Q') state = stack.pop()!;
      if (operator === 'cm') state = { ...state, matrix: mul(operands as Matrix, state.matrix) };
      if (operator === 'rg') state = { ...state, fill: operands.join(',') };
      if (operator === 're') {
        const [x, y, width, height] = operands as number[];
        const [left, bottom] = apply(state.matrix, x, y);
        const [right, top] = apply(state.matrix, x + width, y + height);
        rect = [left, page.CropBox[3] - top, right - left, top - bottom];
      }
      if ((operator === 'f' || operator === 'f*') && rect !== undefined && state.fill === color
        && (color !== '1,0,1' || rect[2] >= 8.5)) fills.push(rect);
      if (operator === 'f' || operator === 'f*' || operator === 'n') rect = undefined;
    }
    return fills;
  });
}

it.each(Object.entries(staticOracle.cases))('matches Chrome print static geometry for %s', (_id, fixture) => {
  expect(staticOracle.chrome).toBe('Chrome/152.0.7977.54');
  const doc = Document.New();
  const paper = fixture.paper ?? [240, 150];
  const report = doc.AddHtml('<!doctype html><style>html,body{margin:0}body{font:12px/20px Arial}</style>' + fixture.html, {
    format: PageFormat.custom(...paper), marginLeft: 0, marginRight: 0, marginTop: 0, marginBottom: 0,
  });
  expect(report.skipped).toEqual([]);
  expect(report.unsupported).toEqual([]);
  const pages = positionedFills(doc, fixture.color ?? '0,1,0');
  expect(pages).toHaveLength(fixture.pages.length);
  for (const [i, fills] of pages.entries()) {
    expect(fills).toHaveLength(fixture.pages[i].length);
    fills.forEach((rect, j) => rect.forEach((value, k) => {
      const expected = fixture.pages[i][j][k];
      if (k % 2 !== 0 && fixture.verticalTolerance !== undefined)
        expect(Math.abs(value - expected)).toBeLessThan(fixture.verticalTolerance);
      else expect(value).toBeCloseTo(expected, 1);
    }));
    if (fixture.link) expect(doc.Pages[i].Annotations.filter(a => a.Subtype === 'Link')).toHaveLength(fills.length);
  }
});

const gridInsetOrigin = JSON.parse(readFileSync(new URL('./fixtures/css-transform/grid-inset-origin-goldens.json', import.meta.url), 'utf8')) as {
  paperPx: [number, number];
  baseCase: string;
  leadHtml: string;
  cases: Record<string, {
    lead?: boolean; margin?: string; placement?: string; insets?: string; pageMargins?: Rect; dom: Rect;
  }>;
};

it.each(Object.entries(gridInsetOrigin.cases))('resolves grid-area insets in the containing block with %s', (_id, fixture) => {
  const { html } = staticOracle.cases[gridInsetOrigin.baseCase];
  const body = (fixture.lead ? gridInsetOrigin.leadHtml : '') + html
    .replace(';position:relative;margin:0', `;position:relative;margin:${fixture.margin ?? '0'}`)
    .replace('grid-area:slot;left:50%;top:50%;', (fixture.placement ?? 'grid-area:slot;') + (fixture.insets ?? 'left:50%;top:50%;'));
  const pt = (px: number) => 0.75 * px;
  const [width, height] = gridInsetOrigin.paperPx;
  const [top, right, bottom, left] = fixture.pageMargins ?? [0, 0, 0, 0];
  const doc = Document.New();
  const report = doc.AddHtml('<!doctype html><style>html,body{margin:0}body{font:12px/20px Arial}</style>' + body, {
    format: PageFormat.custom(pt(width), pt(height)),
    marginTop: pt(top), marginRight: pt(right), marginBottom: pt(bottom), marginLeft: pt(left),
  });
  expect(report.skipped).toEqual([]);
  expect(report.unsupported).toEqual([]);
  // The DOM measures from the content origin, so the PDF also adds the paper margins.
  const [x, y, boxWidth, boxHeight] = fixture.dom;
  expect(positionedFills(doc, '1,0,0')).toEqual([[[x + left, y + top, boxWidth, boxHeight].map(pt)]]);
});

it.each([false, true])('resolves an inline containing block into an earlier caller-owned rect with same page = %s', samePage => {
  const { html, paper, pages, color } = staticOracle.cases['inline-static-px'];
  const [width, height] = paper!;
  const doc = Document.New();
  const format = PageFormat.custom(width + 10, height * 2);
  const first = doc.AddPage(format).page;
  const placed = first.AddHtml(html, [0, height, width, height]);
  expect(placed.remainder.length).toBeGreaterThan(0);
  expect(first.Annotations).toHaveLength(0);
  const second = samePage ? first : doc.AddPage(format).page;
  const continued = placeElements(doc, second, placed.remainder, [10, 0, width, height]);
  expect(continued.remainder).toEqual([]);
  const [firstFills, secondFills] = positionedFills(doc, color!);
  expect(firstFills).toHaveLength(1);
  if (!samePage) expect(secondFills).toEqual([]);
  expect(firstFills[0][0]).toBeCloseTo(pages[0][0][0]);
  expect(Math.abs(firstFills[0][1] - pages[0][0][1])).toBeLessThan(2);
  expect(first.Annotations.filter(a => a.Subtype === 'Link')).toHaveLength(1);
});

it('waits for a positioned inline ancestor before painting its nested absolute link', () => {
  const doc = Document.New();
  doc.AddHtml(head + '<div>FIRST</div><div style="break-before:page"><span style="position:relative">A'
    + '<span style="position:absolute;left:8px;top:2px;width:80px;height:20px">'
    + '<span style="position:relative">B<a href="https://ink.example/"'
    + ' style="position:absolute;left:4px;top:0;width:10px;height:9px">X</a></span></span></span></div>', {
    format: PageFormat.custom(150, 45), marginLeft: 0, marginRight: 0, marginTop: 0, marginBottom: 0,
  });
  expect(doc.Pages.map(page => page.Annotations.filter(a => a.Subtype === 'Link').length)).toEqual([0, 1]);
});

function render(markup: string) {
  const doc = Document.New();
  const result = doc.AddHtml(head + markup, {
    format, marginLeft: 0, marginRight: 0, marginTop: 0, marginBottom: 0, interactiveForms: true,
  });
  const page = doc.Pages[0];
  const glyphs: GlyphEvent[] = [];
  visitContent(doc, page, { glyph: (g) => glyphs.push(g) });
  expect(result.unsupported).toEqual([]);
  expect(result.skipped).toEqual([]);
  return { doc, page, glyphs };
}

function moved(actual: readonly number[], original: readonly number[], dx: number, dy: number) {
  expect(actual).toHaveLength(original.length);
  actual.forEach((value, i) => expect(value).toBeCloseTo(original[i] + (i % 2 === 0 ? dx : dy), 5));
}

function fieldRect(doc: Document, name: string) {
  return doc.Form.Get(name)!.Widgets[0].get('Rect') as number[];
}

it('offsets wrapped inline link text and annotations without moving adjacent text', () => {
  // Chrome/152.0.7977.54 print media: both link fragments move by (12,7)px,
  // and a nested relative span can move separately from either fragment.
  const markup = (offset: string, nestedOffset: string) => '<section style="width:110px">A '
    + `<a href="https://example.test/inline" style="${offset}">one two three <span style="${nestedOffset}">four</span> five</a> <span>End</span></section>`;
  const plain = render(markup('', 'color:red'));
  const relative = render(markup('position:relative;left:12px;top:7px', 'color:red;position:relative;right:4px;bottom:2px'));
  expect(relative.glyphs.map(g => g.text)).toEqual(plain.glyphs.map(g => g.text));
  const text = plain.glyphs.map(g => g.text).join('');
  const start = text.indexOf('one'), end = text.indexOf('End'), nested = text.indexOf('four');
  expect(start).toBeGreaterThan(0);
  expect(end).toBeGreaterThan(nested);
  expect(new Set(plain.glyphs.slice(start, end).filter(g => g.text !== ' ').map(g => g.penEnd[1])).size)
    .toBeGreaterThan(1);
  for (const [i, glyph] of relative.glyphs.entries()) {
    if (glyph.text === ' ') continue;
    const inside = i >= start && i < end;
    const inNested = i >= nested && i < nested + 'four'.length;
    moved(glyph.penEnd, plain.glyphs[i].penEnd, inside ? inNested ? 6 : 9 : 0, inside ? inNested ? -3.75 : -5.25 : 0);
  }
  const old = plain.page.Annotations.filter(a => a.Subtype === 'Link');
  const links = relative.page.Annotations.filter(a => a.Subtype === 'Link');
  expect(links.length).toBeGreaterThanOrEqual(2);
  expect(links).toHaveLength(old.length);
  const nestedGlyph = plain.glyphs[nested];
  links.forEach((link, i) => {
    const rect = old[i].Rect!;
    const inNested = Math.abs(rect[0] - nestedGlyph.quad[0]) < 0.001 && rect[1] < nestedGlyph.penEnd[1]
      && rect[3] > nestedGlyph.penEnd[1];
    moved(link.Rect!, rect, inNested ? 6 : 9, inNested ? -3.75 : -5.25);
  });
});

it('takes the block static position after its preceding margin and resolves the other axis against the padding box', () => {
  // Chrome/152.0.7977.54 print media: auto X/Y (30,43), explicit top (30,17).
  const markup = (insets: string) => '<section style="position:relative;margin-left:20px;width:180px;padding:8px;border:2px solid">'
    + '<div style="height:24px;margin-bottom:9px;background:red"></div>'
    + `<input name="anchor" style="position:absolute;display:block;width:20px;height:10px;${insets}">`
    + '<div style="height:16px;background:green"></div></section>';
  const { doc } = render(markup(''));
  moved(fieldRect(doc, 'anchor'), [22.5, 155.25, 37.5, 162.75], 0, 0);
  const explicit = render(markup('top:15px'));
  moved(fieldRect(explicit.doc, 'anchor'), [22.5, 174.75, 37.5, 182.25], 0, 0);
});

it('takes the inline static position from the source line after a forced break', () => {
  // Chrome/152.0.7977.54 print media: anchor at the same x as CC,
  // 20px below the containing box's content top. An explicit left ignores x.
  const markup = (insets: string) => '<section style="position:relative;margin-left:20px;width:180px;padding:8px;border:2px solid">'
    + 'AA<br>BB'
    + `<span><input name="anchor" style="position:absolute;width:20px;height:10px;${insets}"></span>`
    + 'CC</section>';
  const { doc, glyphs } = render(markup(''));
  const x = glyphs.find(g => g.text === 'C')!.quad[0];
  moved(fieldRect(doc, 'anchor'), [x, 165, x + 15, 172.5], 0, 0);
  const explicit = render(markup('left:14px'));
  moved(fieldRect(explicit.doc, 'anchor'), [27, 165, 42, 172.5], 0, 0);
});

it('resolves an absolute inset against its nearest positioned inline ancestor', () => {
  // Chrome/152.0.7977.54 locates the widget 5px right and 6px below the
  // translated inline fragment, whose top is 18px in this print area.
  const { doc, glyphs } = render('<section style="position:relative;padding:8px;border:2px solid">Prefix '
    + '<span style="position:relative;left:12px;top:7px">Marker'
    + '<input name="anchor" style="position:absolute;left:5px;top:6px;width:20px;height:10px">'
    + '</span></section>');
  const x = glyphs.find(g => g.text === 'M')!.quad[0] + 3.75;
  const [left, bottom, right, top] = fieldRect(doc, 'anchor');
  expect(left).toBeCloseTo(x, 5);
  expect(right).toBeCloseTo(x + 15, 5);
  expect(Math.abs(top - 177)).toBeLessThan(1);
  expect(bottom).toBeCloseTo(top - 7.5, 5);
});

it('uses the later source page for a root absolute box with automatic block insets', () => {
  // Chrome/152.0.7977.54 Page.printToPDF emits two pages. Only the second
  // page gets the link, at x=49.5pt after BEFORE on its first line.
  const doc = Document.New();
  doc.AddHtml(head + '<div>FIRST<br>SECOND<br>THIRD<br>FOURTH</div>'
    + '<div style="height:40px;background:#eee">BEFORE'
    + '<a href="https://example.test/position" style="position:absolute;background:yellow">ANCHOR</a>AFTER</div>',
  { format: PageFormat.custom(240, 60), marginLeft: 0, marginRight: 0, marginTop: 0, marginBottom: 0 });
  expect(doc.Pages).toHaveLength(2);
  expect(doc.Pages[0].Annotations).toHaveLength(0);
  const link = doc.Pages[1].Annotations.find(a => a.Subtype === 'Link');
  expect(Math.abs(link!.Rect![0] - 49.5)).toBeLessThan(0.5);
});
