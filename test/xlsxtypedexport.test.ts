import { describe, expect, it } from 'vitest';
import { Document } from '../src/index.js';
import { parseXml } from '../src/xml.js';
import { buildTablePdf, hline, text, vline } from './helpers/build-table-pdf.js';
import { entry, unzip } from './helpers/unzip.js';

function documentWithRows(rows: string[][]): Document {
  const top = 280, step = 18, bottom = top - rows.length * step;
  let grid = [10, 145, 280].map(x => vline(x, bottom, top)).join('');
  rows.forEach(([left, right], row) => {
    const y = top - row * step;
    grid += hline(10, 280, y) + text(15, y - 12, left) + text(150, y - 12, right);
  });
  return Document.Open(buildTablePdf(grid + hline(10, 280, bottom)));
}

function cellsIn(bytes: Uint8Array) {
  const entries = unzip(bytes);
  const sheet = parseXml(entry(entries, 'xl/worksheets/sheet1.xml')!.bytes);
  const cells = sheet.children.find(e => e.name === 'sheetData')!.children.flatMap(row => row.children);
  return cells.map(cell => {
    const body = cell.children[0];
    return { type: cell.attrs.get('t') ?? 'n', value: body.children[0]?.text ?? body.text, body: body.name };
  });
}

describe('opt-in XLSX table cell types', () => {
  it('writes numbers, booleans, scaled percentages and Excel date serials through both entry points', async () => {
    const doc = documentWithRows([['-42', '12.30'], ['TRUE', 'false'], ['12.34%', '-0.50%'],
      ['1900-02-28', '1900-03-01'], ['2024-02-29', '1900-01-01'],
      ['999999999999999', '0.000000000000001'], ['0%', '9999-12-31']]);
    const book = doc.ToXlsx({ inferTypes: true });
    expect(cellsIn(book).map(c => [c.type, c.value])).toEqual([
      ['n', '-42'], ['n', '12.3'], ['b', '1'], ['b', '0'], ['n', '0.1234'], ['n', '-0.005'],
      ['n', '59'], ['n', '61'], ['n', '45351'], ['n', '1'],
      ['n', '999999999999999'], ['n', '1e-15'], ['n', '0'], ['n', '2958465'],
    ]);
    expect(await doc.ToXlsxAsync({ inferTypes: true })).toEqual(book);
    const literal = doc.ToXlsx();
    expect(doc.ToXlsx({ inferTypes: false })).toEqual(literal);
    expect(cellsIn(literal).every(c => c.type === 'inlineStr')).toBe(true);
    expect(cellsIn(literal)[1].value).toBe('12.30');
  });

  it('preserves ambiguous, out-of-range and formula-like text verbatim', () => {
    const rows = [['00123', '-001.2'], ['1,234', '1.234,56'], ['1/2/24', '2023-02-29'],
      ['=1+2', '+123'], ['-1+2', '@SUM(A1)'], ['1e6', '1234567890123456'],
      ['1900-02-29', '1899-12-31'], ['-0.00', '00.5%'], ['12 %', '$25']];
    expect(cellsIn(documentWithRows(rows).ToXlsx({ inferTypes: true }))).toEqual(
      rows.flat().map(value => ({ type: 'inlineStr', value, body: 'is' })));
  });

  it('rejects inference in page mode and invalid option values', () => {
    const doc = documentWithRows([['Header', 'Value'], ['A', '1']]);
    expect(() => doc.ToXlsx({ mode: 'pages', inferTypes: true })).toThrow(/tables mode/);
    expect(() => doc.ToXlsx({ inferTypes: 'yes' as unknown as boolean })).toThrow(/inferTypes/);
  });
});
