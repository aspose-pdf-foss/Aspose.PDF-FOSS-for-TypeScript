# Checking form removal, flattening and default resources

Start with the [tagged field example](../../../README.md#remove-or-flatten-a-tagged-widget).
Use separate copies of the input and reopen each standalone save. An empty
field list alone misses widgets retained through the structure tree, XFA
answers and shared resources.

```bash
npm test -- test/struct-remove.test.ts test/flatten-struct.test.ts test/flatten-per-object.test.ts test/form-remove.test.ts
npm test -- test/fdf.test.ts test/xfdf.test.ts test/xfa-dataset-fields.test.ts test/xfa-dataset-write.test.ts
npm test -- test/optimize-dr.test.ts test/drprune-parse-once.test.ts
```

First [compare the two flattening passes](2026-12-19-content-editing.md#compare-the-two-flattening-passes)
on a single visible widget to separate the appearance count from field removal.

## Surviving actions and cached fields

For `4nzl`, check both reachability and the field list. These cases were
reproduced on 2026-12-25.

- **Explicit widget references (`iifw`).** Create a text field named
  `phone` with value `Example321`. Add a link with a
  [visibility action](../../../README.md#control-layer-and-annotation-visibility)
  targeting `[page.Annotations[0], 'other']`. Call `form.RemoveField(field)`
  and reopen a standalone save. The field list is empty, but the first
  entry of the link's `/A /T` array still resolves to a widget with
  `/V (Example321)`. Check the surviving name separately. Repeat with
  `field.Flatten()` and with one detached widget of a shared field.
- **Held forms (`f6cr`).** Start again without the link. Read
  `const held = doc.Form` and inspect `held.Fields` before flattening.
  After `field.Flatten()`, `held.Get('phone')` still finds the field.
  A fresh `doc.Form` and the reopened document both have zero fields.
  The same discrepancy occurs with `doc.FlattenForm()` and flattening a
  merged widget through its annotation. As a control, use
  [`RemoveField`](../../../README.md#remove-a-field) and check that
  both form handles refresh.
  [Applying a mark over a shared widget](2026-12-16-redaction-coverage.md#compare-a-mark-over-a-shared-field)
  also leaves a held form listing a deleted field (`vh22`).

## Text markup and popup windows

Run the [two-line example](../../../README.md#mark-up-text-on-a-page) and
the [annotation tests](../../../test/annotation.test.ts) for `vpm`.

- Check all 16 coordinates after reopening. The two quads share one
  rectangle, one comment and one appearance. For each quad, read the
  top pair left to right, then the bottom pair left to right. The fill
  connects the corners around the perimeter in order 1, 2, 4, 3.
- [Check opacity](#highlight-opacity) in the annotation dictionary and
  the normal appearance. Check the three stroke positions separately.
- Assigning `QuadPoints` updates the saved points. Compare `Rect` and
  the normal appearance before and after the edit. Both stay unchanged.
  [Read the selection](../../../README.md#read-the-text-selected-by-markup)
  before flattening. It follows the new points. Check the comment and
  selected words separately, including after [review import](2026-12-21-review-consolidation.md).

Check the [FreeText and popup links](2026-12-18-authoring.md#freetext-callouts-and-popup-windows)
before flattening. A newly authored popup has no appearance.
For `vdp`, [the popup fixture](../../../test/helpers/build-flatten-target.ts)
gives an open popup a yellow appearance and its parent square a green
one. Compare the [saved output](../../../test/flatten-annotations.test.ts)
after a full rewrite. Reverse the order in `/Annots` to exercise the
second pass. On separate copies check these outcomes.

| Setup | Paint count | After reopening |
|---|---|---|
| Visible parent with its popup | 1 | Green draw only. Neither annotation remains reachable through the popup. |
| Hidden parent or unusable `/AP /N` state | 0 | Parent and popup remain. |
| Remove both reciprocal links before flattening the page | 1 | The standalone popup remains open. |

Deleting the square's `/AP` allows a generated fallback. To prevent
painting, keep `/AP` and supply an empty state dictionary for `/N`.
Calling `Flatten()` on the popup alone returns `false` in all three cases.

```sh
npm test -- test/annotation.test.ts test/annot-noap-shapes.test.ts test/flatten-annotations.test.ts test/flatten-struct.test.ts test/flatten-per-object.test.ts
```

### Flatten one copy of a review

For `vpm` and `vdp`, run [`copyReviewPage`](../../../README.md#check-a-repeated-review-page)
on the unflattened two-line highlight above. It returns both lines
from `GetMarkedText()`. The reopened first page has no annotations,
and the second has Highlight and Popup. Both still extract the same
two lines of page text.

To check all four markup types, use the [rotated shared-font case](2026-12-19-whole-document-merge.md#check-inherited-geometry-and-shared-fonts).
Before saving the source, mark the `B` on page 2 with
`quads: [20, 120, 40, 120, 20, 98, 40, 98]`, `contents: 'B here'`
and `popup: { open: true }`. Set the mark's `Name` to `'amount'`.
Use a fresh input for each of `AddHighlight`, `AddUnderline`,
`AddStrikeOut` and `AddSquiggly`.

1. Extract `[2, 1, 2]`, save and reopen. Each B page has its own mark
   and popup. The popup's resolved parent dictionary is the mark on
   that page. `GetMarkedText()` returns `B`. Record both page rasters.
2. Flatten annotations on output page 1. The count is one. The popup
   contributes no paint. Save and reopen again. The first page has
   neither entry, and the third keeps both. The source still has both.
3. Compare `ToPixels().data` for each B page with its own earlier
   raster. Both matched byte for byte with classic and compressed
   saves for each markup type. Check membership too, since the pixels
   alone cannot show whether a comment remains interactive.

The source and excerpt each had two Helvetica dictionaries in these
cases. One belongs to the page resources and one to the generated
appearance (`lbs4`). Use the unmarked input to test the single-font
expectation in `ry4`.

### Check the popup parent

For `vdp` and `ur5`, reopen the [FreeText example](../../../README.md#add-a-freetext-callout-and-popup)
with a new copy for each row. Call `Flatten()` on the FreeText parent
or run `FlattenAnnotations()` on the page. Compare the return values
and reopen the full save. [The second pass](../../../src/flatten.ts)
tests the popup's direct `/Parent` against the dictionaries painted
on that page.

| Change before flattening | Parent result | Page count | Remaining entries |
|---|---|---:|---|
| Reverse `/Annots` | `true` | 1 | None |
| Delete only the parent's `/Popup` | `true` | 1 | None |
| Delete only the window's `/Parent` | `true` | 1 | One open popup with no parent |
| Set `Hidden` on the parent | `false` | 0 | Parent and window |
| Attach a second window to the same parent (`nul7`) | `true` | 1 | None |
| Attach a second window to the first window (`l3ip`) | `true` | 1 | One popup whose `Parent.Parent` resolves to the baked FreeText |

The last row shows why to check the parent chain as well as the page
count. The surviving window can still reach the original comment text.
Use a markup parent for `AddPopup` and edit its existing window in place.

For the appearance check, start with `Case 1234` as the original comment
and drawing. Set only `Contents` to `Approved`. The flattened page still
reads `Case 1234`. Repeat with `RegenerateAppearance()` before flattening
and expect `Approved`. Both runs paint one appearance and leave no popup.
[Compare the order of redaction and flattening](2026-12-16-redaction-coverage.md#compare-redaction-and-flattening-order)
when the drawing contains sensitive text.

### Check for missing coordinates

For `gijy` start with `const q = [10, 100, 60, 100, 10, 70, 60, 70]`.
Copy it with `const bad = q.slice()` and run `delete bad[2]`. The
length remains eight. Compare a hole with an explicit `NaN` on fresh
pages. Check `AddHighlight`, `AddUnderline`, `AddStrikeOut`, `AddSquiggly`
and `AddRedact` separately.

On `58f1da63` the sparse input passes the initial `every` test in
[`checkQuads`](../../../src/annotation.ts). Creation then throws after
attachment. One annotation survives a save and reopen. On a valid
mark, assigning `bad` to `QuadPoints` succeeds, the getter returns
seven values and saving throws. Check that failures preserve the
annotation count and original geometry when testing a fix.

For valid marks, check [the selection after XFDF import](2026-12-21-review-consolidation.md#exchange-text-markup-on-a-cff-label)
and [the PDF/X findings after flattening](../../../test/fixtures/pdfx/PROVENANCE.md#check-a-flattened-review-mark)
on separate documents.

### Highlight opacity

For `byx`, draw four yellow highlights on a blank Letter page. Use
`quads: [x, 100, x + 30, 100, x, 70, x + 30, 70]` for each mark.
Reopen the saved PDF and read `Opacity`. Inspect `/AP /N` and its
local `/Resources /ExtGState`. Sample the centre of each mark with
[`ToPixels({ scale: 1 })`](../../../README.md#read-pixels-from-a-rendered-page)
at column `x + 15`, row `height - 85`.

| x | Creation option | Stored `/CA` | Appearance `/GS0` | RGB over white |
|---|---|---|---|---|
| 10 | Omitted | 0.4 | `/ca` and `/CA` both 0.4 | (255, 255, 153) |
| 50 | `opacity: 0` | 0 | Both 0 | (255, 255, 255) |
| 90 | `opacity: 0.25` | 0.25 | Both 0.25 | (255, 255, 191) |
| 130 | `opacity: 1` | 1 | Absent | (255, 255, 0) |

Set the first mark's `Opacity` to 1 after creation. Its dictionary
changes, but the fill still reads (255, 255, 153). Flatten, save and
reopen. All four samples should match the table. On a fresh page,
create an underline, strikeout and squiggly with no override. Each
paints opaque black and returns `undefined` for `Opacity` because
`/CA` is absent. See [creation](../../../src/annotation.ts) and
[appearance generation](../../../src/annotdraw.ts).

### Overlapping highlight quads

On a fresh Letter page, place `'H'` at (45, 72) with `fontSize: 10`.
Call [`AddHighlight`](../../../README.md#mark-up-text-on-a-page) once
with the following `quads` and omit `opacity`.

```ts
const quads = [
  10, 100, 60, 100, 10, 70, 60, 70,
  40, 100, 90, 100, 40, 70, 90, 70,
];
```

Save and reopen. The mark reports `Opacity === 0.4` and
`GetMarkedText()` returns `'H'` once. Sample the blue channel above the
letter at row `height - 90` with `ToPixels({ scale: 1 })`. Red and
green stay at 255.

| Rendering | x = 20 | x = 50 (overlap) | x = 80 |
|---|---:|---:|---:|
| With the annotation | 153 | 92 | 153 |
| With `annotations: false` | 255 | 255 | 255 |
| After flattening, saving and reopening with `annotations: false` | 153 | 92 | 153 |

[`drawHighlight`](../../../src/annotdraw.ts) fills each quad separately.
The first pass leaves 60% of the white background's blue. Two passes
leave 36%, so `255 × 0.6 × 0.6` rounds to 92. Flattening puts the same
paint in the page content.

## Tagged annotations and fields

| Operation | Page and field checks | Structure checks |
|---|---|---|
| `Page.RemoveAnnotation` (`hob8`) | Remove a tagged link from its page. Check surviving replies and other annotations. | Remove its object reference (`/OBJR`) and flat parent-tree key. Keep siblings. |
| `Form.RemoveField` (`hob8`) | Check every page for widgets and check the [field tree and calculation order](2026-12-18-form-template-editing.md#removing-a-terminal-field). | Remove references to all deleted widgets. Prune ancestors only when this operation empties them. |
| Flattening (`4dqa`) | Look for a painted appearance and no baked annotation in `/Annots`. Use `Field.Flatten` or `Document.FlattenForm` for field cleanup. | Check the original child position, alternate text, new marked-content ID (MCID) and page mapping. A literal `Form` becomes `Figure`, a literal `Link` becomes `Span`. |

For the single-widget fixture, count dictionaries with `/Subtype /Widget`
across **all reopened objects**. Expect zero after either removal or
whole-form flattening. An `/OBJR /Obj` reachable from `/StructTreeRoot`
can keep a detached widget in the file. Compare the [removal tests](../../../test/struct-remove.test.ts)
and [flattening tests](../../../test/flatten-struct.test.ts). Removing a
[structure element](../../../test/struct-element-remove.test.ts) alone
has a different result. Its annotations survive.

In [the flattening path](../../../src/flatten.ts), bake before unwiring.
[The tag writer](../../../src/structwrite.ts) needs the widget's
`/StructParent` and matching `/OBJR` to replace the right child. Check
the `BDC` and `EMC` around the appearance draw. Match its MCID to the
page's parent-tree array and the element's `/K` entry. If the element
already names a different page, expect an `/MCR` with its own `/Pg`.
Keep custom role names unchanged. A discarded popup has no painted
content, so its reference should disappear.

Repeat with a `/Kids`-based parent tree. Expect untagged paint and no
stale `/OBJR`. The number tree stays untouched. A missing mapping also
prevents retagging. Include an untagged input to check that flattening
does not create a structure tree.

### Check object keys after removal

Run the [two-note example](../../../README.md#remove-one-of-two-tagged-annotations)
and keep both `/StructParent` values. After a full save the first key
is absent, the second resolves to `Annot` and only one `/Text` dictionary
survives. Removing the only child from a single-note branch also prunes
its newly empty `Document` ancestor. A previously empty `Sect` sibling
survives and keeps that ancestor in place.

Repeat with one note and inspect the indexes independently of `/K`.
In each case below the note and its `/OBJR` disappear on removal,
but a detached structure element is still reachable.

| Change before removal | Result after saving and reopening |
|---|---|
| Assign the note to `Annot`, then `Note` | The last key disappears. `ElementForObject(0)` still returns the first owner (`dwfu`). |
| Move the original `/Nums` into an indirect leaf with `/Limits [0 0]` under `/ParentTree /Kids` | `ElementForObject(0)` still returns `Annot` (`xlz5`). |
| Give `Annot` the ID `tag1` and register it in the `/IDTree` with [`registerStructIds`](../../../src/structwrite.ts) | The object key clears, but `tag1` still points to an `Annot` without `/K` (`cl32`). |

For a widget, removing only the page annotation can leave its dictionary
in the field tree with the old `/StructParent`. Use `Form.RemoveField`
to remove the whole field. [Check page membership](2026-12-19-document-timestamps-and-fields.md#check-field-names-and-page-membership)
before filling a surviving signature field.

### Compare the saved widget and its tag

For `4dqa`, start each pass from the same [Applicant PDF](../../../README.md#remove-or-flatten-a-tagged-widget).
The paragraph has page MCID 0. The widget has object key 1. Check
the reopened tree, the page annotation count and every indirect
`/Widget` dictionary, including those still reachable through fields.

| Operation | Second child and direct content | Page annotations | Fields | Widget dictionaries |
|---|---|---:|---:|---:|
| Original | `Form`, `objr` | 1 | 1 | 1 |
| `doc.Form.RemoveField('name')` | No second child | 0 | 0 | 0 |
| `doc.Form.Get('name')!.Flatten()` | `Figure`, MCID 1 | 0 | 0 | 0 |
| `doc.FlattenForm()` | `Figure`, MCID 1 | 0 | 0 | 0 |
| `doc.FlattenAnnotations()` | `Figure`, MCID 1 | 0 | 1 | 1 |

In all three flattening cases `tree.ElementForObject(1)` becomes
`undefined` and `tree.ElementFor(0, 1)?.GetText()` returns `Ada`.
The matching numbers have different meanings. The first lookup uses
the former widget key, the second uses the page key and its MCID.
The annotation pass retains the field through `/AcroForm`. Its live
widget dictionary alone does not demonstrate a stale `/OBJR`.

### Check a custom role after flattening

For `ve5x`, use a single text widget with value `Ada`. Call
`tree.RegisterRole('My Form', 'Form')` and tag the widget with
`tree.Append('My Form', { alt: 'Applicant name' })`. Flatten the
form, save and reopen. Compare with the single-token name `MyForm`.

On `a97d6534`, both names survive in the structure tree. With the space,
the [appearance writer](../../../src/flatten.ts) emits `/My Form`
where the content stream needs a single name such as `/My#20Form`.
[`parseContentStream`](../../../src/content.ts) reads an extra `Form`
operator. Page text still contains `Ada`, but the element's `GetText()`
is empty. With `MyForm` both return `Ada`.

## Hybrid form comparison

For `txgg`, use the [XFA fixture builder](../../../test/helpers/build-xfa-pdf.ts)
with `acroFieldObjects: ['{HYBRID}']`. Run with `singleStream: false`
and `true`. Give the template a `form1` subform containing `Page1`
and a text field `f1_01`. Use this datasets packet.

```xml
<xfa:datasets xmlns:xfa="http://www.xfa.org/schema/xfa-data/1.0/">
  <xfa:data><form1><Page1><f1_01>Old</f1_01></Page1></form1></xfa:data>
</xfa:datasets>
```

1. In a source copy, set the AcroForm field
   `form1[0].Page1[0].f1_01[0]` to `New`. Export both FDF and XFDF.
2. Import each into a fresh copy. Expect the name in `imported`.
   Reopen and compare `Field.Value` (`New`) with the corresponding
   `GetXfaDatasetFields()` value (`Old`). Here the data path and field
   name coincide. Check the actual binding on other templates.
3. Remove the field and reopen. Expect zero AcroForm fields and the
   original dataset answer. Run the isolated resource pass below.
   Expect an XFA skip even if `/DR` is absent.
4. On separate filled copies compare `Field.Flatten()` and `FlattenForm()`.
   Both bake one widget here. The former retains the saved XFA answer.
   The latter drops `/AcroForm` and its XFA entry. Review [conversion](../../../README.md#convert-an-xfa-form-to-an-acroform)
   before flattening if the XFA rendering matters.

To change the saved XFA answer, follow the [native dataset checks](2026-12-18-xfa-data-and-events.md).
Check both representations again after any conversion.

### Import a review with a hybrid field

For `txgg` and `tum`, run [checkReview](../../../README.md#check-a-review-imported-into-a-hybrid-form)
with the template and dataset above. Use `POSITIONED_TEMPLATE` from the
[fixture builder](../../../test/helpers/build-xfa-pdf.ts). Open the same
bytes twice. The fixture's full field name and indexed data path are both
`form1[0].Page1[0].f1_01[0]`.

1. On the source set `Field.Value` to `New` and call
   `SetXfaDatasetValue(dataPath, 'Native')`. Set the title to
   `Reviewer copy` and the XMP authors to `['QA']`. Add the four named
   annotations from [the saved review](../../../README.md#edit-a-saved-review-without-changing-the-document-authors)
   before its reviewer edit. Keep Jo as the note author.
2. On the target use `SetMetadata({ title: 'Master' })` and
   `SetXmp({ authors: ['Ada', 'Lin'], subjects: ['proof'] })`.
   Leave the native answer at `Old`.
3. Use fresh copies for each row below. Test FDF and XFDF, both with
   a single XDP stream and with a packet array. For the last three
   rows make the edit after import but before saving the target.

| Variation | AcroForm after reopening | Named annotations after reopening |
|---|---|---|
| `annotations: true` on both calls | `New` | All four |
| Export only | `New` | None |
| Import only | `New` | None |
| Neither call | `New` | None |
| Remove the target field before import | Absent, skipped with `no such field` | All four |
| Call `ClearMetadata()` | `New` | All four, including Jo's note |
| Remove the target field after import | Absent, listed in `imported` | All four |
| Remove the imported note | `New` | Link, highlight and stamp |

Use both annotation options unless the row says otherwise. Count the
named annotations separately from the form widget. The dataset still
reads `Old` in all 32 cases. The title and document authors stay with
the target unless explicitly cleared. For review properties and
artwork, [inspect the saved handles](2026-12-19-interactive-actions-and-stamps.md#edit-and-exchange-a-saved-review).

### Compare a tagged hybrid widget

For the [hybrid operation matrix](../../../README.md#edit-a-hybrid-form)
(`79w3`), generate the imported field's appearance and tag its widget
before each edit. Use the same input for each operation.

```ts
doc.Form.Get(name)!.GenerateAppearance();
doc.CreateStructTree().Append('Form', { alt: 'Applicant name' })
  .AddAnnotation(doc.Pages[0].Annotations[0]);
```

Reopen after saving and inspect the first structure child, the page
annotations and the field by name. Both import formats gave the same
results with either XFA storage layout.

- Import alone and a native dataset edit leave one widget and a `Form`
  with an `objr` item. The page has no static text.
- Field removal leaves neither a child nor a widget. The XFA answer
  remains `Old`.
- Each flattening method leaves a `Figure` with an `mcid` item, no widget
  and `New` in both the figure and page text. Only `FlattenAnnotations()`
  retains the AcroForm field. Only `FlattenForm()` removes XFA and
  eliminates the XFA skip from the resource pass below.

## Default resources

Run the [isolated optimizer example](../../../README.md#prune-unused-form-resources)
for `h7g5`. It keeps `Helv` through the form's default appearance,
removes `Font/TiBo` and reports zero stream bytes freed. Run again and
expect no further removals. Compare with `dr: false` on a fresh copy.

- Use the [resource tests](../../../test/optimize-dr.test.ts) to vary the
  only reference. Include a widget or FreeText `/DA`, an appearance with
  a local font of the same name and a retained Form XObject that needs
  another default resource. A page sharing a font program keeps its bytes.
- Compare an unreadable appearance and a hybrid form with a normal no-op.
  Only the first two set `report.dr.skipped`. Disable other passes when
  comparing saved bytes. Check configured limit failures separately.
- For changes to [the scan](../../../src/drprune.ts), use the
  [parse count test](../../../test/drprune-parse-once.test.ts) to ensure
  shared appearances and retained streams are parsed once per pass.

### Measure default resource pruning

Open [`buildDrPdf()`](../../../test/helpers/build-dr-pdf.ts) and run
`Optimize({ fonts: false, dedup: false, compress: false })`. Save with
`incremental: false`, reopen and inspect `/AcroForm /DR`. The form,
field and widget default appearances keep `Helv`, `HeBo` and `TiRo`
respectively. The page still extracts as `page text`.

| Removed names | Raw bytes freed | Reason |
|---|---:|---|
| `Font/TiBo` | 600 | Its font program becomes unreachable. |
| `XObject/Im0` | 300 | No retained object uses the image. |
| `Font/Shared` | 0 | The page still reaches the 400-byte program. |
| `Font/TiIt`, `Font/Helv2`, `ExtGState/GS0` | 0 | Removing these entries frees no stream payload. |

Both `dr.bytesSaved` and the isolated pass total were 900. The full
file shrank by 1,953 bytes. A second pass removed nothing. Repeat with
one builder option at a time. `freeText` keeps `TiIt`, `apNoResources`
keeps `Helv2` and `apUsesExtGState` keeps `GS0`. Each leaves five
removals and the same 900 bytes. With `badAp` or `xfa`, expect a skip
reason, no removals and zero savings. The XFA full rewrite still changed
the file size by two bytes.

To check `a65n`, use `apNoResources: true` and add
`/Properties << /P1 << /MCID 2 >> >>` to `/DR`. Prefix the `name`
field's normal appearance with `/Span /P1 DP`. Save and reopen before
running the isolated pass. It removes `Properties/P1` while leaving the
point in the appearance. Substitute `/Span /P1 BDC EMC` and the name
survives. Disable pruning with `dr: false` when the point needs this name.

### Compare shared font dictionaries

On a Letter page, draw `Page text` at (72, 700) in 12-point Courier.
Add a text field named `keep` at `[72, 600, 200, 624]` on page 1. Copy
the page's `F0` reference into the form's `/DR /Font` alongside `Helv`.
Compare separate dictionaries with a second file where both `/Font`
entries point to the same indirect dictionary containing both names.

Save and reopen each input. Run
`doc.Optimize({ fonts: false, dedup: false, compress: false })` and
reopen the output. In both cases `dr.removed` lists `Font/F0` and
`dr.bytesSaved` is zero. Check the page separately.

| Font dictionaries | Page font keys after pruning | Page text |
|---|---|---|
| Separate, same Courier reference | `F0` | `Page text` in Courier |
| Shared dictionary | `Helv` | Empty (`bhug`) |

[Pruning](../../../src/drprune.ts) deletes the name in place. Repeat
with `dr: false` on the original inputs. Both retain the Courier
fragment at `[72, 700, 136.8, 712]` with classic and compressed saves.
