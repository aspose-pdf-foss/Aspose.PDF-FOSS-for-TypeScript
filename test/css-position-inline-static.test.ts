import { expect, it } from 'vitest';
import { Document } from '../src/document.js';
import { PageFormat } from '../src/pageformat.js';
import { visitContent, type GlyphEvent } from '../src/text.js';

const format = PageFormat.custom(240, 195);
const head = '<!doctype html><style>body{margin:0;font:16px/20px Arial}</style>';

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
