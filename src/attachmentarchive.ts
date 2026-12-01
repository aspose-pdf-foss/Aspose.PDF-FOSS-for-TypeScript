import type { Document } from './document.js';
import { Attachment, buildEmbeddedFilespec, embeddedDateString, filespecName } from './embeddedfile.js';
import { PdfParseError, rethrowLimit } from './errors.js';
import { sha256 } from './crypto.js';
import type { LoadLimits } from './loadlimits.js';
import { decodePdfByteString, encodePdfByteString } from './metadata.js';
import { flatNameNode, nameTreeEntries } from './nametree.js';
import { serializeValue } from './serialize.js';
import { isArray, isDict, isStream, type PdfDict, type PdfObject, type PdfRef, type PdfString } from './types.js';
import { writeZip, type ZipEntry } from './zip.js';
import { openZip } from './zipread.js';

/** One embedded file specification in a version 1 archive manifest. */
export interface AttachmentArchiveFile {
  path: string;
  /** Filespec display name. An empty string leaves each name-tree key as its own fallback. */
  name: string;
  keys: string[];
  size: number;
  sha256: string;
  mimeType?: string;
  description?: string;
  /** Original PDF /CreationDate string, including any UTC offset. */
  creationDate?: string;
  /** Original PDF /ModDate string, including any UTC offset. */
  modDate?: string;
  /** PDF /AFRelationship name without the leading slash. */
  relationship?: string;
}

/** The UTF-8 manifest.json in an attachment archive. */
export interface AttachmentArchiveManifest {
  kind: 'attachments';
  version: 1;
  files: AttachmentArchiveFile[];
  /** Payload paths in catalog /AF order. */
  associated: string[];
}

export interface AttachmentArchiveImportOptions {
  /** Resolve name-tree key or display-name collisions with the destination. Default 'error'. */
  onConflict?: 'error' | 'skip' | 'replace';
  /** ZIP input and decoding limits. Default: the destination's LoadLimits. */
  limits?: LoadLimits;
}

/** Counts of imported, skipped, and removed destination file specifications. */
export interface AttachmentArchiveImportResult {
  imported: number;
  skipped: number;
  replaced: number;
}

const manifestPath = 'manifest.json';
const hash = (bytes: Uint8Array) => Buffer.from(sha256(bytes)).toString('hex');

function registrations(doc: Document) {
  const catalog = doc.catalog();
  const names = doc.resolve(catalog.get('Names'));
  const af = doc.resolve(catalog.get('AF'));
  const entries = [...nameTreeEntries(doc, isDict(names) ? names.get('EmbeddedFiles') : undefined)]
    .map(([key, value]) => ({ key, text: decodePdfByteString(key.bytes), value, resolved: doc.resolve(value) ?? value }));
  return { catalog, names, entries, associated: isArray(af) ? af : [] };
}

function invalid(reason: string): never {
  throw new PdfParseError(`attachment archive: ${reason}`);
}

function pdfName(value: unknown): value is string {
  return typeof value === 'string' && !/[^\x01-\xff]/.test(value);
}

