import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { PdfParseError } from '../src/errors.js';
import { decodeJpx, JpxWork } from '../src/jpx.js';
import { lossless_gray_j2k } from './helpers/jpx-fixtures.js';

function fixture(name: string) {
  return readFileSync(new URL(`./fixtures/jpx/ext_${name}`, import.meta.url));
}
const rgb = fixture('offsets_53.pixels').filter((_, i) => i % 4 !== 3);
const marker = (b: Buffer, code: number) => b.indexOf(Buffer.from([0xff, code]));

function malformed(bytes: Buffer, reason: RegExp) {
  for (const recover of [false, true]) {
    const work = new JpxWork();
    expect(() => decodeJpx(bytes, undefined, { recover }, work)).toThrow(
      expect.objectContaining({ name: 'PdfParseError', message: expect.stringMatching(reason) }),
    );
    expect(work.markerBytes + work.packetBytes).toBeLessThanOrEqual(bytes.length);
  }
}

// Split the first packed marker into two in reverse wire order. For PPM
// the split cuts through the four-byte Nppm field itself.
function splitPacked(name: 'ppm' | 'ppt', second: number) {
  const b = fixture(name + '.j2k');
  const code = name === 'ppm' ? 0x60 : 0x61;
  const at = marker(b, code), end = at + 2 + b.readUInt16BE(at + 2);
  const part = (index: number, data: Buffer) => {
    const seg = Buffer.from([0xff, code, 0, 0, index]);
    seg.writeUInt16BE(3 + data.length, 2);
    return Buffer.concat([seg, data]);
  };
  if (name === 'ppt') {
    const psot = marker(b, 0x90) + 6;
    b.writeUInt32BE(b.readUInt32BE(psot) + 5, psot);
  }
  return Buffer.concat([b.subarray(0, at), part(second, b.subarray(at + 7, end)),
    part(0, b.subarray(at + 5, at + 7)), b.subarray(end)]);
}

it.each(['ppm', 'ppt'] as const)('joins %s fragments by index and rejects gaps or duplicates', name => {
  expect(Buffer.compare(decodeJpx(splitPacked(name, 1)).data, rgb)).toBe(0);
  malformed(splitPacked(name, 0), /duplicate.*PP[MT]/);
  malformed(splitPacked(name, 2), /missing.*PP[MT]/);
});

it('bounds PPM lengths by the bytes supplied and requires a record for each tile-part', () => {
  const b = fixture('ppm.j2k');
  const first = marker(b, 0x60) + 5;
  b.writeUInt32BE(0xffffffff, first);
  malformed(b, /PPM/);
  b.writeUInt32BE(marker(b, 0x90) - first - 4, first);
  malformed(b, /missing.*PPM/);
});

it('pairs PPM records with tile-parts in file order before indexing the tiles', () => {
  const b = fixture('ppm.j2k');
  const a = marker(b, 0x60) + 5, c = a + 4 + b.readUInt32BE(a);
  const end = c + 4 + b.readUInt32BE(c);
  const first = marker(b, 0x90), second = first + b.readUInt32BE(first + 6);
  const third = second + b.readUInt32BE(second + 6);
  const swapped = Buffer.concat([b.subarray(0, a), b.subarray(c, end), b.subarray(a, c),
    b.subarray(end, first), b.subarray(second, third), b.subarray(first, second), b.subarray(third)]);
  expect(Buffer.compare(decodeJpx(swapped).data, rgb)).toBe(0);
});

it('refuses PPM and PPT together', () => {
  const b = fixture('ppt.j2k'), sot = marker(b, 0x90);
  malformed(Buffer.concat([b.subarray(0, sot), Buffer.from([0xff, 0x60, 0, 3, 0]),
    b.subarray(sot)]), /conflicting PPM and PPT/);
});

it('rejects short and extra packed headers before using bytes from another part', () => {
  for (const delta of [-1, 1]) {
    const b = fixture('ppt.j2k');
    const ppt = marker(b, 0x61), sod = marker(b, 0x93), psot = marker(b, 0x90) + 6;
    b.writeUInt16BE(b.readUInt16BE(ppt + 2) + delta, ppt + 2);
    b.writeUInt32BE(b.readUInt32BE(psot) + delta, psot);
    malformed(Buffer.concat([b.subarray(0, sod + Math.min(delta, 0)),
      Buffer.alloc(Math.max(delta, 0)), b.subarray(sod)]), /packed.*header/i);
  }
});

it('handles packed empty packets with no body at all', () => {
  const b = Buffer.from(lossless_gray_j2k);
  const sot = marker(b, 0x90);
  b.writeUInt32BE(23, sot + 6);
  const bytes = Buffer.concat([b.subarray(0, sot + 12),
    Buffer.from([0xff, 0x61, 0, 7, 0, 0, 0, 0, 0, 0xff, 0x93, 0xff, 0xd9])]);
  expect(decodeJpx(bytes).data).toEqual(new Uint8Array(256).fill(128));
});

