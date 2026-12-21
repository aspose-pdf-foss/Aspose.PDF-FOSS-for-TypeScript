import { describe, expect, it, vi } from 'vitest';
import {
  Document, IMAGE_MODES, PageFormat, UnsupportedFeatureError, encodeTiff, quantize, tiffPageCount,
  type RasterBackend, type TiffPaletteMapper, type TiffPaletteRequest, type TiffPaletteResult,
} from '../src/index.js';
import { decodeTiff } from '../src/tiff.js';

function coloredPages() {
  const doc = Document.New();
  for (const width of [3, 5, 3]) {
    const { page, number } = doc.AddPage(PageFormat.custom(width, 2));
    const g = page.Graphics();
    g.setFillColor(number === 1 ? [1, 0, 0] : [0, 0, 1]).rect(0, 1, 1, 1).fill();
    g.apply();
  }
  return doc;
}

function indexed(bytes: Uint8Array, page = 0) {
  const frame = decodeTiff(bytes, page);
  if (frame.kind !== 'indexed') throw new Error('expected indexed TIFF');
  return frame;
}

describe('TIFF palette mapping', () => {
  it.each(['indexed4', 'indexed8'] as const)('maps flat colors exactly per page in %s', async mode => {
    expect(IMAGE_MODES).toContain(mode);
    const doc = coloredPages();
    const options = { mode, compression: 'packbits' } as const;
    const bytes = doc.ToTiff({ ...options, pages: [2, 1, 2] });
    expect(tiffPageCount(bytes)).toBe(2);
    const first = indexed(bytes), second = indexed(bytes, 1);
    expect([first.width, second.width]).toEqual([3, 5]);
    expect(first.bpc).toBe(mode === 'indexed4' ? 4 : 8);
    expect([...first.palette.slice(0, 6)]).toEqual([255, 0, 0, 255, 255, 255]);
    expect([...second.palette.slice(0, 6)]).toEqual([0, 0, 255, 255, 255, 255]);
    expect([...first.samples]).toEqual(mode === 'indexed4' ? [0x01, 0x10, 0x11, 0x10] : [0, 1, 1, 1, 1, 1]);
    const one = doc.Pages[0].ToImage({ ...options, format: 'tiff' });
    expect(indexed(one)).toEqual(first);
    expect(await doc.ToTiffAsync({ ...options, pages: [1] })).toEqual(one);
  });

  it.each(['indexed4', 'indexed8'] as const)('uses deterministic median cut when %s overflows', async mode => {
    const width = 257, height = 1, bpc = mode === 'indexed4' ? 4 : 8;
    const rgb = new Uint8Array(width * 3);
    const data = new Uint8Array(width * 4);
    for (let x = 0; x < width; x++) {
      const color = [x & 255, x >> 8, (x * 37) & 255];
      rgb.set(color, x * 3);
      data.set([...color, 255], x * 4);
    }
    const backend: RasterBackend = () => ({ width, height, stride: width * 4, data });
    const doc = Document.New(PageFormat.custom(width, height));
    const { palette, indices, exact } = quantize(rgb, width * height, 1 << bpc);
    expect(exact).toBe(false);
    const expected = encodeTiff([{ kind: 'indexed', width, height, bpc, palette, samples: indices }]);
    const opts = { format: 'tiff', mode, backend } as const;
    expect(doc.Pages[0].ToImage(opts)).toEqual(expected);
    expect(await doc.Pages[0].ToImageAsync(opts)).toEqual(expected);
    expect(doc.ToTiff({ mode, backend })).toEqual(expected);
  });

  it('passes page geometry and opaque top-down RGB, then preserves a custom palette and indices', () => {
    const doc = coloredPages();
    const page = doc.Pages[0];
    doc.Reorder([2, 1, 3]);
    const paletteMapper: TiffPaletteMapper = ({ rgb, pageNumber, width, height, maxColors }) => {
      expect([pageNumber, width, height, maxColors]).toEqual([2, 3, 2, 16]);
      expect([...rgb]).toEqual([255, 0, 0, ...Array(5).fill([0, 128, 0]).flat()]);
      return { width, height, palette: Uint8Array.of(1, 2, 3, 4, 5, 6), indices: Uint8Array.of(1, 0, 1, 0, 1, 0) };
    };
    const file = page.ToImage({ format: 'tiff', mode: 'indexed4', paletteMapper, background: [0, 0.5, 0] });
    const frame = indexed(file);
    expect([...frame.palette.slice(0, 6)]).toEqual([1, 2, 3, 4, 5, 6]);
    expect([...frame.samples]).toEqual([0x10, 0x10, 0x01, 0x00]);
  });

  it('copies reusable mapper buffers before progress and later selected pages', async () => {
    const doc = coloredPages(), calls: number[] = [];
    const palette = Buffer.alloc(6), indices = Buffer.alloc(6);
    const paletteMapper = ({ width, height, maxColors, pageNumber }: TiffPaletteRequest): TiffPaletteResult => {
      expect(maxColors).toBe(256);
      calls.push(pageNumber);
      palette.fill(pageNumber);
      indices.fill(pageNumber === 1 ? 1 : 0);
      return { width, height, palette, indices };
    };
    const file = await doc.ToTiffAsync({ mode: 'indexed8', pages: [3, 1], paletteMapper,
      onProgress() { palette.fill(77); indices.fill(99); } });
    expect(calls).toEqual([1, 3]);
    expect([...indexed(file).palette.slice(0, 6)]).toEqual([1, 1, 1, 1, 1, 1]);
    expect([...indexed(file).samples]).toEqual([1, 1, 1, 1, 1, 1]);
    expect(indexed(file, 1).palette[0]).toBe(3);
    expect(indexed(file, 1).samples[0]).toBe(0);
  });

  it('rejects a malformed result before rendering the next page or encoding', () => {
    const doc = coloredPages();
    const good = { width: 3, height: 2, palette: new Uint8Array(3), indices: new Uint8Array(6) };
    for (const result of [
      null, { ...good, width: 2, height: 3 }, { ...good, indices: [0, 0, 0, 0, 0, 0] },
      { ...good, indices: new Uint8Array(4) }, { ...good, palette: new Uint8Array(4) },
      { ...good, palette: new Uint8Array(51) }, { ...good, indices: new Uint8Array(6).fill(1) },
    ]) {
      const paletteMapper = vi.fn(() => result as TiffPaletteResult);
      expect(() => doc.ToTiff({ mode: 'indexed4', paletteMapper })).toThrow(/paletteMapper.*page 1/);
      expect(paletteMapper).toHaveBeenCalledTimes(1);
    }
  });

  it('rejects unsupported combinations before rendering or calling the mapper', () => {
    const doc = coloredPages(), page = doc.Pages[0];
    const backend = vi.fn(() => { throw new Error('unexpected render'); });
    const opts = { mode: 'indexed4', backend, paletteMapper: vi.fn(() => { throw new Error('unexpected map'); }) } as const;
    expect(() => page.ToImage(opts)).toThrow(UnsupportedFeatureError);
    expect(() => page.ToImage({ ...opts, format: 'gif' })).toThrow(/TIFF/);
    expect(() => doc.ToTiff({ ...opts, mode: 'rgb' })).toThrow(/paletteMapper/);
    expect(() => doc.ToTiff({ ...opts, paletteMapper: 1 as never })).toThrow(/paletteMapper/);
    expect(() => doc.ToTiff({ ...opts, dither: 'floyd-steinberg' })).toThrow(/bilevel/);
    for (const compression of ['g3', 'g4'] as const)
      expect(() => doc.ToTiff({ ...opts, compression })).toThrow(/bilevel/);
    expect(() => doc.ToTiff({ ...opts, background: 'transparent' })).toThrow(/alpha/);
    expect(() => page.ToImage({ ...opts, format: 'tiff', background: [0, 1, 1, 0.5] })).toThrow(/alpha/);
    expect(backend).not.toHaveBeenCalled();
    expect(opts.paletteMapper).not.toHaveBeenCalled();
  });

  it('identifies the failing source page before encoding an async batch', async () => {
    const doc = coloredPages();
    const seen: number[] = [];
    await expect(doc.ToTiffAsync({ mode: 'indexed8', paletteMapper({ width, height, pageNumber }) {
      seen.push(pageNumber);
      const palette = new Uint8Array((pageNumber === 2 ? 257 : 256) * 3);
      return { width, height, palette, indices: new Uint8Array(width * height) };
    } })).rejects.toThrow(/paletteMapper.*page 2.*palette/);
    expect(seen).toEqual([1, 2]);
  });

  it('propagates mapper exceptions from synchronous and asynchronous exports', async () => {
    const doc = coloredPages();
    const opts = { mode: 'indexed8', paletteMapper() { throw new Error('mapping failed'); } } as const;
    expect(() => doc.Pages[0].ToImage({ ...opts, format: 'tiff' })).toThrow('mapping failed');
    await expect(doc.ToTiffAsync(opts)).rejects.toThrow('mapping failed');
  });
});
