# Verify prepared signature fields

Use [the tagged approval form](../../../README.md#prepare-a-tagged-approval-form)
for the seven parts of `puep`. Keep the unsigned bytes for each trial.
For local tests use `buildSigner({ commonName: 'Test Reviewer' })` from
[the test helper](../../../test/helpers/build-signer.ts). Pass its
`certificate` and `privateKey` to [the approval example](../../../README.md#fill-the-reserved-approval).
The credential in this check is self-signed.

## Check the unsigned field

Reopen `prepareTaggedApproval()` before signing (`puep.1`). Compare
three views of `Review.Approval`.

| View | Expected result |
|---|---|
| `doc.Form.Get(name)` | A `Field` of type `'signature'` with one widget, no `/V` and a rectangle of `[72, 480, 260, 528]`. Assigning `Value` throws. |
| `doc.Signatures.find(s => s.name === name)` | `isSigned` is false. Read `seedValue` and `lock` here. There is no verification report yet. |
| [Widget and structure owner](../../../README.md#check-a-tagged-widget) | One page contains that widget. Its `Form` element points back to the same dictionary on page 2. |

Creation sets the SignaturesExist bit in `/SigFlags`. An empty field
does not by itself request AppendOnly. Check existing [indirect flags](2026-12-19-document-timestamps-and-fields.md#compare-direct-and-indirect-form-objects)
(`lgjq`) and [name depth](2026-12-30-field-creation.md#compare-creation-paths)
(`6900`) separately. For a copied field, repeat the [page checks](2026-12-24-tagged-pdf.md#signature-widgets-on-copied-pages)
before passing its full name to the signer.

## Read the seed value

`seedValue` writes an indirect `/SV` dictionary (`puep.2`). The
`required` names encode a bit mask, so compare sets after reopening.
In this example `reasons` reads back before `digestMethod`. Inspect
[the signing decisions](../../../src/sigseed.ts) separately (`puep.3`).
A refusal identifies the entry in `SeedValueError.entry`.

| Entry | Check when signing this field |
|---|---|
| `filter`, `v` | A required handler must be `Adobe.PPKLite`. The maximum supported seed processor version is 3. |
| `digestMethod` | An omitted digest takes the first supported choice. A required list must allow the selected digest. SHA256, SHA384 and SHA512 are supported. |
| `subFilter` | The first supported entry selects CMS (`adbe.pkcs7.detached`) or PAdES (`ETSI.CAdES.detached`). If required, an explicit choice must match that first supported entry. |
| `reasons` | With the example's required list, omit the reason or try `'Sent'` to reproduce a refusal. An empty required list or a single `'.'` prohibits giving a reason. |
| `legalAttestation`, `appearanceFilter`, `addRevInfo` | The signer supplies no legal attestation. It refuses a required named appearance or a requirement to embed Adobe revocation information. |
| `mdp` | Always binds. Use `Sign` for `'approval'` and `Certify` for a certification level. A stated certification level must match the seed. |
| `timestamp` | `timestamp.required` is independent of `required`. Supply a provider in the signing options to control the request. Otherwise a required HTTP(S) URL can be contacted. A suggestion alone makes no request. |
| `lockDocument` | A required `'true'` on an approval supplies `'no-changes'` when the field has no level. It conflicts with the example's `'form-fill'` level. A required `'false'` conflicts with `'no-changes'`. |

For `puep.6`, pass `cert` inside `seedValue` and compare
`entry.seedValue?.cert` after reopening.

```ts
import type { SeedCertValue } from '@asposefoss/pdf';

const cert: SeedCertValue = {
  subjectDN: [{ CN: 'Test Reviewer' }],
  keyUsage: [{ required: ['digitalSignature'] }],
  required: ['subjectDN'],
};
```

The outer `required` here belongs to `/Cert`. The inner list describes
one key-usage profile. `subject` and `issuer` accept arrays of DER
certificates. `url` and `urlType` describe enrolment. The reader drops
`/OID` and its bit. The caller must evaluate certificate constraints
before signing, including entries marked required. The [certificate
tests](../../../test/sigseed-cert.test.ts) check the stored representation.

## Compare later edits

On the original form, sign with `reason: 'Checked'`. The saved file
starts with the prepared bytes. Reopen it and check the same field,
page and object reference. Read `digestAlgorithm: 'sha384'` from
the approval report. Chain and revocation checks default to `'unchecked'`.

For each edit reopen the **same signed bytes**. Set the named field's
`Value`, save with `{ incremental: true }` and reopen before calling
`await doc.VerifySignatures()`. Select the `Review.Approval` report.

| Revision | `coversWholeFile` | `docMDP` | `fieldMDP` | `lockedFieldsChanged` |
|---|---|---|---|---|
| Signed form | true | ok | ok | `[]` |
| `Review.Note` set to `'Sent'` | false | ok | ok | `[]` |
| `Review.Total` set to `'150'` | false | ok | violated | `['Review.Total']` |

`integrity` and `signature` remained `'valid'` for the signed revision
in all three cases. The PDF 2.0 document level (`puep.7`) allows form
filling. The FieldMDP transform (`puep.4`) covers the total specifically.

- `action: 'include'` selects the named fields and descendants.
  `'exclude'` selects the complement. `'all'` takes no `fields` list.
  Check names yourself because creation allows references to future fields.
- To set just a document level use `{ action: 'include', fields: [], permissions: 'form-fill' }`.
  An empty list requires a level. Certification uses the stricter of the
  certification and field levels.
- For `puep.5` prepare a separate field **without** `seedValue` or `lock`.
  [Append a standalone timestamp](../../../README.md#prepare-a-timestamp-field).
  The entry moves to `DocumentTimestamps` and the widget keeps its owner.
  Either constraint on a prepared field causes `UnsupportedFeatureError`
  before the timestamp provider runs. A timestamp requested by `/SV`
  belongs to the signature itself.

## Focused tests

```sh
npm test -- test/signature-field-create.test.ts test/sigseed.test.ts test/sigseed-cert.test.ts test/sigseed-plan.test.ts test/sign-seed.test.ts
npm test -- test/siglock.test.ts test/sign-fieldmdp.test.ts test/sign-locklevel.test.ts test/doctimestamp-field.test.ts test/pdfua2-signature-alt.test.ts
```
