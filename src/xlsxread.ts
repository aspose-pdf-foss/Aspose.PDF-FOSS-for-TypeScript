import { LoadLimits } from './loadlimits.js';
import { PdfParseError, UnsupportedFeatureError } from './errors.js';
import { openOpc } from './opcread.js';
import { nsAttr, nsChild, nsChildren, type NsElement } from './xmlns.js';
import { address, type XlsxMerge } from './xlsxpackage.js';
import { OFFICE_REL } from './xlsxdrawing.js';
import { MAIN, isRole, heldPart, readRoot } from './xlsxparts.js';
import { readXlsxStyles, type XlsxCellStyle } from './xlsxstyles.js';
import { readXlsxPictures, type SheetPicture } from './xlsxpictures.js';
const MAX_ROWS = 1048576;
const MAX_COLUMNS = 16384;

export interface WorkbookCell {
  /** Zero-based worksheet coordinates. Only cells present in the sheet are stored. */
  row: number;
  column: number;
  value: string | number | boolean | null;
  formula?: string;
  /** The formula has no saved result. A malformed cache also yields null. */
  uncached?: true;
  style?: number;
}

export interface Worksheet {
  name: string;
  cells: WorkbookCell[];
  merges: XlsxMerge[];
  columns: { first: number; last: number; width: number; style?: number }[];
  rowHeights: Map<number, number>;
  defaultColumnWidth: number;
  defaultRowHeight: number;
  pictures: SheetPicture[];
  hidden: boolean;
}

export interface XlsxImportIssue {
  sheet: string;
  address?: string;
  reason: string;
}

export interface Workbook {
  sheets: Worksheet[];
  issues: XlsxImportIssue[];
  styles: XlsxCellStyle[];
  date1904: boolean;
}

// Decode once: _x005F_x000D_ denotes the literal characters "_x000D_".
function xstring(text: string): string {
  return text.replace(/_x([0-9a-fA-F]{4})_/g, (_, hex: string) => String.fromCharCode(parseInt(hex, 16)));
}

function richText(container: NsElement): string {
  const runs: string[] = [];
  for (const child of container.children) {
    if (child.ns !== MAIN) continue;
    if (child.local === 't') runs.push(xstring(child.text));
    if (child.local === 'r') runs.push(xstring(nsChild(child, MAIN, 't')?.text ?? ''));
  }
  return runs.join('');
}

function position(ref: string): { row: number; column: number } {
  const match = /^([A-Z]{1,3})([1-9]\d{0,6})$/.exec(ref);
  if (!match) throw new PdfParseError(`XLSX: invalid cell reference ${ref}`);
  let col = 0;
  for (const ch of match[1]) col = col * 26 + ch.charCodeAt(0) - 64;
  const row = Number(match[2]);
  if (col > MAX_COLUMNS || row > MAX_ROWS) throw new PdfParseError(`XLSX: cell outside worksheet at ${ref}`);
  return { row: row - 1, column: col - 1 };
}

function mergeRange(ref: string): XlsxMerge {
  const ends = ref.split(':');
  if (ends.length > 2) throw new PdfParseError(`XLSX: invalid merge ${ref}`);
  const start = position(ends[0]);
  const end = position(ends[1] ?? ends[0]);
  if (end.row < start.row || end.column < start.column) throw new PdfParseError(`XLSX: reversed merge ${ref}`);
  return { ...start, rowSpan: end.row - start.row + 1, columnSpan: end.column - start.column + 1 };
}

/** Return a diagnostic separately from the value. In particular a missing
 * numeric cache must never become zero, or a cached empty string become missing. */
