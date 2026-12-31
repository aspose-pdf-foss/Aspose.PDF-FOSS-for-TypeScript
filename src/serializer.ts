import type { OperationControlOptions } from './checkpoint.js';
import { runOperation, runOperationAsync, type OperationContext, type OperationSteps } from './operation.js';
import { deflateSync } from 'node:zlib';
import { PdfObject, PdfDict, PdfRef, PdfStream, isRef, isDict, isArray, isStream, isString, isName, name, ref } from './types.js';
import { enc, remapReference, serializeObject, serializeValue, serializeDict, serializeStreamHeader } from './serialize.js';
import { PdfParseError, UnsupportedFeatureError } from './errors.js';
import { buildEncryptor, Encryptor, EncryptOptions, PubSecEncryptOptions } from './encrypt.js';
import { buildPubSecEncryptor } from './pubsec.js';
import { randomBytes } from './crypto.js';
import {
  DEFAULT_PLACEHOLDER_BYTES, SignatureLayout,
  buildSigDictPlaceholder, finalizePlaceholder,
} from './sigplaceholder.js';
import { serializeLinearizedSteps } from './linearize.js';
import { objectStreamSteps } from './objectstreamwrite.js';
import { applyStreamFilterSteps, StreamFilterName } from './streamfilter.js';
import { registerStreamCopy } from './decodebudget.js';
import { copyForSerialization, streamPayloadChunks, streamRawLength } from './bytesource.js';
import { balancePageTreeSteps } from './balancedpagetree.js';

export const DEFAULT_PDF_VERSION = '1.7';

/** The next absolute byte offset. Each write consumes its bytes synchronously. @internal */
export interface PdfOutputSink {
  readonly position: number;
  write(bytes: Uint8Array): void;
}

export interface SerializeOptions extends OperationControlOptions {
  /** Rebuild the standalone output page tree with at most 32 children per
   *  node. Preserves page order and leaves the open document's tree intact.
   *  Off by default. Incompatible with incremental saves and sealed signed
   *  bytes. Can be combined with compression or linearization. */
  balancePageTree?: boolean;
  /** Pack eligible non-stream objects into Flate-compressed object streams
   *  and write cross-reference streams on a full save (PDF 1.5 or later).
   *  Existing streams stay separate. Use `streamFilter` to change their filters.
   *  An ordinary rewrite uses one object stream and a Flate-compressed
   *  cross-reference stream. Linearized output packs sections separately
   *  and uses two unfiltered cross-reference streams. Small sections can
   *  grow from the overhead. Defaults to false (classic tables). */
  compressed?: boolean;
  /** Encrypt the output: password-based standard handler ({@link EncryptOptions})
   *  or certificate-based PubSec ({@link PubSecEncryptOptions}). Omission
   *  retains supported input encryption. AESV4 requires new encryption
   *  settings or false for a plaintext rewrite. */
  encrypt?: EncryptOptions | PubSecEncryptOptions | false;
  /** Emit a plaintext linearized ("Fast Web View") layout. With `compressed`,
   *  pack eligible objects within sections (PDF 1.5+, outside PDF/A-1).
   *  Either layout can use Flate compression for the primary hint stream.
   *  Set `encrypt: false` to authorize plaintext output for encrypted input.
   *  Incompatible with encryption, incremental saves and stream re-filtering.
   *  Defaults to false. */
  linearized?: boolean;
  /** Re-filter eligible data streams on a full save. ASCII targets wrap
   *  existing compression. LZW, RunLength and Brotli replace the chain.
   *  `BrotliDecode` declares the PDF Association extension on the output
   *  catalog and requires a compatible PDF 2.0 reader. PDF/A and PDF/X
   *  validation flag Brotli streams. Replacing the streams on a later
   *  save can leave the extension declaration in the catalog (twje).
   *  Image codecs, XMP and structural streams are exempt. The pass
   *  resolves indirect stream types, filters and decode parameters
   *  against the renumbered objects.
   *  ASCII wrapping can leave binary data elsewhere in the file.
   *  Filtering precedes encryption and works with
   *  compressed output. Incremental, linearized and sign-on-save
   *  output reject this option. */
  streamFilter?: StreamFilterName;
  /** Append changes to a PDF opened from bytes or a file. An append preserves
   *  earlier bytes and object numbers, including earlier versions of edited
   *  content. The result is a complete PDF. Reopen it to chain another edit.
   *  An explicit append on an unchanged ordinary unsigned file can add an
   *  empty cross-reference subsection. Inspect Revisions on the reopened PDF.
   *  New or recovered documents and same-session signatures cannot append.
   *  Omit for automatic selection. A bound signature byte range or the AcroForm
   *  AppendOnly bit at open selects preservation, even for nested fields.
   *  Untouched protected revisions are returned byte-for-byte.
   *  Use false for a standalone rewrite, which can invalidate signatures.
   *  Changing encryption, enabling compression, linearization or page-tree
   *  balancing, and setting a stream filter require a rewrite. Redaction and
   *  sanitization discard history automatically and reject explicit true.
   *  ConvertToPdf20 also requires a standalone save. */
  incremental?: boolean;
}

