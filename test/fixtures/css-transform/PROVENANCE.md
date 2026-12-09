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

The stacking test records the fill order from Chrome 152 printed pages with
200 × 120 CSS-pixel paper, backgrounds enabled, and zero margins.
`detached-goldens.json` uses the same page settings and records both the
ordered colors and page-local rectangles in points from the top left. The
fixtures cover viewport-fixed children, fixed children of a transformed
containing block, and absolute children of static grid and flex items.
They include a negative layer inside a grid item and a fixed box repeated
on a page where its stacking ancestor has no fragment.

`static-goldens.json` records colored absolute-box rectangles from Chrome
152.0.7977.54 with print backgrounds enabled, zero paper and body margins,
and the paper size shown in each case. Coordinates are page-local points
from the top left. The flex cases cover alignment, margins, reversed axes,
and static containers. The grid cases cover areas, implicit tracks, and
individual automatic lines. The inline cases use fixed-width spacers and
short pages to isolate the first and last fragment edges. Their vertical
tolerance accounts for the differing inline font metrics. The PDF tests
also count link annotations on each page in the inline cases.
