import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { Document } from '../src/index.js';
import { visitContent, type GlyphEvent } from '../src/text.js';

// Transcribed from HarfBuzz 10.4.0. The commands and glyph-name mapping
// are documented alongside the unmodified font subsets.
type Row = [gid: number, cluster: number, advance: number, dx: number, dy: number];
interface Sample {
  script: string;
  file: string;
  text: string;
  upem: number;
  rows: Row[];
}
const samples: Sample[] = [
  { script: 'deva', file: '41071178fbce4956d151f50967af458dbf555f7b.ttf',
    text: 'दिसंबर', upem: 1024, rows: [
      [6, 0, 266, 0, 0], [2, 0, 541, 0, 0], [5, 2, 709, 0, 0],
      [1, 2, 0, 0, -1], [3, 4, 537, 0, 0], [4, 5, 436, 0, 0],
    ] },
  { script: 'khmr', file: '3998336402905b8be8301ef7f47cf7e050cbb1bd.ttf',
    text: '\u1781\u17d2\u1798\u17c2', upem: 1000, rows: [
      [55, 0, 288, 0, 0], [3, 0, 635, 0, 0], [98, 0, 0, 22, -26],
    ] },
];

function setup(sample: Sample) {
  const doc = Document.New();
  const { page } = doc.AddPage();
  const bytes = readFileSync(new URL('./fixtures/caller-shaper/' + sample.file, import.meta.url));
  const font = doc.AddFont(bytes, { shaper: ({ text, dir, script, unitsPerEm }) => {
    if (dir !== 'ltr' || script !== sample.script || unitsPerEm !== sample.upem) return undefined;
    if (text !== sample.text && text !== sample.text.repeat(2)) return undefined;
    const glyphs = sample.rows.map(([gid, cluster, xAdvance, xOffset, yOffset]) =>
      ({ gid, cluster, xAdvance, xOffset, yOffset }));
    return text === sample.text ? glyphs : glyphs.concat(glyphs.map(g =>
      ({ ...g, cluster: g.cluster + Array.from(sample.text).length })));
  } });
  return { doc, page, font };
}

function reopenedGlyphs(doc: Document): GlyphEvent[] {
  const glyphs: GlyphEvent[] = [];
  visitContent(doc, doc.Pages[0], { glyph: glyph => glyphs.push(glyph) });
  return glyphs;
}

describe.each(samples)('HarfBuzz 10.4.0 $script', sample => {
  it.each(['primary', 'fallback'])('measures and paints every glyph at its reference position with the %s face', mode => {
    const { doc, page, font } = setup(sample);
    const size = 20, x = 36, y = 700, scale = size / sample.upem;
    const primary = mode === 'primary' ? font : 'Helvetica';
    const options = mode === 'primary' ? {} : { fallbackFonts: [font] };
    const width = sample.rows.reduce((sum, row) => sum + row[2], 0) * scale;
    expect(page.MeasureText(sample.text, size, primary, options)).toBeCloseTo(width, 6);
    expect(font.usedGids.size).toBe(0);
    // The second copy reveals the first copy's final pen position, including
    // the restoration after Khmer's last glyph with an offset and zero advance.
    page.AddText(sample.text.repeat(2), x, y, { font: primary, fontSize: size, ...options });
    const round = Document.Open(doc.Save());
    const drawn = reopenedGlyphs(round);
    const rows = sample.rows.concat(sample.rows);
    expect(drawn.map(g => g.cid)).toEqual(rows.map(row => row[0]));
    let pen = x;
    for (const [i, [, , advance, dx, dy]] of rows.entries()) {
      expect(drawn[i].quad[0]).toBeCloseTo(pen + dx * scale, 5);
      expect(drawn[i].quad[1]).toBeCloseTo(y + dy * scale, 5);
      pen += advance * scale;
    }
    expect(round.Pages[0].GetText({ actualText: true }).trim()).toBe(sample.text.repeat(2));
  });

  it.each(['plain', 'styled'])('reopens a %s text block as the original logical string exactly once', kind => {
    const { doc, page, font } = setup(sample);
    const box: [number, number, number, number] = [36, 600, 300, 60];
    if (kind === 'plain') expect(page.AddTextBlock(sample.text, box, { font })).toBeNull();
    else expect(page.AddTextBlock([{ text: sample.text, font, rise: 2 }], box)).toBeNull();
    const round = Document.Open(doc.Save());
    expect(reopenedGlyphs(round).map(g => g.cid)).toEqual(sample.rows.map(r => r[0]));
    expect(round.Pages[0].GetText({ actualText: true }).trim()).toBe(sample.text);
  });
});

it('wraps adjacent Khmer syllables at a cluster boundary and paints one intact syllable per line', () => {
  const sample = samples[1];
  const { doc, page, font } = setup(sample);
  const size = 20;
  // Each four-code-point syllable is one cluster, 18.46pt wide.
  expect(page.AddTextBlock(sample.text.repeat(2), [36, 600, 19, 80],
    { font, fontSize: size, breakAnywhere: true })).toBeNull();
  const round = Document.Open(doc.Save());
  const glyphs = reopenedGlyphs(round);
  expect(glyphs.map(g => g.cid)).toEqual([55, 3, 98, 55, 3, 98]);
  expect(glyphs[0].quad[0]).toBeCloseTo(glyphs[3].quad[0], 5);
  expect(glyphs[0].quad[1] - glyphs[3].quad[1]).toBeGreaterThanOrEqual(size);
  expect(round.Pages[0].GetText({ actualText: true }).trim().split(/\s+/)).toEqual([sample.text, sample.text]);
});
