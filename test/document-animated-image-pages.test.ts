import { describe, expect, it } from 'vitest';
import { Document, UnsupportedFeatureError } from '../src/index.js';
import { decodePng } from './helpers/decode-png.js';

// A 3x1 logical screen. Three 1x1 image descriptors add red, green, then
// blue from left to right. Transparent palette entry zero is the background.
// Each two-byte sub-block encodes clear, one pixel index, and end-of-data.
const gif = Buffer.from(
  '47494638396103000100810000' + '000000ff000000ff000000ff' +
  '21f90405000000002c00000000010001000002024c0100' +
  '21f90405000000002c0100000001000100000202540100' +
  '21f90405000000002c02000000010001000002025c01003b', 'hex');

// ImageMagick 7.1.2-36 encoded the GIF above as lossless WebP. The ANIM
// background is transparent black, so untouched canvas pixels retain alpha.
const webp = Buffer.from(
  'UklGRrYAAABXRUJQVlA4WAoAAAASAAAAAgAAAAAAQU5JTQYAAAAAAAAAAQBBTk1GKAAAAAAAAAAAAAAAAAAAAGQAAAJWUDhMDwAAAC8AAAAA' +
  'BxD9j/4HIqL/AQBBTk1GKgAAAAAAAAAAAAEAAAAAAGQAAABWUDhMEQAAAC8BAAAQDzD/EfMfjApE9D8AAEFOTUYoAAAAAQAAAAAAAAAAAAAA' +
  'ZAAAAFZQOEwPAAAALwAAAAAHENH//gciov8BAA==', 'base64');

describe('animated images as PDF pages', () => {
  for (const [format, data, enabled] of [
    ['GIF', gif, true],
    ['WebP', webp, !!process.env.WEBP_MAGICK],
  ] as const) it.skipIf(!enabled)(`can cancel while replaying earlier ${format} frames`, async () => {
    const doc = Document.New();
    const controller = new AbortController();
    const reason = new Error('stop replay');
    const pending = doc.AddImagePagesAsync(data, {
      frames: [2], signal: controller.signal, webpExecutable: process.env.WEBP_MAGICK,
    });
    setImmediate(() => controller.abort(reason));
    await expect(pending).rejects.toBe(reason);
    expect(doc.Pages).toHaveLength(0);
  });

  it('replays intermediate GIF frames when selecting pages and saves the alpha mask', async () => {
    const doc = Document.New();
    const result = await doc.AddImagePagesAsync(gif, { frames: [2, 0, 2], dpi: 'metadata' });
    expect(result.skipped).toEqual([]);
    const pages = Document.Open(doc.Save()).Pages;
    expect(pages).toHaveLength(2);
    expect(pages[1].MediaBox).toEqual([0, 0, 3, 1]);
    const [first, last] = pages.map(page => decodePng(page.ToImage({ background: 'transparent' })));
    expect(first.at(0, 0)).toEqual([255, 0, 0, 255]);
    expect(first.at(1, 0)[3]).toBe(0);
    expect(last.at(1, 0)).toEqual([0, 255, 0, 255]);
    expect(last.at(2, 0)).toEqual([0, 0, 255, 255]);
  });

  it('recognizes WebP without installing the optional codec and leaves existing pages intact', () => {
    const doc = Document.New();
    doc.AddPage();
    const run = () => doc.AddImagePages(webp);
    expect(run).toThrow(UnsupportedFeatureError);
    expect(run).toThrow(/WebP.*(executable|ImageMagick)/i);
    expect(doc.Pages).toHaveLength(1);
  });

  it.skipIf(!process.env.WEBP_MAGICK)('imports lossless animated WebP into independently renderable PDF pages', () => {
    const doc = Document.New();
    const result = doc.AddImagePages(webp, { webpExecutable: process.env.WEBP_MAGICK, frames: [2, 0] });
    expect(result.skipped).toEqual([]);
    const pages = Document.Open(doc.Save()).Pages;
    expect(pages).toHaveLength(2);
    const [first, last] = pages.map(page => decodePng(page.ToImage({ background: 'transparent' })));
    expect(first.at(0, 0)).toEqual([255, 0, 0, 255]);
    expect(first.at(2, 0)[3]).toBe(0);
    expect(last.at(0, 0)).toEqual([255, 0, 0, 255]);
    expect(last.at(1, 0)).toEqual([0, 255, 0, 255]);
    expect(last.at(2, 0)).toEqual([0, 0, 255, 255]);
  });
});
