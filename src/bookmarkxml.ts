import type { Document } from './document.js';
import { decodePdfByteString } from './metadata.js';
import { firstBookmarkPages, localDestArray, walkOutlineItems, type OutlineItem } from './outline.js';
import { isDict, isName, isString, type PdfDict, type PdfObject } from './types.js';
import { escapeXml, INVALID_XML_CHAR } from './xml.js';

export interface JavaBookmarkXmlOptions {
  /** Accept the reported conversions for this call only. By default a loss
   *  withholds the export or prevents the whole append. Malformed input
   *  and resource limit failures still throw. */
  allowLoss?: boolean;
}

export interface JavaBookmarkXmlLoss {
  /** 1-based sibling indexes in the exchanged tree. An empty path denotes
   *  the XML root, independent of any existing bookmarks in the PDF. */
  path: number[];
  title: string;
  reason: string;
}

export interface JavaBookmarkXmlExportResult {
  /** Absent when a loss needs the caller's approval. */
  xml?: string;
  losses: JavaBookmarkXmlLoss[];
}

export interface JavaBookmarkXmlImportResult {
  /** Count of appended bookmarks, including descendants. */
  imported: number;
  losses: JavaBookmarkXmlLoss[];
}

/** C# PdfBookmarkEditor exchange options. Accept reported losses with
 *  `allowLoss: true` separately on each export or import. */
export type CSharpBookmarkXmlOptions = JavaBookmarkXmlOptions;
/** A lost detail identified by title, reason and 1-based sibling path.
 *  An empty path refers to the document root. */
export type CSharpBookmarkXmlLoss = JavaBookmarkXmlLoss;
/** Conversion losses and optional XML text with a singular Bookmark root. */
export type CSharpBookmarkXmlExportResult = JavaBookmarkXmlExportResult;
/** Conversion losses and the number of appended titles, including descendants. */
export type CSharpBookmarkXmlImportResult = JavaBookmarkXmlImportResult;

/** C++ PdfBookmarkEditor exchange options. Losses require explicit approval. */
export type CppBookmarkXmlOptions = JavaBookmarkXmlOptions;
/** A conversion loss with a one-based sibling path relative to the exchanged tree. */
export type CppBookmarkXmlLoss = JavaBookmarkXmlLoss;
/** Losses and, when permitted, ASCII XML with numeric Unicode references. */
export type CppBookmarkXmlExportResult = JavaBookmarkXmlExportResult;
/** Losses and the number of appended titles, including descendants. */
export type CppBookmarkXmlImportResult = JavaBookmarkXmlImportResult;

export interface BookmarkTarget {
  page: number;
  view?: PdfObject[];
  named?: string;
  uri?: string;
  action?: string;
}

/** Project a raw target so unmodelled actions, successor actions and named
 * destinations are still visible to the loss report. No action is executed. */
function bookmarkTarget(doc: Document, node: PdfDict, pages: Map<PdfDict, number>, lose: (reason: string) => void,
  cpp: boolean): BookmarkTarget {
  const action = doc.resolve(node.get('A'));
  const subtype = isDict(action) ? doc.resolve(action.get('S')) : null;
  const local = isName(subtype) && subtype.name === 'GoTo';
  let dest = doc.resolve(node.get('Dest'));
  if (node.get('A') != null) {
    if (cpp && node.get('Dest') != null) {
      lose('Conflicting /A and /Dest entries are omitted.');
      return { page: 0 };
    }
    if (cpp && isDict(action) && isName(subtype) && subtype.name === 'URI') {
      for (const [key, value] of action) {
        if (value !== null && !['Type', 'S', 'URI'].includes(key)) lose(`URI action detail /${key} is omitted.`);
      }
      const raw = doc.resolve(action.get('URI'));
      const uri = isString(raw) ? decodePdfByteString(raw.bytes) : '';
      if (uri.trim() && !INVALID_XML_CHAR.test(uri)) return { page: 0, uri };
      lose('Missing or invalid URI target is omitted.');
      return { page: 0 };
    }
    if (!local || dest !== null) {
      lose(`Action ${isName(subtype) ? '/' + subtype.name : '(unknown)'} is omitted.`);
      if (dest === null) return { page: 0, action: isName(subtype) ? subtype.name : 'Unknown' };
    } else if (isDict(action)) {
      dest = doc.resolve(action.get('D'));
      for (const [key, value] of action) {
        if (value !== null && key !== 'Type' && key !== 'S' && key !== 'D') lose(`GoTo action detail /${key} is omitted.`);
      }
    }
  }
  if (dest === null && !local && node.get('Dest') == null) return { page: 0 };
  const named = isString(dest) ? decodePdfByteString(dest.bytes) : isName(dest) ? dest.name : undefined;
  if (named !== undefined) {
    if (!cpp) lose('Named destination is reduced to its local page.');
    else if (!named || INVALID_XML_CHAR.test(named)) {
      lose('Invalid named destination is omitted.');
      return { page: 0 };
    }
  }
  const array = localDestArray(doc, node);
  const target = array && doc.resolve(array[0]);
  const page = isDict(target) ? pages.get(target) : undefined;
  if (page === undefined || !array) {
    lose('Unresolved local destination becomes a bookmark without a target.');
    return { page: 0 };
  }
  return { page, named, view: array.slice(1).map(p => doc.resolve(p)) };
}

