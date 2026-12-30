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

For `469o`, verify the fill order with the `Proof 2` and `Proof 3`
text origins as well as the frames. Both orders occupy the same
three positions. In row order the labels start in the top-right and
bottom-left cells respectively. Column order exchanges them.

For `xkmh`, try two columns and one row on a 100 × 100 pt sheet with
one source page, a 10 pt gutter and `drawBorder: true`. With a 45 pt
margin the computed cell width is zero. On `a97d6534` the saved page
contains `0 0 0 0 45 50 cm` and `45 45 0 10 re`. Increasing the margin
to 46 pt gives `46 46 -1 8 re`. Check both cell dimensions before
placement even when the frame style is valid.

### Check frame inputs

Use one Letter page with `NUp(1, 1, options)`. Compare the
[style validator](../../../src/compose.ts) with the actual frame on
the reopened sheet. The [content formatter](../../../src/pagecontent.ts)
rounds to six decimal places.

| Option | Observed on `696d45db` |
|---|---|
| `drawBorder: { width: 0 }` | `NUp` rejects the width with `TypeError`. |
| `drawBorder: { width: 1e-7 }` | The stream says `0 w` and `GetPaths()[0].lineWidth` is zero (`e5nc`). |
| `drawBorder: { width: 1e-6 }` | The saved stroke width is `0.000001` pt. |
| `drawBorder: { color: [1, , 0] }` | The missing slot passes `every`. `setStrokeColor` throws after placement (`ncmq`). |
| `pageSize: [, 100]` with no frame | `NUp` returns a document whose `Save()` throws `TypeError` (`ncmq`). |

Use JavaScript for the sparse arrays. A dense RGB triple outside 0–1
fails before placement. Check the stage of rejection as well as the
error type.

### Check embedded labels

