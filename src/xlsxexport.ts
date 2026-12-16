import type { OperationControlOptions } from './checkpoint.js';
import type { Document } from './document.js';
import type { OperationContext, OperationSteps } from './operation.js';
import { pageWorkbookSteps } from './xlsxpages.js';
import { resolvePages } from './pagerange.js';
import type { Table, TableCell, TableExtractOptions } from './tablemodel.js';
import type { StructElement } from './struct.js';
import { taggedTableSlices } from './tablestruct.js';
import type { PdfDict } from './types.js';
import { groupTables, repeatsHeader, type TablePart, type TableStitchOptions } from './tablestitch.js';
import { address, writeXlsx, type XlsxCell, type XlsxMerge, type XlsxSheet } from './xlsxpackage.js';
import { inferXlsxValue } from './xlsxvalue.js';
import type { XlsxPicture } from './xlsxdrawing.js';
import { tableGrid } from './xlsxtablegrid.js';
import { tablePresentation } from './xlsxtablepresentation.js';

/** Omitted table structure, formatting or picture, or an empty table selection.
 * Source locations are one-based, before header removal or stacking.
 * Table numbers here are local to the source page; row and column are local
 * to the original table, including a nested table's own grid. */
export interface XlsxSkipped {
  kind: 'summary' | 'row-section' | 'header-metadata' | 'cell-style' | 'repeated-header' | 'no-tables'
    | 'unsupported-image' | 'image-limit';
  /** Destination worksheet when available. */
  sheetName?: string;
  /** Physical source page, starting at 1. */
  pageNumber?: number;
  /** Top-level table on that page, independent of logical table selection. */
  tableNumber?: number;
  /** Row in the original table before stitching and stacking. */
  row?: number;
  /** Column in the original table, local to the nested grid when applicable. */
  column?: number;
}

/** Options shared by {@link Document.ToXlsx} and {@link Document.ToXlsxAsync}.
 *  Select pages first. In table mode, adjacent continuations are stitched by
 *  default before logical tables are numbered. */
export interface XlsxExportOptions extends TableExtractOptions, TableStitchOptions, OperationControlOptions {
  /** Default 'tables' exports logical tables. 'pages' places literal text and
   *  supported pictures on one sheet per selected page. Page mode rejects
   *  table selection, stitching, region and structure options. Leave
   *  inferTypes, presentation and stackTables disabled in page mode. */
  mode?: 'tables' | 'pages';
  /** Table mode only, default false. Infer plain numbers, Booleans, percentages
   *  and real YYYY-MM-DD dates from 1900 onward. Leading-zero identifiers,
   *  ambiguous dates and formula-like text remain literal. */
  inferTypes?: boolean;
  /** Table mode only, default false. Recover fills, alignment, emphasis,
   *  dimensions and cell pictures where possible. Independent of value inference. */
  presentation?: boolean;
  /** Table mode only, default false. Place selected tables and nested tables
   *  on one Tables worksheet with a blank row between them. Merged ranges
   *  and picture anchors follow the offset of each table. */
  stackTables?: boolean;
  /** Pixel ceiling per image or mask in page mode or table presentation.
   *  Default 8 MiPixels. Zero omits pictures. Document load limits still apply. */
  maxImagePixels?: number;
  /** Total bytes of distinct encoded pictures for the workbook. Default
   *  32 MiB. Repeated placements share media. Zero omits pictures. */
  maxImageBytes?: number;
  /** One-based page numbers or a range such as "1-3,5". Both modes
   *  use unique pages in document order. Gaps break table continuations. */
  pages?: number[] | string;
  /** One-based top-level groups after page filtering and stitching. Each
   *  includes its nested tables. Selection retains document order, ignores
   *  duplicates and throws RangeError for an out-of-range number. */
  tables?: readonly number[];
  /** Report omissions at source locations. An empty table selection produces
   *  a blank Tables sheet and one `no-tables` diagnostic. An empty page
   *  selection in page mode produces a blank Pages sheet without that event. */
  onSkipped?: (item: XlsxSkipped) => void;
}