/** Collect every PdfRef contained directly in `o` (dict values, array elements, stream-dict values). */
export function refsIn(o: PdfObject, out: PdfRef[]): void {
  if (isRef(o)) out.push(o);
  else if (isArray(o)) for (const v of o) refsIn(v, out);
  else if (isDict(o)) for (const v of o.values()) refsIn(v, out);
  else if (isStream(o)) for (const v of o.dict.values()) refsIn(v, out);
}

/** Count owners of each indirect object, including refs in the trailer. */
export function refCounts(objects: Iterable<[PdfRef, PdfObject]>, trailer: PdfDict): Map<number, number> {
  const counts = new Map<number, number>();
  const refs: PdfRef[] = [];
  const count = (object: PdfObject): void => {
    refsIn(object, refs);
    for (const r of refs) counts.set(r.num, (counts.get(r.num) ?? 0) + 1);
    refs.length = 0;
  };
  for (const [, object] of objects) count(object);
  count(trailer);
  return counts;
}

/** Deep-copy `o`, rewriting every ref's object number through `map` (gen reset to 0). */
function remap(o: PdfObject, map: Map<number, number>): PdfObject {
  if (isRef(o)) return remapReference(o, map);
  if (isArray(o)) return o.map((v) => remap(v, map));
  if (isDict(o)) {
    const d: PdfDict = new Map();
    for (const [k, v] of o) d.set(k, remap(v, map));
    return d;
  }
  if (isStream(o)) {
    const d: PdfDict = new Map();
    for (const [k, v] of o.dict) d.set(k, remap(v, map));
    const copy = copyForSerialization(o, d);
    registerStreamCopy(copy, o);
    return copy;
  }
  return o;
}

export interface Plan {
  rootRef: PdfRef;
  infoRef: PdfObject;
  oldToNew: Map<number, number>;
  /** Remapped objects indexed by (newNumber - 1); length N. */
  objs: PdfObject[];
}

/** Mark reachable-from-/Root(+/Info), assign compact numbers 1..N (root first,
 *  then discovery order), and return the remapped object graph. */
export function planDocument(objects: Map<number, PdfObject>, trailer: PdfDict, outputCatalog?: PdfDict): Plan {
  return runOperation('planDocument', undefined, (context) => planDocumentSteps(objects, trailer, context, outputCatalog));
}

/** @internal Shared resumable algorithm; delegate within the parent context. */
export function* planDocumentSteps(
  objects: Map<number, PdfObject>, trailer: PdfDict, context: OperationContext, outputCatalog?: PdfDict,
): OperationSteps<Plan> {
  const rootRef = trailer.get('Root');
  if (!isRef(rootRef)) throw new PdfParseError('cannot serialize: /Root is not an indirect reference');
  const infoRef = trailer.get('Info');
  const sourceObject = (num: number) => num === rootRef.num && outputCatalog ? outputCatalog : objects.get(num);

  const oldToNew = new Map<number, number>();
  const order: number[] = []; // old numbers, indexed by (newNumber - 1)
  const queue: number[] = [];
  const enqueue = (num: number): void => {
    if (oldToNew.has(num)) return;
    oldToNew.set(num, oldToNew.size + 1);
    order.push(num);
    queue.push(num);
  };
  enqueue(rootRef.num);
  if (isRef(infoRef)) enqueue(infoRef.num);
  let completedplan = 0;
  while (queue.length) {
    operationUnit: {
    const obj = sourceObject(queue.shift()!);
    if (obj === undefined) break operationUnit;
    const refs: PdfRef[] = [];
    refsIn(obj, refs);
    for (const r of refs) if (objects.has(r.num)) enqueue(r.num);

    }
    yield context.progress('plan', ++completedplan, undefined, undefined);
  }

  const objs: PdfObject[] = [];
  let completedremap = 0;
  for (const old of order) {
    operationUnit: { objs.push(remap(sourceObject(old)!, oldToNew));
    }
    yield context.progress('remap', ++completedremap, order.length, undefined);
  }
  return { rootRef, infoRef: infoRef ?? null, oldToNew, objs };
}

/** Append `/Info`, `/ID` entries (if present) onto a trailer-like dict builder. */
function trailerExtras(plan: Plan, trailer: PdfDict, add: (key: string, value: string) => void): void {
  const { infoRef, oldToNew } = plan;
  if (isRef(infoRef) && oldToNew.has(infoRef.num)) add('Info', `${oldToNew.get(infoRef.num)} 0 R`);
  const id = trailer.get('ID');
  if (id !== undefined) add('ID', serializeValue(id));
}

/** Serialize the live object map to bytes. Default emits a classic xref table;
 *  `{ compressed: true }` emits a cross-reference stream + object streams.
 *  Does not mutate `objects` or `trailer` (remapping produces copies). */
