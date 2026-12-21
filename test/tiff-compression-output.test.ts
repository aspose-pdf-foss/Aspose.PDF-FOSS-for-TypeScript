import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect, it } from 'vitest';
import { Document } from '../src/document.js';
import { PageFormat } from '../src/pageformat.js';
import { decodeTiff } from '../src/tiff.js';
import { encodeTiff } from '../src/tiffencode.js';
import { binarizeBradley } from '../src/bradley.js';
import { lzwDecode } from '../src/lzw.js';

// Read the writer's little-endian IFD directly so a fallback to raw output fails.
function directory(bytes: Uint8Array, page = 0) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let base = view.getUint32(4, true);
  for (let i = 0; i < page; i++)
    base = view.getUint32(base + 2 + 12 * view.getUint16(base, true), true);
  return (tag: number) => {
    for (let i = 0; i < view.getUint16(base, true); i++) {
      const entry = base + 2 + i * 12;
      if (view.getUint16(entry, true) === tag)
        return view.getUint16(entry + 2, true) === 3
          ? view.getUint16(entry + 8, true) : view.getUint32(entry + 8, true);
    }
    throw new Error(`Missing TIFF tag ${tag} on page ${page}`);
  };
}

function twoPages() {
  const doc = Document.New();
  for (const width of [129, 257]) {
    const { page } = doc.AddPage(PageFormat.custom(width, 200));
    const g = page.Graphics();
    g.setFillColor([1, 0, 0]).rect(0, 0, width - 7, 200).fill();
    g.apply();
  }
  return doc;
}

const codecs = [['lzw', 5], ['packbits', 32773]] as const;

function faxPages() {
  const doc = Document.New();
  for (const width of [2689, 2691]) {
    const { page } = doc.AddPage(PageFormat.custom(width, 199));
    const g = page.Graphics();
    // At 337 packed bytes per row, the second strip starts at row 194.
    // Across that boundary a black-leading row becomes a white-leading row.
    g.setFillColor([0, 0, 0])
      .rect(0, 5, width - 7, 193).fill()
      .rect(7, 0, width - 7, 5).fill();
    g.apply();
  }
  return doc;
}

it('writes the 1D Group 3 tags on page and document exports', () => {
  const doc = faxPages();
  const options = { mode: 'bilevel', compression: 'g3' } as const;
  const output = doc.ToTiff(options);
  for (const field of [directory(output), directory(output, 1),
    directory(doc.Pages[0].ToImage({ ...options, format: 'tiff' }))]) {
    expect([field(259), field(292), field(262), field(258)]).toEqual([3, 0, 0, 1]);
    expect(field(278)).toBe(194);
  }
});

it('writes unaligned EOLs, a zero white run for black-leading rows, and ignores input padding', () => {
  const bytes = encodeTiff([{ width: 3, height: 2, kind: 'bilevel',
    samples: Uint8Array.of(0xbf, 0x5f) }], { compression: 'g3' });
  const field = directory(bytes);
  const start = field(273);
  const bits = [...bytes.subarray(start, start + field(279))]
    .map(byte => byte.toString(2).padStart(8, '0')).join('');
  const eol = '000000000001', white0 = '00110101', white1 = '000111', black1 = '010';
  const expected = eol + white0 + black1 + white1 + black1 + eol + white1 + black1 + white1;
  expect(bits).toBe(expected.padEnd(Math.ceil(expected.length / 8) * 8, '0'));
});

it('requires bilevel input for Group 3 and identifies the incompatible frame', () => {
  const samples = Uint8Array.of(0);
  expect(() => encodeTiff([{ width: 1, height: 1, samples, kind: 'bilevel' },
    { width: 1, height: 1, samples, kind: 'gray' }], { compression: 'g3' })).toThrow(/g3.*bilevel.*frame 1/);
  expect(() => twoPages().Pages[0].ToImage({ format: 'tiff', compression: 'g3' })).toThrow(/g3.*bilevel/);
});
it('rejects a compression option that would coerce to a known tag', () => {
  // @ts-expect-error JavaScript callers can supply arbitrary JSON values.
  expect(() => twoPages().ToTiff({ compression: ['lzw'] })).toThrow(TypeError);
});

for (const [compression, tag] of codecs) {
  it(`writes ${compression} on both pages and through ToImage`, () => {
    const doc = twoPages();
    const output = doc.ToTiff({ compression });
    expect(directory(doc.Pages[0].ToImage({ format: 'tiff', compression }))(259)).toBe(tag);
    for (const [page, width] of [129, 257].entries()) {
      expect(directory(output, page)(259)).toBe(tag);
      const frame = decodeTiff(output, page);
      if (frame.kind !== 'rgb') throw new Error('Expected RGB output');
      expect([frame.width, frame.height]).toEqual([width, 200]);
      const rgb = Uint8Array.from({ length: width * 200 * 3 }, (_, i) =>
        i % 3 === 0 || Math.floor(i / 3) % width >= width - 7 ? 255 : 0);
      expect(Buffer.from(frame.samples).equals(rgb)).toBe(true);
    }
  });
}

