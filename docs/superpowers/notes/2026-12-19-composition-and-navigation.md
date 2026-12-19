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

```sh
npm test -- test/compose-import.test.ts test/compose-prepend.test.ts test/compose-stamp.test.ts test/compose-overlay.test.ts test/content-stamps.test.ts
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
