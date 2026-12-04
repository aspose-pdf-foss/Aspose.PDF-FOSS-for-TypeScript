import { PdfParseError } from './errors.js';
import type { LoadLimits } from './loadlimits.js';
import { createTable, type CellBuilder, type CellTextOptions } from './tableauthor.js';
import { buildSpanGrid } from './tablespan.js';
import { coverageOf } from './textcoverage.js';
import { address } from './xlsxpackage.js';
import type { SheetPicture } from './xlsxpictures.js';
import type { Workbook, WorkbookCell, Worksheet } from './xlsxread.js';
import { formatXlsxValue } from './xlsxstyles.js';

/** Prefix sums include the right/bottom boundary at index sizes.length. */
export function boundaries(sizes: readonly number[]): number[] {
  const out = [0];
  for (const size of sizes) out.push(out[out.length - 1] + size);
  return out;
}

/** Worksheet indices include hidden tracks; the table uses visible tracks only. */
function visibleTracks(sizes: number[]) {
  const index = [0], visible: number[] = [];
  for (const size of sizes) {
    if (size > 0) visible.push(size);
    index.push(visible.length);
  }
  return { index, visible };
}

function usedGrid(sheet: Worksheet) {
  let rows = 0, cols = 0;
  for (const cell of sheet.cells) {
    rows = Math.max(rows, cell.row + 1);
    cols = Math.max(cols, cell.column + 1);
  }
  for (const merge of sheet.merges) {
    rows = Math.max(rows, merge.row + merge.rowSpan);
    cols = Math.max(cols, merge.column + merge.columnSpan);
  }
  for (const pic of sheet.pictures) {
    // Only the boundaries BEFORE a marker are needed. Picture extents can
    // continue beyond the last populated cell without synthesizing cells.
    rows = Math.max(rows, pic.from.row, pic.to?.row ?? 0);
    cols = Math.max(cols, pic.from.column, pic.to?.column ?? 0);
  }
  return { rows, cols };
}

export interface PictureRect { x: number; y: number; w: number; h: number; bytes: Uint8Array }

export interface WorksheetField {
  /** Original A1 address. The indices and spans below count only visible tracks. */
  address: string;
  row: number;
  column: number;
  rowSpan: number;
  colSpan: number;
  value: string;
  readOnly: boolean;
  wrapText?: boolean;
  style: CellTextOptions;
}

function pictureRect(pic: SheetPicture, x: number[], y: number[], colIndex: number[], rowIndex: number[]): PictureRect {
  const left = x[colIndex[pic.from.column]] + pic.from.dx;
  const top = y[rowIndex[pic.from.row]] + pic.from.dy;
  const w = pic.to ? x[colIndex[pic.to.column]] + pic.to.dx - left : pic.width!;
  const h = pic.to ? y[rowIndex[pic.to.row]] + pic.to.dy - top : pic.height!;
  return { x: left, y: top, w, h, bytes: pic.bytes };
}

/** Build the authored table and resolve drawing anchors against its measured
 * tracks. Charge the used rectangle BEFORE any range expands into slots. */
