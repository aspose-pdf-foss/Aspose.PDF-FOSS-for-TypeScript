# Verify CFF subsets and simple font optimization

Issue `y18` covers text drawn with an `EmbeddedFont` from `AddFont` or
`AddFontFile`. Start with [the README label](../../../README.md#check-an-opentype-cff-subset).
For a PDF that already contains font programs, see [Optimize](../../../README.md#optimize-fonts-images-and-structure).
For Nimbus Sans WOFF2 input, [compare the twelve source tables](2026-12-18-font-sourcing.md#nimbus-sans-reconstruction)
before measuring the smaller program in the PDF.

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

### Measure the final encoding

Pass the first two `subsetFonts` outputs above to
[`refilter`](../../../README.md#choose-a-stream-filter) one at a time.
The original `bytesSaved` values measure the font pass alone.
These are complete PDF sizes in bytes on `4c29d448` with compressed
output. Encoder versions can change the sizes.

| Fixture | Original | ASCII85 | ASCIIHex | LZW | RunLength | Brotli |
|---|---:|---:|---:|---:|---:|---:|
| WinAnsi TrueType | 5,183 | 1,205 | 1,458 | 1,197 | 2,561 | 1,144 |
| Type1C | 1,160 | 963 | 1,078 | 901 | 923 | 997 |

All ten reopened outputs matched the original page's `GetText()`
and `ToPixels().data`. Compare both for each input. A successful
page instruction comparison alone says nothing about glyph retention.

## Compare Type 1 and OpenType CFF

For `29z6.1` and `29z6.2`, use the two [Nimbus Sans programs](../../../test/fixtures/fonts/PROVENANCE.md#nimbussans-regulart1--nimbussans-regularafm).
The following measurements use Node 24.16.0 and the builders on
`b3f15146`. The original issue measurements used earlier inputs.
Run [subsetFonts](../../../README.md#check-simple-font-subsetting)
and, on a fresh copy, run `Optimize()` with all four defaults.
Use an ordinary full save in each case.

| Input | Input PDF bytes | Font stream bytes saved | Font pass alone, PDF bytes | Defaults, PDF bytes |
|---|---:|---:|---:|---:|
| `buildType1Pdf(t1, { text: 'AVA', size: 40 })` | 105,090 | 80,309 | 24,803 | 24,803 |
| `buildCffOttoPdf({ otto, content: '(AVA)' })` | 63,662 | 52,739 | 10,922 | 10,919 |

Both font reports showed three glyphs kept and 852 dropped. In each
case the reopened page extracted `AVA` and matched all original
`ToPixels().data` bytes. Compare each output with its own input.
Check the program structure as well as the visible result.

- [Type 1](../../../test/optimize-type1.test.ts) keeps glyph names,
  subroutines and the outlines for A and V. Check the blank B and
  the three segment lengths. Try an unresolved code separately and
  inspect `skipped`. [Removing the program](2026-12-14-font-unembedding.md#convert-after-removing-the-program)
  has different consequences for the renderer.
- [OpenType CFF](../../../test/optimize-otto.test.ts) keeps the sfnt
  wrapper. Reparse `/FontFile3` with `parseSfnt` and compare the
  `cmap`, glyph indices and CFF outlines. Exercise both simple PDF
  subtypes. The CID-keyed variant is assembled by the test from the
  same face and checks a different mapping.

```sh
npm test -- test/optimize-type1.test.ts test/optimize-otto.test.ts
```

## Check the active font

These two manual cases on `a97d6534` exercise font selection before
the [simple TrueType mapper](../../../src/glyphusage.ts) sees a code.
Start with `buildSimpleTtfPdf({ encoding: name('WinAnsiEncoding') })`.
Use the following two text objects. The fixture maps A to glyph 1 and
B to glyph 2. The second text object keeps the current font.

```text
BT /F1 24 Tf 50 700 Td (A) Tj ET
BT 50 660 Td (B) Tj ET
```

Save and reopen each input before passing its bytes to
[`subsetFonts`](../../../README.md#check-simple-font-subsetting).
Compare `parseSfnt(decodeStream(program)).glyphData(2).length` in the
reopened result with the original 34 bytes. Use the
[optimizer test helpers](../../../test/optimize.test.ts) to locate
`/F1`'s program.

| Placement of the two text objects | Glyphs kept including glyph 0 | Bytes in glyph 2 | B visible |
|---|---:|---:|---|
| One stream | 3 | 34 | Yes |
| Separate streams in a page `/Contents` array (`begq`) | 2 | 0 | No |
| One stream with the temporary font below (`bwdv`) | 2 | 0 | No |
| Temporary font, then repeat `/F1 24 Tf` after the last `BT` | 3 | 34 | Yes |

For the temporary font, add a Type 1 Helvetica dictionary as `/F2`
and insert `q BT /F2 12 Tf 50 610 Td (X) Tj ET Q` between the two
objects. The scan starts each stream with no selected font and
does not restore the previous font on `Q`. All four cases return
`sameText: true`. Inspect the second line in `ToPixels({ scale: 1 })`
as well as the glyph bytes.

## Compare glyph name retention

For `gfs`, run the [font-only pass](../../../README.md#check-simple-font-subsetting)
on the two inputs below. Both use the [200-glyph TrueType fixture](../../../test/helpers/build-optimize-pdf.ts).
Use `buildPostV2` from [build-sfnt.ts](../../../test/helpers/build-sfnt.ts).
The default `buildWholeFontPdf()` already has version 3 and cannot
demonstrate the change.

1. Start with `buildWholeFontPdf('<0001>', { post: buildPostV2(customGlyphNames(200)) })`.
   The Type 0 font has no Unicode mapping for this code, so equal empty
   strings would pass a text comparison. To test a readable letter,
   attach a `/ToUnicode` stream to `/F1` with codespace `<0000> <FFFF>`
   and a `bfchar` pair `<0001> <0041>`. Save and reopen before optimizing.
2. Use `buildSharedProgramPdf()` unchanged. Its simple font uses `/g03`.
   Read the subset through the shared descriptor in both cases.
3. Decode `/FontFile2` with `decodeStream` and use `parseSfnt` to inspect
   the `post` table, glyph count and individual outlines. Compare the
   encoded stream length separately. The starting stream was 5,141 bytes
   in both runs. Compression can vary between environments.

| Users | Reopened `post` | Kept / dropped | Encoded bytes after | `bytesSaved` |
|---|---|---|---:|---:|
| Type 0 | 3.0, 32 bytes, no names | 2 / 198 | 306 | 4,835 |
| Type 0 and simple TrueType | 2.0, 1,338 bytes, `g03` at index 3 | 3 / 197 | 1,107 | 4,034 |

Both still have 200 glyph slots. The kept count includes the empty
glyph 0. Check glyphs 1, 2 and 3. Their byte lengths are 34, 0, 0 in
the first output and 34, 0, 34 in the second. Both inputs extract `A`
with the mapping described above. After reopening, each output matched
its input text and all 1,938,816 bytes of `ToPixels({ scale: 1 }).data`.

The [shrinker tests](../../../test/fontshrink.test.ts) isolate the table
rewrite by keeping the same glyph set. Check the italic angle, underline
position and fixed-pitch flag. The [OpenType path](../../../test/optimize-otto.test.ts)
also handles CFF outlines inside an sfnt wrapper. A bare CFF charset
has its own name mapping.

```sh
npm test -- test/fontshrink.test.ts test/optimize.test.ts test/optimize-otto.test.ts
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

To exercise the veto, set the simple font's `/Differences` to
`[65 /unmapped]` before saving the input. The report has no rewritten
fonts and one skip with reason `code 65 has no GID`. The Type 0
dictionary alone cannot establish that the shared program is safe to shrink.

### Compare two descriptors for one program

For `hz42`, keep the same `/FontFile2` reference but give `/F2` a
separate descriptor. With `f2` and `descriptor` resolved to their
dictionaries, set
`f2.set('FontDescriptor', doc.allocObject(new Map(descriptor)))`.
Save and reopen before optimizing so both cases start with a full PDF.
Follow `/F1` through its descendant CIDFont and `/F2` directly.

| Descriptors | Saved programs reached through F1 and F2 | Input → output PDF | Reported `bytesSaved` |
|---|---|---:|---:|
| Same object | One 1,107-byte stream | 6,571 → 2,537 | 4,034 |
| Separate copies | 1,107 and 5,141 bytes | 6,777 → 7,992 | 4,034 |

These measurements used Node 24.16.0 and the isolated font pass on
`a97d6534`. Check stream identity first. Compression can change lengths.
[`groupByProgram`](../../../src/optimize.ts) collects both glyph sets,
but `shrinkOne` updates only the first descriptor. The original program
therefore remains reachable in the second case.

## Measure the font program

Compare the source `CFF ` table with the inflated `/FontFile3` bytes.
The OpenType container has other tables and the saved PDF compresses
streams, so comparing file sizes would include unrelated differences.
The measurements below count glyph zero and use the committed fixtures.
Keep the one-page `webFontLabel` and two-page `labelPage` runs separate.

| Input and selection | Original glyphs | Subset glyphs | Original bytes | Subset bytes |
|---|---:|---:|---:|---:|
| `buildManyGlyphCff(40)` with glyphs 1 and 7 | 40 | 3 | 660 | 147 |
| [Nimbus Sans Regular](../../../test/fixtures/fonts/PROVENANCE.md#nimbussans-regularwoff2) with `Café prices` | 855 | 12 | 54,928 | 1,024 |
| Same face with `Café prices` and `Δοκιμή` on separate pages | 855 | 18 | 54,928 | 1,392 |

1. Use [the synthetic size test](../../../test/cffsubset.test.ts) to
   check the selected glyphs plus glyph 0 (`.notdef`). With `buildRichCff`,
   select 1, 2 and 4. Original glyph 4 must resolve to subset glyph 3.
   Compare each retained outline. A second selection of glyph 3 alone
   leaves two glyphs and empty local and global subroutine lists.
2. Load `test/fixtures/fonts/NimbusSans-Regular.otf`. Read the source
   table with `parseSfnt(bytes).table('CFF ')`. Draw only `Café prices`
   for the first measurement. Then run [`labelPage`](../../../README.md#embedding-a-font-arbitrary-unicode)
   on a fresh document for the second. Reopen each output
   and find `Fonts[0]` with `descendantSubtype` equal to `CIDFontType0` and
   `program` equal to `CIDFontType0C`. Follow the font's `/DescendantFonts`
   entry to `/FontDescriptor /FontFile3`. Inflate the stream and compare
   `parseCffProgram` glyph counts and byte lengths on both programs.
3. Check `GetText()` for the accented label and `ToPixels()` for ink on
   the otherwise empty page. Extraction alone cannot detect an empty
   glyph path. The path comparisons share the same interpreter. For
   independent outline evidence see the [font fixture notes](../../../test/fixtures/fonts/PROVENANCE.md#the-differential-trap-twice).
4. Repeat with `NimbusSans-Regular.woff2`. On `c9294956` the two-page
   programs from both containers also matched the [stylesheet outputs](2026-12-12-html-print-fidelity.md#compare-a-stylesheet-face-across-pages)
   byte for byte. Compare decoded `/FontFile3`, since the page layout
   and content streams differ.

For a second extraction check, [import a mark over the Greek label](2026-12-21-review-consolidation.md#exchange-text-markup-on-a-cff-label)
and read the selected text before flattening. Use the original unmarked
PDF as the destination so its `/ToUnicode` mapping remains available.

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
