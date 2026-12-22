import type { Document } from './document.js';
import type { Page } from './page.js';
import { applyResize } from './resizepages.js';
import type { Rect } from './text.js';
import { visualFrame } from './decorate.js';

/** PDF user units, a percentage (10 means 10%), or a derived dimension. */
export type PageDimension = number | { percent: number } | 'auto';

/** Nonnegative margins in the orientation seen by the reader. For
 *  AddPageMargins percentages use the original displayed CropBox, and
 *  omitted or automatic sides add no space. */
export interface PageMargins {
  left?: PageDimension;
  right?: PageDimension;
  top?: PageDimension;
  bottom?: PageDimension;
}

/** Page percentages use the original displayed CropBox. Content and margin
 *  percentages use the new displayed page. Omitted dimensions are automatic.
 *  Automatic page sizes retain the displayed size. Automatic content fills
 *  the space between specified margins. With fixed content, automatic sides
 *  share the remaining space. Fully specified axes must add up exactly
 *  within floating-point tolerance. */
export interface PageResizeRules extends PageMargins {
  pageWidth?: PageDimension;
  pageHeight?: PageDimension;
  contentWidth?: PageDimension;
  contentHeight?: PageDimension;
}

function resolve(value: PageDimension | undefined, basis: number): number | undefined {
  if (value === undefined || value === 'auto') return undefined;
  const percent = typeof value === 'object' && value !== null && !Array.isArray(value);
  const n = percent ? value.percent : value;
  if (typeof n !== 'number') throw new TypeError('Expected a page dimension in units, { percent } or auto');
  if (!Number.isFinite(n) || n < 0) throw new RangeError('Page dimensions must be finite and nonnegative');
  return percent ? basis * (n / 100) : n;
}

type Mode = 'resize' | 'expand';
interface Axis { size: number; before: number; content: number; after: number }

function axis(original: number, page: PageDimension | undefined, start: PageDimension | undefined,
  span: PageDimension | undefined, end: PageDimension | undefined, mode: Mode): Axis {
  const size = mode === 'expand' ? original : resolve(page, original) ?? original;
  const a = resolve(start, size), b = resolve(end, size);
  const before = a ?? 0, after = b ?? 0;
  if (mode === 'expand') {
    const total = before + original + after;
    if (!Number.isFinite(total)) throw new RangeError('Page margin overflow');
    return { size: total, before, content: original, after };
  }

  // Complementary percentages can leave a few floating-point units of
  // apparent space. Never turn that rounding error into a content scale.
  const tolerance = 8 * Number.EPSILON * size;
  const content = resolve(span, size) ?? (size - before - after);
  if (!Number.isFinite(size) || !Number.isFinite(content) || size <= 0 || content <= tolerance)
    throw new RangeError('Page and content dimensions must be finite and positive');
  const remainder = size - before - content - after;
  if (remainder < -tolerance || (a !== undefined && b !== undefined && remainder > tolerance))
    throw new RangeError('Inconsistent page dimensions and margins');
  const share = Math.max(0, remainder) / (a === undefined && b === undefined ? 2 : 1);
  return { size, content, before: a ?? share, after: b ?? share };
}

/** Resolve in the displayed frame, then express the two rectangles in PDF
 *  coordinates so the existing axis-aligned annotation and destination code
 *  can work without changing /Rotate. */
function resolvePageResize(page: Page, rules: PageResizeRules, mode: Mode): { box: Rect; content: Rect } {
  const { VW, VH, R } = visualFrame(page);
  if (R % 90 !== 0) throw new RangeError('Page resize requires a quarter-turn rotation');
  if (!(VW > 0 && VH > 0 && Number.isFinite(VW) && Number.isFinite(VH)))
    throw new RangeError('Expected positive finite CropBox dimensions on page ' + page.Number);
  const x = axis(VW, rules.pageWidth, rules.left, rules.contentWidth, rules.right, mode);
  const y = axis(VH, rules.pageHeight, rules.bottom, rules.contentHeight, rules.top, mode);
  const [u, v] = R === 90 || R === 270 ? [y, x] : [x, y];
  const left = R === 90 || R === 180 ? u.after : u.before;
  const bottom = R === 180 || R === 270 ? v.after : v.before;
  return { box: [0, 0, u.size, v.size], content: [left, bottom, left + u.content, bottom + v.content] };
}

export function resizeByRules(doc: Document, numbers: readonly number[], rules: PageResizeRules, mode: Mode): void {
  if (!Array.isArray(numbers)) throw new TypeError('Expected an array of page numbers');
  if (!rules || typeof rules !== 'object' || Array.isArray(rules)) throw new TypeError('Expected page resize rules');
  applyResize(doc, numbers, page => resolvePageResize(page, rules, mode));
}
