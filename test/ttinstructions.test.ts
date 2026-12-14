import { readFileSync } from 'node:fs';
import { isDeepStrictEqual } from 'node:util';
import { describe, expect, it } from 'vitest';
import { Document } from '../src/document.js';
import { ResourceLimitError } from '../src/errors.js';
import { LoadLimits } from '../src/loadlimits.js';
import { parseSfnt } from '../src/sfnt.js';
import { assembleSfnt } from '../src/sfntwrite.js';
import { cat, subsetGlyf, u16b } from '../src/subset.js';
import { buildCompositeTtf, buildInkTtf } from './helpers/build-sfnt.js';
import { buildSvgPdf } from './helpers/build-svg-fixtures.js';
import { decodePng } from './helpers/decode-png.js';

const stored = buildInkTtf([100, 0, 300, 0, 300, 700, 100, 700]);
const reference = buildInkTtf([500, 0, 700, 0, 700, 700, 500, 700]);
// Function 7 shifts the caller's point by storage[0]. The prep program
// initializes that cell from the first control value (400 font units).
const fpgm = [0xb0, 7, 0x2c, 0xb0, 0, 0x43, 0x38, 0x2d];
const prep = [0xb1, 0, 0, 0x45, 0x42];
const shift = [0x01, 0xb1, 0, 7, 0x2b, 0x31]; // SVTCA[x], CALL, IUP[x]
function instructed(program: number[], composite = false, functions = fpgm, control = prep) {
  const font = parseSfnt(composite ? buildCompositeTtf() : stored);
  const tables = new Map<string, Uint8Array>([...font.tables.keys()].map(tag => [tag, new Uint8Array(font.table(tag)!)]));
  const data = tables.get('glyf')!, loca = tables.get('loca')!;
  const offset = composite ? data.length : 12;
  if (composite) data[font.loca[2]! + 10] |= 1; // WE_HAVE_INSTRUCTIONS
  const glyf = cat([data.subarray(0, offset), u16b(program.length), Uint8Array.from(program),
    data.subarray(offset + 2), new Uint8Array(program.length % 2)]);
  new DataView(loca.buffer).setUint16(loca.length - 2, glyf.length / 2);
  tables.set('glyf', glyf); tables.set('fpgm', Uint8Array.from(functions));
  tables.set('prep', Uint8Array.from(control)); tables.set('cvt ', u16b(400));
  return assembleSfnt(0x10000, Array.from(tables, ([tag, data]) => ({ tag, data })));
}

function render(bytes: Uint8Array, limits = LoadLimits.defaults) {
  const pdf = buildSvgPdf({
    mediaBox: [0, 0, 100, 100], content: 'BT /F 100 Tf 0 10 Td (A) Tj ET',
    resources: '<< /Font << /F 5 0 R >> >>',
    extra: {
      5: '<< /Type /Font /Subtype /TrueType /BaseFont /Box /FirstChar 65 /Widths [1000] /Encoding /WinAnsiEncoding /FontDescriptor 6 0 R >>',
      6: '<< /Type /FontDescriptor /FontName /Box /Flags 4 /FontBBox [0 0 1000 800] /ItalicAngle 0 /Ascent 800 /Descent -200 /StemV 80 /FontFile2 7 0 R >>',
      7: { dict: `<< /Length ${bytes.length} /Length1 ${bytes.length} >>`, raw: bytes },
    },
  });
  return decodePng(Document.Open(pdf, { limits }).Pages[0]!.ToImage());
}

