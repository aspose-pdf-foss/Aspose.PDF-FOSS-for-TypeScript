import { createHash } from 'node:crypto';
import { PdfObject, PdfDict, PdfString, isArray, isDict, isName, isString, name } from './types.js';
import type { Document } from './document.js';
import { CmsSigner, CadesAttributes } from './cms.js';
import type { DigestAlgorithm } from './sigalg.js';
import type { TimestampProvider } from './rfc3161.js';
import type { SeedValue } from './sigseed.js';
import type { FieldLock } from './siglock.js';
import type { EncryptOptions } from './encrypt.js';
import { encodePdfText } from './metadata.js';

/** Digital-signature field/value-dict model and signing orchestration helpers
 *  shared by {@link Document.Sign}. The byte-level placeholder mechanics live in
 *  `sigplaceholder.ts`; the two write paths in `incremental.ts` (append) and
 *  `serializer.ts` (full rewrite); the CMS in `cms.ts`. This module owns the PDF
 *  signature *objects* (the `/Sig` value dictionary and the read-side view). */

/** Any accepted signer credential source — PEM, PKCS#12, an external callback,
 *  or a pre-resolved {@link CmsSigner}. Defined in `signer.ts`; re-exported here
 *  for back-compat. {@link resolveSigner} normalizes it to a {@link CmsSigner}. */
export type { Signer } from './signer.js';

/** A visible signature appearance request. When present on {@link SignOptions},
 *  the signature widget is placed at `rect` on page `page` (0-based) with a
 *  generated `/AP /N` Form XObject instead of the default zero-rect invisible
 *  widget. See `sigappearance.ts` for the rendering. */
export interface SignatureAppearance {
  /** 0-based page index to place the visible widget on. */
  page: number;
  /** Widget rectangle `[x1, y1, x2, y2]` in page (default) user space. */
  rect: [number, number, number, number];
  /** Override text. When omitted, a name/date/reason/location block is built
   *  from {@link SignOptions} (and the certificate subject when `name` is unset).
   *  Lines split on `\n` and wrap at whitespace. The font shrinks to
   *  4 pt at minimum. Allow room for long unbroken words. */
  text?: string;
  /** Optional JPEG, PNG, BMP or TIFF bytes. A TIFF uses its first image.
   *  The image fits proportionally in the left 40% when text is present.
   *  Allow space for 4 pt of padding on each side. A small widget can
   *  leave the image with zero area (2a5j).
   *  Set text to an empty string for an image alone in the padded box.
   *  Omitting text keeps the generated signer block. */
  image?: Uint8Array;
}

export interface SignOptions {
  /** Password encryption for a new unsigned document. Signing appends to
   *  an encrypted base created in memory. Omit this on an opened PDF.
   *  Read the finished bytes with Save() without passing encryption again. */
  encrypt?: EncryptOptions;
  /** Human-readable reason for signing (`/Reason`). */
  reason?: string;
  /** Signing location (`/Location`). */
  location?: string;
  /** Signer contact info (`/ContactInfo`). */
  contactInfo?: string;
  /** Signer name (`/Name`); defaults to the certificate subject when omitted. */
  name?: string;
  /** Signing time (`/M`); defaults to now. */
  signingTime?: Date;
  /** Signature flavour. `'CMS'` → `adbe.pkcs7.detached` (default). `'PAdES'`
   *  → `ETSI.CAdES.detached` (adds the ESS `signing-certificate-v2` signed
   *  attribute; combine with `timestamp` for PAdES-B-T). */
  subFilter?: 'CMS' | 'PAdES';
  /** Exact full name of an empty signature field to fill. For a new field
   *  choose an unused nonempty name without dots. The default `Signature<n>`
   *  can collide with existing fields. A supplied appearance must match the widget. */
  fieldName?: string;
  /** Reserved `/Contents` capacity in bytes, default 8192. Allow space
   *  for certificates and any timestamp. Overflow raises PdfParseError. */
  placeholderBytes?: number;
  /** Render a visible signature widget (appearance) instead of the default
   *  invisible zero-rect one. */
  appearance?: SignatureAppearance;
  /** RFC 3161 timestamp provider. When set, the signature value is timestamped
   *  by this callback (typically a TSA over HTTP) and the token embedded as an
   *  unsigned `id-aa-timeStampToken` attribute (PAdES-B-T). */
  timestamp?: TimestampProvider;
  /** Digest algorithm for the timestamp message imprint. Default: the signer's
   *  digest algorithm. */
  timestampDigest?: DigestAlgorithm;
  /** Optional signed commitment and structured location, independent of
   *  the PDF `location` string. Emitting either requires the effective
   *  subfilter to be PAdES or signing throws UnsupportedFeatureError.
   *  An empty object or a location with no supplied fields is ignored. */
  cades?: CadesAttributes;
}

