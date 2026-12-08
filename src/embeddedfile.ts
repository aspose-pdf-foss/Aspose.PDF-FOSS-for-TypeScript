import { deflateSync } from 'node:zlib';
import {
  PdfDict, PdfObject, PdfRef, PdfStream, PdfString, name,
  isArray, isDict, isName, isRef, isString, isStream,
} from './types.js';
import { decodePdfByteString, decodePdfText, encodePdfByteString, encodePdfText, formatPdfDate, parsePdfDate } from './metadata.js';
import { md5 } from './crypto.js';
import { inflateStream } from './flate.js';
import { collectNameTree, flatNameNode, nameTreeEntries, removeNameTreeEntries, renameNameTreeKey, upsertNameTreeEntry } from './nametree.js';
import { availableCopyName } from './formcopyresources.js';
import { LoadLimits } from './loadlimits.js';
import { reachableContainers } from './associatedfile.js';
import { PdfParseError } from './errors.js';
import type { Document } from './document.js';

const relationships = ['Source', 'Data', 'Alternative', 'Supplement', 'Unspecified',
  'EncryptedPayload', 'FormData', 'Schema'] as const;
/** Predefined associated-file relationship names from PDF/A-3 and PDF 2.0. */
export type AFRelationship = typeof relationships[number];

function relationshipName(value: AFRelationship) {
  if (!relationships.includes(value)) throw new RangeError('unknown attachment relationship');
  return name(value);
}

/** Options shared by document-level attachments and FileAttachment annotations. */
export interface AttachmentOptions {
  relationship?: AFRelationship;
  /** MIME type written to the embedded stream's /Subtype (e.g. 'application/pdf'). */
  mimeType?: string;
  /** Human-readable description written to the filespec's /Desc. */
  description?: string;
  /** Compress the bytes with FlateDecode on save. Default true. */
  compress?: boolean;
  /** /Params /CreationDate. Default: now. */
  creationDate?: Date;
  /** /Params /ModDate. Default: now. */
  modDate?: Date;
}

const pdfStr = (s: string): PdfObject => ({ kind: 'string', bytes: encodePdfText(s) });

interface EmbeddedFileFields {
  relationship?: string;
  mimeType?: string;
  description?: string;
  creationDate?: string;
  modDate?: string;
  compress?: boolean;
}

/** Build a /Filespec dict over a freshly allocated /EmbeddedFile stream. The
 *  stream is allocated through `alloc` (its /EF /F and /UF share one object);
 *  the returned /Filespec is NOT allocated — the caller decides where it lives
 *  (name tree value and/or annotation /FS). The /CheckSum is the MD5 of the
 *  UNCOMPRESSED bytes. */
export function buildFilespec(
  bytes: Uint8Array, fileName: string, opts: AttachmentOptions,
  alloc: (o: PdfObject) => PdfRef,
): PdfDict {
  if (typeof fileName !== 'string' || fileName === '')
    throw new RangeError('attachment name must be a non-empty string');
  return buildEmbeddedFilespec(bytes, fileName, {
    relationship: opts.relationship === undefined ? undefined : relationshipName(opts.relationship).name,
    mimeType: opts.mimeType || undefined,
    description: opts.description || undefined,
    creationDate: formatPdfDate(opts.creationDate ?? new Date()),
    modDate: formatPdfDate(opts.modDate ?? new Date()),
    compress: opts.compress ?? true,
  }, alloc);
}

/** Restore filespec fields as stored, including absent dates and custom PDF names. @internal */
export function buildEmbeddedFilespec(
  bytes: Uint8Array, fileName: string, fields: EmbeddedFileFields,
  alloc: (o: PdfObject) => PdfRef,
): PdfDict {
  const { compress, relationship, mimeType, description, creationDate, modDate } = fields;
  const body = compress ? new Uint8Array(deflateSync(Buffer.from(bytes))) : bytes;

  const params: PdfDict = new Map<string, PdfObject>();
  params.set('Size', bytes.length);
  params.set('CheckSum', { kind: 'string', bytes: md5(bytes) });
  if (creationDate !== undefined) params.set('CreationDate', { kind: 'string', bytes: encodePdfByteString(creationDate) });
  if (modDate !== undefined) params.set('ModDate', { kind: 'string', bytes: encodePdfByteString(modDate) });

  const streamDict: PdfDict = new Map<string, PdfObject>();
  streamDict.set('Type', name('EmbeddedFile'));
  if (mimeType !== undefined) streamDict.set('Subtype', name(mimeType));
  if (compress) streamDict.set('Filter', name('FlateDecode'));
  streamDict.set('Params', params);
  const stream: PdfStream = { kind: 'stream', dict: streamDict, raw: body };
  const efRef = alloc(stream);

  const fs: PdfDict = new Map<string, PdfObject>();
  fs.set('Type', name('Filespec'));
  if (relationship !== undefined) fs.set('AFRelationship', name(relationship));
  if (fileName !== '') {
    fs.set('F', { kind: 'string', bytes: encodePdfByteString(fileName) });
    fs.set('UF', pdfStr(fileName));
  }
  if (description !== undefined) fs.set('Desc', pdfStr(description));
  fs.set('EF', new Map<string, PdfObject>([['F', efRef], ['UF', efRef]]));
  return fs;
}

