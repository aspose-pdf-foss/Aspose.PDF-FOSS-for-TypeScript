import { buildOoxmlPackage, type OoxmlPart, type OoxmlRelationship } from './ooxml.js';
import { escapeXml } from './xml.js';
import { addSheetDrawing, OFFICE_REL as REL_NS, type XlsxPicture } from './xlsxdrawing.js';
import type { EncodedImage } from './imagehref.js';

const MAIN_NS = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';
const CONTENT_TYPE = 'application/vnd.openxmlformats-officedocument.spreadsheetml.';
const WORKBOOK = 'xl/workbook.xml';
const MAX_ROWS = 1048576;
const MAX_COLUMNS = 16384;
const DECL = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
const encoder = new TextEncoder();

/** Zero-based top-left corner and positive spans, including the anchor. */
export interface XlsxMerge {
  row: number;
  column: number;
  rowSpan: number;
  columnSpan: number;
}

export interface XlsxPresentation {
  /** Six hexadecimal RGB digits, without a leading '#'. */
  fill?: string;
  bold?: boolean;
  italic?: boolean;
  align?: 'left' | 'center' | 'right' | 'justify';
}

type CellValue = string | number | boolean;
export type XlsxCell = CellValue | null | {
  value: CellValue;
  numberFormat?: string;
  presentation?: XlsxPresentation;
};

export interface XlsxSheet {
  name: string;
  /** Array positions are worksheet coordinates. Nulls and holes are blanks. */
  rows: readonly (readonly XlsxCell[])[];
  merges?: readonly XlsxMerge[];
  grid?: { columnWidths: number[]; rowHeights: number[] };
  pictures?: readonly XlsxPicture[];
}

/** ST_Xstring quotes literal escape prefixes before introducing any escapes.
 * The Unicode flag keeps a supplementary character's valid surrogate pair together. */
function xstring(value: string): string {
  return escapeXml(value.replace(/_(?=x[0-9a-fA-F]{4}_)|[\u0000-\u0008\u000b-\u001f\ud800-\udfff\ufffe\uffff]/gu,
    ch => '_x' + ch.charCodeAt(0).toString(16).toUpperCase().padStart(4, '0') + '_'));
}

export function address(row: number, column: number): string {
  let letters = '';
  for (let n = column + 1; n > 0; n = Math.floor((n - 1) / 26)) {
    letters = String.fromCharCode(65 + (n - 1) % 26) + letters;
  }
  return letters + (row + 1);
}

function cellXml(cell: Exclude<XlsxCell, null>, ref: string, styles: WorkbookStyles): string {
  const value = typeof cell === 'object' ? cell.value : cell;
  const id = typeof cell === 'object' ? styles.index(cell.numberFormat, cell.presentation) : 0;
  const style = id ? ` s="${id}"` : '';
  if (typeof value === 'string') {
    if (value.length > 32767) throw new RangeError(`Cell text at ${ref} exceeds 32767 characters`);
    return `<c r="${ref}"${style} t="inlineStr"><is><t xml:space="preserve">${xstring(value)}</t></is></c>`;
  }
  if (typeof value === 'boolean') return `<c r="${ref}"${style} t="b"><v>${Number(value)}</v></c>`;
  if (!Number.isFinite(value)) throw new RangeError(`Cell ${ref} needs a finite number`);
  return `<c r="${ref}"${style}><v>${value}</v></c>`;
}

function intern(records: Map<string, number>, key: string, firstId = 0): number {
  const found = records.get(key);
  if (found !== undefined) return found;
  const id = firstId + records.size;
  records.set(key, id);
  return id;
}

const BASE_FONT = '<sz val="11"/><name val="Calibri"/>';
const BASE_XF = 'numFmtId="0" fontId="0" fillId="0" borderId="0"';

class WorkbookStyles {
  private readonly formats = new Map<string, number>();
  private readonly fonts = new Map([[`<font>${BASE_FONT}</font>`, 0]]);
  private readonly fills = new Map([
    ['<fill><patternFill patternType="none"/></fill>', 0],
    ['<fill><patternFill patternType="gray125"/></fill>', 1],
  ]);
  private readonly xfs = new Map([[`<xf ${BASE_XF} xfId="0"/>`, 0]]);