export type { CadesAttributes, CommitmentType, SignerLocation } from './cms.js';

/** DocMDP permitted-changes level for a certification signature (PDF 32000-1
 *  §12.8.2.2): the `/P` value in the DocMDP `/TransformParams`.
 *  - `no-changes` (P=1): later object changes violate the permission.
 *  - `form-fill` (P=2): form filling and signing allowed.
 *  - `form-fill-and-annotate` (P=3): the above plus annotation create/edit/delete. */
export type DocMdpPermission = 'no-changes' | 'form-fill' | 'form-fill-and-annotate';

/** Options for {@link Document.Certify}: a {@link SignOptions} plus the DocMDP
 *  permitted-changes level (default `no-changes`). */
export interface CertifyOptions extends SignOptions {
  /** Permitted changes after certification. Defaults to `no-changes`
   *  unless the prepared field supplies a level. A stricter field lock wins. */
  permissions?: DocMdpPermission;
}

/** Options for {@link Document.AddDocumentTimestamp}. */
export interface DocumentTimestampOptions {
  /** Imprint hash algorithm for the timestamp request. Default `'sha256'`. */
  digest?: DigestAlgorithm;
  /** Reserved `/Contents` capacity in bytes. Default 16384 — the token embeds
   *  the TSA certificate, so the signature default is usually too small. */
  placeholderBytes?: number;
  /** Exact full name of an unsigned signature field with one widget on a page
   *  and no /SV or /Lock. An unmatched name creates an invisible field on
   *  the first page. Choose an unused nonempty name without dots for a
   *  new field. The default `Timestamp<n>` can collide with existing fields. */
  fieldName?: string;
}

/** The numeric `/P` for a {@link DocMdpPermission} (1/2/3). */
export function docMdpP(perm: DocMdpPermission): 1 | 2 | 3 {
  return perm === 'no-changes' ? 1 : perm === 'form-fill' ? 2 : 3;
}

/** Build a DocMDP signature reference dictionary (`/Type /SigRef`) for a
 *  certification signature's `/Reference` array. */
export function buildDocMdpReference(perm: DocMdpPermission): PdfDict {
  const params: PdfDict = new Map<string, PdfObject>([
    ['Type', name('TransformParams')],
    ['P', docMdpP(perm)],
    ['V', name('1.2')],
  ]);
  return new Map<string, PdfObject>([
    ['Type', name('SigRef')],
    ['TransformMethod', name('DocMDP')],
    ['TransformParams', params],
  ]);
}

/** Read-side view of a signature or standalone timestamp field. Reopen
 *  the saved revision after an incremental append to inspect its filled
 *  /Contents and /ByteRange. The live field can lag the stored bytes. */
