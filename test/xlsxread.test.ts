import { describe, expect, it } from 'vitest';
import { readXlsx } from '../src/xlsxread.js';
import { buildOoxmlPackage } from '../src/ooxml.js';
import { writeXlsx } from '../src/xlsxpackage.js';
import { LoadLimits } from '../src/loadlimits.js';
import { PdfParseError, ResourceLimitError } from '../src/errors.js';

function fixture(extraCells = '', external = false, strict = false, extraRows = '') {
  const ns = strict ? 'http://purl.oclc.org/ooxml/spreadsheetml/main' : 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';
  const rel = strict ? 'http://purl.oclc.org/ooxml/officeDocument/relationships' : 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
  const book = 'custom/book.xml';
  const parts: Record<string, string> = {
    [book]: `<workbook xmlns="${ns}" xmlns:link="${rel}"><sheets>
      <sheet name="Totals" sheetId="9" link:id="second"/><sheet name="Inputs" sheetId="1" link:id="first"/>
      </sheets></workbook>`,
    'custom/strings.xml': `<sst xmlns="${ns}"><si><r><t>Gross</t></r><rPh sb="0" eb="1"><t>ignore</t></rPh><r><t xml:space="preserve"> sales</t></r></si></sst>`,
    'data/inputs.xml': `<worksheet xmlns="${ns}"><sheetData><row><c t="inlineStr"><is><t>00123</t></is></c><c t="b"><v>0</v></c></row></sheetData></worksheet>`,
    'data/totals.xml': `<worksheet xmlns="${ns}"><sheetData><row r="7"><c r="B7" t="s"><v>0</v></c>
      <c r="AD7"><f>SUM(Inputs!A1:A2)</f><v>42.5</v></c>${extraCells}</row>
      ${extraRows}<row r="1048576"><c r="XFD1048576"><v>0</v></c></row></sheetData>
      <mergeCells><mergeCell ref="B7:D8"/></mergeCells></worksheet>`,
  };
  return buildOoxmlPackage(Object.entries(parts).map(([path, xml]) => ({
    path, bytes: new TextEncoder().encode(xml), contentType: 'application/xml',
  })), [
    { source: '', id: 'm', type: rel + '/officeDocument', target: book },
    { source: book, id: 'first', type: rel + '/worksheet', target: '../data/inputs.xml' },
    { source: book, id: 'sst', type: rel + '/sharedStrings', target: 'strings.xml' },
    { source: book, id: 'second', type: rel + '/worksheet', target: '../data/totals.xml', external },
  ]);
}

describe('SpreadsheetML workbook reader', () => {
  it('retains explicit row heights in points and column width ranges in character units', () => {
    const bytes = writeXlsx([{ name: 'Geometry', rows: [[1, 2]], grid: { rowHeights: [27], columnWidths: [12, 19] } }]);
    const { sheets } = readXlsx(bytes);
    expect(sheets[0].rowHeights.get(0)).toBe(27);
    expect(sheets[0].columns).toEqual([{ first: 0, last: 0, width: 12 }, { first: 1, last: 1, width: 19 }]);
  });

  it.each([false, true])('follows workbook order and relative relationships, strict=%s', strict => {
    const { sheets, issues } = readXlsx(fixture('', false, strict));
    expect(sheets.map(s => s.name)).toEqual(['Totals', 'Inputs']);
    expect(sheets[0].cells).toEqual([
      { row: 6, column: 1, value: 'Gross sales' },
      { row: 6, column: 29, formula: 'SUM(Inputs!A1:A2)', value: 42.5 },
      { row: 1048575, column: 16383, value: 0 },
    ]);
    expect(sheets[0].merges).toEqual([{ row: 6, column: 1, rowSpan: 2, columnSpan: 3 }]);
    expect(sheets[1].cells).toEqual([{ row: 0, column: 0, value: '00123' }, { row: 0, column: 1, value: false }]);
    expect(issues).toEqual([]);
  });

  it('distinguishes missing caches, unsupported types and bad string references at their sheet addresses', () => {
    const book = readXlsx(fixture('<c><f>1+2</f><v/></c><c t="future"><v>9</v></c><c t="s"><v>19</v></c><c t="str"><f>TEXT(1,"0")</f><v>01</v></c>'));
    expect(book.issues).toEqual([
      { sheet: 'Totals', address: 'AE7', reason: 'uncached-formula' },
      { sheet: 'Totals', address: 'AF7', reason: 'unsupported-cell-type' },
      { sheet: 'Totals', address: 'AG7', reason: 'invalid-cell-value' },
    ]);
    expect(book.sheets[0].cells.slice(2, 6).map(c => c.value)).toEqual([null, null, null, '01']);
  });

  it('round-trips literal and escaped text from the existing workbook writer', () => {
    const value = ' _x000D_\r\u0002 ';
    const bytes = writeXlsx([{ name: 'Table', rows: [[value, false, 0, '']] }]);
    expect(readXlsx(bytes).sheets[0].cells.map(c => c.value)).toEqual([value, false, 0, '']);
  });

  it('uses explicit cell coordinates when a sparse row omits its number', () => {
    const bytes = fixture('', false, false, '<row><c r="C15" t="str"><f>""</f><v/></c><c><v>9</v></c></row>');
    const book = readXlsx(bytes);
    expect(book.sheets[0].cells.slice(2, 4)).toEqual([
      { row: 14, column: 2, formula: '""', value: '' },
      { row: 14, column: 3, value: 9 },
    ]);
    expect(book.issues).toEqual([]);
  });

  it('distinguishes an explicitly blank inline cell from an empty string and a malformed value', () => {
    const book = readXlsx(fixture('<c t="inlineStr"/><c t="inlineStr"><is><t/></is></c><c t="inlineStr"><v>9</v></c>'));
    expect(book.sheets[0].cells.slice(2, 5).map(c => c.value)).toEqual([null, '', null]);
    expect(book.issues).toEqual([{ sheet: 'Totals', address: 'AG7', reason: 'invalid-cell-value' }]);
  });

  it('refuses an external worksheet target and respects caller-provided limits', () => {
    expect(() => readXlsx(fixture('', true))).toThrow(PdfParseError);
    expect(() => readXlsx(fixture(), LoadLimits.defaults.with({ maxDecodedStreamBytes: 32 }))).toThrow(ResourceLimitError);
  });
});
