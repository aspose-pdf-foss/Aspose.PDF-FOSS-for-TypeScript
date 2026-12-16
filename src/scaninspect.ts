import { sha256 } from './crypto.js';
import { pageRect } from './comparerendering.js';
import type { Document } from './document.js';
import type { RgbImage, PixelRegion } from './pixeldiff.js';
import { renderPageRgb } from './raster.js';
import { invert, type Rect } from './text.js';

/** Rendering settings for InspectScans and blank-sheet splitting. */
export interface ScanInspectionOptions {
  /** Render resolution in dots per inch. Default 72. */
  dpi?: number;
  /** A pixel is ink if any RGB channel is below `255 - inkTolerance`.
   *  Integer 0..255, default 8. Duplicate comparisons always use exact pixels. */
  inkTolerance?: number;
  /** Include visible annotation and field appearances. Default true. */
  annotations?: boolean;
}

export interface PageScanInspection {
  /** 1-based page number. */
  page: number;
  /** Displayed CropBox width in pixels after rotation. */
  width: number;
  /** Displayed CropBox height in pixels after rotation. */
  height: number;
  /** Ink bounds in source PDF coordinates, clamped to the CropBox.
   *  Null for a blank candidate at the chosen resolution and tolerance. */
  inkBounds: Rect | null;
}

export interface ScanInspection {
  /** One report per page in physical page order. */
  pages: PageScanInspection[];
  /** 1-based numbers of pages with null ink bounds. */
  blankPages: number[];
  /** Groups of at least two 1-based page numbers in first-occurrence order.
   *  Dimensions and RGB bytes match. Invisible OCR and field data may differ. */
  duplicateGroups: number[][];
}

function inkRegion({ width, height, rgb }: RgbImage, cutoff: number): PixelRegion | undefined {
  let x0 = width, y0 = height, x1 = 0, y1 = 0;
  let offset = 0;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++, offset += 3) {
      if (rgb[offset] >= cutoff && rgb[offset + 1] >= cutoff && rgb[offset + 2] >= cutoff) continue;
      x0 = Math.min(x0, x);
      x1 = Math.max(x1, x + 1);
      y0 = Math.min(y0, y);
      y1 = y + 1;
    }
  }
  return x1 > x0 ? { x0, y0, x1, y1 } : undefined;
}

function scanSettings(doc: Document, options: ScanInspectionOptions) {
  const dpi = options.dpi ?? 72;
  const scale = dpi / 72;
  if (!Number.isFinite(dpi) || dpi <= 0 || scale * scale === 0)
    throw new RangeError('InspectScans: dpi must give a positive, representable render scale');
  const tolerance = options.inkTolerance ?? 8;
  if (!Number.isInteger(tolerance) || tolerance < 0 || tolerance > 255)
    throw new RangeError('InspectScans: inkTolerance must be an integer from 0 to 255');

  const render = (page: number) => renderPageRgb(doc, doc.Pages[page - 1], scale, options.annotations !== false,
    { strict: true, requireDecodableImages: true });
  return { render, cutoff: 255 - tolerance };
}

/** Blank separators need one render per page and no duplicate comparison. */
export function blankPageNumbers(doc: Document, options: ScanInspectionOptions): Set<number> {
  const { render, cutoff } = scanSettings(doc, options);
  const blank = new Set<number>();
  for (let page = 1; page <= doc.Pages.length; page++) {
    if (!render(page).rgb.some(sample => sample < cutoff)) blank.add(page);
  }
  return blank;
}

export function inspectScans(doc: Document, options: ScanInspectionOptions = {},
  selected: Iterable<number> = doc.Pages.map(p => p.Number), compareDuplicates = true): ScanInspection {
  const { render, cutoff } = scanSettings(doc, options);
  const pages: PageScanInspection[] = [];
  const blankPages: number[] = [];
  const buckets = new Map<string, number[][]>();
  const groups: number[][] = [];
  for (const page of selected) {
    const image = render(page);
    const { width, height, rgb } = image;
    const region = inkRegion(image, cutoff);
    const inkBounds = region ? pageRect(region, invert(image.device)) : null;
    if (inkBounds) {
      // Canvas dimensions round to whole pixels. A painted edge pixel can
      // straddle a fractional CropBox boundary.
      const [x0, y0, x1, y1] = doc.Pages[page - 1].CropBox;
      inkBounds[0] = Math.max(inkBounds[0], Math.min(x0, x1));
      inkBounds[1] = Math.max(inkBounds[1], Math.min(y0, y1));
      inkBounds[2] = Math.min(inkBounds[2], Math.max(x0, x1));
      inkBounds[3] = Math.min(inkBounds[3], Math.max(y0, y1));
    }
    pages.push({ page, width, height, inkBounds });
    if (!region) blankPages.push(page);

    if (!compareDuplicates) continue;
    const key = `${width}x${height}:${Buffer.from(sha256(rgb)).toString('hex')}`;
    const bucket = buckets.get(key) ?? [];
    // Re-render only hash candidates. Keeping their page numbers bounds
    // raster memory even when every page in a long scan is distinct.
    const match = bucket.find(group => Buffer.compare(rgb, render(group[0]).rgb) === 0);
    if (match) match.push(page);
    else {
      const group = [page];
      bucket.push(group);
      groups.push(group);
      buckets.set(key, bucket);
    }
  }
  return { pages, blankPages, duplicateGroups: groups.filter(group => group.length > 1) };
}