export interface SignatureField {
  /** Fully-qualified field name (`/T`). */
  name: string;
  /** `/SubFilter` value (e.g. `adbe.pkcs7.detached`), or `''` when unsigned. */
  subFilter: string;
  /** Whether the field carries a signature value (`/V` with `/Contents`). */
  isSigned: boolean;
  /** The signature or document timestamp value dictionary. Empty when
   *  the field has no value dictionary. */
  valueDict: PdfDict;
  /** `/ByteRange` `[0, a, b, c]` when signed. */
  byteRange?: [number, number, number, number];
  /** Raw `/Contents` bytes (zero-padded placeholder) when signed. */
  contents?: Uint8Array;
  /** Length of the CMS DER inside `contents`, excluding zero padding.
   *  Absent for `adbe.x509.rsa_sha1`, which carries an RSA signature. */
  cmsLength?: number;
  /** Signer-first DER certificates from /Cert on an adbe.x509.rsa_sha1 field. */
  certificates?: Uint8Array[];
  /** Whether `/ByteRange` spans the entire file except the `/Contents` hole. */
  coversWholeFile: boolean;
  /** Whether this is a document timestamp (`/DocTimeStamp` / `ETSI.RFC3161`)
   *  rather than an approval/certification signature. */
  isDocTimeStamp: boolean;
  /** The field's seed value (`/SV`), typed, when it states one. */
  seedValue?: SeedValue;
  /** The fields a signature in this field freezes (`/Lock`), when it states one. */
  lock?: FieldLock;
}

/** The end of the signed byte extent when the range has the expected shape. */
export function signatureRevisionEnd(range: SignatureField['byteRange'], length: number): number | undefined {
  if (!range || !range.every(Number.isSafeInteger)) return undefined;
  const [start, firstLength, secondStart, secondLength] = range;
  const end = secondStart + secondLength;
  if (start !== 0 || firstLength <= 0 || secondStart <= firstLength || secondLength <= 0 || end > length)
    return undefined;
  return end;
}

/** Map the public `subFilter` option to its PDF `/SubFilter` name. */
export function subFilterName(opts: SignOptions): string {
  return opts.subFilter === 'PAdES' ? 'ETSI.CAdES.detached' : 'adbe.pkcs7.detached';
}

/** Build the `/Sig` value dictionary (without `/ByteRange` or `/Contents`, which
 *  the writer fills). Includes `/M` and any provided `/Name`/`/Reason`/etc. */
export function buildSigValueDict(opts: SignOptions, signingTime: Date): PdfDict {
  const d: PdfDict = new Map<string, PdfObject>();
  d.set('Type', name('Sig'));
  d.set('Filter', name('Adobe.PPKLite'));
  d.set('SubFilter', name(subFilterName(opts)));
  if (opts.name) d.set('Name', pdfString(opts.name));
  if (opts.reason) d.set('Reason', pdfString(opts.reason));
  if (opts.location) d.set('Location', pdfString(opts.location));
  if (opts.contactInfo) d.set('ContactInfo', pdfString(opts.contactInfo));
  d.set('M', pdfString(pdfDate(signingTime)));
  return d;
}

/** A PDF text string for signature metadata or a field name. */
export function pdfString(s: string): PdfString {
  return { kind: 'string', bytes: encodePdfText(s) };
}

/** Format a `Date` as a PDF date string `D:YYYYMMDDHHmmSSZ` (UTC). */
export function pdfDate(d: Date): string {
  const p = (n: number): string => String(n).padStart(2, '0');
  return `D:${d.getUTCFullYear()}${p(d.getUTCMonth() + 1)}${p(d.getUTCDate())}` +
    `${p(d.getUTCHours())}${p(d.getUTCMinutes())}${p(d.getUTCSeconds())}Z`;
}

/** SHA-256/384/512 digest of the two `/ByteRange` segments of `bytes`. */
export function digestByteRange(bytes: Uint8Array, byteRange: [number, number, number, number], alg: string): Uint8Array {
  const [, a, b, c] = byteRange;
  const h = createHash(alg);
  h.update(bytes.subarray(0, a));
  h.update(bytes.subarray(b, b + c));
  return new Uint8Array(h.digest());
}

