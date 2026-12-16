import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { Document, LoadLimits, PageFormat, PdfParseError, ResourceLimitError, UnsupportedFeatureError } from '../src/index.js';
import { solidPng } from './helpers/solid-png.js';

const fixture = readFileSync(new URL('./fixtures/layout-xml/layout.xml', import.meta.url));
const logo = solidPng(6, 2, [0, 0, 255]);
const template = (body: string) => '<Document xmlns="Aspose.Pdf"><Page>' + body + '</Page></Document>';

it('appends the C# SaveXml pages with their sizes, merged cells, vector fill and relative image', () => {
  const doc = Document.New(PageFormat.Letter);
  const added = doc.BindXml(fixture, { resolveImage: file => file === 'images/logo.png' ? logo : undefined });
  expect(added.map(p => p.Number)).toEqual([2, 3]);
  const pages = Document.Open(doc.Save()).Pages;
  expect(pages.map(p => p.MediaBox)).toEqual([[0, 0, 612, 792], [0, 0, 360.5, 420], [0, 0, 500, 300]]);
  const page = pages[1];
  expect(page.GetText().match(/Parts & costs/g)).toHaveLength(1);
  const title = page.GetTextFragments()[0];
  expect(title).toMatchObject({ fontSize: 16, fontName: 'Helvetica-Bold' });
  expect(title.quad[0]).toBeCloseTo(25);
  expect(title.quad[3]).toBeCloseTo(385);
  // Check the authored borders independently of table detection.
  const cells = page.GetPaths().filter(p => p.stroke && !p.fill).map(p => p.bbox);
  expect(cells).toHaveLength(4);
  const box = (text: string) => {
    const [x, y] = page.GetTextFragments().find(f => f.text === text)!.quad;
    return cells.find(([l, b, r, t]) => x > l && x < r && y > b && y < t)!;
  };
  const wide = box('Wide'), tall = box('Tall'), rightCell = box('Right'), below = box('Below');
  expect([wide[0], wide[2]]).toEqual([25, 295]);
  expect(tall).toEqual([25, below[1], 145, wide[1]]);
  expect(rightCell).toEqual([145, below[3], 295, wide[1]]);
  expect([below[0], below[2]]).toEqual([145, 295]);
  // 3b8f: the body belongs to the same grid as the full-width header.
  const tables = page.GetTables();
  expect(tables).toHaveLength(1);
  expect(tables[0]).toMatchObject({
    rowCount: 3, colCount: 2,
    rows: [
      { cells: [{ text: 'Wide', col: 0, colSpan: 2, rowSpan: 1 }] },
      { cells: [{ text: 'Tall', col: 0, colSpan: 1, rowSpan: 2 }, { text: 'Right', col: 1, rowSpan: 1, colSpan: 1 }] },
      { cells: [{ text: 'Below', col: 1, rowSpan: 1, colSpan: 1 }] },
    ],
  });
  for (const row of tables[0].rows) for (const cell of row.cells) expect(cell.tables).toBeUndefined();
  const red = page.GetPaths().find(p => p.fill?.rgb.join() === '255,0,0')!;
  expect(red.bbox[0]).toBeCloseTo(30);
  expect(red.bbox[2]).toBeCloseTo(100);
  const [image] = page.GetImagePlacements();
  const [left, bottom, right, top] = image.bounds;
  expect([left, right, top - bottom]).toEqual([25, 67, 17]);
  expect(top).toBeCloseTo(red.bbox[1] - 3);
  expect(image.dpiX).toBeCloseTo(6 * 72 / 42);
  expect(pages[2].GetText()).toBe('');
});

it('positions graph coordinates from the bottom left after a page break', () => {
  const pages = Document.New().BindXml(template(
    '<PageInfo Width="200" Height="100"><Margin Left="10" Right="10" Top="10" Bottom="10"/></PageInfo>' +
    '<TextFragment Text="Before"/><Graph Width="100" Height="75" HorizontalAlignment="Right">' +
    '<Line PositionArray="0,1 70,1"><GraphInfo Color="blue" LineWidth="2"/></Line>' +
    '<Circle PosX="20" PosY="25" Radius="10"/><Ellipse Left="30" Bottom="30" Width="40" Height="15"/></Graph>'));
  expect(pages).toHaveLength(2);
  const [line, circle, ellipse] = pages[1].GetPaths();
  expect(line.bbox).toEqual([90, 16, 160, 16]);
  expect(line.stroke?.rgb).toEqual([0, 0, 255]);
  expect(line.lineWidth).toBe(2);
  expect(circle.bbox).toEqual([100, 30, 120, 50]);
  expect(ellipse.bbox).toEqual([120, 45, 160, 60]);
});

it('keeps literal generator tokens in SaveXml segments and expands them in authored templates', () => {
  const body = '<TextFragment><TextSegment>A#$NLB</TextSegment></TextFragment>';
  expect(Document.New().BindXml(template(body))[0].GetText()).toMatch(/A\s+B/);
  const xml = '<Document RoundTrip="true"><Page>' + body + '</Page></Document>';
  expect(Document.New().BindXml(xml)[0].GetText()).toContain('A#$NLB');
});

it('uses the generator defaults and inherits individual document margin sides', () => {
  const [plain, override] = Document.New().BindXml('<Document RoundTrip="true">' +
    '<DocumentPageInfo><Margin Top="50"/></DocumentPageInfo>' +
    '<Page><TextFragment Text="First"/></Page><Page><PageInfo><Margin Left="42"/></PageInfo>' +
    '<TextFragment Text="Second"/></Page></Document>');
  expect(plain.MediaBox).toEqual([0, 0, 595, 842]);
  expect(plain.GetTextFragments()[0].quad[0]).toBe(90);
  expect(override.GetTextFragments()[0].quad[0]).toBe(42);
  expect(override.GetTextFragments()[0].quad[3]).toBe(792);
});

