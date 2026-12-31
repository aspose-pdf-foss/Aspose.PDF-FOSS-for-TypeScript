/**
 * Graphical comparison of two documents (`aq4a.5`), behind
 * `Document.CompareRendering`: render each page pair, diff the pixels, report
 * the changed regions in page space and, on request, a difference image.
 *
 * It sees what `CompareText` cannot — a recoloured heading, a moved image, a
 * changed line — and cannot see what that one can: it has no idea WHAT
 * changed, only where. The two are complements.
 *
 * Pixels come from `raster.ts`'s `renderPageRgb`, which hands back the
 * page-to-pixel matrix the render itself used; a region goes back to page
 * space through that matrix's inverse, so `/Rotate`, the CropBox origin and
 * the resolution need no case here. Imports `Document` as a TYPE only.
 */
import type { Document } from './document.js';
import type { Page } from './page.js';
import { renderPageRgb } from './raster.js';
import { diffPixels, changedRegions, diffImage, type PixelRegion } from './pixeldiff.js';
import { encodePng } from './pngencode.js';
import { apply, invert, type Matrix, type Rect } from './text.js';

export interface RenderingCompareOptions {
  /** Nonempty list of existing 1-based pairs in the requested order.
   *  Omit to compare all pages by position and trailing pages against white. */
  pagePairs?: readonly { oldPage: number; newPage: number }[];
  /** Shared page-space rectangles. Exclude pixel centers inside their union,
   *  including lower edges and excluding upper edges. These pixels can still
   *  appear in the faded difference image. */
  ignoreRegions?: readonly Rect[];
  /** Maximum changed fraction of each pair's unmasked pixels (0..1, inclusive). Default 0. */
  allowedRatio?: number;
  /** Render resolution in dots per inch. Default 72, one pixel per point. */
  dpi?: number;
  /** How far a channel may differ (0..255) before a pixel counts as changed.
   *  Default 0: any difference. Raise it to ignore anti-aliasing noise between
   *  documents produced by different tools. */
  tolerance?: number;
  /** Changes about this many points apart are reported as one region. Default
   *  6; 0 reports every connected group of changed pixels on its own. */
  mergeDistance?: number;
  /** Return a PNG per pair with changes in red over the faded second page
   *  (first page for a trailing deletion). Default false. */
  image?: boolean;
  /** Render annotation and form-field appearances. Default true. */
  annotations?: boolean;
}

export interface PageRenderingComparison {
  /** 1-based page in the first document; undefined when only the second has it. */
  oldPage?: number;
  newPage?: number;
  /** Grid width and height take the two maxima independently. The grid
   *  can exceed either render's pixel count (dogh). */
  width: number;
  height: number;
  changedPixels: number;
  /** Number of unmasked pixels compared. */
  totalPixels: number;
  /** changedPixels / totalPixels, or zero when every pixel is excluded. */
  ratio: number;
  /** True when this pair's ratio is at or below the allowance. */
  withinAllowance: boolean;
  /** Changed regions in the PAGE space of the second document's page (the
   *  first's, when only it has the page), top to bottom then left to right. */
  regions: Rect[];
  /** The difference image as PNG, when `image` was asked for. */
  image?: Uint8Array;
}

export interface RenderingComparison {
  pages: PageRenderingComparison[];
  changedPixels: number;
  totalPixels: number;
  /** Ratio across all unmasked pixels. A low overall ratio can coexist
   *  with a failed pair. Zero when no pixels are compared. */
  ratio: number;
  /** The requested per-pair limit, including its default of zero. */
  allowedRatio: number;
  /** True when every compared pair is within the allowance. */
  withinAllowance: boolean;
  /** True when no unmasked pixel differs beyond tolerance on any pair,
   *  including when all pixels are masked. Independent of allowedRatio. */
  identical: boolean;
}

