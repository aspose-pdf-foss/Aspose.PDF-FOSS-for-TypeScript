# Legacy PDF write requirements · 9w91.5

**Decision on 2026-12-15 — defer new RC4-40 and historical Adobe signature
writers.** No reviewed request identified a consuming application and version
that requires new output in one of these formats. We have independent input
fixtures, but no interoperability test for such a consumer. This completes
the [roadmap](https://chatgpt.com/space/page_4c5f78062b0481919e8111a6a72b7e8b)
H5/G27 qualification. The public API and defaults stay unchanged.

See the [9w91 verification guide](2026-12-17-secure-input-trust-and-output.md) for the related reader, writer and trust checks.

## Evidence reviewed

The pinned .NET [encryption code](https://github.com/aspose-pdf-foss/Aspose.PDF-FOSS-for-.NET/blob/f2031d86385754816d35804717d2e02a6e1ecbd6/src/Security/PdfEncryptor.cs#L152-L167)
and [signing code](https://github.com/aspose-pdf-foss/Aspose.PDF-FOSS-for-.NET/blob/f2031d86385754816d35804717d2e02a6e1ecbd6/src/Facades/PdfFileSignature/Sign.cs#L237-L249)
provide a producer reference. Searches of Beads, the project’s GitLab issues
and GitHub issues in `aspose-pdf-foss` covered RC4, 40-bit encryption, SHA-1
and legacy signing. The [Go password report](https://github.com/aspose-pdf-foss/Aspose-PDF-FOSS-for-Go/issues/5)
concerns opening an encrypted PDF. The TypeScript
[signature work](../specs/2026-12-07-legacy-signature-verification-design.md)
covers verification of existing files.

| Candidate | Independent evidence | Details a consumer would need to pin |
| --- | --- | --- |
| Standard RC4-40 | [qpdf R2 fixture](../../../test/fixtures/qpdf-legacy-passwords/PROVENANCE.md) | PDF version, `/V 1`, `/R 2`, five-byte key, passwords and permission bits |
| `adbe.x509.rsa_sha1` | [OpenSSL RSA fixtures](../../../test/fixtures/legacy-adobe-signatures/PROVENANCE.md) | RSA PKCS#1 v1.5 over the SHA-1 digest of the signed ranges, single `/Cert` string or signer-first chain |
| `adbe.pkcs7.sha1` | [OpenSSL CMS fixtures](../../../test/fixtures/legacy-adobe-signatures/PROVENANCE.md) | Encapsulated 20-byte SHA-1 digest of the signed ranges, SignerInfo digest, signed attributes and certificate set |

## Current behavior checked

- [Save tests](../../../test/encrypt-save.test.ts) cover plain saves and the
  encryption dictionary. qpdf 12.3.2 passed `--check` on four outputs.
  Its `--json --json-key=encrypt` reported AES-256 (V5/R6) for new encryption
  and for rekeying the R2 fixture, RC4-128 (V2/R3) for explicit `rc4`, and
  RC4-40 (V1/R2) when saving the edited fixture with its existing encryption.
- [Signature seed tests](../../../test/sign-seed.test.ts) check that optional
  historical hints leave `Sign` and `Certify` on `adbe.pkcs7.detached` with
  SHA-256. A field requiring either legacy subfilter alone or only SHA-1
  causes `Sign` to raise `SeedValueError` and leaves the saved bytes unchanged.
  OpenSSL 3.5.9 verified a default RSA signature against the concatenated
  PDF byte ranges with `cms -verify -binary -inform DER -noverify`.
  This checked the detached signature only. Certificate trust was out of scope.

The [archive checks](2026-12-19-historical-adobe-signatures.md#compare-the-field-and-the-report)
cover both historical formats. Appending a [metadata review](../../../README.md#check-an-archive-after-an-append)
retains the earlier approval without generating a new signature.

## Evidence to reopen H5

Require all three before considering a writer for an individual format.

1. Name the consuming application, version and workflow. Show the failure
   with available encryption or detached signing options.
2. Pin one required format from the table, including the PDF version and
   any reader configuration. Supply a known-good reference file.
3. Provide a reproducible interoperability test in that consumer. It must
   open the new file and enforce permissions or verify the signature, as
   applicable. Include a wrong-password or modified-byte negative control.

Keep any future writer explicitly opt-in and scoped to the proven case.
Rerun the default and legacy-input tests alongside that consumer test.
