# Historical Adobe signature verification implementation plan

> `m8ye.1` shipped in `84a29f58`. See [historical Adobe verification](../notes/2026-12-19-historical-adobe-signatures.md) for the four fixtures and signed revision checks.

> `9w91.3` adds opt-in host roots. `9w91.5` retains verification-only support.
> See the [host trust comparison](../notes/2026-12-17-secure-input-trust-and-output.md#h3-trust-and-discovery).

Implement the [approved design](../specs/2026-12-07-legacy-signature-verification-design.md) for m8ye.1 using Node crypto and the repository's PDF and CMS readers.

1. Produce independent signed PDFs and verify their provenance. Add failing public API tests for both subfilters, byte-range changes and separate trust verdicts.
2. Verify raw RSA/SHA-1 against the first certificate in a PDF string or certificate array. Verify the encapsulated CMS digest with and without signed attributes.
3. Dispatch the two formats in the document verifier, carry signer material into the existing trust and revocation checks, and document report fields. Exercise malformed input, current signature formats and the verify-only boundary.
4. Review the change, run typecheck and the full test suite on main, push and close the child issue.
