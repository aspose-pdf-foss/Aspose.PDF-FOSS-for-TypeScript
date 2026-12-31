# Secure input, trust and optimized output

Epic `9w91` delivered three capabilities. Two further tasks recorded
decisions to defer new APIs. The tests below cover both the shipped
behaviour and the limits of existing writers.

## Reproduce the checks

```sh
npm test -- test/linearize.test.ts test/linearize-compressed.test.ts test/control-save.test.ts test/aesv4.test.ts test/pubsec.test.ts test/host-trust.test.ts test/node-revocation.test.ts test/revocation-discovery.test.ts test/security-handler-qualification.test.ts test/encrypt-save.test.ts test/sign-seed.test.ts test/legacy-adobe-signatures.test.ts test/readme-api.test.ts test/package-metadata.test.ts
```

On 17 December 2026, 202 tests in 14 files passed on Node.js 24.16.0
with qpdf 12.3.2 on PATH. The independent qpdf test skips when the
executable is unavailable. The transport tests simulate network I/O.

## Object packing and hint streams

### Compare the four full saves

Run the [20-page example](../../../README.md#compare-classic-and-compressed-saves).
On 26 December 2026 with Node.js 24.16.0, all four outputs reopened with
`Sheet 20` on the last page and passed `qpdf --check` (12.3.2). Both
linearized outputs also passed `qpdf --check-linearization` and the
built-in verifier. Sizes depend on the input and the encoder.

| `linearized` | `compressed` | Bytes | Cross-reference sections | Type 2 rows | Object streams | Primary hint |
|---|---|---:|---|---:|---:|---|
| Off | Off | 8,363 | One table | 0 | 0 | None |
| Off | On | 3,158 | One Flate stream | 42 | 1 | None |
| On | Off | 8,745 | Two tables | 0 | 0 | Flate |
| On | On | 9,771 | Two unfiltered streams | 20 | 20 | Flate |

Use [`readXref`](../../../src/xref.ts) on each output. Count entries
with `type === 'compressed'` and count distinct `streamObj` values separately.
The [ordinary writer](../../../src/serializer.ts) packs the catalog,
page tree, 20 pages and 20 fonts together. The [linearized writer](../../../src/linearize.ts)
keeps the catalog and page dictionaries directly accessible. Each
page has one private font to pack, so it pays for a whole container.
The fixed-width rows in the two unfiltered cross-reference streams
can be backfilled without changing their length.

### Inspect the streams

For `9vv`, inspect the ordinary saves in the
[serializer tests](../../../test/serializer-compressed.test.ts). The default has
an `xref` table. With `compressed: true`, the writer deflates the
`/ObjStm` and `/XRef` streams. A type 1 row points to a file offset.
A type 2 row names the container and the zero-based index of a member.
Reopen the output and compare the page boxes and the raw page content
stream. Packing dictionaries alone should leave that stream unchanged.

For `9g8`, set `linearized: true` and repeat with both values of
`compressed`. Read the hint dictionary at the first offset in `/H`.
A search for `/FlateDecode` anywhere in the file can find an unrelated
stream. These [fixtures](../../../test/helpers/build-linear-fixtures.ts)
gave the following results on 26 December. All six files reopened,
returned `{ linearized: true, errors: [] }` and passed both qpdf checks below.

| Fixture | Classic tables, hint encoding | Cross-reference streams, hint encoding |
|---|---|---|
| `multiPageDoc(8)` | Flate | Flate |
| `sharedResourceDoc(3)` | Raw | Raw |
| `packedSectionsDoc()` | Raw | Flate |

The [writer](../../../src/linearize.ts) tries compression on the initial
hint data. It selects Flate when the deflated length plus 24 bytes is
less than the raw length. Packing can change the tables themselves,
as the last row illustrates. The probe uses placeholder offsets.
The writer reserves enough bytes for both passes and zero-pads shorter
Flate data. The final payload can therefore exceed the probe length.

Keep three measurements separate. For `multiPageDoc(8)` with classic
tables the complete hint object spanned 129 bytes (`/H[1]`), the encoded
payload occupied 52 bytes (`/Length`), and the shared-object table began
at byte 42 **after inflation** (`/S`). The [verifier tests](../../../test/linearize-serialize.test.ts)
also damage hint bytes. Check the [first shared offset](2026-12-24-fast-web-view.md#check-the-first-shared-object-offset)
independently when two later pages share a resource.

```sh
npm test -- test/serializer-compressed.test.ts test/linearize-serialize.test.ts test/linearize-compressed.test.ts
```

## H1 · Compressed Fast Web View

Start with [the classic and compressed measurements](2026-12-24-fast-web-view.md)
for `cu8`. The two examples show when packing can increase file size
and how to distinguish a header match from a valid layout.

Run the [save example](../../../README.md#save-a-compressed-pdf-for-fast-web-view)
on an unsigned plaintext PDF. Check the resulting file before reopening it.

```sh
qpdf --check report-web.pdf
qpdf --check-linearization report-web.pdf
```

Both commands passed on the three-page `packedSectionsDoc` example.
The [section tests](../../../test/linearize-compressed.test.ts) also read
page one and its font using only the prefix through `/E`. Page dictionaries
stay directly addressable. Page-private and shared objects are packed
within their sections, so shared hints count each physical container once.
Corrupting a type-2 cross-reference row exercises the difference between
header detection and [structural verification](../../../src/linearize.ts).

[Save controls](../../../test/control-save.test.ts) and
[layout tests](../../../test/linearize.test.ts) cover incompatible options.
Compressed linearization requires at least PDF 1.5 and rejects PDF/A-1. A
linearized rewrite of an encrypted input requires `encrypt: false`.
To keep password protection, omit `linearized` and choose a supported cipher.

Check the [marker value and page count](2026-12-24-fast-web-view.md#check-the-version-and-page-count)
independently in both layouts. Read qpdf's output even when it exits 0.

## H2 · Authenticated input

The two [iText fixtures](../../../test/fixtures/itext-aesv4/PROVENANCE.md)
isolate Standard V6/R7 string and stream authentication. One encrypts
XMP. The other has clear XMP, an empty user password and an encrypted
object stream. The [reader tests](../../../test/aesv4.test.ts) exercise
both credentials, explicit crypt filters and file-backed reads.

| Operation | Expected result |
| --- | --- |
| Open with the wrong password | `InvalidPasswordError` |
| Change an authenticated string or stream tag | `PdfParseError`, including during recovery |
| Preserve AESV4 or append a revision | `UnsupportedFeatureError` |
| [Replace the password](../../../README.md#rewrite-an-aesv4-input) | Reopen with the new password and verify page text and XMP. The former password fails. |

The password example preserved `GCM page` and `GCM title` after re-encryption.
Per-value checks do not establish a document-wide MAC or authenticate
plaintext XMP.

### Reopen a plaintext web copy

Run [`plaintextWebCopy`](../../../README.md#make-a-plaintext-web-copy) with
the two unsigned inputs in `test/fixtures/itext-aesv4/`. Repeat with
`compressed: false`, keeping `linearized: true`, `incremental: false` and
`encrypt: false`. On 30 December 2026, Node.js 24.16.0 produced these
sizes in bytes.

| Input | User password | Input `emptyUserPassword` | Classic tables | Packed sections |
|---|---|---|---:|---:|
| `encrypted-xmp.pdf` | `reader` | `false` | 4,988 | 5,060 |
| `clear-xmp.pdf` | Empty string | `true` | 5,029 | 5,101 |

Both inputs reported `Authentication.role === 'user'`. All four outputs
passed `verifyLinearization` and both qpdf 12.3.2 checks above. Each opened
without credentials as PDF 2.0 with role `none`, text `GCM page` and title
`GCM title`. The inputs differ in layout as well as XMP handling.
Compare sizes within a row to isolate the effect of packing.

As a separate check, pass the original bytes and user password to
[`changePassword`](../../../README.md#rewrite-an-aesv4-input) with a new,
nonempty password. Both results opened as `user` with that password,
retained the same text and title and rejected the old user credential.

## H3 Trust and discovery

The [host tests](../../../test/host-trust.test.ts) use the same
[OpenSSL-signed PDF](../../../test/fixtures/legacy-adobe-signatures/PROVENANCE.md)
at a fixed evaluation time. The [four historical fixtures](2026-12-19-historical-adobe-signatures.md)
cover the two Adobe subfilters and separate the PDF digest from the CMS
signer digest. Read `cms-attributes.pdf` and `root.der` from
`test/fixtures/legacy-adobe-signatures/`. Set `at` to
`new Date('2027-01-01T00:00:00Z')`. Start with
`doc.VerifySignatures({ at })` and use the README's
[`checkTrust`](../../../README.md#use-host-trust) for the other three rows.
Pass the DER bytes as a single array element. On 30 December, all three
provider calls reproduced the table with `revocation: 'unchecked'`.
[Compare certificate paths and revocation rows](2026-12-19-historical-adobe-signatures.md#compare-the-field-and-the-report)
when switching from the CMS example to either RSA fixture.

| Roots supplied | `chain` | `trustSource` |
| --- | --- | --- |
| No provider or anchors | `unchecked` | absent |
| Empty host store | `untrusted` | absent |
| Fixture root from the host | `trusted` | `host` |
| Matching configured root, with or without the host root | `trusted` | `configured` |

[Host trust](../../../README.md#use-host-trust) alone leaves revocation
discovery off. The [Node adapter tests](../../../test/node-revocation.test.ts)
check origin restrictions, DNS answers and the connection address.
[Discovery tests](../../../test/revocation-discovery.test.ts) exercise
request limits and evidence verification. For a live deployment, the
[discovery options](../../../README.md#discover-revocation-endpoints)
control which responders may receive requests. The example origin is
a placeholder.

## H4 and H5 · Deferred work

- [Custom handler qualification](2026-12-15-custom-security-handler-qualification.md)
  requires a partner format, a per-operation handler and an interoperability
  fixture. [Dispatch tests](../../../test/security-handler-qualification.test.ts)
  check that an unknown handler cannot fall through to a PubSec callback.
- [Legacy writer requirements](2026-12-15-legacy-write-requirements.md)
  require a named consumer, a pinned format and an interoperability test.
  [Encryption tests](../../../test/encrypt-save.test.ts) distinguish
  preservation of RC4-40 from new RC4-128 output. [Seed tests](../../../test/sign-seed.test.ts)
  protect the default detached SHA-256 signature. The two
  [historical Adobe forms](../../../README.md#verify-historical-adobe-signatures)
  remain verification-only.