function readValue(node: NsElement, cell: WorkbookCell, strings: readonly string[]): string | undefined {
  const type = nsAttr(node, '', 't') ?? 'n';
  const v = nsChild(node, MAIN, 'v')?.text;
  const f = nsChild(node, MAIN, 'f');
  if (f) {
    cell.formula = f.text;
    if (v === undefined || (type !== 'str' && !v.trim())) {
      cell.uncached = true;
      return 'uncached-formula';
    }
  }
  switch (type) {
    case 'inlineStr': {
      const inline = nsChild(node, MAIN, 'is');
      if (v !== undefined) return 'invalid-cell-value';
      if (inline) cell.value = richText(inline);
      break;
    }
    case 's': {
      const index = v?.trim() ?? '';
      if (!/^\d+$/.test(index) || Number(index) >= strings.length) return 'invalid-cell-value';
      cell.value = strings[Number(index)];
      break;
    }
    case 'b':
      if (v === '0' || v === 'false') cell.value = false;
      else if (v === '1' || v === 'true') cell.value = true;
      else return 'invalid-cell-value';
      break;
    case 'n': {
      if (v === undefined || !v.trim()) break; // an explicitly blank numeric cell
      const numeric = v.trim();
      if (!/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[Ee][+-]?\d+)?$/.test(numeric) || !Number.isFinite(Number(numeric)))
        return 'invalid-cell-value';
      cell.value = Number(numeric);
      break;
    }
    case 'str':
    case 'd':
    case 'e':
      if (v === undefined) return 'invalid-cell-value';
      cell.value = type === 'str' ? xstring(v) : v;
      break;
    default: return 'unsupported-cell-type';
  }
  return undefined;
}

const flag = (value: string | undefined): boolean => value === '1' || value === 'true';

function dimension(raw: string | undefined, fallback: number, max: number): number {
  if (raw === undefined) return fallback;
  const n = Number(raw);
  if (!raw.trim() || !Number.isFinite(n) || n < 0 || n > max) throw new PdfParseError(`XLSX: invalid dimension ${raw}`);
  return n;
}

function readSheet(root: NsElement, name: string, strings: readonly string[], issues: XlsxImportIssue[]): Worksheet {
  const data = nsChild(root, MAIN, 'sheetData');
  if (!data) throw new PdfParseError(`XLSX: no sheetData in ${name}`);
  const format = nsChild(root, MAIN, 'sheetFormatPr');
  const defaultColumnWidth = dimension(nsAttr(format, '', 'defaultColWidth'), 64 / 7, 255);
  const defaultRowHeight = dimension(nsAttr(format, '', 'defaultRowHeight'), 15, 409.5);
  const columns = nsChildren(nsChild(root, MAIN, 'cols'), MAIN, 'col').map(col => {
    const first = Number(nsAttr(col, '', 'min')) - 1, last = Number(nsAttr(col, '', 'max')) - 1;
    if (!Number.isInteger(first) || !Number.isInteger(last) || first < 0 || last < first || last >= MAX_COLUMNS)
      throw new PdfParseError(`XLSX: invalid column range in ${name}`);
    const width = flag(nsAttr(col, '', 'hidden')) ? 0 : dimension(nsAttr(col, '', 'width'), defaultColumnWidth, 255);
    const style = nsAttr(col, '', 'style');
    return { first, last, width, style: style === undefined ? undefined : Number(style) };
  });
  const rowHeights = new Map<number, number>();
  const cells: WorkbookCell[] = [];
  let nextRow = 0;
  for (const rowNode of nsChildren(data, MAIN, 'row')) {
    const nodes = nsChildren(rowNode, MAIN, 'c');
    const r = nsAttr(rowNode, '', 'r');
    let row = nextRow;
    if (r !== undefined) row = position('A' + r).row;
    else {
      const explicit = nodes.find(node => nsAttr(node, '', 'r') !== undefined);
      const ref = nsAttr(explicit, '', 'r');
      if (ref !== undefined) row = position(ref).row;
    }
    if (row >= MAX_ROWS) throw new PdfParseError(`XLSX: too many rows in ${name}`);
    const ht = nsAttr(rowNode, '', 'ht');
    if (flag(nsAttr(rowNode, '', 'hidden'))) rowHeights.set(row, 0);
    else if (ht !== undefined) rowHeights.set(row, dimension(ht, defaultRowHeight, 409.5));
    nextRow = row + 1;
    const rowStyle = flag(nsAttr(rowNode, '', 'customFormat')) ? nsAttr(rowNode, '', 's') : undefined;
    let nextColumn = 0;
    for (const node of nodes) {
      const ref = nsAttr(node, '', 'r');
      const coords = ref === undefined ? { row, column: nextColumn } : position(ref);
      if (coords.column >= MAX_COLUMNS || coords.row !== row)
        throw new PdfParseError(`XLSX: invalid position in ${name} row ${row + 1}`);
      nextColumn = coords.column + 1;
      const cell: WorkbookCell = { ...coords, value: null };
      const style = nsAttr(node, '', 's') ?? rowStyle;
      if (style !== undefined) cell.style = Number(style);
      const reason = readValue(node, cell, strings);
      if (reason) issues.push({ sheet: name, address: ref ?? address(row, coords.column), reason });
      cells.push(cell);
    }
  }
  const merges = nsChildren(nsChild(root, MAIN, 'mergeCells'), MAIN, 'mergeCell')
    .map(node => mergeRange(nsAttr(node, '', 'ref') ?? ''));
  return { name, cells, merges, columns, rowHeights, defaultColumnWidth, defaultRowHeight, pictures: [], hidden: false };
}