export function serializeDocument(objects: Map<number, PdfObject>, trailer: PdfDict, options: SerializeOptions = {}, preserved?: Encryptor): Uint8Array {
  return runOperation('Save', options, (context) => serializeDocumentSteps(objects, trailer, options, preserved, context));
}

export function serializeDocumentAsync(objects: Map<number, PdfObject>, trailer: PdfDict, options: SerializeOptions = {}, preserved?: Encryptor): Promise<Uint8Array> {
  return runOperationAsync('Save', options, (context) => serializeDocumentSteps(objects, trailer, options, preserved, context));
}

/** Check layout constraints before any optional form calculations. */
export function checkLinearizationOptions(options: SerializeOptions, preserved?: Encryptor): void {
  if (options.streamFilter && options.linearized)
    throw new UnsupportedFeatureError('streamFilter is not supported with linearized output');
  if (options.linearized && (options.encrypt || (preserved && options.encrypt !== false)))
    throw new UnsupportedFeatureError('encrypted linearization is not supported; use encrypt: false for plaintext');
}

export function serializeDocumentSteps(
  objects: Map<number, PdfObject>, trailer: PdfDict, options: SerializeOptions,
  preserved: Encryptor | undefined, context: OperationContext, preferredVersion?: string,
  checkClassicBytes?: (length: number) => void,
): OperationSteps<Uint8Array>;
export function serializeDocumentSteps(
  objects: Map<number, PdfObject>, trailer: PdfDict, options: SerializeOptions,
  preserved: Encryptor | undefined, context: OperationContext, preferredVersion: string | undefined,
  checkClassicBytes: ((length: number) => void) | undefined, sink: PdfOutputSink | undefined,
): OperationSteps<Uint8Array | void>;
/** @internal Ordinary plaintext output may use a sink. Specialized modes return bytes. */
export function* serializeDocumentSteps(
  objects: Map<number, PdfObject>, trailer: PdfDict, options: SerializeOptions,
  preserved: Encryptor | undefined, context: OperationContext, preferredVersion = headerVersion(objects, trailer),
  checkClassicBytes?: (length: number) => void, sink?: PdfOutputSink,
): OperationSteps<Uint8Array | void> {
  checkLinearizationOptions(options, preserved);
  if (options.balancePageTree) objects = yield* balancePageTreeSteps(objects, trailer, context);
  if (options.linearized) {
    const ver = laterPdfVersion(preferredVersion, options.compressed ? '1.5' : '1.2');
    return yield* serializeLinearizedSteps(objects, trailer, ver, context,
      raisedVersionCatalog(objects, trailer, preferredVersion, ver), options.compressed);
  }
  // Precedence: an explicit `encrypt` wins; else the document's own retained
  // encryption; else plaintext. `encrypt: false` is how a caller asks for
  // plaintext from a document that was opened encrypted.
  const { id0, id1 } = resolveIds(trailer);
  const chosen: Encryptor | undefined = options.encrypt === false
    ? undefined
    : options.encrypt
      ? ('recipients' in options.encrypt
        ? buildPubSecEncryptor(options.encrypt)
        : buildEncryptor(options.encrypt, id0))
      : preserved;
  let ver = preferredVersion;
  if (options.compressed) ver = laterPdfVersion(ver, '1.5');
  if (chosen) ver = laterPdfVersion(ver, encryptionVersion(chosen, objects));
  if (options.streamFilter === 'BrotliDecode') ver = laterPdfVersion(ver, '2.0');
  const plan = yield* planDocumentSteps(objects, trailer, context,
    raisedVersionCatalog(objects, trailer, preferredVersion, ver));
  if (options.streamFilter) yield* applyStreamFilterSteps(plan.objs, options.streamFilter, context);
  if (options.streamFilter === 'BrotliDecode') declareBrotli(plan, ver);
  if (!chosen) {
    if (options.compressed) return yield* serializeCompressedSteps(plan, trailer, ver, context);
    if (sink && !options.streamFilter) {
      yield* writeClassicSteps(plan, trailer, ver, context, sink, stream => {
        sink.write(serializeStreamHeader(stream.dict, streamRawLength(stream)));
        for (const chunk of streamPayloadChunks(stream)) sink.write(chunk);
        sink.write(enc('\nendstream'));
      }, checkClassicBytes);
      yield context.progress('assemble', 1, 1);
      return;
    }
    return yield* serializeClassicSteps(plan, trailer, ver, context, checkClassicBytes);
  }
  return options.compressed
    ? yield* serializeCompressedEncryptedSteps(plan, trailer, chosen, id0, id1, ver, context)
    : yield* serializeClassicEncryptedSteps(plan, chosen, id0, id1, ver, context);
}

/** The PDF Association's Brotli extension applies only to the output copy.
 *  Resolve against the remapped plan, since /Extensions and its entries may
 *  be indirect. Keep unrelated developers and PDFa levels intact. */
