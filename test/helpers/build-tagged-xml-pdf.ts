import { buildRawPdf } from './build-page-tree-pdf.js';

/** The page and the link's Form both use MCID 0. Only /Stm identifies
 * the link text. The paragraph uses a custom role and revised attributes. */
export function buildTaggedXmlPdf(): Uint8Array {
  const stream = (text: string, extra = '') =>
    '<< /Length ' + text.length + ' ' + extra + ' >>\nstream\n' + text + '\nendstream';
  return buildRawPdf([
    '<< /Type /Catalog /Pages 2 0 R /StructTreeRoot 6 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 /MediaBox [0 0 300 100] >>',
    '<< /Type /Page /Parent 2 0 R /Contents 4 0 R /Annots [9 0 R] /Resources << /XObject << /F 5 0 R >> '
      + '/Font << /F1 << /Type /Font /Subtype /Type1 /BaseFont /Helvetica >> >> >> >>',
    stream('/P <</MCID 0>> BDC BT /F1 10 Tf 10 20 Td (Read <) Tj ET EMC /F Do '
      + '/P <</MCID 1>> BDC BT /F1 10 Tf 140 20 Td (> now.) Tj ET EMC '
      + 'BT /F1 10 Tf 0 50 Td (unmarked) Tj ET'),
    stream('/Link <</MCID 0>> BDC BT /F1 10 Tf 60 20 Td (A & B) Tj ET EMC',
      '/Type /XObject /Subtype /Form /BBox [0 0 300 100] /StructParents 1'),
    '<< /Type /StructTreeRoot /K [7 0 R 11 0 R] /RoleMap << /Intro /P >> >>',
    '<< /Type /StructElem /P 6 0 R /S /Intro /Pg 3 0 R /K [0 8 0 R 1] '
      + '/A [<< /O /Layout /Width 30 /BBox [0 -1.25 98.76543 100] >> 0 10 0 R 1] >>',
    '<< /Type /StructElem /P 7 0 R /S /Link /K [<< /Type /OBJR /Obj 9 0 R >> '
      + '<< /Type /MCR /Stm 5 0 R /MCID 0 >>] >>',
    '<< /Type /Annot /Subtype /Link /Rect [60 20 90 30] /Contents (annotation) >>',
    '<< /Width 90.0 /Flag true /Label (A "<&>") /Unicode <FEFF03A9> >>',
    '<< /Type /StructElem /P 6 0 R /S /Figure /Alt (description) >>',
  ]);
}
