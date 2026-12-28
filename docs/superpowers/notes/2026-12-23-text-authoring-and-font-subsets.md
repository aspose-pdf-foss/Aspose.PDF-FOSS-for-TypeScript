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
