import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { Document } from '../src/document.js';
import { PdfParseError, ResourceLimitError } from '../src/errors.js';
import { decodeJbig2, parseSegments } from '../src/jbig2.js';
import { LoadLimits } from '../src/loadlimits.js';
import { buildSvgPdf } from './helpers/build-svg-fixtures.js';
import { encodeG4 } from './helpers/ccitt-encode.js';

const fixture = (name: string) => readFileSync(new URL('./fixtures/jbig2/' + name, import.meta.url));

describe('JBIG2 embedded pages (fdcy.1, fdcy.2, fdcy.3)', () => {
  for (const name of [
    'ext_two_pages', 'ext_striped_unknown_height', 'ext_text_arith',
    'ext_generic_t0', 'ext_generic_t1', 'ext_generic_t2', 'ext_generic_t3',
    'ext_generic_combops', 'ext_generic_mmr',
    'ext_refinement', 'ext_symdict_refagg', 'ext_huffman', 'ext_huffman_refine',
    'ext_halftone', 'ext_halftone_mmr',
  ]) {
    const jb2 = fixture(name + '.jb2');
    const globals = name === 'ext_text_arith' ? fixture(name + '.glob') : undefined;
    const pbm = fixture(name + '.pbm');
    const header = /^P4\n(\d+) (\d+)\n/.exec(pbm.toString('latin1'))!;
    const w = Number(header[1]), h = Number(header[2]);
    const bits = pbm.subarray(header[0].length);
    const stride = Math.ceil(w / 8);
    const black = (x: number, y: number) => (bits[y * stride + (x >> 3)] >> (7 - (x & 7))) & 1;

    it(name + ' matches the PBM on every active bit', () => {
      const samples = decodeJbig2(jb2, globals, w, h);
      expect(bits.length).toBe(stride * h);
      expect(samples.length).toBe(bits.length);
      let mismatches = 0;
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        const sample = (samples[y * stride + (x >> 3)] >> (7 - (x & 7))) & 1;
        if ((sample ^ 1) !== black(x, y)) mismatches++;
      }
      expect(mismatches).toBe(0);
    });

    it(name + ' paints the reference image at native resolution', () => {
      const parms = globals ? '/DecodeParms << /JBIG2Globals 6 0 R >>' : '';
      const extra: Record<number, { dict: string; raw: Uint8Array }> = {
        5: {
          dict: `<< /Type /XObject /Subtype /Image /Width ${w} /Height ${h} /ColorSpace /DeviceGray `
            + `/BitsPerComponent 1 /Filter /JBIG2Decode ${parms} /Length ${jb2.length} >>`,
          raw: jb2,
        },
      };
      if (globals) extra[6] = { dict: `<< /Length ${globals.length} >>`, raw: globals };
      const pdf = buildSvgPdf({
        mediaBox: [0, 0, w, h], resources: '<< /XObject << /Im 5 0 R >> >>',
        content: `q ${w} 0 0 ${h} 0 0 cm /Im Do Q`, extra,
      });
      const page = Document.Open(pdf).Pages[0];
      const samples = page.Images[0].Decode();
      expect(samples.length).toBe(bits.length);
      const image = page.ToPixels({ scale: 1 });
      expect([image.width, image.height]).toEqual([w, h]);
      let sampleErrors = 0, renderErrors = 0;
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        const bit = (samples[y * stride + (x >> 3)] >> (7 - (x & 7))) & 1;
        if ((bit ^ 1) !== black(x, y)) sampleErrors++;
        const i = y * image.stride + x * 4, v = black(x, y) ? 0 : 255;
        const p = image.data;
        if (p[i] !== v || p[i + 1] !== v || p[i + 2] !== v || p[i + 3] !== 255) renderErrors++;
      }
      expect({ sampleErrors, renderErrors }).toEqual({ sampleErrors: 0, renderErrors: 0 });
    });
  }
});

