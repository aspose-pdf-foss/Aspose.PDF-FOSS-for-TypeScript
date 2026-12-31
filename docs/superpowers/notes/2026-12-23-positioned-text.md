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
For rotated horizontal runs, [check the transformed baseline](2026-12-19-proof-sheets-and-text.md#compare-a-rotated-label-with-its-advance)
separately. The reported fragment can miss its endpoint (`t6rh`).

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

### Vary one glyph position

Use the [saved Courier example](../../../README.md#check-the-bounds-of-a-merged-run)
for both `cgs.1` and `cgs.2`. Start each case on a fresh page. At 10 pt
the first letter advances six points, ending at x = 26. Hold the second
baseline at y = 80 and change only the x coordinate of `B`.

| x of B | Gap | Flat fragment texts | First line text |
|---:|---:|---|---|
| 28.5 | 2.5 | `["AB"]` | `AB` |
| 29 | 3 | `["A B"]` | `A B` |
| 31 | 5 | `["A B"]` | `A B` |
| 32 | 6 | `["A", "B"]` | `A B` |

At x = 31 the fragment builder supplies the space. At x = 32 the line
builder supplies it. The two calls to `AddText` produce separate source
strings. Calling `MoveBy(1, 0)` on the first handle raises
`UnsupportedFeatureError` in the first three cases and moves only `A`
in the last case. Read the handles again. Moving `A` to x = 21 reduces
the gap to five points, so the two runs now form one `A B` fragment.

Now fix x = 26. Compare `page.Search('B')[0].hits[0].quad` with the
fragment, line and block boxes after reopening. At y = 84 the merged
top rises to 94. At y = 76 the merged bottom stays at 80, missing the
lower four points of `B` (`6zu3`). At y = 75 the letters still merge.
At y = 74.9 they form two lines in one block with box
`[20, 74.9, 32, 90]`. This case uses ordinary horizontal text throughout.
For rotation see [the separate baseline checks](2026-12-19-proof-sheets-and-text.md#compare-a-rotated-label-with-its-advance).

## Reconstruct lines and blocks

For `cgs.2`, inspect `blocksFromFragments`. It sorts by decreasing lower
edge, then increasing left edge. Compare each incoming lower edge to the
first one in the current line using `max(2, 0.5 * fontSize)`. Within a
line, sort by left edge. At the boundary between two fragments a gap
over a quarter of the next font size can insert a missing space.

The invoice's first line spans `[72, 700, 192, 712]`. Its block extends
down to 686. In the first line, `Total` occupies offsets [0, 5) and `19.50`
occupies [6, 11). The space between them belongs to neither style range.
Slice `line.text` with these offsets. The nested fragments are plain
records. A line with no emphasis or script has no `styles` property.
For a lowered digit, [hold the coordinates fixed and change the drawing order](2026-12-18-extraction-fidelity.md#change-the-drawing-order-of-a-formula).
Compare the fragment text, the digit's style range and the exported line.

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

## Check text targets before and after editing

For `kprh.1` and `kprh.2`, compare [reading modes](../../../README.md#choose-a-reading-mode)
on the Courier fixture in [the extraction tests](../../../test/text-extraction-modes.test.ts).
The page paints `22` before `BB` on the lower line, then `A` and `1` above.
Compare exact strings, including the blank line and spaces.

| Mode | Expected string |
|---|---|
| `reading` | `"A 1\nBB 22"` |
| `raw` | `"22BB\nA 1"` |
| `grid` | `"A         1\n\nBB        22"` |

For the rotated `ABCDE` fixture, intersect `[35, 19, 45, 39]` with the
CropBox. All three modes return `BC`. The baseline endpoints have a
0.01 point rounding allowance. A search region instead tests the glyph
centre. Compare [semantic matches](../../../test/actual-text.test.ts)
with the painted glyphs before choosing an edit.

### Compare replacement bounds

Use `buildSimpleTextPdf` with Courier and this content to reproduce `e8ur`.

```text
BT /F1 10 Tf 20 80 Td /Span << /ActualText (office) >> BDC (XY) Tj EMC ET
```

`GetText()` reads `XY`. With `actualText: true` it reads `office`.
Both matches for `f` point to the same two glyphs. Replace the first
fragment with `Z` and reopen. The painted text now reads `Z`, but the
semantic read still returns `office` and a semantic search still finds `fi`.

Run [`inspectSpan`](../../../README.md#compare-a-semantic-match-with-its-source)
on the original page. All three reading modes give `office` with
`actualText: true`. Each `f` points to codes 88 and 89 and the same
`[20, 80, 32, 90]` box. Use one rectangle for both calls.

| Bounds | `GetText` with `rectangle` | `Search('f')` hits with `region` |
|---|---|---|
| `[20, 80, 32, 90]` | `office` | 2 |
| `[22, 76, 30, 94]` | Empty | 2 |
| `[20, 80, 25, 90]` | Empty | 0 |

The middle box includes both centres but cuts the advances. The last
includes only one centre. Neither yields a partial replacement string.

This untagged page gives `<pre><code>XY</code></pre>` in semantic HTML
and `XY` in a fixed span. For the [tagged paragraph](../../../README.md#compare-semantic-html-with-page-text),
`ActualText` on the structure element supplies `Deux colis` to semantic
HTML. Both page reads return `2 colis` and a search for `Deux` with
`actualText: true` has no hits. After `RemoveAllText()` and a save,
both page reads are empty but the paragraph still exports as
`<p lang="fr">Deux colis</p>`. Inspect the tree separately.

### Trace a column break and a page break

Use the first [paragraph fixture](../../../test/paragraph-read.test.ts).
Save and reopen, then compare `doc.GetParagraphs()` with the
[joined read](../../../README.md#follow-a-paragraph-across-columns-and-pages).

| Page | Separate text | Quad | Location in joined result |
|---|---|---|---|
| 1 | `This text\ngoes into` | `[20, 168, 74, 190]` | First part |
| 1 | `continues\nand flows` | `[160, 168, 214, 190]` | `continuations[0]` |
| 2 | `onto page two.` | `[25, 220, 109, 230]` | `continuations[1]` |

The joined paragraph keeps all five lines. Its `text` inserts one space
at each join and keeps the line breaks inside each part. Calling the
page method on page 1 stops after `and flows`. A joined handle refuses
`Align` even if the caller deletes the public `continuations` property.

### Measure one edit at a time

For `kprh.3`, run the [two-label example](../../../README.md#edit-a-positioned-fragment).
Check `Total` at (72, 700) and red `Paid` at `[84, 640, 108.012, 652]`.
Only the second label moves and changes to `Paid`. Try the old handle
again and expect `RangeError`. Verify an unencodable replacement leaves
the original handle usable. For a repeated Form, compare both occurrences
and the position of the next glyph.

In [the occurrence tests](../../../test/identified-text-edits.test.ts),
use Courier at 10 points and `20 100 Td (same) Tj 0 -20 Td [(same) -2000 (tail)] TJ`.
Move the second `same` by (4, 3), read it again, restyle with
`color: [1, 0, 0]`, read again and replace with `paid`. Compare the saved
glyphs and the last word to catch a shift in the rest of the `TJ` array.

| Word | Original quad | Saved quad |
|---|---|---|
| First `same` | `[20, 100, 44, 110]` | Unchanged |
| Second `same` | `[20, 80, 44, 90]` | `[24, 83, 48, 93]`, `paid` with RGB `[255, 0, 0]` |
| `tail` | `[64, 80, 88, 90]` | Unchanged |

For [alignment](../../../README.md#align-one-paragraph), use a fresh
Courier page at 10 points for each mode and draw
`20 180 Td 12 TL (a b) Tj T* (long longest) Tj T* (c d) Tj`.
After reopening, compare the right edges of `b` and `d`. The middle
line sets the paragraph width.

| Alignment | First line | Last line |
|---|---|---|
| `left` | 38 | 38 |
| `right` | 92 | 92 |
| `center` | 65 | 65 |
| `justify` | 92 | 38 |
| `fullJustify` | 92 | 92 |

## Verify page text cleanup

For `kprh.5`, compare the [operator fixtures](../../../test/remove-all-text.test.ts)
before and after [`RemoveAllText`](../../../README.md#remove-page-text).

1. Compare both text reads after reopening. Include undecodable and
   hidden text, the two quote operators and a marked sequence across
   streams. Verify image-only labels and inline image bytes survive.
2. Draw a shared Form twice and retain another use on a separate page.
   Only the edited page loses its text. Check the original Form used
   by the annotation appearance and tiling pattern separately.
3. Inherit a text clipping mode on the second Form invocation. Expect
   `UnsupportedFeatureError` and compare saved bytes with the input to
   the edit. A vector clip alone should survive a successful cleanup.

### Compare a shared Form after cleanup

Pass this stream to [`buildSharedFormPagesPdf`](../../../test/helpers/build-text-pdf.ts)
and run [`clearFirstPage`](../../../README.md#remove-page-text) on its bytes.

```text
/Span << /ActualText (logical) >> BDC BT /F1 12 Tf (words) Tj ET EMC 1 2 3 4 re f
```

After reopening, page 1 returns empty strings for both reads. Page 2
still reads `words` by default and `logical` with `actualText: true`.
Both retain one rectangle. Repeat from the original with
`Save({ incremental: true })` and compare the same results. Earlier
revisions can retain the original text.

For a separate page with one text run, try `0 Tr` and `3 Tr`, then
`4 Tr` and `7 Tr`. The first pair clears successfully. The clipping
modes throw `UnsupportedFeatureError` and leave saved bytes unchanged.

## Focused tests

```sh
npm test -- test/text-fragments.test.ts test/text-fragment-spaces.test.ts test/text-fragment-style.test.ts test/structured-text.test.ts test/identified-text-edits.test.ts test/text-rotated-layout.test.ts test/vertical-writing.test.ts test/optional-content-extract.test.ts
npm test -- test/actual-text.test.ts test/text-extraction-modes.test.ts test/paragraph-read.test.ts test/remove-all-text.test.ts
```
