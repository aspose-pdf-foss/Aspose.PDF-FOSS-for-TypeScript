# Measure and paginate an authored table

Epic `49l` covers the path from a page-independent builder to painted
pages. Use the README's [measurement](../../../README.md#build-and-style-tables)
and [printed orders](../../../README.md#repeat-a-heading-with-an-image)
examples. The observations below use the built-in Helvetica metrics and
PDF user-space coordinates in points.

## Check the grid and the line breaks

For cells that span both axes, [check every column covered by a wide cell](2026-12-18-authoring.md#check-a-wide-cell-below-a-row-span).
A free starting column alone can hide a collision with a row span (`7l6p`).

For `49l.1`–`49l.3`, change only `layout.width` in the measurement example.
Inspect `metrics.cellLines[0][1]` before the page is touched.

| Budget | Resolved widths | Lines in the second cell |
|---|---|---|
| 240 | 60, 120, 60 | “A long description of a part for the” / “workshop” |
| 180 | 60, 80, 40 | “A long description of a” / “part for the workshop” |

The description spans the last two columns. Its text area is 174 or 114
points wide after subtracting three points on each side. The row still
has two entries in `cellLines[0]`. Both runs yield `rowHeights: [37]`
and finish at y = 683. Check all three quantities. The same height can
hide a different line break.

The 37 points include eight at the top from the cell, five at the bottom
from the row and two 12-point lines. The draw-time padding overrides
only the table level. With larger runs or inline pictures inspect the
actual line bands. For a vertical span, [check the last covered row](2026-12-18-authoring.md#table-spans)
for any extra height.

Use the [border example](../../../README.md#style-rows-and-cells) to
compare the header's bottom rule with the body's grid. The header replaces
the default border as a whole. Each cell strokes its selected sides, so
the adjacent row can also paint that edge. The table frame surrounds
each printed slice.

## Check row height and selected edges

For `4nw7.1`–`4nw7.4`, use the [two-column order example](../../../README.md#set-a-minimum-row-height-and-a-single-header-rule).
Keep the 30-point minimum passed to `addRow`. Change only the subsequent
`setMinHeight` argument, then measure, draw and reopen. Check both the
height and the number of printed rows. The last y value alone cannot
distinguish the following layouts.

| Setter argument | Measured heights | Header bottom | First page ends at | Remaining rows |
|---|---|---|---|---|
| 42 | 42, 18, 18 | 58 | 40 | Tape |
| 0 | 24, 18, 18 | 76 | 40 | None |
| 10 | 24, 18, 18 | 76 | 40 | None |

The setter replaces the original minimum. With 12 points of leading,
eight above and four below, the content requires at least 24 points.
At 42 the middle alignment has 18 points of extra room to divide.
`GetTextFragments()` places “Item” at x = 29 with y bounds 73–83.
With zero as the floor the bounds move to 82–92. The nine-point left
inset and zero right inset put the right edge of “Qty” at x = 180.
The body starts at x = 23 because `cellPadding: 3` overrides the table's
six points. These measurements exercise all four padding levels.

At 42 inspect the strokes with `GetPaths()` and decode `page.Contents`.
The two header cells draw adjacent bottom segments (20, 58) to (100, 58)
and (100, 58) to (180, 58). The frame draws two verticals, at x = 20
and x = 180 from y = 40 to 100. Its single bounding box covers the
whole slice even though the path has no horizontal edges.

[The rendering tests](../../../test/table-render.test.ts) preserve the
existing per-cell strokes. Two neighbours can paint the same edge twice.
To isolate one rule, select only one cell's edge. Compare an omitted
`sides`, `'all'` and four true flags for the same rectangle operator.
With `'none'`, check that an otherwise borderless tagged table gains
no empty artifact wrapper. [Builder tests](../../../test/table-author.test.ts)
cover invalid side names, padding and height floors.

### Check border inputs

For a single bottom rule with width 1 and black ink, vary only the dash.
Inspect the saved operators before comparing viewer output.

| Value | Saved operator | Interpretation |
|---|---|---|
| `[]` | `[] 0 d` | Solid reset |
| `[4, 2]` | `[4 2] 0 d` | Four points on and two off |
| `[0, 0]` | `[0 0] 0 d` | Invalid nonempty pattern accepted (`del0`) |
| `[4, , 2]` | `[4  2] 0 d` | Missing entry silently dropped (`del0`) |

[Dashed line annotations](../../../README.md#style-review-annotations)
reject both invalid patterns. A table border or outer frame with the
sparse JavaScript colour `[1, , 0]` writes `1 NaN 0 RG`. The same
background writes `1 NaN 0 rg` (`vp5h`). Check each index when accepting
external arrays. JavaScript's `every` skips holes. Copy with `Array.from`
before testing length, finiteness and range.

## Inspect the printed pages

For `49l.4`–`49l.7`, pass a two-pixel RGB PNG, red on the left and blue
on the right, to `printOrders`. Before drawing, call
`table.measure(table.resolveColumnWidths(240))`. The header is 20 points
high and the five body rows are 24 each. This gives 140 points before
the two additional headings. Reopen the returned PDF and compare
`GetText()` and `GetImagePlacements()[0].bounds` on each page.

| Page | Order numbers below “Order summary” | Image bounds | Bottom of table |
|---|---|---|---|
| 1 | 1, 2 | [38, 84, 62, 96] | 32 |
| 2 | 3, 4 | [38, 84, 62, 96] | 32 |
| 3 | 5 | [38, 84, 62, 96] | 56 |

The first cell starts at x = 20. Subtract eight points of padding from
60 to get 52. Centring a 24-point picture leaves 14 points on either
side inside the padding, so its left edge is at 20 + 4 + 14 = 38.
A cell picture and its text occupy the same box. Compare this with an
inline image in a text run when checking height.

The tagged result has one `Table` with eight `TR` children. Compare
[header roles and manual structure reuse](2026-12-18-authoring.md#tagged-table-authoring).
Reprinted headings count as printed rows. For a separate check, keep
the order numbers unique so duplicated body rows are easy to detect.

### Change the starting page

Before drawing, set the first page's `CropBox` to `[10, 10, 270, 110]`,
set `Rotate = 90` and call `doc.AddPage(PageFormat.Letter)`. Keep the
original coordinates and margins. Inspect `pages.map(p => p.Number)`
on the result. It gives `[1, 3, 4]`. Page two stays blank. Both appended
pages have MediaBox and CropBox `[0, 0, 280, 120]` with zero rotation.
The first lower limit is now 30 and two orders still fit above it.

Use a scratch document for invalid inputs (`zf58`). On a 200 × 100 page
draw five single-cell text rows using the same text and padding defaults,
at (10, 50) with width 180 and automatic pagination. With
`topMargin: NaN`, two rows and an extra blank page can precede a
`TypeError`. With `bottomMargin: NaN` the same call produced five pages.
Check incoming margins with `Number.isFinite(value) && value >= 0`.

## Keep the price column aligned

Use a fresh 280 × 120 page and this builder to reproduce `cpvt`.

```ts
import { createTable } from '@asposefoss/pdf';

const prices = createTable({ fontSize: 10, leading: 12, padding: 4 });
prices.addRow(['Item', 'Cost']);
prices.addRow(['A long description of a part', '1']);
prices.addRow(['B', '2']);
prices.addRow(['C', '3']);
prices.setRepeatingRowsCount(1).autoFitColumns();
```

Draw at (20, 60) with width 240 and bottom margin 20. Draw the manual
remainder on an identical page at the same position. Compare
`resolveColumnWidths(240)` and the left edge of the “Cost” fragment
from `GetTextFragments()`.

| Draw | First column | Second column | Cost x |
|---|---|---|---|
| Original | 195.923 | 44.077 | 219.923 |
| Manual remainder | 117.622 | 122.378 | 141.622 |
| Automatic continuation with top margin 60 | 195.923 | 44.077 | 219.923 |
| Manual continuation after fixing the original widths | 195.923 | 44.077 | 219.923 |

The remainder carries the auto-fit setting. Its longest description has
already been printed. For the last control, [fix the resolved widths](../../../README.md#multi-page-tables)
on the original builder before drawing. Separately, keep the progress
check for [a header-only slice](2026-12-18-authoring.md#when-only-the-header-fits)
(`x9fv`). Stable widths alone cannot make the first body group fit.

## Run locally

```sh
npm test -- test/table-author.test.ts test/table-autofit.test.ts test/table-borders.test.ts test/table-rowspan.test.ts test/table-render.test.ts test/table-authoring-tagged.test.ts
```

The measured comparisons above supplement these tests. The open issues
describe current behaviour and provide inputs for regression tests.