describe('TrueType instruction-built outlines', () => {
  it('matches every pixel of a directly stored reference after prep, CALL and interpolation', () => {
    const expected = render(reference), actual = render(instructed(shift));
    expect(expected.at(60, 50)[0]).toBe(0);
    expect(expected.at(20, 50)[0]).toBe(255);
    expect(Buffer.from(actual.data).equals(Buffer.from(expected.data))).toBe(true);
  });

  it('retains the program dependencies when a font is subset for embedding', () => {
    const font = parseSfnt(instructed(shift));
    const subset = parseSfnt(subsetGlyf(font, [1]).bytes);
    expect(subset.glyphOutline(1)).toEqual(parseSfnt(reference).glyphOutline(1));
  });

  it('runs the parent program on translated component points and leaves the child unchanged', () => {
    // Select y, loop over all four points and shift them by 100 pixels at one pixel per unit.
    const font = parseSfnt(instructed([0, 0xb0, 4, 0x17, 0xb3, 0, 1, 2, 3, 0xb8, 25, 0, 0x38], true));
    expect(font.glyphOutline(2)[0]!.map(p => p.y)).toEqual([150, 150, 850, 850]);
    expect(font.glyphOutline(1)[0]!.map(p => p.y)).toEqual([0, 0, 700, 700]);
  });

  it('keeps grid fitting up to 5% of the em and phantom-only changes out of the outline', () => {
    const expected = parseSfnt(stored).glyphOutline(1);
    for (const program of [[0xb9, 0, 0, 12, 128, 0x38], [0xb9, 0, 4, 100, 0, 0x38]]) {
      expect(parseSfnt(instructed(program)).glyphOutline(1)).toEqual(expected);
    }
  });

  it('leaves stored outlines of an ordinary hinted face unchanged', () => {
    const font = parseSfnt(readFileSync('fonts/LiberationSans-Regular.ttf'));
    const plain = parseSfnt(font.raw);
    plain.tables.delete('fpgm');
    expect(font.tables.has('fpgm')).toBe(true);
    const changed: number[] = [];
    for (let gid = 0; gid < font.numGlyphs; gid++)
      if (!isDeepStrictEqual(font.glyphOutline(gid), plain.glyphOutline(gid))) changed.push(gid);
    expect(changed).toEqual([]);
  });

  it('rolls back all moves for a bad opcode, truncated push, stack fault or bad point', () => {
    for (const tail of [[0x83], [0xb8, 1], [0x21], [0xb1, 20, 1, 0x38], [0xb0, 66, 0x2b]]) {
      const font = parseSfnt(instructed([...shift, ...tail]), 0, LoadLimits.defaults, { strict: true });
      expect(font.glyphOutline(1)).toEqual(parseSfnt(stored).glyphOutline(1));
    }
  });

  it('charges program work through rendering and bounds even empty LOOPCALL bodies', () => {
    const limits = LoadLimits.defaults.with({ maxGlyphOperations: 32 });
    const bytes = instructed([0xb1, 200, 1, 0x2a], false, [0xb0, 1, 0x2c, 0x2d], []);
    expect(() => render(bytes, limits)).toThrow(ResourceLimitError);
  });

  it('applies the same per-glyph limit after caching font setup', () => {
    const font = parseSfnt(instructed(shift), 0, LoadLimits.defaults.with({ maxGlyphOperations: 24 }));
    for (let i = 0; i < 2; i++) expect(() => font.glyphOutline(1)).toThrow(ResourceLimitError);
  });

  it('isolates glyph storage writes and skips embedded branch markers in push data', () => {
    const program = [
      0xb0, 0, 0x58, 0xb2, 0x1b, 0x59, 0x2d, 0x1b, ...shift, 0x59,
      0xb1, 0, 0, 0x42, // overwrite storage[0] locally
    ];
    const font = parseSfnt(instructed(program));
    const expected = parseSfnt(reference).glyphOutline(1);
    for (let i = 0; i < 2; i++) expect(font.glyphOutline(1)).toEqual(expected);
  });

  it('falls back on malformed setup and recursive functions even with unlimited policy', () => {
    const expected = parseSfnt(stored).glyphOutline(1);
    for (const bytes of [instructed(shift, false, fpgm, [0x21]), instructed(shift, false,
      [0xb0, 7, 0x2c, 0xb0, 7, 0x2b, 0x2d])]) {
      expect(parseSfnt(bytes, 0, LoadLimits.unlimited()).glyphOutline(1)).toEqual(expected);
    }
  });
});