function declareBrotli(plan: Plan, version: string): void {
  const resolve = (o: PdfObject | undefined): PdfObject | undefined =>
    isRef(o) ? plan.objs[o.num - 1] : o;
  // Plan.rootRef retains its SOURCE number; only references inside objs have
  // been remapped. The root needs the same oldToNew lookup as the writers.
  const rootNumber = plan.oldToNew.get(plan.rootRef.num);
  const catalog = rootNumber === undefined ? undefined : plan.objs[rootNumber - 1];
  if (!isDict(catalog)) throw new PdfParseError('cannot declare Brotli: /Root is not a dictionary');
  const prior = resolve(catalog.get('Extensions'));
  const extensions: PdfDict = new Map(isDict(prior) ? prior : []);
  const old = resolve(extensions.get('PDFa'));
  const entries = old === undefined ? [] : isArray(old) ? [...old] : [old];
  const index = entries.findIndex((entry) => {
    const d = resolve(entry);
    const base = isDict(d) ? d.get('BaseVersion') : undefined;
    return isDict(d) && isName(base) && base.name === '2.0' && d.get('ExtensionLevel') === 1;
  });
  const existing = index < 0 ? undefined : resolve(entries[index]);
  const declaration: PdfDict = new Map(isDict(existing) ? existing : []);
  declaration.set('BaseVersion', name('2.0'));
  declaration.set('ExtensionLevel', 1);
  declaration.set('ExtensionRevision', { kind: 'string', bytes: enc('2026') });
  declaration.set('URL', { kind: 'string', bytes: enc('https://pdfa.org/resource/extension-brotli') });
  if (index < 0) entries.push(declaration); else entries[index] = declaration;
  extensions.set('PDFa', entries.length === 1 ? entries[0] : entries);
  catalog.set('Extensions', extensions);
  const declared = resolve(catalog.get('Version'));
  if (!isName(declared) || declared.name !== version) catalog.set('Version', name(version));
}

/** Compare major and minor separately so a two-digit component sorts numerically. */
export function laterPdfVersion(version: string, candidate: string): string {
  const [major, minor] = version.split('.').map(Number);
  const [nextMajor, nextMinor] = candidate.split('.').map(Number);
  if (!Number.isFinite(major) || !Number.isFinite(minor)) return candidate;
  return nextMajor > major || (nextMajor === major && nextMinor > minor) ? candidate : version;
}

/** Replace a superseded catalog override before traversing reachable objects.
 *  An indirect old name can then be dropped when it has no other uses. */
function raisedVersionCatalog(
  objects: Map<number, PdfObject>, trailer: PdfDict, preferred: string, version: string,
): PdfDict | undefined {
  if (version === preferred) return undefined;
  const root = trailer.get('Root');
  const catalog = isRef(root) ? objects.get(root.num) : undefined;
  if (!isDict(catalog) || !catalog.has('Version')) return undefined;
  const copy = new Map(catalog);
  // Before PDF 1.4 the catalog cannot override the header version.
  if (laterPdfVersion(version, '1.4') === version) copy.set('Version', name(version));
  else copy.delete('Version');
  return copy;
}

/** Minimum core version for the encryption dictionary this writer will emit. */
function encryptionVersion(encryptor: Encryptor, objects: Map<number, PdfObject>): string {
  const resolve = (obj: PdfObject | undefined) => isRef(obj) ? objects.get(obj.num) : obj;
  const dict = encryptor.encryptDict;
  const mode = resolve(dict.get('V'));
  if (mode === 5) return '2.0';
  const filters = resolve(dict.get('CF'));
  if (isDict(filters)) {
    for (const item of filters.values()) {
      const filter = resolve(item);
      const method = isDict(filter) ? resolve(filter.get('CFM')) : undefined;
      if (isName(method) && method.name === 'AESV2') return '1.6';
    }
    return '1.5';
  }
  if (mode === 4 || dict.has('EncryptMetadata')) return '1.5';
  return mode === 2 || mode === 3 ? '1.4' : '1.1';
}

/** The header version to emit: catalog /Version when present, else 1.7. */
function headerVersion(objects: Map<number, PdfObject>, trailer: PdfDict): string {
  const root = trailer.get('Root');
  const cat = isRef(root) ? objects.get(root.num) : undefined;
  if (isDict(cat)) {
    const entry = cat.get('Version');
    const v = isRef(entry) ? objects.get(entry.num) : entry;
    if (isName(v)) return v.name;
  }
  return DEFAULT_PDF_VERSION;
}

export interface SignSerializeOptions {
  /** Object number (in the live `objects` map) of the signature value dictionary
   *  whose `/Contents`/`/ByteRange` must be emitted as a patchable placeholder. */
  signatureObj: number;
  /** Reserved capacity for the detached CMS, in bytes. Default 8192. */
  placeholderBytes?: number;
}

/** Sign-on-save (full-rewrite) serialization: emit a classic-xref document in
 *  which the signature value dictionary carries a fixed-size `/Contents`
 *  placeholder and a computed `/ByteRange`, ready to digest and fill. Used for
 *  the first signature on a new / authored / mutated document (no prior signed
 *  byte image to preserve). Compressed and encrypted output are unsupported —
 *  the signature `/Contents` must be a direct, unencrypted object. Does not
 *  mutate `objects` or `trailer` (remapping produces copies). */
