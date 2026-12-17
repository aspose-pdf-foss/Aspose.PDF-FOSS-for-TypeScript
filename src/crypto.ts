import { createCipheriv, createDecipheriv, createHash, randomBytes as nodeRandomBytes, timingSafeEqual } from 'node:crypto';
import { PdfObject, PdfDict, type PdfStream, isDict, isStream, isString, isArray, isName } from './types.js';
import { InvalidPasswordError, PdfAuthenticationError, UnsupportedFeatureError, rethrowLimit } from './errors.js';
import { byteAt, byteChunks, type ByteInput, copyForSerialization, FileByteSource, streamByteRange, streamRange } from './bytesource.js';

export const md5 = (b: Uint8Array) => new Uint8Array(createHash('md5').update(b).digest());
export const sha1 = (b: Uint8Array) => new Uint8Array(createHash('sha1').update(b).digest());
export const sha256 = (b: Uint8Array) => new Uint8Array(createHash('sha256').update(b).digest());
export const sha384 = (b: Uint8Array) => new Uint8Array(createHash('sha384').update(b).digest());
export const sha512 = (b: Uint8Array) => new Uint8Array(createHash('sha512').update(b).digest());

function concat(...parts: Uint8Array[]): Uint8Array {
  let n = 0; for (const p of parts) n += p.length;
  const out = new Uint8Array(n); let off = 0;
  for (const p of parts) { out.set(p, off); off += p.length; }
  return out;
}

/** RC4 stream cipher. Symmetric: the same call encrypts and decrypts. */
export function rc4(key: Uint8Array, data: Uint8Array): Uint8Array {
  const s = new Uint8Array(256);
  for (let i = 0; i < 256; i++) s[i] = i;
  let j = 0;
  for (let i = 0; i < 256; i++) {
    j = (j + s[i] + key[i % key.length]) & 0xff;
    const t = s[i]; s[i] = s[j]; s[j] = t;
  }
  const out = new Uint8Array(data.length);
  let a = 0, b = 0;
  for (let k = 0; k < data.length; k++) {
    a = (a + 1) & 0xff;
    b = (b + s[a]) & 0xff;
    const t = s[a]; s[a] = s[b]; s[b] = t;
    out[k] = data[k] ^ s[(s[a] + s[b]) & 0xff];
  }
  return out;
}

/** Decrypt PDF AES-CBC data: first 16 bytes are the IV, rest is ciphertext with
 *  PKCS#7 padding. Key length selects AES-128 vs AES-256. Sub-block input -> []. */
export function aesCbcDecrypt(key: Uint8Array, data: Uint8Array): Uint8Array {
  if (data.length < 32) return new Uint8Array(0); // need IV + >=1 padded block
  const iv = data.subarray(0, 16);
  const body = data.subarray(16);
  const algo = key.length === 32 ? 'aes-256-cbc' : 'aes-128-cbc';
  const d = createDecipheriv(algo, key, iv);
  d.setAutoPadding(true);
  return new Uint8Array(Buffer.concat([d.update(body), d.final()]));
}

/** AES-CBC decrypt with an explicit IV and NO padding (for /UE, /OE). */
export function aesCbcDecryptNoPad(key: Uint8Array, iv: Uint8Array, data: Uint8Array): Uint8Array {
  const algo = key.length === 32 ? 'aes-256-cbc' : 'aes-128-cbc';
  const d = createDecipheriv(algo, key, iv);
  d.setAutoPadding(false);
  return new Uint8Array(Buffer.concat([d.update(data), d.final()]));
}

/** AES-128-CBC encrypt with explicit IV and NO padding (used by the R6 hash). */
export function aesCbc128Encrypt(key: Uint8Array, iv: Uint8Array, data: Uint8Array): Uint8Array {
  const c = createCipheriv('aes-128-cbc', key, iv);
  c.setAutoPadding(false);
  return new Uint8Array(Buffer.concat([c.update(data), c.final()]));
}

