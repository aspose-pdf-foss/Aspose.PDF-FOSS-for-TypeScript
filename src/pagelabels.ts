import type { Document } from './document.js';
import { PdfDict, PdfObject, PdfRef, isArray, isDict, isName, isString, name, ref } from './types.js';
import { decodePdfText, encodePdfText } from './metadata.js';

/** A logical page-label range in the /Root /PageLabels number tree. */
export interface PageLabel {
  /** Zero-based page index where this range begins. Use a distinct
   *  index for each range, starting with zero. */
  startIndex: number;
  /** Omit or set `none` for the prefix alone. Alphabetic sequences repeat
   *  each letter after the first cycle, e.g. Z, AA, BB. */
  style?: 'decimal' | 'roman' | 'Roman' | 'alpha' | 'Alpha' | 'none';
  /** Label prefix (e.g. "A-"). */
  prefix?: string;
  /** First numeral in the range. Supply a positive integer (default 1). */
  start?: number;
}

const STYLE_FROM_S: Record<string, PageLabel['style']> = {
  D: 'decimal', r: 'roman', R: 'Roman', a: 'alpha', A: 'Alpha',
};
const S_FROM_STYLE: Record<NonNullable<PageLabel['style']>, string | undefined> = {
  decimal: 'D', roman: 'r', Roman: 'R', alpha: 'a', Alpha: 'A', none: undefined,
};

/** Flatten a number-tree node into ascending `[key, value]` pairs (honoring
 *  /Nums leaves and /Kids recursion). */
function readNumberTree(doc: Document, node: PdfObject, out: Array<[number, PdfObject]>,
  seen: Set<PdfDict>, depth: number): void {
  const n = doc.resolve(node);
  if (!isDict(n) || seen.has(n)) return;
  doc.loadLimits.enforce('maxNestingDepth', depth, 'page label number tree');
  seen.add(n);
  const nums = doc.resolve(n.get('Nums'));
  if (isArray(nums)) {
    for (let i = 0; i + 1 < nums.length; i += 2) {
      const k = doc.resolve(nums[i]);
      if (typeof k === 'number') out.push([k, nums[i + 1]]);
    }
  }
  const kids = doc.resolve(n.get('Kids'));
  if (isArray(kids)) for (const kid of kids) readNumberTree(doc, kid, out, seen, depth + 1);
}

// A PDF number tree must cover the intervening unlabeled pages too. Remember
// generated decimal ranges across saves so a later insert can renumber them.
const outputNumbering = new WeakSet<PageLabel>();
const outputNumberingKey = 'AsposeFOSS_OutputPageNumber';

/** Parse /Root /PageLabels into ascending ranges. Leniently read. */
export function parsePageLabels(doc: Document, forCopy = false): PageLabel[] {
  const root = doc.resolve(doc.catalog().get('PageLabels'));
  if (!isDict(root)) return [];
  const entries: Array<[number, PdfObject]> = [];
  readNumberTree(doc, root, entries, new Set(), 1);
  entries.sort((a, b) => a[0] - b[0]);
  const out: PageLabel[] = [];
  for (const [key, value] of entries) {
    const dict = doc.resolve(value);
    if (!isDict(dict)) continue;
    const label: PageLabel = { startIndex: key };
    const s = doc.resolve(dict.get('S'));
    // An absent or unrecognized /S means "prefix only" — i.e. the `none` style.
    label.style = isName(s) && STYLE_FROM_S[s.name] ? STYLE_FROM_S[s.name] : 'none';
    const p = doc.resolve(dict.get('P'));
    if (isString(p)) label.prefix = decodePdfText(p.bytes);
    const st = doc.resolve(dict.get('St'));
    if (typeof st === 'number') label.start = st;
    if (forCopy && dict.get(outputNumberingKey) === true && label.style === 'decimal'
      && !label.prefix && (label.start ?? 1) === key + 1)
      outputNumbering.add(label);
    out.push(label);
  }
  return out;
}

/** A lowercase roman numeral for `n >= 1` (returns "" for n < 1). */
function toRoman(n: number): string {
  if (n < 1) return '';
  const table: Array<[number, string]> = [
    [1000, 'm'], [900, 'cm'], [500, 'd'], [400, 'cd'], [100, 'c'], [90, 'xc'],
    [50, 'l'], [40, 'xl'], [10, 'x'], [9, 'ix'], [5, 'v'], [4, 'iv'], [1, 'i'],
  ];
  let s = '';
  for (const [v, sym] of table) while (n >= v) { s += sym; n -= v; }
  return s;
}

