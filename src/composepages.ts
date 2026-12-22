import type { Document } from './document.js';
import type { Page } from './page.js';
import { baseMatrix } from './pagerender.js';
import { mul, type Matrix } from './text.js';
import { placeFitted } from './compose.js';

export interface ComposePagesOptions {
  /** Left to right, aligned at the top (default), or top to bottom, aligned at the left. */
  direction?: 'horizontal' | 'vertical';
  /** Reserve the missing source's first displayed page size (default), or require
   *  equal page counts. A source without a first page occupies no space. */
  missing?: 'blank' | 'error';
}

interface Placement {
  page: Page;
  x: number;
  top: number;
  width: number;
  height: number;
  matrix: Matrix;
}

interface Sheet {
  width: number;
  height: number;
  placements: Placement[];
}

/** Plan in displayed coordinates, measuring each actual page once. Missing
 *  slots only advance the sheet dimensions and never import a placeholder. */
export function planComposedPages(sources: readonly Document[], options: ComposePagesOptions): Sheet[] {
  if (!options || typeof options !== 'object' || Array.isArray(options))
    throw new TypeError('ComposePages: options must be an object');
  const { direction = 'horizontal', missing = 'blank' } = options;
  if (direction !== 'horizontal' && direction !== 'vertical')
    throw new TypeError('ComposePages: direction must be horizontal or vertical');
  if (missing !== 'blank' && missing !== 'error')
    throw new TypeError('ComposePages: missing must be blank or error');
  const count = sources.reduce((n, d) => Math.max(n, d.Pages.length), 0);
  if (!count) throw new RangeError('ComposePages: at least one source page is required');
  if (missing === 'error' && sources.some(d => d.Pages.length !== count))
    throw new RangeError('ComposePages: sources must have equal page counts');

  const horizontal = direction === 'horizontal';
  const sheets: Sheet[] = Array.from({ length: count }, () => ({ width: 0, height: 0, placements: [] }));
  for (const { Pages: pages } of sources) {
    if (!pages.length) continue;
    const first = baseMatrix(pages[0], 'crop');
    for (let i = 0; i < count; i++) {
      const sheet = sheets[i], page = pages[i];
      const { width, height, matrix } = page && i > 0 ? baseMatrix(page, 'crop') : first;
      if (!(width > 0 && height > 0 && Number.isFinite(width) && Number.isFinite(height)))
        throw new RangeError('ComposePages: page dimensions must be finite and positive');
      if (page) {
        sheet.placements.push({
          page, width, height, x: horizontal ? sheet.width : 0, top: horizontal ? 0 : sheet.height,
          // Undo the renderer's device Y flip after applying the displayed rotation.
          matrix: mul(matrix, [1, 0, 0, -1, 0, height]),
        });
      }
      sheet.width = horizontal ? sheet.width + width : Math.max(sheet.width, width);
      sheet.height = horizontal ? Math.max(sheet.height, height) : sheet.height + height;
      if (!Number.isFinite(sheet.width) || !Number.isFinite(sheet.height))
        throw new RangeError('ComposePages: sheet dimensions overflow');
    }
  }
  return sheets;
}

export function placeComposedPages(out: Document, sheets: readonly Sheet[]): void {
  sheets.forEach(({ height, placements }, i) => {
    for (const p of placements) {
      const y = height - p.top;
      placeFitted(out, out.Pages[i], p.page, [p.x, y - p.height, p.x + p.width, y], p.matrix);
    }
  });
}