/** The 32-byte password padding string (PDF spec, Algorithm 2 step a). */
export const PASSWORD_PADDING = Uint8Array.from([
  0x28, 0xBF, 0x4E, 0x5E, 0x4E, 0x75, 0x8A, 0x41, 0x64, 0x00, 0x4E, 0x56, 0xFF, 0xFA, 0x01, 0x08,
  0x2E, 0x2E, 0x00, 0xB6, 0xD0, 0x68, 0x3E, 0x80, 0x2F, 0x0C, 0xA9, 0xFE, 0x64, 0x53, 0x69, 0x7A,
]);

/** Pad/truncate a password to exactly 32 bytes per Algorithm 2 step a. */
export function padPassword(pw: Uint8Array): Uint8Array {
  const out = new Uint8Array(32);
  const n = Math.min(pw.length, 32);
  out.set(pw.subarray(0, n), 0);
  out.set(PASSWORD_PADDING.subarray(0, 32 - n), n);
  return out;
}

/** Algorithm 3 steps a–d: derive the RC4 key for the legacy /O entry. */
export function ownerKeyR234(password: Uint8Array, revision: number, length: number, digestBytes = 16): Uint8Array {
  const n = length / 8;
  let hash = md5(padPassword(password));
  if (revision >= 3) for (let i = 0; i < 50; i++) hash = md5(hash.subarray(0, digestBytes));
  return hash.subarray(0, n);
}

/** Algorithm 2: compute the file encryption key for R2-R4.
 *  `length` is the key length in bits; returns length/8 bytes. */
export function fileKeyR234(
  pw: Uint8Array, O: Uint8Array, P: number, id0: Uint8Array,
  R: number, length: number, encryptMetadata: boolean,
): Uint8Array {
  const n = length / 8;
  const pLE = new Uint8Array([P & 0xff, (P >> 8) & 0xff, (P >> 16) & 0xff, (P >>> 24) & 0xff]);
  const meta = (R >= 4 && !encryptMetadata) ? Uint8Array.from([0xff, 0xff, 0xff, 0xff]) : new Uint8Array(0);
  let h = md5(concat(padPassword(pw), O.subarray(0, 32), pLE, id0, meta));
  if (R >= 3) for (let i = 0; i < 50; i++) h = md5(h.subarray(0, n));
  return h.subarray(0, n);
}

/** Algorithm 1: per-object key for V<=4. `isAes` appends the "sAlT" bytes. */
export function objectKeyV4(fileKey: Uint8Array, num: number, gen: number, isAes: boolean): Uint8Array {
  const ext = concat(
    fileKey,
    new Uint8Array([num & 0xff, (num >> 8) & 0xff, (num >> 16) & 0xff, gen & 0xff, (gen >> 8) & 0xff]),
    isAes ? Uint8Array.from([0x73, 0x41, 0x6c, 0x54]) : new Uint8Array(0),
  );
  return md5(ext).subarray(0, Math.min(fileKey.length + 5, 16));
}

const GCM_IV = 12;
const GCM_TAG = 16;

/** ISO/TS 32003 §5.2. File-backed streams are checked in bounded chunks at
 * open, then authenticated again when the range is materialized. Never hand
 * update() output to a consumer before final() verifies the tag. */
function aesGcmDecrypt(key: Uint8Array, buf: Uint8Array, start: number, end: number): Uint8Array;
function aesGcmDecrypt(key: Uint8Array, buf: FileByteSource, start: number, end: number): number;
function aesGcmDecrypt(key: Uint8Array, buf: ByteInput, start: number, end: number): Uint8Array | number {
  const body = start + GCM_IV;
  const tag = end - GCM_TAG;
  if (tag < body) throw new PdfAuthenticationError('AESV4 authentication failed: truncated IV or tag');
  const d = createDecipheriv('aes-256-gcm', key, buf.subarray(start, body), { authTagLength: GCM_TAG });
  d.setAuthTag(buf.subarray(tag, end));
  let plain: Uint8Array | number;
  if (buf instanceof FileByteSource) {
    for (const chunk of byteChunks(buf, body, tag)) d.update(chunk);
    plain = tag - body;
  } else {
    const bytes = d.update(buf.subarray(body, tag));
    plain = new Uint8Array(bytes.buffer, bytes.byteOffset, bytes.length);
  }
  try {
    d.final();
  } catch (e) {
    rethrowLimit(e);
    throw new PdfAuthenticationError('AESV4 authentication failed');
  }
  return plain;
}

