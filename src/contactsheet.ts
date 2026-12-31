import type { Document } from './document.js';
import { encodeWinAnsi } from './encoding.js';
import { PageFormat } from './pageformat.js';
import { resolvePageLabel } from './pagelabels.js';
import type { RgbImage } from './pixeldiff.js';
import { encodePng } from './pngencode.js';
import { fitThumbnail, renderPageRgb, renderThumbnailRgb } from './raster.js';

export interface ContactSheetOptions {
  /** 1-based page numbers in display order. Repeats are allowed. Default every page. */
  pages?: readonly number[];
  /** Maximum columns in the grid. Default 3. */
  columns?: number;
  /** Longest thumbnail edge in pixels. Default 160. Each cell reserves
   *  at least 64 pixels of width and adds 20 pixels for the caption. */
  maxSize?: number;
  /** Outer margin and space between cells, in pixels. Default 8.
   *  Margins, captions and unused cells count toward maxCanvasPixels. */
  margin?: number;
  /** Include visible annotation and field appearances. Default true. */
  annotations?: boolean;
}

const CAPTION_HEIGHT = 20;
const CAPTION_FONT_SIZE = 11;

function integer(name: string, value: number, minimum: number): number {
  if (!Number.isSafeInteger(value) || value < minimum)
    throw new RangeError(`ToContactSheet: ${name} must be a safe integer >= ${minimum}`);
  return value;
}

function blit(sheet: RgbImage, tile: RgbImage, x: number, y: number): void {
  const stride = tile.width * 3;
  for (let row = 0; row < tile.height; row++) {
    const offset = row * stride;
    sheet.rgb.set(tile.rgb.subarray(offset, offset + stride), ((y + row) * sheet.width + x) * 3);
  }
}

function renderCaption(scratch: Document, label: string, number: number, width: number): RgbImage {
  const page = scratch.Pages[0];
  let text = label.trim();
  if (text === '' || encodeWinAnsi(text).length !== Array.from(text).length) text = String(number);
  let textWidth = page.MeasureText(text, CAPTION_FONT_SIZE);
  while (textWidth > width - 8) {
    text = text.slice(0, -1).trimEnd();
    textWidth = page.MeasureText(text, CAPTION_FONT_SIZE);
  }
  page.AddText(text, (width - textWidth) / 2, 6, { fontSize: CAPTION_FONT_SIZE });
  return renderPageRgb(scratch, page, 1, false);
}

export function renderContactSheet(
  doc: Document, options: ContactSheetOptions, createDocument: (format: PageFormat) => Document,
): Uint8Array {
  const selected = options.pages;
  if (selected !== undefined && !Array.isArray(selected))
    throw new TypeError('ToContactSheet: pages must be an array of 1-based page numbers');
  const count = selected?.length ?? doc.Pages.length;
  if (count === 0) throw new RangeError('ToContactSheet: select at least one page');

  const columns = Math.min(count, integer('columns', options.columns ?? 3, 1));
  const maxSize = integer('maxSize', options.maxSize ?? 160, 1);
  const margin = integer('margin', options.margin ?? 8, 0);
  const cellWidth = Math.max(maxSize, 64);
  const cellHeight = maxSize + CAPTION_HEIGHT;
  const rows = Math.ceil(count / columns);
  const width = columns * cellWidth + (columns + 1) * margin;
  const height = rows * cellHeight + (rows + 1) * margin;
  doc.loadLimits.enforce('maxCanvasPixels', width * height, 'contact sheet');
  if (width > 0x7fffffff || height > 0x7fffffff || !Number.isSafeInteger((width * 3 + 1) * height))
    throw new RangeError('ToContactSheet: sheet is too large to encode');

  const fitted = Array.from({ length: count }, (_, index) => {
    const number = selected === undefined ? index + 1 : selected[index];
    if (!Number.isSafeInteger(number) || number < 1 || number > doc.Pages.length)
      throw new RangeError('ToContactSheet: pages must identify existing 1-based pages');
    return fitThumbnail(doc.Pages[number - 1], maxSize, 'crop', 'ToContactSheet');
  });
  const labels = doc.GetPageLabels();
  const annotations = options.annotations !== false;
  const captionFormat = PageFormat.custom(cellWidth, CAPTION_HEIGHT);
  const sheet = { width, height, rgb: new Uint8Array(width * height * 3).fill(240) };
  for (const [index, fit] of fitted.entries()) {
    const x = margin + (index % columns) * (cellWidth + margin);
    const y = margin + Math.floor(index / columns) * (cellHeight + margin);
    const tile = renderThumbnailRgb(doc, fit, annotations);
    blit(sheet, tile, x + Math.floor((cellWidth - tile.width) / 2),
      y + Math.floor((maxSize - tile.height) / 2));
    const label = resolvePageLabel(labels, fit.page.Number - 1, 128);
    const caption = renderCaption(createDocument(captionFormat), label, fit.page.Number, cellWidth);
    blit(sheet, caption, x, y + maxSize);
  }
  return encodePng(width, height, sheet.rgb, 'rgb');
}
