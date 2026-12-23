# Check positioned text and block grouping

Run the [invoice example](../../../README.md#compare-positioned-fragments-and-text-blocks)
and compare the same page through both APIs. The flat list answers which
run the PDF painted first. The tree answers which runs occupy the same
line. Neither operation needs a tagged PDF.

## Follow a run in drawing order

For `cgs.1`, start with the glyphs from `visitContent` in
[`text.ts`](../../../src/text.ts). The invoice paints `Paid` first and
`19.50` before `Total`. Keep that order in `GetTextFragments()`.
The amount uses 12-point Courier, so its five characters span 36 points
from x = 156 to x = 192. Compare coordinates with a tolerance.

- Check the font object, writing direction and baseline. The size and
  angle differences must each be below 0.01 in page units and radians
  respectively. The baseline tolerance is `max(2, 0.5 * fontSize)`.
- Measure along the writing direction. The gap from the previous pen end
  may be at most half the incoming size in either direction. A large
  backwards move starts a new fragment even when the style matches.
- A forward gap over a quarter of the incoming size can supply a space
  inside a fragment. Check the [boundary cases](../../../test/text-fragment-spaces.test.ts)
  for ordinary kerning, a missing word separator and an existing space.
- An [editable handle](../../../README.md#edit-a-positioned-fragment) can
  represent more than one text-show string. A read can succeed where a
  single-occurrence edit is unsupported. Read the handles again after
  editing and check that the other occurrences stayed put.

## Reconstruct lines and blocks

For `cgs.2`, inspect `blocksFromFragments`. It sorts by decreasing lower
edge, then increasing left edge. Compare each incoming lower edge to the
first one in the current line using `max(2, 0.5 * fontSize)`. Within a
line, sort by left edge. At the boundary between two fragments a gap
over a quarter of the next font size can insert a missing space.

In the first invoice line, `Total` occupies offsets [0, 5) and `19.50`
occupies [6, 11). The space between them belongs to neither style range.
Slice `line.text` with these offsets. The nested fragments are plain
records. A line with no emphasis or script has no `styles` property.

For two adjacent lines let `h` be the larger box height. The shared
`groupLineBlocks` rule starts another block if the lower edge drops by
more than `1.6 * h` or the left edge shifts by more than `2 * h`.
At size 12 the 14-point drop to `Tax included` keeps the first two
lines together. The 66-point drop to `Paid` starts the next block.
Moving `Tax included` to x = 108 also separates it from `Total`.
Check the block text for newline separators and its bounds for the
union of the line boxes.

For controls use an image-only page, a switched-off layer and a rotated
label. The image alone yields two empty arrays. Use `includeHidden: true`
to restore the hidden run. Compare [vertical reading order](../../../README.md#read-cjk-text-and-vertical-columns)
with the geometric grouping and [check horizontal advances](2026-12-19-proof-sheets-and-text.md#standard-14-advance-widths)
independently of the ink.

## Focused tests

```sh
npm test -- test/text-fragments.test.ts test/text-fragment-spaces.test.ts test/text-fragment-style.test.ts test/structured-text.test.ts test/identified-text-edits.test.ts test/text-rotated-layout.test.ts test/vertical-writing.test.ts test/optional-content-extract.test.ts
```
