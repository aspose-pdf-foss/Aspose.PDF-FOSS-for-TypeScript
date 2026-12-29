import type { Document } from './document.js';
import { readFilespecBytes } from './embeddedfile.js';
import { rethrowLimit } from './errors.js';
import { rewriteRefs } from './extractor.js';
import { decodePdfByteString, decodePdfText, encodePdfByteString, encodePdfText } from './metadata.js';
import { lookupNameTree } from './nametree.js';
import { decodeView, encodeDest, resolveNamedDest, type PageDest } from './outline.js';
import { isArray, isDict, isName, isString, name, type PdfDict, type PdfObject, type PdfRef, type PdfString } from './types.js';

type Key = string | Uint8Array;

/** Portable external file-specification fields. Paths retain their original byte spelling. */
export interface EmbeddedFileSpecification {
  Type?: 'Filespec';
  FS?: string;
  F?: Key;
  UF?: string;
  DOS?: Key;
  Mac?: Key;
  Unix?: Key;
  Desc?: string;
}

type ExternalFile = Key | EmbeddedFileSpecification;
type ExternalDestination = PageDest | { key: Key } | { name: string };

/** A passive jump into another PDF. Page numbers start at 1 in the target
 *  document, independently of the source page count. A key is a PDF string
 *  and a name is a PDF name object. The viewer resolves the destination. */
export interface GoToRemoteAction {
  type: 'gotoRemote';
  file: ExternalFile;
  dest: ExternalDestination;
  /** True requests a new window, false the current one. Omit for viewer choice. */
  newWindow?: boolean;
}

/** A file launch request for the viewer. The library stores the path
 *  without opening it. Platform-specific commands are outside this type. */
export interface LaunchAction {
  type: 'launch';
  file: ExternalFile;
  /** True requests a new window, false the current one. Omit for viewer choice. */
  newWindow?: boolean;
}

/** One hop in a GoToE target path. An attachment uses its embedded-files
 *  key. An annotation uses a page number or destination key and an annotation
 *  position or /NM text. Numeric positions are one-based and count every
 *  /Annots entry on that page. Prefer a unique /NM when editing the list.
 *  The first matching file attachment wins. A parent hop needs
 *  a parent known to the in-memory resolver. */
export type EmbeddedTargetStep =
  | { kind: 'parent' }
  | { kind: 'attachment'; key: Key }
  | { kind: 'annotation'; page: number | Key; annotation: number | string };

/** Inspect a GoToE action without opening its attachments. Use
 *  `Document.ResolveEmbeddedDestination` to follow the path explicitly.
 *  A destination key is a PDF byte string and a name is a PDF name object. */
export interface GoToEmbeddedAction {
  type: 'gotoEmbedded';
  /** Ordered hops. An empty path requires an external file. */
  target: EmbeddedTargetStep[];
  dest: ExternalDestination;
  /** Preserved for the viewer. Local resolution stops at an external file. */
  file?: ExternalFile;
  /** True requests a new window, false the current one. Omit for viewer choice. */
  newWindow?: boolean;
}

/** The zero-based step identifies where traversal stopped. target.length denotes the final destination. */
export type EmbeddedDestinationResult =
  | { status: 'resolved'; document: Document; destination: PageDest }
  | { status: 'unresolved'; step: number; reason: 'external-file' | 'parent-unavailable' |
      'attachment-not-found' | 'unreadable-attachment' | 'destination-not-found' };

// Keep noncanonical byte strings exact, including distinct name-tree keys
// whose textual representations happen to coincide.
function readKey(value: PdfString): Key {
  const text = decodePdfByteString(value.bytes);
  return Buffer.compare(encodePdfByteString(text), value.bytes) === 0 ? text : new Uint8Array(value.bytes);
}

function keyBytes(key: Key): Uint8Array {
  if (typeof key === 'string') return encodePdfByteString(key);
  if (key instanceof Uint8Array) return key;
  throw new TypeError('destination key must be a string or Uint8Array');
}

function pdfKey(key: Key): PdfString {
  return { kind: 'string', bytes: new Uint8Array(keyBytes(key)) };
}

