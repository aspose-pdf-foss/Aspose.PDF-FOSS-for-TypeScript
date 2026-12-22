import type { Document } from './document.js';
import type { Page } from './page.js';
import type { PageSlice } from './pageslices.js';
import { pageRect } from './comparerendering.js';
import { clipPageContent } from './pagecontent.js';
import { flattenSelectedAnnotations } from './flatten.js';
import { resolvePages } from './pagerange.js';
import { buildPages } from './pagetree.js';
import { baseMatrix } from './pagerender.js';
import { inspectScans, type ScanInspectionOptions } from './scaninspect.js';
import { preserveStructure, type PageOrigin } from './structpreserve.js';
import { invert, type Rect } from './text.js';

/** Cleanup includes visible annotation and field appearances when measuring
 *  ink or comparing duplicates. A plain selection or grid needs no scan. */
export interface ScanCleanupOptions extends Pick<ScanInspectionOptions, 'dpi' | 'inkTolerance'> {
  /** 1-based list or range string. Select unique pages in ascending order.
   *  Default all pages. An empty list selects none. */
  pages?: number[] | string;
  /** Explicit 1-based source numbers to omit. Each requires a pixel-identical
   *  survivor in the selection at the chosen dpi or the call throws RangeError. */
  dropDuplicates?: number[];
  /** Nonnegative padding in page units around ink, limited to the CropBox.
   *  Zero trims to ink. Omit to keep the box. Blank sheets keep it either way. */
  cropMargin?: number;
  /** Divide the cropped sheet from the displayed top left. Order defaults
   *  to `'row'` (across then down). The full gap between cells is `gutter`
   *  in page units, default zero. Each cell has flattened appearances. */
  grid?: { columns: number; rows: number; gutter?: number; order?: 'row' | 'column' };
}

export interface ScanCleanupPage {
  /** 1-based source page. Output page number is this entry's 1-based position. */
  sourcePage: number;
  /** Output CropBox in source PDF coordinates. */
  box: Rect;
  /** 1-based displayed row and column, present for grid cells. */
  row?: number;
  column?: number;
}

type Grid = NonNullable<ScanCleanupOptions['grid']>;

function validateGrid(grid: Grid): void {
  if (!Number.isSafeInteger(grid.columns) || grid.columns < 1 || !Number.isSafeInteger(grid.rows) || grid.rows < 1)
    throw new RangeError('scan cleanup: grid dimensions must be positive integers');
  if (grid.gutter !== undefined && (!Number.isFinite(grid.gutter) || grid.gutter < 0))
    throw new RangeError('scan cleanup: gutter must be finite and nonnegative');
  if (grid.order !== undefined && grid.order !== 'row' && grid.order !== 'column')
    throw new RangeError('scan cleanup: order must be row or column');
}

function appendCells(output: ScanCleanupPage[], page: Page, box: Rect, grid: Grid): void {
  const matrix = baseMatrix(page, 'crop').matrix;
  const toPage = invert(matrix);
  const [left, top, right, bottom] = pageRect({ x0: box[0], y0: box[1], x1: box[2], y1: box[3] }, matrix);
  const { columns, rows, gutter = 0, order = 'row' } = grid;
  const width = (right - left - (columns - 1) * gutter) / columns;
  const height = (bottom - top - (rows - 1) * gutter) / rows;
  if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0)
    throw new RangeError(`scan cleanup: invalid cell dimensions on page ${page.Number}`);
  for (let i = 0; i < rows * columns; i++) {
    const row = order === 'row' ? Math.floor(i / columns) : i % rows;
    const col = order === 'row' ? i % columns : Math.floor(i / rows);
    const x0 = left + col * (width + gutter), y0 = top + row * (height + gutter);
    const cell = pageRect({ x0, y0, x1: col === columns - 1 ? right : x0 + width,
      y1: row === rows - 1 ? bottom : y0 + height }, toPage);
    if (!cell.every(Number.isFinite) || cell[2] <= cell[0] || cell[3] <= cell[1])
      throw new RangeError(`scan cleanup: cell bounds cannot be represented on page ${page.Number}`);
    output.push({ sourcePage: page.Number, box: cell, row: row + 1, column: col + 1 });
  }
}