  get used(): boolean { return this.xfs.size > 1; }

  index(format: string | undefined, presentation: XlsxPresentation = {}): number {
    const { fill, bold, italic, align } = presentation;
    const numFmtId = format === undefined ? 0 : intern(this.formats, format, 164);
    const fontId = bold || italic ? intern(this.fonts,
      `<font>${bold ? '<b/>' : ''}${italic ? '<i/>' : ''}${BASE_FONT}</font>`) : 0;
    let fillId = 0;
    if (fill !== undefined) {
      if (!/^[\da-f]{6}$/i.test(fill)) throw new RangeError('Worksheet fill needs six hexadecimal RGB digits');
      fillId = intern(this.fills, `<fill><patternFill patternType="solid"><fgColor rgb="FF${fill.toUpperCase()}"/></patternFill></fill>`);
    }
    if (!numFmtId && !fontId && !fillId && !align) return 0;
    const xf = `<xf numFmtId="${numFmtId}" fontId="${fontId}" fillId="${fillId}" borderId="0" xfId="0"`
      + (numFmtId ? ' applyNumberFormat="1"' : '') + (fontId ? ' applyFont="1"' : '') + (fillId ? ' applyFill="1"' : '')
      + (align ? ` applyAlignment="1"><alignment horizontal="${align}"/></xf>` : '/>');
    return intern(this.xfs, xf);
  }

  xml(): string {
    const formats = Array.from(this.formats, ([code, id]) => `<numFmt numFmtId="${id}" formatCode="${xstring(code)}"/>`);
    return `${DECL}<styleSheet xmlns="${MAIN_NS}">`
      + (formats.length ? `<numFmts count="${formats.length}">${formats.join('')}</numFmts>` : '')
      + `<fonts count="${this.fonts.size}">${[...this.fonts.keys()].join('')}</fonts>`
      + `<fills count="${this.fills.size}">${[...this.fills.keys()].join('')}</fills>`
      + '<borders count="1"><border/></borders>'
      + `<cellStyleXfs count="1"><xf ${BASE_XF}/></cellStyleXfs>`
      + `<cellXfs count="${this.xfs.size}">${[...this.xfs.keys()].join('')}</cellXfs>`
      + '<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>';
  }
}

function checkMerge({ row, column, rowSpan, columnSpan }: XlsxMerge): void {
  if (![row, column, rowSpan, columnSpan].every(Number.isInteger) ||
      row < 0 || column < 0 || rowSpan < 1 || columnSpan < 1 ||
      row + rowSpan > MAX_ROWS || column + columnSpan > MAX_COLUMNS) {
    throw new RangeError('Invalid worksheet merge origin or span');
  }
}