export function writeAttachmentArchive(doc: Document): Uint8Array {
  const { entries, associated } = registrations(doc);
  const named = new Map<string, PdfDict>();
  const groups = new Map<PdfDict, string[]>();
  for (const { text, resolved } of entries.sort((a, b) => a.text < b.text ? -1 : a.text > b.text ? 1 : 0)) {
    if (!isDict(resolved) || !resolved.has('EF')) continue;
    const previous = named.get(text);
    if (previous === resolved) continue;
    if (previous) invalid(`duplicate name-tree key ${JSON.stringify(text)}`);
    named.set(text, resolved);
    const keys = groups.get(resolved);
    if (keys) keys.push(text);
    else groups.set(resolved, [text]);
  }
  const af = new Set<PdfDict>();
  for (const value of associated) {
    const fs = doc.resolve(value);
    if (!isDict(fs) || !fs.has('EF')) continue;
    af.add(fs);
    if (!groups.has(fs)) groups.set(fs, []);
  }

  const limits = doc.loadLimits;
  limits.enforce('maxContainerItems', groups.size + 1, 'attachment archive entries');
  const manifest: AttachmentArchiveManifest = { kind: 'attachments', version: 1, files: [], associated: [] };
  const parts: ZipEntry[] = [];
  const paths = new Map<PdfDict, string>();
  let total = 0;
  const entry = (path: string, bytes: Uint8Array): ZipEntry => {
    limits.enforce('maxDecodedStreamBytes', bytes.length, `attachment archive ${path}`);
    total += bytes.length;
    limits.enforce('maxTotalDecodedBytes', total, 'attachment archive entries');
    return { path, bytes, method: 'store' };
  };
  for (const [fs, keys] of groups) {
    limits.enforce('maxContainerItems', keys.length, 'attachment archive name-tree keys');
    const attachment = new Attachment(doc, fs);
    const path = `attachments/${parts.length + 1}.bin`;
    const mimeType = attachment.MimeType;
    const relationship = attachment.Relationship;
    if ((mimeType !== undefined && !pdfName(mimeType)) || (relationship !== undefined && !pdfName(relationship)))
      invalid(`invalid PDF name for ${JSON.stringify(attachment.Name)}`);
    const bytes = attachment.GetBytes();
    parts.push(entry(path, bytes));
    paths.set(fs, path);
    manifest.files.push({ path, name: attachment.Name, keys, size: bytes.length, sha256: hash(bytes),
      mimeType, description: attachment.Description, relationship,
      creationDate: embeddedDateString(doc, fs, 'CreationDate'), modDate: embeddedDateString(doc, fs, 'ModDate') });
  }
  manifest.associated = Array.from(af, fs => paths.get(fs)!);
  parts.unshift(entry(manifestPath, new TextEncoder().encode(JSON.stringify(manifest))));
  // The paths are ASCII. Stored ZIP entries have 30 local and 46 central header bytes,
  // two copies of the path, and one 22-byte end record for the whole archive.
  limits.enforce('maxFileBytes', parts.reduce((size, part) => size + 76 + 2 * part.path.length + part.bytes.length, 22),
    'attachment archive');
  return writeZip(parts);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function isArchiveFile(file: unknown): file is AttachmentArchiveFile {
  return isRecord(file)
    && typeof file.path === 'string' && /^attachments\/[1-9][0-9]*\.bin$/.test(file.path)
    && typeof file.name === 'string'
    && Array.isArray(file.keys) && file.keys.every(key => typeof key === 'string')
    && typeof file.size === 'number' && Number.isSafeInteger(file.size) && file.size >= 0
    && typeof file.sha256 === 'string' && /^[0-9a-f]{64}$/.test(file.sha256)
    && (file.mimeType === undefined || pdfName(file.mimeType))
    && (file.relationship === undefined || pdfName(file.relationship))
    && (file.description === undefined || typeof file.description === 'string')
    && (file.creationDate === undefined || typeof file.creationDate === 'string')
    && (file.modDate === undefined || typeof file.modDate === 'string');
}

function readArchive(bytes: Uint8Array, limits: LoadLimits) {
  limits.enforce('maxFileBytes', bytes.length, 'attachment archive');
  // ZIP stored reads copy via Uint8Array.slice, including when a caller passes a Buffer.
  const zip = openZip(new Uint8Array(bytes.buffer, bytes.byteOffset, bytes.byteLength), limits);
  if (!zip.has(manifestPath)) invalid('missing manifest.json');
  const json = zip.read(manifestPath);
  let manifest: unknown;
  try { manifest = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(json)); }
  catch (error) { rethrowLimit(error); invalid('manifest.json must contain UTF-8 JSON'); }
  if (!isRecord(manifest) || manifest.kind !== 'attachments' || manifest.version !== 1)
    invalid('expected an attachments manifest at version 1');
  const { files, associated } = manifest;
  if (!Array.isArray(files) || !Array.isArray(associated)) invalid('expected files and associated arrays');
  limits.enforce('maxContainerItems', files.length, 'attachment archive files');
  limits.enforce('maxContainerItems', associated.length, 'attachment archive associations');
  if (zip.entries.length !== files.length + 1) invalid('ZIP entries do not match the manifest');
  const paths = new Set<string>();
  const keys = new Set<string>();
  const validated: AttachmentArchiveFile[] = [];
  for (const file of files) {
    if (!isArchiveFile(file)) invalid('invalid file metadata or payload path');
    if (paths.has(file.path) || !zip.has(file.path)) invalid(`duplicate or missing payload ${file.path}`);
    paths.add(file.path);
    limits.enforce('maxContainerItems', file.keys.length, 'attachment archive name-tree keys');
    for (const key of file.keys) {
      if (keys.has(key)) invalid(`duplicate name-tree key ${JSON.stringify(key)}`);
      keys.add(key);
    }
    validated.push(file);
  }
  const af = new Set<string>();
  for (const path of associated) {
    if (typeof path !== 'string' || !paths.has(path) || af.has(path)) invalid('duplicate or unknown catalog association');
    af.add(path);
  }
  const sizes = new Map(zip.entries.map(entry => [entry.path, entry.size]));
  const payloads = validated.map(file => {
    if (file.keys.length === 0 && !af.has(file.path)) invalid(`unregistered payload ${file.path}`);
    if (file.size !== sizes.get(file.path)) invalid(`size mismatch for ${file.path}`);
    const payload = zip.read(file.path);
    if (hash(payload) !== file.sha256) invalid(`SHA-256 mismatch for ${file.path}`);
    return { file, payload };
  });
  return { payloads, associated: af };
}