export function previewScanCleanup(doc: Document, options: ScanCleanupOptions): ScanCleanupPage[] {
  const { grid, cropMargin } = options;
  if (grid) validateGrid(grid);
  if (cropMargin !== undefined && (!Number.isFinite(cropMargin) || cropMargin < 0))
    throw new RangeError('scan cleanup: cropMargin must be finite and nonnegative');
  const selected = resolvePages(options.pages, doc.Pages.length);
  const drops = new Set(resolvePages(options.dropDuplicates ?? [], doc.Pages.length));
  const report = cropMargin !== undefined || drops.size
    ? inspectScans(doc, { dpi: options.dpi, inkTolerance: options.inkTolerance }, selected, drops.size > 0) : undefined;
  const removable = new Set(report?.duplicateGroups.filter(g => g.some(n => !drops.has(n))).flat());
  for (const n of drops) if (!removable.has(n))
    throw new RangeError(`scan cleanup: page ${n} needs a retained visual duplicate in the selection`);
  const kept = selected.filter(n => !drops.has(n));
  if (grid) {
    const count = kept.length * grid.rows * grid.columns;
    if (!Number.isSafeInteger(count) || count > 0xffffffff) throw new RangeError('scan cleanup: too many grid cells');
    doc.loadLimits.enforce('maxObjects', count, 'scan cleanup output pages');
  }
  const bounds = new Map(report?.pages.map(p => [p.page, p.inkBounds]));
  const output: ScanCleanupPage[] = [];
  for (const n of kept) {
    const page = doc.Pages[n - 1];
    const [a, b, c, d] = page.CropBox;
    const box: Rect = [Math.min(a, c), Math.min(b, d), Math.max(a, c), Math.max(b, d)];
    if (!box.every(Number.isFinite) || box[2] <= box[0] || box[3] <= box[1])
      throw new RangeError(`scan cleanup: invalid CropBox on page ${n}`);
    const ink = bounds.get(n);
    if (ink && cropMargin !== undefined) {
      box[0] = Math.max(box[0], ink[0] - cropMargin);
      box[1] = Math.max(box[1], ink[1] - cropMargin);
      box[2] = Math.min(box[2], ink[2] + cropMargin);
      box[3] = Math.min(box[3], ink[3] + cropMargin);
    }
    if (grid) appendCells(output, page, box, grid);
    else output.push({ sourcePage: n, box });
  }
  return output;
}

/** Keep the clip in the content so expanding either box cannot reveal another strip. */
function clipOutputPage(out: Document, page: Page, box: Rect): void {
  page.CropBox = box;
  page.MediaBox = box;
  for (const key of ['BleedBox', 'TrimBox', 'ArtBox']) page.Dict.delete(key);
  clipPageContent(out, page, box);
}

/** Materialize the ordered preview. For grid output the caller supplies a private full-source snapshot. */
export function applyScanPages(source: Document, plan: ScanCleanupPage[]): Document {
  const cells = plan[0].row !== undefined;
  const numbers = plan.map(p => p.sourcePage);
  if (cells) {
    const kept = [...new Set(numbers)].map(n => source.Pages[n - 1]);
    flattenSelectedAnnotations(source, kept);
    for (const page of kept) {
      page.Dict.delete('Annots');
      page.Dict.delete('AA');
    }
    source.catalog().delete('AcroForm');
  }
  const out = source.ExtractPages(numbers, { preserveStructure: !cells });
  for (const [i, entry] of plan.entries()) {
    const page = out.Pages[i];
    if (cells) clipOutputPage(out, page, entry.box);
    else page.CropBox = entry.box;
  }
  return out;
}

/** The source is a private snapshot with its full field tree. Bake each cut page
 *  once before copying it. ExtractPages reconnects the remaining live widgets. */
export function applyPageSlices(source: Document, plan: readonly PageSlice[]): Document {
  // Open accepts a page tree listing the same leaf twice. Give each occurrence
  // its own dictionary before dropping annotations from just one of them.
  if (new Set(source.Pages.map(p => p.Dict)).size < source.Pages.length)
    source = source.ExtractPages(source.Pages.map(p => p.Number));
  const cutPages = plan.filter(p => p.slice === 1).map(p => source.Pages[p.sourcePage - 1]);
  flattenSelectedAnnotations(source, cutPages, 'paintOnly');
  for (const page of cutPages) {
    page.Dict.delete('Annots');
    page.Dict.delete('AA');
  }
  const out = source.ExtractPages(plan.map(p => p.sourcePage), { preserveStructure: false });
  const wholePages: PageOrigin[] = [];
  // Inline source leaves have no object number to map in the structure tree.
  const sourceNumbers = source.IsTagged ? buildPages(source).pageObjNums : undefined;
  for (const [i, entry] of plan.entries()) {
    if (entry.sheet) clipPageContent(out, out.Pages[i], entry.box, entry.sheet.offset);
    else if (entry.slice !== undefined) clipOutputPage(out, out.Pages[i], entry.box);
    else if (sourceNumbers?.[entry.sourcePage - 1]) wholePages.push({
      srcDoc: source, srcPageNum: sourceNumbers[entry.sourcePage - 1], newPageNum: out.pageRef(i + 1).num,
    });
  }
  if (wholePages.length) preserveStructure(out, wholePages);
  return out;
}
