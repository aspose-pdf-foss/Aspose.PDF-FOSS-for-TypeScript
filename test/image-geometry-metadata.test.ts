import { expect, it } from 'vitest';
import { buildImageXObject } from '../src/imageembed.js';
import { imageGeometry } from '../src/imagegeometry.js';
import { buildBmp } from './helpers/build-bmp.js';
import { encodeBaselineJpeg } from './helpers/build-jpeg.js';
import { exifSegment, jfifSegment, jpegWithSegments, pngWithDensity } from './helpers/build-scan-metadata.js';
import { makePng } from './helpers/make-png.js';

const jpeg = encodeBaselineJpeg({ width: 1, height: 1, comps: 1, pixels: [128] });

it.each([
  [1, 150, 300, 150, 300],
  [2, 100, 50, 254, 127],
  [1, 0, 100, undefined, 100],
  [0, 4, 3, undefined, undefined],
  [3, 150, 300, undefined, undefined],
] as const)('reads JFIF unit %s with densities %s by %s', (unit, x, y, dpiX, dpiY) => {
  const data = jpegWithSegments(jpeg, jfifSegment(unit, x, y));
  expect(imageGeometry(data, 'jpeg')).toEqual({ dpiX, dpiY });
});

it('uses EXIF density per axis, falling back to JFIF for the missing axis', () => {
  // Big-endian IFD0: orientation 7, XResolution 301/2, ResolutionUnit inch.
  const exif = Buffer.from(
    '4d4d002a000000080003' +
    '011200030000000100070000' +
    '011a00050000000100000032' +
    '012800030000000100020000' +
    '00000000' + '0000012d00000002', 'hex');
  const jfif = jfifSegment(1, 300, 240);
  expect(imageGeometry(jpegWithSegments(jpeg, jfif, exifSegment(exif)), 'jpeg'))
    .toEqual({ dpiX: 150.5, dpiY: 240, orientation: 7 });

  // The missing denominator lies beyond this APP1. JFIF's marker and length
  // occupy those bytes in the JPEG and would provide a nonzero denominator.
  expect(imageGeometry(jpegWithSegments(jpeg, exifSegment(exif.subarray(0, -4)), jfif), 'jpeg'))
    .toEqual({ dpiX: 300, dpiY: 240, orientation: 7 });
});

it('ignores a non-JFIF APP0 and a non-EXIF APP1', () => {
  const jfif = jfifSegment(1, 200, 200);
  jfif[8] = 0x20; // the JFIF identifier includes its NUL
  const app1 = exifSegment(Buffer.from('49492a0008000000010012010300010000000600000000000000', 'hex'));
  app1[9] = 0x20; // Exif is followed by two NULs
  expect(imageGeometry(jpegWithSegments(jpeg, jfif, app1), 'jpeg')).toEqual({});
});

it('ignores a JFIF header whose declared payload is too short', () => {
  const short = jfifSegment(1, 300, 200).subarray(0, 13);
  short.writeUInt16BE(short.length - 2, 2);
  expect(imageGeometry(jpegWithSegments(jpeg, short), 'jpeg')).toEqual({});
});

it.each([
  [1, 10000, 2500, 254, 63.5],
  [1, 0, 5000, undefined, 127],
  [1, 0x80000000, 5000, undefined, 127],
  [1, 2500, 0xffffffff, 63.5, undefined],
  [0, 4, 3, undefined, undefined],
  [2, 4, 3, undefined, undefined],
] as const)('reads PNG pHYs unit %s with densities %s by %s', (unit, x, y, dpiX, dpiY) => {
  expect(imageGeometry(pngWithDensity(makePng(), unit, x, y), 'png')).toEqual({ dpiX, dpiY });
});

it('ignores a pHYs chunk with an incorrect or missing CRC', () => {
  const png = pngWithDensity(makePng(), 1, 5000, 10000);
  const crcOffset = 33 + 8 + 9; // IHDR end + pHYs header + pHYs payload
  expect(imageGeometry(png.subarray(0, crcOffset + 3), 'png')).toEqual({});
  png[crcOffset] ^= 0x01;
  expect(imageGeometry(png, 'png')).toEqual({});
});

it('embeds a PNG ending with a complete zlib stream in a short IDAT', () => {
  const png = Buffer.from(makePng());
  const idatLength = png.readUInt32BE(33);
  const short = png.subarray(0, 41 + idatLength);
  short.writeUInt32BE(idatLength + 1, 33);
  expect(buildImageXObject(short, 'png').stream.dict.get('Width')).toBe(2);
});

it('only reads a complete nine-byte pHYs before IDAT', () => {
  const png = makePng();
  const phys = pngWithDensity(png, 1, 5000, 10000).subarray(33, 54);
  const afterImage = Buffer.concat([png.subarray(0, -12), phys, png.subarray(-12)]);
  expect(imageGeometry(afterImage, 'png')).toEqual({});
  const truncated = Buffer.concat([png.subarray(0, 33), phys.subarray(0, 16)]);
  expect(imageGeometry(truncated, 'png')).toEqual({});
});

it.each([40, 52, 56, 108, 124])('reads signed metre densities in a %i-byte Windows BMP header', dibSize => {
  const bmp = Buffer.from(buildBmp({ width: 1, height: 1, rows: [[20, 40, 60]], bpp: 24, dibSize }));
  bmp.writeInt32LE(5000, 38);
  bmp.writeInt32LE(-4000, 42);
  expect(imageGeometry(bmp, 'bmp')).toEqual({ dpiX: 127 });
  bmp.writeInt32LE(0, 38);
  bmp.writeInt32LE(10000, 42);
  expect(imageGeometry(bmp, 'bmp')).toEqual({ dpiY: 254 });
});

it.each([
  [0, 2500000000, 3000000000, { dpiX: 63500000, dpiY: 76200000 }],
  [0x0100, 5000, 10000, {}],
] as const)('reads OS/2 unsigned metre densities only with BRU_METRIC (units = %i)', (units, x, y, expected) => {
  const bmp = Buffer.from(buildBmp({ width: 1, height: 1, bpp: 24, dibSize: 64, rows: [[20, 40, 60]] }));
  bmp.writeUInt32LE(x, 38);
  bmp.writeUInt32LE(y, 42);
  bmp.writeUInt16LE(units, 54);
  expect(imageGeometry(bmp, 'bmp')).toEqual(expected);
});

it('ignores bytes at the INFOHEADER density positions in a COREHEADER BMP', () => {
  const bmp = buildBmp({ width: 16, height: 1, bpp: 24, dibSize: 12, rows: [Array(48).fill(1)] });
  expect(imageGeometry(bmp, 'bmp')).toEqual({});
});