/** Compare how `a` and `b` render, page by page. */
export function compareRendering(a: Document, b: Document, opts: RenderingCompareOptions = {}): RenderingComparison {
  if (!b || typeof b !== 'object' || !Array.isArray((b as Document).Pages)) {
    throw new TypeError('CompareRendering: other must be a Document');
  }
  const dpi = opts.dpi ?? 72;
  if (typeof dpi !== 'number' || !Number.isFinite(dpi) || dpi <= 0) throw new RangeError('CompareRendering: dpi must be a positive number');
  const tolerance = opts.tolerance ?? 0;
  if (!Number.isInteger(tolerance) || tolerance < 0 || tolerance > 255) throw new RangeError('CompareRendering: tolerance must be an integer 0..255');
  const merge = opts.mergeDistance ?? 6;
  if (typeof merge !== 'number' || !Number.isFinite(merge) || merge < 0) throw new RangeError('CompareRendering: mergeDistance must be a finite number >= 0');
  const allowedRatio = opts.allowedRatio ?? 0;
  if (!Number.isFinite(allowedRatio) || allowedRatio < 0 || allowedRatio > 1) throw new RangeError('CompareRendering: allowedRatio must be a finite number in 0..1');
  const pairs = opts.pagePairs;
  if (pairs !== undefined) {
    if (!Array.isArray(pairs) || !pairs.length) throw new RangeError('CompareRendering: pagePairs must be a non-empty array');
    for (const pair of pairs) {
      if (!Number.isInteger(pair?.oldPage) || pair.oldPage < 1 || pair.oldPage > a.Pages.length ||
          !Number.isInteger(pair.newPage) || pair.newPage < 1 || pair.newPage > b.Pages.length) {
        throw new RangeError('CompareRendering: pagePairs must identify existing 1-based pages in both documents');
      }
    }
  }
  const ignored = opts.ignoreRegions ?? [];
  if (!Array.isArray(ignored)) throw new TypeError('CompareRendering: ignoreRegions must be an array');
  for (const rect of ignored) {
    if (!Array.isArray(rect) || rect.length !== 4 || !Array.from(rect).every(Number.isFinite) ||
        rect[0] > rect[2] || rect[1] > rect[3]) throw new RangeError('CompareRendering: expected a finite, ordered rectangle in ignoreRegions');
  }
  const n = pairs?.length ?? Math.max(a.Pages.length, b.Pages.length);
  if (n === 0) throw new RangeError('CompareRendering: neither document has a page');

  const scale = dpi / 72;
  const cell = Math.max(1, Math.round(merge * scale));
  const render = (d: Document, p: Page | undefined) =>
    p ? renderPageRgb(d, p, scale, opts.annotations !== false) : undefined;

  const pages: PageRenderingComparison[] = [];
  for (let i = 0; i < n; i++) {
    const oldPage = pairs?.[i].oldPage ?? i + 1, newPage = pairs?.[i].newPage ?? i + 1;
    const pa = a.Pages[oldPage - 1], pb = b.Pages[newPage - 1];
    const ra = render(a, pa), rb = render(b, pb);
    const ref = (rb ?? ra)!;
    const excluded = ignored.map(rect => maskPixelBox(rect, ref.device));
    const d = diffPixels(ra, rb, tolerance, excluded);
    const ratio = d.compared === 0 ? 0 : d.changed / d.compared;
    const toPage = invert(ref.device);
    const page: PageRenderingComparison = {
      oldPage: pa ? oldPage : undefined,
      newPage: pb ? newPage : undefined,
      width: d.width, height: d.height,
      changedPixels: d.changed,
      totalPixels: d.compared,
      ratio, withinAllowance: ratio <= allowedRatio,
      regions: changedRegions(d, cell).map((r) => pageRect(r, toPage)),
    };
    if (opts.image) page.image = encodePng(d.width, d.height, diffImage(ref, d), 'rgb');
    pages.push(page);
  }
  const changedPixels = pages.reduce((s, p) => s + p.changedPixels, 0);
  const totalPixels = pages.reduce((s, p) => s + p.totalPixels, 0);
  return {
    pages, changedPixels, totalPixels,
    ratio: totalPixels === 0 ? 0 : changedPixels / totalPixels,
    allowedRatio, withinAllowance: pages.every(p => p.withinAllowance),
    identical: changedPixels === 0,
  };
}

/** Keep the PDF interval [low, high) when its device axis runs backwards:
 *  a pixel center must then be above the low device edge and may equal the high one. */
function pixelInterval(start: number, end: number): [number, number] {
  if (start <= end) return [Math.ceil(start - 0.5), Math.ceil(end - 0.5)];
  return [Math.floor(end - 0.5) + 1, Math.floor(start - 0.5) + 1];
}

function maskPixelBox(rect: Rect, device: Matrix): PixelRegion {
  // The page transform only scales, flips and rotates by quarter turns.
  const [left, bottom] = apply(device, rect[0], rect[1]);
  const [right, top] = apply(device, rect[2], rect[3]);
  const [x0, x1] = pixelInterval(left, right);
  const [y0, y1] = pixelInterval(bottom, top);
  return { x0, y0, x1, y1 };
}

/** Bounds of a rectangle after applying a page or device transform. */
export function pageRect(r: PixelRegion, matrix: Matrix): Rect {
  const pts = [apply(matrix, r.x0, r.y0), apply(matrix, r.x1, r.y0), apply(matrix, r.x0, r.y1), apply(matrix, r.x1, r.y1)];
  const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
  return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
}