function embeddedStream(doc: Document, fs: PdfDict): PdfStream | undefined {
  const ef = doc.resolve(fs.get('EF'));
  if (!isDict(ef)) return undefined;
  const stream = doc.resolve(ef.get('F') ?? ef.get('UF'));
  return isStream(stream) ? stream : undefined;
}

function embeddedParams(doc: Document, fs: PdfDict): PdfDict | undefined {
  const params = doc.resolve(embeddedStream(doc, fs)?.dict.get('Params'));
  return isDict(params) ? params : undefined;
}

/** Compare and restore dates without normalizing the PDF date string. @internal */
export function embeddedDateString(doc: Document, fs: PdfDict, key: 'CreationDate' | 'ModDate'): string | undefined {
  const value = doc.resolve(embeddedParams(doc, fs)?.get(key));
  return isString(value) ? decodePdfByteString(value.bytes) : undefined;
}

/** The filespec's display name, preferring the Unicode /UF over /F. */
export function filespecName(doc: Document, fs: PdfDict): string {
  const uf = doc.resolve(fs.get('UF'));
  if (isString(uf)) return decodePdfText(uf.bytes);
  const f = doc.resolve(fs.get('F'));
  if (isString(f)) return decodePdfByteString(f.bytes);
  return '';
}

/** Decode the embedded bytes of a /Filespec, inflating FlateDecode if present. */
export function readFilespecBytes(doc: Document, fsObj: PdfObject): Uint8Array {
  const fs = doc.resolve(fsObj);
  if (!isDict(fs)) throw new PdfParseError('attachment: /Filespec is not a dictionary');
  const ef = doc.resolve(fs.get('EF'));
  if (!isDict(ef)) throw new PdfParseError('attachment: missing /EF');
  const stream = embeddedStream(doc, fs);
  if (!stream) throw new PdfParseError('attachment: /EF /F is not a stream');
  return stream.dict.get('Filter') === undefined ? stream.raw : inflateStream(stream, { resolve: value => doc.resolve(value) });
}

/** Encode a /CI field value: string→PDF string, number→PDF number,
 *  Date→PDF date string. Throws on anything else. */
function encodeFieldValue(value: string | number | Date): PdfObject {
  if (value instanceof Date) return { kind: 'string', bytes: encodePdfText(formatPdfDate(value)) };
  if (typeof value === 'number') return value;
  if (typeof value === 'string') return { kind: 'string', bytes: encodePdfText(value) };
  throw new TypeError('field value must be a string, number, or Date');
}

/** A live handle over one embedded file's /Filespec. Read accessors and
 *  GetBytes decode on demand; GetField/SetField manage the per-file /CI
 *  (CollectionItem) custom field values used by a /Collection portfolio. */
export class Attachment {
  constructor(
    private readonly doc: Document,
    /** The live /Filespec dict from the objects map. */
    readonly Dict: PdfDict,
    /** Name-tree key used when the filespec carries no /F or /UF. */
    private readonly fallbackName: string = '',
  ) {}

  get Name(): string { return filespecName(this.doc, this.Dict) || this.fallbackName; }

  /** Imported files may use a custom PDF name. */
  get Relationship(): string | undefined {
    const value = this.doc.resolve(this.Dict.get('AFRelationship'));
    return isName(value) ? value.name : undefined;
  }

  set Relationship(value: AFRelationship) {
    this.Dict.set('AFRelationship', relationshipName(value));
    this.doc.markModified();
  }

  get Description(): string | undefined {
    const d = this.doc.resolve(this.Dict.get('Desc'));
    return isString(d) ? decodePdfText(d.bytes) : undefined;
  }

