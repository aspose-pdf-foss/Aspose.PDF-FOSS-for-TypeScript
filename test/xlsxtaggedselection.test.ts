import { expect, it } from 'vitest';
import { createTable, Document } from '../src/index.js';
import { readXlsx } from '../src/xlsxread.js';
import { buildPngRgb } from './helpers/build-embed-images.js';

function selected(doc: Document, page: number) {
  const { sheets } = readXlsx(doc.ToXlsx({ presentation: true, pages: [page] }));
  expect(sheets).toHaveLength(1);
  return {
    values: sheets[0].cells.filter(c => c.value !== '').map(c => [c.row, c.column, c.value]),
    pictures: sheets[0].pictures.map(p => [p.from.row, p.from.column, p.width, p.height]),
  };
}

it('exports just the selected rows of a tagged table authored across pages', () => {
  const doc = Document.New();
  const first = doc.AddPage().page, second = doc.AddPage().page;
  const start = createTable();
  start.addRow(['Item', 'Preview']);
  start.addRow(['First', 'Only page one']);
  const { struct } = first.AddTable(start, 40, 350, { width: 220, tagged: true });
  const continuation = createTable();
  continuation.addRow(['Item', 'Preview']);
  const row = continuation.addRow();
  row.addCell('Second');
  row.addCell('Only page two').setImage(buildPngRgb(), { height: 12 });
  second.AddTable(continuation, 40, 350, { width: 220, tagged: true, structParent: struct });
  expect(selected(doc, 1)).toEqual({
    values: [[0, 0, 'Item'], [0, 1, 'Preview'], [1, 0, 'First'], [1, 1, 'Only page one']],
    pictures: [],
  });
  expect(selected(doc, 2)).toEqual({
    values: [[0, 0, 'Item'], [0, 1, 'Preview'], [1, 0, 'Second'], [1, 1, 'Only page two']],
    pictures: [[1, 1, 24, 12]],
  });
  const [whole] = readXlsx(doc.ToXlsx({ presentation: true, tables: [1] })).sheets;
  expect(whole.cells.filter(c => c.column === 0).map(c => c.value)).toEqual(['Item', 'First', 'Second']);
  expect(whole.pictures.map(p => [p.from.row, p.from.column])).toEqual([[2, 1]]);
  expect(first.GetTables()[0].rowCount).toBe(4);
});

it('retains the occupied column and clips a vertical span at the selected page boundary', () => {
  const doc = Document.New();
  const first = doc.AddPage().page, second = doc.AddPage().page;
  const table = doc.CreateStructTree().Append('Table');
  table.Dict.set('Pg', doc.pageRef(1));
  const firstRow = table.Append('TR'), secondRow = table.Append('TR');
  const group = firstRow.Append('TD');
  group.SetTableAttributes({ rowSpan: 2 });
  first.AddText('Group', 40, 300, { tag: group });
  first.AddText('One', 140, 300, { tag: firstRow.Append('TD') });
  second.AddText('Two', 140, 300, { tag: secondRow.Append('TD') });
  secondRow.Append('TD'); // Empty cell inherits the table's /Pg, alongside page-two text.
  expect(selected(doc, 2)).toEqual({ values: [[0, 1, 'Two']], pictures: [] });
  const [sheet] = readXlsx(doc.ToXlsx({ presentation: true, pages: [1] })).sheets;
  expect(sheet.merges).toEqual([]);
  const [whole] = readXlsx(doc.ToXlsx({ presentation: true })).sheets;
  expect(whole.merges).toEqual([{ row: 0, column: 0, rowSpan: 2, columnSpan: 1 }]);
});

it('selects content by page even when a row and a cell span both pages', () => {
  const doc = Document.New();
  const first = doc.AddPage().page, second = doc.AddPage().page;
  const row = doc.CreateStructTree().Append('Table').Append('TR');
  const left = row.Append('TD'), right = row.Append('TD');
  first.AddText('First half', 40, 300, { tag: left });
  second.AddText('Second half', 40, 300, { tag: left });
  second.AddImage(buildPngRgb(), [100, 280, 24, 12], { tag: left });
  second.AddText('Continuation', 160, 300, { tag: right });
  expect(selected(doc, 1)).toEqual({ values: [[0, 0, 'First half']], pictures: [] });
  expect(selected(doc, 2)).toEqual({
    values: [[0, 0, 'Second half'], [0, 1, 'Continuation']], pictures: [[0, 0, 24, 12]],
  });
});
