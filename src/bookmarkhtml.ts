import type { Document } from './document.js';
import { escapeHtml, shell } from './html.js';
import { decodePdfByteString } from './metadata.js';
import { firstBookmarkPages, localDestArray, parseDest, walkOutlineItems, type OutlineItem } from './outline.js';
import { isDict, isName, isString, type PdfDict, type PdfObject } from './types.js';

export interface BookmarkHtmlOptions {
  /** PDF URL relative to the index, or an absolute HTTP(S) URL. A query
   *  is allowed. Omit credentials and fragments. */
  pdfHref: string;
  /** Allow absolute HTTPS actions or both HTTP and HTTPS. Default 'none'
   *  leaves URI actions as text. Independent of the PDF URL. */
  externalUris?: 'none' | 'https' | 'http-https';
  /** Index title and heading. Defaults to "Bookmarks". */
  title?: string;
}

export interface BookmarkHtmlWarning {
  /** One-based sibling indexes from the top of the outline. */
  path: number[];
  title: string;
  /** Why this bookmark was rendered without a link. */
  reason: string;
}

export interface BookmarkHtmlResult {
  /** Standalone HTML with nested lists and links back to the separate PDF. */
  html: string;
  /** Skipped targets in outline order. Headings without targets are omitted here. */
  warnings: BookmarkHtmlWarning[];
}

// Reject ambiguous input before URL parsing can remove controls or turn
// backslashes into slashes. Never resolve an action against the PDF URL.
const invalidUrl = /[\x00-\x1f\x7f\\\ud800-\udfff]/u;

function webUrl(value: string): URL | undefined {
  const authority = /^https?:\/\/([^/?#]+)/i.exec(value)?.[1];
  if (!authority || authority.includes('@') || invalidUrl.test(value) || !URL.canParse(value)) return;
  return new URL(value);
}

function pdfBase(value: string): string {
  if (typeof value === 'string' && value && value === value.trim() && !invalidUrl.test(value) &&
      !value.includes('#') && !value.startsWith('//') && !value.startsWith('?')) {
    // Keep an existing query and percent escapes intact. A colon in the
    // first path segment requires an explicitly supported absolute URL.
    if (!/^[^/?]*:/.test(value)) return value.replace(/[ "<>]/g, encodeURIComponent);
    const url = webUrl(value);
    if (url) return url.href;
  }
  throw new TypeError('pdfHref must be a relative or HTTP(S) PDF URL without a fragment');
}

export function exportBookmarkHtml(doc: Document, options: BookmarkHtmlOptions): BookmarkHtmlResult {
  const base = pdfBase(options.pdfHref);
  const { externalUris = 'none', title = 'Bookmarks' } = options;
  if (!['none', 'https', 'http-https'].includes(externalUris))
    throw new TypeError("externalUris must be 'none', 'https' or 'http-https'");
  const warnings: BookmarkHtmlWarning[] = [];
  const root = doc.resolve(doc.catalog().get('Outlines'));
  // Keep the PDF dictionary alongside each title. GetOutlines alone cannot
  // distinguish an unknown action from a heading or expose /Next chains.
  const nodes = new WeakMap<OutlineItem, PdfDict>();
  const items = isDict(root) ? walkOutlineItems(doc, root, (item, node) => {
    nodes.set(item, node);
    return true;
  }) : [];
  let pages: Map<PdfDict, number> | undefined;
  function pageOf(raw: PdfObject) {
    const page = doc.resolve(raw);
    if (!isDict(page)) return;
    pages ??= firstBookmarkPages(doc);
    return pages.get(page);
  }
  function href(item: OutlineItem, path: number[]): string | undefined {
    const node = nodes.get(item)!;
    const warn = (reason: string): undefined => {
      warnings.push({ path, title: item.Title, reason });
      return undefined;
    };
    if (node.get('A') != null) {
      if (node.get('Dest') != null) return warn('Conflicting action and destination.');
      const action = doc.resolve(node.get('A'));
      if (!isDict(action)) return warn('Invalid bookmark action.');
      if (action.get('Next') != null) return warn('Chained actions are unsupported.');
      const kind = doc.resolve(action.get('S'));
      if (isName(kind) && kind.name === 'URI') {
        const raw = doc.resolve(action.get('URI'));
        const url = isString(raw) && externalUris !== 'none' && webUrl(decodePdfByteString(raw.bytes));
        if (!url || (externalUris === 'https' && url.protocol !== 'https:'))
          return warn('External URI is invalid or disallowed by policy.');
        return url.href;
      }
      if (!isName(kind) || kind.name !== 'GoTo') return warn('Unsupported bookmark action.');
    } else if (node.get('Dest') == null) return;

    const dest = parseDest(doc, node, pageOf);
    if (dest && 'page' in dest) return base + '#page=' + dest.page;
    if (dest && dest.name && !/[\ud800-\udfff]/u.test(dest.name)) {
      const array = localDestArray(doc, node);
      if (array && pageOf(array[0])) return base + '#nameddest=' + encodeURIComponent(dest.name);
    }
    return warn('Bookmark destination does not resolve in this PDF.');
  }
  function list(siblings: OutlineItem[], parent: number[]): string {
    return '<ul>' + siblings.map((item, index) => {
      const path = [...parent, index + 1];
      const link = href(item, path);
      let label = escapeHtml(item.Title);
      if (item.Italic) label = '<em>' + label + '</em>';
      if (item.Bold) label = '<strong>' + label + '</strong>';
      if (link) label = '<a href="' + escapeHtml(link) + '">' + label + '</a>';
      return '<li>' + label + (item.Children?.length ? list(item.Children, path) : '') + '</li>';
    }).join('') + '</ul>';
  }
  const content = items.length ? list(items, []) : '<p>This document has no bookmarks.</p>';
  const body = '<nav aria-labelledby="bookmarks"><h1 id="bookmarks">' + escapeHtml(title) + '</h1>' + content + '</nav>';
  return { html: shell(doc, body, { title }, 'nav{overflow-wrap:anywhere}'), warnings };
}