Run [the five-page example](../../../README.md#optimize-a-framed-proof-sheet)
with `test/fixtures/fonts/LiberationSans-Regular.woff2`. Save and reopen
the source after drawing the last label. Inspect `before` prior to
optimization. The first sheet has four frames and the second has only
the top-left frame, `[18, 402, 300, 774]`. Every frame has line width
0.75 and `stroke.rgb` of `[51, 77, 153]`. Count four occurrences of
`Café prices` on the first sheet and one on the second.

To isolate `drj0`, start afresh with just the first labelled page.
Call `source.NUp(1, 1, { drawBorder: true })` **before** any source
save. On reopening the result, the frame is present but `GetText()`
returns `& D I « S U L F H V`. The same text appears with borders off.
[Page import](../../../src/compose.ts) copies the font dictionary before
the source save has populated it. Repeating with the original TTF
produces the same discrepancy. A correct frame alone cannot establish
that the imported text survived.

Compare both sheets [after optimization](2026-12-19-image-optimization.md#compare-framed-proof-sheets).
The optimizer can preserve an already incorrect label.

## Booklet signatures

For `1gg0.2` and `1gg0.6`, run the [signature example](../../../README.md#print-a-booklet-in-signatures)
on the [tagged source](2026-12-18-authoring.md#a-tagged-contents-page-and-its-print-copy).
Reopen both files. On ten Letter pages with an 8 pt gutter and no margin,
each output side measures 1,232 × 792 pt. Locate `Leaf` labels with
`GetTextFragments()` and compare `quad[0]` with the midpoint at 616 pt.
`GetText()` alone can put the right label first.

- Left binding puts 8 and 1 on the outer front. Right binding reverses
  each pair. With `creep: 1`, a label at source x = 36 appears at 36 and
  656 pt in the outer cells, then 37 and 655 pt in the inner cells.
- The final signature starts at zero creep. Check the blank left cell
  opposite 9 and the blank right cell opposite 10. Full padding adds
  two entirely blank sides. Check [the pure ordering model](../../../src/booklet.ts)
  separately from [the saved document](../../../test/booklet.test.ts).
- The two TOC links and the structure tree survive on the source.
  The booklet contains page artwork with no link annotations or structure
  tree. Use the reading copy to verify navigation.

Repeat the [embedded label check](#check-embedded-labels) with `Booklet()`.
On the live WOFF2 source `Café prices` extracted as `& D I « S U L F H V`.
Saving and reopening before imposition restored the text (`drj0`).
On a 100 × 100 pt sheet, a 50 pt margin produced a zero-scale placement.
A 110 pt gutter alone put the right cell off the sheet (`xkmh`).
Check both cell dimensions before calling `Booklet`.

## Quarter turns on printed sheets

The [README example](../../../README.md#size-a-sheet-for-rotated-pages)
draws a 20 × 10 red rectangle at (10, 20). The [rotation tests](../../../test/compose-rotation.test.ts)
move it to (21, 43) inside the offset CropBox `[11, 23, 111, 93]`.
Both cases have the same visible geometry. The `eibe` fix in `0f8d932a`
corrects the 90° and 270° placements and leaves 0° and 180° unchanged.

Save and reopen each one-cell sheet and compare every pixel with the
displayed source at one pixel per point. Count columns and rows from
zero at the top left. Each range includes both endpoints.

| Source rotation | Explicit sheet size | Red columns | Red rows |
|---|---|---|---|
| 0° | 100 × 70 | 10–29 | 40–49 |
| 90° | 70 × 100 | 20–29 | 10–29 |
| 180° | 100 × 70 | 70–89 | 20–29 |
| 270° | 70 × 100 | 40–49 | 70–89 |

At 90° the default left-bound booklet places the mark in columns 90–99
on the front of a 140 × 100 sheet. Omit `pageSize` to check the default
100 × 70 cells. The artwork scales by 0.7 with 25.5 pt of space on each
side. Check [stamps and comparison marks](2026-12-19-composition-and-navigation.md#import-and-place-a-page)
separately because they use different target rectangles.

## Rotation and overflow

For the unrotated control, [check line positions and word spacing](2026-12-23-text-authoring-and-font-subsets.md#inspect-wrapping-and-word-spacing)
before comparing angles.

Run the [spine label](../../../README.md#rotate-a-wrapped-text-block) for
`25u9` on separate pages at 0°, 90° and a negative angle. Each call should
leave `Archive` for the next box. At 90° the lower-left anchor stays at
`[120, 300]` and the box occupies `[88, 300, 120, 420]`. Check that the
two lines and any underlines turn together. The second call places
`Archive` at anchor `[160, 300]` and returns `null`. Its rotated box
occupies `[128, 300, 160, 420]`. Both boxes use the same angle.

For wrapped plain text, compare the emitted text-showing operators in
[the rotation tests](../../../test/textblock.test.ts). A change in the
angle can change how extraction groups glyphs into fragments. Fragment
count alone cannot establish that the lines wrapped differently. For a
zero angle compare the bytes with the default. Keep the rotation around
the completed block in [stamp.ts](../../../src/stamp.ts), outside line
breaking and alignment.
For unrotated controls, [compare box heights](2026-12-23-text-authoring-and-font-subsets.md#compare-box-heights)
and [check the shaped advance](2026-12-23-text-authoring-and-font-subsets.md#compare-kerning-and-wrapping)
before changing the angle.

### Check rotated links and inline boxes

For the first box use the following runs at 12 pt with 14 pt leading.
Repeat with `rotate` set to 0, 90 and −90. Reopen each saved page.

```ts
import type { TextRun } from '@asposefoss/pdf';

const runs: TextRun[] = [
  { text: 'North wing', link: 'https://example.com', underline: true },
  { text: '\nLevel two\nArchive', color: [1, 0, 0] },
];
```

The remainder contains one red run with text `Archive` at all three
angles. The first baseline starts at (120, 320), (100, 300) and
(140, 300) respectively. Two separate placement checks exposed gaps.

- **Link annotation (`1st6`).** The underline rotates but the link
  `Rect` stays at `[120, 317.516, 177.348, 328.616]` in every copy.
  At 90° the text is left of x = 120 and the link remains to its right.
- **Inline box (`awa0`).** Use the first run alone. Add a 10 × 10
  `atomics` item with `beforeRun: 1` and `align: 'baseline'`. Draw the
  rectangle passed to `paint`. It stays at `[177.348, 320, 10, 10]`
  in x, y, width, height order. The text matrix applies only to the
  wrapped stream. Check the separately painted box as well.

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
  before exercising the AFM fallback. [Keep the label fixed](../../../README.md#compare-latin-faces-and-encodings)
  across Helvetica, Helvetica-Bold, Times-Roman and Courier to isolate
  the effect of the face.
- For a Latin face, change the encoding or `/Differences` and compare
  the width of the mapped character. Symbol and ZapfDingbats use their
  built-in code tables. These reader cases do not expand the set of
  fonts accepted by `AddText`.

### Locate the next run

The SVG for a single label can contain just one `<text>` element.
Its family may resolve differently in another viewer. To check the
interpreter's placement directly, use [`buildSimpleTextPdf`](../../../test/helpers/build-text-pdf.ts)
with this stream and change `baseFont` for each run.

```pdf
BT /F1 9 Tf 20 250 Td (Also available) Tj 1 0 0 rg (I) Tj ET
```

The colour change puts the red I in a separate SVG element. Read x
from its `matrix(1 0 0 1 x 50)` transform. Subtract the initial 20 pt
to recover the label advance. For a raster comparison, render with
`ToPixels({ scale: 4 })` and divide the leftmost red pixel column by 4.
Here a red pixel has R greater than G by more than 25.

| Face | SVG origin x | First red pixel x in points |
|---|---:|---:|
| Helvetica | 75.521 | 76.25 |
| Helvetica-Bold | 80.030 | 80.50 |
| Times-Roman | 71.741 | 72.00 |
| Courier | 95.600 | 96.50 |

The ink begins to the right of the origin in all four cases. The
distance depends on the outline and raster sampling.

### Check encoded Latin advances

For `g6nt`, use [`buildSimpleTextPdf`](../../../test/helpers/build-text-pdf.ts)
with `BT /F1 9 Tf 20 250 Td (A) Tj ET`. Keep WinAnsi as the base
encoding and change only `baseFont` and `differences`. Subtract the
left edge from the right edge of the first fragment. The reference
column uses [`stdGlyphWidth`](../../../src/metrics.ts) × 9 / 1,000.

| Face | `differences` | Extracted text | Reference | Read back |
|---|---|---|---:|---:|
| Helvetica | omitted | A | 6.003 | 6.003 |
| Helvetica | `65 /bullet` | • | 3.150 | 3.150 |
| Helvetica | `65 /fraction` | ⁄ | 1.503 | 4.500 |
| Helvetica-Bold | `65 /fi` | ﬁ | 5.499 | 4.500 |
| Courier | `65 /fi` | ﬁ | 5.400 | 4.500 |

The last three codes extract correctly but lose their advance (`av7i`).
The [reader](../../../src/font.ts) maps Latin characters through WinAnsi.
An unrepresentable glyph retains the 500-unit estimate. This case uses
an explicit encoding, independently of the missing-encoding case (`8mar`).

Keep the missing-array control separate from a short `/Widths` array.
With an array, a supplied width or explicit `/MissingWidth` takes
precedence over the program. If none applies the reader uses zero.
With no array, the reader tries the embedded program and then the
face metrics. For `/MacRomanEncoding` the byte `0xD5` selects
`quoteright` (1.998 pt in Helvetica), while WinAnsi selects
`Otilde` (7.002 pt).

### Compare a rotated label with its advance

Combine the `g6nt` label with the `25u9` box from `469o`. Use
`AddTextBlock('Also available', [120, 300, 120, 32], { font: 'Helvetica', fontSize: 9, leading: 12, rotate })`
on a fresh Letter page per angle. The remainder is `null` throughout.
Reopen and compare the first fragment with the baseline obtained by
rotating the endpoints (120, 323) and (175.521, 323) about (120, 300).

| Degrees | Baseline end | Observed fragment `quad` on `a97d6534` |
|---:|---|---|
| 0 | (175.521, 323) | `[120, 323, 175.521, 332]` |
| 90 | (97, 355.521) | `[97, 300, 97, 359.517]` |
| −90 | (143, 244.479) | `[143, 300, 143, 309]` |
| 180 | (64.479, 277) | `[120, 277, 113.997, 286]` |

The advance remains 55.521 pt. The [fragment bounds](../../../src/text.ts)
can collapse to zero width or miss the baseline end (`t6rh`). Use the
saved `cm` transform and the rendered page to check rotation separately
from the fragment coordinates.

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

Repeat with `<4161> Tj` in Symbol and `<346C> Tj` in ZapfDingbats.
The pairs measure 12.177 and 14.733 pt. Insert `80 Tz` after `Tf` to
get 9.7416 and 11.7864 pt. Compare with a tolerance for rounding.
As a control, set `/FirstChar` and `/LastChar` to 65 for Symbol or 52
for ZapfDingbats, with `/Widths [500]`. Save, reopen and measure only
the first byte at normal scale. Both advances should now be 4.5 pt.

Keep that one-entry array and measure the **whole pair** again.
With no embedded program and no `/MissingWidth`, both pairs still
advance 4.5 pt. Add `/MissingWidth 300` to the font descriptor, save
and reopen. Each pair now advances 7.2 pt, from `(500 + 300) × 9 / 1000`.
[The width lookup](../../../src/font.ts) consults the AFM table only
when the simple font lacks a `/Widths` array. An uncovered
byte in a partial array follows the dictionary's fallback path.

Also check `GetText()` and `Search()` on the pairs. The current reader
returns `Aa` and `4l` in the absence of an explicit mapping. It finds
the Latin A but misses U+0391 and U+2714 in their respective fonts
(`lh8y`). A correct width alone cannot verify the character mapping.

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
npm test -- test/nup.test.ts test/compose-rotation.test.ts test/booklet.test.ts test/textblock.test.ts test/std14-widths.test.ts test/font-program-widths.test.ts test/readme-api.test.ts
```