const unknown = 0xffffffff;
const u32 = (v: number) => [v >>> 24, (v >>> 16) & 255, (v >>> 8) & 255, v & 255];
function segment(type: number, page: number, bytes: number[], length = bytes.length) {
  return [...u32(1), type | 0x40, 0, ...u32(page), ...u32(length), ...bytes];
}
const page = 300;
const info = (maxStripe = 2, fill = 0) => segment(48, page,
  [...u32(8), ...u32(unknown), ...u32(0), ...u32(0), fill << 2, 0x80, maxStripe]);
const endStripe = (last: number) => segment(50, page, u32(last));
const mmr = (y: number) => [...u32(8), ...u32(unknown), ...u32(0), ...u32(y), 0, 1,
  ...encodeG4([[1, 0, 0, 0, 0, 0, 0, 1]])];
const decode = (...segments: number[][]) => decodeJbig2(Uint8Array.from(segments.flat()), undefined, 8, 3);

describe('immediate generic region composition', () => {
  function region(number: number, x: number, y: number, op: number, pixels: number[][]) {
    const body = [...u32(pixels[0].length), ...u32(pixels.length), ...u32(x), ...u32(y), op, 1, ...encodeG4(pixels)];
    return [...u32(number), 38, 0, 1, ...u32(body.length), ...body];
  }

  // With overrides enabled, the region operator applies even when the
  // default is XOR. With destination 00110011 and source 01010101 every
  // pair of inputs occurs twice. Expected bytes are PDF samples (0 = ink).
  it.each([
    ['OR', 0, 0x88], ['AND', 1, 0xee], ['XOR', 2, 0x99],
    ['XNOR', 3, 0x66], ['REPLACE', 4, 0xaa],
  ] as const)('applies %s to overlapping regions', (_name, op, expected) => {
    const header = segment(48, 1, [...u32(8), ...u32(1), ...u32(0), ...u32(0), 0x54, 0, 0]);
    const dst = region(2, 0, 0, 4, [[0, 0, 1, 1, 0, 0, 1, 1]]);
    const src = region(3, 0, 0, op, [[0, 1, 0, 1, 0, 1, 0, 1]]);
    expect([...decodeJbig2(Uint8Array.from([...header, ...dst, ...src]), undefined, 8, 1)]).toEqual([expected]);
  });

  const pixels = [[1, 1, 1, 1], [1, 1, 0, 1], [1, 0, 1, 0]];
  it('clips negative offsets without moving the visible source pixels', () => {
    const data = Uint8Array.from(region(1, -1, -1, 0, pixels));
    expect([...decodeJbig2(data, undefined, 8, 2)]).toEqual([0x5f, 0xbf]);
  });

  it('clips the first stripe at the page top while preserving its visible rows', () => {
    const body = [...u32(4), ...u32(3), ...u32(0), ...u32(-1), 0, 1, ...encodeG4(pixels)];
    expect([...decode(info(), segment(38, page, body), endStripe(1))]).toEqual([0x2f, 0x5f, 0xff]);
  });

  it('reads white off the left edge instead of the previous row when refining the page', () => {
    // The last pixel on row zero is black. Template 1 payload 0x37
    // produces 0011 against white, so the visible part on row one is 011.
    const top = region(0, 7, 0, 0, [[1]]);
    const ref = segment(42, 1, [...u32(4), ...u32(1), ...u32(-1), ...u32(1), 0, 1, 0x37]);
    const data = Uint8Array.from([...top, ...ref]);
    expect([...decodeJbig2(data, undefined, 8, 2)]).toEqual([0xfe, 0x9f]);
  });

  it('clips at the right and bottom edges without wrapping', () => {
    const data = Uint8Array.from(region(1, 6, 1, 0, pixels));
    expect([...decodeJbig2(data, undefined, 8, 2)]).toEqual([0xff, 0xfc]);
  });
});

