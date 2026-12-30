# Encryption support on Open (standard security handler) — Design

> `9w91.2` extends Standard input through V6/R7 with authenticated AESV4 values.
> See the [authenticated input checks](../notes/2026-12-17-secure-input-trust-and-output.md#h2--authenticated-input).

Issue: `aspose-pdf-foss-for-ts-u91`
Date: 2026-06-10

> **Implementation update, 17 December 2026.** This design records the
> original reader. [Document.Authentication](../../../README.md#open-encrypted-pdfs)
> now reports the successful branch for R2–R7, PubSec recipients and
> unauthenticated opens. The [authentication tests](../../../test/authentication.test.ts)
> cover equal passwords, empty user passwords and owner logins.

## Goal

Issue `u91` replaced the blanket refusal of encrypted input. A successful
open exposes text and metadata through the normal accessors. The original
plaintext save default changed in the [preservation design](2026-09-03-preserve-encryption-on-save-design.md).
See the [current round trips](../notes/2026-12-16-protected-document-interoperability.md#password-protected-inputs).
The [encrypted redaction check](../notes/2026-12-16-redaction-coverage.md#password-protected-pages-with-a-freetext-comment)
also verifies authentication after a full rewrite. The [PKCS#12 tests](../notes/2026-12-16-protected-document-interoperability.md#pkcs12-fixtures)
exercise a separate bundle passphrase.

Cipher families in scope:

- **RC4** — V1/V2, R2/R3 (40–128-bit keys).
- **AES-128** — V4, R4, crypt-filter `AESV2`.
- **AES-256** — V5, R6 (and the deprecated R5), crypt-filter `AESV3`.

The empty-user-password case is the primary target, but an optional password is
wired through key derivation so a correct non-empty password also opens the file.

## Public API

Pass `{ password }` to `Document.Open(bytes, opts?)`,
`Document.OpenFile(path, opts?)` or `await Document.OpenAsync(bytes, opts?)`.
Omission tries the empty password. A failed password check throws
`InvalidPasswordError` or rejects the asynchronous call with that error.
The [current options](../../../src/document.ts) also accept load limits
and a separate `recipient` credential for supported PubSec documents.
The reader encodes passwords as UTF-8. It does not apply SASLprep.
Check [the authentication result](../../../README.md#open-encrypted-pdfs)
to distinguish a user login from an owner login.

## Architecture

### Where decryption hooks in — inline in `parseEntry` (Option A)

`Document.Open` already lazily materializes each xref entry through a local
`parseEntry(num)` closure that knows the object number and (for `offset`
entries) the generation. Decryption is performed there, as each **top-level
`offset` object** is first materialized:

1. Parse the indirect object as today.
2. If a `Decryptor` is present, replace the object with
   `decryptor.decryptObject(value, num, gen)` before storing it in `objects`.
3. Object-stream **containers** are `offset` objects, so their raw bytes are
   decrypted in step 2 *before* `decodeObjStm` runs — the correct layering
   (encryption is the outermost wrapper, applied after compression).

Objects sourced from object streams (`compressed` entries) are **not** decrypted:
per spec, strings/streams inside an object stream are not individually
encrypted because the container was encrypted as a whole.

Rejected alternative (Option B): a post-parse pass over the `objects` map. It
would require separately recovering each object's generation and tagging which
objects came from object streams to avoid double-decryption — more plumbing, no
benefit.

### New module: `src/crypto.ts`

Self-contained. Exposes a `Decryptor` plus the building blocks. No new runtime
dependencies — Node's `crypto` for AES/MD5/SHA-2, hand-rolled RC4.

```ts
export interface Decryptor {
  decryptString(bytes: Uint8Array, num: number, gen: number): Uint8Array
  decryptStream(bytes: Uint8Array, num: number, gen: number): Uint8Array
  /** Walk obj, decrypting nested strings and (for streams) raw; returns the
   *  object to store. Strings are immutable so replaced in their parent
   *  container; a stream is returned as a new object with decrypted raw. */
  decryptObject(obj: PdfObject, num: number, gen: number): PdfObject
}

/** Build from the resolved /Encrypt dict, the trailer /ID, and a password.
 *  Returns undefined for /Identity-only (nothing to do). Throws on unsupported
 *  handler. Throws on password mismatch. */
export function buildDecryptor(
  encrypt: PdfDict, id: Uint8Array | undefined, password: string,
  resolve: (o: PdfObject | undefined) => PdfObject,
): Decryptor
```

Internal pieces:

- **RC4** — `rc4(key, data)` keystream KSA/PRGA, ~15 lines.
- **AES-CBC** — `aesCbcDecrypt(key, data)`: IV = first 16 bytes of `data`,
  remainder decrypted with `crypto.createDecipheriv('aes-128-cbc'|'aes-256-cbc')`,
  PKCS#7 padding stripped (`setAutoPadding(true)`). Empty/short ciphertext → `[]`.
- **File key derivation**
  - *Algorithm 2* (R2–R4): MD5 of `pad(password) + O[0..32] + P(4 bytes LE) +
    ID[0] + (R≥4 && !EncryptMetadata ? 0xFFFFFFFF : nothing)`; if R≥3, 50 extra
    MD5 rounds over the first `n` bytes. Key length `n = Length/8` (default 5).
  - *Algorithm 2.A/2.B* (R5/R6): validate password against `/U`
    (`hash(password + U.validationSalt) == U[0..32]`), then derive the
    intermediate key `hash(password + U.keySalt)` and AES-256-CBC-decrypt `/UE`
    (IV=0, no padding) to recover the 32-byte file key. R6 uses the hardened
    hash (Algorithm 2.B: iterative SHA-256/384/512 with AES-128-CBC rounds);
    R5 uses plain SHA-256.
  - Owner-password path (Algorithm 2 step using `/O`, and R6 `/OE`) is supported
    so a supplied owner password also opens the file.
- **Per-object key**
  - V≤4 (Algorithm 1): `MD5(fileKey + num_lo3 + gen_lo2 + (AES ? 'sAlT' : ''))`,
    truncated to `min(n + 5, 16)` bytes.
  - V5: the file key is used directly (no per-object salting).
- **Crypt-filter resolution** (V4/V5): `/StmF` and `/StrF` name entries in `/CF`;
  each entry's `/CFM` selects the cipher (`V2`→RC4, `AESV2`→AES-128,
  `AESV3`→AES-256, `Identity`→passthrough). Default filter is `/Identity` when
  unnamed. For V<4 the cipher is RC4 with `/Length`.

### What gets decrypted / what is exempt

The [current reader](../../../src/crypto.ts) handles strings in nested
dictionaries and arrays, including a stream's dictionary. An explicit
stream crypt filter takes precedence over the default. Embedded files
can have a different default from page streams. File-backed payloads
can be read on demand. Check metadata separately when `EncryptMetadata`
is false.

Exemptions include the following.

- The `/Contents` value of a signature dictionary.
- The `/Encrypt` dict and all its strings (`/O`, `/U`, `/OE`, `/UE`, `/Perms`).
- The trailer `/ID`.
- The cross-reference stream (its data is never encrypted).
- Every object materialized from an object stream.

### Save behavior

On supported RC4, AESV2 and AESV3 inputs, `Save()` retains the encryption
settings used to open the document. For an unsigned input, request
`Save({ incremental: false, encrypt: false })` for a plaintext copy or
supply new [encryption options](../../../README.md#write-encrypted-output)
for a replacement password. [AESV4 input](../../../README.md#rewrite-an-aesv4-input)
requires one of these explicit rewrites.

`Authentication` describes the successful open. Saving does not
reclassify that handle. [Reopen an edited comment](../notes/2026-12-16-protected-document-interoperability.md#reopen-an-edited-comment)
with the user password after an owner-authenticated save. Compare the
role, permission flags, title and popup state with the plaintext copy.

## Error handling

| Condition | Result |
|---|---|
| Unsupported security handler, revision or crypt filter | `UnsupportedFeatureError` |
| Required password missing or incorrect | `InvalidPasswordError` |
| Invalid or missing AESV4 authentication tag | `PdfParseError` |

## Testing

A PDF **encryptor** added to `test/helpers/` (mirrors `build-pdf.ts`): given a
plaintext object set, derives the file key and per-object keys and produces an
encrypted PDF with a chosen V/R/cipher and password. Tests then assert
`Document.Open` recovers the original strings/streams.

Coverage:

- RC4 (R3, 128-bit), AES-128 (V4/R4), AES-256 (V5/R6) — empty user password.
- A multi-page document containing an **object stream** (verifies container is
  decrypted once and contained objects are not double-decrypted).
- Non-empty user password (correct password opens).
- Wrong password throws `InvalidPasswordError`.
- AES-128 with `EncryptMetadata: false` still exposes the metadata.
- [Open and save tests](../../../test/encryption.test.ts) verify both
  preservation by default and explicit plaintext output.

**Breaking the encryptor⇄decryptor circularity** — pin primitives against
published vectors in a dedicated test:

- RC4 against the classic key/plaintext test vectors.
- MD5 / SHA-256 via Node `crypto` (trusted) — used as ground truth.
- The Algorithm-2 32-byte padding string matches the PDF spec's documented bytes.

## Outside the original reader scope

- [Encrypted output](2026-06-17-encrypted-save-design.md) and [PubSec](2026-07-07-pubsec-security-handler-design.md) shipped separately.
- SASLprep/`stringprep` normalization of R6 passwords.
- Revision 5-only edge readers beyond the deprecated-R5 path noted above.
