import { describe, expect, it } from 'vitest';
import { writeXlsx, type XlsxMerge, type XlsxSheet } from '../src/xlsxpackage.js';
import { readXlsx } from '../src/xlsxread.js';
import { parseXml } from '../src/xml.js';
import { buildXlsxSheets } from './helpers/build-xlsx-sheets.js';
import { entry, unzip } from './helpers/unzip.js';

function contents(sheets: XlsxSheet[] = buildXlsxSheets()) {
  const entries = unzip(writeXlsx(sheets));
  return (path: string) => parseXml(entry(entries, path)!.bytes, undefined, { qnames: true, normalize: true });
}

const worksheet = 'xl/worksheets/sheet1.xml';

describe('SpreadsheetML package', () => {
  it('declares the workbook and both sheets and links them in the supplied order', () => {
    const part = contents();
    const mime = 'application/vnd.openxmlformats-officedocument.spreadsheetml.';
    expect(part('[Content_Types].xml').children.filter(c => c.name === 'Override')
      .map(c => [c.attrs.get('PartName'), c.attrs.get('ContentType')]).sort()).toEqual([
        ['/xl/workbook.xml', mime + 'sheet.main+xml'],
        ['/xl/worksheets/sheet1.xml', mime + 'worksheet+xml'],
        ['/xl/worksheets/sheet2.xml', mime + 'worksheet+xml'],
      ]);
    const rel = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
    const root = part('_rels/.rels').children[0].attrs;
    expect([root.get('Type'), root.get('Target')]).toEqual([rel + '/officeDocument', 'xl/workbook.xml']);
    const links = part('xl/_rels/workbook.xml.rels').children;
    const workbook = part('xl/workbook.xml');
    expect(workbook.attrs.get('xmlns:r')).toBe(rel);
    expect(workbook.children[0].children.map(({ attrs }) => {
      const target = links.find(l => l.attrs.get('Id') === attrs.get('r:id'))!.attrs;
      return [attrs.get('name'), attrs.get('sheetId'), target.get('Type'), target.get('Target')];
    })).toEqual([
      ['Sales & "tax"', '1', rel + '/worksheet', 'worksheets/sheet1.xml'],
      ['第二', '2', rel + '/worksheet', 'worksheets/sheet2.xml'],
    ]);
    expect(part('xl/worksheets/sheet2.xml').children[0].children[0].children
      .map(c => c.children[0].text)).toEqual(['0', '-7']);
  });

  it('preserves literal strings, numeric and boolean values and blank positions', () => {
    const sheet = contents()(worksheet);
    const row = sheet.children[0].children[0];
    expect(row.children.map(c => {
      const value = c.children[0];
      return [c.attrs.get('r'), c.attrs.get('t') ?? 'n', value.name, value.children[0]?.text ?? value.text];
    })).toEqual([
      ['A1', 'inlineStr', 'is', '00123'], ['B1', 'inlineStr', 'is', '=1+2'],
      ['C1', 'n', 'v', '12.5'], ['D1', 'b', 'v', '1'], ['E1', 'b', 'v', '0'],
      ['G1', 'inlineStr', 'is', ' <A&B> 🐝 '], ['H1', 'inlineStr', 'is', ''],
    ]);
    expect(row.children[5].children[0].children[0].attrs.get('xml:space')).toBe('preserve');
  });

  it('writes merges after sheet data and keeps the anchor at its original address', () => {
    const [data, merges] = contents()(worksheet).children;
    expect(data.children.at(-1)!.children[0].attrs.get('r')).toBe('Z3');
    expect([merges.name, merges.attrs.get('count'), merges.children[0].attrs.get('ref')])
      .toEqual(['mergeCells', '1', 'Z3:AB4']);
    expect(contents([{ name: 'Empty', rows: [] }])(worksheet).children.map(c => c.name)).toEqual(['sheetData']);
  });

  it('shares each numeric display format across worksheets and leaves ordinary cells at the default style', () => {
    const part = contents([
      { name: 'Amounts', rows: [[{ value: 1.2, numberFormat: '0.000' }, { value: 0.125, numberFormat: '0.0%' }]] },
      { name: 'Dates', rows: [[{ value: 61, numberFormat: 'yyyy-mm-dd' }, { value: 2, numberFormat: '0.000' }, 3]] },
    ]);
    const stylesTarget = part('xl/_rels/workbook.xml.rels').children.find(rel =>
      rel.attrs.get('Type') === 'http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles')!.attrs.get('Target');
    expect(stylesTarget).toBe('styles.xml');
    expect(part('[Content_Types].xml').children.find(c => c.attrs.get('PartName') === '/xl/styles.xml')!.attrs
      .get('ContentType')).toBe('application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml');
    const styles = part('xl/' + stylesTarget);
    const formats = styles.children.find(c => c.name === 'numFmts')!.children;
    const xfs = styles.children.find(c => c.name === 'cellXfs')!.children;
    expect(formats).toHaveLength(3);
    expect(xfs).toHaveLength(4);
    expect(xfs[0].attrs.get('numFmtId')).toBe('0');
    const values = [worksheet, 'xl/worksheets/sheet2.xml'].flatMap(path =>
      part(path).children[0].children[0].children.map(c => {
        const xf = xfs[Number(c.attrs.get('s') ?? 0)];
        const format = formats.find(f => f.attrs.get('numFmtId') === xf.attrs.get('numFmtId'));
        return [c.children[0].text, c.attrs.get('t') ?? 'n', format?.attrs.get('formatCode') ?? 'General'];
      }));
    expect(values).toEqual([
      ['1.2', 'n', '0.000'], ['0.125', 'n', '0.0%'],
      ['61', 'n', 'yyyy-mm-dd'], ['2', 'n', '0.000'], ['3', 'n', 'General'],
    ]);
  });

  it('combines display formats with presentation and shares style records across sheets and cell types', () => {
    const presentation = { fill: '00ff00', bold: true, italic: true, align: 'center' } as const;
    const sheets = [
      { name: 'Report', rows: [[
        { value: 1.25, numberFormat: '0.000', presentation },
        { value: ' =1+2 ', presentation }, { value: true, presentation },
      ]] },
      { name: 'Summary', rows: [[
        { value: 8, numberFormat: '0.000', presentation: { ...presentation, fill: '00FF00' } },
        { value: 3, numberFormat: '0.000' }, { value: false, presentation: {} },
      ]] },
    ];
    const book = readXlsx(writeXlsx(sheets));
    const [amount, label, flag] = book.sheets[0].cells;
    const [repeat, plainAmount, plainFlag] = book.sheets[1].cells;
    expect(book.issues).toEqual([]);
    expect([amount.value, label.value, flag.value, repeat.value, plainAmount.value, plainFlag.value])
      .toEqual([1.25, ' =1+2 ', true, 8, 3, false]);
    expect(label.formula).toBeUndefined();
    expect(book.styles[amount.style!].text).toMatchObject({
      background: [0, 1, 0], font: 'Helvetica-BoldOblique', align: 'center',
    });
    expect(book.styles[amount.style!].formatNumber!(1.25, false)).toBe('1.250');
    expect(book.styles[label.style!].text).toEqual(book.styles[amount.style!].text);
    expect(book.styles[label.style!].formatNumber).toBeUndefined();
    expect(repeat.style).toBe(amount.style);
    expect(flag.style).toBe(label.style);
    expect(plainFlag.style).toBeUndefined();
    const styles = contents(sheets)('xl/styles.xml');
    for (const [name, count] of [['fonts', 2], ['fills', 3], ['numFmts', 1], ['cellXfs', 4]] as const) {
      const records = styles.children.find(node => node.name === name)!;
      expect(records.children).toHaveLength(count);
      expect(records.attrs.get('count')).toBe(String(count));
    }
  });

  it('protects literal Xstring escape patterns and encodes XML controls', () => {
    const sheet = contents([{ name: 'Text', rows: [['_x000D_\r\n\t\u0002😀']] }])(worksheet);
    expect(sheet.children[0].children[0].children[0].children[0].children[0].text)
      .toBe('_x005F_x000D__x000D_\n\t_x0002_😀');
  });

  it('rejects missing, ambiguous and invalid worksheet names', () => {
    expect(() => writeXlsx([])).toThrow(/sheet/i);
    for (const name of ['', 'a'.repeat(32), 'a/b', 'a:b', "'edge", "end'", 'History']) {
      expect(() => writeXlsx([{ name, rows: [] }])).toThrow(/name/i);
    }
    expect(() => writeXlsx(['Sales', 'sales'].map(name => ({ name, rows: [] })))).toThrow(/name/i);
  });

  it('refuses non-finite values and oversized rows, columns and text', () => {
    for (const n of [NaN, Infinity, -Infinity]) {
      expect(() => writeXlsx([{ name: 'Test', rows: [[n]] }])).toThrow(/finite/i);
      expect(() => writeXlsx([{ name: 'Test', rows: [[{ value: n, numberFormat: '0' }]] }])).toThrow(/finite/i);
    }
    expect(() => writeXlsx([{ name: 'Test', rows: [Array(16385)] }])).toThrow(/column/i);
    expect(() => writeXlsx([{ name: 'Test', rows: Array(1048577) }])).toThrow(/row/i);
    expect(() => writeXlsx([{ name: 'Test', rows: [['x'.repeat(32768)]] }])).toThrow(/text/i);
  });

  it('validates merge geometry and refuses to hide populated cells', () => {
    const merge: XlsxMerge = { row: 0, column: 0, rowSpan: 2, columnSpan: 2 };
    const write = (merges: XlsxMerge[], rows: XlsxSheet['rows'] = []) =>
      writeXlsx([{ name: 'Test', rows, merges }]);
    for (const patch of [{ row: -1 }, { rowSpan: 0 }, { column: 1.5 }, { column: 16383 }, { row: 1048575 }]) {
      expect(() => write([{ ...merge, ...patch }])).toThrow(/merge/i);
    }
    expect(() => write([{ ...merge, row: 1, column: 1 }, merge])).toThrow(/overlap/i);
    expect(() => write([merge], [[], [0]])).toThrow(/merge/i);
    expect(() => write([merge], [[null, false]])).toThrow(/merge/i);
    expect(() => write([merge, { ...merge, row: 2 }], [['A'], [], ['B']])).not.toThrow();
  });
});