function readFile(doc: Document, value: PdfObject): ExternalFile | undefined {
  if (isString(value)) return readKey(value);
  if (!isDict(value)) return undefined;
  const file: EmbeddedFileSpecification = {};
  for (const [k, raw] of value) {
    const v = doc.resolve(raw);
    if (k === 'Type' && isName(v) && v.name === 'Filespec') file.Type = 'Filespec';
    else if (k === 'FS' && isName(v)) file.FS = v.name;
    else if ((k === 'UF' || k === 'Desc') && isString(v)) file[k] = decodePdfText(v.bytes);
    else if ((k === 'F' || k === 'DOS' || k === 'Mac' || k === 'Unix') && isString(v)) file[k] = readKey(v);
    else return undefined; // Other filespecs stay opaque rather than losing their operands on reauthoring.
  }
  return hasFilePath(file, true) ? file : undefined;
}

function hasFilePath(file: ExternalFile, allowEmpty = false): boolean {
  if (typeof file === 'string' || file instanceof Uint8Array) return allowEmpty || file.length > 0;
  return !!file && [file.F, file.UF, file.DOS, file.Mac, file.Unix]
    .some(path => path !== undefined && (allowEmpty || !!path?.length));
}

function encodeFile(file: ExternalFile): PdfObject {
  if (typeof file === 'string' || file instanceof Uint8Array) return pdfKey(file);
  if (!hasFilePath(file, true)) throw new TypeError('external file requires a path');
  const dict: PdfDict = new Map();
  for (const [k, v] of Object.entries(file)) {
    if (k === 'Type' && v === 'Filespec') dict.set(k, name(v));
    else if (k === 'FS' && typeof v === 'string' && !/[^\x01-\xff]/u.test(v)) dict.set(k, name(v));
    else if ((k === 'UF' || k === 'Desc') && typeof v === 'string') dict.set(k, { kind: 'string', bytes: encodePdfText(v) });
    else if (k === 'F' || k === 'DOS' || k === 'Mac' || k === 'Unix') dict.set(k, pdfKey(v));
    else throw new TypeError('unsupported external file specification field: ' + k);
  }
  return dict;
}

function indexOf(position: number): number {
  if (!Number.isSafeInteger(position) || position < 1) throw new RangeError('target positions start at 1');
  return position - 1;
}

function isIndex(value: PdfObject): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0 && value < Number.MAX_SAFE_INTEGER;
}

function readStep(doc: Document, dict: PdfDict): EmbeddedTargetStep | undefined {
  const rel = doc.resolve(dict.get('R'));
  if (!isName(rel)) return undefined;
  const key = doc.resolve(dict.get('N')), page = doc.resolve(dict.get('P')), annot = doc.resolve(dict.get('A'));
  if (rel.name === 'P') return key === null && page === null && annot === null ? { kind: 'parent' } : undefined;
  if (rel.name !== 'C') return undefined;
  if (key !== null) return isString(key) && page === null && annot === null ? { kind: 'attachment', key: readKey(key) } : undefined;
  if ((!isIndex(page) && !isString(page)) || (!isIndex(annot) && !isString(annot))) return undefined;
  return { kind: 'annotation', page: isString(page) ? readKey(page) : page + 1,
    annotation: isString(annot) ? decodePdfText(annot.bytes) : annot + 1 };
}

const viewArity = new Map<string, number>([
  ['XYZ', 3], ['Fit', 0], ['FitH', 1], ['FitV', 1], ['FitR', 4], ['FitB', 0], ['FitBH', 1], ['FitBV', 1],
]);

function validView(parts: PdfObject[]): boolean {
  const op = parts[0];
  return isName(op) && viewArity.get(op.name) === parts.length - 1 && parts.slice(1).every(
    n => (n === null && op.name !== 'FitR') || (typeof n === 'number' && Number.isFinite(n)));
}

function readDestination(doc: Document, value: PdfObject): ExternalDestination | undefined {
  if (isString(value)) return { key: readKey(value) };
  if (isName(value)) return { name: value.name };
  if (!isArray(value)) return undefined;
  const first = doc.resolve(value[0]);
  const view = value.slice(1).map(o => doc.resolve(o));
  return isIndex(first) && validView(view) ? { page: first + 1, view: decodeView(view) } : undefined;
}

function hasRemoteDestination(dest: ExternalDestination | undefined): dest is ExternalDestination {
  if (!dest || typeof dest !== 'object' || ['page', 'key', 'name'].filter(k => k in dest).length !== 1) return false;
  if ('key' in dest) return !!dest.key?.length;
  if ('name' in dest) return !!dest.name;
  return true;
}