/** Enforce the PDF loader's limits on detached objects before import publishes them. */
export function checkAttachmentArchiveObject(object: PdfObject, limits: LoadLimits, ref?: PdfRef): void {
  const context = 'attachment archive PDF object';
  const checkContainers = (value: PdfObject, depth: number): void => {
    if (!isDict(value) && !isArray(value)) return;
    limits.enforce('maxNestingDepth', depth, context);
    limits.enforce('maxContainerItems', isDict(value) ? value.size : value.length, context);
    for (const child of value.values()) checkContainers(child, depth + 1);
  };
  let bytes = ref ? `${ref.num} ${ref.gen} obj\n`.length : 0;
  if (isStream(object)) {
    const dict = new Map(object.dict).set('Length', object.raw.length);
    checkContainers(dict, 1);
    bytes += serializeValue(dict).length + '\nstream\n\nendstream'.length + object.raw.length;
  } else {
    checkContainers(object, 1);
    bytes += serializeValue(object).length;
  }
  limits.enforce('maxObjectBytes', bytes, context);
}

/** Stage object allocations and catalog edits after validating the complete archive. */
export function prepareAttachmentArchive(
  doc: Document, bytes: Uint8Array, options: AttachmentArchiveImportOptions, allocate: (object: PdfObject) => PdfRef,
): { result: AttachmentArchiveImportResult; catalog: PdfDict; updatedCatalog?: PdfDict } {
  const policy = options.onConflict ?? 'error';
  if (policy !== 'error' && policy !== 'skip' && policy !== 'replace')
    throw new RangeError('attachment archive onConflict must be error, skip, or replace');
  const { payloads, associated: archiveAf } = readArchive(bytes, options.limits ?? doc.loadLimits);
  const { catalog, names, entries, associated } = registrations(doc);
  const byKey = new Map<string, Set<PdfDict>>();
  const existing = new Map<PdfDict, Set<string>>();
  for (const { text, resolved } of entries) {
    let matches = byKey.get(text);
    if (!matches) byKey.set(text, matches = new Set());
    if (!isDict(resolved)) continue;
    matches.add(resolved);
    if (!resolved.has('EF')) continue;
    let keys = existing.get(resolved);
    if (!keys) existing.set(resolved, keys = new Set());
    keys.add(text);
  }
  for (const attachment of doc.GetAssociatedFiles()) {
    if (!existing.has(attachment.Dict)) existing.set(attachment.Dict, new Set());
  }
  const byName = new Map<string, Set<PdfDict>>();
  for (const [fs, keys] of existing) {
    const name = filespecName(doc, fs);
    for (const display of name ? [name] : keys) {
      let matches = byName.get(display);
      if (!matches) byName.set(display, matches = new Set());
      matches.add(fs);
    }
  }

  const replaced = new Set<PdfDict>();
  const removedKeys = new Set<string>();
  const refs = new Map<string, PdfRef>();
  const newEntries: Array<[PdfString, PdfObject]> = [];
  for (const { file, payload } of payloads) {
    const conflictingKey = file.keys.find(key => byKey.has(key));
    const displayNames = file.name ? [file.name] : file.keys;
    const conflict = conflictingKey ?? displayNames.find(display => byName.has(display));
    if (conflict !== undefined) {
      if (policy === 'error') invalid(`conflict for ${JSON.stringify(conflict)}`);
      if (policy === 'skip') continue;
      for (const display of displayNames) {
        for (const fs of byName.get(display) ?? []) replaced.add(fs);
        byName.delete(display);
      }
      for (const key of file.keys) {
        const matches = byKey.get(key);
        if (!matches) continue;
        removedKeys.add(key);
        for (const value of matches) replaced.add(value);
      }
    }
    const { name, mimeType, description, relationship, creationDate, modDate } = file;
    const fs = allocate(buildEmbeddedFilespec(payload, name, {
      mimeType, description, relationship, creationDate, modDate,
    }, allocate));
    refs.set(file.path, fs);
    for (const key of file.keys) newEntries.push([{ kind: 'string', bytes: encodePdfByteString(key) }, fs]);
  }

  const result = { imported: refs.size, skipped: payloads.length - refs.size, replaced: replaced.size };
  if (refs.size === 0) return { result, catalog };
  const updatedCatalog = new Map(catalog);
  const keptEntries = entries.filter(({ text, resolved }) => !removedKeys.has(text) && (!isDict(resolved) || !replaced.has(resolved)));
  if (newEntries.length > 0 || keptEntries.length !== entries.length) {
    const updatedNames = new Map(isDict(names) ? names : undefined);
    const pairs = keptEntries.map(({ key, value }): [PdfString, PdfObject] => [key, value]);
    for (const pair of newEntries) pairs.push(pair);
    if (pairs.length) updatedNames.set('EmbeddedFiles', allocate(flatNameNode(pairs)));
    else updatedNames.delete('EmbeddedFiles');
    if (updatedNames.size) updatedCatalog.set('Names', updatedNames);
    else updatedCatalog.delete('Names');
  }
  const updatedAf = associated.filter(value => {
    const fs = doc.resolve(value);
    return !isDict(fs) || !replaced.has(fs);
  });
  let updateAf = updatedAf.length !== associated.length;
  for (const path of archiveAf) {
    const fs = refs.get(path);
    if (fs) { updatedAf.push(fs); updateAf = true; }
  }
  if (updateAf) {
    if (updatedAf.length) updatedCatalog.set('AF', updatedAf);
    else updatedCatalog.delete('AF');
  }
  return { result, catalog, updatedCatalog };
}
