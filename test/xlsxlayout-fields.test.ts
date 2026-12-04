import { expect, it } from 'vitest';
import { LoadLimits } from '../src/loadlimits.js';
import { layoutSheet } from '../src/xlsxlayout.js';
import { readXlsx } from '../src/xlsxread.js';
import { buildXlsxImport } from './helpers/build-xlsx-import.js';

it('preserves displayed values and diagnostics for valid worksheet inputs and formula outputs', () => {
  const rows = `<row r="2"><c r="A2"><v>0</v></c><c r="B2" t="str"><v>001</v></c>
    <c r="C2" t="b"><v>1</v></c><c r="D2" t="b"><f>0=1</f><v>0</v></c>
    <c r="E2" t="str"><f>""</f><v/></c><c r="F2"><f>1+2</f></c>
    <c r="G2"><f>1+2</f><v>broken</v></c><c r="H2"><f t="shared"/><v>3</v></c></row>`;
  const book = readXlsx(buildXlsxImport(rows)), sheet = book.sheets[2];
  const layout = layoutSheet(book, sheet, LoadLimits.defaults, { slots: 0 }, true);
  expect(layout.fields).toMatchObject([
    { address: 'A2', value: '0', readOnly: false }, { address: 'D2', value: 'FALSE', readOnly: true },
    { address: 'E2', value: '', readOnly: true }, { address: 'F2', value: '', readOnly: true },
    { address: 'H2', value: '3', readOnly: true },
  ]);
  expect(layout.table.rows[1].cells.map(c => c.text)).toEqual(['', '001', 'TRUE', '', '', '', '', '']);
  expect(book.issues).toEqual([
    { sheet: 'End', address: 'F2', reason: 'uncached-formula' },
    { sheet: 'End', address: 'G2', reason: 'invalid-cell-value' },
  ]);
});

it('retains the original address, visible spans and decorations of a merged field', () => {
  const rows = `<row r="2"><c r="A2"><v>1</v></c><c r="B2" s="1"><v>0.42</v></c><c r="D2"><v>3</v></c></row>
    <row r="3" hidden="1"><c r="B3"><v>4</v></c></row>
    <row r="4"><c r="D4"><v>5</v></c></row>
    <row r="5"><c r="A5"><v>6</v></c><c r="B5"><v>7</v></c></row>`;
  const cols = '<cols><col min="1" max="1" hidden="1"/><col min="3" max="3" hidden="1"/></cols>';
  const book = readXlsx(buildXlsxImport(rows, cols)), sheet = book.sheets[2];
  book.styles[1].formatNumber = v => (v * 100).toFixed(0) + '%';
  sheet.merges = [
    { row: 1, column: 1, rowSpan: 3, columnSpan: 3 },
    { row: 4, column: 0, rowSpan: 1, columnSpan: 2 },
  ];
  const layout = layoutSheet(book, sheet, LoadLimits.defaults, { slots: 0 }, true);
  expect(layout.fields).toMatchObject([
    { address: 'B2', row: 1, column: 0, rowSpan: 2, colSpan: 2, value: '42%', readOnly: false,
      style: { align: 'right', fontSize: 13 } },
  ]);
  expect(layout.table.rows[1].cells[0]).toMatchObject({
    text: '', colSpan: 2, rowSpan: 2, options: { background: [1, 1, 0] },
  });
  const plain = layoutSheet(book, sheet, LoadLimits.defaults, { slots: 0 });
  expect(plain.fields).toEqual([]);
  expect(plain.table.rows[1].cells[0].text).toBe('42%');
});