/** Keep remote names and page indices in the target document's namespace.
 * A file-only /Win dictionary is also used by some Launch producers. */
export function readRemoteAction(doc: Document, dict: PdfDict, kind: 'GoToR' | 'Launch'): GoToRemoteAction | LaunchAction | undefined {
  let raw = doc.resolve(dict.get('F'));
  if (kind === 'Launch') {
    if (dict.has('Mac') || dict.has('Unix')) return undefined;
    // Accept a file-only /Win at action level or nested under /F. Other
    // platform instructions cannot be represented by a single file path.
    const nested = isDict(raw) && raw.size === 1 && raw.has('Win') ? raw : undefined;
    if (nested || dict.has('Win')) {
      if (dict.has('Win') && raw !== null) return undefined;
      const windows = doc.resolve((nested ?? dict).get('Win'));
      if (!isDict(windows) || windows.size !== 1) return undefined;
      raw = doc.resolve(windows.get('F'));
      if (!isString(raw)) return undefined;
    }
  }
  const file = readFile(doc, raw);
  const win = doc.resolve(dict.get('NewWindow'));
  if (file === undefined || !hasFilePath(file) || (win !== null && typeof win !== 'boolean')) return undefined;
  const target = typeof win === 'boolean' ? { file, newWindow: win } : { file };
  if (kind === 'Launch') return { type: 'launch', ...target };
  const dest = readDestination(doc, doc.resolve(dict.get('D')));
  return hasRemoteDestination(dest) ? { type: 'gotoRemote', ...target, dest } : undefined;
}

export function readEmbeddedAction(doc: Document, dict: PdfDict): GoToEmbeddedAction | undefined {
  const dest = readDestination(doc, doc.resolve(dict.get('D')));
  const file = doc.resolve(dict.get('F')), win = doc.resolve(dict.get('NewWindow'));
  if (!dest || (win !== null && typeof win !== 'boolean')) return undefined;
  const action: GoToEmbeddedAction = { type: 'gotoEmbedded', dest, target: [] };
  if (typeof win === 'boolean') action.newWindow = win;
  if (dict.get('F') != null) {
    action.file = readFile(doc, file);
    if (action.file === undefined) return undefined;
  }
  const seen = new Set<PdfDict>();
  let raw = dict.get('T');
  while (raw != null) {
    const node = doc.resolve(raw);
    if (!isDict(node) || seen.has(node)) return undefined;
    seen.add(node);
    doc.loadLimits.enforce('maxNestingDepth', seen.size, 'embedded target path');
    const step = readStep(doc, node);
    if (!step) return undefined;
    action.target.push(step);
    raw = node.get('T');
  }
  return action.file !== undefined || action.target.length ? action : undefined;
}

/** Rebind only selectors evaluated in this input document. Child PDF bytes
 * and external files keep their own attachment, page and destination names. */
export function copyMergedEmbeddedAction(doc: Document, action: PdfDict, pageOffset: number,
  annotationPositions: WeakMap<PdfObject[], number[]>,
  aliases: ReadonlyMap<string, PdfString>, destination: (key: PdfObject) => PdfObject | undefined,
  remap: (ref: PdfRef) => PdfRef, allocate: (value: PdfDict) => PdfRef): PdfDict {
  const copy = new Map(action);
  copy.delete('Next'); // The caller copies successor actions in their own right.
  const typed = action.get('F') == null ? readEmbeddedAction(doc, action) : undefined;
  if (!typed) {
    rewriteRefs(copy, remap);
    return copy;
  }
  // Keep the raw dictionaries, including unrecognised keys and string bytes.
  // Build each /T separately: two actions may share a target dictionary yet
  // enter it from different documents, requiring different output operands.
  copy.delete('T');
  let original = action, parent: PdfDict | undefined, first: PdfRef | undefined;
  let level: number | undefined = 0;
  for (const step of typed.target) {
    original = doc.resolve(original.get('T')) as PdfDict;
    const node = new Map(original);
    node.delete('T');
    if (level === 0 && step.kind === 'attachment') {
      const renamed = aliases.get(Buffer.from(keyBytes(step.key)).toString('hex'));
      if (renamed) node.set('N', renamed);
    } else if (level === 0 && step.kind === 'annotation') {
      const page = doc.resolve(node.get('P'));
      if (typeof page === 'number') node.set('P', page + pageOffset);
      else node.set('P', destination(page) ?? page);
      if (typeof step.annotation === 'number')
        node.set('A', mergedAnnotationIndex(doc, step.page, step.annotation - 1, annotationPositions));
    }
    if (level !== undefined) {
      if (step.kind === 'parent') level = level ? level - 1 : undefined;
      else level++;
    }
    rewriteRefs(node, remap);
    const output = allocate(node);
    if (parent) parent.set('T', output);
    else first = output;
    parent = node;
  }
  if (level === 0) {
    const dest = doc.resolve(action.get('D'));
    if (isArray(dest)) copy.set('D', [(doc.resolve(dest[0]) as number) + pageOffset, ...dest.slice(1)]);
    else copy.set('D', destination(dest) ?? dest);
  }
  rewriteRefs(copy, remap);
  if (first) copy.set('T', first);
  return copy;
}