export function serializeSignedDocument(
  objects: Map<number, PdfObject>, trailer: PdfDict, options: SignSerializeOptions & SerializeOptions,
  preferredVersion = headerVersion(objects, trailer),
): SignatureLayout {
  if (options.compressed)
    throw new UnsupportedFeatureError('sign-on-save does not support compressed output');
  if (options.encrypt)
    throw new UnsupportedFeatureError('sign-on-save does not support encrypted output');
  if (options.streamFilter)
    throw new UnsupportedFeatureError('sign-on-save does not support streamFilter');

  const signature = objects.get(options.signatureObj);
  const minimum = isDict(signature) && signature.has('Reference') ? '1.5' : '1.3';
  const version = laterPdfVersion(preferredVersion, minimum);
  const plan = planDocument(objects, trailer, raisedVersionCatalog(objects, trailer, preferredVersion, version));
  const sigNew = plan.oldToNew.get(options.signatureObj);
  if (sigNew === undefined)
    throw new PdfParseError('cannot sign: signature object is not reachable from /Root');
  const sigObj = plan.objs[sigNew - 1];
  if (!isDict(sigObj))
    throw new PdfParseError('cannot sign: signature object is not a dictionary');

  const placeholderBytes = options.placeholderBytes ?? DEFAULT_PLACEHOLDER_BYTES;
  const ph = buildSigDictPlaceholder(sigObj, placeholderBytes);
  return serializeClassicSigned(
    plan, trailer, sigNew, ph, placeholderBytes, version);
}

/** Classic-xref serialization that emits object `sigNew` as a placeholder body. */
function serializeClassicSigned(
  plan: Plan, trailer: PdfDict, sigNew: number,
  ph: ReturnType<typeof buildSigDictPlaceholder>, placeholderBytes: number, ver = '1.7',
): SignatureLayout {
  const { rootRef, oldToNew, objs } = plan;
  const chunks: Uint8Array[] = [];
  let length = 0;
  const push = (b: Uint8Array): void => { chunks.push(b); length += b.length; };

  // The catalog /Version, exactly as every other write path emits it (909q).
  // This one hardcoded 1.7, so signing a converted document breached the very
  // version rule the conversion had just satisfied — a PDF/A-4 file demands
  // 2.n and a PDF/A-1 file forbids anything above 1.4. The header sits inside
  // the signed byte range, so it must be chosen HERE rather than patched after.
  push(enc(`%PDF-${ver}\n%âãÏÓ\n`));
  const n = objs.length;
  const offsets: number[] = new Array(n + 1).fill(0);
  let bodyStart = 0;
  for (let i = 0; i < n; i++) {
    const newNum = i + 1;
    offsets[newNum] = length;
    if (newNum === sigNew) {
      push(enc(`${newNum} 0 obj\n`));
      bodyStart = length;               // the dict body begins here
      push(enc(ph.body));
      push(enc('\nendobj\n'));
    } else {
      push(enc(`${newNum} 0 obj\n`));
      push(serializeObject(objs[i]));
      push(enc('\nendobj\n'));
    }
  }

  const xrefStart = length;
  let xref = `xref\n0 ${n + 1}\n0000000000 65535 f \n`;
  for (let i = 1; i <= n; i++) xref += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
  push(enc(xref));

  let tr = `trailer\n<< /Size ${n + 1} /Root ${oldToNew.get(rootRef.num)} 0 R`;
  trailerExtras(plan, trailer, (k, v) => { tr += ` /${k} ${v}`; });
  tr += ` >>\nstartxref\n${xrefStart}\n%%EOF\n`;
  push(enc(tr));

  return finalizePlaceholder(concat(chunks), bodyStart, ph, placeholderBytes);
}

/** First/second /ID elements, generating random 16-byte values when absent. */
function resolveIds(trailer: PdfDict): { id0: Uint8Array; id1: Uint8Array } {
  const id = trailer.get('ID');
  const at = (i: number): Uint8Array | undefined => {
    if (isArray(id) && isString(id[i])) return (id[i] as { bytes: Uint8Array }).bytes;
    return undefined;
  };
  return { id0: at(0) ?? randomBytes(16), id1: at(1) ?? randomBytes(16) };
}

const pdfStr = (bytes: Uint8Array): PdfObject => ({ kind: 'string', bytes });

function concat(chunks: Uint8Array[]): Uint8Array {
  let length = 0;
  for (const c of chunks) length += c.length;
  const out = new Uint8Array(length);
  let p = 0;
  for (const c of chunks) { out.set(c, p); p += c.length; }
  return out;
}

