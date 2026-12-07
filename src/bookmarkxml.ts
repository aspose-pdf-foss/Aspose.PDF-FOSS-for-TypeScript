import type { Document } from './document.js';
import { firstBookmarkPages, localDestArray, walkOutlineItems, type OutlineItem } from './outline.js';
import { isDict, isName, isString, type PdfDict } from './types.js';
import { escapeXml, INVALID_XML_CHAR } from './xml.js';

export interface JavaBookmarkXmlOptions {
  /** Emit XML or append bookmarks even when the loss report contains entries. */
  allowLoss?: boolean;
}

export interface JavaBookmarkXmlLoss {
  /** 1-based sibling indexes from the first level of the exchanged tree. */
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

/** Project a raw target so unmodelled actions, successor actions and named
 * destinations are still visible to the loss report. No action is executed. */
function bookmarkPage(doc: Document, node: PdfDict, pages: Map<PdfDict, number>, lose: (reason: string) => void): number {
  const action = doc.resolve(node.get('A'));
  const subtype = isDict(action) ? doc.resolve(action.get('S')) : null;
  const local = isName(subtype) && subtype.name === 'GoTo';
  let dest = doc.resolve(node.get('Dest'));
  if (node.get('A') != null) {
    if (!local || dest !== null) {
      lose(`Action ${isName(subtype) ? '/' + subtype.name : '(unknown)'} is omitted.`);
    } else if (isDict(action)) {
      dest = doc.resolve(action.get('D'));
      for (const [key, value] of action) {
        if (value !== null && key !== 'Type' && key !== 'S' && key !== 'D') lose(`GoTo action detail /${key} is omitted.`);
      }
    }
  }
  if (dest === null && !local && node.get('Dest') == null) return 0;
  if (isString(dest) || isName(dest)) lose('Named destination is reduced to its local page.');
  const array = localDestArray(doc, node);
  const target = array && doc.resolve(array[0]);
  const page = isDict(target) ? pages.get(target) : undefined;
  if (page === undefined || !array) {
    lose('Unresolved local destination becomes a bookmark without a target.');
    return 0;
  }
  const view = doc.resolve(array[1]);
  const zoom = doc.resolve(array[4]);
  // In PDF an XYZ zoom of zero has the same meaning as null (retain zoom).
  if (!(array.length === 5 && isName(view) && view.name === 'XYZ' &&
      doc.resolve(array[2]) === null && doc.resolve(array[3]) === null && (zoom === null || zoom === 0))) {
    lose(`Destination view ${isName(view) ? '/' + view.name : '(unknown)'} becomes Java's default XYZ view.`);
  }
  return page;
}

export function exportJavaBookmarkXml(doc: Document, options: JavaBookmarkXmlOptions = {}): JavaBookmarkXmlExportResult {
  const losses: JavaBookmarkXmlLoss[] = [];
  const lines = ['<?xml version="1.0" encoding="UTF-8"?>', '<Bookmarks>'];
  const root = doc.resolve(doc.catalog().get('Outlines'));
  if (isDict(root)) {
    const nodes = new WeakMap<OutlineItem, PdfDict>();
    const items = walkOutlineItems(doc, root, (item, node) => {
      nodes.set(item, node);
      return true;
    });
    const pages = firstBookmarkPages(doc);
    const write = (siblings: OutlineItem[], parent: number[], indent: string) => {
      for (const [i, item] of siblings.entries()) {
        const path = [...parent, i + 1];
        const lose = (reason: string) => { losses.push({ path, title: item.Title, reason }); };
        const node = nodes.get(item)!;
        const page = bookmarkPage(doc, node, pages, lose);
        const style = [item.Bold && 'bold', item.Italic && 'italic',
          item.Color?.some(channel => channel !== 0) && 'color', item.Open === false && 'collapsed'];
        if (style.some(Boolean)) lose(`Bookmark presentation is omitted (${style.filter(Boolean).join(', ')}).`);
        if (node.get('SE') != null) lose('Structure element reference /SE is omitted.');
        let title = item.Title;
        if (INVALID_XML_CHAR.test(title)) {
          lose('Title contains a character XML cannot represent. It is replaced with U+FFFD.');
          title = Array.from(title, ch => INVALID_XML_CHAR.test(ch) ? '\uFFFD' : ch).join('');
        }
        const escaped = escapeXml(title).replace(/'/g, '&apos;').replace(/\r/g, '&#xD;');
        lines.push(`${indent}<Bookmark>`, `${indent}  <Title>${escaped}</Title>`,
          `${indent}  <PageNumber>${page}</PageNumber>`);
        if (item.Children?.length) {
          lines.push(`${indent}  <Children>`);
          write(item.Children, path, indent + '    ');
          lines.push(`${indent}  </Children>`);
        }
        lines.push(`${indent}</Bookmark>`);
      }
    };
    write(items, [], '  ');
  }
  if (losses.length && options.allowLoss !== true) return { losses };
  lines.push('</Bookmarks>', '');
  return { xml: lines.join('\n'), losses };
}
