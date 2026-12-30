# Verify text layout and embedded fonts

The [text design](../specs/2026-06-22-font-text-authoring-design.md) (`8u8.1`)
and [embedding design](../specs/2026-06-23-font-embedding-subsetting-design.md)
(`gnr.1`) describe the original scope. Use the checks below for the current
implementation. Run these from the repository root.

```sh
npm test -- test/stamp.test.ts test/stamp-fonts.test.ts
npm test -- test/layout.test.ts test/textblock.test.ts test/richlayout.test.ts test/cluster-font-fallback.test.ts
npm test -- test/sfnt.test.ts test/subset.test.ts test/fontembed.test.ts test/embedded-authoring.test.ts test/rich-run-features.test.ts
```

For [rotated wrapped text](2026-12-19-proof-sheets-and-text.md#rotation-and-overflow),
compare the remainder before inspecting the painted lines. Link
annotations and inline boxes have separate geometry.

## Stamp an existing page

For `b3y`, run the [page number and watermark example](../../../README.md#stamp-text-on-a-page)
on [`buildStampTarget()`](../../../test/helpers/build-stamp-target.ts).
Set the first page's `CropBox` to `[5, 10, 295, 190]` and add a second
Letter page before stamping. After a full save and reopen, check these
results in `GetText()` and the decoded `Contents`.

| Check | Expected result |
|---|---|
| Existing content | Page one still contains `Original` in Courier. Page two contains `Page 2`. |
| Right alignment | `Page 1` measures 31.69 points in 10-point Helvetica. The matrix starts at (223.31, 30) so the baseline ends at (255, 30). |
| Rotation | The midpoint of the `DRAFT` baseline is (150, 100). At 45 degrees its origin is about (72.07, 22.07). |
| Removal | Only `DRAFT` has an ID. Removing `'draft'` returns 1. Save again and check that `Original` and `Page 1` remain. |

Use the [single-line tests](../../../test/stamp.test.ts) to check reuse.
Two Helvetica stamps share one WinAnsi Helvetica entry. With the same
opacity below 1 they share one `/ExtGState` too. At opacity 1 a fresh
stamp needs no `gs` operator. Repeat on `buildInheritedResourcesTarget()`
to check that adding a font keeps inherited resources accessible.

### Reopen between stamps

Open `buildInheritedResourcesTarget()`. Add `'First'` at (20, 60), save
and reopen, then add `'Second'` at (20, 30) and reopen another full save.
Use `{ opacity: 0.5, stampId: 'proof' }` both times. The page retains
Courier for `Inherited`, one WinAnsi Helvetica for both new lines and
one opacity state. `GetContentStamps()` still reports two text stamps.
`RemoveContentStamps('proof')` returns 2. After saving and reopening
again, `GetText()` returns just `Inherited`.

### Check the stamp color

An existing opacity resource can carry a blend mode (`w0p8`).
Use [`buildSvgPdf`](../../../test/helpers/build-svg-fixtures.ts) with
`mediaBox: [0, 0, 200, 200]` and these resource and content strings.

```text
<< /ExtGState << /G0 << /Type /ExtGState /ca 0.5 /CA 0.5 /BM /Multiply >> >> >>
q /G0 gs 0 0 1 1 re f Q 1 1 0 rg 0 0 200 200 re f
```

The yellow fill covers the first mark and `Q` has restored the prior
graphics state. Call `page.AddText('H', 20, 50, { color: [0, 1, 1], fontSize: 100, opacity: 0.5 })`.
Save, reopen and sample (31, 110) with `ToPixels({ scale: 1 })`.

* With `/Normal` in place of `/Multiply`, the cyan letter over yellow
  gives the expected RGBA (128, 255, 128, 255).
* With `/Multiply`, the stamp emits `/G0 gs` and gives (128, 255, 0, 255).
  [`registerExtGStateIn`](../../../src/pagecontent.ts) matches the alpha
  entries and skips soft masks, but it can reuse a state containing `/BM`.

## Measure and place a stamp

For `8u8.2`, select [a Latin face](../../../README.md#measure-text-and-choose-a-font)
and use the same size and face for measurement and drawing. In 12-point
Courier, `Hi` advances 14.4 points. Centring it at (100, 50) should put
the text matrix origin at (92.8, 50). Repeat the stamp and inspect the
page's font resources. Both placements should select the same Courier
entry. Change the second to Times-Bold and verify the two base names
after saving. Compare [extracted advances](2026-12-19-proof-sheets-and-text.md#standard-14-advance-widths)
separately from the ink bounds.

The public [`AuthoringFont`](../../../src/stamp.ts) type also admits
Symbol and ZapfDingbats through `StdFont`. At size 12, measuring AB
with these names gives 16.668 and 17.736 pt respectively. Both
`AddText` and `AddTextBlock` reject them. With `fallbackFonts: []`
measurement also rejects them. Try zero, negative and non-finite sizes
separately. Measurement can return unusable advances for these (`cvut`).

For JavaScript inputs, check each coordinate and channel (`bmwd`).
Deleting slot zero from `[72, 600, 60, 30]` before the Courier block
below can write `NaN 618 Td`. A sparse RGB triple `[1, , 0]` can produce
`1 NaN 0 rg` on a stamp, a block or a run. Inspect decoded page content.

For a shaped stamp, [compare both run directions](2026-12-17-codecs-standards-and-loaders.md#check-cursive-placement-in-a-saved-pdf)
with the same right anchor. Check the baseline origin against the
measured advance and inspect the vertical offsets separately.

## Inspect wrapping and word spacing

Run the [two-box example](../../../README.md#continue-justified-text-in-another-box).
Inspect `new TextDecoder().decode(page.Contents)` and the return value
from the first call.

| Check | Expected result |
|---|---|
| Wrap and continue (`8u8.3`) | The first two lines contain `aaa bbb` and `ccc ddd`. The string `eee fff` goes to the wider box. A height below 15 leaves the entire input for the next box. |
| Place lines (`8u8.4`) | The top is at 630. The first baseline is at 618 and the next at 603. Raise the height to 40 and use `valign: 'bottom'` to keep those baseline positions. |
| Justify (`8u8.5`) | Look for `9.6 Tw` before the first line and `0 Tw` before the second. The last visible line stays at its natural width even with overflow. |

Replace the first wrap with a newline. Neither line should stretch.
Try a single word with no permitted break to check horizontal overflow.
For other controls see [Unicode line breaking](2026-12-17-codecs-standards-and-loaders.md#unicode-line-breaking)
and [block rotation](2026-12-19-proof-sheets-and-text.md#rotation-and-overflow).
Repeat with an embedded run. The whole block should use left alignment
when justification is requested.

### Compare box heights

Use the [Courier example](../../../README.md#compare-line-positions-and-remainders)
at x = 72, y = 600 and width 60. Inspect the first `Td`, subsequent
relative moves and `Tw` settings. Keep the 12 pt size and 15 pt leading.

| Height | Returned string | Top-aligned baselines |
|---|---|---|
| 14 | `aaa bbb ccc ddd eee fff` | None |
| 15 | `ccc ddd eee fff` | 603 |
| 30 | `eee fff` | 618, 603 |
| 40 | `eee fff` | 628, 613 |

At 40 pt, centre alignment along the vertical axis moves both baselines
down 5 pt. Bottom alignment moves them down 10 pt. The first line
stretches only when another line fits. For the one-line case, check
the natural advance even though the next word would wrap.

- **No line fits (`nm8h`).** Prefix the input with two spaces at height
  14. The page stays empty but the prefix disappears from the return
  value. Giving the two spaces their own red run loses that run too.
  Keep this case separate from the [consumed separator and raw tail](../../../test/layout.test.ts)
  after a successful break.
- **Indent.** At height 30, use left alignment and
  `firstLineIndent: 12`. Pass the text as a single run. Expect
  `aaa` at x = 84 and `bbb ccc` at x = 72. The remaining run contains
  `ddd eee fff`. The plain string path with no tabs or fallback list
  still begins at x = 72.
- **Styles.** Put `eee fff` in a final Times-Bold run after a Courier
  run ending with a space. At height 40 the remainder retains its font.
  Give that run an embedded face to check the block-wide effect on
  justification even before the run appears on the page.

## Compare kerning and wrapping

For `8u0.3` and `8u8.3`, run [`fitLabel`](../../../README.md#check-whether-kerning-changes-a-line-break)
using `fonts/LiberationSans-Regular.ttf`. Compare the first baseline and
the saved show operators in the 34 × 15 pt box at (40, 400).

| Input at 12 pt | First x | First line | Remainder |
|---|---:|---|---|
| AV AV, kerning enabled | 41.09375 | `TJ` with three adjustments | `null` |
| AV AV, kerning disabled | 57.992188 | One `Tj` for AV | `'AV'` |
| Separate runs A and V AV, kerning enabled | 40.203125 | `Tj` then `TJ` | `null` |

The first adjustment of 74.21875 thousandths of an em saves
0.890625 pt. Splitting the first pair removes that adjustment.
The y coordinate stays at 403. Check the [feature inheritance tests](../../../test/rich-run-features.test.ts)
separately from these metrics.

Use the [synthetic ligature font](../../../test/shape-authoring.test.ts)
with `f`, `i` and space mapped to glyphs 10, 11 and 3. Let `liga`
replace 10 and 11 with 20. At size 12, `fi fi` measures 51.6 pt
with shaping and 54 pt without. In a 52 × 15 pt box with 15 pt leading
the shaped line fits. With `features: { liga: false }` the second
word remains. Add the test's glyph 12 for j and the −40 unit pair
adjustment after glyph 20. Expect `fij` to measure 37.92 pt and emit
`[<0014> 40 <000c>] TJ`.

Insert U+200C between the first f and i. The built-in shaper skips
the missing non-joiner and still forms the ligature (`rl1q`).
The word measures 24 pt. With `liga` disabled, the word measures
25.2 pt and the second word wraps. Compare glyphs and advances
because the non-joiner can still appear in extracted text.

## Check logical text and coverage

For fallback fonts, [check the selected glyphs](2026-12-30-multilingual-authoring.md#check-a-cluster-before-and-after-saving)
as well as the extracted text. A split combining sequence can extract
correctly even when the base and mark come from different faces.

Use [`readRtlLabel`](../../../README.md#read-a-right-to-left-label-after-saving)
with Liberation Sans. Repeat as a block at `[40, 400, 160, 15]` with
15 pt leading, 12 pt size and right alignment. The two letters advance
14.712890625 pt. Both the stamp and block start at x ≈ 185.287109.

| Shaping path | Saved glyph order | `GetText({ actualText: true })` code points |
|---|---|---|
| Built-in | Bet, alef | U+05D1 U+05D0 |
| Built-in with `fallbackFonts: []` | Bet, alef | U+05D0 U+05D1 |
| `shape: false` | Alef, bet | U+05D0 U+05D1 |

The last row loses visual reordering. A [callback handling a run](../../../test/caller-shaper-reference.test.ts)
also supplies logical replacement text via the writer. Compare the
[direction and attachment tests](2026-12-17-codecs-standards-and-loaders.md#built-in-shaping-and-cursive-attachment)
for Arabic joining and marks.

For `g8sp`, draw A, U+4E00 and B with the same shaped font. The
saved show string contains only glyphs 0024 and 0025 in hex, yet
extraction includes U+4E00. Moving it before A loses it on extraction.
The [source mapping](../../../src/embeddedfont.ts) uses the interval up
to the next cluster. A gap can become part of the preceding glyph's
text. [Partial loss in a shaped span](../../../test/textcoverage.test.ts)
does not trigger `onUndrawable`. To require coverage, repeat with
[`fallbackFonts: []`](../../../test/cluster-font-fallback.test.ts)
and expect `UnsupportedFeatureError`.

## Follow a glyph through the TrueType subset

1. **Parse the face (`gnr.2`).** The [parser fixture](../../../test/sfnt.test.ts)
   maps A and B to glyph IDs 1 and 2. At 1,000 units per em their advances
   are 600 and 700. Read the mapping from `cmap`, advances from `hmtx`
   and outline offsets from `loca`. A saved subset can omit `cmap`.
2. **Rebuild the outlines (`gnr.3`).** In the [composite fixture](../../../test/subset.test.ts),
   request only glyph 3. It depends on glyph 2. The subset keeps original
   IDs 0, 2 and 3 in that order. Reparse it and check that new glyph 2
   refers to new glyph 1 and that their advances are 800 and 700 respectively.
   The caller's input buffer must remain unchanged.
3. **Inspect the PDF (`gnr.4`).** Follow the Type0 font's `/DescendantFonts`
   to a CIDFontType2 and its descriptor's `/FontFile2`. Check `/Length1`
   against the decoded program size. The CID is the original glyph ID.
   `/W` gives widths by CID and `/CIDToGIDMap` translates CIDs to subset IDs.
   A horizontal font normally uses `/Identity-H`. In the [alias test](../../../test/fontembed.test.ts),
   the encoding maps codes 1 and 65535 to CID 1. Both advances match, while
   `/ToUnicode` decodes the pair as `AB`. This catches accidental use of the
   CID as the extraction key.

For other inputs see [font loading](2026-12-18-font-sourcing.md#check-the-selected-and-embedded-faces)
and [CFF subset mapping](2026-12-19-cff-subsetting.md#check-the-mapping-and-the-fallback).

## Compare two saves of Liberation Sans

Use [labelPage and inspectLabels](../../../README.md#check-a-truetype-subset)
with [Liberation Sans Regular](../../../fonts/SOURCES.md). For this check
start with one page and measure `Δοκιμή` at 18 pt on that page before
drawing either label. The width is 55.4150390625 pt. Saving at this point
gives an empty font inventory. Draw `Café prices` and save. Now add the
second page and draw the Greek label with the same handle. Save again.

The [source parser](../../../src/sfnt.ts) found 2,620 glyphs, 2,048 units
per em and glyph 171 for U+00E9. Its advance is 1,139 units. Read the
two bytes at offset `2 * 171` of the decoded `/CIDToGIDMap` as an unsigned
big-endian value. Look up that glyph in the decoded `/FontFile2`.

| Label set | Decoded bytes | Glyphs | Subset ID of é | Component IDs |
|---|---:|---:|---:|---|
| Source font | — | 2,620 | 171 | 72, 118 |
| First label | 5,792 | 13 | 12 | 5, 11 |
| Both labels | 6,928 | 22 | 13 | 5, 12 |
| [Tagged Markdown sheet](2026-12-17-markdown-authoring.md#compare-font-settings) with one face | 9,428 | 36 | 17 | 10, 16 |

Every saved program retained the 1,139-unit advance. The PDF width
was 556 in `/W` for CID 171. Repeating each label save without drawing
again gave identical bytes. Check the [composite closure](../../../src/subset.ts)
and [CID mapping](../../../src/fontembed.ts) when comparing another font.
The number of text characters alone cannot predict the glyph count.

### Keep the handle with its document

An [EmbeddedFont](../../../src/embeddedfont.ts) records glyphs and resource
numbers for its registering document. To reproduce `o5mm`, register the face
in document A and pass it to document B for `AddText('Café', 72, 700, { font })`
on a page or `AddMarkdown('Café', { style: { font } })`. Both calls can
succeed while the reopened file lacks an embedded program and extracts
incorrect text. Repeat with a handle obtained from B. Check the program
and text separately. Keep the original font bytes for registration after
reopening a file.

## Save and reopen the document

For `gnr.5`, run [the two-page example](../../../README.md#embedding-a-font-arbitrary-unicode)
with `fonts/LiberationSans-Regular.ttf`. Repeat with
`doc.AddFontFile('fonts/LiberationSans-Regular.ttf')`. Reopen each save.
Expect one TrueType font and the texts `Café prices` and `Δοκιμή` in page
order. A separate document that only registers and measures the same face
should have no embedded program after reopening.

Repeat with [Nimbus Sans Regular](2026-12-19-cff-subsetting.md#measure-the-font-program)
to exercise CFF. Check both pages against one embedded program and
compare it with the single-label run.

The [small Unicode fixture](../../../test/embedded-authoring.test.ts) covers
only A and 中. Together they measure 15.6 points at size 12. Drawing `Zx`
without shaping or fallback should reserve no font object. With
`fallbackFonts: []`, missing coverage should raise `UnsupportedFeatureError`.
Save the unchanged fixture twice and compare the bytes. Then add another
covered glyph and check extraction again after saving.
