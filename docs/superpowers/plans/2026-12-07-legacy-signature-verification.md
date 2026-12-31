# Historical Adobe signature verification implementation plan

> `m8ye.1` shipped in `84a29f58`. See [historical Adobe verification](../notes/2026-12-19-historical-adobe-signatures.md) for the four fixtures and signed revision checks.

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

## Original implementation sequence

Implement the [approved design](../specs/2026-12-07-legacy-signature-verification-design.md) for m8ye.1 using Node crypto and the repository's PDF and CMS readers.

1. Produce independent signed PDFs and verify their provenance. Add failing public API tests for both subfilters, byte-range changes and separate trust verdicts.
2. Verify raw RSA/SHA-1 against the first certificate in a PDF string or certificate array. Verify the encapsulated CMS digest with and without signed attributes.
3. Dispatch the two formats in the document verifier, carry signer material into the existing trust and revocation checks, and document report fields. Exercise malformed input, current signature formats and the verify-only boundary.
4. Review the change, run typecheck and the full test suite on main, push and close the child issue.
