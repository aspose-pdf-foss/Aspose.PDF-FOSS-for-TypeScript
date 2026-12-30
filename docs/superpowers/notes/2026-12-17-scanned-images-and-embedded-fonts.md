# Scanned images and embedded CFF fonts

Epic `fdcy` covers 34 image cases and three predefined CFF charsets.
Start with [Inspect a scanned page](../../../README.md#inspect-a-scanned-page)
or [Inspect legacy fonts](../../../README.md#inspect-legacy-fonts-and-calculator-functions).
The tests use the files in the linked fixture directories. Each directory
records the upstream revision, reference generator and license.
For per-draw edits and encoded output see the [image placement and raster checks](2026-12-17-image-placement-and-raster-tools.md).
For grayscale conversion, masks and BMP or TIFF inputs see the
[colour and raster checks](2026-12-17-colour-and-raster.md).

## Reproduce the checks

```sh
npm test -- test/jbig2-pages.test.ts test/jpeg-chroma.test.ts test/jpeg-lossless.test.ts test/ccitt.test.ts test/ccitt-uncompressed.test.ts test/cff-predefined.test.ts test/readme-api.test.ts test/package-metadata.test.ts
```

On 17 December 2026, 161 tests in seven files passed on Node.js 24.16.0.
The fixture counts below exclude synthetic boundary and error tests.
[JPEG 2000](2026-12-16-jpx-acceptance.md) has its own acceptance suite.

## Compare decoded data and rendered pixels

Each image suite embeds the stream in a PDF and checks `Page.ToPixels`
at the image's native dimensions. If the decoder matches but the page
differs, check the PDF dictionary, sample polarity, masks and placement.

| Issues | Reference | What the tests compare |
| --- | --- | --- |
| `fdcy.1–3` | [15 JBIG2 streams](../../../test/fixtures/jbig2/PROVENANCE.md) | [Page tests](../../../test/jbig2-pages.test.ts) compare active bits after inverting PBM polarity, then RGBA. Thirteen pages come from jbig2dec. The generator supplies the other two. |
| `fdcy.4` | [Five DCT images](../../../test/fixtures/dctdecode/PROVENANCE.md#dct-colour-reconstruction) | [Chroma tests](../../../test/jpeg-chroma.test.ts) compare RGB PSNR excluding alpha. The threshold is 35 dB for 12-bit YCbCr and 40 dB for the other four. |
| `fdcy.5` | [Nine SOF3 images](../../../test/fixtures/dctdecode/PROVENANCE.md) | [Lossless tests](../../../test/jpeg-lossless.test.ts) require exact bytes after scaling to 8 bits. They cover predictors 1–7, a 16-bit point transform and RGB restart intervals. |
| `fdcy.6` | [Three fax streams in five configurations](../../../test/fixtures/ccitt/PROVENANCE.md) | [Fax tests](../../../test/ccitt-uncompressed.test.ts) compare whole packed rows including padding. Check both `BlackIs1` settings and the rendered pixels separately. |

### JBIG2

See the [decoder guide](2026-12-18-jbig2-decoding.md) for the segment
types, coding tests and expected sample counts from the README example.

1. **Page selection.** Keep shared dictionaries available and filter by
   page association before indexing segments. Compare the first page of
   `ext_two_pages` and all three stripes of `ext_striped_unknown_height`.
2. **Composition.** Move adaptive pixels without changing their context
   positions. Clip signed region coordinates before applying OR, AND, XOR,
   XNOR or REPLACE against the declared background.
3. **Refinement.** Template 1 uses the reference pixel at (+1, 0) for
   typical prediction. In `ext_symdict_refagg` the last strip has an
   explicit IADS out-of-band marker. The older aggregate fixtures omit
   it. In either form the dictionary must still read the IADW marker
   that closes the height class.

### JPEG and fax

For the separate [`w6m` comparisons](../../../test/fixtures/jpeg/PROVENANCE.md#comparing-the-libjpeg-images),
run `npm test -- test/jpeg-real.test.ts test/jpeg.test.ts`. Compare the
two baseline files, the arithmetic file and the progressive file against
the same RGB source. The direct DAC check distinguishes a conditioning
error from a change in colour interpolation.

For `w6m`, [compare the page raster with the PPM](../../../test/fixtures/jpeg/PROVENANCE.md#compare-the-saved-page-with-the-source)
after removing the alpha channel. Keep the two baselines distinct.
The pixel after two coding units matches across all four files, while
17,160 channel values differ between the baselines.
For [copied JPEG streams](../../../test/fixtures/jpeg/PROVENANCE.md#compare-copied-jpeg-streams)
check the encoded bytes and rendered orientation separately. Two
occurrences can share a stream even when the pages have different rotations.

For JPEG, compare decoder samples directly. `ImageInfo.Decode()` returns
the JPEG stream. Centred interpolation before colour conversion raised
the odd progressive and 8-bit SOF1 results from 23.83 to 57.39 dB.
Extend the active component edges, excluding block padding. For 12-bit
DCT input, check that the decoder clamps at source precision before
shifting right four bits. See the [partial redaction checks](2026-12-16-redaction-coverage.md#partial-redaction-of-a-12-bit-jpeg)
for the expected RGB replacement. Both [37-column SOF1 scans](../../../test/fixtures/dctdecode/PROVENANCE.md#partial-redaction-across-a-pixel)
lose the centre column when the left half is redacted. For SOF3,
restart prediction per component even mid-row, restore the point
transform and round once when scaling to 8 bits.

#### Compare reference and final JPEG dimensions

For `ac6.3`, run [`checkJpegSize`](../../../README.md#check-hierarchical-jpeg-dimensions)
on the [independent hierarchies](../../../test/fixtures/jpeg/PROVENANCE.md#files-and-mode-checks).
The [header reader](../../../src/imageembed.ts) stops at the first SOF.
The [decoder](../../../src/jpeghier.ts) expands the reference along the
axes selected by EXP and combines residuals at the new frame's extent.
A 19 × 15 base can yield either 37 × 29 or 38 × 30.

| JPEG | PDF dimensions from `AddImage` | Decoded PNG | DPI after placing the PNG at 100 × 100 points |
|---|---|---|---|
| `reference-hier-noexp.jpg` | 37 × 29 | 37 × 29 | 26.64 × 20.88 |
| `reference-hier-exp.jpg` | 19 × 15 | 37 × 29 | 26.64 × 20.88 |
| `reference-hier-exp-edge.jpg` | 19 × 15 | 38 × 30 | 27.36 × 21.60 |

On 30 December 2026 both expanded JPEGs reported 13.68 × 10.8 DPI
when placed directly. Passing either to `composeImages([jpeg], { mode:
'horizontal' })` raised `PdfParseError` on the dimension mismatch
(`0gjz`). The unexpanded control succeeded. Embedding the PNG and
composing it in a horizontal strip both preserved the final dimensions.
Check [partial redaction](2026-12-16-redaction-coverage.md#arithmetic-lossless-and-hierarchical-jpegs)
separately using the final grid.

#### Grayscale and colour baselines

For `ehd`, first run `npm test -- test/jpeg-real.test.ts` against the
[known source rasters](../../../test/fixtures/jpeg/PROVENANCE.md#grayscale-and-444-sample-checks).
The independent encoder stored one grayscale component or three
full-resolution YCbCr components. Compare the colour result in RGB.

Then run [inspectJpeg](../../../README.md#compare-grayscale-and-full-resolution-colour-jpegs)
on both files. After reopening, `image.Decode()` matches the original
549 or 1,262 JPEG bytes. Each `ToPixels({ scale: 1 })` buffer contains
9,028 RGBA bytes. For every pixel, repeat the decoded gray value three
times or take the decoded RGB triple and append alpha 255. Both pages
match exactly, including the partial blocks at the right and bottom.
This second comparison introduces no extra tolerance for JPEG loss.

#### Arithmetic JPEG conditioning

Run `npm test -- test/jpeg.test.ts test/jpeg-real.test.ts`. Keep the
[libjpeg input](../../../test/fixtures/jpeg/PROVENANCE.md#comparing-the-libjpeg-images)
and the direct `parseDAC` test alongside the synthetic round trip. A writer
and reader that agree on reversed limits can still pass a round trip.

For `ddl`, the [custom DAC test](../../../test/jpeg.test.ts) uses six 8 × 8
grayscale blocks with levels `100, 101, 102, 102, 104, 100`. Alternating
+12 and −12 adds AC coefficients without changing the mean. The DC
differences are `−224, +8, +8, 0, +16, −32`. For a difference of 8, the
largest power of two at most `8 − 1` is 4. That magnitude selects different
contexts when L = 1 and U = 3 are exchanged.

To verify sensitivity, encode the same pixels with the baseline and
sequential arithmetic helpers. Locate `FF CC 00 06 00 31 10 06` in the
arithmetic JPEG. Change one byte in a copy, keeping the entropy data
fixed. Compare the decoded grayscale samples with the baseline decode.

##### Compare explicit and implicit DAC defaults

For `hof` use independent inputs from the [libjpeg-turbo fixture set](../../../test/fixtures/jpeg/PROVENANCE.md#check-the-arithmetic-pair).
Decode `testimgint.jpg` as the RGB reference. On separate in-memory
copies of `testimgari.jpg`, omit the DAC segment at byte offsets
`[177, 189)` or replace just bytes 182 and 186 with `0x01`. These are
the two DC values. Keep both AC values at 5. The second edit simulates
the old interpretation of `0x10` with the current decoder.

| Arithmetic input | RGB samples differing from baseline out of 101,469 | RGB at (32, 0) | Mean absolute error against `testorig.ppm` | Maximum error |
|---|---:|---|---:|---:|
| File as supplied | 0 | 54, 46, 43 | 0.492 | 17 |
| DAC omitted | 0 | 54, 46, 43 | 0.492 | 17 |
| Both DC values reversed | 99,585 | 151, 128, 138 | 112.708 | 236 |

Compare [decoded samples](../../../src/jpeg.ts) and the [page render](../../../README.md#compare-arithmetic-and-baseline-jpegs)
with alpha removed. Both paths give the same RGB bytes. The first
difference on the altered input is at byte 45 (pixel 15 on row 0).
Chroma interpolation affects where visible differences begin. Use
the entire image when checking the original two-unit failure.

##### Separate DC and AC conditioning

Compare the six blocks with the original 16 × 16 ramp from `ddl`
and a ramp the same size as the blocks. Set `pixels[i] = (i * 37) % 256`
for both ramps. Each unedited [sequential arithmetic output](../../../test/helpers/build-jpeg-arith.ts)
matches its baseline exactly. For each column below, edit a fresh copy.
The marker bytes are hexadecimal.

| Input | DC `31` → `13` | AC `06` → `05` |
|---|---|---|
| 16 × 16 ramp | 0 of 256 differ | 255 differ, maximum error 130 |
| 48 × 8 ramp | 0 of 384 differ | 381 differ, maximum error 215 |
| 48 × 8 six-block sample | 63 of 384 differ, maximum error 81 | 0 of 384 differ |

These manual checks show that both ramps distinguish the custom AC
threshold `Kx = 6` from its default of 5. Adding an automated AC
regression is tracked in `ulfh`.

With the six blocks, tally differences by `Math.floor(x / 8)`. The
counts after reversing the DC limits are `[0, 0, 0, 0, 0, 63]`.
Checking only the blocks that introduce the +8 differences misses the
error. Compare all six blocks.

Repeat the six-block encoding with `restartInterval` set to 1 through
6. Without changing DAC, every decode matches the baseline. With the
DC byte reversed, intervals 1 through 5 give **zero** differing samples
for this input. Interval 6 gives the original 63 differences. The
[restart handler](../../../src/jpegarith.ts) resets the DC predictor,
context and probability state. Keep the uninterrupted stream for this
regression and exercise restart handling separately.

#### Adobe CMYK and YCCK

Run `npm test -- test/jpeg-real.test.ts -t "real CMYK"` for `66o`.
Check the [sample errors](../../../test/fixtures/jpeg/PROVENANCE.md#adobe-app14-sample-checks)
against `synth-cmyk.raw` before testing PDF rendering. Both encoders
received the same 61 × 37 CMYK input. A comparison between the two
JPEGs alone would miss an inversion shared by both paths.

Inspect the marker and the first decoded pixel independently. The
libvips file has Adobe transform 0 and the ImageMagick file has 2.
Both yield `[32, 96, 160, 64]`. A failure only on transform 2 points
to the YCCK conversion. Check the shared Adobe inversion if all four
components are complemented on both files. The samples precede PDF
`/Decode` mapping and display conversion.

##### Compare CMYK image outputs

Run [`inspectJpeg`](../../../README.md#compare-grayscale-and-full-resolution-colour-jpegs)
with `synth-cmyk-t0-baseline.jpg` and `synth-cmyk-ycck-baseline.jpg`.
The 61 × 37 pt page matches the native dimensions at scale 1. Reopen
each output and check these stages independently.

| Stage | Expected result for these inputs |
|---|---|
| `AddImage` and full save | `DeviceCMYK`, eight bits, `DCTDecode` and `/Decode [1 0 1 0 1 0 1 0]` |
| `image.Decode()` and `image.Save().bytes` | Both equal the input JPEG, 642 bytes for transform 0 or 852 for transform 2 |
| `page.ToPixels({ scale: 1 })` | Top-left RGBA `[167, 119, 71, 255]` for both |
| `doc.ConvertColors({ to: 'rgb' })` on a copy | One skipped image due to the explicit `/Decode` array. The original JPEG remains. |
| `page.Redact([[40, 0, 61, 37]])` on another copy | Flate RGB with 6,771 decoded bytes. The first triple stays `[167, 119, 71]` and the last 21 triples of row zero are black. |

As a separate control, replace all eight `/Decode` numbers with zeroes.
This maps every component to zero ink. The renderer still returns the
same coloured pixel, and partial redaction retains it in the RGB image
(`7dx3`). A Flate DeviceCMYK control made from the decoded samples also
retains the colour. This check isolates PDF sample mapping from the
JPEG decoder's handling of the Adobe marker.

#### Fax row decoding

For [Group 3 and Group 4](../../../test/fixtures/ccitt/PROVENANCE.md#group-3-and-group-4-coverage)
(`2qx`), compare each of the 21 seven-byte rows before rendering.
Check for a one-bit shift after an EOL in mixed rows, where each tag
chooses the row decoder. If the packed bytes match but the displayed
polarity differs, inspect `/BlackIs1` and the image's `/Decode` mapping.
Use [generated rows](../../../test/ccitt.test.ts) for padding,
malformed codes and a row count greater than the data before EOFB.

The mixed Group 3 stream exercises both row termination and
end-of-line handling. In Group 4, a vertical copy after a literal run
depends on the reconstructed reference row. A correct literal row
followed by a wrong copy points to the transition back to coded runs.

For `ickw`, run `npm test -- test/ccitt`. The [Java ImageIO strip](../../../test/fixtures/ccitt/PROVENANCE.md#independent-mixed-group-3-strip-ickw)
is a separate decoder check outside the original 34 image cases.
The first row includes a 2,700-pixel black run. The second moves both
pairs of edges by three pixels. Compare all 1,236 decoded bytes with the
source runs. The 53-column scans cannot exercise even the shortest
makeup code (64 pixels), and the generated rows share the decoder's tables.

For the 16-column cases, compare the emitted bits before checking the
decoded rows. Moving edges from (4,12) via (6,10) to (7,9) tests offsets
of ±2 followed by ±1. Omit the middle row to exercise ±3 directly.

### Crop a mixed fax strip

Use the [tagged Group 3 strip](../../../test/fixtures/ccitt/PROVENANCE.md#tagged-end-of-data)
with `/Rows 2`. Paint the full image on a 4,940 × 2 pt page with
`q 4940 0 0 2 0 0 cm /Scan Do Q`. Set `CropBox = [96, 0, 104, 2]`
and save. Reopen and read `page.Images[0].Decode()`. Each row still
occupies 618 bytes. Columns 96–103 occupy byte 12 of each row, so
read offsets 12 and 630. Expect `0F` and `01` in hex.

At scale 1, read the rendered rows from the top, with W for white and
B for black. At zero rotation the rows are `WWWWBBBB/WWWWWWWB`.
After `Rotate = 90` they are `WW/WW/WW/WW/WB/WB/WB/BB`. Both copies
decode to the same 1,236 bytes. A crop changes the visible part of
the page without changing the fax row stride.

### Distinguish fax row limits from end markers

Use the [Java strip in a PDF](../../../test/fixtures/ccitt/PROVENANCE.md#tagged-end-of-data)
and vary only `/Rows`. The two-row test stops by count. It never needs
to recognise the six tagged EOLs that follow. With `/Rows 0` or `3` the
same bytes raise a bad run code (`q3ti`). A Group 4 end-of-facsimile
block has two adjacent EOLs. Check it independently with an excessive
row count in [ccitt.test.ts](../../../test/ccitt.test.ts).

For a one-bit scan, compare the packed bytes with the reference before
applying the image's `/Decode`. When the samples match but the displayed
pixels change, check whether the draw uses an [image mask or a Flate
replacement](2026-12-16-redaction-coverage.md#fax-images-after-partial-redaction).

## Check the selected glyph

For authoring, use the [CFF subset checks](2026-12-19-cff-subsetting.md)
to compare a CID-keyed output program with its source. The checks below
cover reading predefined charsets in name-keyed programs.

[Predefined charset tests](../../../test/cff-predefined.test.ts) (`fdcy.7`)
compare all five names in each [reference font](../../../test/fixtures/cff/PROVENANCE.md).
The ISOAdobe, Expert and ExpertSubset tables contain 229, 166 and 87
entries respectively. The PDF assigns code 65 to `/dollaroldstyle`.
At 100 points the Expert triangle is 16 pixels wide (glyph 4) and the
ExpertSubset triangle is eight pixels wide (glyph 2). A name match alone
cannot prove the renderer used that outline. Keep predefined selectors
when shrinking a name-keyed font and check CID-keyed fonts separately.
