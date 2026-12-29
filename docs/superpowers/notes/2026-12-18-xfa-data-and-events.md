# Native and calculated XFA verification

See [the scope decisions](2026-12-18-migration-and-scope.md) for the distinction
between saved scripts, AcroForm calculations and XFA conversion events.

Epic `vdp9` covers the dataset used by XFA consumers and the values used
to build an AcroForm. Keep the original PDF for each comparison. The
[workflow guide](../../../README.md#choose-a-form-editing-workflow)
distinguishes native edits, dynamic projection and conversion. For edits
to the resulting widgets, use the [AcroForm checks](2026-12-18-form-template-editing.md).

See the [interactive form checks](2026-12-19-interactive-forms-and-xfa.md)
for read-only projection, inherited templates and barcode-only pages.
Compare a projection with default conversion before enabling events.
For a [barcode inherited from a prototype](../../../README.md#resolve-local-xfa-prototypes),
edit the instance's dataset value and request a new projection. The old
sheet keeps its original label. [Compare the new sheet with the converted page](2026-12-19-interactive-forms-and-xfa.md#check-a-barcode-after-editing-its-data)
before checking the [encoded payload](../../../test/fixtures/barcode-zxing/PROVENANCE.md#xfa-labels-and-scanlines)
separately because the encoder can add a check digit.

For the reverse check, [import FDF and XFDF into a hybrid form](2026-12-19-form-removal-and-flattening.md#hybrid-form-comparison).
Confirm the saved dataset survives AcroForm edits and field removal.
In the [review comparison](2026-12-19-form-removal-and-flattening.md#import-a-review-with-a-hybrid-field),
the source field and dataset have different answers. Compare the recipient's
saved answer with its own starting value in both packet layouts.

## Indexed reads and writes

Run the [order examples](../../../README.md#read-saved-xfa-dataset-fields)
against both representations in the [fixture builder](../../../test/helpers/build-xfa-pdf.ts).
Use the following datasets packet, with `singleStream` set to true and
false in turn. Use [the fixture PNG](../../../test/fixtures/svg-input/icon.png)
for the photo.

```xml
<datasets><data><order>
  <row><part>R&amp;D</part></row>
  <row><part>R&amp;D</part></row>
  <photo/>
</order></data></datasets>
```

- **`vdp9.1`** Read the two identical parts by zero-based path. The empty
  photo is a third value. Check dataset order separately from template
  order. Add an alias bound to the second part and a multi-select leaf.
  Expect two bound names on that part and one array on the new leaf.
  Drop the template and verify the answers survive with empty binding
  lists. Compare [binding resolution](../../../src/xfabindings.ts),
  [binding tests](../../../test/xfabindings.test.ts) and
  [public reads](../../../test/xfa-dataset-fields.test.ts).
- **`vdp9.2`** After `updateOrder`, reopen a full save and an incremental
  save. The first row still contains `R&D` and the second reads
  `Green < A&B`. Decode the photo's base64 string and compare its bytes.
  Check the namespaced content type separately. Compare the other packets
  and surrounding comments. For incremental output verify the original
  prefix and check that two unsaved writes emit only the final value.
  See the [write plan](../plans/2026-12-03-xfa-dataset-writes.md),
  [XML splice tests](../../../test/xfadatawrite.test.ts) and
  [PDF write tests](../../../test/xfa-dataset-write.test.ts).

For a shared stream or indirect packet array, inspect the other reference
after saving. It must still point to the original bytes. Exercise duplicate
packets, multiple selections, invalid XML characters and an image that
exceeds a [load limit](../../../test/xfadataset-limits.test.ts). Compare
both save modes before and after the failed call. Review [stream ownership](../../../src/xfadatasetfields.ts)
and [XML edits](../../../src/xfadatawrite.ts) together. In a dynamic form,
compare an old [projection](../../../test/xfa-projection.test.ts) with a
fresh one after a successful write.

## Saved values and conversion events

**`vdp9.3`** Match the exact instance in the `form` packet. Count a
same-named placeholder without a value and exclude nested item labels.
In the [saved-value tests](../../../test/xfaconvert-saved-values.test.ts),
expect `42.50` for the recovered scalar and `AUTHORED` for the reset default.
Repeat with a master-page instance and a field split across pages.
Check the [instance walk](../../../src/xfatemplate.ts), [conversion plan](../../../src/xfaconvert.ts),
[master tests](../../../test/xfaconvert-master.test.ts) and
[split text tests](../../../test/xfaconvert-split-field.test.ts).

**`vdp9.4`** Use fresh copies of the [invoice](../../../README.md#evaluate-xfa-events-during-conversion)
with quantity 3, price 11 and a saved total of 22. Inspect the new
field's normal appearance as well as its value.

| Answer already present on the total | Default conversion | Events enabled |
|---|---|---|
| Only the saved scalar | `22` | `33` |
| Dataset total of `0` or empty text | Supplied value | Supplied value |
| No dataset total and an effective hybrid `/V` | Existing answer | Existing answer |
| Only the saved scalar and a cyclic formula | `22` | `22` and an event diagnostic |

Compare omitted options with `evaluateEvents: false`. Then compare sync
and async reports with events enabled. Check a form-ready visibility rule
that depends on a calculated value. Resize a repeat during ready and verify
the aggregate is recalculated. With `removeXfa: false`, reducing generated
rows leaves the native data intact. A reduction that would lose a hybrid
field must preserve the rows and identify that field. A conversion that
only reconciles existing fields also retains XFA. Inspect `xfaRemoved`
directly. A `dataOnly` result can coexist with existing visible widgets.

Check the [event design](../specs/2026-12-03-xfa-conversion-events-design.md)
and [plan](../plans/2026-12-03-xfa-conversion-events.md) against the
[grammar](../../../test/xfaexpression.test.ts), [owner snapshots](../../../test/xfatemplate-events.test.ts),
[evaluation](../../../test/xfaevents.test.ts) and [conversion tests](../../../test/xfaconvert-events.test.ts).
Lower each event limit independently. A depth failure can leave unrelated
fields calculable. A shared work-budget failure ends evaluation. Neither
should suppress a document resource error.

## Adobe fixtures

The [fixture provenance](../../../test/fixtures/xfa/PROVENANCE.md) identifies
the source forms. W-9 has an unbound page subform. DD 3183 has a title
draw before a same-named field, so `title[0]` in data maps to `title[1]`
in the template. DD 1155 supplies an unlabelled multiplication expression.
Its distributed PDF has signature fields and explicit blanks. The test
uses the original template in a fresh unsigned PDF and supplies 3 and
12.5 as operands. Expect `37.5` after reopening. This checks one expression
from the real template, without claiming full viewer event compatibility.

## Focused tests

Run from the repository root.

```sh
npm test -- test/xfa-dataset test/xfabindings.test.ts test/xfadatawrite.test.ts test/xfadataset-limits.test.ts test/xfapacket.test.ts test/xfa-projection.test.ts test/xfa-public-api.test.ts
npm test -- test/xfaconvert-saved-values.test.ts test/xfaconvert-master.test.ts test/xfaconvert-split-field.test.ts test/xfatemplate-events.test.ts test/xfaexpression.test.ts test/xfaevents.test.ts test/xfaconvert-events.test.ts
```
