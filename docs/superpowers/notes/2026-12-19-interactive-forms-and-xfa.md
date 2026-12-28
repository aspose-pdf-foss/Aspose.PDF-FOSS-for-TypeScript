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