export function layoutSheet(book: Workbook, sheet: Worksheet, limits: LoadLimits, budget: { slots: number }, interactiveForms = false) {
  const { rows, cols } = usedGrid(sheet);
  budget.slots += Math.max(rows * cols, rows, cols);
  limits.enforce('maxContainerItems', budget.slots, 'XLSX layout grid');
  const colSizes = Array<number>(cols).fill(sheet.defaultColumnWidth * 5.25);
  const columnStyles = new Array<number | undefined>(cols);
  // Seven pixels per character at 96 dpi, the inverse of the XLSX page exporter.
  let coveredColumns = 0;
  for (const { first, last, width, style } of sheet.columns) {
    if (first >= cols) continue;
    const end = Math.min(cols, last + 1);
    coveredColumns += end - first;
    limits.enforce('maxContainerItems', coveredColumns, 'XLSX column definitions');
    colSizes.fill(width * 5.25, first, end);
    columnStyles.fill(style, first, end);
  }
  const columns = visibleTracks(colSizes);
  const tracks = visibleTracks(Array.from({ length: rows }, (_, r) => sheet.rowHeights.get(r) ?? sheet.defaultRowHeight));
  const n = columns.visible.length;
  const cells = new Map<number, WorkbookCell>();
  for (const cell of sheet.cells) {
    const c = columns.index[cell.column], r = tracks.index[cell.row];
    if (columns.index[cell.column + 1] > c && tracks.index[cell.row + 1] > r) cells.set(r * n + c, cell);
  }
  const covered = new Uint8Array(sheet.merges.length ? n * tracks.visible.length : 0);
  const spans = new Map<number, { colSpan: number; rowSpan: number }>();
  const hiddenMergeAnchors = new Set<number>();
  for (const merge of sheet.merges) {
    const c0 = columns.index[merge.column], r0 = tracks.index[merge.row];
    const c1 = columns.index[merge.column + merge.columnSpan], r1 = tracks.index[merge.row + merge.rowSpan];
    if (c0 === c1 || r0 === r1) continue;
    for (let r = r0; r < r1; r++) for (let c = c0; c < c1; c++) {
      const key = r * n + c;
      if (covered[key]) throw new PdfParseError(`XLSX: overlapping merges in ${sheet.name}`);
      covered[key] = 1;
    }
    const key = r0 * n + c0;
    spans.set(key, { rowSpan: r1 - r0, colSpan: c1 - c0 });
    // A covered cell may occupy the projected top-left slot when the true
    // anchor is hidden. It must not acquire a field at that location.
    if (interactiveForms && (columns.index[merge.column + 1] === c0 || tracks.index[merge.row + 1] === r0))
      hiddenMergeAnchors.add(key);
  }
  const table = createTable({ font: 'Helvetica', fontSize: 10, padding: 0, valign: 'bottom' });
  const wrappedCells = new Set<CellBuilder>();
  const fields: WorksheetField[] = [];
  const rowHeights = tracks.visible;
  for (let r = 0; r < rowHeights.length; r++) {
    const row = table.addRow();
    for (let c = 0; c < n; c++) {
      const key = r * n + c;
      const span = spans.get(key);
      if (!span && covered[key]) continue;
      const cell = cells.get(key);
      if (!cell && !span) {
        // Keep only gaps that position a later real cell. An empty row still
        // contributes its declared height but needs no painted text block.
        let next = c + 1;
        while (next < n && !cells.has(r * n + next) && !covered[r * n + next]) next++;
        if (next < n) row.addCell('', { colSpan: next - c });
        c = next - 1;
        continue;
      }
      const styleId = cell && (cell.style ?? columnStyles[cell.column]);
      const style = book.styles[styleId ?? 0];
      const value = cell?.value ?? null;
      const text = formatXlsxValue(value, style, book.date1904);
      const reason = styleId !== undefined && !style ? 'unknown-cell-style'
        : coverageOf(text, style?.text.font ?? 'Helvetica', false) ? 'undrawable-text' : undefined;
      if (cell && reason) book.issues.push({ sheet: sheet.name, address: address(cell.row, cell.column), reason });
      const authored = row.addCell(text, { align: typeof value === 'number' ? 'right' : 'left', ...style?.text, ...span });
      if (interactiveForms && cell && !hiddenMergeAnchors.has(key)) {
        const readOnly = cell.formula !== undefined;
        if (typeof value === 'number' || (readOnly && (value !== null || cell.uncached))) {
          fields.push({ address: address(cell.row, cell.column), row: r, column: c,
            rowSpan: authored.rowSpan, colSpan: authored.colSpan, value: text, readOnly,
            wrapText: style?.wrapText, style: authored.options });
          authored.text = '';
        }
      }
      if (style?.wrapText) wrappedCells.add(authored);
    }
  }
  const widths = columns.visible;
  const grid = buildSpanGrid(table.rows.map(row => row.cells), 0);
  const x = boundaries(widths), y = boundaries(rowHeights);
  const pictures: PictureRect[] = [];
  for (const pic of sheet.pictures) {
    const rect = pictureRect(pic, x, y, columns.index, tracks.index);
    if (rect.w > 0 && rect.h > 0) pictures.push(rect);
    else book.issues.push({ sheet: sheet.name, reason: 'empty-picture-rectangle' });
  }
  return { table, widths, x, y, grid, rowHeights, pictures, wrappedCells, fields };
}
