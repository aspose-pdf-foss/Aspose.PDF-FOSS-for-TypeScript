# Document timestamps and signature fields

The [timestamp example](../../../README.md#append-and-verify-a-document-timestamp)
uses a caller-supplied RFC 3161 provider. The regression tests use a local
test signer. They exercise token handling without contacting a timestamp
authority. Document timestamps shipped in `b8d6a1c0` (`zn6`). The shared
AcroForm helpers landed in `4d7b53c6` (`jp31`) and prepared timestamp
fields in `2ed36c96` (`puep.5`).

For a [prepared approval](2026-12-31-prepared-signature-fields.md#check-the-unsigned-field),
compare the seed and lock before signing. A mandatory timestamp in
`/SV` requests a signature timestamp. Use a separate unconstrained
field for a standalone document timestamp.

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
Use the [structural finding table](../../../README.md#interpret-structural-findings)
for both report types. [Content summaries and page comparisons](2026-12-30-signature-forensics.md)
belong to approval and certification reports.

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

### Compare the order of appends

Use the local provider in [the document timestamp tests](../../../test/sign-doctimestamp.test.ts).
Start each sequence from a saved Letter PDF containing `Sample`. Use an
approval with no embedded signature timestamp and call `AddValidationData()`
without callbacks for this comparison. After each step, save, confirm
that the whole previous file is still the prefix and reopen. Run
[inspectArchive](../../../README.md#compare-timestamp-coverage-across-revisions)
on those bytes.

| Saved sequence | Approval level | Valid standalone timestamps | Covers the whole file |
|---|---|---|---|
| Approval | `B-B` | None | None |
| Approval → DSS | `B-LT` | None | None |
| Approval → DSS → Archive | `B-LTA` | Archive | Archive |
| Archive alone | No signature report | Archive | Archive |
| Archive → Approval | `B-T` | Archive | None |
| Archive → Approval → DSS | `B-LTA` | Archive | None |
| Archive → Approval → DSS → Renewal | `B-LTA` | Archive and Renewal | Renewal |

These are the library's structural labels (`zn6`). The verifier considers
any valid document timestamp when assigning the level. It does not
compare the end of that timestamp's revision with the approval or DSS
revision. In the last row, `Archive` had nine later object changes and
`Renewal` had zero. Both had zero structural findings. Object counts
depend on the input. Several objects can change in one revision. The local
signer's chain was `unchecked` throughout.

### Retry a failed timestamp

Keep the last successful bytes outside the document. Open a new
`Document` from them for each attempt, as in [timestampRevision](../../../README.md#append-and-verify-a-document-timestamp).
For a retry use a working provider and reserve enough space for its
token. Only replace the retained bytes after checking the new report.

On `84703b1b`, repeat with an unused `Archive` name and with an empty
prepared field. Throw `Error('offline')` in the callback, then on a fresh
copy use the local provider with `placeholderBytes: 256`. Both failures
leave an incomplete value. A retry in that document reports an already
signed field, while saving and reopening produces no timestamp report.
Retrying from the original bytes with the default reservation succeeds.

For `milo` also test two appends on one open document. Sign `Approval`
or timestamp `Archive`, retain the successful `Save()` result, then let
the provider fail for `Renewal`. The next `Save()` lost the preceding
signed revision in both cases. Both verifiers returned empty arrays
on the second output. Keep the first result and discard the failed
instance.

Check `ro2y` independently after a **successful** append. On the open
instance the field can still have `isSigned === false` while the verifier
already returns a valid report. Reopen the successful bytes and check
the field's `isSigned`, `byteRange` and `coversWholeFile` there.

## Check the field and the page

An empty signature field sets the signatures-exist bit in `/SigFlags`.
Signing or timestamping ORs a direct integer with 3. Check [indirect
flags and form ownership](#compare-direct-and-indirect-form-objects) separately.
Test the field tree and page annotations separately after reopening.

| Case | Expected result |
|---|---|
| New signature or timestamp widget | The same widget reference appears in root `/Fields` and the target page's `/Annots`. A new timestamp uses a zero rectangle on page one. |
| Existing eligible timestamp field | Its original widget and rectangle survive. The field gains `/V` and moves from `Signatures` to `DocumentTimestamps`. The field and annotation counts stay unchanged. |
| Existing field of the wrong type, already filled, constrained by `/SV` or `/Lock`, or with a widget count other than one | Reject the target before creating a timestamp. Check page membership separately. |

[Prepared-field tests](../../../test/doctimestamp-field.test.ts) exercise
reuse, the new invisible field and refusals. [Incremental signing tests](../../../test/sign-incremental-dirty.test.ts)
isolate an indirect `/Fields` array and an indirect `/Annots` array in
separate PDFs. A successful signature lookup alone misses a detached widget.

### Check field names and page membership

Use the [test provider](../../../test/doctimestamp-field.test.ts) on two
Letter pages. Save an empty `Archive` signature field on page 2 at
`[72, 60, 240, 96]`. Reopen the original for each call and [locate the
widget](../../../README.md#check-the-prepared-widget-before-appending)
through the page annotations.

| `fieldName` | Annotation counts by page after reopening | Timestamp location |
|---|---|---|
| `Archive` | 0, 1 | Original rectangle on page 2 |
| `archive` | 1, 1 | Zero rectangle on page 1. `Archive` stays empty. |

Both outputs retain the original byte prefix. Both report a valid
timestamp, whole-file coverage and no structural findings. Those
results alone cannot establish placement. With a text field named
`Archive`, requesting that exact name throws `TypeError` before the
provider runs.

Check these cases for `Sign` and `AddDocumentTimestamp` as well.

- Remove only the widget with `RemoveAnnotation` and reopen a full save.
  The field still has a widget with `/P`. Both methods can fill it even
  when the two annotation counts are zero (`p8jj`).
- Reserve `Signature1` or `Timestamp1` as a text field. Automatic naming
  can duplicate it (`6dtk`). Check all names before adding a new field.
- An empty new name is accepted and `Case.Signed` becomes a single root
  `/T` (`31xz`). Create the hierarchy with `AddSignatureField` before
  saving, then supply the existing full name when appending.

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

### Compare direct and indirect form objects

For `jp31`, start with a Letter page and a text field `Name` containing
`Ada`. Save a full revision, reopen and append `Review` with `Sign` or
`AddDocumentTimestamp` in separate runs. Use the local signers from the
[append tests](../../../test/sign-incremental-dirty.test.ts) and
[timestamp tests](../../../test/doctimestamp-field.test.ts).
Compare the original byte prefix, then [check the saved widget](../../../README.md#check-a-saved-signature-widget)
on page 1 and run the matching verifier. Start with `/SigFlags 0`.

| Form dictionary | `/Fields` | Reopened result |
|---|---|---|
| Indirect | Direct or indirect | Both fields, two annotations, one report for `Review` and flags 3 |
| Direct | Direct | Only `Name`, two annotations, no report and flags 0 |
| Direct | Indirect | Both fields and one report, but stale flags |

The prefix and `Ada` survived throughout. For a direct dictionary use
`doc.catalog().set('AcroForm', doc.Form.Dict)` before the initial full
save in a repository fixture. To move an array out of its owner, assign
`doc.allocObject(doc.resolve(owner.get(key)))` to that key. Test
`/Annots` on the page independently of `/Fields` on the form.
An indirect array has its own entry in the delta. A direct dictionary
needs the catalog rewritten for changes to its direct entries (`d2ez`).
Filling a prepared `Review` can preserve its one widget and report while
still losing the flag update.

Check flag resolution separately (`lgjq`). On an indirect form store
`/SigFlags` as an indirect integer 2 (`AppendOnly`). Reopen, call
`AddSignatureField` and fully save. The result is 1 instead of the 3
obtained with direct 2. A full rewrite isolates this from the incremental
catalog problem.

## Run locally

```sh
npm test -- test/sign-doctimestamp.test.ts test/doctimestamp-field.test.ts test/sign-timestamp.test.ts
npm test -- test/sign-incremental-dirty.test.ts test/sign-incremental-survival.test.ts test/sign-encrypted.test.ts
```
