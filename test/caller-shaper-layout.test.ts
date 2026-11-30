import { describe, expect, it } from 'vitest';
import { Document, UnsupportedFeatureError } from '../src/index.js';
import { measureTextBlock, wrapLines } from '../src/stamp.js';
import { textDriver } from '../src/textshape.js';
import { buildGsub, buildOtFontFor, ligatureLookup } from './helpers/build-sfnt.js';
import { buildStampTarget } from './helpers/build-stamp-target.js';

function glyph(gid: number, cluster: number, xAdvance = 400) {
  return { gid, cluster, xAdvance, xOffset: 0, yOffset: 0 };
}

describe('caller-shaped cluster coverage and wrapping', () => {
  it('retains the resolved script for punctuation after a face switch', () => {
    const doc = Document.Open(buildStampTarget());
    const primary = doc.AddFont(buildOtFontFor({ cmap: [[97, 1]] }));
    const fallback = doc.AddFont(buildOtFontFor({ cmap: [[120, 1]] }), {
      shaper: ({ text, script }) => script === 'latn'
        ? Array.from(text, (_, i) => glyph(8, i, text === '.b' ? 500 : 400)) : undefined,
    });
    const page = doc.Pages[0];
    expect(page.MeasureText('a.', 10, primary, { fallbackFonts: [fallback] })).toBe(5);
    expect(page.MeasureText('a.b', 10, primary, { fallbackFonts: [fallback] })).toBe(11);
    expect(wrapLines('a\t.b', 40, { font: primary, fontSize: 10, fallbackFonts: [fallback] }))
      .toEqual([{ text: 'a\t.b', width: 11 }]);
    page.AddText('a.b', 5, 10, { font: primary, fallbackFonts: [fallback] });
    expect([...fallback.usedGids]).toEqual([8]);
  });

  it('uses a handled cluster even when neither input code point is mapped', () => {
    const doc = Document.Open(buildStampTarget());
    const page = doc.Pages[0];
    const font = doc.AddFont(buildOtFontFor({ cmap: [[65, 3]] }), {
      shaper: ({ text }) => text === 'bc' ? [glyph(8, 0)] : undefined,
    });
    expect(page.MeasureText('bc', 10, font, { fallbackFonts: ['Courier'] })).toBe(4);
    expect(font.usedGids.size).toBe(0);
    page.AddText('bc', 5, 10, { font, fallbackFonts: ['Courier'] });
    expect([...font.usedGids]).toEqual([8]);
  });

  it('retries the whole shared cluster when even one of its glyphs is zero', () => {
    const doc = Document.Open(buildStampTarget());
    const page = doc.Pages[0];
    const primary = doc.AddFont(buildOtFontFor({ cmap: [[97, 1], [98, 2]] }), {
      shaper: ({ text }) => text === 'ab' ? [glyph(12, 0), glyph(0, 0)] : undefined,
    });
    const partial = doc.AddFont(buildOtFontFor({ cmap: [[97, 3]] }));
    expect(() => page.MeasureText('ab', 10, primary, { fallbackFonts: [partial] }))
      .toThrow(UnsupportedFeatureError);
    const complete = doc.AddFont(buildOtFontFor({ cmap: [[97, 8], [98, 9]] }));
    page.AddText('ab', 5, 10, { font: primary, fallbackFonts: [partial, complete] });
    expect([...primary.usedGids, ...partial.usedGids]).toEqual([]);
    expect([...complete.usedGids]).toEqual([8, 9]);
  });

  it('preserves a nominal hole in a declined run next to a handled script', () => {
    const doc = Document.Open(buildStampTarget());
    const primary = doc.AddFont(buildOtFontFor({ cmap: [[97, 1], [99, 2]] }), {
      shaper: ({ text }) => text === '\u0915' ? [glyph(9, 0)] : undefined,
    });
    const missing = doc.AddFont(buildOtFontFor({ cmap: [[98, 3]] }));
    doc.Pages[0].AddText('abc\u0915', 5, 10, { font: primary, fallbackFonts: [missing] });
    expect([...missing.usedGids]).toEqual([3]);
    expect([...primary.usedGids]).toEqual([1, 2, 9]);
  });

  it('ignores a declined face’s built-in ligature when it misses the preceding grapheme base', () => {
    const doc = Document.Open(buildStampTarget());
    const primary = doc.AddFont(buildOtFontFor({ cmap: [[46, 5], [0x301, 4]],
      gsub: buildGsub([ligatureLookup('liga', 4, [5], 12)]) }), { shaper: () => undefined });
    const fallback = doc.AddFont(buildOtFontFor({ cmap: [[97, 3], [0x301, 2]] }));
    expect(doc.Pages[0].MeasureText('a\u0301.', 10, primary, { fallbackFonts: [fallback] })).toBe(10);
  });

  it('checks nominal coverage again if the callback declines after a font switch', () => {
    const doc = Document.Open(buildStampTarget());
    const primary = doc.AddFont(buildOtFontFor({ cmap: [[97, 1]] }));
    const contextual = doc.AddFont(buildOtFontFor({ cmap: [[99, 2]] }), {
      shaper: ({ text }) => text === 'ab' ? [glyph(3, 0), glyph(4, 1)] : undefined,
    });
    const last = doc.AddFont(buildOtFontFor({ cmap: [[98, 6]] }));
    doc.Pages[0].AddText('ab', 5, 10, { font: primary, fallbackFonts: [contextual, last] });
    expect([...last.usedGids]).toEqual([6]);
    expect(contextual.usedGids.size).toBe(0);
  });

  it('uses code-point cluster boundaries for string and styled remainder offsets', () => {
    const doc = Document.Open(buildStampTarget());
    const font = doc.AddFont(buildOtFontFor({ cmap: [[97, 1], [98, 2]] }), {
      shaper: ({ text }) => Array.from(text).flatMap((ch, i) =>
        ch === '😁' && text.startsWith('😀😁') ? [] : [glyph(7, i)]),
    });
    const text = '😀😁😂';
    const options = { font, fontSize: 10, breakAnywhere: true };
    for (const opts of [options, { ...options, fallbackFonts: [] }]) {
      expect(wrapLines(text, 3, opts)).toEqual([{ text: '😀😁', width: 4 }, { text: '😂', width: 4 }]);
      expect(measureTextBlock([{ text, rise: 1 }], 3, 12, opts).remainder).toEqual([{ text: '😂', rise: 1 }]);
    }
    expect(font.usedGids.size).toBe(0);
  });

  it('measures contextual advances across adjacent single-code-point clusters when wrapping anywhere', () => {
    const doc = Document.Open(buildStampTarget());
    const font = doc.AddFont(buildOtFontFor({ cmap: [[97, 1]] }), {
      shaper: ({ text }) => Array.from(text, (_, cp) =>
        glyph(1, cp, cp === 0 && text.startsWith('ab') ? 800 : 300)),
    });
    const options = { font, fontSize: 10, breakAnywhere: true };
    for (const opts of [options, { ...options, fallbackFonts: [] }])
      expect(wrapLines('abc', 7, opts)).toEqual([{ text: 'a', width: 3 }, { text: 'bc', width: 6 }]);
  });

  it('exposes only UTF-16 offsets between complete caller clusters', () => {
    const doc = Document.Open(buildStampTarget());
    const font = doc.AddFont(buildOtFontFor({ cmap: [[97, 1]] }), {
      shaper: () => [glyph(7, 0), glyph(8, 2)],
    });
    const driver = textDriver(font, {}, true, '😀😁😂');
    expect([0, 1, 2, 3, 4, 5, 6].map(i => driver.canBreak?.(i)))
      .toEqual([true, false, false, false, true, false, true]);
  });

  it('reports coverage from the callback using the drawing call’s feature overrides', () => {
    const doc = Document.Open(buildStampTarget());
    const font = doc.AddFont(buildOtFontFor({ cmap: [[97, 1]] }), {
      shaper: ({ features }) => features?.liga ? [glyph(7, 0)] : [glyph(0, 0)],
    });
    const lost: string[] = [];
    const options = { font, onUndrawable: (u: { lost: string }) => lost.push(u.lost) };
    doc.Pages[0].AddText('bc', 5, 10, { ...options, features: { liga: true } });
    doc.Pages[0].AddText('a', 5, 20, options);
    expect(lost).toEqual(['a']);
  });

  it('keeps a cluster formed only in the chosen fallback span on one line', () => {
    const doc = Document.Open(buildStampTarget());
    const primary = doc.AddFont(buildOtFontFor({ cmap: [[97, 1]] }));
    const fallback = doc.AddFont(buildOtFontFor({ cmap: [[98, 2], [99, 3]] }), {
      shaper: ({ text }) => text === 'bc' ? [glyph(8, 0)] : undefined,
    });
    expect(wrapLines('abc', 3, { font: primary, fontSize: 10, fallbackFonts: [fallback], breakAnywhere: true }))
      .toEqual([{ text: 'a', width: 1 }, { text: 'bc', width: 4 }]);
  });

  it('accepts hard line breaks when the shaper has no glyph for a newline', () => {
    const doc = Document.Open(buildStampTarget());
    const font = doc.AddFont(buildOtFontFor({ cmap: [[97, 1]] }), {
      shaper: ({ text }) => Array.from(text, (ch, cp) => glyph(ch === '\n' ? 0 : 7, cp)),
    });
    expect(wrapLines('a\nb', 10, { font, fontSize: 10, fallbackFonts: [] }))
      .toEqual([{ text: 'a', width: 4 }, { text: 'b', width: 4 }]);
  });

  it('discovers clusters in the paragraph that follows a hard break', () => {
    const doc = Document.Open(buildStampTarget());
    const font = doc.AddFont(buildOtFontFor({ cmap: [[97, 1], [98, 2], [99, 3]] }), {
      shaper: ({ text }) => text === 'bc' ? [glyph(8, 0)] : undefined,
    });
    expect(wrapLines('a\nbc', 2, { font, fontSize: 10, breakAnywhere: true }))
      .toEqual([{ text: 'a', width: 1 }, { text: 'bc', width: 4 }]);
  });

  it('skips a dictionary hyphenation point inside a caller cluster', () => {
    const doc = Document.Open(buildStampTarget());
    const font = doc.AddFont(buildOtFontFor({ cmap: [[97, 1]] }), {
      shaper: ({ text }) => [glyph(7, 0, text.length * 100)],
    });
    expect(wrapLines('associate', 5, { font, fontSize: 10, hyphenate: { lang: 'en-US' } }))
      .toEqual([{ text: 'associate', width: 9 }]);
  });

  it('maps a suppressed soft hyphen back to the boundary in visible text', () => {
    const doc = Document.Open(buildStampTarget());
    const font = doc.AddFont(buildOtFontFor({ cmap: [[45, 1], [97, 1], [98, 2]] }), {
      shaper: ({ text }) => text === 'ab' ? [glyph(8, 0)] : undefined,
    });
    const options = { font, fontSize: 10, hyphenate: { mode: 'manual' as const } };
    for (const opts of [options, { ...options, fallbackFonts: [] }])
      expect(wrapLines('a\u00adb', 2, opts)).toEqual([{ text: 'ab', width: 4 }]);
  });

  it('draws a paragraph covered only after layout consumes structure', () => {
    const doc = Document.Open(buildStampTarget());
    const font = doc.AddFont(buildOtFontFor({ cmap: [[120, 1]] }), {
      shaper: ({ text }) => text === 'ab' ? [glyph(8, 0)] : undefined,
    });
    expect(wrapLines('a\u00adb\nab', 10, { font, fontSize: 10, hyphenate: { mode: 'manual' } }))
      .toEqual([{ text: 'ab', width: 4 }, { text: 'ab', width: 4 }]);
    const lost: string[] = [];
    doc.Pages[0].AddTextBlock('a\u00adb\nab', [10, 100, 20, 30], {
      font, fontSize: 10, hyphenate: { mode: 'manual' }, onUndrawable: u => lost.push(u.lost),
    });
    expect(lost).toEqual([]);
  });
});
