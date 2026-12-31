# Historical Adobe signature verification

> `m8ye.1` shipped in `84a29f58`. See [historical Adobe verification](../notes/2026-12-19-historical-adobe-signatures.md) for the four fixtures and signed revision checks.
> [Compare a saved review and a later removal](../notes/2026-12-19-historical-adobe-signatures.md#follow-a-review-across-two-appends)
> to distinguish current page contents from signed coverage.

> `9w91.3` adds opt-in host roots. `9w91.5` retains verification-only support.
> See the [host trust comparison](../notes/2026-12-17-secure-input-trust-and-output.md#h3-trust-and-discovery).

## Current verification checks

- [Compare the live field and stored report](../notes/2026-12-19-historical-adobe-signatures.md#compare-the-field-and-the-report).
  The RSA field carries signer-first `/Cert` entries. The CMS field can
  expose its encoded length. The certificate path and revocation results
  come from `VerifySignatures` using the chosen trust inputs.
- [Record a metadata review](../../../README.md#check-an-archive-after-an-append),
  reopen and [follow the next page edit](../notes/2026-12-19-historical-adobe-signatures.md#track-metadata-and-rotation).
  Each append retains the original byte prefix. Check both verdicts,
  coverage and permissions on the saved bytes.
- [Check the revision boundaries](../notes/2026-12-18-incremental-save.md#check-footer-boundaries)
  separately from signature verification. An ordinary `Revisions` length
  alone does not establish a signed boundary.

## Design scope

Extend `Document.VerifySignatures()` with verification-only dispatch for `adbe.x509.rsa_sha1` and `adbe.pkcs7.sha1`. The first obtains the RSA signer from the signature dictionary's `/Cert`. The second verifies a CMS signature over an encapsulated SHA-1 digest and compares that digest with the signed PDF byte ranges.

Expose the legacy subfilter and byte-range digest algorithm in the report alongside integrity, signature validity and the existing certificate-chain trust verdict. A successful historical verification does not assign a PAdES baseline level. Keep SHA-1 outside the signing API. DSA support requires a representative archive fixture.

Prove both paths through the public verifier using independently produced fixtures, altered content and trust-anchor checks.
Also [compare an append with a standalone rewrite](../notes/2026-12-19-historical-adobe-signatures.md#compare-a-rotation-with-a-rewrite).
Check coverage after reopening the output and record any structural
findings before interpreting the signature verdict.
