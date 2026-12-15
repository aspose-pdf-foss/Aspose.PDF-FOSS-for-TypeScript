import { expect, it } from 'vitest';
import { Document, LoadLimits, ResourceLimitError, type RasterBackend, type RasterPixels } from '../src/index.js';
import { decodeTiff } from '../src/tiff.js';
import { buildSvgPdf } from './helpers/build-svg-fixtures.js';
import { buildThumbnails } from './helpers/build-thumbnails.js';
import { decodePng } from './helpers/decode-png.js';

const tiny = buildSvgPdf({ mediaBox: [0, 0, 2, 1], content: '1 0 0 rg 0 0 1 1 re f' });
const pair = (): RasterPixels => ({
  width: 2, height: 1, stride: 8, data: Uint8Array.of(10, 20, 30, 255, 40, 50, 60, 255),
});

it('sends an unencrypted snapshot of current edits and identifies the page after reordering', () => {
  const encrypted = buildThumbnails().Save({ encrypt: { userPassword: 'read' } });
  const doc = Document.Open(encrypted, { password: 'read' });
  const page = doc.Pages[0];
  doc.Reorder([2, 1, 3]);
  page.AddText('unsaved', 10, 50);
  page.Rotate = 90;
  page.Dict.set('UserUnit', 2);
  const pixels = page.ToPixels({ box: 'media', annotations: false, background: [0.2, 0.4, 0.6],
    width: 120, height: 30, backend(request) {
      expect(request).toMatchObject({ pageNumber: 2, width: 120, height: 30, dpiX: 18, dpiY: 9,
        box: 'media', annotations: false, background: [0.2, 0.4, 0.6, 1] });
      const copy = Document.Open(request.pdf);
      expect(copy.Pages).toHaveLength(3);
      expect(copy.Pages[1].GetText()).toContain('unsaved');
      request.pdf.fill(0);
      return { width: 120, height: 30, stride: 480, data: new Uint8Array(14400).fill(255) };
    } });
  expect(pixels.data.every(value => value === 255)).toBe(true);
  expect(Document.Open(doc.Save(), { password: 'read' }).Pages[1].GetText()).toContain('unsaved');
  expect(() => doc.Pages[0].ToPixels({ backend: () => { throw new Error('propagate'); } })).toThrow('propagate');
});

it('delivers owned bytes, keeps the default pixels and snapshots backend output before progress', async () => {
  const page = Document.Open(tiny).Pages[0];
  const supplied = pair();
  const backend: RasterBackend = request => {
    expect(request).toMatchObject({ pageNumber: 1, dpiX: 72, dpiY: 72, box: 'crop',
      annotations: true, background: [1, 1, 1, 1] });
    return supplied;
  };
  const before = page.ToImage();
  const pixels = await page.ToPixelsAsync({ backend, onProgress() { supplied.data.fill(0); } });
  expect(pixels).toEqual(pair());
  expect(page.ToPixels().data).toEqual(Uint8Array.of(255, 0, 0, 255, 255, 255, 255, 255));
  expect(page.ToImage()).toEqual(before);
});

it('encodes straight alpha and honors scale and the rotated crop box', async () => {
  const page = Document.Open(buildSvgPdf({ mediaBox: [0, 0, 30, 50], cropBox: [3, 5, 4, 7],
    rotate: 90, content: '' })).Pages[0];
  const png = await page.ToImageAsync({ scale: 2, background: 'transparent', backend(request) {
    expect(request).toMatchObject({ width: 4, height: 2, dpiX: 144, dpiY: 144, background: [0, 0, 0, 0] });
    const data = new Uint8Array(32);
    data.set([242, 64, 13, 88], 28);
    return { width: 4, height: 2, stride: 16, data };
  } });
  expect(decodePng(png).at(3, 1)).toEqual([242, 64, 13, 88]);
  expect(decodePng(page.ToImage({ backend: pair, mode: 'gray' })).data).toEqual(Uint8Array.of(18, 48));
});

it('isolates snapshot bytes and routes selected pages through TIFF, thumbnails and archives', async () => {
  const doc = buildThumbnails();
  const backend: RasterBackend = ({ pdf, pageNumber, width, height }) => {
    expect(Document.Open(pdf).Pages).toHaveLength(3);
    pdf.fill(0);
    const data = new Uint8Array(width * height * 4).fill(255);
    data[0] = pageNumber;
    return { width, height, stride: width * 4, data };
  };
  const tiff = await doc.ToTiffAsync({ backend, width: 2, pages: [2, 3] });
  for (const index of [0, 1]) {
    const frame = decodeTiff(tiff, index);
    if (frame.kind !== 'rgb') throw new Error('expected RGB TIFF');
    expect(frame.samples[0]).toBe(index + 2);
  }
  const thumbs = doc.ToThumbnails({ backend, maxSize: 2 });
  expect(thumbs.map(bytes => decodePng(bytes).at(0, 0)[0])).toEqual([1, 2, 3]);
  const zip = doc.ExportPageArchive({ kind: 'render', pages: [3, 1], image: { backend, width: 2 } });
  expect([...Document.ReadPageArchive(zip).files.values()].map(bytes => decodePng(bytes).at(0, 0)[0])).toEqual([3, 1]);
});

it('rejects invalid requests and enforces the canvas limit before calling a backend', () => {
  const page = Document.Open(tiny, { limits: LoadLimits.defaults.with({ maxCanvasPixels: 2 }) }).Pages[0];
  const backend = () => { throw new Error('unexpected backend call'); };
  for (const options of [{ width: 0 }, { height: 1.5 }, { scale: Infinity }, { scale: -1 }, { width: NaN }])
    expect(() => page.ToPixels({ ...options, backend })).toThrow(RangeError);
  expect(() => page.ToImage({ width: 2, height: 2, backend })).toThrow(ResourceLimitError);
  expect(() => page.ToPixels({ scale: 2, backend })).toThrow(ResourceLimitError);
  expect(page.ToPixels({ width: 2, height: 2 }).data.length).toBe(16);
});

it('uses the same page order and geometry as the snapshot throughout a batch', () => {
  const doc = buildThumbnails();
  const frames = doc.ToTiff({ width: 4, pages: [1, 2], backend({ pageNumber, width, height }) {
    if (pageNumber === 1) doc.Reorder([2, 1, 3]);
    return { width, height, stride: width * 4, data: new Uint8Array(width * height * 4).fill(255) };
  } });
  expect(decodeTiff(frames, 0)).toMatchObject({ width: 4, height: 8 });
  expect(decodeTiff(frames, 1)).toMatchObject({ width: 4, height: 2 });
});

it('rejects malformed, padded or mismatched RGBA instead of encoding or falling back', () => {
  const page = Document.Open(tiny).Pages[0];
  for (const bad of [null, Promise.resolve(pair()), { ...pair(), width: 1, height: 2, stride: 4 },
    { ...pair(), height: NaN }, { ...pair(), width: 2.5 }, { ...pair(), stride: 9 },
    { ...pair(), data: new Uint8Array(7) }, { ...pair(), data: new Uint8Array(9) },
    { ...pair(), data: new Uint16Array(8) }, { ...pair(), data: new Uint8Array(8) }]) {
    expect(() => page.ToImage({ backend: () => bad as RasterPixels })).toThrow(/backend/i);
  }
});