function worksheetXml(sheet: XlsxSheet, styles: WorkbookStyles): string {
  if (sheet.rows.length > MAX_ROWS) throw new RangeError('Too many worksheet rows');
  const merges = [...(sheet.merges ?? [])];
  for (const merge of merges) checkMerge(merge);
  merges.sort((a, b) => a.row - b.row || a.column - b.column);

  // Only the last merge in each column can still cover a row. Checking spans
  // this way avoids expanding a tall blank merge or comparing every pair.
  const active: XlsxMerge[] = [];
  let nextMerge = 0;
  const mergeCells: string[] = [];
  function startMergesThrough(row: number): void {
    while (nextMerge < merges.length && merges[nextMerge].row <= row) {
      const m = merges[nextMerge++];
      const endColumn = m.column + m.columnSpan;
      for (let col = m.column; col < endColumn; col++) {
        const previous = active[col];
        if (previous && m.row < previous.row + previous.rowSpan) {
          throw new RangeError(`Overlapping worksheet merges at ${address(m.row, col)}`);
        }
        active[col] = m;
      }
      const end = address(m.row + m.rowSpan - 1, endColumn - 1);
      mergeCells.push(`<mergeCell ref="${address(m.row, m.column)}:${end}"/>`);
    }
  }

  const rows: string[] = [];
  sheet.rows.forEach((values, row) => {
    if (values.length > MAX_COLUMNS) throw new RangeError(`Too many columns in row ${row + 1}`);
    startMergesThrough(row);
    const cells: string[] = [];
    values.forEach((value, column) => {
      if (value === null) return;
      const m = active[column];
      const ref = address(row, column);
      if (m && row < m.row + m.rowSpan && (m.row !== row || m.column !== column)) {
        throw new RangeError(`Worksheet merge would hide cell ${ref}`);
      }
      cells.push(cellXml(value, ref, styles));
    });
    const size = sheet.grid ? ` ht="${sheet.grid.rowHeights[row]}" customHeight="1"` : '';
    if (size || cells.length) rows.push(`<row r="${row + 1}"${size}>${cells.join('')}</row>`);
  });
  startMergesThrough(MAX_ROWS);
  const ranges = mergeCells.length ? `<mergeCells count="${mergeCells.length}">${mergeCells.join('')}</mergeCells>` : '';
  const columns = sheet.grid ? '<cols>' + sheet.grid.columnWidths.map((width, i) =>
    `<col min="${i + 1}" max="${i + 1}" width="${width}" customWidth="1"/>`).join('') + '</cols>' : '';
  const drawing = sheet.pictures?.length ? `<drawing xmlns:r="${REL_NS}" r:id="rId1"/>` : '';
  return `${DECL}<worksheet xmlns="${MAIN_NS}">${columns}<sheetData>${rows.join('')}</sheetData>${ranges}${drawing}</worksheet>`;
}

/** Package ordered table or page sheets as SpreadsheetML. Strings, including
 *  formula-like text, are inline strings. The caller chooses native types.
 *  Coordinates are zero-based. Only the merge anchor may contain a value. */
export function writeXlsx(sheets: readonly XlsxSheet[]): Uint8Array {
  if (!sheets.length) throw new RangeError('A workbook needs at least one worksheet');
  const parts: OoxmlPart[] = [];
  const rels: OoxmlRelationship[] = [
    { source: '', id: 'rId1', type: REL_NS + '/officeDocument', target: WORKBOOK },
  ];
  const names = new Set<string>();
  const mediaIds = new Map<EncodedImage, number>();
  const styles = new WorkbookStyles();
  const sheetList = sheets.map((sheet, index) => {
    const { name } = sheet;
    const key = name.toUpperCase();
    if (!name || name.length > 31 || /[\\/?*:[\]\u0000-\u001f]|^'|'$/u.test(name) ||
        key === 'HISTORY' || names.has(key)) {
      throw new RangeError(`Invalid or duplicate worksheet name: ${name}`);
    }
    names.add(key);
    const id = index + 1;
    if (sheet.pictures?.length) addSheetDrawing(id, sheet.pictures, mediaIds, parts, rels);
    const target = `worksheets/sheet${id}.xml`;
    parts.push({ path: 'xl/' + target, bytes: encoder.encode(worksheetXml(sheet, styles)), contentType: CONTENT_TYPE + 'worksheet+xml' });
    rels.push({ source: WORKBOOK, id: `rId${id}`, type: REL_NS + '/worksheet', target });
    return `<sheet name="${xstring(name)}" sheetId="${id}" r:id="rId${id}"/>`;
  });
  if (styles.used) {
    parts.push({ path: 'xl/styles.xml', bytes: encoder.encode(styles.xml()), contentType: CONTENT_TYPE + 'styles+xml' });
    rels.push({ source: WORKBOOK, id: `rId${sheets.length + 1}`, type: REL_NS + '/styles', target: 'styles.xml' });
  }
  const workbook = `${DECL}<workbook xmlns="${MAIN_NS}" xmlns:r="${REL_NS}"><sheets>${sheetList.join('')}</sheets></workbook>`;
  parts.push({ path: WORKBOOK, bytes: encoder.encode(workbook), contentType: CONTENT_TYPE + 'sheet.main+xml' });
  return buildOoxmlPackage(parts, rels);
}
