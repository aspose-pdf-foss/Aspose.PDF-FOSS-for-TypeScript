import type { Document } from './document.js';
import type { Page } from './page.js';
import { baseMatrix } from './pagerender.js';
import type { Rect } from './text.js';

export interface PageSliceCut {
  /** 1-based source page. Select a given page at most once per call. */
  page: number;
  /** Strictly increasing distances from the displayed CropBox top in PDF
   *  user units, each inside the page. These are cumulative cut positions.
   *  An empty array keeps the page whole. */
  heights: readonly number[];
}

export interface PageSliceOptions {
  /** Crop to each strip (default), or place each strip at the displayed top
   *  of a full-size copy of the page, without scaling. In fullSheet mode
   *  the CropBox can still enclose text below the visible strip. */
  mode?: 'crop' | 'fullSheet';
}

export interface PageSlice {
  /** 1-based source page. */
  sourcePage: number;
  /** Source clip in the original page coordinate system. */
  box: Rect;
  /** Only for fullSheet bands. Original CropBox and the translation of
   *  the clipped content in unrotated PDF coordinates. */
  sheet?: { box: Rect; offset: [number, number] };
  /** 1-based strip in displayed top-to-bottom order. Omitted on whole pages. */
  slice?: number;
}

function appendSlices(output: PageSlice[], page: Page, heights: readonly number[] | undefined, fullSheet: boolean): void {
  const [a, b, c, d] = page.CropBox;
  if (!heights?.length) {
    output.push({ sourcePage: page.Number, box: [a, b, c, d] });
    return;
  }
  const box: Rect = [Math.min(a, c), Math.min(b, d), Math.max(a, c), Math.max(b, d)];
  const width = box[2] - box[0], height = box[3] - box[1];
  if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0)
    throw new RangeError(`page slices: invalid CropBox on page ${page.Number}`);

  // The display matrix maps exactly one signed source axis to displayed Y.
  // Work from its original CropBox edges so round trips through a translated
  // coordinate system cannot shift the outer edges of the strips.
  const { matrix, height: displayedHeight } = baseMatrix(page, 'crop');
  const axis = matrix[1] === 0 ? 1 : 0;
  const down = axis === 0 ? matrix[1] : matrix[3];
  const top = box[down > 0 ? axis : axis + 2], bottom = box[down > 0 ? axis + 2 : axis];
  let start = top;
  for (let i = 0; i <= heights.length; i++) {
    let end = bottom;
    if (i < heights.length) {
      const cut = heights[i];
      if (!Number.isFinite(cut) || cut <= 0 || cut >= displayedHeight)
        throw new RangeError(`page slices: cut ${i + 1} must be inside the displayed height on page ${page.Number}`);
      end = top + down * cut;
    }
    if (down * (end - start) <= 0)
      throw new RangeError(`page slices: cuts must give increasing, distinct bounds on page ${page.Number}`);
    const strip: Rect = [...box];
    strip[axis] = Math.min(start, end);
    strip[axis + 2] = Math.max(start, end);
    const entry: PageSlice = { sourcePage: page.Number, slice: i + 1, box: strip };
    if (fullSheet) {
      // The cut axis already accounts for rotation. Move its actual leading
      // edge back to the original top without accumulating previous shifts.
      const offset: [number, number] = [0, 0];
      offset[axis] = top - start;
      entry.sheet = { box: [a, b, c, d], offset };
    }
    output.push(entry);
    start = end;
  }
}

export function previewPageSlices(doc: Document, cuts: readonly PageSliceCut[], options: PageSliceOptions = {}): PageSlice[] {
  if (!options || typeof options !== 'object' || Array.isArray(options))
    throw new TypeError('page slices: options must be an object');
  const { mode = 'crop' } = options;
  if (mode !== 'crop' && mode !== 'fullSheet') throw new TypeError('page slices: expected crop or fullSheet mode');
  if (!Array.isArray(cuts)) throw new TypeError('page slices: cuts must be an array');
  const byPage = new Map<number, readonly number[]>();
  const pageCount = doc.Pages.length;
  let outputCount = pageCount;
  for (const cut of cuts) {
    if (!cut || !Array.isArray(cut.heights)) throw new TypeError('page slices: each cut needs an array of heights');
    if (!Number.isSafeInteger(cut.page) || cut.page < 1 || cut.page > pageCount)
      throw new RangeError(`page slices: expected a page number in 1..${pageCount}`);
    if (byPage.has(cut.page)) throw new RangeError(`page slices: repeated selection for page ${cut.page}`);
    outputCount += cut.heights.length;
    byPage.set(cut.page, cut.heights);
  }
  if (outputCount > 0xffffffff) throw new RangeError('page slices: too many output pages');
  doc.loadLimits.enforce('maxObjects', outputCount, 'page slice output pages');
  const output: PageSlice[] = [];
  for (const page of doc.Pages) appendSlices(output, page, byPage.get(page.Number), mode === 'fullSheet');
  return output;
}
