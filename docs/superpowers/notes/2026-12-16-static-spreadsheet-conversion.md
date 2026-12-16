# Static spreadsheet conversion verification

Epic `zn6r` closed on 3 December 2026. The [workflow guide](../../../README.md#choose-a-spreadsheet-workflow)
shows the public options. The checks below exercise the two directions
independently. They use stored formula results on import and extracted PDF
text on export. A single option, `interactiveForms: true`, enables both
[worksheet fields](2026-12-16-interactive-worksheet-forms.md) and supported
[viewer calculations](2026-12-04-live-worksheet-formulas-verification.md).

## Acceptance checks

| Issue and commit | Regression tests | Expected result |
|---|---|---|
| zn6r.1 · `0baac6bd` | [Workbook reader](../../../test/xlsxread.test.ts) | The relationships resolve Totals before Inputs despite their IDs and part names. Sparse cells, shared and inline strings, the merge at B7:D8 and the cached value at AD7 survive. Invalid cells carry source addresses. |
| zn6r.2 · `1975a3b7` | [Import](../../../test/xlsximport.test.ts), [fixed rows](../../../test/xlsxfixedrows.test.ts), [styles](../../../test/xlsxstyles.test.ts) and [pictures](../../../test/xlsxpictures.test.ts) | Reopen the output and check page order, cached text, merged geometry and picture positions. An oversized grid on a later sheet leaves the destination unchanged. |
| zn6r.3 · `25518ce3` | [Typed export](../../../test/xlsxtypedexport.test.ts) and [package XML](../../../test/xlsxpackage.test.ts) | Native values and display formats require explicit inference in table mode. Preserve identifiers, invalid dates and formula-like text. Sync and async output agree. |
| zn6r.4 · `6c554c9d` | [Stacking](../../../test/xlsxpresentation.test.ts), [cell appearance](../../../test/xlsxtablepresentation.test.ts), [grid matching](../../../test/xlsxtablematch.test.ts) and [tagged selection](../../../test/xlsxtaggedselection.test.ts) | Fill, alignment and emphasis survive when recoverable. Merges and pictures move with their rows. Diagnostics keep the original position. |

The sparse reader test can represent `XFD1048576` without allocating the
intervening cells. Rendering that coordinate would require an enormous grid.
The import test sets `maxContainerItems` to 256 and expects `ResourceLimitError`
before the first page from that workbook reaches the destination.

## Run the regression tests

From the repository root with development dependencies installed, run the
focused tests or use `npm test` for the full suite.

```sh
npm run typecheck
npm test -- test/xlsx test/readme-api.test.ts
```

The focused set includes [continuation and nested table handling](../../../test/xlsxexport.test.ts)
and [positioned pages](../../../test/xlsxpages.test.ts). Both are useful
controls when changing the table mapper. The [cfgh checks](2026-12-16-pdf-to-xlsx.md)
cover the base writer, source numbering, blank results and page picture
positions. The checks below concentrate on later type and style options.

## Inspect exported workbooks with openpyxl

Run `python scripts/check-xlsx-package.py` from the repository root using
Python with openpyxl and Pillow. The [script](../../../scripts/check-xlsx-package.py)
reads the generated ZIP bytes with formulas visible. For the
[two-table fixture](../../../test/helpers/build-xlsx-presentation-pdf.ts)
it checks three exports.

| Options | Workbook observed |
|---|---|
| `stitch: false` | Sheets `T1` and `T2`. The percentage and date remain strings. No cell pictures are added. |
| `stitch: false, stackTables: true, presentation: true, inferTypes: true` | One `Tables` sheet with merges `A1:B1` and `B5:C5`, blank row 4 and pictures anchored at `C2` and `A6`. |
| `mode: 'pages'` | Sheets `Page 1` and `Page 2` with literal text and absolute picture anchors. |

In the stacked result, `B2` holds `0.125` with format `0.00%` and a solid
blue fill. `B6` is 29 February 2024. The identifier `00123` and the string
`=1+2` stay literal in `A3` and `C3`. Both merged titles are bold and centered.

## Inspect imported pages with pypdf and PDFium

Run this Python code from the repository root. The [workbook fixture](../../../test/helpers/build-xlsx-import.ts)
puts Sales before Empty and End while ordering their parts differently.
The small page size forces Sales onto two pages. At 72 dpi the first two
samples check the merged fill inside and outside its right edge. The third
sample checks the blue picture on the continuation page.

```python
from io import BytesIO
from subprocess import check_output
from pypdf import PdfReader
import pypdfium2 as pdfium

source = """
import { Document, PageFormat } from './src/index.ts';
import { buildXlsxImport } from './test/helpers/build-xlsx-import.ts';
const doc = Document.New();
doc.AddXlsx(buildXlsxImport(), { format: PageFormat.custom(240, 100), margin: 10 });
process.stdout.write(doc.Save());
"""
data = check_output(["node", "--import", "tsx", "--input-type=module", "-e", source])
reader = PdfReader(BytesIO(data))
assert len(reader.pages) == 4 and not reader.get_fields()
text = [page.extract_text().split() for page in reader.pages]
assert sorted(text[0]) == sorted(["Sales", "Left", "Right", "42"])
assert text[1:] == [["Next"], [], ["Last"]]
pdf = pdfium.PdfDocument(data)
def pixel(page, x, y):
    return pdf[page].render(scale=1).to_pil().convert("RGB").getpixel((x, y))
assert pixel(0, 150, 34) == (255, 255, 0)
assert pixel(0, 162, 34) == (255, 255, 255)
assert pixel(1, 77, 19) == (0, 0, 255)
pdf.close()
print("Verified four static pages, cached value, merged fill and picture placement.")
```

The independent checks ran on 16 December 2026 with openpyxl 3.1.5,
Pillow 13.0.0, pypdf 6.21.4 and pypdfium2 5.13.0. These packages are
only used for verification.
