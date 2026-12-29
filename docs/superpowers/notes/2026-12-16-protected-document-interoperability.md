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

## Check certificate recipients

For `5av`, run the [certificate example](../../../README.md#encrypt-with-certificate-based-public-key-encryption)
with distinct credentials from [`buildSigner`](../../../test/helpers/build-signer.ts).
Use `buildSigner({ type: 'rsa', commonName: 'Reviewer', serial: 1n })`
and `buildSigner({ type: 'ec', commonName: 'Editor', serial: 2n })`.
The helper defaults can repeat the issuer and serial. Supply distinct
identities for this check.

Pass the certificates to `shareProof` and call `readProof` twice with
the same saved bytes. Supply each certificate with its matching private
key. Repeat the save with each editor setting below. On 2026-12-25
both roles were `recipient` and both pages read `Proof` in every case.
The flags are reported to the caller.

| Editor's `permissions` | Reviewer copying / printing | Editor copying / printing |
|---|---|---|
| Omitted | false / false | false / false |
| `{ ...defaults, copying: true }` | false / false | true / false |
| `{ copying: true }` | false / false | true / true |

The last row distinguishes replacing the permission set from merging it.
Check the [recipient tests](../../../test/pubsec.test.ts) for EC and
PKCS#12 inputs, missing credentials, unrelated recipients, metadata
and compressed output. For external RSA keys, use the [provider table](../../../README.md#open-a-pubsec-pdf-with-an-external-key)
to choose synchronous or asynchronous open and append operations.

For `8kb`, repeat with `keyWrap: 'oaep'` in the encryption options.
Only the RSA recipient uses that setting.
Both runs should give the same reviewer and editor permissions.

Check the number of envelopes independently of the two successful opens.
Pass the same options to [`buildPubSecEncryptor`](../../../src/pubsec.ts)
and inspect `/CF /DefaultCryptFilter /Recipients` in `encryptDict`.
For both `'pkcs1'` and `'oaep'`, the first row above produced one entry
containing both recipients. The second row produced two entries, with
the reviewer's group first. The number of entries counts distinct
effective permission sets. Compare the
[CMS tests](../../../test/cms.test.ts) and [OpenSSL fixture](../../../test/pubsec-openssl.test.ts)
with the [visible signing cases](2026-12-17-signature-evidence-and-edits.md#signer-and-visible-widget).

```sh
npm test -- test/pubsec.test.ts test/pubsec-external.test.ts test/pubsec-async.test.ts test/pubsec-oaep-external.test.ts
npm test -- test/pubsec-openssl.test.ts test/pubsec-golden.test.ts test/cms.test.ts
```

## Password-protected inputs

For `u91`, compare [the reader example](../../../README.md#open-encrypted-pdfs)
with the [original reader tests](../../../test/encryption.test.ts). Check
the title and page content as well as successful authentication. The
empty-password fixtures cover RC4 (R3), AES-128 (R4) and AES-256 (R6).
The object-stream case checks the title inside the decrypted container.
Decrypting the embedded object a second time would corrupt it.

Repeat with an unsigned page containing `Case` and `1234` on separate
lines and the title `Dispatch`. For each of `rc4`, `aes128` and `aes256`,
write distinct nonempty user and owner passwords. The README example
returned the title and both lines with the user password. It reported
the owner role with the owner password and returned `undefined` with
no password. The function catches `InvalidPasswordError` for that case.

| Operation on the opened input | Check after reopening |
|---|---|
| `Save()` | The original user password still authenticates as `user`. |
| `Save({ incremental: false, encrypt: false })` | No password is needed and the role is `none`. |
| Supply the wrong password to `Open` | Expect `InvalidPasswordError` before reading any page. |

The initial `u91` close note predates [preservation on save](../../../test/preserve-encryption.test.ts).
Use the [qpdf files](../../../test/fixtures/qpdf-legacy-passwords/PROVENANCE.md)
for independent owner-password coverage. Check [AESV4 input](../../../README.md#rewrite-an-aesv4-input)
separately because it requires a change of output protection.
For an edit between opening and saving, [compare page matches with the
surviving FreeText comment](2026-12-16-redaction-coverage.md#password-protected-pages-with-a-freetext-comment)
on each password-protected input (`7qyl`).

```sh
npm test -- test/encryption.test.ts test/authentication.test.ts test/legacy-owner-password.test.ts test/preserve-encryption.test.ts
```

### Reopen an edited comment

For `u91` and `ur5`, start with [`makeCallout()`](../../../README.md#add-a-freetext-callout-and-popup).
Set the title to `Dispatch`. Save with distinct nonempty user and owner
passwords and `permissions: { copying: false }`. Repeat with `rc4`,
`aes128` and `aes256`. Run [`confirmDelivery`](../../../README.md#edit-a-saved-callout)
with the owner password. Reopen with `await Document.OpenAsync(bytes,
{ password: ownerPassword })` and set the linked popup's `Open` to
`false`. Compare the two saves on this same open document.

| Input to the check | Credential | `Authentication.role` | `Permissions?.copying` | Popup `Open` |
|---|---|---|---|---|
| Open handle after both saves | Owner | `owner` | `false` | `false` |
| `Save()` output | User | `user` | `false` | `false` |
| `Save({ incremental: false, encrypt: false })` output | Omitted | `none` | `undefined` | `false` |

The default save still requires a password. Check the title, the new
`Delivery confirmed` appearance and both popup links on reopening.
An ordinary save leaves the original authentication record unchanged.
For a separate operation that clears the title, [redact matching page
text](2026-12-16-redaction-coverage.md#password-protected-pages-with-a-freetext-comment).

For independent inputs, open the three [qpdf files](../../../test/fixtures/qpdf-legacy-passwords/PROVENANCE.md)
with `Document.OpenFile`, `Document.Open` and `Document.OpenAsync`.
Use each fixture's user and owner credentials. All three entry points
returned the expected role, `Legacy password fixture` title and first
page text. Omitting the password raised `InvalidPasswordError` or
rejected the promise with that error. Close each successful handle.

## PKCS#12 fixtures

Issue `u75` concerned the generator in [the parser tests](../../../test/pkcs12.test.ts).
A successful `openssl version` does not establish that the same program can
load its legacy provider. Previously `pkcs12 -export -legacy` could fail
before [the parser](../../../src/pkcs12.ts) received any bytes.

Check which operation rejects a credential. The [PDF reader](../../../README.md#open-encrypted-pdfs)
example catches `InvalidPasswordError` when opening a PDF. The bundle
tests expect the same error from `parsePkcs12` on a wrong passphrase,
without opening a PDF. A provider probe failure occurs before either
credential check.

Run [the probes and focused tests](../../../README.md#check-pkcs12-fixtures)
in the same shell. These results were reproduced with Node.js 24.16.0.
The two CLI runs used OpenSSL 3.5.9.

| Environment | Passed | Skipped | Coverage |
|---|---:|---:|---|
| Only Node.js on the test process's search path | 4 | 3 | [Node-built bundles](../../../test/helpers/build-pkcs12.ts), including a chain, wrong passphrase and empty passphrase |
| CLI present, legacy module unavailable | 6 | 1 | Adds the default OpenSSL export and a wrong passphrase for a CLI bundle |
| CLI with its matching legacy module available | 7 | 0 | Also exports a PBE-SHA1-3DES bundle and checks that the extracted key signs data the certificate verifies |

Keep `hasOpenssl()` on the CLI group and `hasOpensslLegacy()` on the
single PBES1 case. The latter runs `openssl list -providers -provider legacy`.
Only the probes catch command errors. Export, parsing and verification
still run as ordinary assertions once the relevant probe succeeds.

If the provider probe fails, check which executable the test shell
finds first. During the `7qyl` review, Git for Windows supplied two
OpenSSL 3.5.9 executables. The one in `usr/bin` could not load its legacy
module. Running the test with `ucrt64/bin` first on the process path
and `OPENSSL_MODULES` set to the matching `ucrt64/lib/ossl-modules`
directory changed six passes and one skip to seven passes.

### Identify the fixture environment

Run the [fixture commands](../../../README.md#check-pkcs12-fixtures)
from the shell that starts Vitest. To identify the executable on Windows,
use these read-only PowerShell checks.

```powershell
(Get-Command openssl).Source
$env:OPENSSL_MODULES
openssl version
openssl list -providers -provider legacy
```

In the `u75` recheck, both Git for Windows executables reported 3.5.9.
The first could run `version` but failed to load `legacy.dll`. The
second reported an active legacy provider with its matching module
directory. A version string alone cannot explain a six-test run.

To reproduce the three rows above, change only the test process's
environment. Invoke `node node_modules/vitest/vitest.mjs run test/pkcs12.test.ts`
directly with the Node directory alone on the search path for the first
row. For the next two, put the CLI directory first and point
`OPENSSL_MODULES` at an empty directory, then its matching module directory.
Check the probe result in each environment. All three rows matched on
Node.js 24.16.0.

For `zc0g`, point the test process's temporary directory at a fresh,
empty location. Both CLI runs left a `p12-*` directory containing
`k.pem`, `c.pem` and `b.p12`. The Node-only run created none. These
are disposable test credentials. Keep them out of source control.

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