/** @internal Shared resumable algorithm; delegate within the parent context. */
export function* serializeClassicSteps(
  plan: Plan, trailer: PdfDict, ver: string, context: OperationContext, checkBytes?: (length: number) => void,
): OperationSteps<Uint8Array> {
  const chunks: Uint8Array[] = [];
  const sink = {
    position: 0,
    write(bytes: Uint8Array) {
      chunks.push(bytes);
      this.position += bytes.length;
    },
  };
  // serializeObject snapshots writable stream bytes before reporting progress.
  yield* writeClassicSteps(plan, trailer, ver, context, sink, stream => sink.write(serializeObject(stream)), checkBytes);
  const result = concat(chunks);
  yield context.progress('assemble', 1, 1);
  return result;
}

function checkedPosition(sink: PdfOutputSink): number {
  const position = sink.position;
  if (!Number.isSafeInteger(position) || position < 0)
    throw new RangeError('PDF output position exceeds the nonnegative safe integer range');
  return position;
}

function* writeClassicSteps(
  plan: Plan, trailer: PdfDict, ver: string, context: OperationContext, sink: PdfOutputSink,
  writeStream: (stream: PdfStream) => void, checkBytes?: (length: number) => void,
): OperationSteps<void> {
  const { rootRef, oldToNew, objs } = plan;
  const writeText = (text: string): void => {
    const bytes = enc(text);
    checkBytes?.(sink.position + bytes.length);
    sink.write(bytes);
  };
  checkedPosition(sink);
  writeText(`%PDF-${ver}\n%âãÏÓ\n`);
  const n = objs.length;
  const offsets: number[] = [];
  for (let i = 0; i < n; i++) {
    const offset = checkedPosition(sink);
    if (offset > 9_999_999_999)
      throw new UnsupportedFeatureError('Classic xref object offset exceeds ten digits');
    offsets.push(offset);
    writeText(`${i + 1} 0 obj\n`);
    const object = objs[i];
    if (isStream(object)) {
      // Refuse the raw payload before reading the backing range.
      checkBytes?.(sink.position + streamRawLength(object));
      writeStream(object);
    } else {
      sink.write(serializeObject(object));
    }
    checkBytes?.(sink.position);
    writeText('\nendobj\n');
    yield context.progress('objects', i + 1, n);
  }

  const xrefStart = checkedPosition(sink);
  let xref = `xref\n0 ${n + 1}\n0000000000 65535 f \n`;
  checkBytes?.(xrefStart + xref.length + n * 20);
  for (const offset of offsets) {
    xref += `${String(offset).padStart(10, '0')} 00000 n \n`;
    if (xref.length >= 64 * 1024) {
      writeText(xref);
      xref = '';
    }
  }
  if (xref) writeText(xref);
  yield context.progress('xref', 1, 1);

  let tr = `trailer\n<< /Size ${n + 1} /Root ${oldToNew.get(rootRef.num)} 0 R`;
  trailerExtras(plan, trailer, (k, v) => { tr += ` /${k} ${v}`; });
  tr += ` >>\nstartxref\n${xrefStart}\n%%EOF\n`;
  writeText(tr);
}

/** @internal Shared resumable algorithm; delegate within the parent context. */
export function* serializeClassicEncryptedSteps(plan: Plan, encryptor: Encryptor, id0: Uint8Array, id1: Uint8Array, ver: string, context: OperationContext): OperationSteps<Uint8Array> {
  const { rootRef, oldToNew, objs } = plan;
  const n = objs.length;
  const encNum = n + 1;
  const encObjs: PdfObject[] = [];
  for (let i = 0; i < objs.length; i++) {
    encObjs.push(encryptor.encryptObject(objs[i], i + 1, 0));
    yield context.progress('encrypt', i + 1, objs.length);
  }

  const chunks: Uint8Array[] = [];
  let length = 0;
  const push = (b: Uint8Array): void => { chunks.push(b); length += b.length; };

  push(enc(`%PDF-${ver}\n%âãÏÓ\n`));
  const offsets = new Array(encNum + 1).fill(0);
  let completedobjects = 0;
  for (let i = 0; i < n; i++) {
    operationUnit: {
    const num = i + 1;
    offsets[num] = length;
    push(enc(`${num} 0 obj\n`));
    push(serializeObject(encObjs[i]));
    push(enc('\nendobj\n'));

    }
    yield context.progress('objects', ++completedobjects, n, undefined);
  }
  // /Encrypt dict — written verbatim, never encrypted
  offsets[encNum] = length;
  push(enc(`${encNum} 0 obj\n`));
  push(serializeObject(encryptor.encryptDict));
  push(enc('\nendobj\n'));

  const xrefStart = length;
  let xref = `xref\n0 ${encNum + 1}\n0000000000 65535 f \n`;
  for (let i = 1; i <= encNum; i++) xref += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
  push(enc(xref));
  yield context.progress('xref', 1, 1);

  let tr = `trailer\n<< /Size ${encNum + 1} /Root ${oldToNew.get(rootRef.num)} 0 R`;
  tr += ` /Encrypt ${encNum} 0 R /ID ${serializeValue([pdfStr(id0), pdfStr(id1)])}`;
  const infoRef = plan.infoRef;
  if (isRef(infoRef) && oldToNew.has(infoRef.num)) tr += ` /Info ${oldToNew.get(infoRef.num)} 0 R`;
  tr += ` >>\nstartxref\n${xrefStart}\n%%EOF\n`;
  push(enc(tr));

  const result = concat(chunks);
  yield context.progress('assemble', 1, 1);
  return result;
}

