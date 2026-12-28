# Rotated HTML print geometry

`goldens.json` records a computed two-dimensional CSS matrix and
`getBoundingClientRect()` for an input nested under the transformed box.
The recorded Chrome version ran headless in print media on a 320 × 260
CSS-pixel viewport with zero body margins.

Regenerate with `node scripts/gen-flex-goldens.mjs <path-to-chrome> transform`.
The PDF test applies the measured Chrome matrix to glyph baselines and link
corners from an untransformed PDF made with the same fonts. It checks the
widget against Chrome's rectangle after a PDF save and reopen and inspects
the transformed appearance stream.

The [translated field check](../../../docs/superpowers/notes/2026-12-18-form-template-editing.md#check-a-transformed-html-field)
follows the inner text clip after record filling. It compares two PDF
renders and uses no browser measurements.

`fragment-goldens.json` records text, baselines, and links from Chrome 152
`Page.printToPDF` at 320 × 200 CSS pixels. The fragmentation tests compare
page placement and link geometry with tolerances for font metrics. They also
verify the continued widget's rectangle after saving and reopening.

The short overflow cases use sixteen 20 px text lines in a transformed block
with a 40 px or zero-height content box. Chrome carries the remaining lines
past the page cut even though the next paragraph starts at the box edge on
page one. The cases record the page-two link, a scaled fragment's origin,
padding and borders, and an absolute descendant whose source position is
established by continued text.

Chrome 158.0.8127.108 also printed variants with the border box itself
crossing a page cut. Nine 20 px lead paragraphs left 20 px for the first
line of the 40 px box. The next paragraph began after the remaining 20 px
of box geometry on page two. With a 240 px box and no lead paragraphs, the
next paragraph began 40 px down page two even when the box's text continued
onto page three. The tests derive these variants from the short overflow
fixtures and check the page-local text, link, and box geometry. A separate
percentage translation verifies the height used for each fragment.

For vertical page cuts, Chrome 158.0.8127.108 printed the short overflow
fixture with `translate(20px,-15px)` and `translate(20px,15px)`. The upward
case paints part of Line11 and its link on page one. The downward case
carries Line10 into page two. The tests compare the clipped link slices
with the unshifted link geometry, so the built-in font's metrics can differ
from Chrome's. A save-and-reopen test checks the moved destination and the
logical tag shared by both clickable slices.

Chrome 159.0.8154.59 also printed skewed, rotated, and scaled versions of
the short overflow fixture. The tests check that transformed paint clips to
the physical print margins. Across a cut, the link quads meet at the seam
and cover the original transformed area from the caller-owned rect control.
The rotated corner also verifies a deferred target and one logical link tag.

Chrome 158.0.8127.108 printed `shortOverflow` inside 260 px left and right
floats, with `After` outside the float. Page one places `After` beside the
float and prints Line01 through Line10. Page two keeps the float's horizontal
position for Line11 through Line16 and the link. The tests also check a float
inside a positioned section, a short float that carries the transform
itself, and a negative stacking layer that continues behind page-two
content. A taller float adds nine in-flow paragraphs after the transformed
block. Its last paragraph and the transformed overflow both reach page two.
The stacking regression tests also compare the order of line slices moved
by a vertical translation, including inside a transformed ancestor. A
progress bound checks that fixed boxes repeat only on existing pages.

The stacking test records the fill order from Chrome 152 printed pages with
200 × 120 CSS-pixel paper, backgrounds enabled, and zero margins.
`detached-goldens.json` uses the same page settings and records both the
ordered colors and page-local rectangles in points from the top left. The
fixtures cover viewport-fixed children, fixed children of a transformed
containing block, and absolute children of static grid and flex items.
They include a negative layer inside a grid item and a fixed box repeated
on a page where its stacking ancestor has no fragment.

Chrome 158.0.8127.108 also printed the same-page stacking regression
fixtures. The sticky box puts its red background under the fixed lime
child, then paints the magenta and cyan children and the external blue
layer. Chrome paints one red rectangle for that box. The importer retains
its two adjacent red slices. In the two-column control, both red fragments
precede lime. The [stacking test](../../css-position-stacking.test.ts)
now checks the corrected column geometry (`f2jz.38`). The red fragments
total 135 pt in height. The cyan fragments measure 52.5 pt and 22.5 pt
in height and both retain their 18.75 pt width.
The percentage translation control checks that the two column fragments
keep their different transforms when their paint phases are combined.

`static-goldens.json` records colored absolute-box rectangles from Chrome
152.0.7977.54 with print backgrounds enabled, zero paper and body margins,
and the paper size shown in each case. Coordinates are page-local points
from the top left. The flex cases cover alignment, margins, reversed axes,
and static containers. The grid cases cover areas, implicit tracks, and
individual automatic lines. The inline cases use fixed-width spacers and
short pages to isolate the first and last fragment edges. Their vertical
tolerance accounts for the differing inline font metrics. The PDF tests
also count link annotations on each page in the inline cases.

`grid-inset-origin-goldens.json` extends `grid-own-origin-fully-inset` away
from the page origin for `f2jz.24`. Chrome 158.0.8127.108 measured the red box
with `getBoundingClientRect()` in print-emulated media and with
`Page.printToPDF` on 320 × 260 CSS-pixel paper. Print settings used
`preferCSSPageSize`, `printBackground`, and disabled headers and footers.
Both rectangles use top-left coordinates in CSS pixels. The PDF measurements
include the paper margins where specified.

With a 19 px left margin, 23 px top margin and 31 px of preceding flow, the
red box is at `(118, 131)` in DOM layout. Chrome PDF paints at
`(99, 77)` when each axis has an explicit inset and two definite grid lines.
In a mixed inset case, the automatic axis retains the grid's normal-flow position.
With one definite grid line and one automatic line per axis, the 50% inset
loses half the displacement, to the nearest printed pixel. Explicit zero
insets show the same origin loss as nonzero insets. Two automatic grid lines
use the padding edges, and their origin survives printing. The control with
relative positioning keeps its `left` and `top` displacement, and the paper
margin control adds its paper margins independently.

The TypeScript tests use the print-media DOM rect plus the paper margins as
the expected PDF rect. CSS Grid defines absolute offsets from the selected
grid-area edges. [CSS Grid Level 1, §9.1](https://www.w3.org/TR/css-grid-1/#abspos-items)

The padding-box control uses the same margins, no preceding block and
automatic grid lines. Both Chrome modes placed the box at `(115, 105)`.
The importer originally placed it at `(115, 82)` by dropping the 23 px
top margin. Since `f2jz.39`, the [grid inset test](../../css-position-inline-static.test.ts)
expects `(115, 105)` in CSS pixels. The [page break tests](../../html-page-breaks.test.ts)
check the leading margin for document, flow and rectangle placement.