it('keeps SOP in tile data and EPH in the packed stream, including for empty packets', () => {
  const b = Buffer.from(lossless_gray_j2k);
  const sot = marker(b, 0x90);
  b[marker(b, 0x52) + 4] |= 6;
  const headers = Buffer.from([0xff, 0x61, 0, 15, 0, ...Array(4).fill([0, 0xff, 0x92]).flat()]);
  const data = Buffer.from([0, 1, 2, 3].flatMap(n => [0xff, 0x91, 0, 4, 0, n]));
  b.writeUInt32BE(14 + headers.length + data.length, sot + 6);
  const bytes = Buffer.concat([b.subarray(0, sot + 12), headers, Buffer.from([0xff, 0x93]),
    data, Buffer.from([0xff, 0xd9])]);
  const work = new JpxWork();
  expect(decodeJpx(bytes, undefined, {}, work).data).toEqual(new Uint8Array(256).fill(128));
  expect(work.packetBytes).toBe(data.length);
  bytes[marker(bytes, 0x92) + 1] = 0;
  malformed(bytes, /EPH/);
});

it.each([[0x91, 1, /SOP/], [0x91, 3, /SOP/], [0x91, 5, /SOP/], [0x92, 1, /EPH/]] as const)(
  'checks packet marker %i at byte %i', (code, offset, reason) => {
    const b = fixture('sop_eph.j2k');
    b[marker(b, code) + offset] ^= 1;
    malformed(b, reason);
  },
);

it('rejects duplicate packet markers in place of the first body bytes', () => {
  for (const code of [0x91, 0x92]) {
    const b = fixture('sop_eph.j2k');
    b.set([0xff, code], marker(b, 0x92) + 2);
    malformed(b, code === 0x91 ? /SOP/ : /EPH/);
  }
});

it('indexes interleaved parts by tile and part number, even with an unknown count', () => {
  const b = fixture('tileparts.j2k');
  const first = marker(b, 0x90);
  const parts: Buffer[] = [];
  for (let p = first; p < b.length - 2;) {
    const len = b.readUInt32BE(p + 6);
    b[p + 11] = 0;
    parts.push(b.subarray(p, p + len));
    p += len;
  }
  const interleaved = [1, 4, 7, 10, 0, 3, 6, 9, 2, 5, 8, 11].map(i => parts[i]);
  const bytes = Buffer.concat([b.subarray(0, first), ...interleaved, b.subarray(-2)]);
  expect(Buffer.compare(decodeJpx(bytes).data, rgb)).toBe(0);
});

it('refuses duplicate, missing and contradictory tile-part indices', () => {
  const b = fixture('tileparts.j2k');
  const a = marker(b, 0x90), next = a + b.readUInt32BE(a + 6);
  b[next + 10] = 0;
  malformed(b, /duplicate tile-part/);
  b[next + 10] = 1;
  b[next + 11] = 4;
  malformed(b, /tile-part count/);
  malformed(Buffer.concat([b.subarray(0, next), b.subarray(next + b.readUInt32BE(next + 6))]), /missing tile-part/);
});

it('rejects POC entries with invalid progression, resolution, component or layer ranges', () => {
  for (const [offset, value] of [[6, 5], [4, 0], [1, 3], [3, 3]]) {
    const b = fixture('poc.j2k');
    b[marker(b, 0x5f) + 4 + offset] = value;
    malformed(b, /POC/);
  }
});

it('applies main-header POC across parts and skips layers already sent by an overlapping range', () => {
  const b = fixture('poc.j2k');
  const sot = marker(b, 0x90), poc = marker(b, 0x5f), sod = marker(b, 0x93);
  b.writeUInt32BE(b.readUInt32BE(sot + 6) - (sod - poc), sot + 6);
  // Send layer zero of resolution zero first, then the original RLCP and CPRL volumes.
  const volumes = Buffer.concat([Buffer.from([0xff, 0x5f, 0, 23, 0, 0, 0, 1, 1, 3, 0]),
    b.subarray(poc + 4, sod)]);
  const bytes = Buffer.concat([b.subarray(0, sot), volumes, b.subarray(sot, poc), b.subarray(sod)]);
  expect(Buffer.compare(decodeJpx(bytes).data, rgb)).toBe(0);
});

it('rejects truncated tile-part bodies even if the next part holds enough bytes', () => {
  const b = fixture('tileparts.j2k');
  const a = marker(b, 0x90), next = a + b.readUInt32BE(a + 6);
  // Move one body byte across the SOT/SOD boundary, preserving the joined data.
  b.writeUInt32BE(next - a - 1, a + 6);
  b.writeUInt32BE(b.readUInt32BE(next + 6) + 1, next + 6);
  const bytes = Buffer.concat([b.subarray(0, next - 1), b.subarray(next, next + 14),
    b.subarray(next - 1, next), b.subarray(next + 14)]);
  expect(() => decodeJpx(bytes, undefined, { recover: true })).toThrow(PdfParseError);
});
