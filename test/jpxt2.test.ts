import { describe, it, expect } from 'vitest';
import { Bio, TagTree, decodeTier2 } from '../src/jpxt2.js';
import { PdfParseError } from '../src/errors.js';
import { JpxWork, parseCodestream } from '../src/jpx.js';
import { lossless_gray_j2k } from './helpers/jpx-fixtures.js';

describe('Tier-2 packet bounds', () => {
  it('joins a raw BYPASS pair split across layers and keeps the following cleanup separate', () => {
    const cs = parseCodestream(lossless_gray_j2k);
    Object.assign(cs.cod, { levels: 0, layers: 2, codeBlockStyle: 1 });
    // Layer one has 11 passes, with 6 bits for the MQ length and 3 for SP.
    // The second adds MR, cleanup and SP, each with a 3-bit length.
    cs.tiles[0].parts[0].data = Uint8Array.of(
      0xfe, 0x50, 0x28, 1, 2, 3,
      0xf0, 0xca, 4, 5, 6, 7, 8, 9,
    );
    const block = decodeTier2(cs, cs.tiles[0]).components[0][0].subbands[0].blocks[0];
    expect(block.segments).toEqual([
      { passes: 10, raw: false, data: Uint8Array.of(1) },
      { passes: 2, raw: true, data: Uint8Array.of(2, 3, 4, 5, 6) },
      { passes: 1, raw: false, data: Uint8Array.of(7) },
      { passes: 1, raw: true, data: Uint8Array.of(8, 9) },
    ]);
  });

  it('checks every TERMALL length before committing any part of a packet', () => {
    const cs = parseCodestream(lossless_gray_j2k);
    Object.assign(cs.cod, { levels: 0, layers: 2, codeBlockStyle: 4 });
    // Layer two announces two terminated passes of 1 and 3 bytes. Only
    // the first fits. A single 4-bit length would read 2 and accept both.
    cs.tiles[0].parts[0].data = Uint8Array.of(0xe1, 1, 0xe1, 0x60, 2, 3);
    cs.tiles[0].parts[0].byteLimit = 8;
    expect(() => decodeTier2(cs, cs.tiles[0])).toThrow(/truncated packet body/);
    const partial = decodeTier2(cs, cs.tiles[0], undefined, true);
    expect(partial.recovery).toMatchObject({ completePackets: 1, packetOffset: 2 });
    expect(partial.components[0][0].subbands[0].blocks[0].segments).toEqual([
      { passes: 1, raw: false, data: Uint8Array.of(1) },
    ]);
    cs.tiles[0].parts[0].byteLimit = 7;
    expect(() => decodeTier2(cs, cs.tiles[0], undefined, true)).toThrow(/exceeds tile length/);
  });

  it('keeps an invalid length width fatal after a useful packet in a short tile', () => {
    const cs = parseCodestream(lossless_gray_j2k);
    cs.cod.levels = 0;
    cs.cod.layers = 2;
    // Packet 1 contributes one byte. Packet 2 requests over 32 length bits.
    cs.tiles[0].parts[0].data = Uint8Array.of(0xe1, 0x42, 0xdf, 0xff, 0x7f, 0xff, 0x7f);
    expect(() => decodeTier2(cs, cs.tiles[0], undefined, true)).toThrow(/length width/);
  });

  it('requires space for at least one header byte per packet before iteration', () => {
    const cs = parseCodestream(lossless_gray_j2k);
    const work = new JpxWork();
    cs.tiles[0].parts[0].data = new Uint8Array(3); // four resolutions, one component and layer
    expect(() => decodeTier2(cs, cs.tiles[0], work)).toThrow(PdfParseError);
    expect(work.packets).toBe(0);
    cs.tiles[0].parts[0].data = new Uint8Array(4);
    expect(decodeTier2(cs, cs.tiles[0]).components[0]).toHaveLength(4);
  });

  it('rejects lengths that would wrap or reverse the body cursor', () => {
    const cs = parseCodestream(lossless_gray_j2k);
    cs.cod.levels = 0;
    // Include LL, zero skipped planes, one pass, then 30 unary increments.
    cs.tiles[0].parts[0].data = Uint8Array.of(0xef, 0xff, 0x7f, 0xff, 0x70, 0, 0, 0, 0, 0);
    expect(() => decodeTier2(cs, cs.tiles[0])).toThrow(PdfParseError);
    // A legal 32-bit field must still be read as unsigned.
    expect(new Bio(Uint8Array.of(0x80, 0, 0, 1), 0, 4).read(32)).toBe(0x80000001);
  });

  it('bounds accumulated passes before merging more layers', () => {
    const cs = parseCodestream(lossless_gray_j2k);
    cs.cod.levels = 0;
    cs.cod.layers = 2;
    // Two contributions of 100 passes (1111 11111 0111111), one byte each.
    cs.tiles[0].parts[0].data = Uint8Array.of(0xff, 0x7b, 0xf0, 0x04, 1, 0xff, 0x77, 0xe0, 0x08, 2);
    expect(() => decodeTier2(cs, cs.tiles[0])).toThrow(/passes/);
  });
});

describe('Tier-2 primitives', () => {
  it('refuses to synthesize header bits or a stuffed byte past the tile boundary', () => {
    const bio = new Bio(Uint8Array.of(0xff, 0), 0, 1);
    expect(bio.read(8)).toBe(255);
    expect(() => bio.inalign()).toThrow(PdfParseError);
    expect(() => new Bio(new Uint8Array(), 0, 0).getbit()).toThrow(PdfParseError);
  });

  it('Bio reads MSB-first with 0xFF bit-unstuffing', () => {
    // 0xFF then 0x7F: after 0xFF only 7 bits of the next byte are valid (MSB stuffed).
    const bio = new Bio(Uint8Array.from([0xff, 0x7f]), 0, 2);
    const bits: number[] = [];
    for (let i = 0; i < 8; i++) bits.push(bio.getbit()); // 8 bits of 0xFF
    for (let i = 0; i < 7; i++) bits.push(bio.getbit()); // 7 valid bits of 0x7F
    expect(bits.slice(0, 8).join('')).toBe('11111111');
    expect(bits.slice(8).join('')).toBe('1111111');
  });

  it('Bio.read assembles multi-bit values MSB-first', () => {
    const bio = new Bio(Uint8Array.from([0b10110000]), 0, 1);
    expect(bio.read(4)).toBe(0b1011);
  });

  it('TagTree returns 0 when the first bit is 1 (value determined immediately)', () => {
    const tt = new TagTree(1, 1);
    const bio = new Bio(Uint8Array.from([0x80]), 0, 1); // bit '1'
    expect(tt.decode(bio, 0, 0, 5)).toBe(0);
  });

  it('TagTree accumulates increments before the terminating 1 bit', () => {
    const tt = new TagTree(1, 1);
    const bio = new Bio(Uint8Array.from([0b00100000]), 0, 1); // bits 0,0,1
    expect(tt.decode(bio, 0, 0, 5)).toBe(2);
  });

  it('TagTree stops at the threshold when no terminating 1 is read', () => {
    const tt = new TagTree(1, 1);
    const bio = new Bio(Uint8Array.from([0x00]), 0, 1); // bits 0,0,0,...
    expect(tt.decode(bio, 0, 0, 2)).toBe(2); // value hits threshold, not final
  });
});
