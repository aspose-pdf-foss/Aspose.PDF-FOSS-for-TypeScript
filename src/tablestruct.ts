import type { Document } from './document.js';
import type { Page } from './page.js';
import { structOnPage, type StructElement } from './struct.js';
import { Table } from './tablemodel.js';
import { bindTaggedTable } from './taggedtableedit.js';
import { FigureContent, figurePage } from './figurecontent.js';
import type { PdfDict } from './types.js';
import type { Rect, TableCell, TableRow, TableExtractOptions } from './tablemodel.js';

const ZERO: Rect = [0, 0, 0, 0];

const unionRect = (rects: Rect[]): Rect => {
  const nz = rects.filter((r) => r[2] > r[0] || r[3] > r[1]);
  if (!nz.length) return ZERO;
  return [
    Math.min(...nz.map((r) => r[0])), Math.min(...nz.map((r) => r[1])),
    Math.max(...nz.map((r) => r[2])), Math.max(...nz.map((r) => r[3])),
  ];
};

const centroid = (q: Rect): [number, number] => [(q[0] + q[2]) / 2, (q[1] + q[3]) / 2];
const contains = (q: Rect, x: number, y: number): boolean => x >= q[0] && x <= q[2] && y >= q[1] && y <= q[3];

/** Collect only top-level Table elements — a table found inside another table's
 *  cells is attached to that cell by buildTable, not returned at top level. */
function findTables(elems: StructElement[], out: StructElement[]): void {
  for (const e of elems) {
    if (e.StandardType === 'Table') out.push(e);
    else findTables(e.Children, out);
  }
}

/** The nearest-enclosed Table elements inside `elem`: descend through non-Table
 *  descendants, stop at and collect the first Table on each branch. */
function collectNested(elem: StructElement, out: StructElement[]): void {
  for (const child of elem.Children) {
    if (child.StandardType === 'Table') out.push(child);
    else collectNested(child, out);
  }
}

interface RawRow { row: StructElement; section?: 'head' | 'body' | 'foot'; }
type SpanSources = WeakMap<TableCell, { owner: PdfDict; continuation: boolean }>;

/** Flatten a Table's children into ordered rows with their section label. */
function tableRows(table: StructElement): RawRow[] {
  const out: RawRow[] = [];
  const section = (child: StructElement, sec: 'head' | 'body' | 'foot') => {
    for (const tr of child.Children) if (tr.StandardType === 'TR') out.push({ row: tr, section: sec });
  };
  for (const child of table.Children) {
    const t = child.StandardType;
    if (t === 'TR') out.push({ row: child });
    else if (t === 'THead') section(child, 'head');
    else if (t === 'TBody') section(child, 'body');
    else if (t === 'TFoot') section(child, 'foot');
  }
  return out;
}

/** The page-space quad for a cell: /BBox layout attribute, else glyph union. */
function cellQuad(cell: StructElement, page: Page): Rect {
  const bbox = cell.LayoutAttributes?.bbox;
  if (bbox) return bbox;
  return cell.GetBBox(page) ?? ZERO;
}

