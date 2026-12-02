import { execFileSync } from 'node:child_process';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { Document, UnsupportedFeatureError, type ImageOptions, type OperationProgress } from '../src/index.js';
import { savePageImageFile } from '../src/node.js';
import { buildSvgPdf } from './helpers/build-svg-fixtures.js';

const pdf = buildSvgPdf({ mediaBox: [0, 0, 2, 1], content: '1 0 0 rg 0 0 1 1 re f' });
const executable = process.env.WEBP_MAGICK;

describe('WebP raster output', () => {
  it('requires an explicitly configured codec before it renders', async () => {
    const page = Document.Open(pdf).Pages[0];
    const progress: OperationProgress[] = [];
    const options: ImageOptions = { format: 'webp', onProgress: event => progress.push(event) };
    expect(() => page.ToImage(options)).toThrow(/ImageMagick|webpExecutable/i);
    await expect(page.ToImageAsync(options)).rejects.toBeInstanceOf(UnsupportedFeatureError);
    expect(progress).toEqual([]);
  });

  it('propagates an explicit WebP format to the file writer before publishing', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'page-webp-'));
    const source = join(dir, 'page.pdf'), dest = join(dir, 'image.WeBP');
    try {
      await writeFile(source, pdf);
      await expect(savePageImageFile(source, 0, dest, { format: 'webp' })).rejects.toThrow(UnsupportedFeatureError);
      await expect(readFile(dest)).rejects.toMatchObject({ code: 'ENOENT' });
      await savePageImageFile(source, 0, dest);
      expect((await readFile(dest)).subarray(1, 4).toString('ascii')).toBe('PNG');
    } finally { await rm(dir, { recursive: true, force: true }); }
  });

  describe.skipIf(!executable)('with ImageMagick 7', () => {
    function samples(webp: Uint8Array): number[] {
      expect(Buffer.from(webp.subarray(8, 12)).toString('ascii')).toBe('WEBP');
      return [...execFileSync(executable!, ['webp:-', '-depth', '8', 'rgba:-'], { input: webp })];
    }

    it('preserves straight alpha and returns the same lossless image from both entry points', async () => {
      const doc = Document.Open(pdf), page = doc.Pages[0];
      const options = { format: 'webp', webpExecutable: executable, background: [0, 0, 1, 0.5] } as const;
      const webp = page.ToImage(options);
      expect(samples(webp)).toEqual([255, 0, 0, 255, 0, 0, 255, 128]);
      expect(await page.ToImageAsync(options)).toEqual(webp);
      expect(doc.ToThumbnails({ ...options, maxSize: 2 })).toEqual([webp]);
      const archive = Document.ReadPageArchive(doc.ExportPageArchive({ kind: 'render', image: options }));
      expect(archive.files.get('renders/00001.webp')).toEqual(webp);
    });

    it.each([
      ['gray', [76, 76, 76, 255, 255, 255, 255, 255]],
      ['bilevel', [0, 0, 0, 255, 255, 255, 255, 255]],
    ] as const)('renders %s samples', (mode, expected) => {
      const page = Document.Open(pdf).Pages[0];
      expect(samples(page.ToImage({ format: 'webp', webpExecutable: executable, mode }))).toEqual(expected);
    });
  });
});
