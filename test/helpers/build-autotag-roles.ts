import { buildTablePdf, text } from './build-table-pdf.js';
import { Document } from '../../src/document.js';
import { isDict, name } from '../../src/types.js';

/** Separate shows for the section number, title, leader and right-aligned folio.
 * The aligned columns also look like a whitespace table. */
export function contentsPage(): Uint8Array {
  const entry = (y: number, x: number, section: string, title: string, page: string) =>
    text(x, y, section) + text(x + 24, y, title) + text(146, y, '.'.repeat(32))
    + text(275 - page.length * 5.56, y, page);
  return buildTablePdf(text(20, 270, 'Contents', 14)
    + entry(240, 20, '1', 'Introduction', '3')
    + entry(223, 32, '1.1', 'Materials', '5')
    + entry(206, 20, '2', 'Results', '12')
    + entry(189, 20, '3', 'Discussion', '20')
    + text(20, 130, 'The rest of the report follows.'));
}

/** A display with raised and lowered indices, and its number at the margin. */
export function mathPage(): Document {
  const doc = Document.Open(buildTablePdf(text(20, 260, 'This paragraph introduces the calculation.')
    + 'BT /Math 12 Tf 105 205 Td (f) Tj /Math 8 Tf 4 5 Td (n) Tj '
    + '/Math 12 Tf 7 -5 Td (x = a) Tj /Math 8 Tf 26 -4 Td (k) Tj '
    + '/Math 12 Tf 7 4 Td (+ b) Tj /F1 10 Tf 110 0 Td (\\(1\\)) Tj ET\n'
    + 'BT /F1 10 Tf 20 160 Td (The value of ) Tj /Math 10 Tf (x) Tj /F1 10 Tf ( is positive.) Tj ET\n'));
  const fonts = doc.resolve(doc.Pages[0].Resources!.get('Font'));
  if (!isDict(fonts)) throw new Error('missing fixture font');
  fonts.set('Math', new Map([
    ['Type', name('Font')], ['Subtype', name('Type1')], ['BaseFont', name('CMMI10')], ['Encoding', name('WinAnsiEncoding')],
  ]));
  return doc;
}