/** Build one Table from a Table structure element. */
function buildTable(table: StructElement, page: Page, only?: Page,
  cellElements?: WeakMap<TableCell, StructElement>,
  slice?: { pagesOf: (element: StructElement) => Set<Page>; content: FigureContent; spans: SpanSources },
): Table | undefined {
  const allRows = tableRows(table);
  const rawRows = only && !slice ? allRows.filter(({ row }) => structOnPage(row, only)) : allRows;
  // Assign columns in the complete grid before projecting it. A vertical
  // merge anchored on another page still occupies columns on this page.
  const positions = [0];
  const rows: TableRow[] = [];
  for (const { row, section } of rawRows) {
    if (!slice || slice.pagesOf(row).has(page)) rows.push({ cells: [], quad: ZERO, section });
    positions.push(rows.length);
  }
  if (!rows.length) return undefined;

  // HTML-style occupancy: occupied[r] is a set of taken column indices.
  const occupied: Set<number>[] = rawRows.map(() => new Set<number>());
  let colCount = 0;

  rawRows.forEach((rr, r) => {
    let c = 0;
    for (const cellElem of rr.row.Children) {
      const st = cellElem.StandardType;
      if (st !== 'TD' && st !== 'TH') continue;
      while (occupied[r].has(c)) c++;
      const attrs = cellElem.TableAttributes;
      const sourceSpan = Math.max(1, attrs?.rowSpan ?? 1);
      const colSpan = Math.max(1, attrs?.colSpan ?? 1);
      const end = Math.min(r + sourceSpan, rawRows.length);
      for (let dr = 0; dr < end - r; dr++)
        for (let dc = 0; dc < colSpan; dc++)
          occupied[r + dr].add(c + dc);
      const column = c;
      c += colSpan;
      const first = positions[r];
      const rowSpan = slice ? positions[end] - first : sourceSpan;
      if (!rowSpan) continue;
      colCount = Math.max(colCount, c);
      const cellPages = slice?.pagesOf(cellElem);
      if (first === positions[r + 1] || (cellPages?.size && !cellPages.has(page))) {
        if (sourceSpan > 1 || colSpan > 1) {
          const blank = { row: first, col: column, rowSpan, colSpan, quad: ZERO, text: '' };
          rows[first].cells.push(blank);
          if (sourceSpan > 1) slice?.spans.set(blank, { owner: cellElem.Dict, continuation: true });
        }
        continue;
      }
      const cell: TableCell = {
        row: first, col: column, rowSpan, colSpan,
        quad: slice && cellPages!.size > 1
          ? slice.content.extentsOf(cellElem).get(page) ?? ZERO : cellQuad(cellElem, only ?? cellElem.Page ?? page),
        text: cellElem.textForPage(only, e => {
          const type = e.StandardType;
          // Reading-order records carry the caption on its figure.
          return type === 'Table' || (!!cellElements && !slice && type === 'Caption' && e.Parent?.StandardType === 'Figure');
        }),
      };
      cellElements?.set(cell, cellElem);
      if (sourceSpan > 1) slice?.spans.set(cell, { owner: cellElem.Dict, continuation: false });
      if (st === 'TH') cell.isHeader = true;
      if (attrs?.scope) cell.scope = attrs.scope;
      const id = cellElem.ID;
      if (id) cell.id = id;
      if (attrs?.headers && attrs.headers.length) cell.headers = attrs.headers;
      const nested: StructElement[] = [];
      collectNested(cellElem, nested);
      if (nested.length) {
        const childTables = nested
          .map((n) => buildTable(n, page, only, cellElements, slice))
          .filter((t): t is Table => t !== undefined);
        if (childTables.length) cell.tables = childTables;
      }
      rows[first].cells.push(cell);
    }
  });
  for (const row of rows) row.quad = unionRect(row.cells.map(cell => cell.quad));
  const quad = unionRect(rows.map((x) => x.quad));
  const summary = table.TableAttributes?.summary;
  return new Table(quad, rows.length, colCount, rows, summary);
}

/** First resolvable cell page in row order, then the table's own or
 *  inherited page. A cell's Page does not search child paragraphs or
 *  spans for page references (g8b6). */
function primaryPage(table: StructElement): Page | undefined {
  for (const { row } of tableRows(table))
    for (const cell of row.Children) {
      if (cell.StandardType !== 'TD' && cell.StandardType !== 'TH') continue;
      const p = cell.Page;
      if (p) return p;
    }
  return table.Page;
}

/** Build directly from a tagged Table. Without an explicit page filter,
 *  prefer the first cell with a resolvable page, then the table's own or
 *  inherited page. With a cell map, a content item on this element or
 *  a descendant can also supply the page.
 *  An unresolved page or no matching rows yields undefined.
 *
 *  AutoTag can put the only page references on cells. Matching by the
 *  table's Page or by position in a page list can drop or mispair tables. */
