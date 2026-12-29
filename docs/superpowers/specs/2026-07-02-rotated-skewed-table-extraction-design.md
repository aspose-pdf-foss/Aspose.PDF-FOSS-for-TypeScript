# Rotated and skewed table extraction

**Issue:** `aspose-pdf-foss-for-ts-5ct`, following `7y8`.

**Status:** Implemented for a uniform rotation, including small tilts.
[Map a rotated table to the page](../../../README.md#map-a-rotated-table-to-the-page)
shows how to convert a cell back to page coordinates.

## Selecting the frame

[extractTables](../../../src/table.ts) prefers a successful tagged
extraction. Use `structure: 'off'` to force geometry. The geometry
path collects text-bearing glyphs and painted rule segments across
the page before applying `region`. Hidden content is excluded unless
`includeHidden` is true.

[dominantAngle](../../../src/tableorient.ts) gives each glyph baseline
one vote over a full circle. When none are available, segment lengths
vote for directions modulo 90°. This ambiguity means rules alone
cannot identify which side of a right-angled grid is the top.
The mode uses one-degree bins and a weighted mean around the winning
bin. Empty input returns zero. Angles with magnitude below `0.005`
radians (about 0.29°) take the ordinary axis-aligned path.
At the zero-degree boundary, the current neighbour check misses
the bin at the other end of the range. Opposite small tilts can
therefore push a horizontal grid past the threshold (`2h24`).

## Detection

1. For rotated content, test segment midpoints and the centres of
   stored glyph quads against the supplied page-space rectangle.
   The stored quad for horizontal writing uses the baseline y plus
   the font height even when the baseline is rotated. A [tight region](../notes/2026-12-18-extraction-fidelity.md#check-a-letter-near-the-grid-edge)
   can drop a letter before the frame conversion (`z9z7`).
2. Rotate segment endpoints about the origin by `−θ` and classify
   the results into horizontal and vertical rules. Stroked lines keep
   their direction. A filled strip is collapsed to a centreline only
   if its page-space bounding box is thin enough.
3. Transform the glyph pen span and font basis with `glyphInFrame`
   before computing upright bounds. Rebuild text fragments from
   those glyphs. A page-space x advance alone loses the height of
   a vertical pen span.
4. Run the same [ruled grid](2026-07-01-table-structured-data-extraction-design.md)
   and borderless detectors in the upright frame. Top-level ruled
   grids require an interior divider. The whitespace detector receives
   the fragments outside accepted ruled grids.
5. Assign `θ` to each returned top-level table. The rotated path skips
   the page-space border and shading pass.

## Output geometry

[Table](../../../src/tablemodel.ts) stores `angle` in radians.
`quad` on the table, its rows and cells is an upright rectangle.
Rotate each corner `(x, y)` back about the page origin using
`(x cos θ − y sin θ, x sin θ + y cos θ)`. Negative upright coordinates
are valid. At zero rotation the two coordinate systems coincide.
The page's `/Rotate` entry affects display. It leaves the detected
angle and the page-space selection coordinates unchanged.
For nested geometry, the outer grid and all its descendants share
this frame. Carry the top-level angle through the traversal. A child
table currently retains its default angle of zero (`8ump`).
`toHtml()` and `toMarkdown()` use the reconstructed rows and text.

## Limits and checks

One angle applies to the whole page. Restricting `region` cannot
select a second orientation. A uniform rotation does not undo shear
or perspective. For [cross-page stitching](2026-07-02-cross-page-table-stitching-design.md)
inspect page-level results first because `pageSpans` has no per-slice
angle. [Detected-table edits](2026-11-25-rotated-table-edits-design.md)
use the captured frame and have separate eligibility checks.

[Verify the coordinates](../notes/2026-12-18-extraction-fidelity.md#rotated-grids)
with ruled grids at 5° and 90°, borderless text at 10° and 90°, and
an upright control. Check text order as well as the reported angle.
