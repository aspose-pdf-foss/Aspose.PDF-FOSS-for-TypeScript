import { crc32 } from '../../src/crc32.js';

function jpegSegment(marker: number, payload: Uint8Array): Buffer {
  const header = Buffer.from([0xff, marker, 0, 0]);
  header.writeUInt16BE(payload.length + 2, 2);
  return Buffer.concat([header, payload]);
}

export function jfifSegment(unit: number, x: number, y: number): Buffer {
  const payload = Buffer.alloc(14);
  payload.write('JFIF', 0);
  payload.set([1, 2, unit], 5);
  payload.writeUInt16BE(x, 8);
  payload.writeUInt16BE(y, 10);
  return jpegSegment(0xe0, payload);
}

export function exifSegment(tiff: Uint8Array): Buffer {
  return jpegSegment(0xe1, Buffer.concat([Buffer.from('Exif\0\0'), tiff]));
}

export function jpegWithSegments(jpeg: Uint8Array, ...segments: Uint8Array[]): Buffer {
  return Buffer.concat([jpeg.subarray(0, 2), ...segments, jpeg.subarray(2)]);
}

/** Place a pHYs chunk between IHDR and the remaining PNG chunks. */
export function pngWithDensity(png: Uint8Array, unit: number, x: number, y: number): Buffer {
  const chunk = Buffer.alloc(21);
  chunk.writeUInt32BE(9, 0);
  chunk.write('pHYs', 4);
  chunk.writeUInt32BE(x, 8);
  chunk.writeUInt32BE(y, 12);
  chunk[16] = unit;
  chunk.writeUInt32BE(crc32(chunk.subarray(4, 17)), 17);
  return Buffer.concat([png.subarray(0, 33), chunk, png.subarray(33)]);
}
