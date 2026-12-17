import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { CffFont } from '../src/cff.js';
import { Document } from '../src/document.js';
import { shrinkNameKeyedCff } from '../src/fontshrink.js';
import { gidForProgram } from '../src/glyphprogram.js';
import { buildCidCff, buildManyGlyphCff } from './helpers/build-cff.js';
import { buildSvgPdf } from './helpers/build-svg-fixtures.js';

const fixture = (name: string) => readFileSync(new URL('./fixtures/cff/predefined_' + name + '.cff', import.meta.url));

describe('predefined CFF charsets (fdcy.7)', () => {
  it.each([
    ['isoadobe', ['.notdef', 'space', 'exclam', 'quotedbl', 'numbersign']],
    ['expert', ['.notdef', 'space', 'exclamsmall', 'Hungarumlautsmall', 'dollaroldstyle']],
    ['expertsubset', ['.notdef', 'space', 'dollaroldstyle', 'dollarsuperior', 'parenleftsuperior']],
  ] as const)('reads the five %s names in glyph order', (name, names) => {
    const font = new CffFont(fixture(name));
    expect(font.numGlyphs).toBe(5);
    expect(font.charsetNames()).toEqual(names);
    expect(font.usesStandardEncoding()).toBe(true);
    expect(font.builtinEncoding()).toBeUndefined();
  });

  it.each([
    [0, 229, 'zcaron'],
    [1, 166, 'Ydieresissmall'],
    [2, 87, 'commainferior'],
  ] as const)('limits charset %i to its actual length and uses .notdef beyond it', (charset, length, last) => {
    expect(new CffFont(buildManyGlyphCff(1, charset)).charsetNames()).toEqual(['.notdef']);
    const names = new CffFont(buildManyGlyphCff(length + 1, charset)).charsetNames();
    expect(names).toHaveLength(length + 1);
    expect(names.slice(-2)).toEqual([last, '.notdef']);
  });

  it('keeps the nonconsecutive fraction SIDs in both Expert tables', () => {
    const expert = new CffFont(buildManyGlyphCff(103, 1)).charsetNames();
    const subset = new CffFont(buildManyGlyphCff(57, 2)).charsetNames();
    const fractions = ['onequarter', 'onehalf', 'threequarters'];
    expect(expert.slice(100)).toEqual(fractions);
    expect(subset.slice(54)).toEqual(fractions);
  });

  it.each([1, 2] as const)('never interprets Expert selector %i as a CID assignment', charset => {
    const font = new CffFont(buildCidCff(charset));
    expect(font.charsetNames()).toEqual([]);
    expect(font.cidToGid(1)).toBe(0);
  });

  it.each([[1, 4], [2, 2]] as const)('keeps charset %i and the Expert encoding when shrinking', (charset, gid) => {
    const raw = buildManyGlyphCff(12, charset, 1);
    const shrunk = new CffFont(shrinkNameKeyedCff(raw, new Set([gid])).bytes);
    expect(shrunk.charsetNames()[gid]).toBe('dollaroldstyle');
    expect(shrunk.usesStandardEncoding()).toBe(false);
    expect(shrunk.glyphPath(gid)).toEqual(new CffFont(raw).glyphPath(gid));
  });

  for (const [name, gid] of [['expert', 4], ['expertsubset', 2]] as const) {
    it('resolves dollaroldstyle by name in ' + name + ' independently of the character code', () => {
      const cff = new CffFont(fixture(name));
      expect(gidForProgram({ cff }, 65, 'A', () => 'dollaroldstyle')).toBe(gid);
      expect(gidForProgram({ cff }, 65, 'A', () => 'A')).toBeUndefined();
      expect(cff.glyphPath(gid)).toEqual([
        { op: 'M', x: 50, y: 0 },
        { op: 'L', x: 50 + gid * 40, y: 0 },
        { op: 'L', x: 50 + gid * 40, y: 300 + gid * 50 },
        { op: 'Z' },
      ]);
    });

    it('paints the ' + name + ' outline selected by PDF Differences', () => {
      const raw = fixture(name);
      const page = Document.Open(buildSvgPdf({
        mediaBox: [0, 0, 70, 70],
        resources: '<< /Font << /F 5 0 R >> >>',
        content: 'BT /F 100 Tf 1 0 0 rg 10 10 Td <41> Tj ET',
        extra: {
          5: '<< /Type /Font /Subtype /Type1 /BaseFont /Predef /FirstChar 65 /LastChar 65 /Widths [500]'
            + ' /Encoding << /Type /Encoding /Differences [65 /dollaroldstyle] >> /FontDescriptor 6 0 R >>',
          6: '<< /Type /FontDescriptor /FontName /Predef /Flags 4 /FontBBox [50 0 210 500]'
            + ' /ItalicAngle 0 /Ascent 800 /Descent -200 /CapHeight 500 /StemV 80 /FontFile3 7 0 R >>',
          7: { dict: '<< /Subtype /Type1C /Length ' + raw.length + ' >>', raw },
        },
      })).Pages[0];
      const image = page.ToPixels({ scale: 1 });
      const at = (x: number, y: number) => {
        const i = y * image.stride + x * 4;
        return [...image.data.subarray(i, i + 4)];
      };
      // The two triangles start at x=15 and end at x=31 and x=23.
      const red = [255, 0, 0, 255], white = [255, 255, 255, 255];
      expect(at(21, 49)).toEqual(red);
      expect(at(29, 35)).toEqual(name === 'expert' ? red : white);
      expect(at(17, 30)).toEqual(white);
      expect(at(34, 54)).toEqual(white);
    });
  }
});
