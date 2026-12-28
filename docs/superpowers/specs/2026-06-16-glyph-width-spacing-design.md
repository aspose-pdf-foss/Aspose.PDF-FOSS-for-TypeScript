# Real Glyph-Width Spacing for Text Extraction — Design

**Issue:** aspose-pdf-foss-for-ts-722 (P3, feature)
**Date:** 2026-06-16
**Discovered from:** aspose-pdf-foss-for-ts-e37 (Page text extraction)

## Why measure character codes

`722` replaced a fixed half-em guess with widths from PDF font dictionaries.
[Default text extraction](../../../README.md#check-inferred-spaces) measures
gaps from the previous pen position. A single code can map to `fi` through
`/ToUnicode`, or contribute no readable text at all. In both cases that code
still advances the pen once. Counting Unicode characters would move every
subsequent glyph in the string.

## Horizontal width lookup

[`TextFont`](../../../src/font.ts) separates the character code, the CID
selected by a composite encoding and the Unicode result. These are the
current lookup rules, including the program and Standard-14 fallbacks
added after the original change.

| Font | Lookup | If the entry is missing |
|---|---|---|
| Simple, `/Widths` present | `/FirstChar` plus the array index gives the byte code. Numeric values include zero. | Use the descriptor's explicit `/MissingWidth`, then a program advance, then zero. |
| Simple, no `/Widths` array | Try the embedded program. | Use [Standard-14 widths](../../../README.md#check-standard-14-text-widths). Unknown face names fall back to Helvetica. A Latin code without a single WinAnsi mapping keeps the [500-unit estimate](../notes/2026-12-19-proof-sheets-and-text.md#check-encoded-latin-advances) (`av7i`). |
| Type 0 | Resolve the encoding CMap to a CID and read `/W` on the first descendant. | Use an explicit `/DW`, then a program advance, then 1,000 units. |

For `/W [3 [1000] 5 6 400]`, CID 3 uses the array form. The inclusive
range assigns 400 to both 5 and 6. With `/DW 600`, codes mapping to
CIDs 3, 5 and 9 advance a total of two em. Only an identity encoding
lets the reader use the input code directly as the CID. `/CIDToGIDMap`
selects a glyph in the program, a separate step from indexing `/W`.

Widths normally scale by 0.001. [Type 3](../../../README.md#inspect-legacy-fonts-and-calculator-functions)
uses the horizontal `/FontMatrix` scale. `dictWidth` reports only widths
stated by the PDF. `advance` can also consult a program or use a fallback.

## Text state and inferred spaces

`decodeRun` reports `text`, `width`, `vwidth`, `ncodes` and `nWordSpaces`.
Widths are in em before character and word spacing. The
[content walker](../../../src/text.ts) uses `decodeGlyphs` to retain the
individual code positions. For a horizontal code `glyphDisplacement`
computes the following displacement in text space.

```text
dx = (width × fontSize + Tc + wordSpacing) × (Tz / 100)
```

`wordSpacing` is `Tw` only for a one-byte `0x20` code. The byte count
belongs to that code, including in a mixed-width CMap. Numeric `TJ`
elements move the pen separately. For a horizontal adjustment `n`, add
`−n × fontSize × (Tz / 100) / 1000` to the pen position. This movement
occurs after the previous advance, so it can open a gap even within one
array. [Vertical writing](../../../README.md#read-cjk-text-and-vertical-columns)
uses `/W2` and `/DW2` for vertical advances.

`emitGlyphs` advances the text matrix before suppressing hidden events.
It transforms each pen position into page coordinates. For the default
reading order, `assembleLines` uses a gap strictly greater than 0.25
times the next run's effective size and avoids inserting a second space
beside an existing one. [Compare −250 with −251](../notes/2026-12-18-extraction-fidelity.md#check-a-tj-adjustment)
at 12 pt and 100% scale. Only the second creates an inferred space.
Raw and grid modes have separate placement rules.

## Verification

[Compare the narrow and wide glyphs](../notes/2026-12-18-extraction-fidelity.md#glyph-advances-and-word-gaps)
and test both CID width forms. Check explicit and missing defaults
separately in the [simple](../../../test/font-program-widths.test.ts)
and [composite](../../../test/font-cid-program-widths.test.ts) program
tests. The [Standard-14 cases](../../../test/std14-widths.test.ts) cover
fonts without a width array.