export function tableFromStruct(elem: StructElement, only?: Page,
  cellElements?: WeakMap<TableCell, StructElement>,
): Table | undefined {
  const page = only ?? primaryPage(elem) ?? (cellElements ? figurePage(elem) : undefined);
  if (!page) return undefined;
  const t = buildTable(elem, page, only, cellElements);
  return t && t.rows.length ? t : undefined;
}

/** Return the outer tagged tables whose primary page matches this page.
 *  A region selects by the outer table's center. Follow cell.tables
 *  for child grids. Returns [] without falling back to geometry. */
export function extractTaggedTables(doc: Document, page: Page, options: TableExtractOptions = {}): Table[] {
  const root = doc.GetStructTree();
  if (!root) return [];
  const tables: StructElement[] = [];
  findTables(root.Children, tables);
  const out: Table[] = [];
  for (const te of tables) {
    if (primaryPage(te)?.Number !== page.Number) continue;
    const t = buildTable(te, page);
    if (!t || !t.rows.length) continue;
    if (options.region && !contains(options.region, ...centroid(t.quad))) continue;
    bindTaggedTable(t, page, te);
    out.push(t);
  }
  return out;
}

/** Page-local table geometry for document extraction and comparison.
 * Page.GetTables alone reports a complete tagged table on its first page.
 * Project it onto each participating page before falling back to detection. */
export function tablesByPage(doc: Document, options?: TableExtractOptions) {
  const tagged = doc.Pages.length > 1 && options?.structure !== 'off' && doc.GetStructTree()
    ? taggedTableSlices(doc) : undefined;
  function onPage(page: Page): Table[] {
    const slices = tagged?.onPage(page, options?.region);
    return slices?.length ? slices : page.GetTables(tagged ? { ...options, structure: 'off' } : options);
  }
  return { tagged, onPage };
}

/** Project each logical tagged table onto its source pages for extraction
 * and workbook export. A structure item may explicitly name a page even when its
 * cell and row have no /Pg. Image-only MCIDs also establish ownership.
 * An empty row with no resolvable page can fall out of all slices (vnyu). */
export function taggedTableSlices(doc: Document, cells?: WeakMap<TableCell, StructElement>) {
  const tables: StructElement[] = [];
  const identities = new WeakMap<Table, StructElement>();
  const spans: SpanSources = new WeakMap();
  findTables(doc.GetStructTree()?.Children ?? [], tables);
  const membership = new WeakMap<PdfDict, Set<Page>>();
  function pagesOf(element: StructElement): Set<Page> {
    const known = membership.get(element.Dict);
    if (known) return known;
    const pages = new Set<Page>();
    for (const item of element.ContentItems) if (item.page) pages.add(item.page);
    for (const child of element.Children) for (const p of pagesOf(child)) pages.add(p);
    // An empty cell inherits /Pg from the table even when its siblings
    // place this row on a continuation page. Only fall back to an inherited
    // page for a whole row whose content provides no location.
    if (!pages.size && (element.Dict.has('Pg') || element.StandardType === 'TR')) {
      const owner = element.Page;
      if (owner) pages.add(owner);
    }
    membership.set(element.Dict, pages);
    return pages;
  }
  function onPage(page: Page, region?: Rect): Table[] {
    const out: Table[] = [];
    const slice = { pagesOf, content: new FigureContent(doc, page), spans };
    for (const element of tables) {
      if (!pagesOf(element).has(page)) continue;
      const t = buildTable(element, page, page, cells, slice);
      if (!t || (region && !contains(region, ...centroid(t.quad)))) continue;
      identities.set(t, element);
      if (!cells && pagesOf(element).size === 1) bindTaggedTable(t, page, element);
      out.push(t);
    }
    return out;
  }
  return { onPage, identities, spans, pagesOf };
}
