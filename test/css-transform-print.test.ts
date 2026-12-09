import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { Document } from '../src/document.js';
import { PageFormat } from '../src/pageformat.js';
import { isDict, isStream } from '../src/types.js';
import type { HtmlFlowOptions } from '../src/htmlflow.js';
import { visitContent, type GlyphEvent } from '../src/text.js';
import { parseContentStream } from '../src/content.js';

const format = PageFormat.custom(240, 195);
const oracle = JSON.parse(readFileSync(new URL('./fixtures/css-transform/goldens.json', import.meta.url), 'utf8')) as {
  chrome: string;
  transform: string;
  html: string;
  matrix: [number, number, number, number, number, number];
  widget: [number, number, number, number];
};
const head = '<!doctype html><style>body{margin:0;font-family:sans-serif}</style>';

function render(html: string, interactiveForms = true) {
  const doc = Document.New();
  const options: HtmlFlowOptions = { interactiveForms };
  const result = doc.AddHtml(html, {
    ...options, format, marginLeft: 0, marginRight: 0, marginTop: 0, marginBottom: 0,
  });
  return { doc, result, page: doc.Pages[0] };
}

function closeCoordinates(actual: number[], expected: number[], tolerance = 0.002) {
  expect(actual).toHaveLength(expected.length);
  for (const [i, coordinate] of actual.entries()) expect(Math.abs(coordinate - expected[i]), `coordinate ${i}`).toBeLessThan(tolerance);
}

