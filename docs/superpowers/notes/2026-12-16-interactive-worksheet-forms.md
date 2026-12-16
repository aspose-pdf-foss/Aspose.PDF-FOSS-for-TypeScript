# Interactive worksheet forms after saving

Epic `bd9s` builds on the [static worksheet layout](2026-12-16-static-spreadsheet-conversion.md).
The [interactive import guide](../../../README.md#import-worksheets-as-interactive-forms)
shows how to convert a workbook and inspect the resulting fields. A saved
value, a visible appearance and a working calculation require separate checks.

## Field placement and ownership

`bd9s.1` shipped in `ca8694a5`. The [layout tests](../../../test/xlsxlayout-fields.test.ts)
distinguish numeric zero from the string `001`, a Boolean constant from
a Boolean formula result, and a missing cache from an invalid numeric cache.
The visible part of a merged field keeps the original address. A hidden
anchor produces no widget.

The [paginated widget tests](../../../test/xlsx-widget-pages.test.ts)
put `S0_B1` and the merged `S0_A2` on separate pages. Each field owns one
widget, its `/P` points to the right page and that page lists it in `/Annots`.
The label `Rate` stays in page text. After editing `25%` to `50%` and
reopening, the widget appearance contains the new percentage and the old
value is absent. Additional fixtures check small font sizes, hard line
breaks, repeated spaces and alignment.

The [repeated import tests](../../../test/xlsx-interactive-import.test.ts)
start with an existing field and a branch that conflict with incoming names.
Two workbook imports use suffixes `_2` and `_3`. Editing one copy leaves
the others unchanged. A page-tree limit or an excessive grid on a later
sheet leaves the original destination pages and fields intact.

## Calculation order and fallbacks

`bd9s.2` shipped in `205d052e`. The [live formula tests](../../../test/xlsx-live-formulas.test.ts)
save and reopen a workbook containing a forward reference. The AcroForm
calculation order is `S0_A3`, `S2_C2`, `S2_B2`. A second import adds a
separate sequence with `_2` suffixes and its own operands.

- [Expression tests](../../../test/xlsxformula.test.ts) exercise operator
  precedence, quoted sheet names, range bounds and rejected syntax.
- [Grouped formula tests](../../../test/xlsx-formula-groups.test.ts)
  check that cached array and data-table results stay read-only and
  that an unsupported dependency cannot become an editable input.
- [Action tests](../../../test/xlsxformulaaction.test.ts) cover typed
  values, formatted precision, invalid arithmetic and recovery. Extracting
  a result without its input keeps its display, even if the destination
  happens to have a field with the missing input's name.
- The [diagnostic examples](../../../README.md#review-worksheet-formula-diagnostics)
  distinguish a supported formula with no cached value from a cached
  result without a working calculation. For example, an uncached `9+1`
  starts empty with an action. A cached `VLOOKUP` and a dependent formula
  keep their saved values without actions. An independent chain can still run.

## Reproduce the checks

From the repository root with development dependencies installed, run the
focused tests. On 16 December 2026, 129 tests passed in 12 files.

```sh
npm test -- test/xlsx-interactive-import.test.ts test/xlsx-widget-pages.test.ts test/xlsxlayout-fields.test.ts test/xlsx-live-formulas.test.ts test/xlsx-formula-groups.test.ts test/xlsxformula.test.ts test/xlsxformulaaction.test.ts test/xlsximport.test.ts test/xlsxread.test.ts test/aform-recalc.test.ts test/appearance.test.ts test/readme-api.test.ts
```

Both README examples compiled and ran on the [local workbook fixture](../../../test/helpers/build-xlsx-import.ts).
The saved PDF contained three pages and four fields. The second fixture
exercised all four formula diagnostic reasons in the guide.

### Verify PDF objects independently

This optional Python check uses pypdf 6.21.4. Run from the repository root.
It checks both directions of page ownership, nonempty normal appearances,
read-only flags, stored values, calculation actions and their order. The
first sheet is Sales, the second is empty and the third is End.

```python
from io import BytesIO
from subprocess import check_output
from pypdf import PdfReader

source = """
import { Document } from './src/index.ts';
import { buildXlsxImport } from './test/helpers/build-xlsx-import.ts';
const row = '<row r="2"><c r="A2"><v>2</v></c>'
  + '<c r="B2"><f>IF(C2&gt;43,C2*2,0)</f><v>88</v></c>'
  + '<c r="C2"><f>SUM($A$2,Sales!$A$3)</f><v>44</v></c></row>';
const doc = Document.New();
doc.AddXlsx(buildXlsxImport(row), { interactiveForms: true });
process.stdout.write(doc.Save());
"""
data = check_output(["node", "--import", "tsx", "--input-type=module", "-e", source])
reader = PdfReader(BytesIO(data))
form = reader.root_object["/AcroForm"]
fields = {ref.get_object()["/T"]: ref.get_object() for ref in form["/Fields"]}
assert len(reader.pages) == 3
expected = {
    "S0_A3": (1, "42", True),
    "S2_A2": (3, "2", False),
    "S2_C2": (3, "44", True),
    "S2_B2": (3, "88", True),
}
assert set(fields) == set(expected)
for name, (page, value, locked) in expected.items():
    field = fields[name]
    widget = field.get("/Kids", [field])[0].get_object()
    owner = reader.pages[page - 1]
    assert widget.raw_get("/P") == owner.indirect_reference
    assert widget.indirect_reference in owner["/Annots"]
    assert widget["/AP"]["/N"].get_data()
    assert field["/V"] == value
    assert bool(field.get("/Ff", 0) & 1) == locked
    if locked:
        assert field["/AA"]["/C"]["/S"] == "/JavaScript"
    else:
        assert "/C" not in field.get("/AA", {})
order = [ref.get_object()["/T"] for ref in form["/CO"]]
assert order == ["S0_A3", "S2_C2", "S2_B2"]
print(order)
```

### Compare an input edit across environments

The [December 4 PDF.js record](2026-12-04-live-worksheet-formulas-verification.md)
documents the browser version and actual widget edits. The December 16
check used Node to supply a field lookup and calculation events to the
actions generated from the controlled fixture above. It replayed the saved
`/CO` order. This simulation does not establish support in another viewer.

| Operation | End!A2 | End!C2 | End!B2 |
|---|---:|---:|---:|
| Reopen the initial PDF | 2 | 44 | 88 |
| Assign `Value` and run `Form.Recalculate()` | 8 | 44 | 88 |
| Assign `Value` and run `Form.Recalculate({ customScripts: true })` | 8 | 44 | 88 |
| Commit 8 in PDF.js or simulate the generated actions | 8 | 50 | 100 |
| Commit 0 in PDF.js or simulate the generated actions | 0 | 42 | 0 |

Both TypeScript calls reported all three generated calculations in
`unrecognised`. The second call reported `unsupported` for each. To
repeat the viewer check, save the probe's `data` bytes to a new PDF.
Open that file in a supporting viewer, edit the input on page 3 and move
focus out of the field after each change. Check the two results
independently of the visible input.