  get MimeType(): string | undefined {
    const sub = this.doc.resolve(embeddedStream(this.doc, this.Dict)?.dict.get('Subtype'));
    return isName(sub) ? sub.name : undefined;
  }

  get Size(): number | undefined {
    const v = this.doc.resolve(embeddedParams(this.doc, this.Dict)?.get('Size'));
    return typeof v === 'number' ? v : undefined;
  }

  get CreationDate(): Date | undefined { return this.paramDate('CreationDate'); }
  get ModDate(): Date | undefined { return this.paramDate('ModDate'); }

  private paramDate(key: 'CreationDate' | 'ModDate'): Date | undefined {
    const raw = embeddedDateString(this.doc, this.Dict, key);
    const parsed = raw === undefined ? undefined : parsePdfDate(raw);
    return parsed instanceof Date ? parsed : undefined;
  }

  /** Decode the embedded bytes, inflating FlateDecode if present. */
  GetBytes(): Uint8Array { return readFilespecBytes(this.doc, this.Dict); }

  /** Read a custom /CI field. number→number; a /CollectionSubitem is unwrapped
   *  to its /D; a string is returned as a Date when it parses as a PDF date,
   *  otherwise as the raw string. */
  GetField(field: string): string | number | Date | undefined {
    const ci = this.doc.resolve(this.Dict.get('CI'));
    if (!isDict(ci)) return undefined;
    let v = this.doc.resolve(ci.get(field));
    if (isDict(v)) v = this.doc.resolve(v.get('D')); // /CollectionSubitem
    if (typeof v === 'number') return v;
    if (isString(v)) { const d = parsePdfDate(decodePdfText(v.bytes)); return d instanceof Date ? d : decodePdfText(v.bytes); }
    return undefined;
  }

  /** Upsert a custom /CI field value. */
  SetField(field: string, value: string | number | Date): void {
    if (typeof field !== 'string' || field === '') throw new RangeError('field name must be a non-empty string');
    const encoded = encodeFieldValue(value); // validate before mutating
    let ci = this.doc.resolve(this.Dict.get('CI'));
    if (!isDict(ci)) { ci = new Map<string, PdfObject>([['Type', name('CollectionItem')]]); this.Dict.set('CI', ci); }
    ci.set(field, encoded);
    this.doc.markModified();
  }

  /** Remove a custom /CI field value, dropping /CI when only /Type remains. */
  RemoveField(field: string): void {
    const ci = this.doc.resolve(this.Dict.get('CI'));
    if (!isDict(ci)) return;
    if (ci.delete(field) && [...ci.keys()].every((k) => k === 'Type')) this.Dict.delete('CI');
    this.doc.markModified();
  }
}

/** Wrap a /Filespec in an Attachment handle, or undefined when not a dict. */
export function readFilespec(doc: Document, fsObj: PdfObject, fallbackName = ''): Attachment | undefined {
  const fs = doc.resolve(fsObj);
  if (!isDict(fs)) return undefined;
  return new Attachment(doc, fs, fallbackName);
}

/** All document-level embedded files from /Root /Names /EmbeddedFiles, sorted. */
export function readAttachments(doc: Document): Attachment[] {
  const names = doc.resolve(doc.catalog().get('Names'));
  if (!isDict(names)) return [];
  const collected: Array<[string, PdfObject]> = [];
  collectNameTree(doc, names.get('EmbeddedFiles') ?? null, collected);
  const out: Attachment[] = [];
  for (const [key, v] of collected) {
    const att = readFilespec(doc, v, key);
    if (att) out.push(att);
  }
  return out.sort((a, b) => (a.Name < b.Name ? -1 : a.Name > b.Name ? 1 : 0));
}

/** Add a filespec ref to the catalog's /AF associated-files array (PDF 2.0),
 *  creating it on first use and de-duplicating by object number. */
export function addAssociatedFile(doc: Document, fsRef: PdfRef): void {
  const catalog = doc.catalog();
  let af = doc.resolve(catalog.get('AF'));
  if (!isArray(af)) { af = []; catalog.set('AF', af); }
  if (!af.some((r) => isRef(r) && r.num === fsRef.num)) af.push(fsRef);
}

/** Embedded specifications in catalog /AF order, including catalog-only files. */
export function readAssociatedFiles(doc: Document): Attachment[] {
  const af = doc.resolve(doc.catalog().get('AF'));
  if (!isArray(af)) return [];
  const files = new Set<PdfDict>();
  for (const value of af) {
    const fs = doc.resolve(value);
    if (isDict(fs) && fs.has('EF')) files.add(fs);
  }
  return Array.from(files, fs => new Attachment(doc, fs));
}

