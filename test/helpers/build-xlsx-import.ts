import { buildOoxmlPackage, type OoxmlPart, type OoxmlRelationship } from '../../src/ooxml.js';
import { solidPng } from './solid-png.js';

const main = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';
const rel = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const art = 'http://schemas.openxmlformats.org/drawingml/2006/main';
const xdr = 'http://schemas.openxmlformats.org/drawingml/2006/spreadsheetDrawing';
const spreadsheet = 'application/vnd.openxmlformats-officedocument.spreadsheetml.';
const book = 'xl/workbook.xml';
const sales = 'xl/worksheets/sheet3.xml';
const drawing = 'xl/drawings/sales.xml';

function xml(path: string, contentType: string, contents: string): OoxmlPart {
  return { path, contentType, bytes: new TextEncoder().encode(contents) };
}

function link(source: string, id: string, role: string, target: string): OoxmlRelationship {
  return { source, id, type: `${rel}/${role}`, target };
}

function inline(ref: string, value: string): string {
  return `<c r="${ref}" t="inlineStr"><is><t>${value}</t></is></c>`;
}

/** Sheet file order differs from display order. The sales picture starts at
 * B4 plus (7, 5) pt and measures 16 by 9 pt, in DrawingML's 12,700 EMUs/pt. */
export function buildXlsxImport(extraFinalRows = '', finalColumns = '', wrapStyledCells = false): Uint8Array {
  const styles = `<styleSheet xmlns="${main}">
    <fonts count="2"><font><sz val="11"/><name val="Arial"/></font>
      <font><b/><sz val="13"/><color rgb="FFFF0000"/><name val="Arial"/></font></fonts>
    <fills count="3"><fill><patternFill patternType="none"/></fill>
      <fill><patternFill patternType="gray125"/></fill>
      <fill><patternFill patternType="solid"><fgColor rgb="FFFFFF00"/></patternFill></fill></fills>
    <borders count="1"><border/></borders>
    <cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>
    <cellXfs count="2"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>
      <xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1">
        ${wrapStyledCells ? '<alignment wrapText="1"/>' : ''}</xf></cellXfs>
  </styleSheet>`;
  const salesXml = `<worksheet xmlns="${main}" xmlns:r="${rel}">
    <cols><col min="1" max="1" width="10" customWidth="1"/><col min="2" max="2" width="18" customWidth="1"/></cols>
    <sheetData>
      <row r="1" ht="26" customHeight="1"><c r="A1" s="1" t="inlineStr"><is><t>Sales</t></is></c></row>
      <row r="2" ht="20" customHeight="1">${inline('A2', 'Left')}${inline('B2', 'Right')}</row>
      <row r="3" ht="32" customHeight="1"><c r="A3"><f>40+2</f><v>42</v></c></row>
      <row r="4" ht="28" customHeight="1">${inline('A4', 'Next')}</row>
    </sheetData>
    <mergeCells count="1"><mergeCell ref="A1:B1"/></mergeCells><drawing r:id="stamp"/>
  </worksheet>`;
  const drawingXml = `<xdr:wsDr xmlns:xdr="${xdr}" xmlns:a="${art}" xmlns:r="${rel}">
    <xdr:oneCellAnchor><xdr:from><xdr:col>1</xdr:col><xdr:colOff>88900</xdr:colOff>
      <xdr:row>3</xdr:row><xdr:rowOff>63500</xdr:rowOff></xdr:from>
      <xdr:ext cx="203200" cy="114300"/><xdr:pic>
        <xdr:nvPicPr><xdr:cNvPr id="1" name="Stamp"/><xdr:cNvPicPr/></xdr:nvPicPr>
        <xdr:blipFill><a:blip r:embed="ink"/><a:stretch><a:fillRect/></a:stretch></xdr:blipFill>
        <xdr:spPr><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></xdr:spPr>
      </xdr:pic><xdr:clientData/></xdr:oneCellAnchor>
  </xdr:wsDr>`;
  return buildOoxmlPackage([
    xml(book, spreadsheet + 'sheet.main+xml', `<workbook xmlns="${main}" xmlns:r="${rel}"><sheets>
      <sheet name="Sales" sheetId="3" r:id="sales"/><sheet name="Empty" sheetId="2" r:id="empty"/>
      <sheet name="End" sheetId="1" r:id="end"/></sheets></workbook>`),
    xml('xl/worksheets/sheet1.xml', spreadsheet + 'worksheet+xml', `<worksheet xmlns="${main}">${finalColumns}<sheetData>
      <row r="1">${inline('A1', 'Last')}</row>${extraFinalRows}</sheetData></worksheet>`),
    xml('xl/worksheets/sheet2.xml', spreadsheet + 'worksheet+xml', `<worksheet xmlns="${main}"><sheetData/></worksheet>`),
    xml(sales, spreadsheet + 'worksheet+xml', salesXml),
    xml('xl/styles.xml', spreadsheet + 'styles+xml', styles),
    xml(drawing, 'application/vnd.openxmlformats-officedocument.drawing+xml', drawingXml),
    { path: 'xl/media/stamp.png', contentType: 'image/png', bytes: solidPng(2, 2, [0, 0, 255]) },
  ], [
    link('', 'book', 'officeDocument', book),
    link(book, 'end', 'worksheet', 'worksheets/sheet1.xml'),
    link(book, 'empty', 'worksheet', 'worksheets/sheet2.xml'),
    link(book, 'sales', 'worksheet', 'worksheets/sheet3.xml'),
    link(book, 'styles', 'styles', 'styles.xml'),
    link(sales, 'stamp', 'drawing', '../drawings/sales.xml'),
    link(drawing, 'ink', 'image', '../media/stamp.png'),
  ]);
}
