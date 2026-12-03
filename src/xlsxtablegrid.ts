import type { Rect, Table, TableCell } from './tablemodel.js';

/** Split a span evenly when no cell in the table reveals its internal edges.
 * Tagged cells sometimes carry only a text box or no box at all. */
function sizes(edges: (number | undefined)[], fallback: number): number[] {
  const result = Array<number>(edges.length - 1).fill(fallback);
  let first = edges.findIndex(edge => edge !== undefined);
  if (first < 0) return result;
  for (let end = first + 1; end < edges.length; end++) {
    const edge = edges[end];
    if (edge === undefined) continue;
    const size = (edge - edges[first]!) / (end - first);
    if (Number.isFinite(size) && size > 0) result.fill(size, first, end);
    first = end;
  }
  return result;
}

/** In the table's upright frame X increases to the right and PDF Y increases
 * upwards. Both worksheet axes start at the top-left cell. */
export function tableGrid(table: Table, height: number, appearance: ReadonlyMap<TableCell, { bounds?: Rect; unit?: number }>) {
  const x = new Array<number | undefined>(table.colCount + 1);
  const y = new Array<number | undefined>(height + 1);
  const minWidths = Array<number>(table.colCount).fill(0);
  const minHeights = Array<number>(height).fill(0);
  for (const row of table.rows) for (const cell of row.cells) {
    const info = appearance.get(cell);
    const [left, bottom, right, top] = info?.bounds ?? cell.quad;
    const unit = info?.unit ?? 1;
    if (right > left) {
      x[cell.col] ??= (left - table.quad[0]) * unit;
      x[cell.col + cell.colSpan] ??= (right - table.quad[0]) * unit;
      if (cell.colSpan === 1) minWidths[cell.col] = Math.max(minWidths[cell.col], (right - left) * unit);
    }
    if (top > bottom) {
      y[cell.row] ??= (table.quad[3] - top) * unit;
      y[cell.row + cell.rowSpan] ??= (table.quad[3] - bottom) * unit;
      if (cell.rowSpan === 1) minHeights[cell.row] = Math.max(minHeights[cell.row], (top - bottom) * unit);
    }
  }
  // The page-sheet writer also uses seven 96-dpi pixels per digit unit.
  return {
    columnWidths: sizes(x, 48).map((w, c) => {
      const units = Math.round(Math.max(w, minWidths[c]) / 5.25 * 256) / 256;
      return Math.min(255, Math.max(1 / 256, units));
    }),
    rowHeights: sizes(y, 15).map((h, r) => Math.min(409.5, Math.max(h, minHeights[r]))),
  };
}