/** @internal Shared resumable algorithm; delegate within the parent context. */
export function* serializeCompressedEncryptedSteps(plan: Plan, _trailer: PdfDict, encryptor: Encryptor, id0: Uint8Array, id1: Uint8Array, ver: string, context: OperationContext): OperationSteps<Uint8Array> {
  const { rootRef, oldToNew, objs } = plan;
  const n = objs.length;
  const objStmNum = n + 1;
  const encNum = n + 2;
  const xrefStmNum = n + 3;
  const size = n + 4;

  // Partition: streams stay direct (and are individually encrypted); everything
  // else packs into the ObjStm and is left PLAINTEXT (protected by ObjStm crypto).
  const compressedNums: number[] = [];
  const directNums: number[] = [];
  for (let i = 0; i < n; i++) (isStream(objs[i]) ? directNums : compressedNums).push(i + 1);

  const plain = yield* objectStreamSteps(compressedNums, num => objs[num - 1], context);
  const objStm = { ...plain, raw: encryptor.encryptStreamRaw(plain.raw, objStmNum, 0) };

  const chunks: Uint8Array[] = [];
  let length = 0;
  const push = (b: Uint8Array): void => { chunks.push(b); length += b.length; };
  const offsets = new Map<number, number>();

  push(enc(`%PDF-${ver}\n%âãÏÓ\n`));
  let completedobjects = 0;
  for (const num of directNums) {
    operationUnit: {
    offsets.set(num, length);
    const encObj = encryptor.encryptObject(objs[num - 1], num, 0); // stream: dict strings + raw
    push(enc(`${num} 0 obj\n`));
    push(serializeObject(encObj));
    push(enc('\nendobj\n'));

    }
    yield context.progress('objects', ++completedobjects, directNums.length, undefined);
  }
  const objStmOffset = length;
  push(enc(`${objStmNum} 0 obj\n`));
  push(serializeObject(objStm));
  push(enc('\nendobj\n'));

  // /Encrypt as a direct object (never packed, never encrypted).
  const encOffset = length;
  push(enc(`${encNum} 0 obj\n`));
  push(serializeObject(encryptor.encryptDict));
  push(enc('\nendobj\n'));

  const xrefOffset = length;

  type Row = [number, number, number];
  const rows: Row[] = new Array(size);
  rows[0] = [0, 0, 0xffff];
  const indexInObjStm = new Map<number, number>();
  compressedNums.forEach((num, idx) => indexInObjStm.set(num, idx));
  for (let num = 1; num <= n; num++) {
    if (indexInObjStm.has(num)) rows[num] = [2, objStmNum, indexInObjStm.get(num)!];
    else rows[num] = [1, offsets.get(num)!, 0];
  }
  rows[objStmNum] = [1, objStmOffset, 0];
  rows[encNum] = [1, encOffset, 0];
  rows[xrefStmNum] = [1, xrefOffset, 0];

  let maxF1 = 0, maxF2 = 0;
  for (const [, f1, f2] of rows) { if (f1 > maxF1) maxF1 = f1; if (f2 > maxF2) maxF2 = f2; }
  const w = [1, byteWidth(maxF1), byteWidth(maxF2)];
  const rowLen = w[0] + w[1] + w[2];
  const table = new Uint8Array(size * rowLen);
  let tp = 0;
  for (const [f0, f1, f2] of rows) {
    tp = putBE(table, tp, f0, w[0]);
    tp = putBE(table, tp, f1, w[1]);
    tp = putBE(table, tp, f2, w[2]);
  }
  yield context.progress('xref', 1, 1);
  const xrefRaw = new Uint8Array(deflateSync(Buffer.from(table))); // XRef stream never encrypted

  const xrefDict: PdfDict = new Map<string, PdfObject>();
  xrefDict.set('Type', name('XRef'));
  xrefDict.set('Size', size);
  xrefDict.set('Root', ref(oldToNew.get(rootRef.num)!, 0));
  const infoRef = plan.infoRef;
  if (isRef(infoRef) && oldToNew.has(infoRef.num)) xrefDict.set('Info', ref(oldToNew.get(infoRef.num)!, 0));
  xrefDict.set('Encrypt', ref(encNum, 0));
  xrefDict.set('ID', [pdfStr(id0), pdfStr(id1)]);
  xrefDict.set('W', w);
  xrefDict.set('Filter', name('FlateDecode'));
  xrefDict.set('Length', xrefRaw.length);

  push(enc(`${xrefStmNum} 0 obj\n`));
  push(enc(serializeDict(xrefDict) + '\nstream\n'));
  push(xrefRaw);
  push(enc('\nendstream\nendobj\n'));
  push(enc(`startxref\n${xrefOffset}\n%%EOF\n`));

  const result = concat(chunks);
  yield context.progress('assemble', 1, 1);
  return result;
}

