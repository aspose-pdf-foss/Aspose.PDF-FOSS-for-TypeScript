# Check PDF signing and verification

The [Phase 8 design](../specs/2026-06-23-digital-signatures-design.md)
(`stw.1`) records the initial proposal. For current API names and return
values run [Certify a PDF and append an approval](../../../README.md#certify-a-pdf-and-append-an-approval).
Use the local [test signer helper](../../../test/helpers/build-signer.ts)
to supply an RSA author and an EC reviewer. The tests below use local
fixtures and callbacks.

For a verification-only example, [compare historical Adobe fields and reports](2026-12-19-historical-adobe-signatures.md#compare-the-field-and-the-report).
Use the committed root and fixed date with those test files. The
[revision comparison](2026-12-18-incremental-save.md#compare-two-saves-with-two-appends)
uses an unsigned control to separate save behaviour from signer evidence.

For a prepared field, [check the seed value](2026-12-31-prepared-signature-fields.md#read-the-seed-value)
before signing. [Compare the saved approval and two later edits](2026-12-31-prepared-signature-fields.md#compare-later-edits)
to isolate the field lock from the document permission level.

## Check the credentials and signature

| Area | Check |
|---|---|
| DER and object identifiers (`stw.2`) | [Round-trip the ASN.1 fixtures](../../../test/asn1.test.ts) before tracing the CMS attributes. |
| Detached CMS (`stw.3`) | Compare the PDF byte-range digest with the signed `messageDigest` and check the signature against the selected certificate. Test both outcomes separately in [CMS tests](../../../test/cms.test.ts). |
| Scheme selection (`stw.4`) | Check RSA PKCS#1 v1.5, RSA-PSS, ECDSA and Ed25519 with the [signer options](../../../README.md#choose-a-signing-credential). Read `digestAlgorithm` back from each report. |
| Credentials (`stw.7`) | Use PEM, PKCS#12 and external signing fixtures. The external callback receives the DER set of signed attributes and the selected scheme and digest. Return only the signature bytes. |

## Compare the two write paths

1. **First signature (`stw.6`, `stw.8`).** Save the new draft immediately
   after certification. The full writer reserves `/Contents` and fills
   `/ByteRange`. Reopen the result. In the author field,
   `byteRange[2] + byteRange[3]` should equal the certified file length.
   The DER length is `cmsLength`. The reserved `contents` can include padding.
2. **Approval (`stw.5`).** Reopen the certified bytes before signing
   again. Compare the prefix of the final result byte for byte with the
   certified file. The approval's range reaches the new end. The author
   range still ends at the earlier file length. See the [append checks](2026-12-19-document-timestamps-and-fields.md#follow-an-incremental-append)
   for indirect field and annotation arrays.
3. **Appearance (`stw.9`).** Repeat with a [visible widget](2026-12-17-signature-evidence-and-edits.md#signer-and-visible-widget).
   Inspect the page's widget and its `/AP /N` Form XObject. The page index
   starts at zero and the rectangle uses opposite corners.
4. **Certification (`stw.10`).** Follow the catalog's `/Perms /DocMDP`
   to the author's signature. Its transform has `/P 2` for `form-fill`.
   A second certification should raise `UnsupportedFeatureError`.
5. **PAdES and edits (`stw.17`).** Check `ETSI.CAdES.detached` and the
   signing-certificate-v2 attribute for the author. The approval uses
   `adbe.pkcs7.detached`. In a separate unsigned input, change a page box,
   remove an annotation or fill a form field before signing. [Reopen and
   verify each edit](../../../test/sign-incremental-dirty.test.ts).

## Check validation data and permissions

For later page edits or trailing data, [compare the saved revisions](2026-12-30-signature-forensics.md#compare-saved-edits).
Read the structural findings even when both signature checks pass.

- **Signature timestamp (`stw.11`).** Supply a local RFC 3161 provider.
  Inspect `report.timestamp.imprintMatches` and `tokenSignatureValid`.
  Without a provider or required timestamp the example omits this field.
  A [document timestamp](2026-12-19-document-timestamps-and-fields.md#check-the-stored-revision)
  covers a PDF revision and has its own verifier. [Compare the order of
  appends](2026-12-19-document-timestamps-and-fields.md#compare-the-order-of-appends)
  when the approval or validation material arrived after the timestamp.
- **Validation material (`stw.12`).** Append `AddValidationData` with
  the [DSS fixtures](../../../test/dss.test.ts). Reopen the save and
  inspect `/DSS`, the shared certificate and response streams, and each
  signature's `/VRI` entry. Check revocation offline.
- **Integrity and coverage (`stw.13`).** Before adding the DSS, both
  [reports](../../../README.md#read-a-signature-report) should show
  `integrity: 'valid'` and `signature: 'valid'`. Only the approval
  covers the entire file. Check the author's `modifications` and inspect
  `structureFindings` separately.
- **Trust and revocation (`stw.14`, `stw.15`).** The example leaves both
  unchecked. Use the chain fixtures with and without a DER trust anchor.
  Then compare the signer status with the [issuer-pair checks](2026-12-17-signature-evidence-and-edits.md#reproduce-a-disagreement-between-signer-and-policy)
  for OCSP and CRL evidence. Embedded certificates alone do not configure trust.
- **DocMDP (`stw.16`).** The approval leaves the author's verdict `ok`
  at level 2. Repeat with level 1 and expect `violated`. The
  [permission tests](../../../test/docmdp-verify.test.ts) also compare
  annotation edits at levels 2 and 3.

**Known limitation (`jax5`).** Reopen the two-signature example, call
`await doc.AddValidationData()` without callbacks, save and reopen again.
Both signatures still verify and neither covers the new file. In this
fixture the author verdict changes from `ok` to `violated`. The object
classifier recognises the DSS dictionary but treats newly added certificate
streams differently from appearance streams. Check the permission verdict
independently of the signature and digest results.

## Focused tests

```sh
npm test -- test/asn1.test.ts test/cms.test.ts test/cms-signer-id.test.ts test/signer.test.ts test/pkcs12.test.ts test/incremental.test.ts test/serializer-signed.test.ts
npm test -- test/sign.test.ts test/sign-incremental-dirty.test.ts test/sign-append-preflight.test.ts test/sign-appearance.test.ts test/certify.test.ts test/sign-cades.test.ts test/sign-seed.test.ts test/sign-fieldmdp.test.ts test/sign-locklevel.test.ts
npm test -- test/rfc3161.test.ts test/sign-timestamp.test.ts test/dss.test.ts test/verify.test.ts test/chain.test.ts test/sign-chain.test.ts test/revocation.test.ts test/sign-revocation.test.ts test/docmdp-verify.test.ts
```