export type Cipher = 'rc4' | 'aes128' | 'aes256' | 'identity' | 'aes256gcm';

export function decryptObjectBytes(
  cipher: Cipher, fileKey: Uint8Array, data: Uint8Array, num: number, gen: number,
): Uint8Array {
  switch (cipher) {
    case 'identity': return data;
    case 'rc4': return rc4(objectKeyV4(fileKey, num, gen, false), data);
    case 'aes128': return aesCbcDecrypt(objectKeyV4(fileKey, num, gen, true), data);
    case 'aes256': return aesCbcDecrypt(fileKey, data);
    case 'aes256gcm': return aesGcmDecrypt(fileKey, data, 0, data.length);
  }
}

/** File-backed ciphertext stays on disk until a consumer asks for plaintext.
 * CBC's last two blocks suffice to validate the padding and measure the
 * plaintext during open, preserving the byte reader's damage recovery. */
export function decryptStream(stream: PdfStream, cipher: Cipher, fileKey: Uint8Array, num: number, gen: number): PdfStream {
  if (cipher === 'identity') return copyForSerialization(stream, stream.dict);
  const apply = (bytes: Uint8Array) => decryptObjectBytes(cipher, fileKey, bytes, num, gen);
  const { buf, start, end } = streamByteRange(stream);
  if (!(buf instanceof FileByteSource)) return { kind: 'stream', dict: stream.dict, raw: apply(buf) };
  let length = end - start;
  if (cipher === 'aes256gcm') {
    length = aesGcmDecrypt(fileKey, buf, start, end);
  } else if (cipher !== 'rc4') {
    if (length < 32) length = 0; // aesCbcDecrypt's legacy sub-block behavior
    else {
      // Include a trailing partial block too: the same decipher rejects it.
      const tail = end - 32 - length % 16;
      length = tail - start + apply(buf.subarray(tail, end)).length;
    }
  }
  return streamRange(stream.dict, buf, start, end, { apply, length });
}

/** Everything needed to encrypt or decrypt a document's objects: the file key
 *  and the two crypt-filter choices. Password validation has already happened
 *  by the time these exist, so they are the whole of the crypto state. */
export interface CryptKeys {
  readonly fileKey: Uint8Array;
  readonly streamCipher: Cipher;
  readonly stringCipher: Cipher;
  /** Includes V6 documents whose AESV4 filter is selected only by a stream. */
  readonly readOnly?: boolean;
}
type Resolve = (o: PdfObject | undefined) => PdfObject;

/** A signature value dictionary, whose `/Contents` is EXEMPT from encryption
 *  (32000-1 7.6.2) — in BOTH directions: never encrypted on write, never
 *  decrypted on read. Breaking the symmetry is silent either way, and either
 *  way yields an unverifiable signature rather than an error: encrypting on
 *  write corrupts what the verifier reads, and decrypting on read corrupts
 *  what was correctly left alone.
 *
 *  Detected by `/Type` where a producer states it, and otherwise by the
 *  `/ByteRange` + `/Contents` pair, which only a signature dictionary has. */
export function isSignatureDict(d: PdfDict): boolean {
  const t = d.get('Type');
  if (isName(t) && (t.name === 'Sig' || t.name === 'DocTimeStamp')) return true;
  return d.has('ByteRange') && d.has('Contents');
}

/** An encryption dictionary, by SHAPE: /Filter /Standard with the handler's
 *  own /V /R /O /U /P, or /Filter /Adobe.PubSec with /Recipients or /CF, and
 *  no /Type. Requiring the handler's keys keeps an unrelated dict carrying a
 *  /Filter (a stream dict, a filespec) from matching.
 *
 *  Two callers: `rebuild.ts`'s `findEncryptDict`, for a file that lost the
 *  trailer reference, and the decrypt loop, which must not decrypt one that is
 *  NOT the trailer's (`e8y8`). An encryption dictionary is never encrypted
 *  (32000-1 7.6.1), so a second copy -- LiveCycle Designer 11.0 left an
 *  unreferenced one in DD 3019 -- is plaintext, and AES-decrypting its /O and
 *  /U threw and refused the whole file. */
