# PDF-to-XLSX verification

Epic `cfgh` delivered the workbook writer and the two PDF export modes.
The [workflow guide](../../../README.md#choose-a-spreadsheet-workflow)
covers their public options. The [later conversion checks](2026-12-16-static-spreadsheet-conversion.md)
cover native value inference and stacked table presentation.

## SpreadsheetML package

The [writer tests](../../../test/xlsxpackage.test.ts) for `cfgh.1`
(`87dcb529`) inspect content types, relationships and ordered worksheet
parts. The [two-sheet fixture](../../../test/helpers/build-xlsx-sheets.ts)
uses a name containing quotes and an ampersand, followed by `第二`.
Open the ZIP with a reader that exposes formula cells. The first sheet
should have these values and types.

| Address | Observation |
|---|---|
| A1 and B1 | `00123` and `=1+2` are both strings. |
| C1 through F1 | A numeric 12.5, Boolean true, Boolean false and a blank. |
| G1 and H1 | Significant surrounding spaces and Unicode survive in G1. H1 is an empty string. |
| Z3 | `Across Z` anchors the range `Z3:AB4`. |

The writer uses zero-based coordinates internally. It rejects duplicate
sheet names, out-of-bounds cells, non-finite numbers, overlapping merges
and a populated cell covered by another cell's merge.

## Table selection and stitching

The [AutoTag continuation checks](2026-12-18-accessible-structure.md)
exercise `blmd.2` with and without presentation. Selecting page 2 alone
returns Books and 6. The repeated header remains visible in the PDF as
an artifact and contributes no worksheet row.

The [table export tests](../../../test/xlsxexport.test.ts) for `cfgh.2`
(`d172a09b`) and [tagged selection tests](../../../test/xlsxtaggedselection.test.ts)
check the difference between original page coordinates, logical group
numbers and destination addresses.

- On the [two-page register](../../../test/helpers/build-xlsx-table-pdf.ts),
  `pages: [2, 1, 2]` gives a single `T1` with `Register` at `A1:B1`,
  `00123` at A2 and `00456` at A3. The second page's repeated header
  reports page 2, local table 1 and row 1. A gap between selected pages
  breaks the continuation.
- With `stitch: false, tables: [2]` the result is still called `T1`.
  Its first data row now contains `00456` and `Final`. With no matches
  or `tables: []` the result is `Tables` and the callback gets `no-tables`.
  An explicit out-of-range logical number raises `RangeError`.
- The [nested fixture](../../../test/helpers/build-nested-table-pdf.ts)
  yields `T1`, `T2 (T1!B2)` and `T3 (T2!A2)` in that order. Their A1
  values are A, D and G. The tagged span fixture retains `B1:C1` and
  `A3:A4` while reporting PDF header metadata at its original position.
- Synchronous and asynchronous exports of the register produce identical
  bytes, progress events and omission reports. Both propagate the abort
  reason when the progress callback cancels the operation.

## Positioned page worksheets

The [page tests](../../../test/xlsxpages.test.ts) for `cfgh.3`
(`5856c0fe`) use the [local transcription](../../../test/helpers/build-xlsx-page-pdf.ts)
of the [pinned Go examples](../specs/2026-11-25-xlsx-page-sheets-design.md).
The comparison uses fixture expectations. It does not require a Go runtime.

| Fixture | Independent reader result |
|---|---|
| Table | Three columns, `Total` merged across `A4:B4` and literal quantity and currency strings. |
| Page 1 | `Report Title` above `Revenue`. The amount `1200` is text in a separate column. |
| Page 2 | `Second page` appears on its own sheet. |
| Added picture on each page | Both 2 × 1 images start at (762000, 2844800) and measure 457200 × 228600 in DrawingML EMUs. The package tests check that both placements share one media part. |

Selecting `[3, 2, 2]` after adding a blank third page yields `Page 2`
and `Page 3`. Selecting no pages yields a single empty `Pages` sheet
without a `no-tables` event. With the picture budget exhausted, the
page text survives and the callback identifies the source page.

## Reproduce the checks

Run from the repository root with the development dependencies installed.
The independent reader script also needs Python, openpyxl and Pillow.

```sh
npm test -- test/xlsxpackage.test.ts test/xlsxexport.test.ts test/xlsxpages.test.ts test/xlsxtaggedselection.test.ts test/xlsxtypedexport.test.ts test/xlsxpresentation.test.ts test/xlsxtablepresentation.test.ts test/xlsxtablematch.test.ts test/table-stitch.test.ts test/operation.test.ts test/readme-api.test.ts
python scripts/check-xlsx-package.py
```

On 16 December 2026, 77 tests passed in 11 files. The [reader script](../../../scripts/check-xlsx-package.py)
passed with openpyxl 3.1.5. All three README export examples compiled
and ran against local fixtures, including an aborted page export. The
additional probe below checks the selected group and both empty outputs.

```python
from io import BytesIO
from subprocess import check_output
from openpyxl import load_workbook

def export(options):
    source = """
    import { Document } from './src/index.ts';
    import { buildXlsxTablePdf } from './test/helpers/build-xlsx-table-pdf.ts';
    const doc = Document.Open(buildXlsxTablePdf());
    process.stdout.write(doc.ToXlsx(OPTIONS));
    """.replace("OPTIONS", options)
    data = check_output(["node", "--import", "tsx", "--input-type=module", "-e", source])
    return load_workbook(BytesIO(data), data_only=False)

book = export("{ stitch: false, tables: [2] }")
assert book.sheetnames == ["T1"]
assert list(book.active.values) == [("Register", None), ("00456", "Final")]
assert book.active["A2"].data_type == "s"
book.close()

for mode, title in [("tables", "Tables"), ("pages", "Pages")]:
    book = export("{ mode: '" + mode + "', pages: [] }")
    assert book.sheetnames == [title]
    assert book.active["A1"].value is None
    book.close()
```
