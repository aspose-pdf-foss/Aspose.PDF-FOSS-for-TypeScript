import type { Page } from './page.js';
import type { Annotation } from './annotation.js';
import type { StructElement } from './struct.js';
import type { Table, TableRow } from './tablemodel.js';
import { repeatsHeader, signatureMatch, STITCH_TOL } from './tablestitch.js';
import { extractFragments } from './text.js';
import { centroid, contains } from './tablegrid.js';

/** Only the last layout item on the immediately preceding page is eligible.
 * Keep the original header even across a page that did not reprint it. */
export interface TableTail {
  table: Table;
  owner: StructElement;
  header: TableRow;
  headerPage: Page;
}

export function tableTail(page: Page, table: Table, owner: StructElement, previous?: TableTail): TableTail | undefined {
  const [, bottom, , top] = page.CropBox;
  if (page.Rotate || table.angle || table.colCount < 2 || table.quad[1] > bottom + (top - bottom) / 3) return;
  if (!previous && table.rowCount < 2) return;
  return { table, owner, header: previous?.header ?? table.rows[0], headerPage: previous?.headerPage ?? page };
}

/** Whitespace cuts move with the widest text in the column. When every
 * label repeats, compare the ink starts instead. Never relax a ruled grid. */
function alignedLabels(page: Page, first: TableRow, tail: TableTail): boolean {
  const plain = (row: TableRow) => row.cells.every(c => c.borders && !Object.keys(c.borders).length
    && !c.shading && c.colSpan === 1 && c.text.trim());
  if (!plain(first) || !plain(tail.header)) return false;
  const starts = (page: Page, row: TableRow) => {
    const labels = extractFragments(page.Document, page).filter(f => contains(row.quad, ...centroid(f.quad)));
    return row.cells.map(c => labels.reduce((x, f) =>
      contains(c.quad, ...centroid(f.quad)) ? Math.min(x, f.quad[0]) : x, Infinity));
  };
  const original = starts(tail.headerPage, tail.header);
  return starts(page, first).every((x, i) => Math.abs(x - original[i]) <= STITCH_TOL);
}

/** A different first row is ambiguous. Require a numeric data column in
 * the same position on both sides of the break, with a nonnumeric label.
 * A fresh set of column titles must start its own table. */
function followsData(tail: TableTail, first: TableRow): boolean {
  const last = tail.table.rows.at(-1)!;
  if (first.cells.length !== tail.table.colCount || last.cells.length !== first.cells.length) return false;
  const numeric = (text: string) => /^[+-]?\d+(?:[.,]\d+)*%?$/.test(text.trim());
  let evidence = false;
  for (const [i, cell] of first.cells.entries()) {
    const data = numeric(cell.text);
    if (data !== numeric(last.cells[i].text)) return false;
    const label = tail.header.cells.find(c => c.col === cell.col);
    if (data && label && /\p{L}/u.test(label.text)) evidence = true;
  }
  return evidence;
}

export type Continuation = 'repeat' | 'linked' | 'data';

/** Alignment alone is insufficient for authoring a shared structure node. */
export function continuation(page: Page, table: Table, tail: TableTail, annotations: Annotation[]): Continuation | undefined {
  const [, bottom, , top] = page.CropBox;
  if (page.Rotate || table.angle || table.quad[3] < top - (top - bottom) / 3
    || table.colCount !== tail.table.colCount) return;
  const first = table.rows[0];
  const aligned = signatureMatch(tail.table, table);
  if (!repeatsHeader(tail.header, first)) return aligned && followsData(tail, first) ? 'data' : undefined;
  if (table.rowCount < 2 || !first.cells.some(c => c.text.trim())) return;
  if (!aligned && !alignedLabels(page, first, tail)) return;
  // A nested grid or a vertical span can own more than the apparent
  // duplicate text. Never discard such a row on the strength of a label.
  if (first.cells.some((c, i) => {
    const h = tail.header.cells[i];
    return c.col !== h.col || c.colSpan !== h.colSpan || c.rowSpan !== 1 || h.rowSpan !== 1
      || c.tables?.length || h.tables?.length;
  })) return;
  // Keep the text of an interactive header available as an annotation
  // anchor on this page, even though its labels repeat.
  const [left, low, right, high] = first.quad;
  for (const annotation of annotations) {
    const r = annotation.Rect;
    if (r && r[0] < right && r[2] > left && r[1] < high && r[3] > low) return 'linked';
  }
  return 'repeat';
}
