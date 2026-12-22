# Verify CFF subsets and simple font optimization

Issue `y18` covers text drawn with an `EmbeddedFont` from `AddFont` or
`AddFontFile`. Start with [the README label](../../../README.md#check-an-opentype-cff-subset).
For a PDF that already contains font programs, see [Optimize](../../../README.md#optimize-fonts-images-and-structure).

## Simple fonts in existing PDFs

For `4by`, run [the font-only example](../../../README.md#check-simple-font-subsetting)
on PDFs from [build-optimize-pdf.ts](../../../test/helpers/build-optimize-pdf.ts).
These are the results with the default fixture sizes. Compare counts
and reasons first because compression can affect byte savings.

| Input | Retained | Dropped | Result |
|---|---:|---:|---|
| `buildSimpleTtfPdf({ encoding: name('WinAnsiEncoding') })` | 2 | 198 | 3,884 stream bytes saved |
| `buildSimpleCffPdf()` | 2 | 6 | 75 stream bytes saved |
| `buildSimpleTtfPdf({ cmap: buildCmapTable([]) })` | — | — | `TrueType font has no usable cmap subtable` |

All three reopened with matching extracted text. Inspect the retained
outlines as well. In the Type1C example `.notdef` and A survive, the
program stays name-keyed and an unused CharString is blank. The
[usage tests](../../../test/glyphusage.test.ts) also exercise conflicting
mappings. The [optimizer tests](../../../test/optimize.test.ts) verify that
a shared program keeps glyphs reached through different dictionaries
and that an annotation appearance can be the sole user of a glyph.

A [predefined charset](2026-12-17-scanned-images-and-embedded-fonts.md#check-the-selected-glyph)
can provide names. A predefined CFF Encoding has no embedded code map
for the scanner. If the PDF also omits `/Encoding`, an unresolved
shown code leaves the program intact.

```sh
npm test -- test/glyphusage.test.ts test/fontshrink.test.ts test/optimize.test.ts test/optimize-otto.test.ts test/cff-predefined.test.ts
```

## Shared font programs

For `4hf`, run the [font-only example](../../../README.md#check-simple-font-subsetting)
on [`buildSharedProgramPdf()`](../../../test/helpers/build-optimize-pdf.ts).
The two font dictionaries reach the same embedded TrueType stream through
one descriptor. The Type 0 font `/F1` uses glyph 1. The simple font `/F2`
uses glyph 3 through `/Differences` and the `post` name `g03`.

1. Expect one `fonts` entry for `TestFont`, with three glyphs kept
   (including `.notdef`), 197 dropped and no skipped fonts. Count
   `bytesSaved` once for that stream.
2. Save and reopen. In the [optimizer tests](../../../test/optimize.test.ts),
   inspect the program reached through `/F2`. Glyphs 1 and 3 still have
   outlines, glyph 2 is empty and the name `g03` survives. Text extraction
   alone cannot detect a missing outline.
3. When reviewing the [grouping code](../../../src/optimize.ts), check that
   it resolves the original stream before replacing any descriptor entry.
   One incomplete usage scan must leave the entire program untouched.
   Use stream identity even when several programs share a base font name.

## Measure the font program

Compare the source `CFF ` table with the inflated `/FontFile3` bytes.
The OpenType container has other tables and the saved PDF compresses
streams, so comparing file sizes would include unrelated differences.
These measurements used the committed fixtures on 2026-12-19.

| Input and selection | Original glyphs | Subset glyphs | Original bytes | Subset bytes |
|---|---:|---:|---:|---:|
| `buildManyGlyphCff(40)` with glyphs 1 and 7 | 40 | 3 | 660 | 147 |
| [Nimbus Sans Regular](../../../test/fixtures/fonts/PROVENANCE.md#nimbussans-regularwoff2) with `Café prices` | 855 | 12 | 54,928 | 1,024 |

1. Use [the synthetic size test](../../../test/cffsubset.test.ts) to
   check the selected glyphs plus glyph 0 (`.notdef`). With `buildRichCff`,
   select 1, 2 and 4. Original glyph 4 must resolve to subset glyph 3.
   Compare each retained outline. A second selection of glyph 3 alone
   leaves two glyphs and empty local and global subroutine lists.
2. Load `test/fixtures/fonts/NimbusSans-Regular.otf`. Read the source
   table with `parseSfnt(bytes).table('CFF ')`. Save the label, reopen
   and find `Fonts[0]` with `descendantSubtype` equal to `CIDFontType0` and
   `program` equal to `CIDFontType0C`. Follow the font's `/DescendantFonts`
   entry to `/FontDescriptor /FontFile3`. Inflate the stream and compare
   `parseCffProgram` glyph counts and byte lengths on both programs.
3. Check `GetText()` for the accented label and `ToPixels()` for ink on
   the otherwise empty page. Extraction alone cannot detect an empty
   glyph path. The path comparisons share the same interpreter. For
   independent outline evidence see the [font fixture notes](../../../test/fixtures/fonts/PROVENANCE.md#the-differential-trap-twice).

## Check the mapping and the fallback

[The subsetter](../../../src/cffsubset.ts) expands local and global
Type 2 subroutine calls into the retained glyph programs. It assigns
dense glyph IDs and writes the original glyph IDs as CIDs in the new
charset. PDF widths stay keyed by CID. The encoding maps character
codes to CIDs, while `/ToUnicode` maps codes back to source text.
Several codes can select one outline.

Exercise [the writer](../../../src/fontembed.ts) with `makeOttoWithCff()`
from the [embedding tests](../../../test/fontembed.test.ts). Its four
zero bytes in the CFF table trigger the whole-face fallback. Check
`/OpenType` and compare the inflated stream with the original sfnt.
Both branches generate a font name prefix. A prefix alone cannot prove
subsetting. This test checks preservation of the input bytes and makes
no claim that malformed outlines will render. Resource-limit errors
propagate and CFF2-only input is rejected at load time.

```sh
npm test -- test/cffsubset.test.ts test/fontembed.test.ts test/font-inventory.test.ts test/woff2-cff-real.test.ts test/cff2-refusal.test.ts
```