/** Collect catalog attachments through the same object copier as page annotations. */
export class MergeAttachments {
  private readonly entries: [PdfString, PdfObject][] = [];
  private readonly associated: PdfObject[] = [];
  private readonly occupied = new Map<string, true>();

  constructor(private readonly limits = LoadLimits.defaults) {}

  /** Return changed keys by their original bytes for source-local GoToE targets. */
  collect(source: Document, copy: (value: PdfObject) => PdfObject): Map<string, PdfString> {
    const catalog = source.catalog();
    const names = source.resolve(catalog.get('Names'));
    const reserved = new Set<string>();
    const incoming: [PdfString, PdfObject][] = [];
    if (isDict(names)) for (const [key, file] of nameTreeEntries(source, names.get('EmbeddedFiles'))) {
      this.limits.enforce('maxContainerItems', 2 * (this.entries.length + incoming.length + 1), 'merged embedded files');
      incoming.push([key, file]);
      reserved.add(decodePdfByteString(key.bytes));
    }

    const renamed = new Map<string, string>();
    for (const original of reserved) {
      const dest = availableCopyName(original, this.occupied, reserved);
      this.occupied.set(dest, true);
      if (dest !== original) renamed.set(original, dest);
    }
    const aliases = new Map<string, PdfString>();
    for (const [key, file] of incoming) {
      let dest = renameNameTreeKey(key, renamed);
      if (dest === key) dest = { kind: 'string', bytes: new Uint8Array(key.bytes) };
      else aliases.set(Buffer.from(key.bytes).toString('hex'), dest);
      this.entries.push([dest, copy(file)]);
    }
    const af = source.resolve(catalog.get('AF'));
    if (isArray(af)) {
      this.limits.enforce('maxContainerItems', this.associated.length + af.length, 'merged associated files');
      for (const file of af) this.associated.push(copy(file));
    }
    return aliases;
  }

  publish(output: Document, allocate: (value: PdfObject) => PdfRef): void {
    const catalog = output.catalog();
    if (this.entries.length) {
      const existing = output.resolve(catalog.get('Names'));
      const names: PdfDict = isDict(existing) ? existing : new Map();
      names.set('EmbeddedFiles', allocate(flatNameNode(this.entries)));
      if (!isDict(existing)) catalog.set('Names', names);
    }
    if (this.associated.length) catalog.set('AF', this.associated);
  }
}

/** Remove the deleted filespec refs from /AF, dropping the array when it empties. */
export function removeAssociatedFiles(doc: Document, removed: readonly PdfObject[]): void {
  if (removed.length === 0) return;
  const catalog = doc.catalog();
  const af = doc.resolve(catalog.get('AF'));
  if (!isArray(af)) return;
  const unused = new Set(removed.map(value => doc.resolve(value)).filter(isDict));
  if (!af.some(value => {
    const fs = doc.resolve(value);
    return isDict(fs) && unused.has(fs);
  })) return;
  for (const container of reachableContainers(doc, true)) {
    if (isDict(container)) unused.delete(container);
    if (unused.size === 0) return;
  }
  let kept = 0;
  for (const value of af) {
    const fs = doc.resolve(value);
    if (!isDict(fs) || !unused.has(fs)) af[kept++] = value;
  }
  af.length = kept;
  if (kept === 0) catalog.delete('AF');
}

/** Upsert `key` → `fsRef` into /Root /Names /EmbeddedFiles (single flat node,
 *  no rebalancing) and register the filespec in /AF. */
export function upsertEmbeddedFile(doc: Document, key: string, fsRef: PdfRef): void {
  if (typeof key !== 'string' || key === '')
    throw new RangeError('attachment name must be a non-empty string');
  const replaced = upsertNameTreeEntry(doc, 'EmbeddedFiles', key, fsRef);
  removeAssociatedFiles(doc, replaced);
  addAssociatedFile(doc, fsRef);
}

/** Remove `key` from /EmbeddedFiles (collapsing empty containers) and from /AF.
 *  Returns false when the name was absent. */
export function removeEmbeddedFile(doc: Document, key: string): boolean {
  const removed = removeNameTreeEntries(doc, 'EmbeddedFiles', key);
  removeAssociatedFiles(doc, removed);
  if (removed.length) doc.markModified();
  return removed.length > 0;
}
