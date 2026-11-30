import { expect, it } from 'vitest';
import { Document } from '../src/index.js';
import { wrapLines } from '../src/stamp.js';
import { visitContent, type GlyphEvent } from '../src/text.js';
import { buildOtFontFor } from './helpers/build-sfnt.js';

function setup() {
  const doc = Document.New();
  const { page } = doc.AddPage();
  const requests: string[] = [];
  const font = doc.AddFont(buildOtFontFor({ cmap: [[97, 1], [98, 2]] }), {
    shaper: ({ text }) => {
      requests.push(text);
      return Array.from(text, (ch, cluster) => ({
        gid: ch === 'a' ? 1 : ch === 'b' ? 2 : 0, cluster,
        xAdvance: 500, xOffset: 0, yOffset: 0,
      }));
    },
  });
  return { doc, page, font, requests };
}

it.each(['plain', 'styled'])('skips CRLF and tab glyphs while measuring and drawing a %s block', kind => {
  for (const strict of [false, true]) {
    const { doc, page, font, requests } = setup();
    const text = 'a\tb\r\nb';
    const options = { font, fontSize: 10, align: 'right' as const, ...(strict ? { fallbackFonts: [] } : {}) };
    expect(wrapLines(text, 40, options).map(line => line.width)).toEqual([10, 5]);
    expect(font.usedGids.size).toBe(0);
    const rect: [number, number, number, number] = [50, 100, 40, 60];
    if (kind === 'plain') page.AddTextBlock(text, rect, options);
    else page.AddTextBlock([{ text, rise: 1 }], rect, options);
    const round = Document.Open(doc.Save());
    const glyphs: GlyphEvent[] = [];
    visitContent(round, round.Pages[0], { glyph: g => glyphs.push(g) });
    expect(glyphs.map(g => g.cid)).toEqual([1, 2, 2]);
    expect(glyphs.map(g => g.quad[0])).toEqual([80, 85, 85]);
    expect(round.Pages[0].GetText({ actualText: true })).toContain('a\tb');
    expect(requests.some(r => /[\r\n\t]/.test(r))).toBe(false);
  }
});

it('passes the original string to the shaper when stamping one line', () => {
  const { doc, page, font, requests } = setup();
  expect(page.MeasureText('a\tb', 10, font)).toBe(15);
  page.AddText('a\tb', 20, 40, { font });
  expect(requests).toContain('a\tb');
  const round = Document.Open(doc.Save());
  const glyphs: GlyphEvent[] = [];
  visitContent(round, round.Pages[0], { glyph: g => glyphs.push(g) });
  expect(glyphs.map(g => g.cid)).toEqual([1, 0, 2]);
});
