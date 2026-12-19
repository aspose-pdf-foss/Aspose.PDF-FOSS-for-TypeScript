# Interactive forms and XFA verification

Epic `1ygw` covers two AcroForm operations and three parts of dynamic
XFA layout. Start with the [workflow table](../../../README.md#choose-a-form-editing-workflow).
Keep the original bytes for each comparison. A PDF page, a projected
sheet and a converted page can have different content.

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

## D2 · Compare calculation with display

Run the [invoice example](../../../README.md#enable-custom-calculations-and-formats)
with and without custom mode on fresh forms. The unlisted total appears
in `notInOrder` in both runs. Only custom calculation stores `"108"`.
Custom formatting displays `"$108.00"` while the stored value stays unchanged.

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

## D4 · Check prototype inheritance before layout

[Local references](../../../README.md#resolve-local-xfa-prototypes)
resolve against the original declarations. Compare an ID, a named path
and an indexed tag path in the [prototype tests](../../../test/xfa-prototypes.test.ts).
Three draws inheriting 200 pt of height in a 300 pt area produce three
sheets. Check each local label in the projection and reopened conversion.
Repeat with a local UI choice, a replaced list and distinct repeated data
rows. Exercise a cycle separately from an expansion exceeding the load
limits. The latter must throw before the source changes.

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

## Focused tests

Run from the repository root.

```sh
npm test -- test/xfa-projection.test.ts test/aform-custom.test.ts test/save-recalculate.test.ts test/form-records.test.ts test/xfa-prototypes.test.ts test/xfa-barcode.test.ts test/barcode.test.ts
```
