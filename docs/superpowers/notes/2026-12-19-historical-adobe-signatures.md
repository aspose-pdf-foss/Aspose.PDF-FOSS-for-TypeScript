# Verify historical Adobe signatures

Epic `m8ye` shipped in `84a29f58` under `m8ye.1`. The two historical
Adobe subfilters are verification-only. Use the [public example](../../../README.md#verify-historical-adobe-signatures)
to inspect an archive and the [signature evidence guide](2026-12-17-signature-evidence-and-edits.md)
to review edits, trust and revocation.

## Run locally

```sh
npm test -- test/legacy-adobe-signatures.test.ts test/legacy-x509.test.ts test/legacy-cms.test.ts test/legacy-signed-revision.test.ts test/sign-seed.test.ts test/host-trust.test.ts
```

The [fixture record](../../../test/fixtures/legacy-adobe-signatures/PROVENANCE.md)
documents how OpenSSL produced the four signed PDFs. Pass the original
bytes, the adjacent `root.der` and `new Date('2027-01-01T00:00:00Z')`
to `verifyAdobeArchive`. This date falls inside all the
fixture certificates' validity periods. The tests need no live services.

| Fixture | Signer evidence | What to check |
|---|---|---|
| `rsa-cert-string.pdf` | `adbe.x509.rsa_sha1` with a single DER certificate | The root issued the signer certificate directly. |
| `rsa-cert-array.pdf` | `adbe.x509.rsa_sha1` with a signer and intermediate | The first certificate supplies the signer. The intermediate can complete the path. |
| `cms-attributes.pdf` | `adbe.pkcs7.sha1` with signed attributes | The CMS signer uses SHA-256 while the digest of the PDF ranges remains SHA-1. |
| `cms-no-attributes.pdf` | `adbe.pkcs7.sha1` without signed attributes | The signature covers the encapsulated 20-byte digest directly. |

For all four originals, expect `Archive approval`, `digestAlgorithm: 'sha1'`,
valid `integrity` and `signature`, `chain: 'trusted'`, `revocation: 'unchecked'`,
`coversWholeFile: true`, no structural findings and no `padesLevel`.
The [public verification tests](../../../test/legacy-adobe-signatures.test.ts)
also compare a missing anchor (`unchecked`) with an unrelated root
(`untrusted`). Both leave the integrity and signature verdicts valid.
See [host root selection](2026-12-17-secure-input-trust-and-output.md#h3-trust-and-discovery)
for the precedence of configured roots.

## Compare the field and the report

Read `doc.Signatures[0]` on each opened fixture. Its `isSigned` flag
records the presence of a signature value. For the verdicts, use
`await doc.VerifySignatures({ trustAnchors: [root], at })`. The last
two columns below count certificates and status rows, respectively.

| File | Field `certificates` count | Field `cmsLength` in bytes | Report `certificatePath` | Report `revocationChecks` |
|---|---:|---:|---:|---:|
| `rsa-cert-string.pdf` | 1 | Absent | 2 | 1 |
| `rsa-cert-array.pdf` | 2 | Absent | 3 | 2 |
| `cms-attributes.pdf` | Absent | 2,147 | 3 | 2 |
| `cms-no-attributes.pdf` | Absent | 2,032 | 3 | 2 |

The path starts with the signer and ends at the configured test root.
`trustSource` is `'configured'`. The root has no revocation row.
All rows were `'unchecked'` in this run with no revocation material.
Omitting the anchor and host provider left the path and trust source
absent, with one unchecked signer row. Use [the trust tests](../../../test/legacy-adobe-signatures.test.ts)
to compare an unrelated root and inspect the issuer passed to the callback.

## Track metadata and rotation

This check connects `m8ye.1` to `msdn.5`. Run [`recordArchiveReview`](../../../README.md#check-an-archive-after-an-append)
on each original with the anchor and time above. Pass its `pdf` result
to [`turnFirstPage`](../../../README.md#save-an-incremental-revision).
Reopen the output of each operation. Compare each input with the
same-length prefix of its output.

| Fixture | Signed bytes | After metadata | After rotation |
|---|---:|---:|---:|
| `rsa-cert-string.pdf` | 8,720 | 8,874 | 9,134 |
| `rsa-cert-array.pdf` | 10,346 | 10,502 | 10,764 |
| `cms-attributes.pdf` | 7,101 | 7,255 | 7,515 |
| `cms-no-attributes.pdf` | 7,101 | 7,255 | 7,515 |

On these files the end of the signature's `byteRange`, computed as
`range[2] + range[3]`, matches the original length. Each final
`Revisions` list contains the three lengths in its row. Unedited
default saves preserve the exact input. After the first append,
`GetMetadata().custom.ArchiveStatus` reads `'Reviewed'` and object 8
appears as `'added'`. After the second, the first page reads 90° and
the change list reports object 3 as `'modified'` and 8 as `'added'`.

On both outputs, integrity and signature remained valid, the chain
was trusted at the test date and `coversWholeFile` was false. There
were no structural findings. Both permission fields were `'n/a'`.
For an example with an evaluated policy, [check a certified form](../../../README.md#check-a-form-edit-after-saving).

For a second control, use `cms-attributes.pdf` and call `ClearMetadata()`
after the first append in place of rotation. Both incremental `Save` and
`SaveAsync` produced a 7,330-byte file with empty custom metadata.
Object 8 was still listed as added since signing. The current trailer
no longer referenced it. Inspect the current values separately from
the [retained history](2026-12-18-incremental-save.md#compare-saved-objects).

## Interpret changed files

- For a change within signed page text, the [RSA reader](../../../src/legacyx509.ts)
  checks the signed ranges directly. Expect `tampered` and `invalid`.
  The [CMS reader](../../../src/legacycms.ts) checks the embedded digest
  separately from the PDF ranges. Expect `tampered` and `valid` when
  only the PDF text changed. The [report](../../../src/sigverify.ts)
  exposes both results.
- For an appended metadata update, the [revision tests](../../../test/legacy-signed-revision.test.ts)
  verify the original signer, an unchanged signature, a nonempty
  `modifications` list and `coversWholeFile: false`. If the historical
  field cannot be bound to the claimed revision, check for
  `signature-dictionary-unbound` before relying on signer evidence.
- For new signatures, the [seed tests](../../../test/sign-seed.test.ts)
  keep detached CMS and SHA-256 for optional historical hints. A required
  legacy-only subfilter causes `Sign` to throw `SeedValueError` without
  changing the prepared document. See the [writer requirements](2026-12-15-legacy-write-requirements.md).

## Check a rejected annotation edit

Open `cms-attributes.pdf` afresh for each row and use the first
page's widget, `doc.Pages[0].Annotations[0]`. Catch the `TypeError`,
check that the stored value is unchanged and compare `doc.Save()`
with the input. Verify the reopened bytes with the settings above.

| Assignment | Saved bytes | `coversWholeFile` |
|---|---:|---|
| No assignment | 7,101 | `true` |
| `Flags = 1.2` | 7,101 | `true` |
| `Color = [2, 0, 0]` | 7,176 | `false` |
| `Rect = [0, 0, 12, NaN]` | 7,176 | `false` |
| `Opacity = NaN` | 7,176 | `false` |
| `Contents = 4` from untyped JavaScript | 7,176 | `false` |

The last four [setters](../../../src/annotation.ts) mark the document
modified before validating the value (`9czr`). A default save then
appends a revision despite the failed assignment. The two controls
preserved every input byte. Use the original file if abandoning the edit.

## Follow a review across two appends

Repeat with each original above. Open the PDF, keep the same trust
anchor and evaluation date, and add these items to its first page.

```ts
const page = doc.Pages[0];
const note = page.AddTextNote({ rect: [40, 80, 60, 100], contents: 'Verify' });
note.Name = 'proof';
page.AddText('Proof', 72, 100, { stampId: 'proof' });
page.AddLink({
  rect: [70, 80, 120, 100], action: { type: 'hide', targets: [note] },
});
```

Run `VerifySignatures` on the edited document, then on
`Document.Open(doc.Save())`. On the reopened page call
`RemoveContentStamps('proof')` and expect one removal. Save that
document with the defaults, reopen and verify again.

| Input to verification | `coversWholeFile` | `modifications` relative to the signed revision | Page state |
|---|---|---|---|
| Original with unsaved edits | `true` | Empty | The handles already reflect the review. Verification reads the original bytes. |
| First append | `false` | Changed object 3, added 8 through 13 | Widget, Text and Link in order, plus one text stamp with ID `proof`. |
| Second append | `false` | Changed object 3, added 8 through 13 | The same three annotations and Hide action remain. `GetContentStamps()` is empty. |

All four fixtures returned valid `integrity` and `signature`, a trusted
chain and no structural findings at each step. The object numbers
belong to these fixtures. The report compares each saved file with the
signed revision. Removing a placement from the current page leaves the
earlier append in the file. The original signature covers neither edit.
See [annotation names and placement IDs](../../../README.md#choose-between-annotations-and-content-stamps).

## Compare a rotation with a rewrite

Run the [public example](../../../README.md#verify-historical-adobe-signatures)
on each fixture with the same root and date throughout. Set
`doc.Pages[0].Rotate = 90` after the first verification. Check again in
memory, then make both outputs from that same document. Open each output
separately before calling `VerifySignatures`. Both files show the rotation.

| Bytes checked | `integrity` | `signature` | `chain` | `coversWholeFile` |
|---|---|---|---|---|
| Original, including after the unsaved edit | `valid` | `valid` | `trusted` | `true` |
| Reopened `doc.Save()` | `valid` | `valid` | `trusted` | `false` |
| Reopened `doc.Save({ incremental: false, balancePageTree: true })` | `tampered` | `invalid` | `unchecked` | `false` |

The append reports the changed page in `modifications`. A standalone
rewrite changes the position of the signature contents. On these files
the findings include `contents-gap-mismatch` and `signed-revision-unverified`.
This differs from changing only signed page text while leaving the
signature dictionary in place. In particular, the encapsulated signature
case in the preceding section assumes the verifier can bind that dictionary
to the signed revision.

Also try `doc.Save({ balancePageTree: true })` without forcing a rewrite.
All four inputs default to incremental saving and raise
`UnsupportedFeatureError`. Test [tree shape](2026-12-19-page-layout-and-output.md#balanced-page-trees)
on the unsigned 65-page sample instead.