export function isEncryptDict(d: PdfDict): boolean {
  if (d.has('Type')) return false;
  const f = d.get('Filter');
  if (!isName(f)) return false;
  if (f.name === 'Standard') return ['V', 'R', 'O', 'U', 'P'].every((k) => d.has(k));
  if (f.name === 'Adobe.PubSec') return d.has('Recipients') || d.has('CF');
  return false;
}

interface PasswordAuthentication {
  /** The user branch is tried first, including when both passwords match. */
  readonly role: 'user' | 'owner';
  /** Whether the Standard handler accepts the empty user password. */
  readonly emptyUserPassword: boolean;
}

/** Frozen outcome exposed by `Document.Authentication`. Standard password
 * opens report `user` or `owner` and whether the user password is empty.
 * PubSec reports `recipient`. New documents and opens without authentication
 * report `none`. Only the password roles include `emptyUserPassword`. */
export type DocumentAuthentication = PasswordAuthentication
  | { readonly role: 'none' | 'recipient'; readonly emptyUserPassword?: never };

export interface Decryptor {
  readonly authentication: DocumentAuthentication;
  decryptObject(obj: PdfObject, num: number, gen: number): PdfObject;
  /** The same key and ciphers, so a save can encrypt what it writes with them
   *  instead of re-deriving from a password it does not have. */
  readonly keys: CryptKeys;
}

const asNum = (o: PdfObject | undefined): number | undefined => (typeof o === 'number' ? o : undefined);
const asName = (o: PdfObject | undefined): string | undefined => (isName(o) ? o.name : undefined);
const asBytes = (o: PdfObject | undefined): Uint8Array | undefined => (isString(o) ? o.bytes : undefined);

/** Map a crypt-filter /CFM name to our cipher tag. */
function cfmToCipher(cfm: string | undefined): Cipher {
  switch (cfm) {
    case 'V2': return 'rc4';
    case 'AESV2': return 'aes128';
    case 'AESV3': return 'aes256';
    case 'Identity': case undefined: return 'identity';
    default: throw new UnsupportedFeatureError(`unsupported crypt filter /CFM ${cfm}`);
  }
}

/** Resolve /StmF or /StrF (a filter name) to a cipher via /CF. */
function filterCipher(cf: PdfObject, filterName: string | undefined, resolve: Resolve): Cipher {
  if (filterName === undefined || filterName === 'Identity') return 'identity';
  const cfDict = resolve(cf);
  if (!isDict(cfDict)) return 'identity';
  const entry = resolve(cfDict.get(filterName));
  if (!isDict(entry)) return 'identity';
  return cfmToCipher(asName(entry.get('CFM')));
}

/** V6 must declare AESV4, even if only an explicit stream /Crypt uses it.
 * Keep legacy handlers' permissive missing-filter fallback out of this path. */
function v6Filters(cf: PdfObject, resolve: Resolve): (name?: string) => Cipher {
  const filters = resolve(cf);
  const methods = new Map<string, Cipher>();
  if (isDict(filters)) for (const [name, value] of filters) {
    const entry = resolve(value);
    if (!isDict(entry) || name === 'Identity') throw new UnsupportedFeatureError('invalid V6 crypt filter');
    const method = asName(resolve(entry.get('CFM')));
    if (method === 'AESV4') {
      if (entry.has('Length') && resolve(entry.get('Length')) !== 32)
        throw new UnsupportedFeatureError('AESV4 requires a 32-byte key');
      methods.set(name, 'aes256gcm');
    } else if (method === 'AESV3') methods.set(name, 'aes256');
    else if (method === 'None' || method === 'Identity') methods.set(name, 'identity');
    else throw new UnsupportedFeatureError(`unsupported V6 crypt filter /CFM ${method}`);
  }
  if (![...methods.values()].includes('aes256gcm'))
    throw new UnsupportedFeatureError('V6 requires an AESV4 crypt filter');
  return (name) => {
    if (name === undefined || name === 'Identity') return 'identity';
    const cipher = methods.get(name);
    if (!cipher) throw new UnsupportedFeatureError(`unknown V6 crypt filter /${name}`);
    return cipher;
  };
}