/** Bytes needed to hold `max` big-endian (at least 1). */
function byteWidth(max: number): number {
  let w = 1;
  while (max >= 2 ** (8 * w)) w++;
  return w;
}

/** Write `value` as `width` big-endian bytes into `out` at `p`; return next p. */
function putBE(out: Uint8Array, p: number, value: number, width: number): number {
  for (let i = width - 1; i >= 0; i--) { out[p + i] = value & 0xff; value = Math.floor(value / 256); }
  return p + width;
}

/** @internal Shared resumable algorithm; delegate within the parent context. */
export function* serializeCompressedSteps(plan: Plan, trailer: PdfDict, ver: string, context: OperationContext): OperationSteps<Uint8Array> {
  const { rootRef, oldToNew, objs } = plan;
  const n = objs.length;
  const objStmNum = n + 1;
  const xrefStmNum = n + 2;
  const size = xrefStmNum + 1;

  // Partition: streams must stay as direct objects; everything else packs into
  // one object stream. Object number for slot i is (i + 1).
  const compressedNums: number[] = [];
  const directNums: number[] = [];
  for (let i = 0; i < n; i++) (isStream(objs[i]) ? directNums : compressedNums).push(i + 1);

  const objStm = yield* objectStreamSteps(compressedNums, num => objs[num - 1], context);

  // Lay out the file: header, direct (stream) objects, the ObjStm, then the XRef
  // stream. Record byte offsets as we go.
  const chunks: Uint8Array[] = [];
  let length = 0;
  const push = (b: Uint8Array): void => { chunks.push(b); length += b.length; };
  const offsets = new Map<number, number>(); // newNum -> file offset (direct objects only)

  push(enc(`%PDF-${ver}\n%âãÏÓ\n`));
  let completedobjects = 0;
  for (const num of directNums) {
    operationUnit: {
    offsets.set(num, length);
    push(enc(`${num} 0 obj\n`));
    push(serializeObject(objs[num - 1]));
    push(enc('\nendobj\n'));

    }
    yield context.progress('objects', ++completedobjects, directNums.length, undefined);
  }
  const objStmOffset = length;
  push(enc(`${objStmNum} 0 obj\n`));
  push(serializeObject(objStm));
  push(enc('\nendobj\n'));

  const xrefOffset = length;

  // Cross-reference rows for object numbers 0..size-1.
  type Row = [number, number, number];
  const rows: Row[] = new Array(size);
  rows[0] = [0, 0, 0xffff]; // free head
  const indexInObjStm = new Map<number, number>();
  compressedNums.forEach((num, idx) => indexInObjStm.set(num, idx));
  for (let num = 1; num <= n; num++) {
    if (indexInObjStm.has(num)) rows[num] = [2, objStmNum, indexInObjStm.get(num)!];
    else rows[num] = [1, offsets.get(num)!, 0];
  }
  rows[objStmNum] = [1, objStmOffset, 0];
  rows[xrefStmNum] = [1, xrefOffset, 0];

  let maxF1 = 0, maxF2 = 0;
  for (const [, f1, f2] of rows) { if (f1 > maxF1) maxF1 = f1; if (f2 > maxF2) maxF2 = f2; }
  const w = [1, byteWidth(maxF1), byteWidth(maxF2)];
  const rowLen = w[0] + w[1] + w[2];
  const table = new Uint8Array(size * rowLen);
  let tp = 0;
  for (const [f0, f1, f2] of rows) {
    tp = putBE(table, tp, f0, w[0]);
    tp = putBE(table, tp, f1, w[1]);
    tp = putBE(table, tp, f2, w[2]);
  }
  yield context.progress('xref', 1, 1);
  const xrefRaw = new Uint8Array(deflateSync(Buffer.from(table)));

  const xrefDict: PdfDict = new Map<string, PdfObject>();
  xrefDict.set('Type', name('XRef'));
  xrefDict.set('Size', size);
  xrefDict.set('Root', ref(oldToNew.get(rootRef.num)!, 0));
  const infoRef = plan.infoRef;
  if (isRef(infoRef) && oldToNew.has(infoRef.num)) xrefDict.set('Info', ref(oldToNew.get(infoRef.num)!, 0));
  const id = trailer.get('ID');
  if (id !== undefined) xrefDict.set('ID', id);
  xrefDict.set('W', w);
  xrefDict.set('Filter', name('FlateDecode'));
  xrefDict.set('Length', xrefRaw.length);

  push(enc(`${xrefStmNum} 0 obj\n`));
  push(enc(serializeDict(xrefDict) + '\nstream\n'));
  push(xrefRaw);
  push(enc('\nendstream\nendobj\n'));
  push(enc(`startxref\n${xrefOffset}\n%%EOF\n`));

  const result = concat(chunks);
  yield context.progress('assemble', 1, 1);
  return result;
}
