import { LoadLimits } from './loadlimits.js';
import { PdfParseError, UnsupportedFeatureError } from './errors.js';
import { openOpc, type OpcPackage, type OpcRelationship } from './opcread.js';
import { nsAttr, nsChild, nsChildren, parseNsXml, type NsElement } from './xmlns.js';
import { address, type XlsxMerge } from './xlsxpackage.js';
import { OFFICE_REL } from './xlsxdrawing.js';

const MAIN = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';
const STRICT_MAIN = 'http://purl.oclc.org/ooxml/spreadsheetml/main';
const STRICT_REL = 'http://purl.oclc.org/ooxml/officeDocument/relationships';
const UNDERSTOOD = new Set([MAIN, OFFICE_REL]);
const MAX_ROWS = 1048576;
const MAX_COLUMNS = 16384;

export interface WorkbookCell {
  /** Zero-based worksheet coordinates. Only cells present in the sheet are stored. */
  row: number;
  column: number;
  value: string | number | boolean | null;
  formula?: string;
}

interface Worksheet {
  name: string;
  cells: WorkbookCell[];
  merges: XlsxMerge[];
}

interface CellIssue {
  sheet: string;
  address: string;
  reason: 'uncached-formula' | 'unsupported-cell-type' | 'invalid-cell-value';
}

export interface Workbook {
  sheets: Worksheet[];
  issues: CellIssue[];
}

function isRole(rel: OpcRelationship, role: string): boolean {
  return rel.type === OFFICE_REL + '/' + role || rel.type === STRICT_REL + '/' + role;
}

function heldPart(pkg: OpcPackage, rel: OpcRelationship | undefined, what: string): string {
  if (!rel?.part || !pkg.has(rel.part)) throw new PdfParseError(`XLSX: missing internal part for ${what}`);
  return rel.part;
}

function readRoot(pkg: OpcPackage, part: string, local: string, limits: LoadLimits): NsElement {
  const root = parseNsXml(pkg.read(part), limits, {
    completeDocument: true, understood: UNDERSTOOD,
    canon: uri => uri === STRICT_MAIN ? MAIN : uri === STRICT_REL ? OFFICE_REL : uri,
  });
  if (root.ns !== MAIN || root.local !== local) throw new PdfParseError(`XLSX: expected ${local} in ${part}`);
  return root;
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
function readValue(node: NsElement, cell: WorkbookCell, strings: readonly string[]): CellIssue['reason'] | undefined {
  const type = nsAttr(node, '', 't') ?? 'n';
  const v = nsChild(node, MAIN, 'v')?.text;
  const f = nsChild(node, MAIN, 'f');
  if (f) {
    cell.formula = f.text;
    if (v === undefined || (type !== 'str' && !v.trim())) return 'uncached-formula';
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

function readSheet(root: NsElement, name: string, strings: readonly string[], issues: CellIssue[]): Worksheet {
  const data = nsChild(root, MAIN, 'sheetData');
  if (!data) throw new PdfParseError(`XLSX: no sheetData in ${name}`);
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
    nextRow = row + 1;
    let nextColumn = 0;
    for (const node of nodes) {
      const ref = nsAttr(node, '', 'r');
      const coords = ref === undefined ? { row, column: nextColumn } : position(ref);
      if (coords.column >= MAX_COLUMNS || coords.row !== row)
        throw new PdfParseError(`XLSX: invalid position in ${name} row ${row + 1}`);
      nextColumn = coords.column + 1;
      const cell: WorkbookCell = { ...coords, value: null };
      const reason = readValue(node, cell, strings);
      if (reason) issues.push({ sheet: name, address: ref ?? address(row, coords.column), reason });
      cells.push(cell);
    }
  }
  const merges = nsChildren(nsChild(root, MAIN, 'mergeCells'), MAIN, 'mergeCell')
    .map(node => mergeRange(nsAttr(node, '', 'ref') ?? ''));
  return { name, cells, merges };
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
  const issues: CellIssue[] = [];
  const sheets = nsChildren(list, MAIN, 'sheet').map(sheet => {
    const name = nsAttr(sheet, '', 'name');
    const id = nsAttr(sheet, OFFICE_REL, 'id');
    if (!name || !id) throw new PdfParseError('XLSX: sheet needs a name and a relationship ID');
    const rel = pkg.relationship(book, id);
    if (!rel) throw new PdfParseError(`XLSX: missing relationship ${id} for ${name}`);
    if (!isRole(rel, 'worksheet')) throw new UnsupportedFeatureError(`XLSX: unsupported sheet type ${rel.type} for ${name}`);
    const part = heldPart(pkg, rel, name);
    return readSheet(readRoot(pkg, part, 'worksheet', limits), xstring(name), strings, issues);
  });
  return { sheets, issues };
}
