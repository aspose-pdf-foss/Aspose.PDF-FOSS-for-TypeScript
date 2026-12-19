import type { Document, Page } from '../../src/index.js';
import { pageHeight, pageWidth } from './theme.js';
import { asposeLogo } from './assets.js';

/** Import the wordmark once at its final size and reuse it across pages.
 *  All placements share the same dimensions, so any rasterized filters
 *  keep their original resolution. The cover and TOC carry their own branding. */
export function stampLogoOnEveryPage(doc: Document, skip: Page[]): void {
  const skipNumbers = new Set(skip.map((p) => p.Number));
  const pages = doc.Pages.filter(p => !skipNumbers.has(p.Number));
  if (pages.length === 0) return;
  const stampW = 120;
  const stampH = 38; // 314/100 * 38 ~= 119.3
  const margin = 25;
  const logo = doc.NewTemplate(stampW, stampH);
  logo.page.AddSVGObject(asposeLogo(), [0, 0, stampW, stampH]);

  for (const page of pages) {
    const x = pageWidth(page) - margin - stampW;
    const y = pageHeight(page) - margin - stampH;
    logo.PlaceOn(page, [x, y, stampW, stampH]);
  }
}

/** "WATERMARK" across one page, diagonal and behind the content.
 *
 *  AddTextBlock rotates wrapped lines about the lower-left corner of the
 *  box. For a single centred line, the diagonal preset handles the angle
 *  and fit. The underlay puts the watermark behind existing content. */
export function addCenteredWatermark(doc: Document, page: Page, text: string): void {
  doc.AddWatermark({
    text,
    pages: [page.Number],
    position: 'diagonal',
    mode: 'underlay',
    font: 'Helvetica-Bold',
    color: [0.85, 0.85, 0.85],
    opacity: 0.4,
  });
}
