# Proof sheets, rotated labels and Standard-14 widths

Save and reopen each example before inspecting its paths or text. Check the
sheet geometry, the text that fits and the glyph advances independently.
A rotated label can change its page-space bounds even when its layout
and its font metrics are unchanged.

[Compare a stamp with a one-cell sheet](2026-12-19-composition-and-navigation.md#compare-page-proportions-and-geometry)
to see how much of a cell the fitted artwork occupies.

## Occupied cells on a proof sheet

Run the [three-page example](../../../README.md#frame-pages-on-a-proof-sheet)
for `cyiw`. Open `proofPdf` and inspect the stroked paths on the first page
with `GetPaths()`. The sample source contains only text, so each stroke
belongs to the grid. In a real document source artwork can add strokes.

The sheet is 612 × 792 pt. Subtract two 18 pt margins and one 12 pt gutter
on each axis, then divide by two. Each cell is 282 × 372 pt. The PDF origin
is at the lower left. Compare each path's `bbox` with these coordinates.

| Cell | Bounds in points | Row order | Column order |
|---|---|---|---|
| Top left | `[18, 402, 300, 774]` | Page 1 | Page 1 |
| Top right | `[312, 402, 594, 774]` | Page 2 | Page 3 |
| Bottom left | `[18, 18, 300, 390]` | Page 3 | Page 2 |
| Bottom right | `[312, 18, 594, 390]` | Unused | Unused |

Expect three 0.75 pt frames. A blank source page still occupies a cell.
Use a landscape page in a portrait cell to see the space between the
fitted page and the frame. Compare `true` with a width-only or colour-only
override, then compare omitted and disabled frames. Check invalid widths
and RGB triples before allocating output sheets. The [N-up tests](../../../test/nup.test.ts)
also compare saved bytes with and without explicit `false`.

Check quarter turns separately (`eibe`). Place an asymmetric red mark on
a 100 × 70 page, rotate it 90° or 270° and run
`NUp(1, 1, { pageSize: [70, 100] })`. Compare the reopened sheet with
the rendered source. The grid can reverse the quarter turn. The
[matching-page operation](2026-12-19-composition-and-navigation.md#match-pages-by-index-across-documents)
uses its own rotation matrix and matches the source at all four rotations.

## Rotation and overflow

Run the [spine label](../../../README.md#rotate-a-wrapped-text-block) for
`25u9` on separate pages at 0°, 90° and a negative angle. Each call should
leave `Archive` for the next box. At 90° the lower-left anchor stays at
`[120, 300]` and the box occupies `[88, 300, 120, 420]`. Check that the
two lines and any underlines turn together. Repeat with styled runs and
inspect the styles of the remainder.

For wrapped plain text, compare the emitted text-showing operators in
[the rotation tests](../../../test/textblock.test.ts). A change in the
angle can change how extraction groups glyphs into fragments. Fragment
count alone cannot establish that the lines wrapped differently. For a
zero angle compare the bytes with the default. Keep the rotation around
the completed block in [stamp.ts](../../../src/stamp.ts), outside line
breaking and alignment.

## Standard-14 advance widths

Run the [Helvetica example](../../../README.md#check-standard-14-text-widths)
for `g6nt`. At 9 pt the 14 characters in **Also available** advance
55.521 pt. The old 500-unit estimate gave 63 pt. Compare `MeasureText`
and `quad[2] - quad[0]` on this horizontal, unscaled line. Use the same
saved PDF to check `ToImage()` and `ToSvg()`. Compare glyph positions,
since the painted outline can be narrower than the advance.

- With an explicit `/Widths` entry, keep the supplied value. The
  [Standard-14 tests](../../../test/std14-widths.test.ts) assign two
  1,000-unit widths to **AB** and expect 18 pt at 9 pt.
- With no array, check [embedded program advances](../../../test/font-program-widths.test.ts)
  before exercising the AFM fallback. Use different strings for Helvetica,
  Times and Courier so a constant advance cannot pass by coincidence.
- For a Latin face, change the encoding or `/Differences` and compare
  the width of the mapped character. Symbol and ZapfDingbats use their
  built-in code tables. These reader cases do not expand the set of
  fonts accepted by `AddText`.

## Symbol and ZapfDingbats

For `5qz`, use [the simple-font fixture](../../../test/helpers/build-text-pdf.ts)
with `encoding: null`, no `/Widths` and the required `baseFont`.
Pass a content stream such as `BT /F1 9 Tf 20 250 Td (a) Tj ET` to
`buildSimpleTextPdf`. Compare [the single-fragment example](../../../README.md#check-symbol-and-zapfdingbats-advances)
against these measured advances at 9 pt.

| Font | String bytes | Expected advances in points |
|---|---|---|
| Symbol | `(A)`, `(a)` | 6.498, 5.679 |
| ZapfDingbats | `(4)`, `(l)` | 7.614, 7.119 |

[The metrics tests](../../../test/metrics.test.ts) check all 256 slots
in each face. Each table has 188 positive advances. The other slots
are zero. [Form appearance tests](../../../test/form-appearance.test.ts)
check the on-state glyphs. In a 20 × 20 local widget box, `glyphBody`
uses a 16 pt font. The check advances 13.536 pt and starts at x = 3.232.
The circle advances 12.656 pt and starts at x = 3.672.
Compare the horizontal text origin with half the space left by the
advance. Existing author-provided button appearances may differ.

```sh
npm test -- test/metrics.test.ts test/std14-widths.test.ts test/form-appearance.test.ts
```

## Focused tests

```sh
npm test -- test/nup.test.ts test/textblock.test.ts test/std14-widths.test.ts test/font-program-widths.test.ts test/readme-api.test.ts
```