describe('print coordinates of transformed HTML descendants', () => {
  it('moves page text, the link quad, and the saved widget with the same affine transform', () => {
    expect(oracle.chrome).toMatch(/^Chrome\//);
    const plain = render(oracle.html.replace(`transform:${oracle.transform}`, ''));
    const rotated = render(oracle.html);
    const widget = rotated.doc.Form.Get('answer');
    expect(widget?.Value).toBe('Value');
    expect(rotated.result.skipped).toEqual([]);
    expect(rotated.result.unsupported).toEqual([]);
    const [a, b, c, d, e, f] = oracle.matrix;
    const map = (x: number, y: number): number[] => {
      const down = format.height - y;
      return [e * 0.75 + a * x + c * down, format.height - f * 0.75 - b * x - d * down];
    };
    const points = (coordinates: readonly number[]) =>
      coordinates.flatMap((x, i) => i % 2 === 0 ? map(x, coordinates[i + 1]) : []);
    const glyphs = ({ doc, page }: ReturnType<typeof render>): GlyphEvent[] => {
      const list: GlyphEvent[] = [];
      visitContent(doc, page, { glyph: (g) => list.push(g) });
      return list;
    };
    const before = glyphs(plain), after = glyphs(rotated);
    expect(after.map((g) => g.text).join('')).toBe('InkLink text');
    expect(after).toHaveLength(before.length);
    for (const [i, glyph] of before.entries()) {
      closeCoordinates(after[i].quad.slice(0, 2), map(glyph.quad[0], glyph.quad[1]));
      closeCoordinates(after[i].penEnd, map(...glyph.penEnd));
    }

    const oldLink = plain.page.Annotations.find((a) => a.Subtype === 'Link')!;
    const link = rotated.page.Annotations.find((a) => a.Subtype === 'Link')!;
    const [left, bottom, right, top] = oldLink.Rect!;
    closeCoordinates(link.Dict.get('QuadPoints') as number[],
      points([left, bottom, right, bottom, right, top, left, top]));

    const opened = Document.Open(rotated.doc.Save());
    const stored = opened.Form.Get('answer')!;
    const dict = stored.Widgets[0];
    const ap = opened.resolve(dict.get('AP'));
    const form = isDict(ap) ? opened.resolve(ap.get('N')) : undefined;
    if (!isStream(form)) throw new Error('Missing transformed widget appearance');
    const ops = parseContentStream(form.raw);
    expect(ops.some(({ operator }) => operator === 'Do')).toBe(true);
    closeCoordinates((form.dict.get('Matrix') as number[]).slice(0, 4), [a, -b, -c, d]);
    const [x0, y0, x1, y1] = oracle.widget;
    closeCoordinates(dict.get('Rect') as number[],
      [x0 * 0.75, format.height - y1 * 0.75, x1 * 0.75, format.height - y0 * 0.75], 0.02);
    stored.Value = 'Edited';
    const updated = opened.resolve(dict.get('AP'));
    const edited = isDict(updated) ? opened.resolve(updated.get('N')) : undefined;
    if (!isStream(edited)) throw new Error('Missing edited widget appearance');
    expect(edited.dict.get('BBox')).toEqual(form.dict.get('BBox'));
    expect(edited.dict.get('Matrix')).toEqual(form.dict.get('Matrix'));
  });

  it('composes nested transforms before bounding a widget', () => {
    const { doc, result } = render(head + '<div style="width:160px;height:110px;transform-origin:0 0;transform:translate(30px,40px) rotate(45deg)">'
      + '<div style="position:absolute;inset:0 auto auto 0;width:100px;height:80px;transform-origin:0 0;transform:rotate(-45deg)">'
      + '<input name="check" type="checkbox" checked style="position:absolute;left:8px;top:14px;width:24px;height:12px">'
      + '</div></div>');
    expect(result.unsupported).toEqual([]);
    expect(result.skipped).toEqual([]);
    const check = doc.Form.Get('check')!;
    expect(check.Value).toBe(true);
    closeCoordinates(check.Widgets[0].get('Rect') as number[],
      [38 * 0.75, format.height - 66 * 0.75, 62 * 0.75, format.height - 54 * 0.75]);
    check.Value = false;
    const ap = doc.resolve(check.Widgets[0].get('AP'));
    const states = isDict(ap) ? doc.resolve(ap.get('N')) : undefined;
    expect(isDict(states) && isStream(doc.resolve(states.get('Off')))).toBe(true);
  });

  it('uses the border box for percentages and the padding box for absolute insets', () => {
    const { doc, result } = render(head + '<div style="width:100px;height:60px;padding:8px;border:2px solid black;'
      + 'transform-origin:right bottom;transform:translate(25%,10%) scale(0.5)">'
      + '<input name="paced" style="position:absolute;inset:auto 10% 25% auto;width:20px;height:10px">'
      + '</div>');
    expect(result.unsupported).toEqual([]);
    expect(result.skipped).toEqual([]);
    // Untransformed border box 120 × 80px. The right/bottom anchor is
    // (120,80), with a (30,8) translation after scaling around it.
    // The padding box starts at (2,2) and is 116 × 76px.
    const nearRight = 2 + 116 - 11.6, nearBottom = 2 + 76 - 19;
    const mapX = (x: number) => (90 + x / 2) * 0.75;
    const mapY = (y: number) => format.height - (48 + y / 2) * 0.75;
    closeCoordinates(doc.Form.Get('paced')!.Widgets[0].get('Rect') as number[],
      [mapX(nearRight - 20), mapY(nearBottom), mapX(nearRight), mapY(nearBottom - 10)]);
  });

  it('keeps the existing page content and annotations outside the new drawing scope', () => {
    const doc = Document.New();
    const { page } = doc.AddPage(format);
    const old = page.AddLink({ rect: [4, 20, 32, 35], action: { type: 'uri', uri: 'https://example.test/old' } });
    page.AddTextBlock('Before', [4, 20, 72, 30]);
    const glyphs: GlyphEvent[] = [];
    visitContent(doc, page, { glyph: (g) => glyphs.push(g) });
    const original = glyphs[0].penEnd;
    const placed = page.AddHtml(head + '<div style="display:grid;grid-template-columns:100px 100px;grid-template-rows:35px">'
      + '<a href="https://example.test/new" style="position:relative;left:8px;top:5px;transform:translateX(10px)">New</a>'
      + '<span>Beside</span></div>', [40, 50, 165, 100]);
    expect(placed.remainder).toEqual([]);
    expect(old.Rect).toEqual([4, 20, 32, 35]);
    expect(old.Dict.has('QuadPoints')).toBe(false);
    const after: GlyphEvent[] = [];
    visitContent(doc, page, { glyph: (g) => after.push(g) });
    expect(after[0].penEnd).toEqual(original);
    expect(after.find((g) => g.text === 'N')?.quad[0]).toBeCloseTo(40 + 18 * 0.75, 5);
    expect(after.find((g, i) => i > glyphs.length && g.text === 'B')?.quad[0]).toBeCloseTo(115, 5);
  });

  it('moves a transformed block and its absolute children together to a new page', () => {
    const doc = Document.New();
    const result = doc.AddHtml(head + '<div style="height:55px;background:red"></div>'
      + '<div style="height:40px;transform:translateX(10px);position:relative">'
      + '<span style="position:absolute;left:3px;top:6px">Next page</span></div>', {
      format: PageFormat.custom(120, 60), marginLeft: 0, marginRight: 0, marginTop: 0, marginBottom: 0,
    });
    expect(result.skipped).toEqual([]);
    expect(doc.Pages).toHaveLength(2);
    expect(doc.Pages[0].GetText()).toBe('');
    expect(doc.Pages[1].GetText()).toBe('Next page');
  });

  it('keeps ordinary page breaks with relative offsets and a root overlay', () => {
    const body = '<p>First line</p>' + '<p>More words</p>'.repeat(14) + '<p>Last line</p>';
    const { doc, result } = render(head + '<style>p{margin:0}</style>'
      + '<div style="position:absolute;left:100px;top:10px">Overlay</div>'
      + `<div style="position:relative;left:5px">${body}</div>`);
    expect(result.skipped).toEqual([]);
    expect(doc.Pages).toHaveLength(2);
    expect(doc.Pages[0].GetText()).toContain('Overlay');
    expect(doc.Pages[1].GetText()).toContain('Last line');
  });

  it('takes an absolute descendant out of an inline line without splitting it', () => {
    const { doc, page } = render(head + '<div style="position:relative;height:70px">Before '
      + '<span><span style="position:absolute;left:100px;top:30px">Badge</span></span> After</div>');
    const glyphs: GlyphEvent[] = [];
    visitContent(doc, page, { glyph: (g) => glyphs.push(g) });
    const before = glyphs[0], after = glyphs.find((g) => g.text === 'A')!;
    expect(before.quad[1]).toBeCloseTo(after.quad[1], 6);
    expect(glyphs.filter((g) => g.text === 'B')[1].quad[0]).toBeCloseTo(75, 6);
  });

  it('retains ordinals across positioned list items', () => {
    const { page } = render(head + '<ol><li style="transform:translateX(40px)">First</li>'
      + '<li style="position:relative">Second<span style="position:absolute;left:130px;top:0">Badge</span></li>'
      + '<li>Third</li></ol>');
    const text = page.GetText();
    expect(text).toMatch(/1\.\s*First/);
    expect(text).toMatch(/2\.\s*Second/);
    expect(text).toMatch(/3\.\s*Third/);
    expect(text).toContain('Badge');
  });

  it('resolves relative percentages against the item’s grid area', () => {
    const { doc, page } = render(head + '<div style="display:grid;width:220px;grid-template-columns:100px 100px;gap:20px">'
      + '<div style="position:relative;left:50%">A</div><div style="position:relative;left:50%">B</div></div>');
    const glyphs: GlyphEvent[] = [];
    visitContent(doc, page, { glyph: (g) => glyphs.push(g) });
    expect(glyphs.map((g) => g.quad[0])).toEqual([37.5, 127.5]);
  });

  it('preserves the static form path unless interactive fields are enabled', () => {
    const { doc, page } = render(head + '<input name="same" value="Static">', false);
    expect(doc.Form.Fields).toHaveLength(0);
    expect(page.GetText()).toBe('Static');
    page.AddHtml(head + '<label>First name <input name="same" value="One"></label><input name="same" value="Two">'
      + '<input type="password" name="secret" value="discard-this">', [0, 0, 180, 90], { interactiveForms: true });
    expect(doc.Form.Fields.map((field) => [field.Name, field.Value])).toEqual([['same', 'One'], ['same_2', 'Two']]);
    expect(page.GetText()).not.toContain('discard-this');
  });
});
