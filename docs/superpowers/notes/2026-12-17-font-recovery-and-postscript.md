# Font recovery and PostScript verification

Epic `jlcc` covers three different questions about a glyph. Which character
does it represent? Which outline did the printer select? Where should
the points of that outline lie? The fourth task measured how much the
result can change if a viewer supplies the font.

## Run the regression tests

```sh
npm test -- test/glyph-recovery.test.ts test/pscidfont.test.ts test/pstext-inventory.test.ts test/ttinstructions.test.ts test/optimize-unembed.test.ts test/unembed-drift.test.ts test/readme-api.test.ts test/package-metadata.test.ts
```

On 31 December 2026, 84 tests in eight files passed on Node.js 24.16.0.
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

### Check the selection and budget

For `jlcc.1`, call `recoverLabel(symbolicPdf(face, 'Café 29'), face)`
using Liberation Sans Regular. The seven mapped codes are 1 through 7.
Their subset glyph IDs are 4, 5, 7, 9, 1, 2 and 3. The four search hits
for Café cover approximately `[72, 700, 100.8, 712]`. Only the read
installs the callback. Installing it for both operations reports the
decisions twice.

For a smaller control use `symbolicPdf(face, 'AB', { first: 31 })`
and reference characters `'AB'`. Pass each rectangle as `rectangle`
for `GetText` and `region` for `Search('B', ...)`.

| Bounds | Read | Matches | Explanation |
|---|---|---:|---|
| `[71, 699, 87, 713]` | `AB` | 1 | Code 31 enables recovery for both codes. |
| `[79, 699, 87, 713]` | Empty | 0 | Only code 32 remains. Neither operation makes an inference. |

Use [the selection rules](2026-12-18-extraction-fidelity.md#search-boundaries)
for the two APIs. With the full page selected, compare `maxComparisons`
of 0, 2 and 4. Each distinct glyph needs both candidates. At 2, the
first letter survives and the second yields `limit`. The next search
starts its own budget. A repeated candidate in one reference is counted
once. Two reference faces can contribute the same character, which
counts once when deciding ambiguity.

## F2 · Follow a downloaded CID

First [check a job-local font](2026-12-31-postscript-import.md#check-a-job-local-font)
to isolate font registration from CID mapping. The [import checks](2026-12-31-postscript-import.md)
also cover EPS placement, failed jobs and independent references.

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

### Compare two CID maps

For `jlcc.2`, feed `psTextBytes(printer(mapping) + show)` from the
[fixture](../../../test/pscidfont.test.ts) to [`inspectPrinterJob`](../../../README.md#import-downloaded-truetype-fonts).
On the reopened page all three fragments occupy `[5, 10, 31, 30]`.
Read the red channel at x = 6, 13, 17, 20 and 25 on PNG row 22.

| `mapping` | `show` | Text | Samples |
|---|---|---|---|
| `/GDBytes 2 /CIDMap [512 string <00> <020001>]` | `<01000101> show` | BA | 0, 0, 255, 0, 255 |
| `/GDBytes 1 /CIDMap <000201>` | `<00010002> show` | BA | 0, 0, 255, 0, 255 |
| Empty string | `<00010002> show` | AB | 0, 255, 0, 0, 0 |

The first pair shows that [packed IDs](../../../src/pscidfont.ts) can
cross a string boundary. The last two rows isolate the mapping from
the text bytes. Check an odd-length show separately and verify that
a failed job added no pages.

## F3 · Check an instruction-built outline

The [assembly tests](../../../test/ttinstructions.test.ts) render an
instructed glyph and a directly stored reference at 100 pixels per em.
Compare every pixel, then check the outline after subsetting. The
[interpreter](../../../src/ttinstructions.ts) keeps small grid adjustments
and changes to metric points alone out of the visible outline. A bad
opcode discards earlier moves. Exhausting `maxGlyphOperations` raises
`ResourceLimitError` even if setup was cached.

### Compare stored and assembled points

For `jlcc.3` use the `instructed` and `render` helpers in the assembly
tests. The 1,000-unit em maps to 100 pixels. Sample the centres of both
possible bars before comparing the whole image.

| Input | Red at (20, 50) | Red at (60, 50) |
|---|---:|---:|
| `stored` | 0 | 255 |
| `instructed(shift)` or `reference` | 255 | 0 |
| `instructed([...shift, 0x83])` | 0 | 255 |

To test the threshold, set `v = move * 64` and pass
`[1, 0xb9, 0, 0, v >> 8, v & 255, 0x38, 0x31]` to `instructed`.
Read the x coordinates from `glyphOutline(1)`. Moves of 49 and 50
both leave `[100, 300, 300, 100]`. At 51 the result is
`[151, 351, 351, 151]`. Sampling the two centres alone misses that
transition. Compare the [subset](2026-12-23-text-authoring-and-font-subsets.md#follow-a-glyph-through-the-truetype-subset)
with the source and verify the ordinary hinted face separately.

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

### Check widths before removal

For `jlcc.4`, run [`checkFontRemoval`](../../../README.md#check-standard-14-font-removal)
on [`buildType1Pdf`](../../../test/helpers/build-type1-pdf.ts) with
`NimbusSans-Regular.t1`, `baseFont: 'ABCDEF+Helvetica'`, WinAnsi encoding,
`text: 'AA'` and `size: 50`. The raw program accounts for 104,001 bytes.
The measured file length difference was 104,132 bytes. The two letters
still span 100 units with the fixture's explicit widths.

Now use `'AB'`, set `/LastChar 65` and `/Widths [667]`, leave
`/MissingWidth` absent, save and reopen. The second letter relies on
the [program advance](2026-12-17-legacy-fonts-and-functions.md#compare-advances-with-painted-glyphs).
The original fragment is `[10, 20, 76.7, 70]`. After removal and another
save it is `[10, 20, 43.35, 70]`. The text still reads `AB`, but B
now advances zero (`vw4u`). This damaged-width control is separate
from the [eight original pairs](2026-12-14-font-unembedding.md#visible-differences).
