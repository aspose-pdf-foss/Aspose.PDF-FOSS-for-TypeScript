# Codec, standards and loader verification

The transparency checks here target PDF/A-1. See [PDF/A-4 verification](2026-12-18-standards-and-document-properties.md#pdfa-4)
for identification, attachments and metadata at part 4.

These are the six features from `nh1t`. The [operation guide](../../../README.md#cancel-operations-and-report-progress)
covers the shared progress and cancellation contract. Run the following
from the repository root with development dependencies installed.

```sh
npm test -- test/jbig2-encode.test.ts test/optimize-jbig2.test.ts test/pdfa-flatten-transparency.test.ts test/pdfa-flatten-vertical.test.ts
npm test -- test/shape-features.test.ts test/rich-run-features.test.ts test/feature-consumers.test.ts test/brotli-
npm test -- test/plaintext test/thumbnails.test.ts test/raster-backend.test.ts test/readme-api.test.ts
```

On 31 December 2026, the 15 files above passed together with the
[interactive editing checks](2026-12-19-interactive-actions-and-stamps.md#run-locally)
on Node.js 24.16.0 (404 tests in 25 files across the two guides).
The README examples also ran against the TypeScript package entry point.
The saved PDFs were reopened with this library. Those checks exercise
integration and provide no independent certification of conformance.

## nh1t.1 — Lossless JBIG2

Run [`compressScans`](../../../README.md#compress-bilevel-scans-with-jbig2)
on the saved default [bilevel fixture](../../../test/helpers/build-bilevelopt-pdf.ts).
One 513 × 128 image changed. The pass reported 8,200 fewer stream bytes.
The first page rendered to identical PNG bytes before optimization and
after reopening. Compare the sample bits separately because padding at
the end of a packed row is outside the visible image.
For externally generated streams see the [JBIG2 page comparisons](2026-12-17-scanned-images-and-embedded-fonts.md#jbig2).
The [decoder tests](2026-12-18-jbig2-decoding.md#coding-paths) also cover
Huffman, refinement and halftone inputs beyond the generic regions the
optimizer writes.

[Design](../specs/2026-11-11-jbig2-lossless-design.md) · [Encoder](../../../src/jbig2encode.ts) · [Eligibility](../../../src/bilevelopt.ts) · [Packed rows](../../../test/jbig2-encode.test.ts) · [Optimization](../../../test/optimize-jbig2.test.ts)

### Compare JBIG2 and Brotli in both orders

Save `buildBilevelDoc().doc` using the default options. Start twice
from those bytes. Run [`compressScans`](../../../README.md#compress-bilevel-scans-with-jbig2)
and [`saveWithBrotli`](../../../README.md#save-streams-with-brotli)
in the orders below, passing the first output bytes into the second
function. Inspect `jbig2` on the optimization result each time.

| First operation | Second operation | Result for image 4 |
|---|---|---|
| Optimize | Save with Brotli | 513 × 128 JBIG2 image, 8,200 stream bytes saved |
| Save with Brotli | Optimize | No rewrite, zero savings, `unsupported filter BrotliDecode` |

Both final PDFs reopened at version 2.0. Compare the first PNG from
`ToThumbnails({ maxSize: 128 })` with the original. Both matched byte
for byte. The stream savings describe just the JBIG2 pass. Compare file
lengths separately if choosing an output by size. Neither combination
is intended for [PDF/A-1](../../../README.md#flatten-transparency-for-pdfa-1).

## nh1t.2 — PDF/A-1 transparency

Run [`prepareArchiveCopy`](../../../README.md#flatten-transparency-for-pdfa-1)
on [`constantAlphaPdf()`](../../../test/helpers/build-transparency-fixtures.ts).
At 150 DPI the conversion reported one rasterization. The saved PDF passed
the library's PDF/A-1b check. The centre of the red square over white rendered
as RGBA `[255, 128, 128, 255]`. This fixture contains no text. Use the
separate rotated, vertical and mixed-writing tests for extraction and
selection geometry. Vertical text support was added in `izia` after the
initial design.

[Design](../specs/2026-11-11-pdfa1-transparency-design.md) · [Pass selection](../../../src/pdfaconvert.ts) · [Page replacement](../../../src/pdfaflatten.ts) · [Saved pages, guards and cancellation](../../../test/pdfa-flatten-transparency.test.ts)

[Check a previously Brotli-encoded input](#check-the-catalog-after-replacing-brotli-streams)
to separate page replacement from filter and catalog validation.

## nh1t.3 — OpenType feature selection

Run [`typesetInvoice`](../../../README.md#choose-opentype-features)
on a new document with `fonts/LiberationSans-Regular.ttf`. The first line
measured 61.376953125 pt. Both lines extracted as `Invoice 123` after saving.
That result alone cannot show whether a font supplies a particular alternate.
Use the synthetic lookups to verify the selected glyphs, kerning, precedence,
wrapping and the case where two strings share an outline.

[Design](../specs/2026-11-12-opentype-features-design.md) · [Shaping](../../../src/shape.ts) · [Lookups](../../../test/shape-features.test.ts) · [Rich spans](../../../test/rich-run-features.test.ts) · [Tables and Flow](../../../test/feature-consumers.test.ts)

### Compare feature selection and text extraction

Use `setup()` in the [rich span tests](../../../test/rich-run-features.test.ts)
with `{ onum: true, liga: true }` at block level. Draw the three spans
in one block. Save twice from the same document, once with defaults
and once with `streamFilter: 'BrotliDecode'`. Open both outputs and
decode `page.Contents`. The operands below belong to this synthetic font.

| Span | Run features | Hex string before `Tj` |
|---|---|---|
| `1fi` | `{ liga: false }` | `<000d000a000b>` |
| `1fi` | `{}` | `<000d0014>` |
| `1` | `{ onum: false }` | `<0006>` |

Both files extract as `1fi1fi1`. The second span keeps the old-style
digit and combines the two letters. The last restores the default digit.
Check positioning separately with the [pair adjustment test](../../../test/shape-features.test.ts).
For `AB`, disabling `kern` gives an advance of 1,100 font units. Enabling
`ss01` as well gives 1,080.

### Built-in shaping and cursive attachment

For an embedded font with a caller-supplied shaper, [compare callback output](2026-12-30-multilingual-authoring.md#compare-callback-output-with-the-saved-page)
first. Returning `undefined` delegates a run to the built-in path.

Run the authoring and layout checks for `8u0` and `97x` together.

```sh
npm test -- test/shape.test.ts test/shape-authoring.test.ts test/bidi test/otlayout.test.ts test/cluster-font-fallback.test.ts test/caller-shaper
```

Try [`shapeLabels`](../../../README.md#complex-text-shaping-embedded-opentype-fonts)
with the lam-alef and `fi` fonts from the [authoring tests](../../../test/shape-authoring.test.ts).
Include the space mapping `[0x20, 3]` from the block test in the Latin font.
For Arabic, `init` and `fina` change glyphs 50 and 51 to 55 and 56.
Then `rlig` selects glyph 60. Its advance of 6,000 units gives 108 points
at 18 pt. The right-aligned stamp starts at x = 412. For Latin, `liga`
selects glyph 20. The block fits and returns `null`.
Reopen the PDF and check for `لا` and `fi fi`. The separate `fij` case
checks the kerning adjustment in `TJ`. For visual order use a pair that
stays separate, such as alef and beh. A single ligature cannot show reversal.

Check cursive anchors separately. The [type 3 tests](../../../test/otlayout.test.ts)
use initial advances of 600 and 700, exit (500, 100) and entry (30, 40).
The table gives design units in logical buffer order before visual reversal.

| Resolved run | Lookup `RIGHT_TO_LEFT` | Advances | Horizontal offsets | Vertical offsets |
|---|---|---|---|---|
| RTL | Clear | 100, 30 | −500, 0 | 0, 60 |
| LTR | Set | 500, 670 | 0, −30 | −60, 0 |

These two cases catch a swap of the direction inputs. [`shapeSegment`](../../../src/shape.ts)
passes the run's level parity to GPOS. [`gposCursive`](../../../src/otlayout.ts)
uses it for horizontal placement. The flag selects the vertical parent and
the sign of the child's offset. Keep this direction through contextual and
chained lookups. When testing through the public API, enable shaping and
request `features: { curs: true }` on a face with that feature.

#### Trace a lookup to the page

| Issue | What to compare | Regression checks |
|---|---|---|
| `8u0.1` | Start with nominal glyph IDs and advances. Check GDEF classes, GSUB substitutions, advances of the substituted glyphs and GPOS adjustments in order. | [Layout lookups](../../../test/otlayout.test.ts) and [shaping driver](../../../test/shape.test.ts) |
| `8u0.2` | Compare paragraph level, per-character levels, removed controls and visual indices. Then inspect the emitted glyphs. | [Bidi cases](../../../test/bidi.test.ts), [Unicode rows](../../../test/bidi-conformance.test.ts) and [saved punctuation](#check-mirrored-punctuation) |
| `8u0.3` | Keep feature settings identical for measurement and painting. Vary width by less than the adjustment to see if the break moves. | [Kerning and wrapping](2026-12-23-text-authoring-and-font-subsets.md#compare-kerning-and-wrapping) and [logical extraction](2026-12-23-text-authoring-and-font-subsets.md#check-logical-text-and-coverage) |
| `8u0.4` | Compare matching and nonmatching class sequences for GSUB 5/6 and GPOS 7/8 format 2. Test nested lookups on a later glyph. | [Class rule builders](../../../test/helpers/build-sfnt.ts) and [lookup tests](../../../test/otlayout.test.ts) |
| `8u0.5` | Check horizontal and vertical cursive placement independently. Associate a mark with each component of the same ligature. | [Cursive placement](#check-cursive-placement-in-a-saved-pdf) and [GPOS type 5 tests](../../../test/otlayout.test.ts) |

For the class-based `calt` fixture, glyphs 4 and 5 belong to classes
1 and 2. The nested substitution turns `[4, 5]` into `[4, 99]` and
leaves `[4, 6]` alone. In the GPOS 7 fixture, the second advance goes
from 200 to 220 only on a match. For GPOS 8 change the preceding glyph
from 4 to 9 and verify that the advance remains 200. Keep these cases
separate from the [format 3 header check](#coverage-offsets-in-format-3).

For mark-to-ligature placement, start with a 1,000-unit ligature advance
and component anchors at x = 200 and 600. A mark with its own anchor at
x = 10 has x offsets of −810 and −410 respectively. The two offsets
distinguish component selection even when the advance stays fixed.
Then run the combined GSUB and GPOS case. The mark between the two
source components should follow the first component after ligation.

#### Check cursive placement in a saved PDF

For `97x`, use [`buildOtFontFor`](../../../test/helpers/build-sfnt.ts) with
1,000 units per em. Map the two input letters in logical order to glyphs
6 and 7. Build GPOS with one `cursiveLookup('curs', entries, flag)`
using the exit above on glyph 6 and the entry on glyph 7. Omit GSUB so
the two letters stay separate. Register the font with `shape: true`.

Measure at 10 pt and draw with the same options at (200, 700) with
`align: 'right'`. Set the base direction opposite to the letters'
direction. Reopen a compressed save and inspect `page.Contents`.

| Logical input | `dir` | Flag | Advance | Start x | Visual glyphs and text rise |
|---|---|---:|---:|---:|---|
| U+05D0 U+05D1 | `'ltr'` | 0 | 1.3 pt | 198.7 | 7 raised 0.6 pt, then 6 on the baseline |
| `AB` | `'rtl'` | 1 | 11.7 pt | 188.3 | 6 lowered 0.6 pt, then 7 on the baseline |

Changing only the flag moves the rise to the other glyph and reverses
its sign. The measured advance stays the same. With `curs: false`, both
pairs advance 13 pt and start at x = 187. Compare the `TJ` adjustments
and `Ts` operators from [`emitLine`](../../../src/otemit.ts) separately.
These synthetic glyphs test positioning through the PDF operators.

#### Check mirrored punctuation

The [Unicode fixture](../../../test/bidi-conformance.test.ts) checks
levels and visual indices. The [mirror test](../../../test/bidi.test.ts)
checks the lookup in isolation. For `8bjy`, map U+0028, U+0029, U+05D0
and U+05D1 to glyphs 4, 5, 6 and 7 respectively in a font without
substitutions. Draw `'(\u05d0\u05d1)'` with `shape: true` and `dir: 'rtl'`.
All four levels are odd and the visual indices are 3, 2, 1, 0.
On 26 December 2026 the saved line contained `<0005000700060004> Tj`.
The closing parenthesis was on the left. Mirroring the two glyphs
would give `<0004000700060005> Tj` while retaining the source characters.

### Regenerate Unicode data

The [shaping design](../specs/2026-07-08-complex-text-shaping-design.md#unicode-data-unicode-datats--genucd)
lists the 12 inputs for [`gen-ucd.mjs`](../../../scripts/gen-ucd.mjs).
The Phase 2 choice (`qg9`) keeps raw downloads in the ignored `unicode/`
directory. A clean checkout can build and run the tests offline with
development dependencies installed.

1. For a version change, start in a checkout with no `unicode/` cache.
   Set `UNICODE_VERSION` in the generator. It downloads missing files
   by basename, including `auxiliary/LineBreakTest.txt` as `unicode/LineBreakTest.txt`.
2. Run `npm run gen:ucd`. Compare the version in the first line of all
   three outputs below with the pin. Review the table and fixture diffs.
3. Run the tests below. When upgrading, also check the physical line
   where the [line-break samples](#unicode-line-breaking) begin.

| Committed output | Check at Unicode 16.0.0 |
|---|---|
| [`src/unicode-data.ts`](../../../src/unicode-data.ts) | Generated header names the script and version |
| [`BidiCharacterTest.txt`](../../../test/fixtures/unicode/BidiCharacterTest.txt) | 91,707 data rows, all exercised by the [bidi driver](../../../test/bidi-conformance.test.ts) |
| [`LineBreakTest.txt`](../../../test/fixtures/unicode/LineBreakTest.txt) | 16,672 data rows, with separate bounds for systematic and sample cases |

```sh
npm test -- test/unicode-data.test.ts test/bidi-conformance.test.ts test/linebreak-conformance.test.ts
git diff -- src/unicode-data.ts test/fixtures/unicode
```

In a temporary directory with a populated 16.0.0 cache, all three outputs
matched byte for byte. Changing only the pin to 17.0.0 rewrote the module
header while both fixtures still identified themselves as 16.0.0 (`obgc`).
An unchanged fixture diff after a version bump warrants checking the cache.

### Unicode line breaking

For `aq4`, check the [break opportunities](../../../src/linebreak.ts),
[line widths and remainders](../../../src/layout.ts) and
[saved text blocks](../../../test/textblock.test.ts) separately.
The [public example](../../../README.md#wrap-text-without-spaces) uses
Courier so it needs no external font.

```sh
npm test -- test/linebreak.test.ts test/linebreak-conformance.test.ts test/linebreak-prefix.test.ts test/layout-linebreak.test.ts test/textblock.test.ts
```

The [conformance test](../../../test/linebreak-conformance.test.ts)
compares internal boundaries in [Unicode 16.0.0 LineBreakTest.txt](../../../test/fixtures/unicode/LineBreakTest.txt).
It counts allowed and mandatory breaks together. The first and last
positions of each row are excluded. On 23 December 2026 the counts were

| Physical lines | Data rows | Boundaries | Differences |
|---|---:|---:|---:|
| Before 16,461, systematic cases | 16,436 | 32,919 | 0 |
| From 16,461, sample text | 236 | 2,798 | 23 across 13 rows |

The suite requires zero differences in the first block and allows up to
23 in the second. Known limits include East Asian quotation rules,
reserved emoji and Brahmic clusters. If the Unicode pin changes, check
the split between blocks again. [The generator](../../../scripts/gen-ucd.mjs)
writes both the character data and the fixture.

The [layout tests](../../../test/layout-linebreak.test.ts) use a width of
10 pt per code point. At 35 pt, `中文字符测试` wraps as `中文字` and
`符测试`. At 25 pt with one line available, `中文字符` leaves exactly
`字符`. Check a fitting compound word, an over-wide one and an unbreakable
number separately. The [prefix tests](../../../test/linebreak-prefix.test.ts)
check that decisions used before the whole word is available remain valid.
For shaping, use the embedded CJK fixture and reopen before reading text.

#### Compare styled runs and embedded glyph widths

Use [the styled Courier example](../../../README.md#continue-a-word-across-styled-runs)
with a single line per call. At 10 pt, `well-known` measures 60 pt and
`go well-known` measures 78 pt. The first run ends with the hyphen and
the second starts with `known`. Reopen each saved result and compare
the text fragments in drawing order.

| Box width | First remainder, by run | Text fragments after placing all lines |
|---|---|---|
| 32 pt | `['well-', 'known']` | `go`, `well-`, `known` |
| 60 pt | `['well-', 'known']` | `go`, `well-known` |
| 78 pt | `null` | `go well-known` |

At 60 pt the word moves intact. At 32 pt the second call splits it
and returns just the blue run. Check the returned run colour before
drawing it. Adjacent runs can appear in one extracted fragment.

For `aq4`, use the four-glyph [text block fixture](../../../test/textblock.test.ts)
with `buildOtFontFor` mapping 中, 文, 字 and 符 to glyphs 10 through 13.
Give `AddFont` each of `{ shape: false }` and `{ shape: true }` in separate
documents. At size 12, `page.MeasureText` gives advances of 12, 13.2,
14.4 and 15.6 pt. Use a height and leading of 14 pt and move each new
box down 35 pt.

| Width | Successive remainders for `中文字符` | Reopened fragments |
|---|---|---|
| 25 pt | `文字符`, `字符`, `符`, `null` | 中, 文, 字, 符 |
| 30 pt | `字符`, `null` | 中文, 字符 |

Both shaping settings gave these results. The first pair needs 25.2 pt.
The 25 pt result differs from the fixed-width layout test above because
the two tests use different advances.

### Normalization and font coverage

[The `5pz` assessment](../specs/2026-07-10-unicode-normalization-assessment.md)
deferred automatic normalization. To check the built-in shaper, construct
three fonts with [`buildOtFontFor`](../../../test/helpers/build-sfnt.ts).
Give each only the listed `cmap` and omit GSUB and GPOS. Parse the bytes
with `parseSfnt` and call [`shapeText`](../../../src/shape.ts) on each
spelling. The pairs below are `[glyph ID, source code-point index]`
from the positioned glyphs.

| `cmap` pairs in decimal | NFC `U+00E9` | NFD `U+0065 U+0301` |
|---|---|---|
| `[[233, 4]]` | `[4, 0]` | No glyphs |
| `[[101, 5], [769, 6]]` | No glyphs | `[5, 0]` and `[6, 1]` |
| `[[101, 5], [233, 4]]` | `[4, 0]` | `[5, 0]` only |

Run [`writeAccentedLabel`](../../../README.md#choose-a-normalization-form-for-shaping)
with `'e\u0301'` and each font, passing `'NFC'` and `'NFD'` in turn.
At 18 pt these were the measurements and reopened `GetText()` code
points on 2026-12-25.

| Font coverage | NFC width and text | NFD width and text |
|---|---|---|
| é | 7.2 pt, U+00E9 | 0 pt, empty |
| e and combining acute | 0 pt, empty | 19.8 pt, U+0065 U+0301 |
| e and é | 7.2 pt, U+00E9 | 9 pt, U+0065 U+0301 |

In the last cell, only glyph 5 survived. [`recordShaped`](../../../src/embeddedfont.ts)
maps the final cluster through the end of the source string, so extraction
retains the mark even though the glyph run lost it. The fixture gives
marks synthetic advances. For a real font inspect the painted positions too.

For a search control, give one font all three mappings with
`cmap: [[101, 5], [233, 4], [769, 6]]`. Write one label per file with
the README example. On the reopened first page use literal `Search`
with the two spellings. Both inputs now have full coverage.

| Label | Width at 18 pt | `Search('\u00e9').length` | `Search('e\u0301').length` |
|---|---:|---:|---:|
| NFC | 7.2 pt | 1 | 0 |
| NFD | 19.8 pt | 0 | 1 |

Check the code points in `GetText()` as well. A caller that normalizes
the label before writing must apply the same form to the query.

For a mark-order check, use `[[101, 5], [233, 4], [769, 6], [803, 7], [7865, 8]]`.
Pass `'e\u0301\u0323'` directly to `shapeText` and compare the normalized
strings. Raw input gives glyph IDs `[5, 6, 7]`, NFD gives `[5, 7, 6]` and
NFC gives `[8, 6]`. The corresponding widths are 32.4, 32.4 and 25.2 pt.
The first two runs have equal width despite their different mark order.

Run `npm test -- test/shape.test.ts test/otlayout.test.ts test/shape-features.test.ts`
for the surrounding layout behaviour. The coverage matrix above is a
manual check.

### Contextual glyph substitution

For `2wm`, run the [format 1 tests](../../../test/otlayout.test.ts).
The [fixture builder](../../../test/helpers/build-sfnt.ts) puts glyph 4
in coverage. The type 5 `SequenceRule` contains these 16-bit words.

| Words | Meaning |
|---|---|
| `2, 1` | Two input glyphs, one lookup record |
| `5` | Remaining input glyph after the covered first glyph |
| `1, 0` | Apply lookup 0 at the second input position |

With `calt` enabled, lookup 0 substitutes 99 for 5. Expect `[4, 5]`
to become `[4, 99]` and `[4, 6]` to stay unchanged. Reading the
record count as an input glyph would try to match 1. Keep the type 6
case separate. It covers glyph 5 and looks back for 4. Its lookup count
follows the lookahead sequence.

Run the [public comparison](../../../README.md#compare-contextual-alternates)
with this synthetic font. Import the four helpers from
[`build-sfnt.ts`](../../../test/helpers/build-sfnt.ts).

```ts
const fontBytes = buildOtFontFor({
  cmap: [[65, 4], [66, 5], [67, 6]],
  gsub: buildGsub([
    singleSubstDelta('__nested', 5, 94),
    contextLookupFmt1('calt', 4, [5], [{ seqIndex: 1, lookupIndex: 0 }]),
  ]),
});
```

| Text | Glyphs with `calt` | Width on / off at 18 pt | What it checks |
|---|---|---|---|
| `AB` | 4, 99 | 185.4 / 16.2 | The nested lookup changes only B. |
| `AC` | 4, 6 | 18.0 / 18.0 | A matching first glyph alone is insufficient. |
| `AAB` | 4, 4, 99 | 192.6 / 23.4 | Matching resumes at the second A. |
| `ABAB` | 4, 99, 4, 99 | 370.8 / 32.4 | Two adjacent matches both apply. |

After saving and reopening, `GetText()` returned the input twice,
separated by a newline, for each case. The large difference in advances
comes from the synthetic font's metrics. Use glyph assertions as the
primary check because real fonts can give alternates the same advance.

```sh
npm test -- test/otlayout.test.ts test/shape-features.test.ts test/rich-run-features.test.ts
```

### Clip a contextual alternate

Use the [two-line comparison](../../../README.md#compare-contextual-alternates)
with the format 1 font that substitutes glyph 99 for glyph 5 after A.
Open the result, assign `page.CropBox = [60, 660, 110, 750]`, save
and reopen. The top line enables the alternate. The lower line uses
the original advances. Both begin at x = 72.

| Input | `GetText({ limitToPageBounds: true })` | What fits |
|---|---|---|
| `AB` | `"A\nAB"` | The ordinary B ends at 88.2 pt and the alternate ends at 257.4 pt. |
| `AC` | `"AC\nAC"` | The rule misses and both lines end at 90 pt. |
| `AAB` | `"AA\nAAB"` | The match starts at the second A. |
| `ABAB` | `"A\nABAB"` | The first alternate pushes the next pair outside the crop. |

In each case `GetText()` returns both complete input strings separated
by a newline. Check the fragment quads to distinguish a changed advance
from a change in extracted characters.

### Coverage offsets in format 3

The [OpenType layout specification](https://learn.microsoft.com/en-us/typography/opentype/spec/chapter2)
places both counts before the coverage offsets in `SequenceContextFormat3`.
Use these big-endian 16-bit words to match the same A and B as above.

| Words | Meaning |
|---|---|
| `3, 2, 1` | Format 3, two inputs, one lookup |
| `14, 20` | Byte offsets from the subtable start to the two coverage tables |
| `1, 0` | Apply lookup 0 at the second glyph |
| `1, 1, 4, 1, 1, 5` | Two singleton coverage tables for 4 and 5 |

With these words, [`gsubContext` and `gposContext`](../../../src/otlayout.ts)
read 20 as the lookup count and can throw `RangeError` in `readSeqLookups`
(`drn9`). For GSUB type 5, use the same lookup 0 as above. For GPOS
type 7 use `singleAdjustLookup('__nested', 5, 10, 20)` under `kern` and
check the second glyph's x offset and advance. Keep the chaining tests
separate. GSUB type 6 and GPOS type 8 use a different header.

## Check one encoded stream

For `ox6`, run the [single-stream example](../../../README.md#encode-one-stream)
and [encoder tests](../../../test/filter-encode.test.ts). The package
exports `encodeFilter` and `encodeStream`. For a test inside this repository,
import `decodeStream` from [filters.ts](../../../src/filters.ts).

1. Use `Uint8Array.of(0, 0, 0, 0, 255)`. Expect `00000000FF>` in
   ASCIIHex and `zrr~>` in ASCII85. Repeat with just one zero byte.
   The ASCII85 result is `!!~>` because the short group cannot use `z`.
2. Compare `encodeFilter(filter, input)` with `encodeStream(input, filter).raw`.
   Check `/Length` against the encoded byte count. Try `A85` and
   `ASCII85Decode`. The payloads match and the dictionary preserves
   the spelling supplied. The [full-save option](#full-save-stream-filters)
   accepts full target names only.
3. Use a ramp from 0 through 253 for LZW with the default `EarlyChange`.
   After the first data code the decoder makes 253 additions, reaching
   a next free index of 511. The last literal takes nine bits and the
   end code takes ten.
   Pass `{ consumed: 0, ended: false }` as the fourth argument to
   [`lzwDecode`](../../../src/lzw.ts) and check `ended` as well as the
   output bytes. With `EarlyChange` 0, extend the ramp through 254.

### Check copied decode parameters

Encode `Uint8Array.of(10, 20, 30, 40)` with a third argument of
`new Map([['DecodeParms', new Map([['Predictor', 2], ['Columns', 4]])]])`.
The helper carries this dictionary forward without differencing
the samples. When [the predictor](../../../src/predictor.ts) runs on
decode, the second byte becomes 10 + 20, and so on (`pnwo`).

| Encoding | Decoded with copied parameters | Decoded with a clean dictionary |
|---|---|---|
| Flate, LZW or Brotli | 10, 30, 60, 100 | 10, 20, 30, 40 |
| ASCII85, ASCIIHex or RunLength | 10, 20, 30, 40 | 10, 20, 30, 40 |

Repeat with `DP`. Check the original map too. The top-level copy keeps
`Filter` and `Length` changes local to the new stream. The document
writer has a [separate parameter policy](#compare-direct-and-indirect-stream-entries)
for wrapping and replacing chains.

```sh
npm test -- test/filter-encode.test.ts test/brotli-filter.test.ts test/predictor-filters.test.ts
```

## Full-save stream filters

For `3jf`, serialize [the stream fixture](../../../test/helpers/build-streamfilter-pdf.ts)
once with default settings. Pass the resulting bytes to
[`refilter`](../../../README.md#choose-a-stream-filter). With
`compressed: true`, each of the five targets preserved the decoded
page content. Inspect the reopened stream dictionary as well.

- Both ASCII targets prepend their name to `/FlateDecode`. In the
  predictor Form, expect a leading null in `/DecodeParms` and the
  original predictor dictionary at index 1. The raw Form with no
  original filter needs only the new name.
- LZW, RunLength and Brotli each produce one filter on the page
  stream. Decode the predictor Form to bytes 10, 20, …, 80 and check
  that stale predictor parameters are gone.
- The JPEG and metadata streams are exempt. For encrypted output,
  reopen with the password before comparing decoded data. Compare
  payloads by role because the writer can change object numbers.

### Re-encode redacted images

Use the [progressive JPEG](2026-12-16-redaction-coverage.md#progressive-jpeg-redaction)
and [12-bit grayscale JPEG](2026-12-16-redaction-coverage.md#partial-redaction-of-a-12-bit-jpeg).
For the first, place `testorig-prog.jpg` at `[0, 0, 100, 100]`.
For the second, use the placement in the README. Keep an ordinary
save before and after the partial redaction. Pass each save separately
to [`refilter`](../../../README.md#choose-a-stream-filter) with all five targets.

| Redacted image | Decoded RGB bytes | Last cleared and first retained pixels in row 0 |
|---|---:|---|
| 227 × 149 progressive (`3ee`) | 101,469 | `[0, 0, 0, 183, 63, 46]` |
| 37 × 29 extended sequential (`1hw`) | 3,219 | `[0, 0, 0, 137, 137, 137]` |

Before redaction the terminal filter stays `DCTDecode`. After redaction,
both ASCII targets produce a two-name array ending in `FlateDecode`.
The three replacements each produce their own single name. For every
target, `sameContent` was true and the entire decoded RGB buffer matched
the ordinary redacted save. Check the [final font encoding](2026-12-19-cff-subsetting.md#measure-the-final-encoding)
separately when the same output also includes subset fonts.

### Compare direct and indirect stream entries

The [full-save regressions](../../../test/streamfilter-save.test.ts)
cover all five targets for `nvw9`. Start with an ordinary save and reopen
it. Compare each output to that input by resource name. Object numbers
can change during a full save.

1. In `buildStreamFilterDoc()`, move object 8's `/DecodeParms` dictionary
   to object 41 and set the entry to `ref(41)` before serialization.
   Find `Fx2` through the reopened page resources. Use
   `decodeStream(form, { resolve: v => saved.resolve(v) })` from
   [filters.ts](../../../src/filters.ts). Expect exactly eight samples,
   10 through 80 in steps of ten. On `81f805b3` the row's leading zero
   survived as a ninth byte after ASCII85 wrapping or LZW replacement.
2. Wrap Flate in ASCIIHex or ASCII85 and make `/Filter` and `/DP`
   indirect arrays. Store the Flate name, parameter dictionary,
   `/Predictor` and `/Columns` indirectly too. With compressed output,
   check the same samples. ASCII wrapping prepends a null parameter
   and keeps the predictor aligned with Flate. Replacement leaves only
   the target filter and removes both parameter keys.
3. Use the [227 × 149 JPEG placement](2026-12-16-redaction-coverage.md#progressive-jpeg-redaction)
   without redacting it. Replace the image's direct filter with
   `image.Dict.set('Filter', doc.allocObject(name('DCTDecode')))`
   using [name](../../../src/types.ts). Check both `DCTDecode` and the
   original 6,890 bytes after reopening. An intact JPEG header alone
   missed the old failure because the dictionary had lost its codec.
4. Put an indirect unknown filter name inside an array and make the
   XMP stream's `/Type /Metadata` indirect. Both streams must retain
   their bytes and original filters.

The [save pass](../../../src/streamfilter.ts) resolves references in
the remapped object array during eligibility checks and decoding.
Reading page instructions is a separate path. [Check page content and
text extraction](2026-12-19-content-editing.md#read-indirect-page-filters)
on an ordinary save before adding `streamFilter` (`y9p7`).

### Compare the reader and writer on one input

Combine the [indirect page chain](../../../test/page-content-filters.test.ts)
with the [JPEG exemption](../../../test/streamfilter-save.test.ts).
Use the Helvetica sample `BT /F1 12 Tf 72 700 Td (Test) Tj ET` and its
35-column predictor row. Register [the progressive JPEG](../../../test/fixtures/jpeg/testorig-prog.jpg)
as page resource `Im0` with an indirect `DCTDecode` name. Save and reopen.
Repeat with the same text stream inside `Fm0` and `/Fm0 Do` as the entire
page stream.

Read both inputs with [inspectPageText](../../../README.md#check-decoded-content-and-searchable-text).
For each target call [refilter](../../../README.md#choose-a-stream-filter)
on the original input. Inspect the reopened text stream with
`filterList(stream, v => saved.resolve(v))` and compare the aligned
`Predictor` values. A dash means that stage has no predictor.

| Target | Filter order on the text stream | Predictors |
|---|---|---|
| Original or `ASCIIHexDecode` | ASCIIHex → Flate | —, 12 |
| `ASCII85Decode` | ASCII85 → ASCIIHex → Flate | —, —, 12 |
| `LZWDecode` | LZW | — |
| `RunLengthDecode` | RunLength | — |
| `BrotliDecode` | Brotli | — |

All ten rewrites gave `sameContent: true` and passed
[checkJpeg](../../../README.md#check-a-jpeg-after-re-filtering) for
`Im0`. On the Form input the page comparison covers just seven bytes.
Check the nested operators by searching for `Test`, then call
`page.ReplaceText('Test', 'Done')`. All ten outputs gave one match,
one replacement and `Done` after saving and reopening. The input read
checks `y9p7` independently of the optional writer pass (`nvw9`).

### Run the filter tests

[Transformation tests](../../../test/streamfilter.test.ts) check the
dictionaries. [Save tests](../../../test/streamfilter-save.test.ts)
check decoded payloads and the linearization guard.

```sh
npm test -- test/streamfilter.test.ts test/streamfilter-save.test.ts test/brotli-save.test.ts
npm test -- test/page-content-filters.test.ts test/limits-content.test.ts test/seekable-open.test.ts
```

## nh1t.4 — Brotli

Pass the saved invoice to [`saveWithBrotli`](../../../README.md#save-streams-with-brotli).
The output reopened as PDF 2.0 with one page and both lines intact. Inspect
the filter names and `/Extensions /PDFa` separately in the save tests.
Exercise the expansion limit during decoding and check that the PDF/A
and PDF/X reports still name unsupported streams.

[Design](../specs/2026-11-12-brotli-stream-filter-design.md) · [Byte filters](../../../src/filters.ts) · [Declaration](../../../src/serializer.ts) · [Bounds](../../../test/brotli-filter.test.ts) · [Output modes](../../../test/brotli-save.test.ts) · [Standards](../../../test/brotli-conformance.test.ts)

### Check the catalog after replacing Brotli streams

Use [`constantAlphaPdf()`](../../../test/helpers/build-transparency-fixtures.ts).
For the two-page version, open a fresh copy, call `AddPlainText('opaque')`
and save. For each input use [Brotli output](../../../README.md#save-streams-with-brotli),
reopen and call `ConvertToPdfA('1b', { flattenTransparency: true })`.
Compare `report.unresolved` with `ValidatePdfA('1b').Errors` after
another ordinary save and reopen. Repeat without flattening.

| Input | Default conversion findings | With rasterization |
|---|---|---|
| Transparent square only | One `Brotli`, two `Transparency` | None |
| Square and opaque text page | Two `Brotli`, two `Transparency` | One `Brotli` |

Rasterization replaces the transparent page's content. The opaque page
retains its filter. [Conversion](../../../src/pdfaconvert.ts) does
not generally transcode Brotli streams. An ordinary save also retains
the original filters when no pass replaces those streams.

**Stale declaration (`twje`).** In the first row with rasterization,
`report.passed` and the reopened validation's `Passed` are both true.
The PDF reports version 1.4, yet the catalog still carries
`/Extensions /PDFa` with `/BaseVersion /2.0`, `/ExtensionLevel 1` and
the Brotli extension URL. Compare with the [output declaration](../../../src/serializer.ts)
and the [extension preservation tests](../../../test/brotli-save.test.ts).

To isolate the catalog from rasterization, start with `Document.New()`
and `AddPlainText('opaque')`. Save with Brotli, reopen, save with
`streamFilter: 'RunLengthDecode'` and reopen again. Convert to `'1b'`
with default options. The ordinary save has the same declaration
and passing results without any remaining `BrotliDecode` stream.
Keep an input from before the Brotli rewrite for archival conversion.

## nh1t.5 — Literal text

Use the [`convertNotes` example](../../../README.md#render-plain-text) with
UTF-8 `Привет\f\flast` and `fonts/LiberationMono-Regular.ttf`. Supply actual
form feeds. The output reopened with three pages, Cyrillic text on the first
and a blank middle page. A second call to the same destination rejected
with `overwrite: false`. Check BOM precedence, malformed input, unsupported
glyphs and cancellation in the separate file and in-memory tests.

[Design](../specs/2026-11-13-plain-text-loader-design.md) · [Layout](../../../src/plaintext.ts) · [File helper](../../../src/node.ts) · [Pages](../../../test/plaintext.test.ts) · [Files](../../../test/plaintext-file.test.ts)

### Compare text sections and previews

Pass `'alpha\f\fbeta'` to [`previewNotes`](../../../README.md#preview-the-pages-of-a-text-import).
The 400 × 600 point pages include an empty middle section. Only the last
page turns 90°. Pass the saved PDF to `Document.Open` and run
[`renderPreviews`](../../../README.md#render-page-thumbnails) too.
Read the PNG IHDR width and height at byte offsets 16 and 20 as
unsigned big-endian integers.

| Page | `GetText()` | `maxSize: 128` | `maxSize: 256` |
|---|---|---|---|
| 1 | `'alpha'` | 85 × 128 | 171 × 256 |
| 2 | `''` | 85 × 128 | 171 × 256 |
| 3 | `'beta'` | 128 × 85 | 256 × 171 |

Saving with Brotli before reopening also preserved the three strings
and the 128-pixel sizes. For a contrast within one page, call
`AddPlainText` with default settings on two empty documents. Both
`'X\nY'` and `'X\n\nY'` extract as `'X\nY'`. The page instructions
advance 12 pt once in the first case and twice in the second, with
an empty `() Tj` between advances. Inspect layout or the rendered page
when checking blank lines.

## nh1t.6 — Thumbnails

Pass `Document.New(PageFormat.custom(400, 600))` to
[`renderPreviews`](../../../README.md#render-page-thumbnails). The decoded
PNG measured 171 × 256 pixels. Verify rotation, crop, enlargement and
page order on nonblank pages. Test explicit built-in dimensions and a
custom backend separately because the canvas limit applies differently.
See the [raster backend and composition checks](2026-12-17-image-placement-and-raster-tools.md).

[Design](../specs/2026-11-16-thumbnails-design.md) · [Fitting and rendering](../../../src/raster.ts) · [Thumbnails](../../../test/thumbnails.test.ts) · [Backend snapshots and limits](../../../test/raster-backend.test.ts)