function selectedTables(numbers: readonly number[] | undefined, count: number): Set<number> | undefined {
  if (!numbers) return undefined;
  const selected = new Set(numbers);
  for (const number of selected) {
    if (!Number.isInteger(number) || number < 1 || number > count) {
      throw new RangeError(`Table number ${number} out of range (1..${count})`);
    }
  }
  return selected;
}

interface SheetJob { parts: TablePart[]; parent?: string }

interface TableSheet extends XlsxSheet {
  rows: XlsxCell[][];
  merges: XlsxMerge[];
  pictures: XlsxPicture[];
}

function appendTable(
  sheet: TableSheet, parts: TablePart[], id: string, { inferTypes, onSkipped }: XlsxExportOptions,
  recover: ReturnType<typeof tablePresentation> | undefined,
  taggedSpans?: ReturnType<typeof taggedTableSlices>['spans'],
): SheetJob[] {
  const { rows, merges, name } = sheet;
  const children: SheetJob[] = [];
  const tableMerges: XlsxMerge[] = [];
  const spanAnchors = new Map<PdfDict, XlsxMerge>();
  let offset = rows.length ? rows.length + 1 : 0;
  for (const part of parts) {
    const { table } = part;
    const appearance = recover?.(part.page, table);
    const source = { sheetName: name, pageNumber: part.page + 1, tableNumber: part.index + 1 };
    if (table.summary) onSkipped?.({ kind: 'summary', ...source });
    const first = table.rows[0];
    // Drop text-only repeats. A nested table, vertical merge or picture owns
    // content beyond the header text and needs its own destination row.
    const drop = part !== parts[0] && repeatsHeader(parts[0].table.rows[0], first)
      && first.cells.every(c => c.row === 0 && c.rowSpan === 1 && !c.tables?.length
        && !taggedSpans?.has(c) && !appearance?.get(c)?.pictures?.length && !appearance?.get(c)?.skipped?.length);
    if (drop) onSkipped?.({ kind: 'repeated-header', ...source, row: 1 });
    const base = offset - Number(drop);
    let height = table.rowCount;
    for (const [i, row] of table.rows.entries()) {
      if (i === 0 && drop) continue;
      if (row.section) onSkipped?.({ kind: 'row-section', ...source, row: (row.cells[0]?.row ?? i) + 1 });
      for (const cell of row.cells) {
        const r = base + cell.row;
        const span = taggedSpans?.get(cell);
        const previous = span?.continuation && spanAnchors.get(span.owner);
        if (previous && previous.row + previous.rowSpan === r && previous.column === cell.col) {
          // The original tagged cell already owns the text, pictures and
          // style. Extend its range without writing a cell under the merge.
          previous.rowSpan += cell.rowSpan;
          continue;
        }
        const info = appearance?.get(cell);
        const value = inferTypes ? inferXlsxValue(cell.text) : cell.text;
        (rows[r] ??= [])[cell.col] = info?.presentation
          ? { ...(typeof value === 'object' ? value : { value }), presentation: info.presentation } : value;
        for (const picture of info?.pictures ?? []) {
          sheet.pictures.push({ ...picture, cell: { row: r, column: cell.col } });
        }
        for (const kind of info?.skipped ?? []) onSkipped?.({ kind, ...source, row: cell.row + 1, column: cell.col + 1 });
        if (cell.rowSpan > 1 || cell.colSpan > 1 || span) {
          const merge = { row: r, column: cell.col, rowSpan: cell.rowSpan, columnSpan: cell.colSpan };
          tableMerges.push(merge);
          if (span) spanAnchors.set(span.owner, merge);
          height = Math.max(height, cell.row + cell.rowSpan);
        }
        if (cell.isHeader || cell.scope || cell.id || cell.headers?.length) {
          onSkipped?.({ kind: 'header-metadata', ...source, row: cell.row + 1, column: cell.col + 1 });
        }
        const omittedBorders = info?.omittedBorders || (cell.borders && (!recover || Object.keys(cell.borders).length > 0));
        if (omittedBorders || (cell.shading && !info?.presentation?.fill)) {
          onSkipped?.({ kind: 'cell-style', ...source, row: cell.row + 1, column: cell.col + 1 });
        }
        for (const child of cell.tables ?? []) {
          children.push({ parts: [{ ...part, table: child }], parent: id + '!' + address(r, cell.col) });
        }
      }
    }
    offset = base + height;
    if (offset > 1048576 || table.colCount > 16384) throw new RangeError('Table exceeds XLSX worksheet dimensions');
    if (appearance) {
      const { columnWidths, rowHeights } = tableGrid(table, height, appearance);
      const grid = sheet.grid ??= { columnWidths: [], rowHeights: [] };
      // Excel has one width per column, including when several tables share it.
      columnWidths.forEach((w, c) => { grid.columnWidths[c] = Math.max(grid.columnWidths[c] ?? 0, w); });
      for (let r = Number(drop); r < height; r++) {
        grid.rowHeights[base + r] = rowHeights[r];
        rows[base + r] ??= []; // explicit heights also apply to fully merged rows
      }
    }
    rows.length = offset;
  }
  for (const merge of tableMerges) if (merge.rowSpan > 1 || merge.columnSpan > 1) merges.push(merge);
  return children;
}

