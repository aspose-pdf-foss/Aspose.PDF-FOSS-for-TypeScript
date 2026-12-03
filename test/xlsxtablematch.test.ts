import { expect, it } from 'vitest';
import { createTable, Document } from '../src/index.js';
import { readXlsx } from '../src/xlsxread.js';
import { buildBlankPage } from './helpers/build-blank-page.js';
import { buildPngRgb } from './helpers/build-embed-images.js';
import { entry, textOf, unzip } from './helpers/unzip.js';

it('matches a tagged table to its own ruled grid for fills, alignment and picture offsets', () => {
  const doc = Document.Open(buildBlankPage());
  const page = doc.Pages[0];
  for (const [i, top] of [500, 300].entries()) {
    const table = createTable({ border: { width: 1, color: [0, 0, 0] } });
    const row = table.addRow([], { minHeight: 40 });
    row.addCell('First', { align: 'right', background: i ? [0, 1, 0] : [1, 0, 0] });
    row.addCell('Second', { align: 'center' });
    table.addRow(['A', 'B']);
    page.AddTable(table, 50, top, { width: 200, tagged: true });
  }
  // This unmarked image is inside the second table's cell and outside its text box.
  page.AddImage(buildPngRgb(), [57, 270, 12, 8]);
  const borders: [number | undefined, number | undefined][] = [];
  const bytes = doc.ToXlsx({ tables: [2], region: [60, 200, 240, 520], presentation: true, onSkipped(item) {
    if (item.kind === 'cell-style') borders.push([item.row, item.column]);
  } });
  const archive = unzip(bytes);
  expect(entry(archive, 'xl/styles.xml')).toBeDefined();
  const styles = textOf(archive, 'xl/styles.xml');
  expect(styles).toContain('FF00FF00');
  expect(styles).not.toContain('FFFF0000');
  expect(styles).toContain('horizontal="right"');
  expect(styles).toContain('horizontal="center"');
  const [sheet] = readXlsx(bytes).sheets;
  expect(sheet.rowHeights.get(0)).toBe(40);
  expect(sheet.pictures.map(p => p.from)).toEqual([{ column: 0, row: 0, dx: 7, dy: 22 }]);
  expect(borders).toEqual([[1, 1], [1, 2], [2, 1], [2, 2]]);
});

it('carries explicit justified paragraph alignment from a tagged cell', () => {
  const doc = Document.Open(buildBlankPage());
  const table = createTable();
  table.addRow(['Justified text']);
  const { struct } = doc.Pages[0].AddTable(table, 50, 300, { width: 200, tagged: true });
  struct!.Children[0].Children[0].SetLayoutAttributes({ textAlign: 'Justify' });
  const archive = unzip(doc.ToXlsx({ presentation: true }));
  expect(entry(archive, 'xl/styles.xml')).toBeDefined();
  expect(textOf(archive, 'xl/styles.xml')).toContain('horizontal="justify"');
});
