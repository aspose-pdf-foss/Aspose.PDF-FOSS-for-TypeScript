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
npm test -- test/page.test.ts
```

## Compare page proportions and geometry

For `639.5`, place a 200 × 100 source into a 200 × 200 destination.
`StampWith` fills the square with independent scale factors of 1 and 2.
`NUp(1, 1, { pageSize: [200, 200] })` keeps the original proportions
and leaves 50 points above and below. Verify a new output document,
the original page count and a partly filled final sheet in both orders.
The [proof sheet checks](2026-12-19-proof-sheets-and-text.md#occupied-cells-on-a-proof-sheet)
distinguish the frame from the fitted artwork.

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

## Follow a link across a resize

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

```sh
npm test -- test/pagelabels.test.ts test/named-destinations.test.ts test/nametree.test.ts
```