/**
 * The crypt filter a stream names in its OWN `/Filter` (32000-1 7.4.10), or
 * `undefined` when it names none. A `/Crypt` entry's parameters sit at the same
 * index of `/DecodeParms`, and with no `/Name` the filter is `/Identity`.
 *
 * **Invariant (lj8t):** when a stream names one, THAT filter decides how the
 * stream is encrypted, not the document's `/StmF`. Acrobat writes a plaintext
 * XMP packet under `/EncryptMetadata false` exactly so -- `/Filter [/Crypt]`,
 * nothing else -- and decrypting it with `/StmF` threw on the AES unpadding and
 * refused the whole file. Read and write both ask this one function, so the two
 * cannot disagree about what the marker means.
 */
export function streamCryptFilter(dict: PdfDict, resolve: Resolve): string | undefined {
  const f = resolve(dict.get('Filter'));
  const filters = isArray(f) ? f.map((x) => resolve(x)) : [f];
  const i = filters.findIndex((x) => asName(x) === 'Crypt');
  if (i < 0) return undefined;
  const dp = resolve(dict.get('DecodeParms'));
  const parms = resolve(isArray(dp) ? dp[i] : i === 0 ? dp : undefined);
  return (isDict(parms) ? asName(resolve(parms.get('Name'))) : undefined) ?? 'Identity';
}

/** A `/Type /Metadata` stream -- what `/EncryptMetadata false` exempts. The
 *  writer (`encrypt.ts`) and the reader ask this one test. */
export function isMetadataStream(d: PdfDict): boolean {
  const t = d.get('Type');
  return isName(t) && t.name === 'Metadata';
}

const XMP_MARKERS = ['<?xpacket', '<x:xmpmeta', '<x:xapmeta', '<rdf:RDF'];

/**
 * Does an UNMARKED metadata stream's raw payload already read as an XMP packet
 * -- an XMP marker after nothing but whitespace or a UTF-8 BOM?
 *
 * **Invariant (hch6):** under `/EncryptMetadata false` an unmarked
 * `/Type /Metadata` stream is decided by its CONTENT, never by the flag alone.
 * qpdf 12.3.2's `--cleartext-metadata` writes it plaintext with no `/Crypt`
 * marker (`test/fixtures/qpdf-xmp/`), so decrypting it threw on the AES
 * unpadding and refused the file, or garbled the XMP under RC4. This library
 * before lj8t wrote it ENCRYPTED with no marker, and those files must still
 * open. Ciphertext that opens with an XMP marker is not a case to plan for.
 *
 * **Note:** only the RAW payload is looked at. A compressed plaintext packet
 * still goes through the cipher: qpdf inflates the XMP it leaves in clear, and
 * no producer found writes one compressed, so there is nothing to test it on.
 */
function readsAsXmp(stream: PdfStream): boolean {
  const { buf, start, end } = streamByteRange(stream);
  let i = start;
  if (end - i >= 3 && byteAt(buf, i) === 0xef && byteAt(buf, i + 1) === 0xbb && byteAt(buf, i + 2) === 0xbf) i += 3;
  while (i < end) {
    const b = byteAt(buf, i);
    if (b !== 0x20 && b !== 0x09 && b !== 0x0a && b !== 0x0d) break;
    i++;
  }
  const head = String.fromCharCode(...buf.subarray(i, Math.min(end, i + 16)));
  return XMP_MARKERS.some((m) => head.startsWith(m));
}

/** Algorithm 6 (R2/R3+): validate the user password by recomputing /U. */
function validateUserR234(fileKey: Uint8Array, U: Uint8Array, id0: Uint8Array, R: number): boolean {
  if (R === 2) {
    const u = rc4(fileKey, PASSWORD_PADDING);
    return u.every((b, i) => b === U[i]);
  }
  const h = md5(concat(PASSWORD_PADDING, id0));
  let data = rc4(fileKey, h);
  for (let i = 1; i <= 19; i++) data = rc4(fileKey.map((b) => b ^ i), data);
  for (let i = 0; i < 16; i++) if (data[i] !== U[i]) return false; // trailing 16 are arbitrary
  return true;
}