function javaPage({ page, view: parts }: BookmarkTarget, lose: (reason: string) => void): string {
  if (!parts) return String(page);
  const [view, left, top, zoom] = parts;
  // In PDF an XYZ zoom of zero has the same meaning as null (retain zoom).
  if (!(parts.length === 4 && isName(view) && view.name === 'XYZ' &&
      left === null && top === null && (zoom === null || zoom === 0))) {
    lose(`Destination view ${isName(view) ? '/' + view.name : '(unknown)'} becomes Java's default XYZ view.`);
  }
  return String(page);
}

export interface BookmarkXmlNode {
  title: string;
  page: string;
  named?: string;
  uri?: string;
  style?: string;
  action?: string;
  open?: boolean;
  children: BookmarkXmlNode[];
}

/** Apply destination rules during traversal so every loss for a parent
 * precedes those for its children in every dialect. */
export function bookmarkXmlTree(doc: Document, dialect: 'Java' | 'C#' | 'C++',
  formatPage: (target: BookmarkTarget, lose: (reason: string) => void) => string) {
  const losses: JavaBookmarkXmlLoss[] = [];
  const root = doc.resolve(doc.catalog().get('Outlines'));
  let tree: BookmarkXmlNode[] = [];
  if (isDict(root)) {
    const nodes = new WeakMap<OutlineItem, PdfDict>();
    const items = walkOutlineItems(doc, root, (item, node) => {
      nodes.set(item, node);
      return true;
    });
    const pages = firstBookmarkPages(doc);
    const project = (siblings: OutlineItem[], parent: number[]): BookmarkXmlNode[] =>
      siblings.map((item, i) => {
        const path = [...parent, i + 1];
        const lose = (reason: string) => { losses.push({ path, title: item.Title, reason }); };
        const node = nodes.get(item)!;
        const cpp = dialect === 'C++';
        const target = bookmarkTarget(doc, node, pages, lose, cpp);
        const page = formatPage(target, lose);
        const style = [!cpp && item.Bold && 'bold', !cpp && item.Italic && 'italic',
          item.Color?.some(channel => channel !== 0) && 'color', dialect === 'Java' && item.Open === false && 'collapsed'];
        if (style.some(Boolean)) lose(`Bookmark presentation is omitted (${style.filter(Boolean).join(', ')}).`);
        if (node.get('SE') != null) lose('Structure element reference /SE is omitted.');
        let title = item.Title;
        if (INVALID_XML_CHAR.test(title)) {
          lose('Title contains a character XML cannot represent. It is replaced with U+FFFD.');
          title = Array.from(title, ch => INVALID_XML_CHAR.test(ch) ? '\uFFFD' : ch).join('');
        }
        if (cpp) {
          const trimmed = trimCppTitle(title);
          if (trimmed !== title) lose('C++ trims leading and trailing title whitespace.');
          title = trimmed;
        }
        return { title, page, action: target.action, named: target.named, uri: target.uri,
          style: cpp ? [item.Italic && 'italic', item.Bold && 'bold'].filter(Boolean).join(' ') : undefined,
          open: item.Open, children: project(item.Children ?? [], path) };
      });
    tree = project(items, []);
  }
  return { tree, losses };
}

/** PdfBookmarkEditor trims only the four XML whitespace characters. */
export function trimCppTitle(title: string): string {
  let start = 0, end = title.length;
  while (start < end && ' \t\r\n'.includes(title[start])) start++;
  while (end > start && ' \t\r\n'.includes(title[end - 1])) end--;
  return title.slice(start, end);
}

export function exportJavaBookmarkXml(doc: Document, options: JavaBookmarkXmlOptions = {}): JavaBookmarkXmlExportResult {
  const { tree, losses } = bookmarkXmlTree(doc, 'Java', javaPage);
  if (losses.length && options.allowLoss !== true) return { losses };
  const lines = ['<?xml version="1.0" encoding="UTF-8"?>', '<Bookmarks>'];
  const write = (siblings: BookmarkXmlNode[], indent: string) => {
    for (const item of siblings) {
      const escaped = escapeXml(item.title).replace(/'/g, '&apos;').replace(/\r/g, '&#xD;');
      lines.push(`${indent}<Bookmark>`, `${indent}  <Title>${escaped}</Title>`,
        `${indent}  <PageNumber>${item.page}</PageNumber>`);
      if (item.children.length) {
        lines.push(`${indent}  <Children>`);
        write(item.children, indent + '    ');
        lines.push(`${indent}  </Children>`);
      }
      lines.push(`${indent}</Bookmark>`);
    }
  };
  write(tree, '  ');
  lines.push('</Bookmarks>', '');
  return { xml: lines.join('\n'), losses };
}
