import { isRegExp } from 'node:util/types';
import type { Document } from './document.js';
import { firstBookmarkPages, localDestArray, walkOutlineItems } from './outline.js';
import { blankPageNumbers, type ScanInspectionOptions } from './scaninspect.js';
import { isDict } from './types.js';

/** Bookmark depth is exact and defaults to 1. Text matches Page.GetText()
 *  using a nonempty case-sensitive substring or a RegExp reset per page.
 *  With no matching starts, a nonempty input stays in one segment.
 *
 *  Blank runs default to `'omit'`. With `'previous'` or `'next'`, leading
 *  and trailing blanks stay with their only neighbor and an all-blank input
 *  produces one segment. Empty input always yields an empty array. */
export type SplitByOptions =
  | { by: 'bookmarks'; depth?: number }
  | { by: 'text'; match: string | RegExp }
  | ({ by: 'blank'; keepSeparators?: 'omit' | 'previous' | 'next' } & ScanInspectionOptions);

export interface DocumentSegment {
  /** 1-based physical page numbers in the source, in output order. */
  sourcePages: number[];
  /** Editable copy made with Document.ExtractPages. Its page numbers start at 1. */
  document: Document;
}

interface Range { first: number; last: number }

function bookmarkStarts(doc: Document, depth: number): Set<number> {
  if (!Number.isSafeInteger(depth) || depth < 1) throw new RangeError('SplitBy: bookmark depth must be a positive integer');
  const starts = new Set<number>();
  const root = doc.resolve(doc.catalog().get('Outlines'));
  if (!isDict(root)) return starts;
  const numbers = firstBookmarkPages(doc);
  walkOutlineItems(doc, root, (_item, node, level) => {
    if (level === depth) {
      const page = doc.resolve(localDestArray(doc, node)?.[0]);
      const n = isDict(page) ? numbers.get(page) : undefined;
      if (n !== undefined) starts.add(n);
    }
    return false;
  });
  return starts;
}

function textStarts(doc: Document, match: string | RegExp): Set<number> {
  if (match === '') throw new RangeError('SplitBy: literal text must not be empty');
  if (typeof match !== 'string' && !isRegExp(match)) throw new TypeError('SplitBy: match must be a string or RegExp');
  const pattern = typeof match === 'string' ? match : new RegExp(match.source, match.flags);
  const starts = new Set<number>();
  for (const page of doc.Pages) {
    const text = page.GetText();
    if (typeof pattern !== 'string') pattern.lastIndex = 0;
    if (typeof pattern === 'string' ? text.includes(pattern) : pattern.test(text)) starts.add(page.Number);
  }
  return starts;
}

function segmentRanges(doc: Document, options: SplitByOptions): Range[] {
  const count = doc.Pages.length;
  if (options.by === 'bookmarks' || options.by === 'text') {
    const starts = options.by === 'bookmarks' ? bookmarkStarts(doc, options.depth ?? 1) : textStarts(doc, options.match);
    if (!count) return [];
    starts.add(1); // Preserve any preamble as the first segment.
    const ordered = [...starts].sort((a, b) => a - b);
    return ordered.map((first, i) => ({ first, last: (ordered[i + 1] ?? count + 1) - 1 }));
  }
  if (options.by !== 'blank') throw new TypeError('SplitBy: by must be bookmarks, text or blank');
  const keep = options.keepSeparators ?? 'omit';
  if (keep !== 'omit' && keep !== 'previous' && keep !== 'next') throw new RangeError('SplitBy: unknown separator policy');
  const blank = blankPageNumbers(doc, options);
  const ranges: Range[] = [];
  for (let page = 1; page <= count; page++) {
    if (blank.has(page)) continue;
    const previous = ranges.at(-1);
    if (previous && previous.last === page - 1) previous.last = page;
    else ranges.push({ first: page, last: page });
  }
  if (keep === 'omit' || !count) return ranges;
  if (!ranges.length) return [{ first: 1, last: count }];
  for (let i = 1; i < ranges.length; i++) {
    if (keep === 'previous') ranges[i - 1].last = ranges[i].first - 1;
    else ranges[i].first = ranges[i - 1].last + 1;
  }
  ranges[0].first = 1;
  ranges[ranges.length - 1].last = count;
  return ranges;
}

/** Discover boundaries without constructing any of the editable output documents. @internal */
export function splitPageGroups(doc: Document, options: SplitByOptions): number[][] {
  return segmentRanges(doc, options).map(({ first, last }) =>
    Array.from({ length: last - first + 1 }, (_, i) => first + i));
}

export function splitBy(doc: Document, options: SplitByOptions): DocumentSegment[] {
  return splitPageGroups(doc, options).map(sourcePages => ({ sourcePages, document: doc.ExtractPages(sourcePages) }));
}
