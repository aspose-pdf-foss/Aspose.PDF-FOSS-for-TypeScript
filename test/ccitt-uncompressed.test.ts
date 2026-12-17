import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { decodeCcitt, decodeCcittConsumed, type CcittParams } from '../src/ccitt.js';
import { Document } from '../src/document.js';
import { PdfParseError } from '../src/errors.js';
import { buildSvgPdf } from './helpers/build-svg-fixtures.js';

const fixture = (name: string) => readFileSync(new URL('./fixtures/ccitt/' + name, import.meta.url));
const params = (k: number, columns = 8, rows = 1): CcittParams =>
  ({ k, columns, rows, blackIs1: false, byteAlign: false, endOfLine: false, endOfBlock: true });

describe('CCITT reference scans (fdcy.6)', () => {
  for (const [name, k, endOfLine, rows] of [
    ['ext_g3_2d', 4, true, 21],
    ['ext_g3_2d', 4, true, 0],
    ['ext_g3_2d', 4, false, 21],
    ['ext_g3_1d_uncompressed', 0, false, 21],
    ['ext_g4_uncompressed', -1, false, 21],
  ] as const) {
    const fax = fixture(name + '.fax'), pbm = fixture(name + '.pbm');
    const header = 'P4\n53 21\n';
    const ink = pbm.subarray(header.length);
    it(name + ' matches packed PBM bytes with EndOfLine=' + endOfLine + ', Rows=' + rows, () => {
      expect(pbm.toString('ascii', 0, header.length)).toBe(header);
      expect(ink.length).toBe(7 * 21);
      const decoded = decodeCcitt(fax, { ...params(k, 53, rows), endOfLine });
      expect(decoded).toEqual(new Uint8Array(ink));
    });

    if (k === 4 && (!endOfLine || !rows)) continue;
    for (const invert of [false, true]) {
      it(name + ' renders clipped native pixels with BlackIs1=' + invert, () => {
        const page = Document.Open(buildSvgPdf({
          mediaBox: [0, 0, 53, 21], resources: '<< /XObject << /Scan 5 0 R >> >>',
          content: 'q 3 0 47 21 re W n 53 0 0 21 0 0 cm /Scan Do Q',
          extra: { 5: {
            dict: '<< /Type /XObject /Subtype /Image /ColorSpace /DeviceGray /BitsPerComponent 1'
              + ' /Width 53 /Height 21 /Filter /CCITTFaxDecode /DecodeParms << /Columns 53 /Rows 21'
              + ' /K ' + k + ' /EndOfLine ' + endOfLine + ' /BlackIs1 ' + invert
              + ' >> /Length ' + fax.length + ' >>',
            raw: fax,
          } },
        })).Pages[0];
        const expected = Uint8Array.from(ink, b => invert ? b ^ 255 : b);
        expect(page.Images[0].Decode()).toEqual(expected);
        const image = page.ToPixels({ scale: 1 });
        expect([image.width, image.height]).toEqual([53, 21]);
        let errors = 0;
        for (let y = 0; y < 21; y++) for (let x = 0; x < 53; x++) {
          const bit = expected[y * 7 + (x >> 3)] & (128 >> (x & 7));
          const value = x >= 3 && x < 50 && bit ? 0 : 255;
          const i = y * image.stride + x * 4, d = image.data;
          if (d[i] !== value || d[i + 1] !== value || d[i + 2] !== value || d[i + 3] !== 255) errors++;
        }
        expect(errors).toBe(0);
      });
    }
  }
});

const pack = (bits: string) => Uint8Array.from(bits.match(/.{1,8}/g)!, b => parseInt(b.padEnd(8, '0'), 2));
const one = '000000001111', two = '0000001111', eol = '000000000001';
const exit = (white: number, next: 0 | 1) => '0'.repeat(6 + white) + '1' + next;

describe('CCITT uncompressed mode boundaries', () => {
  it('resumes a black 1D run after a white prefix, literal pixels and two exit whites', () => {
    // White 2, literal 01, two whites, black 2.
    const fax = pack('0111' + one + '01' + exit(2, 1) + '11');
    expect([...decodeCcitt(fax, params(0))]).toEqual([0x13]);
  });

  it('merges adjacent black spans across a 2D entrance and preserves the reference row', () => {
    // Horizontal white 2 + black 2, literal black, one white, V0 black to end.
    // The following line needs only three transitions and a final V0.
    const fax = pack('001011111' + two + '1' + exit(1, 1) + '1' + '1111');
    expect([...decodeCcitt(fax, params(-1, 8, 2))]).toEqual([0x3b, 0x3b]);
  });

  it('cancels a zero-length white run at the exit before the next row uses V0', () => {
    // The H pair (white 0, black 4) continues the first four black pixels.
    // The reference has just one real transition, at column zero.
    const fax = pack(two + '1111' + exit(0, 0) + '001' + '00110101' + '011' + '11');
    expect([...decodeCcitt(fax, params(-1, 8, 2))]).toEqual([0xff, 0xff]);
    const mixed = pack('1' + one + '1111' + exit(0, 0) + '00110101' + '011' + '0' + '11');
    expect([...decodeCcitt(mixed, params(4, 8, 2))]).toEqual([0xff, 0xff]);
  });

  it('accepts both entrances in tagged Group 3 rows and emits five whites without a black', () => {
    const fax = pack(eol + '1' + one + '11111111' + exit(0, 0)
                   + eol + '0' + two + '000001001' + exit(0, 0));
    expect([...decodeCcitt(fax, params(4, 8, 2))]).toEqual([0xff, 0x01]);
  });

  it('clips an ordinary run after a literal exit and leaves row padding clear', () => {
    const fax = pack(one + '111' + exit(0, 0) + '10011'); // white 8 clips to two
    expect([...decodeCcitt(fax, params(0, 5))]).toEqual([0xe0]);
  });

  it('consumes the exit and EOFB even when literals fill the last column', () => {
    const plane = pack(two + '1111' + exit(4, 1) + eol + eol);
    const result = decodeCcittConsumed(Uint8Array.of(...plane, 0x80), params(-1));
    expect([...result.data]).toEqual([0xf0]);
    expect(result.consumed).toBe(plane.length);
  });

  it.each([
    ['reserved 1D extension', 0, '0000000011101111'],
    ['reserved 2D extension', -1, '0000001110111111'],
    ['truncated entrance', -1, '00000011'],
    ['truncated literal', 0, one + '0000'],
    ['missing exit colour', -1, two + '1111111' + '0000001'],
    ['eleven leading zeros', 0, one + '0000000000010'],
    ['black past the edge', -1, two + '111111111' + exit(0, 0)],
    ['five whites past the edge', 0, one + '1111' + '000001' + exit(0, 0)],
    ['exit whites past the edge', -1, two + '11111' + exit(4, 1)],
  ] as const)('rejects %s', (_, k, bits) => {
    expect(() => decodeCcitt(pack(bits), params(k))).toThrow(PdfParseError);
  });
});
