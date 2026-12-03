import { describe, expect, it } from 'vitest';
import { readXlsx } from '../src/xlsxread.js';
import type { XlsxSkipped } from '../src/index.js';
import { buildXlsxPresentationDoc } from './helpers/build-xlsx-presentation-pdf.js';

describe('XLSX table presentation', () => {
  it('reports a skipped picture against its original cell after selection and stacking', () => {
    const doc = buildXlsxPresentationDoc();
    const skipped: XlsxSkipped[] = [];
    const bytes = doc.ToXlsx({ presentation: true, stackTables: true, pages: [2],
      maxImageBytes: 0, onSkipped: item => skipped.push(item) });
    const [sheet] = readXlsx(bytes).sheets;
    expect(sheet.pictures).toHaveLength(0);
    expect(sheet.merges).toEqual([{ row: 0, column: 1, rowSpan: 1, columnSpan: 2 }]);
    expect(skipped.filter(s => s.kind === 'image-limit')).toEqual([
      { kind: 'image-limit', sheetName: 'Tables', pageNumber: 2, tableNumber: 1, row: 2, column: 1 },
    ]);
  });

  it('offsets both merges and cell pictures below the spacer row through sync and async export', async () => {
    const doc = buildXlsxPresentationDoc();
    const options = { presentation: true, stackTables: true, inferTypes: true, stitch: false };
    const bytes = doc.ToXlsx(options);
    const book = readXlsx(bytes);
    expect(book.sheets.map(sheet => sheet.name)).toEqual(['Tables']);
    const [sheet] = book.sheets;
    expect(sheet.merges).toEqual([
      { row: 0, column: 0, rowSpan: 1, columnSpan: 2 },
      { row: 4, column: 1, rowSpan: 1, columnSpan: 2 },
    ]);
    expect(sheet.pictures.map(picture => picture.from)).toEqual([
      { row: 1, column: 2, dx: 5, dy: 20 },
      { row: 5, column: 0, dx: 7, dy: 14 },
    ]);
    expect(sheet.cells.some(cell => cell.row === 3 && cell.value != null)).toBe(false);
    expect(sheet.cells).toContainEqual(expect.objectContaining({ row: 5, column: 2, value: -19.75 }));
    expect(await doc.ToXlsxAsync(options)).toEqual(bytes);
  });
});
