# Historical Adobe signature verification

> `m8ye.1` shipped in `84a29f58`. See [historical Adobe verification](../notes/2026-12-19-historical-adobe-signatures.md) for the four fixtures and signed revision checks.
> [Compare a saved review and a later removal](../notes/2026-12-19-historical-adobe-signatures.md#follow-a-review-across-two-appends)
> to distinguish current page contents from signed coverage.

> `9w91.3` adds opt-in host roots. `9w91.5` retains verification-only support.
> See the [host trust comparison](../notes/2026-12-17-secure-input-trust-and-output.md#h3-trust-and-discovery).

Extend `Document.VerifySignatures()` with verification-only dispatch for `adbe.x509.rsa_sha1` and `adbe.pkcs7.sha1`. The first obtains the RSA signer from the signature dictionary's `/Cert`. The second verifies a CMS signature over an encapsulated SHA-1 digest and compares that digest with the signed PDF byte ranges.

Expose the legacy subfilter and byte-range digest algorithm in the report alongside integrity, signature validity and the existing certificate-chain trust verdict. A successful historical verification does not assign a PAdES baseline level. Keep SHA-1 outside the signing API. DSA support requires a representative archive fixture.

Prove both paths through the public verifier using independently produced fixtures, altered content and trust-anchor checks.
Also [compare an append with a standalone rewrite](../notes/2026-12-19-historical-adobe-signatures.md#compare-a-rotation-with-a-rewrite).
Check coverage after reopening the output and record any structural
findings before interpreting the signature verdict.