/** Spreadsheet-free alphabetic label: a..z, aa..zz, aaa.. (lowercase). */
function toAlpha(n: number, maxLength: number): string {
  if (n < 1) return '';
  const letter = String.fromCharCode(0x61 + (n - 1) % 26);
  const count = Math.min(maxLength, Math.floor((n - 1) / 26) + 1);
  return letter.repeat(count);
}

/** Render the numeral portion of a label for a given style and value. */
function numeral(style: PageLabel['style'], value: number, maxLength: number): string {
  switch (style) {
    case 'decimal': return String(value);
    case 'roman': return toRoman(Math.min(value, 1000 * maxLength));
    case 'Roman': return toRoman(Math.min(value, 1000 * maxLength)).toUpperCase();
    case 'alpha': return toAlpha(value, maxLength);
    case 'Alpha': return toAlpha(value, maxLength).toUpperCase();
    default: return ''; // 'none' or unspecified
  }
}

/** Find the last range starting on or before the page in ascending ranges. */
function pageLabelRange(ranges: PageLabel[], pageIndex: number): PageLabel | undefined {
  let lo = 0, hi = ranges.length;
  while (lo < hi) {
    const mid = Math.floor((lo + hi) / 2);
    if (ranges[mid].startIndex <= pageIndex) lo = mid + 1;
    else hi = mid;
  }
  return ranges[lo - 1];
}

/** Resolve a 0-based page index to its rendered label given parsed ranges.
 *  With no applicable range, falls back to the decimal page number. A finite
 *  maxLength also bounds numeral expansion for short visual captions. */
export function resolvePageLabel(labels: PageLabel[], pageIndex: number, maxLength = Infinity): string {
  const range = pageLabelRange(labels, pageIndex);
  if (!range) return String(pageIndex + 1).slice(0, maxLength);
  const offset = pageIndex - range.startIndex;
  const prefix = (range.prefix ?? '').slice(0, maxLength);
  const remaining = maxLength - prefix.length;
  if (remaining === 0) return prefix;
  return prefix + numeral(range.style, (range.start ?? 1) + offset, remaining).slice(0, remaining);
}

/** Produce ranges in the final page order, looking up arbitrary source indices
 *  by binary search (an extraction may repeat or reorder its source pages). */
export function copiedPageLabels(count: number,
  sourceAt: (index: number) => [ranges: PageLabel[], index: number]): PageLabel[] {
  const result: PageLabel[] = [];
  let explicit = false;
  for (let i = 0; i < count; i++) {
    const [ranges, index] = sourceAt(i);
    const range = pageLabelRange(ranges, index);
    const fallback = !range || outputNumbering.has(range);
    const style = fallback ? 'decimal' : range.style;
    const prefix = fallback ? undefined : range.prefix;
    const value = fallback ? i + 1 : (range.start ?? 1) + index - range.startIndex;
    const last = result[result.length - 1];
    if (last && outputNumbering.has(last) === fallback && last.style === style && last.prefix === prefix
      && (style === 'none' || (last.start ?? 1) + i - last.startIndex === value)) continue;
    const next: PageLabel = { startIndex: i, style, prefix };
    if (style !== 'none' && value !== 1) next.start = value;
    if (fallback) outputNumbering.add(next);
    else explicit = true;
    result.push(next);
  }
  return explicit ? result : [];
}

/** Build context supplied by Document: indirect-object allocation. */
export interface PageLabelBuildCtx {
  alloc(obj: PdfObject): PdfRef;
}

/** Validate `labels` (throws before any mutation), then build the /PageLabels
 *  number-tree root object and return its ref. */
export function buildPageLabels(labels: PageLabel[], ctx: PageLabelBuildCtx): PdfRef {
  const sorted = [...labels].sort((a, b) => a.startIndex - b.startIndex);
  for (const l of sorted) {
    if (!Number.isInteger(l.startIndex) || l.startIndex < 0)
      throw new RangeError(`page-label startIndex ${l.startIndex} must be a non-negative integer`);
  }
  if (sorted.length && sorted[0].startIndex !== 0)
    throw new RangeError('first page-label range must start at index 0');

  const nums: PdfObject[] = [];
  for (const l of sorted) {
    const dict: PdfDict = new Map<string, PdfObject>();
    const s = l.style ? S_FROM_STYLE[l.style] : undefined;
    if (s) dict.set('S', name(s));
    if (l.prefix !== undefined && l.prefix !== '') dict.set('P', { kind: 'string', bytes: encodePdfText(l.prefix) });
    if (l.start !== undefined) dict.set('St', l.start);
    if (outputNumbering.has(l)) dict.set(outputNumberingKey, true);
    nums.push(l.startIndex, dict);
  }
  return ctx.alloc(new Map<string, PdfObject>([['Nums', nums]]));
}