/** Internal SpreadsheetML input for worksheet layout. Follow relationship
 * IDs in workbook order; sheetId and ZIP entry order do not locate a sheet. */
export function readXlsx(bytes: Uint8Array, limits: LoadLimits = LoadLimits.defaults): Workbook {
  limits.enforce('maxFileBytes', bytes.length, 'XLSX input');
  const pkg = openOpc(bytes, limits);
  const book = heldPart(pkg, pkg.relationships('').find(r => isRole(r, 'officeDocument')), 'workbook');
  const root = readRoot(pkg, book, 'workbook', limits);
  const list = nsChild(root, MAIN, 'sheets');
  if (!list) throw new PdfParseError('XLSX: workbook has no sheets element');
  const sst = pkg.relationships(book).find(r => isRole(r, 'sharedStrings'));
  const strings = sst
    ? nsChildren(readRoot(pkg, heldPart(pkg, sst, 'shared strings'), 'sst', limits), MAIN, 'si').map(richText)
    : [];
  const issues: XlsxImportIssue[] = [];
  const styles = readXlsxStyles(pkg, book, limits);
  const sheets = nsChildren(list, MAIN, 'sheet').map(sheet => {
    const name = nsAttr(sheet, '', 'name');
    const id = nsAttr(sheet, OFFICE_REL, 'id');
    if (!name || !id) throw new PdfParseError('XLSX: sheet needs a name and a relationship ID');
    const rel = pkg.relationship(book, id);
    if (!rel) throw new PdfParseError(`XLSX: missing relationship ${id} for ${name}`);
    if (!isRole(rel, 'worksheet')) throw new UnsupportedFeatureError(`XLSX: unsupported sheet type ${rel.type} for ${name}`);
    const part = heldPart(pkg, rel, name);
    const sheetRoot = readRoot(pkg, part, 'worksheet', limits);
    const result = readSheet(sheetRoot, xstring(name), strings, issues);
    result.hidden = ['hidden', 'veryHidden'].includes(nsAttr(sheet, '', 'state') ?? '');
    const drawings = readXlsxPictures(pkg, part, sheetRoot, limits);
    result.pictures = drawings.pictures;
    for (const reason of drawings.skipped) issues.push({ sheet: result.name, reason });
    return result;
  });
  return { sheets, issues, styles, date1904: flag(nsAttr(nsChild(root, MAIN, 'workbookPr'), '', 'date1904')) };
}