/** Shared generator for both public entry points. Packing a ZIP is synchronous;
 * page detection and individual sheets are cooperative work units. */
export function* xlsxSteps(doc: Document, opts: XlsxExportOptions, context: OperationContext): OperationSteps<Uint8Array> {
  const { onSkipped } = opts;
  for (const key of ['inferTypes', 'presentation', 'stackTables'] as const) {
    if (opts[key] !== undefined && typeof opts[key] !== 'boolean') throw new TypeError(key + ' must be a boolean');
  }
  if (onSkipped !== undefined && typeof onSkipped !== 'function') throw new TypeError('onSkipped must be a function');
  if (opts.mode === 'pages') {
    if (opts.presentation || opts.stackTables || opts.inferTypes || opts.tables !== undefined ||
        opts.stitch !== undefined || opts.region !== undefined || opts.structure !== undefined) {
      throw new TypeError('Table selection and extraction options require XLSX tables mode');
    }
    return yield* pageWorkbookSteps(doc, opts, context);
  }
  if (opts.mode !== undefined && opts.mode !== 'tables') throw new TypeError('Unknown XLSX export mode');
  const pages = doc.Pages;
  const selected = resolvePages(opts.pages, pages.length);
  // Keep slots for unselected pages: two selected pages separated by a gap
  // must never be presented to the continuation matcher as adjacent.
  const perPage = pages.map((): Table[] => []);
  const sources = opts.presentation ? new WeakMap<TableCell, StructElement>() : undefined;
  const tagged = opts.structure !== 'off' && doc.GetStructTree() ? taggedTableSlices(doc, sources) : undefined;
  for (const [index, number] of selected.entries()) {
    const page = pages[number - 1];
    const slices = tagged?.onPage(page, opts.region);
    perPage[number - 1] = slices?.length ? slices : page.GetTables(tagged ? { ...opts, structure: 'off' } : opts);
    yield context.progress('pages', index + 1, selected.length, number);
  }
  const groups = groupTables(perPage, opts, tagged ? t => tagged.identities.get(t) : undefined);
  const filter = selectedTables(opts.tables, groups.length);
  const jobs: SheetJob[] = groups.flatMap((parts, i) => !filter || filter.has(i + 1) ? [{ parts }] : []).reverse();
  const sheets: TableSheet[] = [];
  const recover = sources ? tablePresentation(doc, opts, sources) : undefined;
  let completed = 0;
  while (jobs.length) {
    const { parts, parent } = jobs.pop()!;
    const id = 'T' + (completed + 1);
    let target = opts.stackTables ? sheets[0] : undefined;
    if (!target) {
      const name = opts.stackTables ? 'Tables' : parent ? `${id} (${parent})` : id;
      target = { name, rows: [], merges: [], pictures: [] };
      sheets.push(target);
    }
    const children = appendTable(target, parts, id, opts, recover, tagged?.spans);
    for (let i = children.length - 1; i >= 0; i--) jobs.push(children[i]);
    yield context.progress(opts.stackTables ? 'tables' : 'sheets', ++completed);
  }
  if (!sheets.length) {
    onSkipped?.({ kind: 'no-tables' });
    sheets.push({ name: 'Tables', rows: [], merges: [], pictures: [] });
  }
  return writeXlsx(sheets);
}
