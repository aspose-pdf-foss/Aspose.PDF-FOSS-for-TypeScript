import type { Document } from './document.js';
import { resolvePages } from './pagerange.js';
import { glyphBounds } from './tableorient.js';
import type { Rect } from './text.js';
import { findRanges, pageSearchLayout, splitsSurrogate, type SearchOptions } from './textedit.js';

export interface TextRecordOptions extends Pick<SearchOptions, 'region' | 'includeHidden' | 'actualText' | 'ignoreCase' | 'wholeWord'> {
  /** Omit to export words. A string or RegExp exports only matching ranges. */
  find?: string | RegExp;
  /** One-based source numbers or a range such as '2-5,8'. Sorted and
   * deduplicated. Omit for all pages. An empty array selects none. */
  pages?: number[] | string;
  /** Maximum Unicode code points on each side within the same page text.
   * A non-negative safe integer. Default 32. Zero omits context text. */
  contextChars?: number;
}

export interface TextRecordPage {
  /** One-based physical page number in the source document. */
  page: number;
  /** Assembled text that this page's offsets index. */
  text: string;
}

export interface TextRecord {
  kind: 'word' | 'match';
  /** One-based physical page number in the source document. */
  page: number;
  /** Inclusive start and exclusive end in UTF-16 code units within the page text. */
  start: number;
  end: number;
  text: string;
  before: string;
  after: string;
  /** A rectangle per contributing line in PDF page coordinates [x0, y0, x1, y1]. */
  quads: Rect[];
}

export interface TextRecordsExport {
  version: 1;
  /** Join a record to its source by page number, even for sparse selections. */
  pages: TextRecordPage[];
  records: TextRecord[];
}

const WORDS = new Intl.Segmenter('en', { granularity: 'word' });
const CSV_HEADER = 'page,kind,start,end,text,before,after,quads';

function* wordRanges(text: string): Iterable<[number, number]> {
  for (const { index, segment, isWordLike } of WORDS.segment(text)) {
    if (isWordLike) yield [index, index + segment.length];
  }
}

/** Walk only the requested context. Offsets stay compatible with JS slice. */
function surroundingText(text: string, start: number, end: number, count: number) {
  let left = start, right = end;
  for (let i = 0; i < count && left > 0; i++) {
    left--;
    if (splitsSurrogate(text, left)) left--;
  }
  for (let i = 0; i < count && right < text.length; i++) {
    right += text.codePointAt(right)! > 0xffff ? 2 : 1;
  }
  return { before: text.slice(left, start), after: text.slice(end, right) };
}

type SearchLayout = ReturnType<typeof pageSearchLayout>;

function* rowsForPage(
  page: number, text: string, match: SearchLayout['match'], options: TextRecordOptions, context: number,
): Iterable<TextRecord> {
  const { find } = options;
  const kind = find === undefined ? 'word' : 'match';
  if (text === '') return;
  const ranges = find === undefined ? wordRanges(text) : findRanges(text, find, options, true);
  for (const [start, end] of ranges) {
    yield {
      kind, page, start, end, text: text.slice(start, end),
      ...surroundingText(text, start, end, context),
      quads: match(start, end).quads,
    };
  }
}

function* recordPages(doc: Document, options: TextRecordOptions): Iterable<{
  source: TextRecordPage;
  rows: Iterable<TextRecord>;
}> {
  const context = options.contextChars ?? 32;
  if (!Number.isSafeInteger(context) || context < 0)
    throw new RangeError('contextChars must be a non-negative safe integer');
  for (const page of resolvePages(options.pages, doc.Pages.length)) {
    const layout = pageSearchLayout(doc, doc.Pages[page - 1], options, glyphBounds);
    // Unicode regexp mode makes this match only unpaired surrogates. Replacing
    // each with U+FFFD preserves the offsets of the original glyph references.
    const text = layout.text.replace(/[\uD800-\uDFFF]/gu, '\uFFFD');
    yield { source: { page, text }, rows: rowsForPage(page, text, layout.match, options, context) };
  }
}

export function exportTextRecords(doc: Document, options: TextRecordOptions): TextRecordsExport {
  const result: TextRecordsExport = { version: 1, pages: [], records: [] };
  for (const { source, rows } of recordPages(doc, options)) {
    result.pages.push(source);
    for (const row of rows) result.records.push(row);
  }
  return result;
}

const csvString = (text: string): string => '"' + text.replace(/"/g, '""') + '"';

export function exportTextRecordsCsv(doc: Document, options: TextRecordOptions): string {
  const lines = [CSV_HEADER];
  for (const { rows } of recordPages(doc, options)) {
    for (const row of rows) {
      lines.push([
        row.page, csvString(row.kind), row.start, row.end, csvString(row.text),
        csvString(row.before), csvString(row.after), csvString(JSON.stringify(row.quads)),
      ].join(','));
    }
  }
  return lines.join('\r\n') + '\r\n';
}
