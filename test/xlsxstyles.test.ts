import { describe, expect, it } from 'vitest';
import { buildOoxmlPackage } from '../src/ooxml.js';
import { openOpc } from '../src/opcread.js';
import { LoadLimits } from '../src/loadlimits.js';
import { PdfParseError, ResourceLimitError } from '../src/errors.js';
import { formatXlsxValue, readXlsxStyles } from '../src/xlsxstyles.js';

const book = 'input/workbook.xml';
const limits = LoadLimits.defaults;
function stylesPackage(contents: string, strict = false, external = false) {
  const ns = strict ? 'http://purl.oclc.org/ooxml/spreadsheetml/main' : 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';
  const rel = strict ? 'http://purl.oclc.org/ooxml/officeDocument/relationships' : 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
  const part = (path: string, xml: string) => ({ path, bytes: new TextEncoder().encode(xml), contentType: 'application/xml' });
  return openOpc(buildOoxmlPackage([
    part(book, '<workbook/>'),
    part('visual/cells.xml', `<styleSheet xmlns="${ns}">${contents}</styleSheet>`),
  ], [{ source: book, id: 'sx', type: rel + '/styles', target: '../visual/cells.xml', external }]));
}

describe('SpreadsheetML cell styles', () => {
  it.each([false, true])('resolves the styles relationship and indexed visual properties, strict=%s', strict => {
    const pkg = stylesPackage(`<fonts><font/><font><name val="Times New Roman"/><b/><i/><sz val="14"/>
        <color rgb="FFFF0000"/><u/><strike val="1"/></font></fonts>
      <fills><fill/><fill><patternFill patternType="solid"><fgColor rgb="FF00FF00"/></patternFill></fill></fills>
      <borders><border/><border><bottom style="medium"><color rgb="FF0000FF"/></bottom></border></borders>
      <cellXfs><xf/><xf fontId="1" fillId="1" borderId="1"><alignment horizontal="right" vertical="center"/></xf></cellXfs>`, strict);
    expect(readXlsxStyles(pkg, book, limits)[1].text).toEqual({
      font: 'Times-BoldItalic', fontSize: 14, color: [1, 0, 0], underline: true, strikethrough: true,
      background: [0, 1, 0], align: 'right', valign: 'center',
      border: { width: 1.5, color: [0, 0, 1], sides: { bottom: true } },
    });
  });

  it('uses the parent style when an xf disables direct formatting', () => {
    const pkg = stylesPackage(`<fonts><font><name val="Calibri"/></font><font><name val="Courier New"/><b val="false"/><i/></font></fonts>
      <cellStyleXfs><xf fontId="1" numFmtId="9"><alignment horizontal="center"/></xf></cellStyleXfs>
      <cellXfs><xf xfId="0" fontId="0" applyFont="0" numFmtId="0" applyNumberFormat="false"/></cellXfs>`);
    const [style] = readXlsxStyles(pkg, book, limits);
    expect(style.text.font).toBe('Courier-Oblique');
    expect(style.text.align).toBe('center');
    expect(formatXlsxValue(0.1, style, false)).toBe('10%');
  });

  it('formats numeric cells with common built-in and custom formats while preserving string caches', () => {
    const pkg = stylesPackage(`<numFmts><numFmt numFmtId="164" formatCode="0.0#%"/>
      <numFmt numFmtId="165" formatCode="[Red][&lt;0]0"/>
      <numFmt numFmtId="166" formatCode="00000"/></numFmts>
      <cellXfs><xf numFmtId="4"/><xf numFmtId="164"/><xf numFmtId="165"/><xf numFmtId="166"/></cellXfs>`);
    const styles = readXlsxStyles(pkg, book, limits);
    expect(formatXlsxValue(-1234.5, styles[0], false)).toBe('-1,234.50');
    expect(formatXlsxValue(0.125, styles[1], false)).toBe('12.5%');
    expect(formatXlsxValue(0.1256, styles[1], false)).toBe('12.56%');
    expect(formatXlsxValue(-1.25, styles[2], false)).toBe('-1.25');
    expect(formatXlsxValue(27, styles[3], false)).toBe('00027');
    expect(formatXlsxValue('00123', styles[0], false)).toBe('00123');
    expect(formatXlsxValue(false, undefined, false)).toBe('FALSE');
    expect(formatXlsxValue(null, undefined, false)).toBe('');
  });

  it('formats serial dates in either epoch, including the Excel leap day and clock minutes', () => {
    const pkg = stylesPackage(`<numFmts><numFmt numFmtId="164" formatCode="yyyy-mm-dd hh:mm:ss"/></numFmts>
      <cellXfs><xf numFmtId="164"/><xf numFmtId="18"/><xf numFmtId="15"/></cellXfs>`);
    const [dateTime, clock, shortDate] = readXlsxStyles(pkg, book, limits);
    expect(formatXlsxValue(59.5, dateTime, false)).toBe('1900-02-28 12:00:00');
    expect(formatXlsxValue(60, dateTime, false)).toBe('1900-02-29 00:00:00');
    expect(formatXlsxValue(61, shortDate, false)).toBe('1-Mar-00');
    expect(formatXlsxValue(0, dateTime, true)).toBe('1904-01-01 00:00:00');
    expect(formatXlsxValue(0.75, clock, false)).toBe('6:00 PM');
    expect(formatXlsxValue(1e80, dateTime, true)).toBe('1e+80');
  });

  it('reads only internal style parts using the supplied XML limits', () => {
    expect(() => readXlsxStyles(stylesPackage('', false, true), book, limits)).toThrow(PdfParseError);
    expect(() => readXlsxStyles(stylesPackage('<fonts><font><name/></font></fonts>'), book,
      limits.with({ maxNestingDepth: 2 }))).toThrow(ResourceLimitError);
  });
});
