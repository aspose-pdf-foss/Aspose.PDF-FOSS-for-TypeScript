# Font recovery and PostScript verification

Epic `jlcc` covers three different questions about a glyph. Which character
does it represent? Which outline did the printer select? Where should
the points of that outline lie? The fourth task measured how much the
result can change if a viewer supplies the font.

## Run the regression tests

```sh
npm test -- test/glyph-recovery.test.ts test/pscidfont.test.ts test/pstext-inventory.test.ts test/ttinstructions.test.ts test/optimize-unembed.test.ts test/unembed-drift.test.ts test/readme-api.test.ts test/package-metadata.test.ts
```

On 17 December 2026, 84 tests in eight files passed on Node.js 24.16.0.
The font removal tests check the optimizer and the comparison logic.
The [original renderer measurements](2026-12-14-font-unembedding.md)
have their own reproduction instructions.

## F1 · Recover a character

Run the [recovery example](../../../README.md#recover-unmapped-text-from-glyph-outlines)
with `fonts/LiberationSans-Regular.ttf` and a
[symbolic subset](../../../test/helpers/build-glyph-recovery.ts) of that
face. For `Café 29` the default read is empty. Supplying the reference
recovers seven characters. A search for `Café` returns the original
glyph positions with `inferred: true`. Another default read stays empty.

[Recovery tests](../../../test/glyph-recovery.test.ts) cover Hebrew,
Cyrillic and Latin text. A Latin A and Cyrillic А with the same outline
produce two candidates and no character. With text `ZZZY`, candidates
`ZY` and three available comparisons, only `ZZZ` is recovered. The
repeated glyph shares a decision, but comparing Y needs another two
comparisons. Four suffice for the complete text.

[Eligibility](../../../src/glyphrecovery.ts) is per font dictionary.
A partial `/ToUnicode` prevents inference for the entire font. Requested
`/ActualText` spans take priority. Neither the decoded font nor later
operations inherit the guesses.

## F2 · Follow a downloaded CID

The [PostScript fixture](../../../test/pscidfont.test.ts) splits a
two-byte glyph ID across strings in `CIDMap`. At 20 points the two
CIDs in `<01000101>` select glyphs 2 and 1. The advance is 26 points,
so a start at x = 5 ends at x = 31. Reopen the output, check for `BA`
and compare ink on both glyphs. Correct spacing alone cannot establish
that the importer painted the right outline.

[Downloaded TrueType fonts](../../../README.md#import-downloaded-truetype-fonts)
use a separate subset for each `GlyphDirectory` revision. Tests cover
late glyphs, IDs above 255, restore and failures before page installation.
The VM charges expanded outline data before building the font.

## F3 · Check an instruction-built outline

The [assembly tests](../../../test/ttinstructions.test.ts) render an
instructed glyph and a directly stored reference at 100 pixels per em.
Compare every pixel, then check the outline after subsetting. The
[interpreter](../../../src/ttinstructions.ts) keeps small grid adjustments
and changes to metric points alone out of the visible outline. A bad
opcode discards earlier moves. Exhausting `maxGlyphOperations` raises
`ResourceLimitError` even if setup was cached.

## F4 · Measure substitution

All eight cases in the [three-renderer study](2026-12-14-font-unembedding.md)
exceeded a proposed tolerance in at least one renderer. Broader removal
remains deferred. The [public option](../../../README.md#check-standard-14-font-removal)
continues to target eligible simple Type 1 fonts naming a Latin Standard-14
face. The Nimbus Sans control reported 104,001 raw stream bytes removed.
Compare saved file lengths separately.

[Optimizer tests](../../../test/optimize-unembed.test.ts) cover the
`ktka` follow-up. Check PDF/A, PDF/X and PDF/UA declarations and the
older PDF/X identification keys in `/Info`. The protected program must
survive save and reopen, with a reason in `unembedSkipped`. Run the same
case without a declaration to confirm that the control remains eligible.
