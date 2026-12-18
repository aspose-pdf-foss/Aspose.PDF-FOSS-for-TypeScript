# Protected document interoperability and version fidelity

For the underlying append, including original byte preservation and
revision boundaries, see [incremental save verification](2026-12-18-incremental-save.md).

The [protected PDF guide](../../../README.md#protected-pdfs-and-version-handling)
covers the public API. This note maps the 18 children of epic `chp0` to
their implementation and regression tests. At closure on 24 November 2026,
type checking passed and Vitest reported 26,940 passing tests and one skip.

The later [signature evidence and edit checks](2026-12-17-signature-evidence-and-edits.md)
cover the authenticated role, issuer-pair reporting, CMS archives,
revocation policy and changes to approvals or reader rights. The
[review example](../../../README.md#review-signature-evidence-before-editing)
uses a caller-supplied root and local evidence.

## What the regression tests cover

| Issue | Commit | Evidence | Expected result |
|---|---|---|---|
| chp0.1 | `2112c4d8` | [Encrypted verification](../../../test/sign-encrypted.test.ts) | Signatures and timestamps verify against the stored bytes. Reading earlier revisions reuses the opening credential. |
| chp0.2 | `a4276c26` | [Full saves](../../../test/save-version.test.ts) | Full saves preserve the effective version, including 2.0 and catalog overrides. Features can raise the minimum version. |
| chp0.3 | `30adeb0c` | [Legacy passwords](../../../test/legacy-owner-password.test.ts) | The same password option accepts user and owner credentials for qpdf R2, R3 and R4 inputs. |
| chp0.4 | `8bd1fc22` | [PDF 2.0 migration](../../../test/pdf20-migration.test.ts) | Version and trailer identifiers are inspectable. Standalone migration reports changes and rejects signed, timestamped or incompatible inputs. |
| chp0.5 | `29890318` | [Design decision](../specs/2026-11-23-opt-in-verification-and-key-integrations-design.md) | The design separates offline checks, opt-in discovery and caller-provided key operations. |
| chp0.6 | `9a323387` | [Signature follow-ups](../../../test/sign-encrypted.test.ts) | Certification and subsequent validation-data appends keep encryption and retain the earlier bytes. |
| chp0.7 | `227c600b` | [Protected signing](../../../test/sign-encrypted.test.ts) | Signing fails when an encrypted append is impossible. A save cannot change the encryption of the finished signature. |
| chp0.8 | `7ccb1db5` | [Evidence](../../../test/revocation.test.ts) and [signature reports](../../../test/sign-revocation.test.ts) | A conclusive status requires authenticated, fresh evidence applicable to the certificate and issuer. |
| chp0.9 | `b3b1b52a` | [Discovery](../../../test/revocation-discovery.test.ts) | Requests require opt-in and allowed origins. The transport tests exercise request budgets and fallback from OCSP to CRLs. |
| chp0.10 | `de2252b3` | [External recipients](../../../test/pubsec-external.test.ts) | A matched RSA recipient can unwrap a CMS content key through a synchronous provider. |
| chp0.11 | `a885f112` | [First write](../../../test/sign-first-encrypted.test.ts) and [Go input](../../../test/go-encrypted-signature.test.ts) | New documents support password encryption during signing or certification. Failed signing can be retried. The Go signature verifies after opening. |
| chp0.12 | `9849d044` | [Layout checks](../../../test/sign-append-preflight.test.ts) | Stored layout and load limits are checked before appending a signature or document timestamp. |
| chp0.13 | `71dc17d0` | [Chain building](../../../test/sign-chain.test.ts) | A malformed certificate candidate in the validation store does not hide a usable intermediate. |
| chp0.14 | `25c3af0f` | [CMS signer selection](../../../test/cms-signer-id.test.ts) | Exactly one distinct embedded signer must match issuer and serial or subject key identifier. Digest integrity is reported independently. |
| chp0.15 | `5b31ee8d` | [Async recipients](../../../test/pubsec-async.test.ts) and [design](../specs/2026-11-24-async-pubsec-recipient-design.md) | Opening, reading revisions and incremental saves can await the retained key provider. |
| chp0.16 | `54752004` | [RSAES-OAEP](../../../test/pubsec-oaep-external.test.ts) | The provider receives validated SHA-1 or SHA-256 parameters with a matching MGF1 digest and an empty label. |
| chp0.17 | `16fa6f50` | [Sync](../../../test/pubsec-external.test.ts) and [async](../../../test/pubsec-async.test.ts) | The CMS envelope determines the 16- or 32-byte key length independently of the PDF object cipher. |
| chp0.18 | `5c13b2b4` | [Load limits](../../../test/append-load-limits.test.ts) and [incremental saves](../../../test/save-incremental.test.ts) | Incremental saves and validation-data appends apply the opening limits to cross-reference and baseline decoding. |

## Independent fixture sources

The fixture records describe how the inputs were generated and which
credentials or evaluation times the tests use.

- [Legacy owner passwords](../../../test/fixtures/qpdf-legacy-passwords/PROVENANCE.md)
- [Go encrypted signatures](../../../test/fixtures/go-encrypted-signature/PROVENANCE.md)
- [Go PubSec envelopes](../../../test/fixtures/pubsec-go/PROVENANCE.md)
- [OpenSSL OAEP envelopes](../../../test/fixtures/pubsec-oaep/PROVENANCE.md)
- [OpenSSL signer identification](../../../test/fixtures/cms-signer-id/PROVENANCE.md)
- [OCSP and CRL authentication](../../../test/fixtures/revocation/PROVENANCE.md)
- [OCSP and CRL discovery](../../../test/fixtures/revocation-discovery/PROVENANCE.md)

## Reproduce the checks

Run these commands from the repository root. The focused run includes
the README export checks. The provider and transport tests use local
fixtures and callbacks and require no live key service or revocation endpoint.

```sh
npm run typecheck
npm test -- test/sign-encrypted.test.ts test/save-version.test.ts test/legacy-owner-password.test.ts \
  test/pdf20-migration.test.ts test/sign-revocation.test.ts test/revocation.test.ts \
  test/revocation-discovery.test.ts test/pubsec-external.test.ts test/sign-first-encrypted.test.ts \
  test/sign-append-preflight.test.ts test/sign-chain.test.ts test/cms-signer-id.test.ts \
  test/pubsec-async.test.ts test/pubsec-oaep-external.test.ts test/append-load-limits.test.ts \
  test/go-encrypted-signature.test.ts test/save-incremental.test.ts test/readme-api.test.ts
```

Run `npm test` for the full suite.