/** The two `/ByteRange` segments of `bytes` concatenated (the companion to
 *  {@link digestByteRange}, which returns their hash). Used to verify a
 *  `/DocTimeStamp`, whose token message-imprint is over these raw bytes. */
export function byteRangeContent(bytes: Uint8Array, byteRange: [number, number, number, number]): Uint8Array {
  const [, a, b, c] = byteRange;
  const out = new Uint8Array(a + c);
  out.set(bytes.subarray(0, a), 0);
  out.set(bytes.subarray(b, b + c), a);
  return out;
}

/** Build the `/DocTimeStamp` value dictionary (without `/ByteRange` or
 *  `/Contents`, which the writer fills). A document timestamp is an RFC 3161
 *  token over the `/ByteRange`; it carries no `/M`/`/Reason`/etc. */
export function buildDocTimeStampDict(): PdfDict {
  return new Map<string, PdfObject>([
    ['Type', name('DocTimeStamp')],
    ['Filter', name('Adobe.PPKLite')],
    ['SubFilter', name('ETSI.RFC3161')],
  ]);
}

/** node:crypto hash name for the signer's digest algorithm (default sha256). */
export function digestName(signer: CmsSigner): string {
  return signer.digestAlgorithm ?? 'sha256';
}

/** Length of the first definite DER envelope in a padded PDF string.
 * The field reader needs only the header, even for an unrecognizable payload. */
export function derTotalLength(bytes: Uint8Array, tag = 0x30): number | undefined {
  if (bytes.length < 2 || bytes[0] !== tag) return undefined;
  let length = bytes[1], offset = 2;
  if (length >= 128) {
    const count = length - 128;
    if (count === 0 || count > 4 || offset + count > bytes.length || bytes[offset] === 0) return undefined;
    length = 0;
    for (let i = 0; i < count; i++) length = length * 256 + bytes[offset++];
    if (length < 128) return undefined;
  }
  if (length <= bytes.length - offset) return offset + length;
}

/** /Cert is a byte string or a signer-first array. A malformed first slot
 * must not promote a later chain member into the signer role. */
export function readSignatureCertificates(doc: Document, value: PdfDict): Uint8Array[] | undefined {
  const raw = doc.resolve(value.get('Cert'));
  if (isString(raw)) return [raw.bytes];
  if (!isArray(raw) || !raw.length) return undefined;
  const certs = raw.map(item => doc.resolve(item));
  if (certs.every(isString)) return certs.map(cert => cert.bytes);
}

/** True when the document carries any signature field. Optimizing or converting
 *  one would invalidate it, and `Save()` returns the cached signed bytes
 *  verbatim, so every change would be discarded silently. One owner for the
 *  question: `optimize.ts` and `colorconvert.ts` both ask it. A predicate
 *  restricts the search to signature fields with a matching effective /V. */
export function hasSignatureField(doc: Document, matches?: (value: PdfObject) => boolean): boolean {
  const acro = doc.resolve(doc.catalog().get('AcroForm'));
  if (!isDict(acro)) return false;
  const fields = doc.resolve(acro.get('Fields'));
  if (!isArray(fields)) return false;
  // Walk the stored graph once, without building field handles or full names.
  const stack = fields.map(node => ({ node, signature: false, value: null as PdfObject }));
  const seen = new Set<PdfDict>();
  while (stack.length) {
    const parent = stack.pop()!;
    const f = doc.resolve(parent.node);
    if (!isDict(f) || seen.has(f)) continue;
    seen.add(f);
    const ft = doc.resolve(f.get('FT'));
    const signature = isName(ft) ? ft.name === 'Sig' : parent.signature;
    const value = matches && f.has('V') ? doc.resolve(f.get('V')) : parent.value;
    if (signature && (!matches || matches(value))) return true;
    const kids = doc.resolve(f.get('Kids'));
    if (isArray(kids)) for (const node of kids) stack.push({ node, signature, value });
  }
  return false;
}
