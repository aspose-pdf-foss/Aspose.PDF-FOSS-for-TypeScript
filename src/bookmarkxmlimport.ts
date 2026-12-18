import { isUtf8 } from 'node:buffer';
import type { JavaBookmarkXmlImportResult, JavaBookmarkXmlLoss, JavaBookmarkXmlOptions } from './bookmarkxml.js';
import type { Document } from './document.js';
import { PdfParseError } from './errors.js';
import { buildOutlineList, encodeDest, firstBookmarkPages, type OutlineItem, type OutlineTarget } from './outline.js';
import { checkSerializedObject } from './serialize.js';
import { isDict, isRef, name, ref, sameRef, type PdfDict, type PdfObject, type PdfRef } from './types.js';
import { INVALID_XML_CHAR, parseXml, type XmlNode } from './xml.js';

function invalid(message: string): never {
  throw new PdfParseError(`Bookmark XML: ${message}`);
}

/** Java's facade writes Object.toString() as the Action, including the identity hash. */
const JAVA_LOCAL_ACTION = /^org\.aspose\.pdf\.GoToAction@[0-9a-f]{1,8}$/;

function readBookmarks(doc: Document, root: XmlNode) {
  const targets = new Map<OutlineItem, OutlineTarget>();
  const losses: JavaBookmarkXmlLoss[] = [];
  let firstPages: Map<PdfDict, number> | undefined;
  let count = 0;
  function readList(container: XmlNode, parentPath: number[]): OutlineItem[] {
    if (container.attrs.size || container.text.trim()) invalid(`unexpected content in <${container.name}>`);
    return container.children.map((node, i) => {
      if (node.name !== 'Bookmark' || node.attrs.size || node.text.trim())
        invalid(`expected a Bookmark in <${container.name}>`);
      const path = [...parentPath, i + 1];
      const fields = new Map<string, XmlNode>();
      for (const field of node.children) {
        if (!['Title', 'PageNumber', 'Action', 'Children'].includes(field.name) || fields.has(field.name))
          invalid(`unexpected or duplicate <${field.name}> in Bookmark`);
        if (field.attrs.size || (field.name !== 'Children' && field.children.length))
          invalid(`unexpected markup in <${field.name}>`);
        fields.set(field.name, field);
      }
      const title = fields.get('Title')?.text ?? '';
      const item: OutlineItem = { Title: title };
      count++;
      const pageText = fields.get('PageNumber')?.text.trim() ?? '';
      const page = pageText === '' ? 0 : /^[+-]?\d+$/.test(pageText) ? Number(pageText) : NaN;
      const validPage = Number.isSafeInteger(page) && page >= 1 && page <= doc.Pages.length;
      const pageRef = validPage ? doc.tryPageRef(page) : undefined;
      if (pageRef) {
        firstPages ??= firstBookmarkPages(doc);
        const first = firstPages.get(doc.Pages[page - 1].Dict)!;
        if (first !== page)
          losses.push({ path, title, reason: `PageNumber ${page} shares its PDF page object with page ${first}, where the destination resolves` });
        targets.set(item, ['Dest', encodeDest(pageRef, { type: 'XYZ', zoom: 0 })]);
      } else if (validPage) {
        losses.push({ path, title, reason: `PageNumber ${page} has no indirect PDF page reference for a destination` });
      } else if (page !== 0) {
        losses.push({ path, title, reason: `PageNumber "${pageText}" does not select a page in this document` });
      }
      const action = fields.get('Action')?.text;
      if (action && !(JAVA_LOCAL_ACTION.test(action) && validPage))
        losses.push({ path, title, reason: `Cannot restore bookmark action "${action}"` });
      const children = fields.get('Children');
      if (children) item.Children = readList(children, path);
      return item;
    });
  }
  if (root.name !== 'Bookmarks') invalid('expected a Bookmarks root');
  const items = readList(root, []);
  return { items, count, targets, losses };
}

/** Check the existing top-level chain before linking at its tail. A stale
 * /Last must never let an append disconnect bookmarks referenced elsewhere. */
function existingTail(doc: Document, root: PdfDict) {
  let next = root.get('First'), last: PdfRef | undefined, tail: PdfDict | undefined;
  let visible = 0;
  const seen = new Set<PdfDict>();
  while (next != null) {
    const item = doc.resolve(next);
    if (!isRef(next) || !isDict(item) || seen.has(item)) invalid('invalid existing outline sibling chain');
    seen.add(item);
    const descendants = doc.resolve(item.get('Count'));
    visible += 1 + (typeof descendants === 'number' && descendants > 0 ? descendants : 0);
    last = next;
    tail = item;
    next = item.get('Next');
  }
  if (last ? !sameRef(root.get('Last'), last) : root.get('Last') != null)
    invalid('inconsistent Last in existing outline');
  return { last, tail, visible };
}

