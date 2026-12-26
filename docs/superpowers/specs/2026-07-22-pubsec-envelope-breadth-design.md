# PubSec envelope breadth — design

**Issue:** aspose-pdf-foss-for-ts-8kb (Feature 3; F1 EC/Ed signing and F2 image
appearance were found already implemented and verified — see the issue notes).

**Date:** 2026-07-22

## Scope

Issue `8kb` covers three distinct operations. [Sign or certify](../../../README.md#sign-with-an-ec-or-ed25519-key-and-an-image)
with EC or Ed25519 credentials, optionally supply an image in a visible
signature widget, and [encrypt for certificate recipients](../../../README.md#encrypt-with-certificate-based-public-key-encryption).
The first two use the [signing API](2026-06-23-digital-signatures-design.md).
This document describes the third.

## Principle

A file can address both RSA and EC certificates. Each recipient either
inherits the document permissions or supplies a complete replacement
set. Unspecified flags in a replacement default to allowed. Group by
the effective permissions, independently of certificate type. Use
distinct issuer and serial pairs to identify recipients.
The [mixed RSA and EC check](../notes/2026-12-16-protected-document-interoperability.md#check-certificate-recipients)
compares one shared envelope with two permission groups under both
RSA transport settings.

## 1. API surface (`encrypt.ts`)

The [public options](../../../src/encrypt.ts) apply to the entire
document or to one recipient.

```ts
interface PubSecRecipientCert {
  certificate: string | Uint8Array;
  permissions?: Permissions;   // complete replacement when supplied
}
interface PubSecEncryptOptions {
  recipients: PubSecRecipientCert[];
  permissions?: Permissions;   // default group for recipients without their own
  keyWrap?: 'pkcs1' | 'oaep';  // RSA only, default 'pkcs1'
  oaepHash?: 'sha1' | 'sha256';// default 'sha256' for OAEP
  algorithm?: 'aes256' | 'aes128' | 'rc4';
  encryptMetadata?: boolean;
}
```

- The writer creates one CMS envelope per distinct permission set.
  Recipients inheriting the same defaults share one envelope.
- **EC vs RSA is auto-detected** from each recipient certificate's public-key
  type; no flag. `keyWrap` / `oaepHash` apply to RSA recipients only (ECDH-ES
  ignores them).
- Grouping is by the resolved permission set (`recipient.permissions ??
  opts.permissions ?? default`). Group order is the order of first appearance in
  `recipients`, which fixes the `/Recipients` array order (load-bearing for the
  file-key hash — see §3).

## 2. Write path (`cms.ts`, `pubsec.ts`)

- **One shared 20-byte seed** for the whole document (§7.6.4.2), generated in
  `pubsec.ts` (`buildPubSecEncryptor`).
- Per permission group:
  - payload = `seed ‖ P_group` (24 bytes) — unchanged shape.
  - fresh 16-byte CEK + IV; AES-128-CBC content-encrypt the payload (unchanged).
  - one `EnvelopedData` whose `recipientInfos` (`SET OF` CHOICE) holds one entry
    per recipient in the group. RSA and EC recipients may coexist in one group.
- Per recipient:
  - **RSA → `KeyTransRecipientInfo`** (version 0): `rid` = issuerAndSerial;
    `keyEncryptionAlgorithm` = `rsaEncryption` + NULL (pkcs1) **or** `rsaesOaep`
    + OAEP params (oaep); `encryptedKey` = `publicEncrypt(pub, CEK)` with the
    matching padding. This is the current path for pkcs1.
  - **EC → `KeyAgreeRecipientInfo`** (version 3), **one per EC recipient** with
    its own ephemeral key (avoids curve-grouping). Fixed writer choice:
    `dhSinglePass-stdDH-sha256kdf-scheme` + `aes128-wrap` (16-byte KEK), matching
    the 16-byte AES-128 CEK; larger KDF hashes / wrap sizes are accepted on
    **read** (dispatched by the parsed OID) but not emitted.
    - ephemeral EC keypair on the recipient's curve;
      `Z = crypto.diffieHellman({ privateKey: ephem, publicKey: recipientPub })`.
    - `KEK = X9.63-KDF(Z, 16, ECC-CMS-SharedInfo)` with SHA-256 (§4).
    - `encryptedKey = AES-KeyWrap(KEK, CEK)` via `crypto.createCipheriv('aes128-wrap', KEK, defaultIV)`.
    - `originator [0]` = `originatorKey [1]` = the ephemeral public key. The
      node SPKI export (`SEQUENCE { algorithm, subjectPublicKey BIT STRING }`) is
      structurally identical to CMS `OriginatorPublicKey`, so it is reused
      directly (re-tagged `[1]`).
    - `keyEncryptionAlgorithm` = `dhSinglePass-stdDH-sha256kdf-scheme` whose
      parameter is the key-wrap `AlgorithmIdentifier` (`aesNNN-wrap`).
    - `recipientEncryptedKeys` = one `RecipientEncryptedKey { rid, encryptedKey }`.
- `/Recipients` = array of every group blob, in group order.
- **File key = HASH(seed ‖ concat(all group blobs) ‖ [0xFFFFFFFF when metadata
  not encrypted])**, truncated to key length. HASH is SHA-1 for V4, SHA-256 for
  V5/AESV3. This matches the existing reader, which already hashes every blob.

## 3. Read path (`cms.ts` `openEnvelopedData`, `pubsec.ts`)

`buildPubSecDecryptor` already: collects **every** `/Recipients` blob, tries each
until one opens with the caller's key, derives the file key from the opened
payload's seed + **all** blobs, and surfaces that payload's permission bytes. So
per-recipient permissions and the multi-blob file-key hash already work on read.

The reader selects the addressed entry by issuer and serial.
RSA recipients use PKCS#1 v1.5 or OAEP. EC recipients use ECDH-ES.
The writer uses AES-128-CBC for the envelope, independently of the PDF
cipher. The reader also accepts AES-256-CBC envelopes.

For local credentials, use `Document.Open` with a matching private
key and certificate or a PKCS#12 bundle. For [external RSA providers](../../../README.md#open-a-pubsec-pdf-with-an-external-key),
use `Open` with a synchronous callback or `OpenAsync` with an
asynchronous one. The caller decides how to enforce `doc.Permissions`.

## 4. New primitives / OIDs

- **`cmskdf.ts`** (new, small, isolated): the X9.63 / ANSI-X9.63 concat KDF —
  `K = Hash(Z ‖ counter32-BE ‖ sharedInfo)` repeated (counter from 1) until
  `keyLen` bytes — and the `ECC-CMS-SharedInfo` builder (RFC 5753 §7.2):
  `SEQUENCE { keyInfo AlgorithmIdentifier, [0] entityUInfo OPTIONAL,
  [2] suppPubInfo }` where `suppPubInfo` = key length in **bits** as a 4-byte
  big-endian OCTET STRING and `keyInfo` = the key-wrap algorithm id. Kept out of
  `cms.ts` for isolation and independent testing.
- **`asn1.ts` OID additions:** `rsaesOaep` 1.2.840.113549.1.1.7, `mgf1`
  1.2.840.113549.1.1.8, `dhSinglePass-stdDH-sha{256,384,512}kdf-scheme`
  1.3.132.1.11.{1,2,3}, `aes{128,192,256}-wrap` 2.16.840.1.101.3.4.1.{5,25,45}.

## 5. Node primitives (verified available)

- `crypto.diffieHellman({ privateKey, publicKey })` → shared secret `Z`.
- `crypto.createCipheriv('aes{128,192,256}-wrap', KEK, iv)` / `createDecipheriv`
  for RFC 3394 AES Key Wrap (default IV `A6A6A6A6A6A6A6A6`).
- `crypto.publicEncrypt` / `privateDecrypt` with `RSA_PKCS1_OAEP_PADDING` +
  `oaepHash`.
- EC public-key SPKI export reused directly as `OriginatorPublicKey`.

## 6. Testing (TDD; hermetic builders in `test/helpers/`)

- **Unit (`cms.test.ts`)**: OAEP `KeyTransRecipientInfo` round-trip; ECDH-ES
  `KeyAgreeRecipientInfo` round-trip (P-256 and P-384); mixed RSA + EC recipients
  in one envelope both recover the same content; a non-recipient key returns
  `undefined`.
- **Integration (`pubsec.test.ts`)**: a document with two permission groups —
  each recipient opens it and recovers **its own** permissions and a working file
  key; an OAEP-wrapped document; an EC-recipient document. Reuse the
  `build-signer.ts` EC/RSA credential builders.
- Check [foreign CMS envelopes](../../../test/pubsec-openssl.test.ts)
  and the [Go fixtures](../../../test/fixtures/pubsec-go/PROVENANCE.md) independently
  of local round trips. Use [the mixed recipient checks](../notes/2026-12-16-protected-document-interoperability.md#check-certificate-recipients)
  for role and permission outcomes.

## Out of scope

- KDF schemes other than `dhSinglePass-stdDH-*kdf` (e.g. cofactor DH,
  `dhSinglePass-cofactorDH`).
- `RecipientKeyIdentifier` rid form (only `issuerAndSerialNumber` is emitted and
  matched, consistent with the current KeyTrans path).
- Password + certificate mixed recipient lists in one document.

## README

[Choose certificate recipients](../../../README.md#encrypt-with-certificate-based-public-key-encryption)
and compare [opening and signing an existing protected file](../../../README.md#sign-an-existing-protected-pdf).
