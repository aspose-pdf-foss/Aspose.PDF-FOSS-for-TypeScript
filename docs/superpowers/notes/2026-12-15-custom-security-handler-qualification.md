# Custom PDF security handlers · 9w91.4

**Decision on 2026-12-15 — defer a public custom-handler API.** The
[parity roadmap](https://chatgpt.com/space/page_4c5f78062b0481919e8111a6a72b7e8b)
classifies H4/G26 as P4. Qualification requires a partner format, a handler
that can be supplied for one operation, and an interoperability fixture.
The evidence reviewed supplied no such combination. This closes the
qualification task. Partner-format compatibility remains unverified.

See the [9w91 verification guide](2026-12-17-secure-input-trust-and-output.md) for the related reader, writer and trust checks.

## Evidence reviewed

- The pinned .NET [interface](https://github.com/aspose-pdf-foss/Aspose.PDF-FOSS-for-.NET/blob/f2031d86385754816d35804717d2e02a6e1ecbd6/src/Security/ICustomSecurityHandler.cs#L69-L123)
  and [writer](https://github.com/aspose-pdf-foss/Aspose.PDF-FOSS-for-.NET/blob/f2031d86385754816d35804717d2e02a6e1ecbd6/src/Document/Save.cs#L95-L131)
  delegate password processing, permission encoding and object encryption
  to an application. The [developer guide](https://docs.aspose.org/pdf/net/developer-guide/security-signatures/#custom-security-handlers)
  illustrates the interface. These sources identify no partner PDF and
  reference reader to test together.
- Beads, the project’s GitLab issues and GitHub issues in `aspose-pdf-foss`
  were checked for handler and custom encryption requests. The
  [Go password report](https://github.com/aspose-pdf-foss/Aspose-PDF-FOSS-for-Go/issues/5)
  concerns password validation with a compressed cross-reference stream.
  No reviewed request supplied a custom format and working handler.
- At TypeScript commit `ab733a1b`, `git ls-files '*.pdf'` listed 300 PDFs.
  For each, the check used `readXref` and resolved the active trailer's
  `/Encrypt` and `/Filter` through the xref offsets with `ObjectParser`.
  Of 296 readable trailers, 270 had no encryption dictionary, 24 selected
  `/Standard` and two selected `/Adobe.PubSec`. The four damaged
  `test/fixtures/corrupt/gs-x3-*.pdf` files failed xref parsing and were
  excluded from the classification.

## What the tests establish

[Qualification tests](../../../test/security-handler-qualification.test.ts)
use the [qpdf AES-128](../../../test/fixtures/qpdf-xmp/PROVENANCE.md)
and [Go PubSec](../../../test/fixtures/pubsec-go/PROVENANCE.md) fixtures.
Run `npx vitest run test/security-handler-qualification.test.ts`.

- Changing only the handler name to an unknown name preserves byte offsets.
  Opening fails with `UnsupportedFeatureError` both with and without a valid
  Standard password, including after damaging `startxref` with the trailer
  still present. Neither synchronous nor asynchronous PubSec key callbacks
  run for the renamed recipient file. Those callbacks unwrap recipient keys
  within the existing format.
- For a positive control, the page in the Standard fixture moves to generation
  seven before it receives an encrypted string. The internal incremental
  writer calls the injected encryptor for page `5 7` and content stream
  `6 0`. Throwing on the second call aborts the append and leaves the input
  unchanged. A retry with the ordinary encryptor preserves the prefix and
  reopens with the expected string and page text.
- An independent run with qpdf 12.3.2 and the fixture owner password passed
  `--check`. The output of `--show-object=5,7` contained `generation seven`
  and `--show-object=6 --filtered-stream-data` returned the exact stream
  payload. Forcing generation zero or incrementing the encryption object
  number made the page string comparison fail. This check covers Standard
  AES-128 only.

## Evidence to reopen H4

Identify the consuming application and version, its `/Filter`, any
`/SubFilter`, and the required password and permission semantics. Supply a
redistributable encrypted PDF, test credentials, a callable handler, and
an independent way to check the written file. Open, edit and reopen that
fixture in both implementations. Check a nonzero generation on append and
the newly assigned object numbers on full rewrite. Verify that handler
failure publishes no partial result and that a separate call without the
handler still rejects the file.
