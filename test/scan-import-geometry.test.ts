import { expect, it } from 'vitest';
import { Document, PageFormat, type AddImagePagesOptions, type Page } from '../src/index.js';
import { encodeJpeg } from '../src/jpegencode.js';
import { exifSegment, jfifSegment, jpegWithSegments } from './helpers/build-scan-metadata.js';
import { baseTags, buildTiff } from './helpers/build-tiff.js';

const colors = { R: [255, 0, 0], G: [0, 255, 0], B: [0, 0, 255], Y: [255, 255, 0] };

function quadrantJpeg(): Uint8Array {
  const width = 48, height = 24;
  const samples = new Uint8Array(width * height * 3);
  for (let y = 0; y < height; y++) {
    const [left, right] = y < height / 2 ? [colors.R, colors.G] : [colors.B, colors.Y];
    for (let x = 0; x < width; x++) samples.set(x < width / 2 ? left : right, (y * width + x) * 3);
  }
  const jpeg = Buffer.from(encodeJpeg(width, height, samples, 'rgb', { quality: 95, subsampling: '4:4:4' }));
  // Strip the encoder's unitless APP0 so each fixture supplies its own metadata.
  if (jpeg.readUInt16BE(2) !== 0xffe0) return jpeg;
  return Buffer.concat([jpeg.subarray(0, 2), jpeg.subarray(4 + jpeg.readUInt16BE(4))]);
}

function scanJpeg(orientation: number): Buffer {
  // Little-endian IFD0 with XResolution=144/1, YResolution=216/1 and inches.
  const tiff = Buffer.from([
    '49492a0008000000', '0400',
    '120103000100000000000000', // Orientation (inline SHORT at offset 18)
    '1a010500010000003e000000', '1b0105000100000046000000',
    '280103000100000002000000', '00000000',
    '9000000001000000', 'd800000001000000',
  ].join(''), 'hex');
  tiff.writeUInt16LE(orientation, 18);
  return jpegWithSegments(quadrantJpeg(), exifSegment(tiff));
}

/** Read the four quadrant centers in display order, allowing for JPEG rounding. */
function renderedCorners(page: Page): string {
  const pixels = page.ToPixels();
  const result: string[] = [];
  for (const y of [0.25, 0.75]) for (const x of [0.25, 0.75]) {
    const i = Math.floor(y * pixels.height) * pixels.stride + Math.floor(x * pixels.width) * 4;
    const rgb = pixels.data.subarray(i, i + 3);
    const match = Object.entries(colors).find(([, color]) =>
      color.every((v, channel) => Math.abs(v - rgb[channel]) < 20));
    result.push(match?.[0] ?? `unknown(${rgb})`);
  }
  return result.join('');
}

const physical = { dpi: 'metadata', honorExifOrientation: true } as const;

// Original layout is R G / B Y. Read every expectation left-to-right, top-to-bottom.
it.each([
  [1, 'RGBY', 24, 8], [2, 'GRYB', 24, 8], [3, 'YBGR', 24, 8], [4, 'BYRG', 24, 8],
  [5, 'RBGY', 8, 24], [6, 'BRYG', 8, 24], [7, 'YGBR', 8, 24], [8, 'GYRB', 8, 24],
] as const)('displays the four JPEG corners for EXIF orientation %i and retains its source bytes',
  (orientation, corners, width, height) => {
    const jpeg = scanJpeg(orientation);
    const doc = Document.New();
    doc.AddImagePages(jpeg, physical);
    const [page] = Document.Open(doc.Save()).Pages;
    expect(page.MediaBox).toEqual([0, 0, width, height]);
    expect(renderedCorners(page)).toBe(corners);
    expect(page.Images).toHaveLength(1);
    const [image] = page.Images;
    expect(image.Filter).toBe('DCTDecode');
    expect([image.Width, image.Height]).toEqual([48, 24]);
    expect(Buffer.from(image.RawData)).toEqual(jpeg);
  });

it.each([
  { options: {}, corners: 'RGBY', width: 48, height: 24 },
  { options: { dpi: 'metadata' }, corners: 'RGBY', width: 24, height: 8 },
  { options: { honorExifOrientation: true }, corners: 'BRYG', width: 24, height: 48 },
  { options: { dpi: 36, honorExifOrientation: true }, corners: 'BRYG', width: 48, height: 96 },
] satisfies { options: AddImagePagesOptions; corners: string; width: number; height: number }[])(
  'applies density and orientation independently for $options', ({ options, corners, width, height }) => {
    const doc = Document.New();
    doc.AddImagePages(scanJpeg(6), options);
    const [page] = Document.Open(doc.Save()).Pages;
    expect(page.MediaBox).toEqual([0, 0, width, height]);
    expect(renderedCorners(page)).toBe(corners);
  });

it('preserves physical size and mirrored placement during async import', async () => {
  const jpeg = scanJpeg(7);
  const doc = Document.New();
  const result = await doc.AddImagePagesAsync(jpeg, physical);
  expect(result.skipped).toEqual([]);
  const [page] = Document.Open(doc.Save()).Pages;
  expect(page.MediaBox).toEqual([0, 0, 8, 24]);
  expect(renderedCorners(page)).toBe('YGBR');
  expect(Buffer.from(page.Images[0].RawData)).toEqual(jpeg);
});

it('draws a JPEG placed with Page.AddImage in its supplied rectangle and stored orientation', () => {
  const doc = Document.New();
  const { page } = doc.AddPage(PageFormat.custom(40, 20));
  page.AddImage(scanJpeg(8), [4, 2, 32, 16]);
  const [reopened] = Document.Open(doc.Save()).Pages;
  expect(reopened.GetImagePlacements()[0].bounds).toEqual([4, 2, 36, 18]);
  expect(renderedCorners(reopened)).toBe('RGBY');
});

it('sizes selected TIFF frames from their own resolution, falling back only on the invalid axis', () => {
  const pages = [[216, 144, 1], [72, 72, 1], [288, 180, 0]].map(([x, y, denominator]) => ({
    tags: baseTags(48, 24, 1, [
      { tag: 258, type: 3, values: [8] },
      { tag: 282, type: 5, values: [x, 1] }, { tag: 283, type: 5, values: [y, denominator] },
      { tag: 296, type: 3, values: [2] },
    ]),
    blocks: [new Uint8Array(48 * 24)],
  }));
  const doc = Document.New();
  const result = doc.AddImagePages(buildTiff({ pages }), { dpi: 'metadata', frames: [0, 2] });
  expect(result.skipped).toEqual([]);
  expect(Document.Open(doc.Save()).Pages.map(p => p.MediaBox)).toEqual([
    [0, 0, 16, 12], [0, 0, 12, 24],
  ]);
});

it('falls back from unreadable EXIF to the JFIF pixel densities and stored orientation', () => {
  const badOffset = Buffer.from([0x49, 0x49, 42, 0, 0xff, 0xff, 0xff, 0xff]);
  const jpeg = jpegWithSegments(quadrantJpeg(), jfifSegment(1, 144, 216), exifSegment(badOffset));
  const doc = Document.New();
  expect(doc.AddImagePages(jpeg, { dpi: 'metadata', honorExifOrientation: true }).skipped).toEqual([]);
  const [page] = Document.Open(doc.Save()).Pages;
  expect(page.MediaBox).toEqual([0, 0, 24, 8]);
  expect(renderedCorners(page)).toBe('RGBY');
});
