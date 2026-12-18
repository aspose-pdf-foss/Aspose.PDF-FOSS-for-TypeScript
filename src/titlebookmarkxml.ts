import type { Document } from './document.js';
import { encodeAction } from './actions.js';
import { encodePdfByteString } from './metadata.js';
import {
  bookmarkXmlTree, trimCppTitle, type BookmarkTarget, type BookmarkXmlNode,
  type CSharpBookmarkXmlOptions, type CSharpBookmarkXmlLoss, type CSharpBookmarkXmlExportResult,
  type CSharpBookmarkXmlImportResult, type CppBookmarkXmlOptions, type CppBookmarkXmlExportResult,
} from './bookmarkxml.js';
import { appendBookmarks, parseBookmarkXml } from './bookmarkxmlimport.js';
import { PdfParseError } from './errors.js';
import { decodeDest, firstBookmarkPages, resolveNamedDest, type OutlineItem, type OutlineTarget } from './outline.js';
import { isName, name, type PdfDict } from './types.js';
import { escapeXml, type XmlNode } from './xml.js';

const arity = new Map([
  ['XYZ', 3], ['Fit', 0], ['FitH', 1], ['FitV', 1], ['FitR', 4], ['FitB', 0], ['FitBH', 1], ['FitBV', 1],
]);
// The only action data in C# is a fixed label and, for local
// GoTo, the Page attribute. Never serialize action payloads or vendor names.
const labels = new Set(['GoToR', 'URI', 'Launch', 'Named', 'JavaScript', 'SubmitForm', 'ImportData', 'Hide', 'Rendition']);

