import { pngChunks } from './imageembed.js';
import { crc32 } from './crc32.js';
import { tiffGeometry } from './tiff.js';

export interface ImageGeometry {
  dpiX?: number;
  dpiY?: number;
  orientation?: number;
}

function density(x: number, y: number, unitsPerInch: number): ImageGeometry {
  return {
    dpiX: x > 0 ? x * unitsPerInch : undefined,
    dpiY: y > 0 ? y * unitsPerInch : undefined,
  };
}

function jpegGeometry(data: Uint8Array): ImageGeometry {
  const bytes = Buffer.from(data.buffer, data.byteOffset, data.byteLength);
  const jfif: ImageGeometry = {}, exif: ImageGeometry = {};
  let pos = 2; // SOI
  while (pos < bytes.length && bytes[pos] === 0xff) {
    while (bytes[pos] === 0xff) pos++; // marker fill bytes
    const marker = bytes[pos++];
    if (marker === 0xda || marker === 0xd9) break; // SOS or EOI
    if (marker === 0x01 || (marker >= 0xd0 && marker <= 0xd8)) continue;
    if (pos + 2 > bytes.length) break;
    const length = bytes.readUInt16BE(pos);
    const start = pos + 2, end = pos + length;
    if (length < 2 || end > bytes.length) break;
    if (marker === 0xe0 && length >= 16 && bytes.toString('latin1', start, start + 5) === 'JFIF\0') {
      const unit = bytes[start + 7];
      if (unit === 1 || unit === 2) {
        const values = density(bytes.readUInt16BE(start + 8), bytes.readUInt16BE(start + 10), unit === 1 ? 1 : 2.54);
        jfif.dpiX ??= values.dpiX;
        jfif.dpiY ??= values.dpiY;
      }
    } else if (marker === 0xe1 && length >= 8 && bytes.toString('latin1', start, start + 6) === 'Exif\0\0') {
      // EXIF offsets are relative to the TIFF header and cannot leave this APP1.
      const values = tiffGeometry(bytes.subarray(start + 6, end));
      exif.dpiX ??= values.dpiX;
      exif.dpiY ??= values.dpiY;
      exif.orientation ??= values.orientation;
    }
    pos = end;
  }
  return { dpiX: exif.dpiX ?? jfif.dpiX, dpiY: exif.dpiY ?? jfif.dpiY, orientation: exif.orientation };
}

/** Source geometry is optional and is read after the frame has decoded. */
export function imageGeometry(
  data: Uint8Array, format: 'jpeg' | 'png' | 'bmp',
): ImageGeometry {
  switch (format) {
    case 'jpeg': return jpegGeometry(data);
    case 'png':
      for (const chunk of pngChunks(data)) {
        if (chunk.type === 'IDAT' || chunk.type === 'IEND') break; // pHYs must precede IDAT
        if (chunk.type === 'pHYs' && chunk.data.length === 9 && chunk.data[8] === 1) {
          const end = chunk.dataOffset + 9;
          if (end + 4 > data.length) continue;
          const view = new DataView(data.buffer, data.byteOffset, data.byteLength);
          if (crc32(data.subarray(chunk.dataOffset - 4, end)) !== view.getUint32(end)) continue;
          // PNG four-byte integers top out at 2^31 - 1. A set sign bit makes
          // that axis invalid, which density handles alongside zero values.
          return density(view.getInt32(chunk.dataOffset), view.getInt32(chunk.dataOffset + 4), 0.0254);
        }
      }
      return {};
    case 'bmp': {
      if (data.length < 54) return {};
      const view = new DataView(data.buffer, data.byteOffset, data.byteLength);
      const dibSize = view.getUint32(14, true);
      if (dibSize < 40 || 14 + dibSize > data.length) return {}; // CORE has no resolution
      if (dibSize === 64) { // OS/2 BITMAPINFOHEADER2: unsigned densities, explicit units
        if (view.getUint16(54, true) !== 0) return {}; // BRU_METRIC
        return density(view.getUint32(38, true), view.getUint32(42, true), 0.0254);
      }
      return density(view.getInt32(38, true), view.getInt32(42, true), 0.0254);
    }
  }
}