describe('page selection and stripe bounds', () => {
  it('ignores a foreign region and its end marker before decoding the selected page', () => {
    expect([...decode(info(), segment(60, 2, []), segment(49, 2, []),
      segment(39, page, [...mmr(1), 0, 0, ...u32(1)], unknown), endStripe(1))]).toEqual([255, 126, 255]);
  });

  it('stops at the selected end of page before parsing a damaged next page', () => {
    expect([...decode(info(3, 1), endStripe(2), segment(49, page, []), [1])]).toEqual([0, 0, 0]);
  });

  it('selects the first association even without page information', () => {
    const row = mmr(0);
    row.splice(4, 4, ...u32(1));
    expect([...decode(segment(38, page, row), segment(60, 2, []))]).toEqual([126, 255, 255]);
  });

  it('keeps global symbols when another page reuses the same segment number', () => {
    const data = fixture('ext_text_arith.jb2'), globals = fixture('ext_text_arith.glob');
    const foreign = Buffer.from(globals);
    foreign[6] = 2;
    foreign.fill(0, 11); // this dictionary exports no symbols
    const mixed = Buffer.concat([data.subarray(0, 30), foreign, data.subarray(30)]);
    expect(decodeJbig2(mixed, globals, 83, 61)).toEqual(decodeJbig2(data, globals, 83, 61));
  });

  it('uses the MMR trailer height and resumes at the next segment', () => {
    const body = [...mmr(0), 0, 0, ...u32(1)];
    const region = segment(39, page, body, unknown);
    const stream = Uint8Array.from([...region, ...endStripe(0)]);
    expect(parseSegments(stream).map(s => [s.type, s.dataLength])).toEqual([[39, body.length], [50, 4]]);
    expect([...decode(info(), region, endStripe(0))]).toEqual([126, 255, 255]);
  });

  it('rejects a missing arithmetic marker even when the AT bytes look like one', () => {
    const body = [...mmr(0).slice(0, 17), 2, 255, 172, ...u32(1), 7, 8];
    expect(() => decode(segment(38, page, body, unknown))).toThrow(PdfParseError);
  });

  it('rejects an incomplete row count and a declared body beyond EOF', () => {
    expect(() => decode(segment(38, page, [...mmr(0), 0, 0, 0, 0, 1], unknown))).toThrow(PdfParseError);
    expect(() => decode(segment(52, page, [], 100))).toThrow(PdfParseError);
  });

  it('refuses a trailer that claims more rows than a finite region header', () => {
    const row = [1, 0, 0, 0, 0, 0, 0, 1];
    const body = [...u32(8), ...u32(1), ...u32(0), ...u32(0), 0, 1, ...encodeG4([row, row])];
    expect(() => decode(segment(38, page, [...body, 0, 0, ...u32(2)], unknown))).toThrow(PdfParseError);
  });

  it('rejects excessive declared page heights even if the PDF image is small', () => {
    const bad = info();
    bad.splice(18, 4, ...u32(0xfffffffe));
    expect(() => decode(bad)).toThrow(ResourceLimitError);
  });

  it('rejects a region that writes back into a completed stripe', () => {
    const row = [...mmr(0), 0, 0, ...u32(1)];
    expect(() => decode(info(), endStripe(0), segment(38, page, row, unknown))).toThrow(PdfParseError);
  });

  it('checks the actual region dimensions before allocation', () => {
    const data = Uint8Array.from(segment(38, page, [...mmr(0), 0, 0, ...u32(4)], unknown));
    expect(() => decodeJbig2(data, undefined, 8, 3, LoadLimits.defaults.with({ maxImagePixels: 24 })))
      .toThrow(ResourceLimitError);
  });

  it('rejects an unknown page height without striping and a truncated stripe end', () => {
    const bad = info();
    bad[bad.length - 2] = 0;
    expect(() => decode(bad)).toThrow(PdfParseError);
    expect(() => decode(info(), segment(50, page, [0, 0]))).toThrow(PdfParseError);
  });

  it('rejects stripe ends outside the PDF, past the stripe maximum or moving backwards', () => {
    expect(() => decode(info(), endStripe(unknown))).toThrow(PdfParseError);
    expect(() => decode(info(), endStripe(2))).toThrow(PdfParseError);
    expect(() => decode(info(), endStripe(1), endStripe(0))).toThrow(PdfParseError);
  });

  it('checks a striped region extent even without an end-of-stripe segment', () => {
    const region = [...mmr(3), 0, 0, ...u32(1)];
    expect(() => decode(info(), segment(38, page, region, unknown))).toThrow(PdfParseError);
  });
});
