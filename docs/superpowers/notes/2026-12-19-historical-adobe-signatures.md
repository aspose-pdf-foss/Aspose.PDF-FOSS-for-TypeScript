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
documents how OpenSSL produced the four signed PDFs. Use each file in
place of `archive.pdf` in the example and the adjacent `root.der` as the
test anchor. The fixed date of 1 January 2027 UTC falls inside all the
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
