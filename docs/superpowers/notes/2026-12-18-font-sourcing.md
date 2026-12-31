# Font sourcing verification

Epic `l1my` covers authoring with fonts supplied as files, bytes or family
names. Use `test/fixtures/fonts` as the folder in the README examples and
leave system folders unregistered for reproducible results. Rendering a
PDF that already contains a [legacy font](2026-12-17-legacy-fonts-and-functions.md)
uses a separate reader. For an existing PDF, compare [embedding a
registered face](2026-12-30-font-management.md#embedding-checks) with
[previewing a render substitute](2026-12-30-font-management.md#substitution-checks).

| Issue | Implementation | Regression tests |
|---|---|---|
| `l1my.1` | [Name tables](../../../src/fontnames.ts) and [folder index](../../../src/fontsource.ts) | [Family lookup](../../../test/font-byname.test.ts) checks registration order, misses and handle reuse. |
| `l1my.2` | [TrueType and OpenType collections](../../../src/ttc.ts) | [Collection tests](../../../test/ttc.test.ts) cover shared tables and absolute offsets when rebuilding one standalone face. |
| `l1my.3` | [Style selection](../../../src/fontmatch.ts) and [Markdown families](../../../src/mdstyle.ts) | [Matching](../../../test/font-match.test.ts) and [emphasis](../../../test/markdown-style.test.ts) exercise different fallback rules. |
| `l1my.4` | [File selection](../../../README.md#control-which-font-files-are-searched) | [Folder registration tests](../../../test/font-byname.test.ts) cover extensionless files and opt-in sniffing. |
| `l1my.5` | [Type 1 header](../../../src/type1header.ts) and [CFF conversion](../../../src/type1cff.ts) | [Metadata](../../../test/type1-header.test.ts), [outlines](../../../test/type1-cff.test.ts) and [embedding](../../../test/type1-embed.test.ts) |
| `l1my.6` | [Macintosh suitcase reader](../../../src/dfont.ts) | [Constructed files](../../../test/dfont.test.ts) exercise resource layouts. [Embedding tests](../../../test/dfont-embed.test.ts) check face selection. |
| `l1my.7` | [FontForge fixture](../../../test/fixtures/fonts/PROVENANCE.md#liberationsansdfont--a-macintosh-suitcase) | [Real suitcase tests](../../../test/dfont-real.test.ts) check the committed file's hash and faces. |

## Run locally

```sh
npm test -- test/font-byname.test.ts test/fontsource.test.ts test/fontnames.test.ts test/font-match.test.ts test/font-cff2-index.test.ts test/ttc.test.ts test/type1-header.test.ts test/type1-embed.test.ts test/type1-cff.test.ts test/dfont test/woff test/markdown-style.test.ts
```

## Check CFF2 inputs

For `dmin.3`, `dmin.5` and `dmin.6`, compare [three ways of supplying a font](../../../README.md#choose-a-font-for-variable-or-cff2-input).

```sh
npm test -- test/cff2-refusal.test.ts test/font-cff2-index.test.ts
```

- **Registration.** Pass `makeOttoWithCff('CFF2')` from the
  [sfnt fixture builder](../../../test/helpers/build-sfnt.ts) to
  `AddFont`. Expect `UnsupportedFeatureError` mentioning CFF2.
  Changing the tag to `zzzz` leaves no recognised outlines and produces
  a parse error instead.
- **Embedded program.** In [the refusal tests](../../../test/cff2-refusal.test.ts),
  both files extract “AB”. The fixture places the original text above
  its 300 × 200 pt page. Redraw it at (20, 80) at 48 pt before comparing
  images. On 30 December 2026 the CFF2 case had 752 pixels with red
  below 128 and its PNG matched the no-program control byte for byte.
  Checking ink first rules out two blank images.
- **Folder lookup.** In [the index tests](../../../test/font-cff2-index.test.ts),
  Gamma Sans Regular has only CFF2 outlines. The usable bold sibling
  remains available for a regular request. Confirm both authoring and
  render indexes omit the unusable face. Repeat with `glyf` or `CFF `
  alongside `CFF2` to check the face remains eligible.

These fixtures exercise table selection and fallback. They do not
measure variation-axis interpolation. Use a static font for that weight.

## Load web fonts directly

Run `npm test -- test/woff test/limits-inputs.test.ts`. The
[constructed inputs](../../../test/woff.test.ts) exercise WOFF and WOFF2
in `6al`. The [external files](../../../test/fixtures/fonts/PROVENANCE.md#woff2-fixtures)
check assumptions the fixture builder and decoder could share. Use the
[path example](../../../README.md#embed-a-web-font) with each file, then
repeat with `labelPage` on its bytes. Check that the reopened first page
extracts `Café prices` on both paths.

| WOFF2 input | Independent check |
|---|---|
| [Liberation Sans Regular](../../../test/woff2-real.test.ts) | Compare outlines, component IDs, simple glyph instructions and `loca` offsets. Check compact encoding separately because different bytes can draw the same glyph. |
| [Liberation Mono Italic](../../../test/woff2-hmtx-real.test.ts) | Confirm transform version 1 in the directory. Compare every byte of `hmtx` with the original, including trailing bearings. |
| [Nimbus Sans Regular](../../../test/woff2-cff-real.test.ts) | Check the `OTTO` signature, CFF charstrings and advances. This file bypasses TrueType outline reconstruction. |

### Compare input fonts with the PDF and HTML output

The measurements here use one label. For the two-page `labelPage`
example, [measure the additional Greek glyphs](2026-12-19-cff-subsetting.md#measure-the-font-program)
in the shared Nimbus Sans program.

Measure `Café prices` at 18 pt using the registered handle. On the
reopened page compare the horizontal fragment's right and left x
coordinates. The stored widths can round differently. Inspect the
descendant font and its descriptor, then pass the same PDF to
[`exportWithFonts`](../../../README.md#embed-fonts-in-fixed-html).

| Input face | Measured pt | Reopened advance, pt | PDF descendant | Bundle WOFF bytes |
|---|---:|---:|---|---:|
| Liberation Sans Regular | 91.037109375 | 91.026 | `CIDFontType2` | 4,352 |
| Liberation Mono Italic | 118.8193359375 | 118.800 | `CIDFontType2` | 4,720 |
| Nimbus Sans Regular | 91.026 | 91.026 | `CIDFontType0` | 1,472 |

These are observations for this label. The first two descriptors
use `/FontFile2`. Nimbus uses `/FontFile3` with subtype `CIDFontType0C`.
Register the bytes at `bundle.files.get(fontFiles[0])` on a new document.
All three generated WOFF files reproduced the original measured advance
and extracted label after another save. For a separate WOFF 1 control,
pass the Nimbus OTF through [`wrapWoff1`](../../../test/helpers/build-woff.ts).
It also measures 91.026 pt. See [the character map checks](2026-12-18-html-export.md#verify-the-character-map)
before trying a label with ligatures.

For `4p5q`, use `wrapWoff1(buildCompositeTtf())`. Change only the
stored `hmtx` entry's original length from 12 to 11. The loader currently
accepts it. On a fresh copy, setting both `head` lengths to 2 lets a
native `RangeError` escape. Keep these cases separate from the
[decompression limits](../../../test/limits-inputs.test.ts).

### Liberation Mono Italic horizontal metrics

For `p6p` run `npm test -- test/woff2-hmtx-real.test.ts`. Compare
[the WOFF2 fixture](../../../test/fixtures/fonts/PROVENANCE.md#liberationmono-italicwoff2)
with `fonts/LiberationMono-Italic.ttf`. The Liberation Sans WOFF2
stores its metrics untransformed, so it cannot exercise this decoder.

1. Check the directory for `glyf:0`, `loca:0` and `hmtx:1` as in
   [the fixture test](../../../test/woff2-hmtx-real.test.ts). Inside
   the decompressed block, the transformed `hmtx` occupies 4,847 bytes.
   The flags byte is `0x03`. Both bearing arrays are omitted, leaving
   2,423 two-byte advances after the flags.
2. Read `numHMetrics` at byte 34 in `hhea` and `numGlyphs` at byte 4
   in `maxp`. The [decoder](../../../src/woff.ts) uses `loca` and
   `glyf` to recover each omitted bearing from the glyph's `xMin`,
   using zero for an empty glyph. Compare all 9,696 bytes of the
   reconstructed `hmtx` with the corresponding TTF table.
3. Check both kinds of record. Read advances as unsigned and bearings
   as signed big-endian 16-bit integers. The last two records store
   only bearings. Their advances come from glyph 2422.

| Glyph ID | Bearing byte offset in `hmtx` | Left side bearing | Advance |
|---:|---:|---:|---:|
| 2422 | 9,690 | 72 | 1,229 |
| 2423 | 9,692 | −3 | 1,229 |
| 2424 | 9,694 | 135 | 1,229 |

Neither trailing glyph appears in the selected `cmap`. The public
[web font example](../../../README.md#embed-a-web-font) checks ordinary
text independently. With either input `Café prices` measured
118.8193359375 points at 18 pt. Both saved documents reported
`TrueType` and extracted the label. On Letter pages the 612 × 792
renders matched at every pixel. Those checks alone would miss a wrong
trailing bearing.

#### Check stored bearings

For `q2v7`, call `reconstructHmtxForTest(data, 3, 2, [10, 20, 30])`.
Use three glyphs with two explicit advances, 500 and 600. Read the
signed bearings at offsets 2, 6 and 8 in the resulting table.

| Transformed bytes in hex | Stored array | Observed bearings |
|---|---|---|
| `01 01 f4 02 58 ff f9` | Trailing | 10, 20, −7 |
| `02 01 f4 02 58 00 10 ff fc` | Leading | 16, −4, 30 |
| `03 01 f4 02 58` | Neither | 10, 20, 30 |

These are manual checks. The [existing synthetic test](../../../test/woff.test.ts)
uses flag 1 with equal glyph and metric counts, so it reads no trailing
values. The real fixture uses flag 3.

### Nimbus Sans reconstruction

For `spv`, compare [the two Nimbus Sans files](../../../test/fixtures/fonts/PROVENANCE.md#nimbussans-regularwoff2)
with `parseSfnt` before embedding. Run `npm test -- test/woff2-cff-real.test.ts`
for the [reconstruction and outline checks](../../../test/woff2-cff-real.test.ts).

| Measurement | Original OTF | WOFF2 input |
|---|---:|---:|
| File bytes | 82,264 | 53,552 |
| Decoded sfnt bytes | 82,264 | 82,264 |
| `head.flags` at offset 16 | `0x0003` | `0x0803` |
| `head.checkSumAdjustment` at offset 8 | `0xa573aafe` | `0x9573aafe` |

Both faces are `OTTO` with 855 glyphs. The WOFF2 directory has no
transformed tables. Slice each table at its own offset and length in
`raw`. Eleven of twelve match byte for byte, including `hmtx` and the
54,928-byte `CFF ` table. Only the two fields above differ inside `head`.
The rebuilt directory has zero table checksums, so comparing whole files
would mix directory differences with table changes.

Compare `cmap`, all advances and `CffFont.glyphPath` for each glyph.
Check that `A` draws a path. `SfntFont.glyphOutline` reads TrueType
outlines and would compare two empty arrays here. Both inputs use
the same CFF interpreter. As an independent check, the minimum x of
the path's endpoints and control points must be at most the left side
bearing from `hmtx` for this face. Of 851 nonempty paths, 841 met the
bearing exactly and ten extended left of it.

The final test checks extracted text after saving `Hamburgefonstiv`.
For the size of the embedded program, [measure the saved CFF subset](2026-12-19-cff-subsetting.md#measure-the-font-program)
separately. For a pixel comparison use [the illustrated schedule](2026-12-19-semantic-figures-and-tables.md#compare-a-schedule-with-an-illustration).

### Liberation Sans reconstruction

For `da9`, verify the [source and WOFF2 hashes](../../../test/fixtures/fonts/PROVENANCE.md#liberationsans-regularwoff2)
before comparing the two `parseSfnt` results. The current reconstruction
occupies 408,240 bytes. Sixteen of the 19 tables match byte for byte,
including `hmtx` and `maxp`. Check the three exceptions separately.

- In `head`, compare flags with the original flags OR `0x0800` and allow a
  new checksum adjustment. The long `loca` format stays the same.
- Check all 2,621 `loca` offsets in order, starting at zero. Equal offsets
  allow empty glyphs. The final offset here is 266,882.
- Compare all 2,620 glyphs. The 1,529 simple glyphs include 1,484
  with instructions. Of the 1,076 composites, 849 also have instructions.
  The remaining 15 glyphs have empty records. Check coordinates and
  components before comparing storage costs.

For an additional embedding check, open `buildStampTarget()`, add the WOFF2
bytes with `AddFont`, draw `Hi` with that font and reopen the saved PDF.
Decode the font descriptor's `/FontFile2` stream and parse the resulting
sfnt. The observed subset was 4,140 bytes with three glyphs. The automated
PDF checks cover extracted text and a file size bound.

For `8me`, run `npm test -- test/woff2-real.test.ts`. Compare the decoded
outlines, component lists and instructions first. Then compare the
[packing counts](../../../test/fixtures/fonts/PROVENANCE.md#woff2-fixtures).
The reconstructed `glyf` must fit within the source's 269,356 bytes and
use at least as many short x deltas, short y deltas and repeated flag runs
as the source. The observed 266,882 bytes are a reference measurement.
The [subsetter](../../../src/subset.ts) keeps simple glyph packing and
renumbers composite references. A visual comparison alone misses excess
bytes in the records.

For [decompression limits](../../../test/limits-inputs.test.ts), an excessive
declared size raises `ResourceLimitError` before decompression. Compressed
data that expands beyond a smaller declared size raises `PdfParseError`.
For WOFF, keep one decoder across the compressed tables so the total
applies to the whole call. WOFF2 has one Brotli block.

### Compare composite instructions

The [automated comparison](../../../test/woff2-real.test.ts) reads the
instructions of simple glyphs. Its helper returns an empty list for
composites. To check the [composite decoder](../../../src/woff.ts)
independently, compare `glyphData(gid)` in the source TTF and the
reconstructed face before subsetting.

1. Select nonempty records with a negative signed contour count. Start
   at byte 10 and read the component flags and glyph ID as 16-bit
   big-endian values.
2. Skip four argument bytes if bit `0x0001` is set, otherwise two.
   Skip another two, four or eight bytes for scale flags `0x0008`,
   `0x0040` or `0x0080` respectively. Continue while `0x0020` is set.
3. If any component sets `0x0100`, read the unsigned 16-bit length after
   the last component. Compare exactly that many instruction bytes.
   Ignore trailing record padding.

On `696d45db`, all 849 payloads matched, totalling 21,414 bytes in
each face. Glyph 171 (`é`) has 20 bytes. The simple glyphs account for
another 96,651 bytes. This was a manual comparison (`766r`). Matching
component IDs alone would miss a changed instruction byte.

### Compare the saved Liberation Sans subsets

Run [`webFontLabel`](../../../README.md#embed-a-web-font) twice with
`test/fixtures/fonts/LiberationSans-Regular.woff2` and
`fonts/LiberationSans-Regular.ttf`. Reopen each PDF and follow the
page font's `/DescendantFonts[0]` to `/FontDescriptor /FontFile2`.
Use [`inflateStream`](../../../src/flate.ts) and [`parseSfnt`](../../../src/sfnt.ts)
before measuring. The stream's stored `/Length` counts compressed bytes.

| Input | Whole face `glyf` | Subset `glyf` | Decoded `/FontFile2` |
|---|---:|---:|---:|
| WOFF2 | 266,882 | 1,956 | 5,772 |
| TTF | 269,356 | 1,976 | 5,792 |

Both subsets contain 13 glyphs and extract as `Café prices`. In both,
`componentGids(12)` returns `[5, 11]` for `é`. Compare with glyph 171
and components 72 and 118 in the full face. The 20-byte difference
here measures this label. Keep the whole-table bounds in the `8me`
regression independent of subset size and PDF compression.

For repeated labels, [verify the source before imposition](2026-12-19-proof-sheets-and-text.md#check-embedded-labels)
and [compare the two optimized PDFs](2026-12-19-image-optimization.md#compare-framed-proof-sheets).

## Check the selected and embedded faces

For Markdown, [compare body, heading and code settings](2026-12-17-markdown-authoring.md#compare-font-settings)
on one parsed tree. Use the [two-save check](2026-12-23-text-authoring-and-font-subsets.md#compare-two-saves-of-liberation-sans)
to distinguish the selected source face from the subset in each PDF.

After selecting a face, [check the saved subset](2026-12-23-text-authoring-and-font-subsets.md#save-and-reopen-the-document)
using the same handle on two pages.

For HTML, inspect [glyph loss reports](2026-12-18-html-import.md#diagnostics)
before and after supplying a face that covers the missing characters.

1. Run [`labelPage`](../../../README.md#embedding-a-font-arbitrary-unicode)
   with `LiberationSans.dfont` bytes and index 1. Repeat with
   `LiberationSans-Regular.woff2` and `NimbusSans-Regular.otf` at index 0.
   Reopen each result with `Document.Open(bytes)`. Check `Fonts` for an
   embedded face and the two pages for “Café prices” and “Δοκιμή”.
   [Check the Type 1 version separately](#check-the-type-1-character-map).
2. Run [`makeHeading`](../../../README.md#find-a-font-by-family-name).
   The first available family is Liberation Sans. Weight 700 and italic
   select index 3 with `exact: true`. Reopen `pdf` and check for
   “Quarterly results”. Request a different face from the same suitcase
   in one document to catch a cache keyed only by path.
3. Run [`makeSummary`](../../../README.md#load-a-font-family-for-markdown).
   Reopen the result and count four distinct embedded names in `Fonts`.
   Check the returned `FontFamily` slots separately for a partial family.
   Markdown can display the same text even if a slot is missing.

### Compare family and weight requests

Run [`checkFace`](../../../README.md#check-which-face-reached-the-pdf)
on `test/fixtures/fonts` with `['Report Sans', 'Liberation Sans']`.
The first family is absent. In the second, the slant pass leaves
Italic and Bold Italic. Compare the results across the weight boundary.

| Requested italic weight | Chosen weight | `faceIndex` | `exact` | Reopened `Fonts[0].name` |
|---|---:|---:|---|---|
| 400 | 400 | 2 | true | `LiberationSans-Italic` |
| 500 | 400 | 2 | false | `LiberationSans-Italic` |
| 501 | 700 | 3 | false | `LiberationSans-BoldItalic` |
| 700 | 700 | 3 | true | `LiberationSans-BoldItalic` |

For `['Nimbus Sans', 'Liberation Sans']` at 700 italic, the first
family has only an upright regular face in the default index. Expect
index 0, `exact: false`, `NimbusSans-Regular` and `CIDFontType0C`.
All cases draw `Proof`. Check the font name as well as the text.

For `l1my.3`, [style matching tests](../../../test/font-match.test.ts)
also remove the bold italic face and exercise the intermediate weights.
Compare that selection with `LoadFontFamily`. The Markdown slots are
filtered after matching. A missing bold italic slot can lead Markdown
to draw bold even when an italic face wins the style request.

## Isolate discovery from loading

Use a fresh folder path per file set. The process reuses a folder index
across documents. For an extensionless font, keep the filename free of
dots. To exercise Type 1 sniffing, put `NimbusSans-Regular.t1` alone in
the folder so that a same-family OTF cannot satisfy the lookup. Register
the folder normally, check for a miss, then register it with `sniff: true`
and resolve Nimbus Sans. Direct loading converts the Type 1 outlines to
OpenType-CFF. A WOFF2-only folder still yields no face with sniffing.

The matcher takes the first available family, prefers the requested slant,
then compares weights. `exact` describes style. It cannot certify glyph
coverage or a successful load. Indexing reads metadata, while loading reads
the selected program. Check for `undefined` at both steps.

### Check file selection

For `l1my.1` and `l1my.4`, keep each file in its own new folder.
Register the folder without options. Resolve, register again with
`{ sniff: true }` and resolve again. A third registration without
options preserves the wider scan. Use the
[font builders](../../../test/helpers/build-sfnt.ts) for Alpha Sans
and Beta Serif. Use the repository fixtures for the other three faces.

| File | Default scan | Wider scan | Saved program after drawing `A` |
|---|---|---|---|
| Alpha Sans named `face` | Found | Found | TrueType |
| Alpha Sans named `.hidden` | Miss | Found | TrueType |
| Two-face collection named `packet.OTC` | Beta Serif at 1 | Same | TrueType |
| `NimbusSans-Regular.t1` | Miss | Found | CIDFontType0C |
| The same bytes named `face.pfb` | Found | Found | CIDFontType0C |
| `LiberationSans-Regular.woff2` | Miss | Miss | TrueType through `AddFontFile` |

`RegisterSystemFonts()` appends platform directories to this document's
authoring search. Check [directory selection](../../../src/fontsource.ts)
separately from these fixtures. On Windows it includes the Windows
Fonts directory and, when available, the local user's Microsoft Fonts
directory. On macOS it includes the system, shared and user Library
Fonts directories. Other platforms use `/usr/share/fonts`,
`/usr/local/share/fonts`, `~/.local/share/fonts` and `~/.fonts`.
[Rendering substitutions](2026-12-30-font-management.md#substitution-checks)
have their own registration list.

### Check folder cache identity

For `4j7i`, use a separate Node process and two working directories,
each containing `fonts/face.ttf`. Write `buildNamedFont({ family: 'Alpha Sans' })`
in the first and `buildNamedFont({ family: 'Beta Serif', bold: true })`
in the second. In each directory, use a fresh document and register
the relative path `fonts`. Resolve both names and draw `A` with
`LoadFontByName('Alpha Sans')`.

| Working directory | Alpha Sans | Beta Serif | Saved name |
|---|---|---|---|
| First | Match | Miss | `AlphaSans` |
| Second | Match | Miss | `BetaSerif` |

The process cache uses the supplied path and scan mode. The second
lookup reuses the first file's metadata but opens the relative path
in the new directory. Use absolute paths from registration onward.
A new document alone cannot refresh the shared index. Within one
document, repeated loads of a path and index share a handle.

### Compare collection and suitcase indexes

For `l1my.2`, store `buildTtc([alpha, beta])` in `packet.OTC`, using
the same two fonts. `ResolveFontByName('Beta Serif')` gives index 1,
weight 700 and `exact: false` for the default 400 request. Loading
that face and drawing `A` yields `BetaSerif`. Check that the
[standalone extraction](../../../test/ttc.test.ts) omits its sibling.
A collection's table offsets start at the file origin. Suitcase
offsets start at each resource.

To reproduce `7z6e`, repeat Alpha Sans and keep Beta Serif last.
Use a fresh folder per count. The current [folder reader](../../../src/fontsource.ts)
passes 4,096 bytes to [`ttcFaceOffsets`](../../../src/ttc.ts).
The offset array needs 12 header bytes plus four per face.

| Faces | Bytes needed | Indexed Beta Serif | Direct `AddFont` |
|---|---:|---|---|
| 1,021 | 4,096 | Index 1,020 | Index 1,020 loads |
| 1,022 | 4,100 | Miss | Index 1,021 loads |

### Check the Type 1 character map

When supplying Type 1 bytes to `AddRenderFont`, also
[compare family, PostScript name and coverage](2026-12-30-font-management.md#check-coverage-before-and-after-filtering).
A readable character map can still be skipped during render matching (`bovn`).

For `l1my.5`, use the [Nimbus Sans Type 1 program](../../../test/fixtures/fonts/PROVENANCE.md#nimbussans-regulart1--nimbussans-regularafm).
The [single-label example](../../../README.md#embed-a-web-font) accepts
this path too. `Café prices` measures 91.026 points at size 18 and
reopens with `NimbusSans-Regular` and `CIDFontType0C`.

The two-label example fails during `MeasureText` on the Greek label
with `fallbackFonts: []` (`cf07`). Compare `Type1Font.gidForName`,
`glyphPath` and the converted `type1ToCff(bytes).unicode` map.

| Name | Code point | Original glyph ID | Path length | Converted glyph ID |
|---|---|---:|---:|---|
| `eta` | U+03B7 | 561 | 14 | 562 |
| `etatonos` | U+03AE | 598 | 21 | Missing |

Both source advances are 556 units. [Glyph name resolution](../../../src/encoding.ts)
returns `undefined` for `etatonos`. The OTF and WOFF2 versions both
reopen with `Δοκιμή`. The [Type 1 reader checks](2026-12-17-legacy-fonts-and-functions.md)
exercise an existing PDF's encoding separately from this authoring path.

## Verify the suitcase

The follow-up fixture landed in `2a9aa199`. FontForge wrapped the four
Liberation Sans faces in resource-map order, with Regular at 0, Bold at 1,
Italic at 2 and Bold Italic at 3. No system font or local FontForge install
is needed for the tests. Keep the constructed suitcases too. They vary
resource IDs and offsets that happen to be regular in the committed file.
A suitcase face has its own table offset base. Collection table offsets
are relative to the start of the collection.

For `l1my.6` and `l1my.7`, load all four slots of `LoadFontFamily('Liberation Sans')`
in one document. Draw a separate label with each handle. On reopening,
expect `LiberationSans`, `LiberationSans-Bold`, `LiberationSans-Italic`
and `LiberationSans-BoldItalic`, each with a TrueType program.
The regular handle is also the default `LoadFontByName` result.
Passing `faceIndex: 3` to that name lookup still selects Regular.
`AddFontFile(path, { faceIndex: 3 })` selects Bold Italic directly.

The [independent fixture](../../../test/dfont-real.test.ts) contains
1,633,529 bytes. FontForge places `sfnt` first. The constructed fixtures
in [`dfont.test.ts`](../../../test/dfont.test.ts) also place other
types first to check type-count decoding and selection by tag.
