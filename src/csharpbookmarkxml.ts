import type { Document } from './document.js';
import {
  bookmarkXmlTree, type BookmarkTarget, type BookmarkXmlNode, type CSharpBookmarkXmlOptions, type CSharpBookmarkXmlLoss,
  type CSharpBookmarkXmlExportResult, type CSharpBookmarkXmlImportResult,
} from './bookmarkxml.js';
import { appendBookmarks, parseBookmarkXml } from './bookmarkxmlimport.js';
import { PdfParseError } from './errors.js';
import { firstBookmarkPages, type OutlineItem, type OutlineTarget } from './outline.js';
import { isName, name, type PdfDict } from './types.js';
import { escapeXml, type XmlNode } from './xml.js';

const arity = new Map([
  ['XYZ', 3], ['Fit', 0], ['FitH', 1], ['FitV', 1], ['FitR', 4], ['FitB', 0], ['FitBH', 1], ['FitBV', 1],
]);
// The only action data in this dialect is a fixed label and, for local
// GoTo, the Page attribute. Never serialize action payloads or vendor names.
const labels = new Set(['GoToR', 'URI', 'Launch', 'Named', 'JavaScript', 'SubmitForm', 'ImportData', 'Hide', 'Rendition']);

function formatPage({ page, view, named }: BookmarkTarget, lose: (reason: string) => void): string {
  if (!page) return '';
  if (named || !view) return String(page); // .NET resolves a destination name to just its page.
  const [type, ...args] = view;
  const kind = isName(type) ? type.name : '(unknown)';
  if (arity.get(kind) !== args.length || args.some(v => v === null ? kind === 'FitR' : !Number.isFinite(v))) {
    lose(`Unsupported destination view /${kind} becomes a page number.`);
    return String(page);
  }
  // Zero zoom already means "keep current". Zero coordinates are absolute.
  if (args.some((v, i) => v === null && !(kind === 'XYZ' && i === 2)))
    lose(`Unspecified ${kind} coordinates become zero.`);
  return [page, kind, ...args.map(v => v ?? 0)].join(' ');
}

export function exportCSharpBookmarkXml(doc: Document, options: CSharpBookmarkXmlOptions = {}): CSharpBookmarkXmlExportResult {
  const { tree, losses } = bookmarkXmlTree(doc, 'C#', formatPage);
  if (losses.length && options.allowLoss !== true) return { losses };
  const lines = ['<?xml version="1.0" encoding="UTF-8"?>', '<Bookmark>'];
  function write(item: BookmarkXmlNode): string {
    const { page, action } = item;
    const label = action === undefined ? 'GoTo' : labels.has(action) ? action : 'Unknown';
    const open = item.children.length ? ` Open="${item.open ? 'True' : 'False'}"` : '';
    const attrs = (page ? ` Page="${page}"` : '') + ` Action="${label}"${open}`;
    const title = escapeXml(item.title).replace(/\r/g, '&#xD;').replace(/\n/g, '&#xA;')
      .replace(/[^\x00-\xff]/gu, ch => '&#x' + ch.codePointAt(0)!.toString(16).toUpperCase() + ';');
    // No indentation inside mixed content: it would become title text.
    if (!title && !item.children.length) return `<Title${attrs} />`;
    return `<Title${attrs}>${title}${item.children.map(write).join('')}</Title>`;
  }
  for (const root of tree) lines.push('  ' + write(root));
  lines.push('</Bookmark>', '');
  return { xml: lines.join('\n'), losses };
}

/** A bare page denotes XYZ 0 0 0. Legacy FitH/V and FitBH/BV may omit
 * their single coordinate. FitR always needs a complete rectangle. */
function parsePage(value: string) {
  const [number, kind = 'XYZ', ...tokens] = value.trim().split(/\s+/);
  const page = /^\+?\d+$/.test(number) ? Number(number) : NaN;
  const size = arity.get(kind);
  if (!Number.isSafeInteger(page) || page < 1 || size === undefined || tokens.length > size ||
      (kind === 'FitR' && tokens.length !== size)) return;
  const args: (number | null)[] = [];
  for (const token of tokens) {
    if (!/^[+-]?(?:\d+\.?\d*|\.\d+)(?:[Ee][+-]?\d+)?$/.test(token) || !Number.isFinite(Number(token))) return;
    args.push(Number(token));
  }
  while (args.length < size) args.push(kind === 'XYZ' ? 0 : null);
  return { page, kind, args };
}

export function importCSharpBookmarkXml(doc: Document, xml: string | Uint8Array,
  options: CSharpBookmarkXmlOptions = {}): CSharpBookmarkXmlImportResult {
  const root = parseBookmarkXml(doc, xml, 'C#');
  if (root.name.toLowerCase() !== 'bookmark') throw new PdfParseError('C# bookmark XML: expected a Bookmark root');
  const losses: CSharpBookmarkXmlLoss[] = [];
  if (root.attrs.size || root.text.trim())
    losses.push({ path: [], title: '', reason: 'Unsupported attributes or text in <Bookmark>.' });
  const targets = new Map<OutlineItem, OutlineTarget>();
  let pages: Map<PdfDict, number> | undefined;
  let count = 0;
  function readList(parent: XmlNode, prefix: number[]): OutlineItem[] {
    const items: OutlineItem[] = [];
    for (const [i, node] of parent.children.entries()) {
      const path = [...prefix, i + 1];
      // XmlWriter indents nested elements when their parent has no text.
      // Keep spaces in actual titles, including escaped line breaks.
      const indented = node.children.length && node.raw?.includes('\n');
      const title = indented ? node.text.trim() : node.text;
      const lose = (reason: string) => { losses.push({ path, title, reason }); };
      if (node.name.toLowerCase() !== 'title') {
        lose(`Unsupported <${node.name}> subtree is skipped.`);
        continue;
      }
      const item: OutlineItem = { Title: title };
      items.push(item);
      count++;
      for (const key of node.attrs.keys()) {
        if (!['Action', 'Page', 'Open'].includes(key)) lose(`Unsupported Title attribute "${key}".`);
      }
      const open = node.attrs.get('Open');
      if (open !== undefined) {
        if (/^(true|false)$/i.test(open)) item.Open = open.toLowerCase() === 'true';
        else lose(`Invalid Open value "${open}".`);
      }
      const action = node.attrs.get('Action');
      const value = node.attrs.get('Page')?.trim();
      if (action && action !== 'GoTo') {
        lose(`Cannot restore bookmark action "${action}" from its label.`);
      } else if (value) {
        const dest = parsePage(value);
        const ref = dest && doc.tryPageRef(dest.page);
        if (!dest || !ref) lose(`Page "${value}" does not select a valid destination in this document.`);
        else {
          pages ??= firstBookmarkPages(doc);
          const first = pages.get(doc.Pages[dest.page - 1].Dict);
          if (first !== dest.page) lose(`Page ${dest.page} shares its PDF page object with page ${first}.`);
          targets.set(item, ['Dest', [ref, name(dest.kind), ...dest.args]]);
        }
      }
      const children = readList(node, path);
      if (children.length) item.Children = children;
    }
    return items;
  }
  const items = readList(root, []);
  return appendBookmarks(doc, { items, count, targets, losses }, options);
}