function encodeStep(step: EmbeddedTargetStep): PdfDict {
  const node: PdfDict = new Map([['R', name(step.kind === 'parent' ? 'P' : 'C')]]);
  switch (step.kind) {
    case 'parent': break;
    case 'attachment': node.set('N', pdfKey(step.key)); break;
    case 'annotation':
      node.set('P', typeof step.page === 'number' ? indexOf(step.page) : pdfKey(step.page));
      if (typeof step.annotation === 'number') node.set('A', indexOf(step.annotation));
      else if (typeof step.annotation === 'string') node.set('A', { kind: 'string', bytes: encodePdfText(step.annotation) });
      else throw new TypeError('embedded annotation selector must be a position or name');
      break;
    default: throw new TypeError('unknown embedded target step');
  }
  return node;
}

function encodeDestination(dest: ExternalDestination): PdfObject {
  if ('key' in dest) return pdfKey(dest.key);
  if ('name' in dest) {
    if (typeof dest.name !== 'string' || /[^\x01-\xff]/u.test(dest.name))
      throw new TypeError('destination name must be a PDF byte name');
    return name(dest.name);
  }
  const view = dest.view ?? { type: 'Fit' };
  const array = encodeDest(indexOf(dest.page), view);
  if (!viewArity.has(view.type) || !validView(array.slice(1))) throw new TypeError('invalid destination view');
  return array;
}

function setFileAndWindow(dict: PdfDict, action: GoToEmbeddedAction | GoToRemoteAction | LaunchAction): void {
  if (action.file !== undefined) dict.set('F', encodeFile(action.file));
  if (action.newWindow !== undefined) {
    if (typeof action.newWindow !== 'boolean') throw new TypeError('newWindow must be boolean');
    dict.set('NewWindow', action.newWindow);
  }
}

export function encodeRemoteAction(action: GoToRemoteAction | LaunchAction): PdfDict {
  if (!hasFilePath(action.file)) throw new TypeError('action.file requires a non-empty path');
  const dict: PdfDict = new Map([['S', name(action.type === 'gotoRemote' ? 'GoToR' : 'Launch')]]);
  setFileAndWindow(dict, action);
  if (action.type === 'gotoRemote') {
    const { dest } = action;
    if (!hasRemoteDestination(dest)) throw new TypeError('remote destination requires one page, non-empty key or name');
    // encodeDest normalizes omitted coordinates to null. Reject wrong types
    // before that conversion can turn a malformed view into a valid one.
    if ('page' in dest && dest.view && Object.entries(dest.view).some(
      ([k, v]) => k !== 'type' && v != null && !Number.isFinite(v)))
      throw new TypeError('remote view coordinates must be finite numbers or null');
    dict.set('D', encodeDestination(dest));
  }
  return dict;
}

export function encodeEmbeddedAction(doc: Document, action: GoToEmbeddedAction): PdfDict {
  if (!Array.isArray(action.target) || (!action.target.length && action.file === undefined))
    throw new TypeError('embedded action requires a target path or file');
  doc.loadLimits.enforce('maxNestingDepth', action.target.length, 'embedded target path');
  const dict: PdfDict = new Map<string, PdfObject>([['S', name('GoToE')], ['D', encodeDestination(action.dest)]]);
  setFileAndWindow(dict, action);
  let previous = dict;
  for (const step of action.target) {
    const node = encodeStep(step);
    previous.set('T', node);
    previous = node;
  }
  return dict;
}