/**
 * Build a Decryptor from a resolved /Encrypt dict, the first /ID element, and a
 * password. Returns undefined when nothing needs decrypting. Throws
 * UnsupportedFeatureError for non-standard handlers and InvalidPasswordError on
 * a password that validates against neither /U nor /O.
 */
export function buildDecryptor(
  encrypt: PdfDict, id0: Uint8Array | undefined, password: string, resolve: Resolve,
): Decryptor | undefined {
  const filter = asName(resolve(encrypt.get('Filter')));
  if (filter !== 'Standard') throw new UnsupportedFeatureError(`unsupported security handler: ${filter}`);

  const V = asNum(resolve(encrypt.get('V'))) ?? 0;
  const R = asNum(resolve(encrypt.get('R'))) ?? 0;
  if ((V >= 6 || R >= 7) && !(V === 6 && R === 7))
    throw new UnsupportedFeatureError(`unsupported Standard security handler V${V}/R${R}`);
  const statedLength = asNum(resolve(encrypt.get('Length')));
  if (V === 6 && encrypt.has('Length') && statedLength !== 256)
    throw new UnsupportedFeatureError('V6 requires a 256-bit file key');
  const length = statedLength ?? (V === 4 ? 128 : 40);
  const P = asNum(resolve(encrypt.get('P'))) ?? 0;
  const O = asBytes(resolve(encrypt.get('O'))) ?? new Uint8Array(0);
  const U = asBytes(resolve(encrypt.get('U'))) ?? new Uint8Array(0);
  const encryptMetadata = resolve(encrypt.get('EncryptMetadata')) !== false;
  const pw = new TextEncoder().encode(password);
  const id = id0 ?? new Uint8Array(0);

  // Crypt filters exist only from V 4; below it a stream's own /Crypt can name
  // nothing, and filterCipher answers 'identity' for a missing /CF.
  const cf = V >= 4 ? encrypt.get('CF') ?? null : null;
  const cipherFor = V === 6 ? v6Filters(cf, resolve) : (name?: string) => filterCipher(cf, name, resolve);
  const defaultCipher = (key: string): Cipher => {
    if (V < 4) return 'rc4';
    const name = asName(resolve(encrypt.get(key)));
    if (V === 6 && encrypt.has(key) && name === undefined)
      throw new UnsupportedFeatureError(`invalid V6 /${key} crypt filter name`);
    return cipherFor(name);
  };
  const streamCipher = defaultCipher('StmF');
  const stringCipher = defaultCipher('StrF');
  const embeddedCipher = V === 6 && encrypt.has('EFF') ? defaultCipher('EFF') : streamCipher;
  if (V !== 6 && streamCipher === 'identity' && stringCipher === 'identity') return undefined;

  // file key + password validation
  let fileKey: Uint8Array;
  let authentication: PasswordAuthentication;
  if (R <= 4) {
    const deriveFileKey = (user: Uint8Array) => fileKeyR234(user, O, P, id, R, length, encryptMetadata);
    fileKey = deriveFileKey(pw);
    if (validateUserR234(fileKey, U, id, R)) {
      authentication = { role: 'user', emptyUserPassword: pw.length === 0 };
    } else {
      if (R < 2 || O.length !== 32) throw new InvalidPasswordError();
      // Algorithm 3 rehashes the full digest. qpdf and other implementations
      // rehash only the key-length prefix, which differs for short R3/R4 keys.
      const digestWidths = R >= 3 && length < 128 ? [16, length / 8] : [16];
      let authenticated: { key: Uint8Array; emptyUserPassword: boolean } | undefined;
      for (const digestBytes of digestWidths) {
        // Algorithm 7: undo /O's RC4 passes and validate the recovered padded
        // user credential as raw bytes against /U.
        const ownerKey = ownerKeyR234(pw, R, length, digestBytes);
        let paddedUser = O;
        for (let round = R >= 3 ? 19 : 0; round >= 0; round--) {
          paddedUser = rc4(ownerKey.map((b) => b ^ round), paddedUser);
        }
        const candidate = deriveFileKey(paddedUser);
        if (validateUserR234(candidate, U, id, R)) {
          authenticated = { key: candidate, emptyUserPassword: timingSafeEqual(paddedUser, PASSWORD_PADDING) };
          break;
        }
      }
      if (!authenticated) throw new InvalidPasswordError();
      fileKey = authenticated.key;
      authentication = { role: 'owner', emptyUserPassword: authenticated.emptyUserPassword };
    }
  } else {
    ({ fileKey, authentication } = fileKeyAes256(pw, encrypt, resolve, R));
    if (R === 7) {
      const perms = asBytes(resolve(encrypt.get('Perms')));
      if (!perms || perms.length !== 16) throw new PdfAuthenticationError('invalid R7 /Perms');
      // Algorithm 13: verify the flags before trusting a metadata exemption.
      const d = createDecipheriv('aes-256-ecb', fileKey, null);
      d.setAutoPadding(false);
      const block = Buffer.concat([d.update(perms), d.final()]);
      if (block.readInt32LE() !== P || block.readInt32LE(4) !== -1 ||
          block.toString('latin1', 8, 12) !== (encryptMetadata ? 'Tadb' : 'Fadb'))
        throw new PdfAuthenticationError('R7 /Perms verification failed');
    }
  }

  const decryptObject = (obj: PdfObject, num: number, gen: number): PdfObject => {
    if (isString(obj)) return { kind: 'string', bytes: decryptObjectBytes(stringCipher, fileKey, obj.bytes, num, gen) };
    if (isArray(obj)) { for (let i = 0; i < obj.length; i++) obj[i] = decryptObject(obj[i], num, gen); return obj; }
    if (isDict(obj)) {
      // A signature dict's /Contents is exempt (32000-1 7.6.2).
      const skip = isSignatureDict(obj) ? 'Contents' : undefined;
      for (const [k, v] of obj) if (k !== skip) obj.set(k, decryptObject(v, num, gen));
      return obj;
    }
    if (isStream(obj)) {
      for (const [k, v] of obj.dict) obj.dict.set(k, decryptObject(v, num, gen));
      const own = streamCryptFilter(obj.dict, resolve);
      const fallback = asName(obj.dict.get('Type')) === 'EmbeddedFile' ? embeddedCipher : streamCipher;
      let cipher = own === undefined ? fallback : cipherFor(own);
      // V6 verifies the exemption against /Perms. Older files may contain
      // encrypted unmarked XMP despite the flag (hch6).
      if (own === undefined && V >= 4 && !encryptMetadata && isMetadataStream(obj.dict)
        && (V === 6 || readsAsXmp(obj))) cipher = 'identity';
      return decryptStream(obj, cipher, fileKey, num, gen);
    }
    return obj;
  };

  return { authentication, decryptObject, keys: { fileKey, streamCipher, stringCipher, readOnly: V === 6 } };
}

