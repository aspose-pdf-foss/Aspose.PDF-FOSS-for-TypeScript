# Interactive forms and XFA verification

Epic `1ygw` covers two AcroForm operations and three parts of dynamic
XFA layout. Start with the [workflow table](../../../README.md#choose-a-form-editing-workflow).
Keep the original bytes for each comparison. A PDF page, a projected
sheet and a converted page can have different content.

| Question | Read first | Check again after the operation |
|---|---|---|
| Which pages does the user see? | `doc.Pages` and `doc.GetXfaPages()` | Compare the original placeholder with the projected text and pixels. |
| Which value is stored? | `field.Value` | Read `GetFormattedValue(options)` separately and reopen the saved PDF. |
| Which answers carry over? | Template values before creating the iterator | Compare a missing property, a null and a supplied value on different rows. |
| Which barcode is encoded? | Current dataset or saved value and inherited settings | Compare the label with a decoded scanline. |

For [hybrid forms](2026-12-19-form-removal-and-flattening.md#hybrid-form-comparison),
compare the AcroForm and XFA values separately. Whole-form flattening
drops the XFA entry along with the rest of the AcroForm.

## Dynamic layout and conversion

For epic `164g`, run [`inspectXfaLayout`](../../../README.md#compare-projected-and-converted-pages)
on fresh input bytes with the default conversion options. Keep the report
from the conversion and count fields again after reopening. The original
dynamic forms below have one PDF placeholder each. The two derived cases
use [`deriveVariant`](../../../test/helpers/xfa-dynamic.ts) on OPM 1644.

| Dynamic input | Projected, created and painted pages each | Positioned | Bare | Saved fields |
|---|---:|---:|---:|---:|
| [OPM 1644](../../../test/fixtures/xfa-dynamic/opm1644.pdf) | 2 | 61 | 0 | 61 |
| `header` | 2 | 61 | 0 | 61 |
| `pages` | 4 | 85 | 0 | 85 |
| [DD 2875](../../../test/fixtures/xfa-dynamic/dod-dd2875.pdf) | 3 | 79 | 0 | 79 |
| [DD 1494](../../../test/fixtures/xfa-dynamic/dod-dd1494.pdf) | 14 | 311 | 86 | 397 |

All five saved files passed `qpdf --check`. Each report had `xfaRemoved: true`,
`dataOnly: false` and a page replacement warning. Inspect `skipped` by
`what` and `name`. The [packet decoder](../../../src/xfapacket.ts) can report
the opening and closing XDP wrapper fragments separately because neither
is a complete XML element. Check the template and datasets independently.
The [chrome tests](../../../test/xfa-chrome-oracle.test.ts) compare text,
button captions and borders. `chromePages` alone says nothing about a
particular caption.

### Repetition, page masters and field names

- For `164g.1`, `164g.5` and `bkdi`, compare [IRS 1040](../../../test/xfa-flow-oracle.test.ts)
  with DD 2875. The IRS form has 159 positioned and 40 flowed source
  fields. On the intact hybrid all 199 reconcile. To test placement from
  the template, the tests remove existing fields on a separate copy.
  DD 2875 exercises wrapping after a line of mixed heights.
- For `164g.2`, `164g.3`, `164g.6` and `164g.7`, use the [three OPM variants](../../../test/fixtures/xfa-dynamic/PROVENANCE.md#the-three-variants).
  Without a text measurer the [geometry comparison](../../../test/xfa-dynamic-oracle.test.ts)
  covers 42, 42 and 52 boxes. The public converter measures growable
  content too. In `pages`, follow `OF1644[0].Page2[i].SectionIV[0].Row3[0].FieldQ1FinInst[0]`
  for indices 0 through 2. Pages 2 through 4 retain `Bank 1` through `Bank 3`.
- For `164g.4`, `164g.8`, `164g.10` and `164g.24`, compare [master and body geometry](../../../test/xfa-master-oracle.test.ts).
  DD 1494 has 301 body fields in the pdf.js comparison. The conversion
  table counts all reported fields. DD 2952 uses three different page
  areas. DD 350 repeats the same master on four pages. Use the
  [hybrid tests](../../../test/xfa-real.test.ts) for template geometry.
  Direct conversion of DD 350, DD 1155, DD 3183 and DD 3207 raises
  `UnsupportedFeatureError` because of signature fields.
- For `164g.33`, `164g.37` and `164g.39`, count named draws when resolving
  occurrence indices. Keep unnamed radio members. Compare button export
  values in [`/Opt`](../../../test/form-button-opt.test.ts) with the indexed
  appearance states and read the selected value back through `doc.Form`.

### Pagination and measurement checks

Use the [Reader captures](../../../test/fixtures/xfa-adobe/PROVENANCE.md)
for the behaviours below. The repository holds 184 numbered `t` PDFs,
15 qualified `q` PDFs and 10 nested `n` PDFs. Some captures record cases
outside the automated comparisons. The [pdf.js fixtures](../../../test/fixtures/xfa-dynamic/PROVENANCE.md)
and [Designer widgets](../../../test/fixtures/xfa/PROVENANCE.md) provide
separate evidence. Agreement on one producer cannot establish general
XFA conformance.

| Issues | Compare |
|---|---|
| `164g.9`, `164g.22` | [Simplex and duplex page selection](../../../test/xfa-adobe-qualified-oracle.test.ts), [nested and relevant sibling sets](../../../test/xfapage-nested.test.ts). Check the chosen area on each page. |
| `164g.11`, `164g.19`, `164g.20`, `164g.21` | [Positioned splits](../../../test/xfa-adobe-oracle.test.ts) with `keep intact="none"`, margins and a position inside a split top-to-bottom chain. A default positioned child can overflow an empty area. |
| `164g.12`, `164g.25` | Check horizontal items at the cut, including a splittable subform, and whole table rows with the original column widths. Each fragment keeps both margins. |
| `164g.13`, `164g.26`, `164g.27` | [Field fragments](../../../test/xfaconvert-split-field.test.ts) inside a chain and [directly in a content area](../../../test/xfapage.test.ts). Compare insets, captions, line bottoms, first-piece orphans and remaining widows across the whole value. Non-text controls move whole. |
| `164g.14`, `164g.28` | [Keep rules](../../../test/xfapage-keep.test.ts) for adjacent siblings. Test a following split field whose first piece fits and a pair too tall for an empty area. |
| `164g.15`, `164g.16`, `164g.29`, `164g.31` | [Leaders and trailers](../../../test/xfa-leaders.test.ts) at a break, after a trailing break and on overflow. A bookend belongs to one instance, even when it splits. |
| `164g.30` | [Overflow targets](../../../test/xfa-adobe-target-oracle.test.ts) naming another content area. Compare page coordinates when the area changes without a new page. |
| `164g.17`, `164g.18`, `164g.23`, `164g.32` | [Text measurement](../../../test/xfatext.test.ts) with preserved spaceruns, U+2028 line breaks and U+2029 paragraph breaks. Compare line heights using the font size and any stated line height. |
| `164g.34`, `164g.35`, `164g.36`, `164g.38` | [Real form rectangles](../../../test/xfa-real.test.ts) for left captions, millipoint rounding and captions without a reserve. Compare DD 3019's six known 0.001 pt offsets separately from seven fields lacking a measurable caption. |

```sh
npm test -- test/xfa-dynamic-oracle.test.ts test/xfa-master-oracle.test.ts test/xfa-chrome-oracle.test.ts test/xfa-flow-oracle.test.ts test/xfa-real.test.ts
npm test -- test/xfa-adobe test/xfapage test/xfaconvert test/xfatext test/form-button-opt.test.ts
```

## D1 · Read a dynamic layout

Run the [projection example](../../../README.md#read-dynamic-xfa-pages)
on [OPM Form 1644](../../../test/fixtures/xfa-dynamic/opm1644.pdf).
Expect two sheets numbered 1 and 2. Look for “CHILD CARE PROVIDER
INFORMATION” on the first and “Signature of Provider” on the second.
At half scale each raster measures 306 × 396 pixels. Check the original
one-page placeholder, packet identity and saved bytes separately.

[Projection tests](../../../test/xfa-projection.test.ts) exercise both
packet arrays and single XDP streams. Hold the first snapshot across a
[dataset edit](2026-12-18-xfa-data-and-events.md). The new text and raster
belong to the next snapshot. A hybrid with fields returns an empty array
before decoding its template. A layout that exceeds a resource limit
throws and leaves the source pages intact.

The [implementation](../../../src/document.ts) freezes the array and
each sheet. Check `Number`, `GetText`, `ToPixels`
and `ToImage` on the projection. Read annotations and editable fields
from a converted copy. Two consecutive calls without an edit return
the same array on OPM 1644. Neither call runs conversion events.

### Export the previewed form

On OPM 1644 (`1ygw.1`), compare the projected sheets at half scale with
and without `annotations: false`. Both buffers match their counterparts.
The projection has incorporated the widget appearances into page content.
Keep those two sheets and compare the document methods below before and
after default conversion on a copy.

| Read | After preview | After conversion |
|---|---|---|
| Fresh `GetXfaPages().length` | 2 | 0 |
| `ToSvgBundle().entryPoints` | `page-1.svg` | `page-1.svg`, `page-2.svg` |
| `ToHtmlBundle({ split: true }).entryPoints` | `page-1.html` | `page-1.html`, `page-2.html` |
| `RecognizeText` with default selection and force off | One skipped page | Two skipped pages |

Use an engine whose `recognize` returns an empty list. All skips should
say `has-text`, including the placeholder. Check the [OCR and bundle
selection rules](2026-12-30-inspection-and-output.md#locate-recognized-text)
on a regular PDF separately.

## D2 · Compare calculation with display

Run the [invoice example](../../../README.md#enable-custom-calculations-and-formats)
with and without custom mode on fresh forms. The unlisted total appears
in `notInOrder` in both runs. Only custom calculation stores `"108"`.
Custom formatting displays `"$108.00"` while the stored value stays unchanged.

Compare three independent report entries. `changed` records a write,
`notInOrder` identifies an omission from `/CO`, and `unrecognised`
reports a failed calculation. An unlisted field can also appear in
`changed`. A successful second pass over the same inputs can leave
`changed` empty.

- In the [custom action cases](../../../test/aform-custom.test.ts), reverse
  the calculation order and mix native and custom dependencies. Check
  `changed` for one write per changed field. A failed dependency preserves
  its reader's old value. Distinguish cycle members from dependent fields.
- Lower each limit separately. Check `unrecognised[].reason` on calculation
  and raw text fallback during bulk appearance generation. Each operation
  shares its budget across fields. Compare the [save-time pass](../../../test/save-recalculate.test.ts)
  and [XFA events](2026-12-18-xfa-data-and-events.md#saved-values-and-conversion-events)
  separately.

## D3 · Reopen each filled copy

The [receipt example](../../../README.md#fill-a-pdf-template-from-records)
produces two one-page PDFs with no remaining fields. In the combined PDF,
check both pages and edit `client.note_2`. Reopen it and verify that
`client.note` still holds `Pickup`.

The [record tests](../../../test/form-records.test.ts) also use a
[two-page template](../../../test/helpers/build-form-template.ts).
Change the original inside a generator and compare an omitted column,
`undefined` and `null`. A bad keep name fails before the first row.
An invalid field assignment on a later row stops iteration. Check its
one-based row number, the field name and the earlier copy. For a combined
result, occupy `client.note_2` first. The second row's note becomes
`client.note_3` on page four under the [merge policy](../../../README.md#split-and-merge-documents).
Verify its widget and value after saving.

For a template created with `AddHtml`, [compare a translated field](2026-12-18-form-template-editing.md#check-a-transformed-html-field)
in a flattened record and one with `keepFields`. The full answer
survives in different places even though the printed areas match.

### Calculate and flatten one invoice per row

Run [`invoicePdfs`](../../../README.md#calculate-each-invoice-before-flattening)
on the [custom calculation template](../../../README.md#enable-custom-calculations-and-formats)
before closing it. Keep `Qty`, `Price` and `Total`. Omitting `Price`
from a row keeps the original 10. Omitting it from `keepFields` removes
the field before the helper can read it.

| Quantity | Stored total after recalculation | Text on the reopened page |
|---|---|---|
| 12 | `108` | `$108.00` |
| 5 | `50` | `$50.00` |

Both PDFs should have no fields. Set the starting total to `stale`
to check that both calculations write a new value. The original form
should still hold `stale`. The [record implementation](../../../src/formrecords.ts)
creates each copy before assigning values and flattening. Combined
output merges those copies without an intervening calculation callback.

Narrow `Total` to `[36, 640, 66, 664]` and repeat. Both complete amounts
still extract from the flattened copies. Inspect the printed currency
and decimals at the right edge before accepting the template.

### Check calculations after a merge

For `1ygw.2` and `1ygw.3`, run [combinedInvoices](../../../README.md#calculate-each-invoice-before-flattening)
with the same template. Reopen the result and read each page separately.
Expect two pages, the amounts above in row order and no fields.

For an editable comparison use `output: 'combined'` with the same three
names in `keepFields`. Start with `stale` in the total, save and reopen
before calling `Form.Recalculate({ customScripts: true })`.

- In the original example `GetJavaScripts()` returns no `pricing` entry
  after merging. Both actions still call `price`. Expect two
  `unsupported` reasons and unchanged totals (`0kzi`).
- Replace the calculation on the template with
  `event.value = getField('Qty').value * getField('Price').value;`.
  This removes the helper and the discount. The independent totals are
  120 and 50. The merged form currently reports success and writes 120
  twice (`jxq5`). Inspect `Qty_2` and the literal field names in the
  second action. Compare the [copied field rules](../../../README.md#check-copied-fields-and-navigation).

## D4 · Check prototype inheritance before layout

[Local references](../../../README.md#resolve-local-xfa-prototypes)
resolve against the original declarations. Compare an ID, a named path
and an indexed tag path in the [prototype tests](../../../test/xfa-prototypes.test.ts).
Three draws inheriting 200 pt of height in a 300 pt area produce three
sheets. Check each local label in the projection and reopened conversion.
Repeat with a local UI choice, a replaced list and distinct repeated data
rows. Exercise a cycle separately from an expansion exceeding the load
limits. The latter must throw before the source changes.

Use the [barcode prototype example](../../../README.md#resolve-local-xfa-prototypes)
in [`barcodeForm`](../../../test/helpers/xfa-barcode-cases.ts) with
`<Batch>Batch-19</Batch>`. The local `barcode` element overrides
`textLocation` and keeps the inherited `type` and `moduleWidth`.
Check the label above the bars. Replace the local `barcode` with
`textEdit` to check a different UI choice. The alternate control
replaces the inherited barcode. Inspect the converted field list.

### Check a barcode after editing its data

Keep the first projected sheet from the `Batch` example above. Call
`SetXfaDatasetValue('Form[0].Batch[0]', 'Batch-20')`, then request the
projection again. The earlier label stays `Batch-19`. The new label
reads `Batch-20`. Call `ConvertXfaToAcroForm()` on the edited document.
Expect `pagesCreated` and `chromePages` to be 1, `xfaRemoved` to be true
and both `fields` and `skipped` to be empty.

Reopen the saved PDF. Page 1 extracts `Batch-20` and its entire
`ToPixels({ scale: 2 }).data` buffer matches the second projection.
This tests the inherited control and updated drawing. The independent
decode below uses the original `Batch-19` input with the label hidden.

For `1ygw.4` and `1ygw.5`, check the output type before proceeding to
record filling. After this barcode-only conversion the XFA entry is
gone but there are no terminal fields to fill. Calling `FillFormRecords`
on the result raises `UnsupportedFeatureError` before reading a row.
To print different labels, set the dataset on a fresh copy for each
record before converting. An AcroForm text edit cannot change painted bars.

## D5 · Compare the barcode pixels

The [barcode tests](../../../test/xfa-barcode.test.ts) compare eight
symbols in projection and again after conversion, save and reopen.
The [ZXing record](../../../test/fixtures/barcode-zxing/PROVENANCE.md)
explains how the 16 reference rows were independently decoded. Ordinary
tests compare the rendered rows to those recorded hashes without Java.

- A barcode-only body with hidden text can produce an empty text string,
  one created page, one painted page and no AcroForm fields. Check ink.
- Compare a missing scalar with an explicit empty value. Only the missing
  value can inherit the default. Check `skipped` for an invalid symbol.
- A calculated barcode reads `OLD` in projection and `42` after conversion
  with events enabled in the calculation fixture. Check the printed label
  separately from the scanlines. See [supported symbols](../../../README.md#render-linear-xfa-barcodes).

The [recorded inputs and payloads](../../../test/fixtures/barcode-zxing/PROVENANCE.md#xfa-labels-and-scanlines)
use hidden labels. Repeat with labels enabled for mixed-case Code 39
and EAN-13 without a supplied check digit. For `idbn`, compare
`code128C` and `code128B` using `123`, `ABC` and `00123456`.
The first two use set B in both variants. The third uses digit pairs
only in set C. Check the first bars and the total width, since text
extraction alone returns the same input for either set.

## Focused tests

Run from the repository root.

```sh
npm test -- test/xfa-projection.test.ts test/aform-custom.test.ts test/save-recalculate.test.ts test/form-records.test.ts test/xfa-prototypes.test.ts test/xfa-barcode.test.ts test/barcode.test.ts
```