it('inherits page defaults, uses generator length units and carries numbering across pages', () => {
  const doc = Document.New();
  const [first, second] = doc.BindXml('<Document xmlns="Aspose.Pdf">' +
    '<PageInfo Width="4in" Height="20cm"><Margin Left="15mm" Top="20px" Right="0" Bottom="0"/>' +
    '<DefaultTextState Font="Courier" FontSize="13pt"/></PageInfo>' +
    '<Page><Heading Level="1" IsAutoSequence="true"><TextSegment>Top</TextSegment></Heading></Page>' +
    '<Page><PageInfo IsLandscape="true"/><Heading Level="+2" IsAutoSequence="true"><TextSegment>Sub</TextSegment></Heading>' +
    '<TextFragment><TextState FontStyle="+1"/><TextSegment>Styled</TextSegment>' +
    '<TextSegment><TextState FontStyle="2"/>Italic</TextSegment></TextFragment></Page></Document>');
  expect(first.MediaBox).toEqual([0, 0, 288, 574]);
  expect(second.MediaBox).toEqual([0, 0, 574, 288]);
  expect(first.GetTextFragments()[0].quad[0]).toBeCloseTo(43.05);
  expect(second.GetText()).toMatch(/1\.1\s*Sub/);
  const runs = second.GetTextFragments();
  expect(runs.find(r => r.text === 'Styled')).toMatchObject({ fontName: 'Courier-Bold', fontSize: 13 });
  expect(runs.find(r => r.text === 'Italic')?.fontName).toBe('Courier-BoldOblique');
});

it('paginates a table with a signed repeating header count and span', () => {
  const [first, ...rest] = Document.New().BindXml(template(
    '<PageInfo Width="200" Height="100"><Margin Left="8" Right="8" Top="8" Bottom="8"/></PageInfo>' +
    '<Table ColumnWidths="80 80" RepeatingRowsCount="+1"><Row><Cell ColSpan="+2"><TextFragment Text="Header"/></Cell></Row>' +
    '<Row><Cell><TextFragment Text="A"/></Cell><Cell><TextFragment Text="B"/></Cell></Row>'.repeat(10) + '</Table>'));
  expect(rest.length).toBeGreaterThan(0);
  for (const page of [first, ...rest]) expect(page.GetText()).toContain('Header');
});

it('resolves a caller font and inlined image and preserves height-only image proportions', () => {
  const doc = Document.New();
  doc.BindXml(template('<TextFragment><TextState Font="Local"/><TextSegment>ΩЖ</TextSegment></TextFragment>' +
    '<Image FixHeight="12"><Data>' + Buffer.from(logo).toString('base64') + '</Data></Image>'),
    { resolveFont: name => name === 'Local' ? readFileSync('fonts/LiberationSerif-Regular.ttf') : undefined });
  const [page] = Document.Open(doc.Save()).Pages;
  expect(page.GetText()).toContain('ΩЖ');
  const [x, y, x1, y1] = page.GetImagePlacements()[0].bounds;
  expect([x1 - x, y1 - y]).toEqual([36, 12]);
});

it('rejects a missing resource or unsupported content on a later page without appending earlier pages', () => {
  const doc = Document.New(PageFormat.A4);
  const before = doc.Save();
  for (const body of ['<Image File="missing.png"/>', '<FloatingBox/>', '<Graph RotationAngle="20"/>',
    '<TextFragment><TextState Font="Unknown"/><TextSegment>Hi</TextSegment></TextFragment>']) {
    expect(() => doc.BindXml(template('<TextFragment Text="ok"/></Page><Page>' + body))).toThrow(UnsupportedFeatureError);
    expect(doc.Save()).toEqual(before);
  }
});

it.each(['<Page/>', '<!DOCTYPE Document><Document/>', template('') + '<extra/>',
  '<Document><PageInfo/><DocumentPageInfo/><Page/></Document>', '<Document RoundTrip="maybe"><Page/></Document>',
  template('<PageInfo Width="12ptjunk"/>'), template('<PageInfo Width="0"/>'),
  template('<Image><Data>???</Data></Image>'), template('<Table><Row><Cell RowSpan="-1"/></Row></Table>'),
  template('<Table ColumnWidths="10"><Row><Cell ColSpan="2"/></Row></Table>')])('rejects invalid layout %s', xml => {
  expect(() => Document.New().BindXml(xml)).toThrow(PdfParseError);
});

it('bounds XML, expanded table slots, image pixels and total resource bytes', () => {
  const doc = Document.New();
  const limits = LoadLimits.defaults.with({ maxContainerItems: 20, maxNestingDepth: 6, maxImagePixels: 10 });
  for (const xml of [template('<Table><Row><Cell ColSpan="1000000000"/></Row></Table>'),
    template('<TextFragment/>'.repeat(20)), template('<Table><Row><Cell><TextFragment><TextSegment>X</TextSegment></TextFragment></Cell></Row></Table>'),
    template('<Image File="logo.png"/>')]) {
    expect(() => doc.BindXml(xml, { limits, resolveImage: () => logo })).toThrow(ResourceLimitError);
  }
  expect(() => doc.BindXml(template('<Image File="a"/><Image File="b"/>'), {
    limits: LoadLimits.defaults.with({ maxTotalDecodedBytes: logo.length + 1 }), resolveImage: () => logo,
  })).toThrow(ResourceLimitError);
  expect(doc.Pages).toHaveLength(0);
});