/** Algorithm 2.B: the R6 hardened hash. `udata` is empty for the user-key path
 *  and the 48-byte /U for the owner-key path. */
export function hash2B(password: Uint8Array, salt: Uint8Array, udata: Uint8Array): Uint8Array {
  let K = sha256(concat(password, salt, udata));
  for (let round = 0; ; round++) {
    const block = concat(password, K, udata);
    const K1 = new Uint8Array(block.length * 64);
    for (let i = 0; i < 64; i++) K1.set(block, i * block.length);
    const E = aesCbc128Encrypt(K.subarray(0, 16), K.subarray(16, 32), K1);
    let mod = 0; for (let i = 0; i < 16; i++) mod += E[i]; mod %= 3;
    K = mod === 0 ? sha256(E) : mod === 1 ? sha384(E) : sha512(E);
    if (round >= 63 && E[E.length - 1] <= round - 32) break;
  }
  return K.subarray(0, 32);
}

/** Cryptographically strong random bytes. */
export function randomBytes(n: number): Uint8Array {
  return new Uint8Array(nodeRandomBytes(n));
}

/** AES-CBC encrypt: a random 16-byte IV is prepended; PKCS#7 padding. Key length
 *  (16 or 32) selects AES-128 vs AES-256. Inverse of aesCbcDecrypt. */
