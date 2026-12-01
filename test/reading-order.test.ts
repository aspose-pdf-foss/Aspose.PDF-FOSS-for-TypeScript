import { describe, expect, it } from 'vitest';
import { Document, PageFormat, createTable } from '../src/index.js';
import { encodePng } from '../src/pngencode.js';
import { buildTextAndImagePage } from './helpers/build-edit-pdf.js';
import { buildTaggedTablePdf } from './helpers/build-tagged-table-pdf.js';
import { buildTablePdf, hline, text, vline } from './helpers/build-table-pdf.js';

const image = () => encodePng(1, 1, Uint8Array.of(0, 0, 0), 'rgb');

describe('Document.ExportReadingOrder', () => {
  it('uses the tag order and preserves list and figure content', () => {
    const doc = Document.New(PageFormat.custom(300, 300));
    const page = doc.Pages[0];
    const root = doc.CreateStructTree().Append('Document');
    const heading = root.Append('H2');
    const figure = root.Append('Figure');
    figure.Alt = 'Black sample';
    const list = root.Append('L');
    const item = list.Append('LI');
    page.AddText('First item', 24, 230, { tag: item.Append('LBody') });
    page.AddImage(image(), [30, 95, 25, 25], { tag: figure });
    page.AddText('A heading', 24, 160, { tag: heading });

    const reopened = Document.Open(doc.Save());
    const result = reopened.ExportReadingOrder({ includeAssets: true });
    expect(result.version).toBe(1);
    expect(result.blocks.map(b => b.kind)).toEqual(['heading', 'figure', 'list']);
    expect(result.blocks.every(b => b.source === 'tagged')).toBe(true);
    expect(result.blocks[0]).toMatchObject({ level: 2, text: 'A heading',
      locations: [{ page: 1, bbox: [24, 160, expect.any(Number), expect.any(Number)] }] });
    expect(result.blocks[1]).toMatchObject({ alt: 'Black sample', locations: [{ page: 1, bbox: [30, 95, 55, 120] }],
      assetIds: [result.assets[0]?.id] });
    expect(result.blocks[2]).toMatchObject({ items: [{ blocks: [{ kind: 'paragraph', text: 'First item' }] }] });
    expect(result.assets).toHaveLength(1);
    expect(result.assets[0]).toMatchObject({ mediaType: 'image/png', data: expect.any(String) });
    expect(JSON.stringify(reopened.ExportReadingOrder({ includeAssets: true }))).toBe(JSON.stringify(result));
  });

  it('keeps a tagged paragraph spanning two pages as one record', () => {
    const doc = Document.New(PageFormat.custom(300, 300));
    const tag = doc.CreateStructTree().Append('P');
    doc.Pages[0].AddText('Page one ', 20, 200, { tag });
    doc.AddPage(PageFormat.custom(300, 300)).page.AddText('page two', 30, 100, { tag });
    const { blocks } = Document.Open(doc.Save()).ExportReadingOrder();
    expect(blocks).toHaveLength(1);
    expect(blocks[0]).toMatchObject({ kind: 'paragraph', source: 'tagged', text: 'Page one page two',
      locations: [
        { page: 1, bbox: [20, 200, expect.any(Number), expect.any(Number)] },
        { page: 2, bbox: [30, 100, expect.any(Number), expect.any(Number)] },
      ] });
  });

  it('locates text and a nested figure separately when they occupy different pages', () => {
    const format = PageFormat.custom(300, 300);
    const doc = Document.New(format);
    const paragraph = doc.CreateStructTree().Append('P');
    doc.Pages[0].AddText('Before', 20, 200, { tag: paragraph });
    const figure = paragraph.Append('Figure');
    figure.Alt = 'Between pages';
    doc.AddPage(format).page.AddImage(image(), [30, 95, 25, 25], { tag: figure });
    doc.AddPage(format).page.AddText('After', 40, 100, { tag: paragraph });

    const { blocks } = Document.Open(doc.Save()).ExportReadingOrder();
    expect(blocks.map(b => b.kind)).toEqual(['paragraph', 'figure', 'paragraph']);
    expect(blocks.map(b => b.locations.map(l => l.page))).toEqual([[1], [2], [3]]);
    expect(blocks[0]).toMatchObject({ text: 'Before' });
    expect(blocks[2]).toMatchObject({ text: 'After' });
  });

  it('projects tagged rows and cells into plain data with their spans', () => {
    const { blocks } = Document.Open(buildTaggedTablePdf()).ExportReadingOrder();
    expect(blocks).toHaveLength(1);
    expect(blocks[0]).toMatchObject({
      kind: 'table', summary: 'Employee directory', rowCount: 4, colCount: 3,
      locations: [{ page: 1, bbox: [50, 265, expect.any(Number), expect.any(Number)] }],
      rows: [
        { section: 'head', cells: [{ text: 'Name', isHeader: true }, { text: 'Info', colSpan: 2 }] },
        { section: 'body', cells: [{ text: 'Alice' }, { text: '30' }, { text: 'NYC' }] },
        { section: 'body', cells: [{ text: 'Bob', rowSpan: 2 }, { text: '25' }, { text: 'LA' }] },
        { section: 'body', cells: [{ text: '40', col: 1 }, { text: 'SF', col: 2 }] },
      ],
    });
  });

  it('keeps tagged figures within their table cells', () => {
    const doc = Document.New(PageFormat.custom(300, 300));
    const table = createTable();
    table.addRow().addCell('').setImage(image(), { alt: 'Cell sample', height: 12 });
    doc.Pages[0].AddTable(table, 20, 200, { width: 120, tagged: true });
    const { blocks, assets } = Document.Open(doc.Save()).ExportReadingOrder({ includeAssets: true });
    expect(blocks).toHaveLength(1);
    expect(blocks[0]).toMatchObject({ kind: 'table', rows: [{ cells: [{ figures: [{
      kind: 'figure', source: 'tagged', alt: 'Cell sample', assetIds: [assets[0]?.id],
      locations: [{ page: 1, bbox: expect.any(Array) }],
    }] }] }] });
    expect(assets).toHaveLength(1);
  });

  it('keeps a tagged figure caption alongside its alt text', () => {
    const doc = Document.New(PageFormat.custom(300, 300));
    const figure = doc.CreateStructTree().Append('Figure');
    figure.Alt = 'Black sample';
    doc.Pages[0].AddImage(image(), [30, 95, 25, 25], { tag: figure });
    doc.Pages[0].AddText('Sample A', 30, 80, { tag: figure.Append('Caption') });
    expect(Document.Open(doc.Save()).ExportReadingOrder().blocks).toMatchObject([
      { kind: 'figure', alt: 'Black sample', caption: 'Sample A' },
    ]);
  });

  it('keeps a table figure caption out of the surrounding cell text', () => {
    const doc = Document.New(PageFormat.custom(300, 300));
    const cell = doc.CreateStructTree().Append('Table').Append('TR').Append('TD');
    const figure = cell.Append('Figure');
    const page = doc.Pages[0];
    page.AddImage(image(), [30, 95, 25, 25], { tag: figure });
    page.AddText('Sample A', 30, 80, { tag: figure.Append('Caption') });
    page.AddText('Cell body', 30, 60, { tag: cell });
    expect(Document.Open(doc.Save()).ExportReadingOrder().blocks).toMatchObject([
      { kind: 'table', rows: [{ cells: [{ text: 'Cell body', figures: [{ caption: 'Sample A' }] }] }] },
    ]);
  });

  it.each([true, false])('reports page-space bounds for rotated text (tagged: %s)', tagged => {
    const doc = Document.New(PageFormat.custom(300, 300));
    const tag = tagged ? doc.CreateStructTree().Append('P') : undefined;
    doc.Pages[0].AddText('Rotate', 175, 100, { tag, rotate: 90, fontSize: 12 });
    const { blocks } = Document.Open(doc.Save()).ExportReadingOrder();
    expect(blocks).toHaveLength(1);
    const loc = blocks[0].locations[0];
    expect(loc?.page).toBe(1);
    expect(loc?.bbox?.[0]).toBeCloseTo(163);
    expect(loc?.bbox?.[1]).toBeCloseTo(100);
    expect(loc?.bbox?.[2]).toBeCloseTo(175);
    expect(loc?.bbox?.[3]).toBeGreaterThan(130);
  });

  it('keeps prose beside a table and emits its cells only in the table record', () => {
    const stream =
      hline(20, 120, 200) + hline(20, 120, 180) + hline(20, 120, 160)
      + vline(20, 160, 200) + vline(70, 160, 200) + vline(120, 160, 200)
      + text(25, 187, 'Name') + text(75, 187, 'Value')
      + text(25, 167, 'Alpha') + text(75, 167, '42')
      + text(170, 187, 'Comment beside the table.');
    const { blocks } = Document.Open(buildTablePdf(stream)).ExportReadingOrder();
    expect(blocks.map(b => b.kind)).toEqual(['table', 'paragraph']);
    expect(blocks[1]).toMatchObject({ text: 'Comment beside the table.' });
  });

  it('keeps staggered two-column prose out of inferred tables', () => {
    const doc = Document.New(PageFormat.custom(300, 300));
    const page = doc.Pages[0];
    page.AddText('Left one', 20, 250, { fontSize: 10 });
    page.AddText('Left two', 20, 218, { fontSize: 10 });
    page.AddText('Right one', 235, 242, { fontSize: 10 });
    page.AddText('Right two', 235, 208, { fontSize: 10 });

    const reopened = Document.Open(doc.Save());
    const { blocks } = reopened.ExportReadingOrder();
    const paragraphs = blocks.filter(block => block.kind === 'paragraph');
    expect.soft(reopened.Pages[0].GetTables()).toEqual([]);
    expect.soft(blocks).toEqual(paragraphs);
    expect(paragraphs.map(block => block.text).join(' ').split(/\s+/).sort())
      .toEqual('Left one Left two Right one Right two'.split(' ').sort());
  });

  it('places inferred figures and tables between text blocks and deduplicates asset bytes', () => {
    const content = [
      'BT /F1 11 Tf 20 30 Td (Final paragraph below the table.) Tj ET',
      'q 20 0 0 30 25 65 cm /Im0 Do Q',
      'BT /F1 11 Tf 20 230 Td (A paragraph between figure placements.) Tj ET',
      'q 30 0 0 20 25 253 cm /Im0 Do Q',
      'BT /F1 24 Tf 20 280 Td (Title) Tj ET',
    ].join('\n');
    const doc = Document.Open(buildTextAndImagePage(content));
    const table = createTable({ fontSize: 11, border: { width: 0.75, color: [0, 0, 0] } });
    table.addRow(['Name', 'Value']);
    table.addRow(['Alpha', '42']);
    doc.Pages[0].AddTable(table, 20, 175, { width: 120 });
    const result = doc.ExportReadingOrder({ includeAssets: true });
    expect(result.blocks.map(b => b.kind)).toEqual(['heading', 'figure', 'paragraph', 'table', 'figure', 'paragraph']);
    expect(result.blocks.every(b => b.source === 'inferred' && b.locations[0]?.page === 1)).toBe(true);
    expect(result.assets).toHaveLength(1);
    expect(result.blocks[1]).toMatchObject({ alt: '', assetIds: [result.assets[0].id],
      locations: [{ page: 1, bbox: [25, 253, 55, 273] }] });
    expect(result.blocks[4]).toMatchObject({ assetIds: [result.assets[0].id],
      locations: [{ page: 1, bbox: [25, 65, 45, 95] }] });
    expect(result.blocks[3]).toMatchObject({ rows: [
      { cells: [{ text: 'Name' }, { text: 'Value' }] },
      { cells: [{ text: 'Alpha' }, { text: '42' }] },
    ] });
    expect(JSON.stringify(doc.ExportReadingOrder({ includeAssets: true }))).toBe(JSON.stringify(result));
    const noAssets = doc.ExportReadingOrder();
    expect(noAssets.assets).toEqual([]);
    expect(noAssets.blocks[1]).toMatchObject({ assetIds: [] });
  });
});
