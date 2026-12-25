# Document timestamps and signature fields

The [timestamp example](../../../README.md#append-and-verify-a-document-timestamp)
uses a caller-supplied RFC 3161 provider. The regression tests use a local
test signer. They exercise token handling without contacting a timestamp
authority. Document timestamps shipped in `b8d6a1c0` (`zn6`). The shared
AcroForm helpers landed in `4d7b53c6` (`jp31`) and prepared timestamp
fields in `2ed36c96` (`puep.5`).

## Check CAdES attributes

Run the [PAdES example](../../../README.md#sign-with-cades-attributes)
on an unsigned input. After saving and reopening, inspect the first
`VerifySignatures()` report. For `38p`, check the commitment and location
independently of `signature`, `integrity` and `chain`. With the local test
signer and no trust anchors, the example returns `proof-of-approval` and
`Berlin`, both signature and integrity are `valid`, and the chain is `unchecked`.

- [CMS tests](../../../test/cades.test.ts) cover known names, a custom
  dotted OID, a multiline address, partial locations and omitted fields.
- [Signing tests](../../../test/sign-cades.test.ts) exercise both attributes
  together, rejection of an unknown name, rejection under the default CMS
  subfilter and the empty-location case. A location with no supplied fields
  emits nothing, so it can also be passed with the default subfilter.

For a certification, replace `Sign` with `Certify` on a fresh unsigned
input. Use [`buildClassicPdf(1)`](../../../test/helpers/build-pdf.ts)
and [`buildSigner({ type: 'ec' })`](../../../test/helpers/build-signer.ts).
Keep `subFilter: 'PAdES'` and vary one field at a time. These manual
checks on `81f805b3` extend the automated cases.

| Input under `cades` | Observed result |
|---|---|
| `commitmentType: 'proof-of-approval'` or `'1.2.3.4'` | The report returns the supplied value. |
| `commitmentType: '2.40.1'` or `'2.999.3'` | The report returns `3.0.1` or `3.16.55.3` even though the signature verifies (`h8vu`). |
| `commitmentType: 'constructor'` | The inherited key passes name lookup and the encoder throws `TypeError`. Compare with the public `UnsupportedFeatureError` for `'bogus'` (`9ou3`). |
| `signerLocation: { postalAddress: [] }` | Both signing methods omit the location. |
| `signerLocation: { locality: '' }` | Both methods retain the empty string. |
| `signerLocation` with seven postal lines | Both methods preserve all seven lines despite the six-line limit (`1eww`). |

For `h8vu`, compare the first OID subidentifier independently of
[the reader](../../../src/asn1.ts). For `2.40.1` the content bytes are
`78 01` in hex. For `2.999.3` they are `88 37 03`. The latter uses
two bytes for the first two arcs together. Test the reported identifier
separately from signature validity.

```sh
npm test -- test/asn1.test.ts test/cades.test.ts test/sign-cades.test.ts
```

## Check the stored revision

Start with [a certification and an approval](2026-12-23-signing-and-verification.md#compare-the-two-write-paths).
Check both reports before appending validation data or a document timestamp.

1. Start with a saved PDF. For an existing signature, append validation
   material before timestamping the revision that should cover it.
   Save and reopen after a full signing rewrite.
2. Compare the output prefix with the complete input. The original bytes
   should be identical. Reopen, inspect `DocumentTimestamps` and check for
   `/Type /DocTimeStamp` and `/SubFilter /ETSI.RFC3161` on the field value.
3. Use `VerifyDocumentTimestamps()`. Check `timestamp.imprintMatches` and
   `timestamp.tokenSignatureValid`, the asserted time, coverage, later
   modifications and structural findings. The [token tests](../../../test/sign-doctimestamp.test.ts)
   also change a covered byte and expect the imprint check to fail.
4. Read `padesLevel` on the separate `VerifySignatures()` reports. The
   [classification example](../../../README.md#interpret-the-reported-pades-level)
   explains the order. The test goes from a bare signature to a signature
   timestamp, then adds a DSS and a document timestamp. The last report
   reads `B-LTA`. The classifier checks for any valid document timestamp.
   Inspect the covered revision before attributing coverage to a specific
   signature or DSS update. Review [trust and revocation](2026-12-17-signature-evidence-and-edits.md)
   independently.

## Check the field and the page

An empty signature field sets the signatures-exist bit in `/SigFlags`.
Signing or timestamping ORs the flags with 3, preserving existing bits.
Test the field tree and page annotations separately after reopening.

| Case | Expected result |
|---|---|
| New signature or timestamp widget | The same widget reference appears in root `/Fields` and the target page's `/Annots`. A new timestamp uses a zero rectangle on page one. |
| Existing eligible timestamp field | Its original widget and rectangle survive. The field gains `/V` and moves from `Signatures` to `DocumentTimestamps`. The field and annotation counts stay unchanged. |
| Existing field of the wrong type, already filled, constrained by `/SV` or `/Lock`, or lacking a single widget on a page | Reject the target before creating a timestamp. An unmatched name follows the new-widget path. |

[Prepared-field tests](../../../test/doctimestamp-field.test.ts) exercise
reuse, the new invisible field and refusals. [Incremental signing tests](../../../test/sign-incremental-dirty.test.ts)
isolate an indirect `/Fields` array and an indirect `/Annots` array in
separate PDFs. A successful signature lookup alone misses a detached widget.

## Follow an incremental append

In [document.ts](../../../src/document.ts), `attachSigWidget` allocates
the merged widget and passes the same set of changed object numbers to
`attachWidget`, `ensureAcroForm` and `appendField` in
[formcreate.ts](../../../src/formcreate.ts). Record a new AcroForm and
the catalog that points to it. For existing indirect arrays record the
array object itself. A direct array changes its owner. Tracking allocations
alone loses in-place changes.

For a prepared field, `fillFieldValue` sets `/V` on the existing field and
records the field, its widget and the form. It appends no second widget.
Ordinary field creation resolves a dotted name and can append to a parent's
`/Kids`. It uses the normal [save path](2026-12-18-incremental-save.md).

## Run locally

```sh
npm test -- test/sign-doctimestamp.test.ts test/doctimestamp-field.test.ts test/sign-timestamp.test.ts
npm test -- test/sign-incremental-dirty.test.ts test/sign-incremental-survival.test.ts test/sign-encrypted.test.ts
```