export function aesCbcEncrypt(key: Uint8Array, data: Uint8Array): Uint8Array {
  const iv = randomBytes(16);
  const algo = key.length === 32 ? 'aes-256-cbc' : 'aes-128-cbc';
  const c = createCipheriv(algo, key, iv);
  c.setAutoPadding(true);
  const body = new Uint8Array(Buffer.concat([c.update(Buffer.from(data)), c.final()]));
  return concat(iv, body);
}

/** AES-CBC encrypt with an explicit IV and NO padding (for /UE, /OE). */
export function aesCbcEncryptNoPad(key: Uint8Array, iv: Uint8Array, data: Uint8Array): Uint8Array {
  const algo = key.length === 32 ? 'aes-256-cbc' : 'aes-128-cbc';
  const c = createCipheriv(algo, key, iv);
  c.setAutoPadding(false);
  return new Uint8Array(Buffer.concat([c.update(Buffer.from(data)), c.final()]));
}

/** AES-256-ECB encrypt, no padding, no IV (for the 16-byte /Perms block). */
export function aes256EcbEncrypt(key: Uint8Array, data: Uint8Array): Uint8Array {
  const c = createCipheriv('aes-256-ecb', key, null);
  c.setAutoPadding(false);
  return new Uint8Array(Buffer.concat([c.update(Buffer.from(data)), c.final()]));
}

/** Algorithm 2.A: R7 uses R6's hardened hash for both validation and key
 * recovery. Only R5 uses plain SHA-256. */
function fileKeyAes256(pw: Uint8Array, encrypt: PdfDict, resolve: Resolve, R: number): {
  fileKey: Uint8Array; authentication: PasswordAuthentication;
} {
  const U = asBytes(resolve(encrypt.get('U'))) ?? new Uint8Array(0);
  const UE = asBytes(resolve(encrypt.get('UE'))) ?? new Uint8Array(0);
  const O = asBytes(resolve(encrypt.get('O'))) ?? new Uint8Array(0);
  const OE = asBytes(resolve(encrypt.get('OE'))) ?? new Uint8Array(0);
  if (R === 7) {
    if (U.length !== 48 || O.length !== 48 || UE.length !== 32 || OE.length !== 32)
      throw new PdfAuthenticationError('invalid R7 credential lengths');
    pw = pw.subarray(0, 127);
  }
  const hash = (salt: Uint8Array, extra: Uint8Array, password = pw) =>
    R === 5 ? sha256(concat(password, salt, extra)) : hash2B(password, salt, extra);
  const empty = new Uint8Array(0);
  const eq = (a: Uint8Array, b: Uint8Array, n: number) => { for (let i = 0; i < n; i++) if (a[i] !== b[i]) return false; return true; };

  // user path: salts in U[32..40] (validation), U[40..48] (key)
  const hashU = hash(U.subarray(32, 40), empty);
  if (eq(hashU, U, 32)) {
    const ik = hash(U.subarray(40, 48), empty);
    return { fileKey: aesCbcDecryptNoPad(ik, new Uint8Array(16), UE),
      authentication: { role: 'user', emptyUserPassword: pw.length === 0 } };
  }
  // owner path: salts in O, udata = U[0..48]
  const u48 = U.subarray(0, 48);
  const hashO = hash(O.subarray(32, 40), u48);
  if (eq(hashO, O, 32)) {
    const ik = hash(O.subarray(40, 48), u48);
    const fileKey = aesCbcDecryptNoPad(ik, new Uint8Array(16), OE);
    // Unlike R2–R4, the owner path recovers only the file key. Check the
    // empty user validation hash after success, unless it already failed above.
    const emptyUserPassword = pw.length !== 0 && eq(hash(U.subarray(32, 40), empty, empty), U, 32);
    return { fileKey, authentication: { role: 'owner', emptyUserPassword } };
  }
  throw new InvalidPasswordError();
}
