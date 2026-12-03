import { Document } from '../../src/index.js';
import { buildPngRgb, buildPngRgba } from './build-embed-images.js';
import { buildTwoPageTablePdf, hline, text, vline } from './build-table-pdf.js';

/** Separate ruled tables with different merged titles, a shaded percentage
 * cell, and pictures in different columns. Each data row is 40 points high. */
export function buildXlsxPresentationDoc(): Document {
  const frame = [260, 220, 180, 140].map(y => hline(30, 330, y)).join('')
    + vline(30, 140, 260) + vline(330, 140, 260);
  const sales = 'q 0.2 0.4 0.8 rg 130 180 100 40 re f Q\n' + frame
    + vline(130, 140, 220) + vline(230, 140, 260)
    + text(235, 238, 'Q1') + text(35, 198, 'Units') + text(191, 198, '12.50%')
    + text(35, 158, '00123') + text(135, 158, 'TRUE') + text(235, 158, '=1+2');
  const costs = frame + vline(130, 140, 260) + vline(230, 140, 220)
    + text(35, 238, 'Q2') + text(135, 198, '2024-02-29') + text(235, 198, '-19.750')
    + text(35, 158, 'End') + text(135, 158, 'FALSE') + text(235, 158, '003');
  const doc = Document.Open(buildTwoPageTablePdf(sales, costs));
  for (const page of doc.Pages) page.MediaBox = [0, 0, 360, 300];
  const [first, second] = doc.Pages;
  first.AddText('Sales', 117, 238, { font: 'Helvetica-Bold', fontSize: 10 });
  second.AddText('Costs', 216, 238, { font: 'Helvetica-Bold', fontSize: 10 });
  first.AddImage(buildPngRgb(), [235, 188, 24, 12]);
  second.AddImage(buildPngRgba(), [37, 192, 14, 14]);
  return doc;
}
