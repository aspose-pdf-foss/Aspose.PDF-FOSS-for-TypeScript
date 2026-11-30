import { describe, expect, it } from 'vitest';
import { Document, UnsupportedFeatureError } from '../src/index.js';
import { measureTextBlock, wrapLines } from '../src/stamp.js';
import { buildGsub, buildOtFontFor, chainLookup, ligatureLookup, singleSubstDelta } from './helpers/build-sfnt.js';
import { buildStampTarget } from './helpers/build-stamp-target.js';

function setup() {
  const doc = Document.Open(buildStampTarget());
  const primary = doc.AddFont(buildOtFontFor({ cmap: [[32, 1], [65, 2], [97, 3]] }));
  const mark = doc.AddFont(buildOtFontFor({ cmap: [[0x301, 7]] }));
  const complete = doc.AddFont(buildOtFontFor({ cmap: [[65, 8], [97, 5], [0x301, 6], [0x3b2, 9]] }), { shape: true });
  const options = { font: primary, fallbackFonts: [mark, complete], fontSize: 10 };
  return { doc, page: doc.Pages[0], primary, mark, complete, options };
}

describe('ordered cluster font fallback', () => {
  it('measures the base and mark in the first complete face, without recording glyphs', () => {
    const { page, primary, complete, options } = setup();
    expect(page.MeasureText('Aa\u0301β', 10, primary, options)).toBeCloseTo(2 + 5 + 6 + 9);
    expect(primary.usedGids.size + complete.usedGids.size).toBe(0);
  });

  it('keeps a fallback ligature together when the primary can draw its first letter', () => {
    const { page, doc } = setup();
    const first = doc.AddFont(buildOtFontFor({ cmap: [[102, 3]] }));
    const ligature = doc.AddFont(buildOtFontFor({ cmap: [[102, 4], [105, 5]],
      gsub: buildGsub([ligatureLookup('liga', 4, [5], 12)]) }), { shape: true });
    const options = { font: first, fallbackFonts: [ligature] };
    expect(page.MeasureText('fi', 10, first, options)).toBeCloseTo(12);
    page.AddText('fi', 10, 30, options);
    expect([...ligature.usedGids]).toEqual([12]);
    expect(Document.Open(doc.Save()).Pages[0].GetText()).toContain('fi');
  });

  it('draws and extracts text using the same choices as wrapping and measurement', () => {
    const { doc, page, primary, mark, complete, options } = setup();
    const text = 'Aa\u0301 β';
    expect(wrapLines(text, 14, options)).toEqual([{ text: 'Aa\u0301', width: 13 }, { text: 'β', width: 9 }]);
    expect(measureTextBlock(text, 14, 12, options).remainder).toBe('β');
    expect(page.AddTextBlock([{ text, rise: 1 }], [10, 110, 14, 12], options)).toEqual([{ text: 'β', rise: 1 }]);
    page.AddText('Aa\u0301β', 10, 30, options);
    expect([...primary.usedGids]).toEqual([2]);
    expect([...mark.usedGids]).toEqual([]);
    expect([...complete.usedGids]).toEqual([5, 6, 9]);
    expect(Document.Open(doc.Save()).Pages[0].GetText()).toContain('Aa\u0301β');
  });

  it('rejects uncovered input before any output, including an off-page remainder', () => {
    const { page, primary, complete, options } = setup();
    const before = page.Contents.slice();
    const text = 'Aa\u0301 \u{1f985}';
    expect(() => page.MeasureText(text, 10, primary, options)).toThrow(UnsupportedFeatureError);
    expect(() => page.AddText(text, 10, 30, options)).toThrow(/U\+1F985/);
    expect(() => page.AddTextBlock(text, [10, 110, 14, 12], options)).toThrow(UnsupportedFeatureError);
    expect(() => page.AddText('a\u0301', 10, 30, { font: primary, fallbackFonts: [] })).toThrow(UnsupportedFeatureError);
    expect(page.Contents).toEqual(before);
    expect(primary.objNum ?? complete.objNum).toBeUndefined();
    expect(primary.usedGids.size + complete.usedGids.size).toBe(0);
  });

  it('positions mixed-face RTL text in visual order and provides its logical extraction', () => {
    const { doc, page } = setup();
    const alef = doc.AddFont(buildOtFontFor({ cmap: [[0x5d0, 3]] }), { shape: true });
    const bet = doc.AddFont(buildOtFontFor({ cmap: [[0x5d1, 4]] }), { shape: true });
    page.AddText('אב', 10, 30, { font: alef, fallbackFonts: [bet] });
    expect(new TextDecoder().decode(page.Contents)).toMatch(/<0004> Tj[\s\S]*<0003> Tj/);
    expect(Document.Open(doc.Save()).Pages[0].GetText({ actualText: true })).toContain('אב');
  });

  it('keeps a combining sequence intact even when wrapping anywhere', () => {
    const { options } = setup();
    expect(wrapLines('Aa\u0301A', 5, { ...options, breakAnywhere: true }))
      .toEqual([{ text: 'A', width: 2 }, { text: 'a\u0301', width: 11 }, { text: 'A', width: 2 }]);
  });

  it('does not turn a space inside a grapheme into a word boundary', () => {
    const { doc } = setup();
    const face = doc.AddFont(buildOtFontFor({ cmap: [[32, 3], [65, 1], [0x301, 2]] }));
    expect(wrapLines('A \u0301A', 4, { font: face, fontSize: 10, fallbackFonts: [], breakAnywhere: true }))
      .toEqual([{ text: 'A', width: 1 }, { text: ' \u0301', width: 5 }, { text: 'A', width: 1 }]);
  });

  it('keeps the font of a rich-text separator when the preceding run lacks space', () => {
    const { page, doc } = setup();
    const first = doc.AddFont(buildOtFontFor({ cmap: [[65, 2]] }));
    const text = [{ text: 'A', font: first }, { text: ' B' }];
    expect(page.AddTextBlock(text, [10, 120, 100, 24], { fallbackFonts: [] })).toBeNull();
    expect(Document.Open(doc.Save()).Pages[0].GetText()).toContain('A B');
  });

  it('uses Standard-14 first and bypasses the legacy loss callback when fallback succeeds', () => {
    const { doc, page, complete } = setup();
    page.AddText('Aβ', 10, 30, { fallbackFonts: [complete],
      onUndrawable: () => { throw new Error('covered text was reported missing'); } });
    expect([...complete.usedGids]).toEqual([9]);
    expect(Document.Open(doc.Save()).Pages[0].GetText()).toContain('Aβ');
  });

  it('resolves overlapping ligatures in different faces without creating a fictitious cluster', () => {
    const { doc, page } = setup();
    const ab = doc.AddFont(buildOtFontFor({ cmap: [[97, 2], [98, 3]],
      gsub: buildGsub([ligatureLookup('liga', 2, [3], 9)]) }), { shape: true });
    const bc = doc.AddFont(buildOtFontFor({ cmap: [[98, 4], [99, 5]],
      gsub: buildGsub([ligatureLookup('liga', 4, [5], 10)]) }), { shape: true });
    expect(page.MeasureText('abc', 10, ab, { fallbackFonts: [bc] })).toBe(14);
  });

  it('rejects .notdef in the final shaping context and tries the next font before recording', () => {
    const { doc, page } = setup();
    const primary = doc.AddFont(buildOtFontFor({ cmap: [[97, 3]] }));
    const contextual = doc.AddFont(buildOtFontFor({ cmap: [[97, 3], [98, 4]],
      gsub: buildGsub([chainLookup('calt', [[3]], [[4]], [], [{ seqIndex: 0, lookupIndex: 1 }]),
        singleSubstDelta('xxxx', 4, 5), singleSubstDelta('liga', 4, -4)]) }), { shape: true });
    expect(() => page.AddText('ab', 10, 10, { font: primary, fallbackFonts: [contextual] }))
      .toThrow(UnsupportedFeatureError);
    expect(primary.usedGids.size + contextual.usedGids.size).toBe(0);
    const last = doc.AddFont(buildOtFontFor({ cmap: [[98, 11]] }));
    page.AddText('ab', 10, 10, { font: primary, fallbackFonts: [contextual, last] });
    expect([...last.usedGids]).toEqual([11]);
    expect(contextual.usedGids.size).toBe(0);
  });

  it('handles manual soft hyphens as layout controls and preserves tab stop widths', () => {
    const { doc, page } = setup();
    const font = doc.AddFont(buildOtFontFor({ cmap: [[45, 1], [97, 2], [98, 3]] }));
    expect(wrapLines('a\u00adb', 100, { font, fontSize: 10, fallbackFonts: [], hyphenate: { mode: 'manual' } }))
      .toEqual([{ text: 'ab', width: 5 }]);
    expect(page.AddTextBlock('a\tXYZ', [10, 30, 30, 12], {
      font: 'Courier', fontSize: 10, fallbackFonts: [], tabStops: [{ position: 24 }],
    })).toBe('XYZ');
  });

  it('skips an optional leader whose final glyph is .notdef', () => {
    const { doc, page } = setup();
    const font = doc.AddFont(buildOtFontFor({ cmap: [[97, 3], [98, 4]] }));
    const dot = doc.AddFont(buildOtFontFor({ cmap: [[46, 4]], gsub: buildGsub([singleSubstDelta('liga', 4, -4)]) }), { shape: true });
    expect(page.AddTextBlock('a\tb', [10, 30, 100, 20], { font, fallbackFonts: [dot], fontSize: 10,
      tabStops: [{ position: 50, leader: 'dot' }] })).toBeNull();
    expect(dot.usedGids.size).toBe(0);
  });

  it('preserves visual glyph order inside an explicit bidi override', () => {
    const { doc, page } = setup();
    const font = doc.AddFont(buildOtFontFor({ cmap: [[97, 1], [98, 2], [99, 3], [100, 4], [101, 5]] }), { shape: true });
    page.AddText('a\u202ebcd\u202ce', 10, 30, { font, fallbackFonts: [] });
    expect([...font.usedGids]).toEqual([1, 4, 3, 2, 5]);
  });
});
