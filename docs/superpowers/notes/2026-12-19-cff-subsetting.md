# Verify CFF subsets in authored PDFs

Issue `y18` covers text drawn with an `EmbeddedFont` from `AddFont` or
`AddFontFile`. Start with [the README label](../../../README.md#check-an-opentype-cff-subset).
For a PDF that already contains font programs, see [Optimize](../../../README.md#optimize-fonts-images-and-structure).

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