it('ends each PackBits row separately, including a final singleton after a 128-byte packet', () => {
  const samples = new Uint8Array(129 * 2).fill(17);
  const bytes = encodeTiff([{ width: 129, height: 2, kind: 'gray', samples }], { compression: 'packbits' });
  const field = directory(bytes);
  const start = field(273);
  expect([...bytes.subarray(start, start + field(279))]).toEqual([129, 17, 0, 17, 129, 17, 0, 17]);
});

it('round-trips LZW through code-width changes, dictionary resets and a second strip', () => {
  let state = 1;
  const samples = Uint8Array.from({ length: 509 * 160 }, () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state >>> 24;
  });
  const bytes = encodeTiff([{ width: 509, height: 160, kind: 'gray', samples }], { compression: 'lzw' });
  expect(directory(bytes)(259)).toBe(5);
  const frame = decodeTiff(bytes);
  if (frame.kind !== 'gray') throw new Error('Expected grayscale output');
  expect(Buffer.from(frame.samples).equals(samples)).toBe(true);
});

it('writes the LZW end code at the new width when the last sample fills the 9-bit table', () => {
  const samples = Uint8Array.from({ length: 254 }, (_, i) => i);
  const bytes = encodeTiff([{ width: 254, height: 1, kind: 'gray', samples }], { compression: 'lzw' });
  const field = directory(bytes);
  const start = field(273);
  const status = { consumed: 0, ended: false };
  lzwDecode(bytes.subarray(start, start + field(279)), 1, Infinity, status);
  expect(status.ended).toBe(true);
});

// Both odd widths produce 257 bytes per row, crossing the 64 KiB strip
// boundary after row 255. Every palette entry appears on each row.
function indexedPage(bpc: 4 | 8) {
  const width = bpc === 4 ? 513 : 257, height = 257;
  const colors = 1 << bpc;
  const palette = new Uint8Array(3 * colors);
  for (let i = 0; i < colors; i++) palette.set([i, 255 - i, (37 * i + 19) & 255], i * 3);
  const samples = Uint8Array.from({ length: width * height }, (_, i) => i % colors);
  return { kind: 'indexed' as const, width, height, bpc, palette, samples };
}

const indexedCodecs = ['none', 'deflate', 'lzw', 'packbits'] as const;

it.each(indexedCodecs)('keeps indexed rows and palettes separate across %s strips and pages', compression => {
  const frames = [indexedPage(4), indexedPage(8)];
  const bytes = encodeTiff(frames, { compression });
  for (const [page, f] of frames.entries()) {
    const tag = directory(bytes, page);
    expect([tag(258), tag(262), tag(277), tag(278)]).toEqual([f.bpc, 3, 1, 255]);
    const frame = decodeTiff(bytes, page);
    if (frame.kind !== 'indexed') throw new Error('Expected indexed TIFF');
    expect(frame.palette).toEqual(f.palette);
    const expected = new Uint8Array(257 * f.height);
    for (let y = 0; y < f.height; y++) {
      for (let x = 0; x < f.width; x++) {
        const index = (y * f.width + x) % (1 << f.bpc);
        const bit = x * f.bpc;
        expected[257 * y + (bit >> 3)] |= index << (8 - f.bpc - bit % 8);
      }
    }
    expect(Buffer.from(frame.samples).equals(expected)).toBe(true);
    if (compression === 'none') {
      const view = new DataView(bytes.buffer, bytes.byteOffset);
      const counts = tag(279), offsets = tag(273);
      expect([view.getUint32(counts, true), view.getUint32(counts + 4, true)]).toEqual([65535, 514]);
      expect(view.getUint32(offsets + 4, true) - view.getUint32(offsets, true)).toBe(65536);
    }
  }
});

// Opt in with TIFF_JAVA_ORACLE=1 on machines with a JDK (11+).
it.skipIf(process.env.TIFF_JAVA_ORACLE !== '1')('checks TIFF compression tags and every pixel with Java ImageIO', () => {
  const dir = mkdtempSync(join(tmpdir(), 'tiff-imageio-'));
  try {
    const doc = twoPages();
    for (const [compression] of codecs)
      writeFileSync(join(dir, compression + '.tif'), doc.ToTiff({ compression }));
    writeFileSync(join(dir, 'g3.tif'), faxPages().ToTiff({ mode: 'bilevel', compression: 'g3' }));
    writeFileSync(join(dir, 'quantized.tif'), doc.ToTiff({ mode: 'indexed4' }));
    writeFileSync(join(dir, 'bradley.tif'), binarizeBradley(doc.ToTiff(), { windowSize: 2, compression: 'g4' }));
    writeFileSync(join(dir, 'mapped.tif'), doc.ToTiff({
      mode: 'indexed8',
      paletteMapper({ width, height, rgb }) {
        // Reverse the built-in first-seen order so a silently ignored mapper fails.
        const palette = Uint8Array.of(255, 255, 255, 255, 0, 0);
        const indices = Uint8Array.from({ length: width * height }, (_, i) => rgb[3 * i + 1] ? 0 : 1);
        return { width, height, palette, indices };
      },
    }));
    for (const compression of indexedCodecs) {
      writeFileSync(join(dir, 'indexed-' + compression + '.tif'),
        encodeTiff([indexedPage(4), indexedPage(8)], { compression }));
    }
    const source = fileURLToPath(new URL('./helpers/VerifyTiffOutput.java', import.meta.url));
    execFileSync('java', [source, dir], { timeout: 30000 });
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}, 40000);
