import { expect, it } from 'vitest';
import { createTable, Document } from '../src/index.js';
import { appendContent } from '../src/pagecontent.js';
import { name, type PdfDict, type PdfObject } from '../src/types.js';
import { buildBlankPage } from './helpers/build-blank-page.js';
import { buildPngRgb } from './helpers/build-embed-images.js';
import { buildNestedHeaderPdf } from './helpers/build-xlsx-table-pdf.js';
import { entry, textOf, unzip } from './helpers/unzip.js';

it('exports cell layout attributes, header emphasis and the italic body face', () => {
  const doc = Document.Open(buildBlankPage());
  const builder = createTable({ font: 'Helvetica' });
  const row = builder.addRow();
  row.addCell('Header', { header: true });
  row.addCell('Body', { font: 'Helvetica-Oblique' });
  const result = doc.Pages[0].AddTable(builder, 50, 300, { width: 200, tagged: true });
  const [header, body] = result.struct!.Children[0].Children;
  header.SetLayoutAttributes({ backgroundColor: [0.2, 0.4, 0.6], textAlign: 'Center' });
  body.SetLayoutAttributes({ textAlign: 'Start', writingMode: 'RlTb' });
  const zip = unzip(doc.ToXlsx({ presentation: true }));
  const styles = entry(zip, 'xl/styles.xml');
  expect(styles).toBeDefined();
  const xml = new TextDecoder().decode(styles!.bytes);
  expect(xml).toContain('FF336699');
  expect(xml).toMatch(/<b\b/);
  expect(xml).toMatch(/<i\b/);
  expect(xml).toContain('horizontal="center"');
  expect(xml).toContain('horizontal="right"');
});

it('assigns the raster inside a nested grid to its own sheet at a cell-relative offset', () => {
  const doc = Document.Open(buildNestedHeaderPdf());
  doc.Pages[0].AddImage(buildPngRgb(), [205, 182, 12, 8]);
  const zip = unzip(doc.ToXlsx({ pages: [1], presentation: true }));
  expect(entry(zip, 'xl/drawings/drawing1.xml')).toBeUndefined();
  expect(entry(zip, 'xl/drawings/drawing2.xml')).toBeDefined();
  const xml = textOf(zip, 'xl/drawings/drawing2.xml');
  expect(xml).toContain('<xdr:oneCellAnchor>');
  expect(xml).toContain('<xdr:col>1</xdr:col><xdr:colOff>63500</xdr:colOff>');
  expect(xml).toContain('<xdr:row>1</xdr:row><xdr:rowOff>127000</xdr:rowOff>');
  expect(xml).toContain('cx="152400" cy="101600"');
});

it.each([false, true])('keeps the tagged picture beyond the caption bbox (Form = %s)', throughForm => {
  const doc = Document.Open(buildBlankPage());
  const builder = createTable();
  const row = builder.addRow();
  row.addCell('Name');
  row.addCell('Logo').setImage(buildPngRgb(), { height: 24, align: 'right' });
  const page = doc.Pages[0];
  const table = page.AddTable(builder, 50, 300, { width: 200, tagged: true });
  if (throughForm) {
    const objects = doc.resolve(page.Resources!.get('XObject')) as PdfDict;
    const [key, image] = [...objects][0];
    const form = (ops: string) => doc.allocObject({
      kind: 'stream', raw: new TextEncoder().encode(ops),
      dict: new Map<string, PdfObject>([['Subtype', name('Form')], ['BBox', [0, 0, 1, 1]],
        ['Resources', new Map([['XObject', new Map([['Raster', image]])]])]]),
    });
    // The existing Figure MCID surrounds this Form's Do. The Form inherits it.
    objects.set(key, form('/Raster Do'));
    // Another Form declares the same integer in its own marked-content scope.
    // Its untagged page-level drawing belongs to neither cell.
    const [left, right] = table.struct!.Children[0].Children;
    const figure = right.Children[0];
    const item = figure.ContentItems[0];
    expect(item.kind).toBe('mcid');
    if (item.kind !== 'mcid') throw new Error('Missing fixture figure MCID');
    const other = form('/Figure << /MCID ' + item.mcid + ' >> BDC /Raster Do EMC');
    objects.set('Other', other);
    // The left cell has a reference to the Form-local MCID. It must not
    // capture the right cell's page-level picture with the same integer.
    const kids = left.Dict.get('K')!;
    left.Dict.set('K', [...(Array.isArray(kids) ? kids : [kids]),
      new Map<string, PdfObject>([['Type', name('MCR')], ['Stm', other], ['MCID', item.mcid]])]);
    appendContent(doc, page, new TextEncoder().encode('q 20 0 0 20 20 20 cm /Other Do Q'));
  }
  const zip = unzip(doc.ToXlsx({ presentation: true }));
  expect(entry(zip, 'xl/drawings/drawing1.xml')).toBeDefined();
  const drawing = textOf(zip, 'xl/drawings/drawing1.xml');
  expect(drawing).toContain('<xdr:col>1</xdr:col>');
  expect(drawing.match(/<xdr:oneCellAnchor>/g)).toHaveLength(1);
});
