# AcroForm template editing verification

Epic `upwl` covers seven operations on existing or newly created forms.
Start with the [workflow table](../../../README.md#choose-a-form-editing-workflow).
For a hybrid PDF, inspect the [native dataset](2026-12-18-xfa-data-and-events.md)
separately. AcroForm edits leave those packets alone.

For [record filling](2026-12-19-interactive-forms-and-xfa.md), check the
snapshot before the generator advances and retained widgets after merging.
Use the same guide to compare custom calculations and display values.

## Field identity and page ownership

Use the [shared field example](../../../README.md#share-a-form-field-across-pages)
to produce two PDFs. In `both`, expect one terminal field, two widgets and
one `SearchAnnotations('Ada Lovelace')` result per page. In `firstOnly`,
expect the same value and only the page-one widget. Keep a second Form
handle across each edit and compare its field list with the reopened PDF.

| Issue | Check | Implementation and tests |
|---|---|---|
| `upwl.1` | On the first attachment, the merged dictionary remains the field in the tree and calculation order. Its original widget takes its page slot and structure link. Check that the added widget has its own identity and no copied tag. Detaching a nonmember returns false. Removing the last widget throws. | [Widget edits](../../../src/formwidgets.ts), [imported template builder](../../../test/helpers/build-shared-widget-pdf.ts) and [ownership tests](../../../test/form-widgets.test.ts) |
| `upwl.2` | Split page 2 in `both`. Expect independent answers under `client.name` and `client.name_p2`. Reserve that suffix with a group and check `_p2_2`. With all widgets selected, the first keeps the original name. Compare field order, checkbox exports and independent appearances after restyling. | [Form handles](../../../src/form.ts) and [split tests](../../../test/form-split-widgets.test.ts) |
| `upwl.3` | Rename across groups with inherited settings. Compare exact reset, submit, visibility, lock, calculation and barcode targets. Count a shared opaque script once. Move one widget to a rotated, offset CropBox. Query the same rectangle in visual and PDF coordinates. An edge touch alone fails the intersection test. | [Rename](../../../src/formrename.ts), [action rewriting](../../../src/formcopyactions.ts) and [editing tests](../../../test/form-edit.test.ts) |
| `upwl.4` | Clone one selected widget into a PDF with a conflicting font key. Close the file-backed source before saving. Compare the original and regenerated appearances. The destination gains one field, no source pages and no source structure links. Repeat within one PDF and verify other local action targets. | [Clone](../../../src/formclone.ts), [resource mapping](../../../src/formcopyresources.ts) and [clone tests](../../../test/form-clone.test.ts) |

Check both directions of each link. A widget belongs to its field through
`/Kids` and `/Parent` after separation. It occurs once in page `/Annots`.
Use an imported widget without `/P` to exercise page discovery. Preserve
indirect arrays and tab order. If the original is in `/CO`, the split
siblings follow it there. A clone of a listed field enters the destination
order. Compare [page copying](../specs/2026-11-30-editable-form-page-copy-design.md)
when changing shared resource or action handling.

Exercise a failure late in preparation, such as a final widget whose
appearance cannot be drawn. Compare the saved bytes before and after the
rejected call. Check live dictionaries, field names and annotation slots
too. A full rewrite alone can hide allocations that became unreachable.

## Removing a terminal field

Run the [multi-page phone example](../../../README.md#remove-a-field)
for `4nzl`. Keep a second `doc.Form` handle before removal. On success
read `Fields` again from both handles. Reopen the output and check that
only `client.city` survives. Page 1 has one widget and page 2 has none.

- Compare removing one [shared widget](../../../test/form-widgets.test.ts)
  with removing the field. The latter must detach all the widgets,
  including any with a missing `/P`. Check the merged field/widget case
  as well as a radio group with separate children.
- Remove the last sibling. Check that the empty `client` branch has
  disappeared and no field named `client` appears on reopening. Repeat a
  removal and try a field from another PDF with the same full name. Both
  calls should return `false` and leave the surviving fields unchanged.
  Recreate a field under its old name and try the original handle again.
  The replacement must survive.
- In the [removal tests](../../../test/form-remove.test.ts), inspect
  `/AcroForm /CO` after a full save. Entries for the field and the pruned
  parent must be gone. A calculation-order reference can keep a detached
  object reachable. Check the [tagged widget tests](../../../test/struct-remove.test.ts)
  for stale object references and parent-tree entries as well.

Review formulas that name a deleted input separately. Removing entries
from the calculation order does not rewrite script text. For signed
approvals follow the [signature checks](../../../README.md#clear-an-approval-signature).

## Appearances, exports and saving

- **`upwl.5`** Run the [alignment example](../../../README.md#align-field-text-vertically).
  Compare the three baselines with the default optical position. Repeat on
  rotated widgets, a comb row and a combo whose display and export differ.
  Regenerate without `valign` to check the default returns. On flattening,
  inspect page text and pixels because the widgets are gone. See the
  [appearance generator](../../../src/appearance.ts) and [alignment tests](../../../test/form-valign.test.ts).
- **`upwl.6`** In the [export example](../../../README.md#exclude-fields-from-form-data-exports)
  expect only `name` in all four data files and both fields in the saved
  PDF. Cross `includeEmpty` with `respectNoExport` and repeat through the
  Node helpers. Clearing an inherited flag should preserve siblings,
  unrelated flag bits and artwork. See [field flags](../../../src/formfield.ts),
  [collection](../../../src/formdata.ts) and [export tests](../../../test/form-noexport.test.ts).
- **`upwl.7`** For the [invoice example](../../../README.md#recalculate-form-fields-on-save),
  put `total` in `/CO` and use a tax of 5. Expect 130 in the reopened
  field and its appearance. Test duplicate entries, omitted fields and
  cycles in both standard and custom modes. Throw from `onReport` and
  verify the live result remains while output stops before barcode refresh.
  Check incremental output, `SaveAsync`, `WriteTo` and merged output.
  Signed, AppendOnly and encrypted inputs should fail before calculation.
  See [calculation](../../../src/afform.ts) and [save tests](../../../test/save-recalculate.test.ts).

## Focused tests

Run from the repository root.

```sh
npm test -- test/form-widgets.test.ts test/form-remove.test.ts test/struct-remove.test.ts test/form-split-widgets.test.ts test/form-edit.test.ts test/form-clone.test.ts test/form-valign.test.ts test/form-noexport.test.ts test/save-recalculate.test.ts test/readme-api.test.ts
```