function formatPage({ page, view, named }: BookmarkTarget, lose: (reason: string) => void, cpp = false): string {
  if (!page) return '';
  if (named !== undefined) return cpp ? '' : String(page);
  if (!view) return String(page);
  const [type, ...args] = view;
  const kind = isName(type) ? type.name : '(unknown)';
  if (arity.get(kind) !== args.length || args.some(v => v === null ? kind === 'FitR' : !Number.isFinite(v))) {
    lose(`Unsupported destination view /${kind} becomes a page number.`);
    return String(page);
  }
  // C++ accepts a list of numeric operands. Omit trailing defaults without
  // shifting any subsequent coordinate. C# supplies zeros for missing XYZ.
  if (cpp) while (args.at(-1) === null) args.pop();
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

/** C++ reads a bare page as Fit, C# as XYZ 0 0 0. Legacy FitH/V and FitBH/BV may omit
 * their single coordinate. FitR always needs a complete rectangle. */
function parsePage(value: string, cpp: boolean) {
  const [number, kind = cpp ? 'Fit' : 'XYZ', ...tokens] = value.trim().split(/\s+/);
  const page = /^\+?\d+$/.test(number) ? Number(number) : NaN;
  const size = arity.get(kind);
  if (!Number.isSafeInteger(page) || page < 1 || size === undefined || tokens.length > size ||
      (kind === 'FitR' && tokens.length !== size)) return;
  const args: (number | null)[] = [];
  for (const token of tokens) {
    if (!/^[+-]?(?:\d+\.?\d*|\.\d+)(?:[Ee][+-]?\d+)?$/.test(token) || !Number.isFinite(Number(token))) return;
    args.push(Number(token));
  }
  while (args.length < size) args.push(!cpp && kind === 'XYZ' ? 0 : null);
  return { page, kind, args };
}

/** ASCII references work with the declared Latin-1 encoding even when
 * C++ decodes attribute values before storing them as UTF-8. */
function cppText(text: string): string {
  return escapeXml(text).replace(/[^\x20-\x7e]/gu, ch => `&#${ch.codePointAt(0)};`);
}

export function exportCppBookmarkXml(doc: Document, options: CppBookmarkXmlOptions = {}): CppBookmarkXmlExportResult {
  const { tree, losses } = bookmarkXmlTree(doc, 'C++', (target, lose) => formatPage(target, lose, true));
  if (losses.length && options.allowLoss !== true) return { losses };
  const lines = ['<?xml version="1.0" encoding="ISO8859-1"?>', '<Bookmark>'];
  function write(items: BookmarkXmlNode[], indent: string) {
    for (const item of items) {
      let attrs = item.style ? ` Style="${item.style}"` : '';
      if (item.named) attrs += ` Named="${cppText(item.named)}" Action="GoTo"`;
      else if (item.uri) attrs += ` URI="${cppText(item.uri)}" Action="URI"`;
      else if (item.page) attrs += ` Page="${item.page}" Action="GoTo"`;
      if (item.children.length) attrs += ` Open="${item.open ? 'True' : 'False'}"`;
      const start = `${indent}<Title${attrs}>${cppText(item.title)}`;
      if (item.children.length) {
        lines.push(start);
        write(item.children, indent + '  ');
        lines.push(indent + '</Title>');
      } else lines.push(start + '</Title>');
    }
  }
  write(tree, '  ');
  lines.push('</Bookmark>', '');
  return { xml: lines.join('\n'), losses };
}

/** Return a Page string for the shared view parser, or a staged PDF target.
 * Drop ambiguous targets even in lossy mode. */
function readCppAttributes(doc: Document, attrs: Map<string, string>, item: OutlineItem,
  lose: (reason: string) => void): string | OutlineTarget | undefined {
  const style = attrs.get('Style')?.trim();
  if (style) {
    const tokens = style.split(/\s+/);
    if (tokens.includes('bold')) item.Bold = true;
    if (tokens.includes('italic')) item.Italic = true;
    if (tokens.some(token => token !== 'bold' && token !== 'italic')) lose(`Unsupported Style value "${style}".`);
  }
  const action = attrs.get('Action');
  const fields = ['Page', 'Named', 'URI'].filter(key => attrs.has(key));
  if (action !== undefined && action !== 'GoTo' && action !== 'URI') {
    lose(`Unsupported bookmark action "${action}".`);
    return;
  }
  if (fields.length > 1 || (action === 'URI') !== (fields[0] === 'URI')) {
    lose(`Conflicting or incomplete target attributes (${[action, ...fields].filter(Boolean).join(', ')}).`);
    return;
  }
  if (fields[0] === 'Page') return attrs.get('Page')!.trim();
  if (fields[0] === 'URI') {
    const uri = attrs.get('URI')!;
    if (uri.trim()) return ['A', encodeAction(doc, { type: 'uri', uri })];
    lose('Empty URI target is omitted.');
  } else if (fields[0] === 'Named') {
    const key = attrs.get('Named')!;
    const bytes = encodePdfByteString(key);
    if (key && decodeDest(doc, resolveNamedDest(doc, bytes), o => doc.pageNumberOf(o)))
      return ['Dest', { kind: 'string', bytes }];
    lose(`Named destination "${key}" does not resolve in this document.`);
  } else if (action) lose('GoTo action has no Page or Named target.');
}

function readCSharpPage(attrs: Map<string, string>, lose: (reason: string) => void): string | undefined {
  const action = attrs.get('Action');
  if (action && action !== 'GoTo') {
    lose(`Cannot restore bookmark action "${action}" from its label.`);
    return;
  }
  return attrs.get('Page')?.trim() || undefined;
}

export function importTitleBookmarkXml(doc: Document, xml: string | Uint8Array, dialect: 'C#' | 'C++',
  options: CSharpBookmarkXmlOptions = {}): CSharpBookmarkXmlImportResult {
  const cpp = dialect === 'C++';
  const root = parseBookmarkXml(doc, xml, dialect);
  if (cpp ? root.name !== 'Bookmark' : root.name.toLowerCase() !== 'bookmark')
    throw new PdfParseError(`${dialect} bookmark XML: expected a Bookmark root`);
  const supported = cpp ? ['Action', 'Page', 'Open', 'Style', 'Named', 'URI'] : ['Action', 'Page', 'Open'];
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
      const title = cpp ? trimCppTitle(node.text) : indented ? node.text.trim() : node.text;
      const lose = (reason: string) => { losses.push({ path, title, reason }); };
      if (cpp ? node.name !== 'Title' : node.name.toLowerCase() !== 'title') {
        lose(`Unsupported <${node.name}> subtree is skipped.`);
        continue;
      }
      const item: OutlineItem = { Title: title };
      items.push(item);
      count++;
      for (const key of node.attrs.keys()) {
        if (!supported.includes(key)) lose(`Unsupported Title attribute "${key}".`);
      }
      const open = node.attrs.get('Open');
      if (open !== undefined) {
        if (/^(true|false)$/i.test(open)) item.Open = open.toLowerCase() === 'true';
        else if (cpp && (open === '1' || open === '0')) item.Open = open === '1';
        else lose(`Invalid Open value "${open}".`);
      }
      const value = cpp ? readCppAttributes(doc, node.attrs, item, lose) : readCSharpPage(node.attrs, lose);
      if (typeof value === 'string') {
        const dest = parsePage(value, cpp);
        const ref = dest && doc.tryPageRef(dest.page);
        if (!dest || !ref) lose(`Page "${value}" does not select a valid destination in this document.`);
        else {
          pages ??= firstBookmarkPages(doc);
          const first = pages.get(doc.Pages[dest.page - 1].Dict);
          if (first !== dest.page) lose(`Page ${dest.page} shares its PDF page object with page ${first}.`);
          targets.set(item, ['Dest', [ref, name(dest.kind), ...dest.args]]);
        }
      } else if (value) targets.set(item, value);
      const children = readList(node, path);
      if (children.length) item.Children = children;
    }
    return items;
  }
  const items = readList(root, []);
  return appendBookmarks(doc, { items, count, targets, losses }, options);
}
