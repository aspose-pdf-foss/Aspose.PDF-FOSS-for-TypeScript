import type { Page } from './page.js';
import { SNAP } from './table.js';
import type { Table, TableCell, TableExtractOptions } from './tablemodel.js';

/** Match by logical coordinates and require every known tagged box to fit its
 * corresponding ruled cell. Empty cells can inherit the grid once a sibling
 * locates the table. An entirely unlocated table cannot claim any drawing. */
function matchCells(tagged: Table, ruled: Table): Map<TableCell, TableCell> | undefined {
  if (tagged.rowCount !== ruled.rowCount || tagged.colCount !== ruled.colCount ||
      tagged.rows.length !== ruled.rows.length) return;
  const cells = new Map<TableCell, TableCell>();
  let located = false;
  for (const [r, row] of tagged.rows.entries()) {
    const detected = ruled.rows[r].cells;
    if (row.cells.length !== detected.length) return;
    for (const [c, cell] of row.cells.entries()) {
      const peer = detected[c];
      if (cell.col !== peer.col || cell.row !== peer.row || cell.colSpan !== peer.colSpan ||
          cell.rowSpan !== peer.rowSpan || cell.tables?.length !== peer.tables?.length) return;
      const [x, y, right, top] = cell.quad;
      if (right > x && top > y) {
        const [l, b, u, v] = peer.quad;
        if (x < l - SNAP || y < b - SNAP || right > u + SNAP || top > v + SNAP) return;
        located = true;
      }
      cells.set(cell, peer);
    }
  }
  return located ? cells : undefined;
}

/** The structure extractor supplies semantic rows and spans. Consult the
 * drawn grid only for tagged tables without declared layout boxes. */
export function ruledTableMatcher(options: TableExtractOptions) {
  const cache = new Map<Page, Table[]>();
  return (page: Page, tagged: Table): Map<TableCell, TableCell> => {
    if (tagged.rowCount < 2 && tagged.colCount < 2) return new Map();
    let candidates = cache.get(page);
    if (!candidates) {
      const grids: Table[] = [];
      function collect(table: Table): void {
        // Tagged boxes are in page space. Rotated geometry has a different frame.
        if (table.angle) return;
        if (table.rows.some(row => row.cells.some(cell => {
          const b = cell.borders;
          return b && (b.left || b.right) && (b.top || b.bottom);
        }))) grids.push(table);
        for (const row of table.rows) for (const cell of row.cells)
          for (const nested of cell.tables ?? []) collect(nested);
      }
      // Region selection already chose the tagged table by its center. Its
      // outer rules can extend beyond that region.
      for (const table of page.GetTables({ includeHidden: options.includeHidden, structure: 'off' })) collect(table);
      cache.set(page, grids);
      candidates = grids;
    }
    let match: Map<TableCell, TableCell> | undefined;
    for (const candidate of candidates) {
      const cells = matchCells(tagged, candidate);
      if (!cells) continue;
      if (match) return new Map(); // More than one grid fits the tagged content.
      match = cells;
    }
    return match ?? new Map();
  };
}
