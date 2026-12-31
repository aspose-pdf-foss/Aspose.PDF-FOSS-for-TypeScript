# Verify AcroForm data and paper barcodes

For `2srz`, start with the same PDF for each import. Compare the field
values after reopening, the payload a scanner would receive and the
appearance a reader would see. Changing any one of these can leave the
others unchanged. Measurements below use the implementation at `194e4a79`.

For a service collecting new answers, [validate a flat answer object](2026-12-31-form-contracts.md#compare-the-schema-with-assignments)
before filling. The schema describes editable field values. Form data
exports can also contain file information and use export filters.

## Compare import results

Run the [order example](../../../README.md#import-and-export-form-data-as-json)
for `2srz.1` and `2srz.2`. Before closing the two destinations, save
each one and reopen its bytes. Both reports list `Order ID`, `paid`
and `tags` in order. Both copies contain `'007'`, `true` and
`['a', 'b']`. The JSON report also gives `sourceFile: 'order.pdf'`.

Use fresh destinations for each change.

| Input | Result to check |
|---|---|
| JSON with `Order ID` set to `"011"`, then a numeric value for `paid` | `PdfParseError` before the first change. A number is invalid even for a text field. |
| Same first entry, then `paid` with `type: 'text'` and `value: 'no'`, then a field named `other` | Only `Order ID` imports. The skips identify a type mismatch and a missing field. |
| XML with `<Order_ID xfdf:original="Order ID">` | Check the original name after decoding. Keep the namespace declaration from the example. |
| Two sibling `tags` elements | One imported name and two selected exports. The displayed label for `a` is Alpha. |
| JSON `[]` and XML `<tags/>` on copies with two selections | JSON clears both. XML reports `choice field has no option ''` and the saved selections remain (`mqha`). |

Use [the radio fixture](../../../test/formxml.test.ts) to distinguish
an export from a widget's appearance state. Compare the
[FDF and XFDF results](2026-12-18-form-template-editing.md#fdf-and-xfdf-field-values)
on the same form. Check the [file helpers](../../../test/node-formdata.test.ts)
with a separate output path so a second import starts from the same
source. AcroForm XML and [native XFA answers](2026-12-18-xfa-data-and-events.md)
have separate writers.

## Measure the printed matrix

For `2srz.3`, reopen the [two labels](../../../README.md#size-pdf417-and-data-matrix-symbols)
and render at `scale: 2`. The page is 792 points tall. The left edge
of each placement is 36 points. For a model with `rows` rows, margin
`q` and row height `rh`, sample row `r` and column `c` from the top left.
Each module width is four pixels. With the placement bottom at `y`
points the device coordinates are

```text
xPixel = floor(72 + 4 * (q + c + 0.5))
yPixel = floor(2 * (792 - y) - 4 * (q + (rows - r - 0.5) * rh))
```

Compare the red byte at `yPixel * stride + 4 * xPixel` with 128. A
lower value means dark. All 600 PDF417 cells at `y = 700` and all 256
Data Matrix cells at `y = 650` matched the respective `dark` arrays.
The saved page contains one 34 × 10 one-bit mask. The PDF417 rectangles
remain vector paths.

The [placement test](../../../test/barcode-2d-place.test.ts) exercises
both render modes. Agreement with the model checks placement. For
independent evidence of decodability, use the [ZXing captures](../../../test/fixtures/barcode-zxing/PROVENANCE.md)
and [writer comparisons](../../../test/barcode-zxing.test.ts).
The two README labels were checked against their matrices here.

## Check what the barcode carries

Run the [paper field example](../../../README.md#add-a-paper-forms-barcode)
for `2srz.4`. Its tab data reads `Yes\t7`. Sorting puts `paid` first and
numeric conversion drops the leading zeros from `ref`. For JSON, check
the boolean and the string `"007"`. Leave a checkbox unchecked and
compare with a normal JSON export. The JSON barcode keeps the empty
answer and omits option lists. With `encoding: 'value'`, supply the
string directly and omit `fields`.

For the [export filter](../../../README.md#exclude-fields-from-form-data-exports)
check, replace `paid` with a text field named `memo`, value `local` and
`exportable: false`. Save, reopen and run both JSON and XML exports
with `respectNoExport: true`. Repeat with tab and JSON barcodes.

| Barcode settings | Does the saved symbol carry `local`? | Does the filtered file contain `local`? |
|---|---|---|
| Default field selection | Yes | Yes, in `slip` |
| `fields: ['ref']` | No | No |
| Default selection and `exportable: false` on `slip` | Yes | No |

The filter checks each field independently (`45ee`). Inspect the
decoded field value as well as the list of exported names. The
[Reader probes](../../../test/fixtures/paper-barcode/PROVENANCE.md)
cover tab calculation. They cannot establish how Acrobat Pro would
encode the resulting bytes.

## Preview before saving

For `2srz.5`, compare `preview` with the PNG from the reopened
`printed` bytes in the example. They matched byte for byte. The first
refresh lists `slip` in `updated`. An immediate second refresh lists
nothing. Inspect `notRecomputed` for capacity, script or lock failures.

In [the stale field test](../../../test/paper-barcode-render.test.ts),
compare the symbol before and after the raw source value edit. Check
that the barcode's stored value and appearance, object count and
modification flag stay unchanged across PNG, SVG and HTML rendering.
With a field tree deeper than the configured limit, compare the stored
appearance instead. Explicit form access still enforces the limit.

For `2srz.6`, check [fixed HTML](../../../test/html-forms-barcode.test.ts)
with `forms: true`. The example gives controls for `ref` and `paid`,
and no input named `slip`. Check the painted modules as well. A
recognised barcode should remain visible until annotations are hidden.
An unreadable `/PMD` can leave an ordinary text field. Compare all
[three HTML backdrops](2026-12-18-html-export.md).

## Compare the HTML controls

After a PDF round trip, [compare each choice with the generated options](../../../README.md#check-the-exported-fields).
An editable combo can lose a custom value and a list box can lose its
multiple-selection behaviour. Also [check hidden fields and placement](2026-12-18-html-export.md#check-control-geometry-and-visibility)
before sharing HTML. Barcode widgets retain their appearance when
annotations are enabled.

## Run the focused tests

```sh
npm test -- test/formjson.test.ts test/formxml.test.ts test/node-formdata.test.ts
npm test -- test/barcode-zxing.test.ts test/barcode-2d-place.test.ts test/barcode-bytes.test.ts
npm test -- test/barcode-field.test.ts test/paper-barcode-refresh.test.ts test/paper-barcode-oracle.test.ts test/paper-barcode-render.test.ts test/paper-barcode-review.test.ts test/html-forms-barcode.test.ts
```
