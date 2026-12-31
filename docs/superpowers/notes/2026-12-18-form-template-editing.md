# AcroForm template editing verification

Epic `upwl` covers seven operations on existing or newly created forms.
Start with the [workflow table](../../../README.md#choose-a-form-editing-workflow).
For a new template, [compare page and form creation](2026-12-30-field-creation.md#compare-creation-paths)
and [verify partial border edits](2026-12-30-field-creation.md#compare-border-updates).
For a hybrid PDF, inspect the [native dataset](2026-12-18-xfa-data-and-events.md)
separately. AcroForm edits leave those packets alone.
After editing a template, [export both contracts again](2026-12-31-form-contracts.md#check-the-inventory-walk)
to pick up new names, options and flags.

For [record filling](2026-12-19-interactive-forms-and-xfa.md), check the
snapshot before the generator advances and retained widgets after merging.
For [calculated invoices](2026-12-19-interactive-forms-and-xfa.md#calculate-and-flatten-one-invoice-per-row),
keep the inputs until recalculation finishes and compare the stored total
with the display text on the flattened page.

## Enumerate and fill a template

For `jh9`, pass [`buildFormPdf()`](../../../test/helpers/build-form-pdf.ts)
to [`fillApplication`](../../../README.md#create-and-fill-acroform-fields).
Open the input and result independently. Expect eight terminal fields,
including one `color` group with two widgets. `Form.Get('parent')` and
`Form.Get('child')` both return `undefined`.

| Full name | Input | Saved result |
|---|---|---|
| `parent.child` | Inherited `/FT /Tx` and `/V (inherited)` | Local `/V (Ada)`. The parent still holds `inherited`. |
| `agree` | `false` | `true` with `/V /Yes` and `/AS /Yes` |
| `color` | `Red` | `Green` with widget states `Off` and `Green` |
| `size` | `M` and `/I [1]` | `L` with no `/I` |

Try `tags.Value = ['a', 'c']` and `font.Value = 'Custom'` separately.
The multi-select stores the exports and the editable combo accepts a
value outside its list. Setting `size` to `X` throws `RangeError` and
leaves `M` on a fresh input. Writing `sig.Value` throws `UnsupportedFeatureError`.
The fixture uses empty button appearance streams. Inspect selected
states directly and use [authored buttons](../../../README.md#create-checkboxes-and-radio-groups)
for visual tests.

Set `form.Dict!.set('NeedAppearances', true)` on a test copy. One
value edit leaves it set. `form.GenerateAppearances()` removes the key.
See the [form tests](../../../test/form.test.ts) for the corresponding
input with no flag.

### Verify password masking

On a new Letter page create a text field `label` at `[15, 15, 250, 45]`.
Keep the returned handle `a` and acquire `const form = doc.Form` and
`const b = form.Get('label')!` before setting `a.Password = true`.
Use dummy text only. Repeat each case from a fresh document (`wlzm`).

| Sequence | Observed after saving and reopening |
|---|---|
| `a.Value = 'Example42'` | Nine bullets in the widget appearance |
| `b.Value = 'Example42'` | Literal `(Example42) Tj` in the appearance despite the password flag |
| Set the value on `a`, then call `form.GenerateAppearances()` | Literal text. A new `doc.Form.GenerateAppearances()` restores the bullets. |
| Set the value on `a`, then call `b.Flatten()` | No field remains and `Pages[0].GetText()` returns `Example42` |
| Set the value on `a`, then call `doc.FlattenForm()` | No field remains and page text contains nine bullets |

For editable output inspect the decoded `/AP /N` stream. The stored
`/V` remains readable even with the correct masked appearance.

## Text field variants and actions

Issue `kjdx` (`94dcec2a`) added two flags on the existing `TextField`.
Run the [creation example](../../../README.md#create-file-selection-and-rich-text-fields)
and inspect a saved copy. Compare fields by full name.

- `FileSelect` is bit 21. Check that the value is still a path string.
  Setting `Comb` on a file selection field or enabling file selection on
  a comb field throws `RangeError`. Test both orders.
- `RichText` is bit 26. Check the plain value, raw markup and derived text
  separately. A markup assignment leaves `/V` alone. Check both string
  and stream inputs. Disabling the flag retains `/RV`. Assigning
  `RichTextValue = undefined` removes it.
- Inspect [generated appearances](../../../test/field-rich.test.ts) after
  regeneration. Check a styled run, the plain fallback for empty or broken
  markup, password masking and comb cells.
- [Field actions](../../../README.md#set-field-actions) share `/AA` with
  widget triggers on a merged field. Change one trigger, delete another
  with `null` and check that omitted actions and widget triggers survive.
  A push button's separate activation action should also survive.

For [signature fields](2026-12-19-document-timestamps-and-fields.md#check-the-field-and-the-page),
compare the field tree and the page's annotation list.

```sh
npm test -- test/fieldflags.test.ts test/form-create.test.ts test/field-rich.test.ts test/richtext.test.ts
```

### Compare plain and rich values after editing

Run the [field example](../../../README.md#create-file-selection-and-rich-text-fields)
twice. In each saved file, verify that `receipt` has `FileSelect` set
and `Value` equal to `receipt.pdf`. For `note`, inspect the decoded
widget `/AP /N` stream **before flattening**. Flattening regenerates
the drawing and can hide a stale appearance.

| Last operation before saving | `Value` | `RichTextPlain` | Text in `/AP /N` |
|---|---|---|---|
| Assign bold `Approved` to `RichTextValue` after updating `Value` | Approved | Approved | `(Draft) Tj` |
| Also call `note.GenerateAppearance()` | Approved | Approved | `(Approved) Tj` |

The [plain setter](../../../src/formfield.ts) redraws while the old
markup is still present. The markup setter leaves that drawing alone
(`a2l8`). Check [form imports](../../../README.md#import-and-export-form-data-fdf--xfdf)
separately (`729j`).

Create a rich text field with `Value` set to `Plain` and `RichTextValue`
set to `<body><p><b>Styled</b></p></body>`. Make each edit independently.
Call `Form.GenerateAppearances()`, save and reopen to read both values.
Then call `FlattenForm()`, save again and read `Pages[0].GetText()`.

| Edit | `Value` | `RichTextPlain` | Flattened text |
|---|---|---|---|
| None | Plain | Styled | Styled |
| Set only `Value` to `Revised` | Revised | Styled | Styled |
| Set `RichText = false` | Plain | Styled | Plain |
| Set `RichTextValue = undefined` | Plain | `undefined` | Plain |
| Set `RichTextValue` to `<body></body>` | Plain | Empty string | Plain |

Use the same handle or refresh it after each flag change. To reproduce
`jp4l`, keep two handles to a field with `maxLen: 10`. Set `Comb` on
one, then `FileSelect` on the other. Both flags survive reopening
(`/Ff 17825792`), in either order. Similarly, a stale handle can write
`/RV` after another disables rich text. A fresh lookup before the
second edit raises `RangeError` in all three cases.

## Text editing flags

Run the [product code example](../../../README.md#set-text-editing-flags)
for `0sln`. On a fresh field, check each flag separately and then together.
The [literal flag checks](../../../test/fieldflags.test.ts) use 4194304
for `DoNotSpellCheck` and 8388608 for `DoNotScroll` (bits 23 and 24).
Start with `required: true` as a control. Clear one editing flag, then
reopen and verify the other flag, `Required`, `Value` and `MaxLen`.

Compare the lower-case creation options in [formcreate.ts](../../../src/formcreate.ts)
with the live setters in [formfield.ts](../../../src/formfield.ts) and a
fresh [inventory](../../../src/fieldinventory.ts). The setters regenerate
the widget appearance. Compare the drawn text and layout, since the
stream identity can change. Test spelling and scrolling in the target
viewer separately from the saved flags.

For the README example, inspect the `code` entry returned by
`doc.ExportFieldInventory().fields`. Its `type` is `'text'`. The
`required` bit contributes 2 to each value below.

| When sampled | `flags` | `doNotSpellCheck` | `doNotScroll` |
|---|---|---|---|
| After creation | 12582914 | true | true |
| After `code.DoNotScroll = false` | 4194306 | true | false |
| After saving and reopening | 4194306 | true | false |

Check that `maxLen` remains 10 and read `AB-123` from the field itself.
The inventory omits answers. Keep the first snapshot and verify it still
reports both flags after the edit.

To reproduce `jzct`, acquire a second handle with `doc.Form.Get('code')`
before clearing `DoNotScroll` on the first. The second handle can still
read `true`. A new lookup and a new inventory both read `false`.
Clear `DoNotSpellCheck` using the second handle. The resulting `flags`
value is 2. The setter reads the current dictionary before changing one
bit, even when its getter still reads a cached value.

## Editing choice options

Run the [country and size example](../../../README.md#edit-combo-box-and-list-box-options)
for `as76`. Check [the option parser](../../../src/choiceopt.ts) and
[mutation tests](../../../test/form-create.test.ts) against the reopened PDF.

| Edit | Expected result |
|---|---|
| Append `fr` with display label `France` | `Options` ends in `fr`. The appearance shows `France`. Existing selections stay put. |
| Remove selected `us` before selected `gb` | `/V` retains `['gb']` and `/I` becomes `[0]`. The United Kingdom row remains highlighted. |
| Remove the final selected export | `/V` and `/I` disappear. A fresh lookup reads an empty string. Check a [previously opened field](#remove-the-last-selection-after-reopening) separately. |
| Shorten a scrolled list past its first visible row | `/TI` moves to the last available row. Empty the list and check that `/TI` disappears. |
| Remove `Medium` from the editable combo | The typed value `Custom` survives. |

Try a duplicate export, a display label in place of its export, an empty
addition and a non-string removal key. Check that the option list is
unchanged. Compare [inventory snapshots](../../../test/field-inventory.test.ts)
before and after a successful edit.

### Remove the last selection after reopening

For `as76`, compare a handle returned by field creation with one obtained
through `doc.Form.Get('code')` after saving and reopening. The
[creation tests](../../../test/form-create.test.ts) exercise the first
path. Use these options for the second path.

```ts
const code = doc.Form.AddComboBox({
  name: 'code', page: 1, rect: [72, 600, 272, 660],
  options: ['A', { export: 'B', display: 'Bravo' }, 'C'], value: 'B',
});
```

Save the fixture before editing. On a reopened copy, hold the field
returned by `Get`, narrow it to `ChoiceField` and call `RemoveOption('B')`.
The [field walk](../../../src/form.ts) passes the effective value into
[the handle](../../../src/formfield.ts). After it deletes the field's own
`/V`, that handle can fall back to the original value (`2dme`). Read `doc.Form`
again for the second lookup. A retained `Form` caches the field list.

| Observation on `a993bac6` | Result |
|---|---|
| Options and dictionary | Exports A and C, no `/V` or `/I` |
| Original lookup versus a new `doc.Form.Get('code')` | `'B'` versus `''` |
| Saved value versus text rendered by `ToSvg()` | Empty value, but the widget shows the export B |
| [Regenerate on a fresh handle](../../../README.md#refresh-a-dropdown-after-removing-its-selection) before saving | Empty value and no B in the widget |

Repeat with a list box on a fresh copy. The stale handle still reads
B, even though only A and C appear in the list. On that same handle,
call `AddOption('B')` then `RemoveOption('A')`. After reopening, the
list contains C and B with `/I [1]` despite the missing `/V`. Check the
indices separately from the visible labels.

## Missing checkbox and radio states

For `7ur`, use the `agree` widget in [the form fixture](../../../test/helpers/build-form-pdf.ts)
and a fresh document for each row. Remove its `/AP` and set the
indicated inputs before running [the checkbox example](../../../README.md#restore-missing-checkbox-and-radio-appearances).
Call `refreshAgreement(doc)` first. After reopening, check the keys of
`/AP /N` and verify that `/AS` and `/V` are unchanged. Repeat from the
same input with `refreshAgreement(doc, true)` and check that both names
now select the marked stream.

| Widget `/AS` | Field `/Opt` | Field `/V` | Marked state alongside `Off` |
|---|---|---|---|
| `/Picked` | `[(Agreed)]` | `/Checked` | `Picked` |
| `/Off` | `[(Agreed)]` | `/Checked` | `Agreed` |
| absent | absent | `/Checked` | `Checked` |
| absent | absent | `/Off` | `Yes` |

These are cases for missing artwork. With an existing nonempty state
dictionary, check that generation keeps the same streams. A radio
group with indexed states can have `/0` and `/1` as its marked state
names while `Options` returns strings from `/Opt`. Check the
[export mapping](../../../test/form-button-opt.test.ts) separately
from [state synthesis](../../../test/appearance.test.ts).

Two saved files illustrate why checking `Value` alone misses a broken mark.

- **Checkbox (`jgr9`).** Remove `/AP` from `agree`, keep both names at
  `/Off` and set `/Opt [(Off)]`. The two streams receive the same key.
  After generation and selection, the reopened field reports `true`
  and `/AS /Yes`, but `/AP /N` contains only `Off`.
- **Radio (`twmp`).** Remove both `/AP` entries from `color`. The first
  widget keeps `/AS /Red`. The second has `/AS /Off` and falls back
  to the group's `/V /Red`. After `GenerateAppearance()`, `Options`
  contains only `Red`. Assigning `Value = 'Red'` selects both widgets.
  Reopen and inspect both `/AS` names. Repeat with `/Opt [(Red) (Green)]`
  to give the second widget a distinct state.

## Push button layouts

For `26w0`, pass [these PNG bytes](../../../test/fixtures/svg-input/icon.png)
to [makeResetButton](../../../README.md#position-a-push-button-icon).
Repeat with `icon-below-caption`, `icon-left-of-caption` and
`icon-right-of-caption`. Expect `/MK /TP` 3, 4 and 5 respectively.
Check the caption in the top, right and left regions before rotation.

1. Compare [region tests](../../../test/buttonap.test.ts) for wide and
   narrow buttons. Inspect normal, hover and pressed captions. The three
   appearances should share the `/MK /I` form and its image.
2. Reopen, call `SetStyle({ rotate: 90 })`, save and reopen again.
   Check `/MK /R`, unchanged `/Rect`, the layout, action and all three
   appearances. Compare [restyling tests](../../../test/form-style.test.ts)
   for icon reuse and the fallback to `/MK /I` when `/AP` is missing.
3. Try a caption with an icon and no layout, then an icon layout
   without bytes. Both should raise `RangeError` before creating a field.

### Compare the button faces after rotation

Use the [reset button](../../../README.md#position-a-push-button-icon)
at `[72, 640, 212, 680]`. The one-point inset on each edge leaves
138 × 38 points before rotation and 38 × 138 after a quarter turn.
These are the dimensions of the regions in [buttonRegions](../../../src/buttonap.ts)
before fitting the square icon. Measure in the appearance's local coordinates.

| `/TP` | Unrotated icon region | After `SetStyle({ rotate: 90 })` | Caption region after rotation |
|---|---|---|---|
| 3 | 138 × 26.6 | 38 × 124 | 38 × 14 at the top |
| 4 | 38 × 38 | 19 × 138 | 19 × 138 on the right |
| 5 | 38 × 38 | 19 × 138 | 19 × 138 on the left |

After saving and reopening, each appearance has `/BBox [0 0 40 140]`
and `/Matrix [0 1 -1 0 140 0]`. The `/BtnIco` resource in each points
to the same object as `/MK /I`. Check for `Reset`, `Clear form` and
`Clearing` in the three streams and `button.Action?.type === 'reset'`.
At 12 points, `Reset` advances 31.344 points. For layout 5 it starts
at x = 1 and crosses into the icon at x = 20. For layout 4 it starts
at x = 20 and extends beyond the box (`pusr`). Inspect the visible
label as well as the text operator.

Repeat with `rolloverCaption: ''` and `downCaption: ''`. The two faces
initially omit text. On restyle, `regeneratePushButtonAP` substitutes
`Reset` even though `/MK /RC` and `/AC` remain empty (`oigd`).
Omitting the two settings entirely should inherit `Reset` from creation.

### Verify edits on one saved form

For `ogon`, put three controls on one Letter page. Use a required text
field `code` with both [editing flags](#text-editing-flags) and value
`AB-123`. Add a combo `country` with exports `us` and `gb`, labelled
United States and United Kingdom. Select `gb`. Add the [reset button](#push-button-layouts)
with its three captions. Repeat for layouts 3, 4 and 5.

1. Reopen, clear `code.DoNotScroll` and remove `gb` from the combo.
   Get `country` from a new `doc.Form`. Append
   `{ export: 'fr', display: 'France' }` and set `Value = 'fr'`.
   Rotate the button with `SetStyle({ rotate: 90 })`.
2. Save once with `streamFilter: 'ASCII85Decode'` and again with
   `'LZWDecode'`. Reopen both. In each of the six files `/Ff` on
   `code` was 4194306, the options were `['us', 'fr']` and the
   selected export was `fr`. The [value setter](../../../src/formfield.ts)
   clears `/I`. Compare this with the rebuilt indices immediately
   after [removing one of several selections](#editing-choice-options).
3. Check `ToSvg()` for `AB-123`, `France` and `Reset`. Then resolve
   `/AP /N`, `/R` and `/D` separately. All three streams used the
   requested filter and referenced the same `/BtnIco` object as
   `/MK /I`. The button kept its layout, `/R 90` under `/MK` and
   the reset action. Finding the caption in the markup alone cannot
   establish that it fits the [rotated face](#compare-the-button-faces-after-rotation).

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
An array captured before removal still contains two fields. Both
handles return one field on the next read. Calling `RemoveField('client')`
first returns `false` and leaves both children in place.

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

Compare [removal and flattening](2026-12-19-form-removal-and-flattening.md)
on identical inputs. Recheck saved XFA answers and run the isolated
default resource pass after removing the last field that used a face.

Review formulas that name a deleted input separately. Removing entries
from the calculation order does not rewrite script text. Also check
[surviving actions and cached fields](2026-12-19-form-removal-and-flattening.md#surviving-actions-and-cached-fields)
after deletion or flattening. For signed
approvals follow the [signature checks](../../../README.md#clear-an-approval-signature).

## Text and choice clipping

Run the [narrow field example](../../../README.md#check-for-clipped-field-text)
for `xv8`. Reopen the PDF and inspect the widget's normal appearance.
The full value survives in `/V`. The background and border precede
the clip, so the border itself stays visible.

| Local widget size | Border | Expected clip |
|---|---|---|
| 190 × 20 | None or underline | `0 0 190 20 re W n` |
| 190 × 20 | Width 2 pt with no border colour | `0 0 190 20 re W n` |
| 190 × 20 | Solid or dashed, 2 pt | `2 2 186 16 re W n` |
| 20 × 190 after a 90° turn | Solid, 2 pt | `2 2 16 186 re W n` |
| 190 × 20 | Beveled or inset, 2 pt | `4 4 182 12 re W n` |
| 190 × 20 | Solid, 10 pt | `0 0 190 20 re W n` because no inner height remains |

For text, find `/Tx BMC`, `q`, the clip, the text operators, `Q` and
`EMC` in that order. Replacing the marked content then replaces the clip
with the text. Combo boxes and lists share the clip without the `/Tx`
wrapper. Compare a long label and the list selection background. On a
quarter turn, use the local `/BBox` dimensions. Check `clipOps` and
`generateFieldAppearance` in [appearance.ts](../../../src/appearance.ts).

```sh
npm test -- test/appearance.test.ts test/form-appearance.test.ts test/form-style.test.ts test/form-valign.test.ts
```

### Compare a highlight with the field value

In the [narrow field example](../../../README.md#check-for-clipped-field-text),
add a highlight to page 1 before saving. Use
`quads: [72, 620, 262, 620, 72, 600, 262, 600]`. Read
`GetMarkedText()` on the highlight. It returns an empty string while
the answer belongs to the widget.

Call `doc.FlattenForm()`, save and reopen. Keep the highlight live.
The page's `GetText()` now returns all 36 characters. The highlight
selects `ABCDEFGHIJKLMNOPQRST` on this sample. Its quad tests glyph
cells against the outer rectangle. The appearance clip limits paint
to the smaller opening. For the actual answer, read `field.Value`
before flattening.

### Check a transformed HTML field

Use [`printReference`](../../../README.md#fill-a-translated-html-control)
with the 36-character reference from the narrow field example. Repeat
with `keepFields: ['ref']` and inspect both saved copies. The original
template still contains `ABC`. The editable copy holds all 36 characters
in `/V`. The flattened copy returns them from `Pages[0].GetText()`.

1. Compare the widget `/Rect` with and without `translateX(4pt)`.
   The original `[78, 753.2, 198, 770]` moves to `[82, 753.2, 202, 770]`.
2. In the translated PDF follow `/AP /N` to its
   `/Resources /XObject /HtmlWidget` stream. The [outer Form](../../../src/widgettransform.ts)
   positions the drawing. The inner stream paints the border and clips
   the text at (2, 2) to 116 × 12.8 pt. Compare operands numerically
   because the height can serialize just below 12.8.
3. Compare `ToPixels({ scale: 2 }).data` on page 1 with annotations
   enabled. Both copies produced identical pixels. The first and last
   painted columns are 164 and 403 with the transform, 156 and 395
   without it. Page 2 starts with `Next` in both copies.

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

## FDF and XFDF field values

Compare [JSON and AcroForm XML](2026-12-30-form-data-and-barcodes.md#compare-import-results)
with the same answers. Include an empty list and an unchecked box.
If a paper barcode carries those answers, [inspect its own export flag](2026-12-30-form-data-and-barcodes.md#check-what-the-barcode-carries).

For `e1p`, run `npm test -- test/formdata.test.ts test/fdf.test.ts test/xfdf.test.ts test/formdata-roundtrip.test.ts`.
Start with the [README example](../../../README.md#import-and-export-form-data-fdf--xfdf),
then use two copies of [the form fixture](../../../test/helpers/build-form-pdf.ts)
for each format.

1. Set `name` to `Ada`, `agree` to `true`, `color` to `Green`, `size` to `L`,
   `tags` to `['a', 'b']` and `parent.child` to `kid` on the source.
2. Export and import into a fresh target. Expect six names in `imported`
   and no skips. Save, reopen and compare the values and widget states.
   FDF writes `parent.child` as one name. XFDF nests the child under `parent`.
3. Rename `name` on another target before import. Expect `no such field`
   for that name. Verify the other fields still import. Compare source
   metadata separately if the application requires a matching template.

On a [hybrid target](2026-12-19-form-removal-and-flattening.md#import-a-review-with-a-hybrid-field),
repeat step 3 after removing the AcroForm field. The native dataset still
contains the answer. Check the annotation report even if no fields matched.

### Update a checked box

Run the [field exchange example](../../../README.md#import-and-export-form-data-fdf--xfdf)
once per format. Keep the saved target with `agree` checked. Set the
source's `agree` to `false` and leave `name` set to `Ada`. Import each
new export into a fresh copy of the checked target.

| Export | Field data for agree | Imported | Reopened value |
|---|---|---|---|
| Default | Omitted | name | `true` |
| `includeEmpty: true` | FDF `/V /Off` or XFDF `<value>Off</value>` | name, agree | `false` |

Both reports have empty `skipped` arrays. For a third check, supply
`/V /false` or `<value>false</value>`. The [importer](../../../src/formdata.ts)
converts that state to boolean `true`. On this template, the reopened
field's `/V` and its widget's `/AS` both read `/Yes`. With `Off`,
both read `/Off`. Compare a [radio group with export labels](../../../test/form-button-opt.test.ts)
separately. Radio import resolves the state to a specific option.

### Cases to check manually

| Input | Current result | How to check the saved form |
|---|---|---|
| Text or choice value `'Off'` (`7q8y`) | The default export drops the answer in FDF, XFDF, JSON and XML. | Repeat with `includeEmpty: true` and compare the literal string. |
| Source `tags` cleared to `[]`, target still set to `['a', 'b']` (`mqha`) | With `includeEmpty: true`, FDF and XML import reject an empty option. XFDF omits the field from both report lists. The old selection remains. | Compare with JSON, which applies `[]`. Clear the target explicitly when required and check `Value` after reopening. |
| FDF field with `/V (Approved)` and `/RV 2 0 R` pointing to an XHTML stream (`txwq`) | The plain answer imports but the markup is missing on a fresh target. | Compare `RichTextValue` with the same XHTML supplied as a PDF string. |
| Rich text changed from `Previous` to `Approved` in both `/V` and `/RV` (`729j`) | Both formats can report success while the normal appearance still paints `Previous`. | Inspect `/AP /N` after reopening. Repeat with `Form.GenerateAppearances()` after import and before saving. Check for `(Approved) Tj`. |

## Focused tests

Run from the repository root.

```sh
npm test -- test/appearance.test.ts test/form-appearance.test.ts test/form-button-opt.test.ts
npm test -- test/fieldflags.test.ts test/form-create.test.ts test/field-inventory.test.ts test/buttonap.test.ts test/form-style.test.ts
```

```sh
npm test -- test/form-widgets.test.ts test/form-remove.test.ts test/struct-remove.test.ts test/form-split-widgets.test.ts test/form-edit.test.ts test/form-clone.test.ts test/form-valign.test.ts test/form-noexport.test.ts test/save-recalculate.test.ts test/readme-api.test.ts
```