export function parseBookmarkXml(doc: Document, xml: string | Uint8Array, dialect: 'Java' | 'C#' | 'C++'): XmlNode {
  if (typeof xml === 'string') {
    doc.loadLimits.enforce('maxDecodedStreamBytes', Buffer.byteLength(xml), 'XML document');
    if (INVALID_XML_CHAR.test(xml)) invalid('invalid XML character');
  } else if (!(xml instanceof Uint8Array)) throw new TypeError('bookmark XML must be a string or Uint8Array');
  else if (dialect !== 'Java') {
    // PdfBookmarkEditor declares ISO-8859-1 in .NET and ISO8859-1 in C++.
    // Do not reinterpret UTF-8 input or already decoded strings.
    doc.loadLimits.enforce('maxDecodedStreamBytes', xml.byteLength, 'XML document');
    const header = Buffer.from(xml.subarray(0, 256)).toString('latin1');
    const encoding = /^<\?xml\s[^?]*?\bencoding\s*=\s*["']([^"']+)["']/i.exec(header)?.[1];
    if (encoding && /^(?:iso-?8859-1|latin1)$/i.test(encoding)) {
      // The C++ exporter escapes titles but copies UTF-8 attribute bytes
      // under this exact label. Keep genuine single-byte exports readable.
      if (!(dialect === 'C++' && /^iso8859-1$/i.test(encoding) && isUtf8(xml)))
        xml = Buffer.from(xml).toString('latin1');
    } else if (encoding && !/^utf-8$/i.test(encoding)) invalid('unsupported encoding ' + encoding);
  }
  return parseXml(typeof xml === 'string' ? new TextEncoder().encode(xml) : xml, doc.loadLimits,
    { completeDocument: true, normalize: true, qnames: true });
}

export function importJavaBookmarkXml(doc: Document, xml: string | Uint8Array,
  options: JavaBookmarkXmlOptions = {}): JavaBookmarkXmlImportResult {
  return appendBookmarks(doc, readBookmarks(doc, parseBookmarkXml(doc, xml, 'Java')), options);
}

export function appendBookmarks(doc: Document, { items, count, targets, losses }: ReturnType<typeof readBookmarks>,
  options: JavaBookmarkXmlOptions): JavaBookmarkXmlImportResult {
  if (count === 0 || (losses.length && options.allowLoss !== true)) return { imported: 0, losses };

  const catalog = doc.catalog();
  const originalRef = catalog.get('Outlines');
  const root = originalRef == null ? new Map<string, PdfObject>([['Type', name('Outlines')]]) : doc.resolve(originalRef);
  if (!isDict(root) || (originalRef != null && !isRef(originalRef))) invalid('invalid existing outline root');
  const { last, tail, visible } = existingTail(doc, root);

  // Stage all allocations. Repeated allocObject calls scan the whole live
  // object map for each bookmark and expose partially written trees on error.
  let next = 0, existingObjects = 0;
  for (const [object] of doc.objectEntries()) {
    next = Math.max(object.num, next);
    existingObjects++;
  }
  const needed = count + (originalRef == null ? 1 : 0);
  doc.loadLimits.enforce('maxObjects', existingObjects + needed + 1, 'bookmark import');
  if (!Number.isSafeInteger(next + needed)) invalid('unsafe PDF object numbering');
  const staged = new Map<number, PdfObject>();
  const alloc = (obj: PdfObject): number => {
    staged.set(++next, obj);
    return next;
  };
  const rootRef = originalRef ?? ref(alloc(root));
  const built = buildOutlineList(items, rootRef, { alloc, targets });
  const firstRef = ref(built.first);
  if (last) (staged.get(built.first) as PdfDict).set('Prev', last);
  const updatedRoot = new Map(root);
  if (!last) updatedRoot.set('First', firstRef);
  updatedRoot.set('Last', ref(built.last));
  updatedRoot.set('Count', visible + built.visible);
  if (originalRef == null) {
    const catalogRef = doc.trailer.get('Root');
    checkSerializedObject(new Map(catalog).set('Outlines', rootRef), doc.loadLimits, 'bookmark import',
      isRef(catalogRef) ? catalogRef : undefined);
  }
  checkSerializedObject(updatedRoot, doc.loadLimits, 'bookmark import', rootRef);
  if (last && tail) checkSerializedObject(new Map(tail).set('Next', firstRef), doc.loadLimits, 'bookmark import', last);
  for (const [num, obj] of staged) checkSerializedObject(obj, doc.loadLimits, 'bookmark import', ref(num));

  for (const [num, obj] of staged) doc.replaceObject(num, obj);
  if (tail) tail.set('Next', firstRef);
  for (const [key, value] of updatedRoot) root.set(key, value);
  if (originalRef == null) catalog.set('Outlines', rootRef);
  return { imported: count, losses };
}
