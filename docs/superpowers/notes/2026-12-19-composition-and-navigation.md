# Verify page composition and navigation

The [Phase 5 design](../specs/2026-06-22-page-composition-navigation-design.md)
(`639.1`) covers two ways to place artwork, sheet imposition, in-place
geometry changes and navigation. Check the output document after saving.
For cross-document work, also check the source.

## Import and place a page

For `639.2` through `639.4`, run [the letterhead example](../../../README.md#stamp-one-page-or-many).
Each target should contain one `Review copy` match. Page 1 has a removable
stamp ID. Pages 2 and 3 share the one Form imported by `Overlay`. Read
their `/Resources /XObject` references and compare the object numbers.
Matching resource names alone do not prove sharing.

Try `pages: [1, 1]` on a separate target. Expect two drawings on the
same page. For each placement API compare `opacity: 0.5` with `-1`,
`1.2` and `NaN`. The first two values reach the saved graphics state
as `/ca`. The other two skip it entirely (`030e`). Validate the range
before importing the source.

1. Inspect [the import](../../../src/compose.ts). Compare `/BBox` with the
   source CropBox and transform all four corners by `/Matrix`. Include a
   nonzero origin and a quarter turn. Confirm that resources resolve in
   the target after closing the source. A same-document stamp also copies
   the resource graph, so a page can stamp itself without a reference loop.
2. Look for `Do` before the original drawing on an underlay and after it on
   an overlay. Check the graphics state around both. An opaque background
   can obscure correctly placed artwork. Check the opacity resource as well
   as the `gs` operator. Compare [stamp identity](2026-12-19-interactive-actions-and-stamps.md#content-stamps)
   before and after reopening.
3. Test `Overlay` with a two-page source document and then its second
   `Page`. Check that a document argument uses only page 1. Include an
   invalid target number to verify that selection fails before placement.
4. Compare a 270° overlay with the displayed source. A stamp of that
   page with an extra 90° clockwise turn should match the upright source.
   Check [booklet and N-up placement](2026-12-19-proof-sheets-and-text.md#quarter-turns-on-printed-sheets)
   and [side-by-side highlights](../../../test/compare-side-by-side.test.ts)
   after saving. For the comparison fixture's CropBox `[10, 150, 280, 290]`,
   a 90° turn maps (x, y) to (y − 150, 280 − x) before the sheet offset.
   The deleted word `quick` should have bounds `[110, 219.98, 120, 243.32]`.
   Add 140 pt for the left page and 20 pt for the gap to position the
   inserted word `slow` at `[270, 223.32, 280, 243.32]`. Derive these
   bounds from the word spans. A rotated search quad can have zero width.

```sh
npm test -- test/compose-import.test.ts test/compose-prepend.test.ts test/compose-stamp.test.ts test/compose-overlay.test.ts test/content-stamps.test.ts
npm test -- test/compose-rotation.test.ts test/nup.test.ts test/booklet.test.ts test/compare-side-by-side.test.ts
```

## Check hidden artwork after import

On a blank Letter page create a `Draft` layer. Place a QR code with
data `'Draft'` at `[64, 500, 116, 116]`, passing the layer to
`AddBarcode`. Set `layer.Visible = false` and reopen the saved source.
In both render modes, `ToPixels({ scale: 1 })` should return a white page.

1. Stamp the source onto another blank Letter page. Repeat independently
   with `Overlay` and `NUp(1, 1)`. The source configuration lives in the
   catalog, outside the [copied resources](../../../src/compose.ts).
   All three saved outputs currently have no registered layers and show
   the hidden QR code (`ll8g`).
2. Compare the [default-view example](../../../README.md#keep-hidden-layers-off-a-stamp-or-sheet).
   Vector placement reports one hidden section. Raster placement reports
   one hidden draw and one removed XObject. Both report zero unresolved
   references and the reopened target is white.
3. Keep the original open for comparison. [Removing a single layer](2026-12-19-layer-removal.md#check-shared-xobjects)
   and flattening the entire configuration have different effects on
   other layers. For linear codes inspect the caption separately.

## Match pages by index across documents

For `o2vl.1`, run the [parallel editions example](../../../README.md#place-matching-pages-from-multiple-pdfs-on-one-sheet).
Both sheets measure 380 × 300 points. Switching to vertical stacking
gives 200 × 540 points. The empty slot on sheet 2 reserves the first
page size of the shorter source, following the [C++ placement rule](https://github.com/aspose-pdf-foss/Aspose.PDF-FOSS-for-Cpp/blob/db3c09f3f4226369d2d5bf5f355a50a4e17b4402/src/public/pdf_file_editor.cpp#L540).

The [composition tests](../../../test/compose-pages.test.ts) compare each
reopened sheet with the separately rendered sources on a white background.
The asymmetric marks distinguish opposite quarter turns. Check that artwork
stops at the offset CropBox edges, that a missing middle page leaves the
next source in place and that each source still saves to the same bytes.
Repeat with `missing: 'error'` and unequal counts to check rejection.
The [version tests](../../../test/save-version.test.ts) check the saved
header when one source uses PDF 2.0. Empty sources contribute no version
or slot size. See the [N-up orientation check](2026-12-19-proof-sheets-and-text.md#quarter-turns-on-printed-sheets)
for the separate grid operation.

## Print boundary checks

Run [Set print boundaries](../../../README.md#set-print-boundaries) for
`cjc` and [the page tests](../../../test/page.test.ts) for `31b` and `cjc`.
Read the dictionary as well as the getter. A fallback can equal an
explicit boundary until the crop changes.

| Input | Check after saving and reopening |
|---|---|
| Explicit bleed and trim, no art boundary | Only `ArtBox` follows the new crop. Reading it leaves the key absent. |
| A parent declares a bleed boundary and a crop, the page declares neither | `BleedBox` uses the inherited crop. The parent's bleed boundary has no effect. |
| The page has a three-element trim array | `TrimBox` falls back to the effective crop. |
| Assign a four-number array, then edit the input array and a getter result | The stored coordinates stay unchanged. Assign the edited result to change the page. |
| A leaf stores null while its parent has valid media and crop | The [current getters](2026-12-19-page-layout-and-output.md#null-page-boundaries) fall back on the leaf. An omitted key allows inheritance. |
| The sheet shrinks around an existing bleed box | The bleed stays fixed. Check [the saved PDF/X geometry](2026-12-18-standards-and-document-properties.md#page-geometry-on-the-ghostscript-files). |

**Sparse input (`5q9q`).** On separate Letter pages try `[1, , 200, 300]`
with each of the five setters. The [validator](../../../src/page.ts)
checks entries with `every`, which skips the hole. Copying produces an
undefined entry and `Save()` throws `TypeError`. As a control, a dense
array containing `NaN` fails at assignment and preserves the prior box.

```sh
npm test -- test/page.test.ts test/printermarks.test.ts
```

### Print boundaries after adding marks

On separate Letter pages, call `page.AddPrinterMarks({ kinds: ['trim', 'bleed'] })`
and reopen the result. Compare `page.Dict.has(key)` with the coordinates
returned by each [getter](../../../src/page.ts). [Mark placement](../../../src/printermarks.ts)
uses the original finished boundary even when the visible crop grows.

| Before adding marks | Saved crop | Explicit print boxes after reopening |
|---|---|---|
| No print boxes | `[-27.25, -27.25, 639.25, 819.25]` | `TrimBox` holds the original crop `[0, 0, 612, 792]`. |
| Only `ArtBox = [6, 6, 606, 786]` | `[-21.25, -21.25, 633.25, 813.25]` | Only the original `ArtBox`. |
| Only `TrimBox = [6, 6, 606, 786]` | `[-21.25, -21.25, 633.25, 813.25]` | Only the original `TrimBox`. |

In all three cases `BleedBox` reads back as the new crop. No bleed
entry was written. Repeat the first case with `expandCropBox: false`.
The media grows to the same size, the crop stays at Letter and all
three print keys remain absent. The [printer mark tests](../../../test/printermarks.test.ts)
also check mark positions and preservation of an art-only PDF/X page.

With an explicit bleed, [compare both output modes](2026-11-24-review-prepress-verification.md#compare-printer-mark-layers)
before and after hiding annotation appearances.

## Compare page proportions and geometry

For `639.5`, place a 200 × 100 source into a 200 × 200 destination.
`StampWith` fills the square with independent scale factors of 1 and 2.
`NUp(1, 1, { pageSize: [200, 200] })` keeps the original proportions
and leaves 50 points above and below. Verify a new output document,
the original page count and a partly filled final sheet in both orders.
The [proof sheet checks](2026-12-19-proof-sheets-and-text.md#occupied-cells-on-a-proof-sheet)
distinguish the frame from the fitted artwork.
For newly embedded text, [compare the imported labels](2026-12-19-proof-sheets-and-text.md#check-embedded-labels)
before and after saving the source. A valid frame can surround an
incomplete copy of the page's font.

With one field and a named destination on the source, reopen a one-cell
sheet. Expect no widget, no original page labels and no original named
destination. Repeat after [flattening the field](2026-12-19-content-editing.md#compare-the-two-flattening-passes)
on a separate copy. Its painted value should now be part of the sheet.

For `639.6`, use [the offset page example](../../../README.md#resize-or-scale-a-page).
After `Resize` and `Scale`, the CropBox is `[5, 10, 205, 110]`. Check
`MediaBox` too. Repeat without `scaleContent` to see the unchanged content
coordinates. Use an explicit TrimBox and an absent ArtBox to check which
boxes change. Compare a widget and an incoming link with
[`ResizePages`](../../../README.md#resize-pages-with-interactive-geometry)
on another copy.

```sh
npm test -- test/nup.test.ts test/geometry.test.ts test/resizepages.test.ts
```

## Compare edited pages with their proof sheets

For `64rc`, check the boundary between the [editing operations](2026-12-19-content-editing.md#compare-edits-on-the-same-input)
and `639.2` through `639.8`. Make three upright pages, **each** with
`PageFormat.custom(200, 100)`. Pass the format to each `AddPage` too.
Put `Draft`, `Body` and `End` at (12, 72) on successive pages. On the first
page add a text field named `status` at `[12, 12, 134, 42]` with value
`Approved`. Start Roman labels at index 0 and decimal labels at index 1.
Set the named destination `body` to page 2.

From independent copies of these bytes, compare a stamp of page 1
with a two-column sheet. After each operation call
`NUp(2, 1, { pageSize: [440, 120], margin: 10, gutter: 20 })`.

| Before composition | Text in a stamp on a blank page | Words on sheet 1 |
|---|---|---|
| No edit | Draft | Draft, Body |
| `ReplaceText('Draft', 'Final')` | Final | Final, Body |
| `RedactText('Draft')` | Empty | Body |
| `FlattenForm()` | Draft, Approved | Draft, Body, Approved |

After reopening, sheet 2 contains `End`. The new sheets have no widget,
field, label ranges or named destinations. Reopen the original to check
that its field and navigation remain. Repeat with the [proof cell example](../../../README.md#point-a-destination-at-a-proof-cell).
It flattens the form and explicitly creates `Proof-1` and `Proof-2`.
The new `body` destination resolves to sheet 1 with view
`{ type: 'XYZ', left: 230, top: 110, zoom: null }`.

## Follow a link across a resize

For a [calibrated drawing](2026-11-24-review-prepress-verification.md#check-a-calibrated-line),
compare the measurement origin and scale with the new endpoints.
A link can follow the drawing while the old calibration remains (`x6r5`).

Run `npm test -- test/resizepages.test.ts test/outline-actions.test.ts`.
For `4qhc.1` and `4qhc.2`, use the [two-page example](../../../README.md#resize-pages-with-interactive-geometry).
Repeat with `[2, 2]` to check that each selected page is transformed once.

| Read after reopening | Expected value |
|---|---|
| Link rectangle on page 1 | `[15, 70, 95, 90]` |
| Link and bookmark targets | Page 2, `XYZ` at `(25, 97)` with zoom `1.5` |
| Page 2 MediaBox and CropBox | `[5, 7, 205, 157]` with the original 90° rotation |
| Line and signed leader | `[25, 37, 165, 37]` and `-12` |
| Dash pattern and link highlight | `[6, 3]` and `push` |

The link rectangle follows its owner. The view follows its target. The
[shared-array fixture](../../../test/resizepages.test.ts) also references
one destination from a bookmark, catalog and legacy name. Check the
coordinates change once, including through local action chains. Check
null or omitted view operands, zoom and remote destinations separately.
An invalid selected page or malformed annotation must leave the batch
unapplied.

For [bookmark edits](../../../README.md#preserve-bookmark-actions), rename
an entry using object spread and write the full tree to the same document.
Inspect the original `/A` reference, private keys and `/Next` after reopening.
For a named GoTo compare the name in `Dest` with the resolved page in
`Action`. Replace one target at a time. Test a conflicting pair on a new
item and check that the previous tree remains intact.

### Rename a bookmark after resizing

Use the [review proof](../../../README.md#resize-a-review-proof-and-add-a-job-label).
The link, bookmark and open action each frame the FreeText annotation.
For a control, replace the bookmark's `Action: action` with
`Dest: { page: 2, view: action.view }`. Compare reading the items
immediately before and immediately after `ResizePages`, then change
only the title and call `SetOutlines` on the same document.

| Original bookmark | Read for editing | Reopened FitR rectangle |
|---|---|---|
| Local GoTo in `Action` | Before or after resize | [45, 127, 325, 217] |
| Explicit `Dest` | Before resize | [30, 100, 170, 160] |
| Explicit `Dest` | After resize | [45, 127, 325, 217] |

An unchanged action retains the original PDF object in the same graph.
The direct destination is a decoded value. Writing an old copy can
restore the earlier coordinates even though the incoming link and
open action both moved. Re-read the tree after page edits. Compare
the link's `Action` with the bookmark and `GetOpenAction()` after saving.
For `FitH` and `FitBH` check y only, for `FitV` and `FitBV` check x only.
A named reference should keep its name while the resolved view moves.

## Check margins in displayed coordinates

Run the [mixed margins example](../../../README.md#mix-fixed-and-percentage-page-margins)
for `o2vl.2`. Both source pages start at 400 × 600 units. On the first
page the 10% margin uses the new width of 500. On the second it uses
the original width of 400. Compare the [C++ resize and margin calculations](https://github.com/aspose-pdf-foss/Aspose.PDF-FOSS-for-Cpp/blob/db3c09f3f4226369d2d5bf5f355a50a4e17b4402/src/public/pdf_file_editor.cpp#L696)
with the [TypeScript rules](../../../src/resizerules.ts).

The [resize tests](../../../test/resize-rules.test.ts) compare rendered
pixels at all four rotations after adding margins. For a 90° turn,
check that the displayed top margin moves the raw X origin and the
left margin moves the raw Y origin. Reopen and inspect the link rectangle,
incoming destination, named view and widget. Repeat with margins that
consume only the second page's full width. Check that the first page
and object count remain unchanged.

In the 90° resize fixture the widget rectangle becomes `[60, 42, 100, 72]`.
Both the named destination and the incoming link target page 1 at
`XYZ` coordinates (50, 57) with zoom 2. A separate case uses 42% and
58% horizontal margins. Reject the zero content width even when rounding
leaves a tiny positive remainder.

```sh
npm test -- test/compose-pages.test.ts test/resize-rules.test.ts test/save-version.test.ts
```

## Resolve the same page three ways

For `639.7` and `639.8`, run the [five-page example](../../../README.md#read-and-write-page-labels).
The main text begins at `Pages[2]`, displays `1` and has the named
destination `body` on physical page 3. Check all three on the saved copy.

| Change | Result to verify |
|---|---|
| Supply label ranges in reverse order | `GetPageLabels()` returns increasing `startIndex` values. The first is zero. |
| Omit the style | Only the prefix is displayed. The default first numeral for a numbered range is 1. |
| Pass `SetPageLabels([])` | `GetPageLabels()` returns `[]` and `PageLabelFor(2)` returns `'3'`. The destination still points to page 3. |
| Set `body` again with a different `PageDest` | Read back its page and view. An omitted view becomes `Fit`. |
| Add a legacy entry of the same name | The legacy entry wins in the merged list. A string reference can select the exact name-tree key first. Check each reference, including its PDF object type. |
| Remove the name twice | Both stores lose the entry. Empty containers are pruned and the second removal makes no change. Check unrelated name-tree branches and any remaining references. |

See [page labels](../../../src/pagelabels.ts), [destination lookup](../../../src/outline.ts)
and [name-tree updates](../../../src/nametree.ts). Test invalid indices,
an empty destination name and a target past the last page.

For `m8xc`, supply two prefix-only ranges at index zero. Both survive a
save, but the second supplies the displayed prefix. Decimal `start: 1.5`
gives `'1.5'` and Roman `start: -2` gives an empty string. Check uniqueness
and positive integer numerals before writing. The bounds check on
`PageLabelFor` applies to lookup.

```sh
npm test -- test/pagelabels.test.ts test/named-destinations.test.ts test/nametree.test.ts
```
