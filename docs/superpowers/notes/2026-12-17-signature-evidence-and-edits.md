# Signature evidence and controlled security edits

Epic `lpfg` closed on 17 December 2026 at `b91b7978`. The
[review workflow](../../../README.md#review-signature-evidence-before-editing)
shows how to inspect a signed file, preview an edit and compare the saved
result with the original. The examples use local evidence. No live
revocation endpoint or external signing service is required for these tests.
For host roots and network controls, see the [trust and discovery checks](2026-12-17-secure-input-trust-and-output.md#h3-trust-and-discovery).
For archived PDFs, compare [historical signature results](2026-12-19-historical-adobe-signatures.md#interpret-changed-files)
after a signed-page edit and [after appending metadata and rotation](2026-12-19-historical-adobe-signatures.md#track-metadata-and-rotation).
For a standalone RFC 3161 token, [check the timestamped revision](2026-12-19-document-timestamps-and-fields.md#check-the-stored-revision)
and read the approval or certification signature's PAdES level separately.

## Signer and visible widget

For the [complete signing and verification checks](2026-12-23-signing-and-verification.md),
compare the signed revisions before changing appearance or trust inputs.

For `8kb`, run [the signed proof](../../../README.md#sign-with-an-ec-or-ed25519-key-and-an-image)
with test credentials from [`buildSigner`](../../../test/helpers/build-signer.ts)
for `type: 'ec'` (P-256) and `type: 'ed25519'`. Pass the certificate
and private key as `{ certificate, privateKey }`. Use a fresh document
for each approval and certification. Reopen each result before checking
`VerifySignatures()`.

All four cases should report `integrity: 'valid'`, `signature: 'valid'`
and `coversWholeFile: true`. Without a trust policy, `chain` remains
`'unchecked'`. The [CMS tests](../../../test/cms.test.ts) check the
signing algorithm separately from the reported PDF digest.

Use the [appearance tests](../../../test/sign-appearance.test.ts) to
inspect the first page's widget. Check `/Rect`, the image resource in
`/AP /N` and its `Do` operator. With no text override, expect a signer
block beside the image. Repeat with `text: ''` for image-only placement.

For a reproducible layout check, pass [the 24-bit BMP](../../../test/fixtures/bmp/gdi-24bpp.bmp)
and [the Deflate TIFF](../../../test/fixtures/tiff/libtiff-deflate-pred.tif)
to `signProof` separately. Both have a 5∶3 aspect ratio. In the 260 × 80
widget, the following matrices precede `/Im0 Do` in local coordinates.

| `appearance.text` | Image matrix | Text check |
|---|---|---|
| Omitted | `100 0 0 60 4 10 cm` | Find the generated block and resolve `/Helv` in the Form's own resources. |
| `''` | `120 0 0 72 70 4 cm` | Check that the image is centred with no text draw. |

Both images gave these placements with either key and either signature
kind. All 16 reopened files had the four verification results above.
The [widget builder](../../../src/sigappearance.ts) calls the shared
[image loader](../../../src/imageembed.ts) with page index zero. Check
TIFF page selection separately from `appearance.page`, which selects the
destination PDF page.

For `2a5j`, use the same BMP with an image-only rectangle
`[72, 520, 80, 600]`. Repeat with `text: 'OK'` and right edge 82.
Both requests succeeded but wrote `0 0 0 0 4 40 cm`. The 4-point
padding exhausted the image width. Check the scale as well as the
presence of the image resource and the `Do` operator.

The [recipient checks](2026-12-16-protected-document-interoperability.md#check-certificate-recipients)
exercise a separate credential path.

```sh
npm test -- test/sign-appearance.test.ts test/verify.test.ts test/cms.test.ts
```

## What the regression tests establish

| Issue | Commit | Check | Evidence |
|---|---|---|---|
| lpfg.1 | `cfa33382` | [Issuer pairs](../../../README.md#evaluate-revocation-evidence) | [Path tests](../../../test/sign-revocation.test.ts) preserve signer-first ordering, omit the selected anchor and leave an unresolved issuer absent. The default checks the signer only. |
| lpfg.2 | `78e6ce17` | [CMS archives](../../../README.md#inspect-revocation-material-inside-cms) | [Archive tests](../../../test/cms-revocation.test.ts) recover SignedData CRLs and Adobe signed-attribute CRLs and OCSP responses. They cover malformed and ambiguous inputs, duplicates and collection limits. Extraction alone leaves the verdict unchanged. |
| lpfg.3 | `a7383f6b` | [Complete coverage](../../../README.md#require-complete-revocation-coverage) | [Policy tests](../../../test/sign-revocation.test.ts) exercise multiple intermediates, missing evidence, direct trust and method filters. [Discovery tests](../../../test/revocation-discovery.test.ts) check that endpoint requests remain signer-only. |
| lpfg.4 | `b5526bdb` | [Combined sources](../../../README.md#combine-revocation-evidence) | [Merge tests](../../../test/merged-revocation.test.ts) check conflicts, duplicates, freshness, method restrictions and per-pair proof attribution. A forged CRL cannot displace authenticated evidence. |
| lpfg.5 | `8bfd6e23` | [Approval clearing](../../../README.md#clear-an-approval-signature) | [Edit tests](../../../test/signature-edit.test.ts) compare simulated and reopened results, retained and removed widgets, signing again, historical revisions, encryption, timestamps and refusal paths. |
| lpfg.6 | `bb4f0ccf` | [Reader rights](../../../README.md#remove-reader-usage-rights) | [Rights tests](../../../test/usage-rights.test.ts) check each key alone, shared dictionaries, retained permissions, repeat calls, explicit approval and locks. [Migration tests](../../../test/pdf20-migration.test.ts) exercise the shared edit inside a full conversion. |
| lpfg.7 | `b91b7978` | [Authentication](../../../README.md#open-encrypted-pdfs) | [Open tests](../../../test/authentication.test.ts) check R2–R7, PubSec, plaintext, recovery and encrypted signing. Equal passwords select the user branch. The frozen result exposes no credentials or file keys. |

## Reproduce a disagreement between signer and policy

The [combined evidence fixture](../../../test/merged-revocation.test.ts)
creates a root, an intermediate and a signer. The PDF carries a CRL
issued by the root in CMS and a CRL issued by the intermediate in the DSS.
The evaluation time is fixed at `2027-01-02T12:00:00Z`.

1. Use the root as the configured trust anchor. Request
   `mergeRevocationEvidence: true` and `revocationPolicy: { coverage: 'complete' }`.
2. Read the accepted proof in each `revocationChecks` row. The signer's
   row is `good` from `dss`. The intermediate's row is `revoked` from
   `signedData`. The SHA-256 values match the respective DER inputs.
3. Expect `revocation` to stay `good` and `revocationPolicy.status` to
   be `revoked` with `satisfied: false`. Evaluate `integrity`, `signature`,
   `chain` and later changes separately.

For comparison, the default verifier reads the field's DSS entry, ignores
CMS candidates for status and leaves intermediate rows unchecked. An
explicit empty `offline` map replaces the default DSS status inputs.
The merge tests also check that the same map keeps DSS evidence available
when merging is enabled.

## Compare a preview with saved bytes

Check the [original and resulting files](2026-12-30-signature-forensics.md)
separately. A signature can retain its original digest across a visible edit.

Use the [signed save checks](2026-12-16-signed-saves-and-file-output.md)
and [protected input fixtures](2026-12-16-protected-document-interoperability.md)
when investigating a difference.

1. Open a clean saved file. Record authentication, revision boundaries,
   signature reports and [document timestamp coverage](../../../README.md#compare-timestamp-coverage-across-revisions).
   An owner login gives no
   exemption from certification or lock checks.
2. Preview the intended change. On refusal, check the reason and compare
   the original bytes and live fields. For rights removal, an allowed
   preview can still require explicit approval.
3. After applying an allowed edit, save incrementally. Compare the output
   prefix byte for byte with the input. Reopen it with the same credential
   and compare default verification results with the preview. Revocation
   evaluation times can differ between calls.
4. Inspect the edited field or catalog in the new revision. A retained
   earlier signature can still verify with `coversWholeFile: false`.
   Repeat any application-specific verification with the original anchors,
   evidence, evaluation time and policy. Earlier bytes remain recoverable.

## Run the checks

From the repository root, run the seven focused files and the README
export checks. Use `npm test` for the full suite.

```sh
npm run typecheck
npm test -- test/sign-revocation.test.ts test/cms-revocation.test.ts test/merged-revocation.test.ts test/revocation-discovery.test.ts test/signature-edit.test.ts test/usage-rights.test.ts test/authentication.test.ts test/readme-api.test.ts
```

At epic closure the seven feature files passed 112 tests. The full
Windows run passed 29,759 tests with 17 skipped.