function namedPage(doc: Document, key: Key): PageDest | undefined {
  let value = resolveNamedDest(doc, key);
  if (isDict(value)) value = doc.resolve(value.get('D'));
  if (!isArray(value)) return undefined;
  const page = doc.pageNumberOf(value[0]);
  const view = value.slice(1).map(o => doc.resolve(o));
  return page !== undefined && validView(view) ? { page, view: decodeView(view) } : undefined;
}

function pageAnnotations(doc: Document, selector: number | Key): PdfObject | undefined {
  const page = typeof selector === 'number' ? selector : namedPage(doc, keyBytes(selector))?.page;
  return page && doc.resolve(doc.Pages[page - 1]?.Dict.get('Annots'));
}

function mergedAnnotationIndex(doc: Document, page: number | Key, index: number,
  cache: WeakMap<PdfObject[], number[]>): number {
  const annots = pageAnnotations(doc, page);
  if (!isArray(annots) || index >= annots.length) return index;
  let positions = cache.get(annots);
  if (!positions) {
    // Merge copies only dictionaries from /Annots. A removed slot must
    // stay unresolved, even if a file attachment now occupies it.
    let kept = 0;
    positions = annots.map(raw => isDict(doc.resolve(raw)) ? kept++ : annots.length);
    cache.set(annots, positions);
  }
  return positions[index];
}

function childFilespec(doc: Document, step: Exclude<EmbeddedTargetStep, { kind: 'parent' }>): PdfObject | undefined {
  if (step.kind === 'attachment') {
    const names = doc.resolve(doc.catalog().get('Names'));
    return isDict(names) ? lookupNameTree(doc, names.get('EmbeddedFiles') ?? null, keyBytes(step.key)) : undefined;
  }
  const annots = pageAnnotations(doc, step.page);
  if (!isArray(annots)) return undefined;
  const candidates = typeof step.annotation === 'number' ? [annots[step.annotation - 1]] : annots;
  for (const candidate of candidates) {
    const a = doc.resolve(candidate);
    if (!isDict(a)) continue;
    const subtype = doc.resolve(a.get('Subtype'));
    if (!isName(subtype) || subtype.name !== 'FileAttachment') continue;
    const nm = doc.resolve(a.get('NM'));
    if (typeof step.annotation === 'number' || (isString(nm) && decodePdfText(nm.bytes) === step.annotation)) return a.get('FS');
  }
  return undefined;
}

// A child reached through inspection can later resolve its own parent links.
// Independently opened bytes have no discoverable parent.
const embeddedParents = new WeakMap<Document, Document>();

export function resolveEmbeddedDestination(root: Document, action: GoToEmbeddedAction,
  openChild: (bytes: Uint8Array) => Document): EmbeddedDestinationResult {
  // The resolver also accepts caller-authored actions. Apply the same full
  // validation as a link or bookmark before consulting any attachment.
  encodeEmbeddedAction(root, action);
  if (action.file !== undefined) return { status: 'unresolved', step: 0, reason: 'external-file' };
  let current = root, openedBytes = 0;
  for (const [i, step] of action.target.entries()) {
    if (step.kind === 'parent') {
      const parent = embeddedParents.get(current);
      if (!parent) return { status: 'unresolved', step: i, reason: 'parent-unavailable' };
      current = parent;
      continue;
    }
    const fs = childFilespec(current, step);
    if (!fs) return { status: 'unresolved', step: i, reason: 'attachment-not-found' };
    try {
      const bytes = readFilespecBytes(current, fs);
      openedBytes += bytes.byteLength;
      root.loadLimits.enforce('maxTotalDecodedBytes', openedBytes, 'embedded PDF inputs');
      const child = openChild(bytes);
      embeddedParents.set(child, current);
      current = child;
    } catch (caught) { rethrowLimit(caught);
      return { status: 'unresolved', step: i, reason: 'unreadable-attachment' };
    }
  }
  const dest = action.dest;
  const destination = 'page' in dest ? { page: dest.page, view: dest.view ?? { type: 'Fit' as const } }
    : namedPage(current, 'key' in dest ? keyBytes(dest.key) : dest.name);
  return destination && current.Pages[destination.page - 1] ? { status: 'resolved', document: current, destination }
    : { status: 'unresolved', step: action.target.length, reason: 'destination-not-found' };
}
