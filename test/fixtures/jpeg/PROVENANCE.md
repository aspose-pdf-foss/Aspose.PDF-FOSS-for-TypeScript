# JPEG test fixtures — provenance

To [compare the library's baseline and progressive encoders](../../../docs/superpowers/notes/2026-12-19-image-optimization.md#compare-progressive-and-baseline-jpeg),
start both runs from `testorig.ppm`. The external JPEGs below supply
independently encoded samples for decoder tests.

The [coefficient tests](../../jpeg-transcode.test.ts) use `testorig.jpg`,
`testorig-prog.jpg` and `testimgari.jpg` to check retained luma across
baseline, progressive and arithmetic coding (`10u9.6`). See the
[comparison with JPEG-compressed TIFF input](../../../docs/superpowers/notes/2026-12-17-colour-and-raster.md#check-bmp-and-tiff-input).

## Check the decoder against external encoders

[`w6m`](../../../docs/superpowers/specs/2026-07-17-jpeg-real-fixtures-design.md)
introduced the libjpeg-turbo comparisons. The suite reads the files
directly. Reproduction tools are optional. No encoder installation or
download is needed for these tests.

```sh
npm test -- test/jpeg-real.test.ts test/jpeg.test.ts
```

[`jpeg-real.test.ts`](../../jpeg-real.test.ts) calls the internal
`decodeJpeg` and compares samples against independent inputs. The
[public image API](../../../README.md#jpeg-decoding) returns encoded
JPEG bytes from `ImageInfo.Decode()`. Use `ToPixels()` to inspect a
rendered page. These tests cover decoding external bytes. Testing
output from `encodeJpeg` in another reader is a separate check.

| Source pixels | Encoded variants | Comparison |
|---|---|---|
| Upstream `testorig.ppm` | libjpeg-turbo baseline and arithmetic, mozjpeg progressive | RGB error over the same image |
| Authored `synth-gray.pgm` and `synth-rgb.ppm` | mozjpeg grayscale and 4:4:4 (`ehd`) | [One or three channels, including partial edge blocks](#grayscale-and-444-sample-checks) |
| Authored `synth-cmyk.raw` | libvips CMYK and ImageMagick YCCK (`66o`) | [Channel order, inversion and sample errors](#adobe-app14-sample-checks) |
| [Lossless and hierarchical sources](#source-samples-and-licenses) | Thomas Richter libjpeg (`ka3t`) | Mode-specific sample and marker checks below |

## Vendored — libjpeg-turbo `testimages/`

**Upstream:** https://github.com/libjpeg-turbo/libjpeg-turbo
**Pinned commit:** `cce89f35f9b6718ae662604a620aa506fbd6e579` (2026-07-16)
**Path:** `testimages/` (except `LICENSE-IJG.txt`, which is the repo-root `README.ijg`)

| File | SHA-256 | What it is |
|---|---|---|
| `testorig.jpg` | `acc6ec55…8bec73b` | libjpeg baseline: JFIF APP0, SOF0, 227×149, 4:2:0, component IDs 1/2/3 |
| `testimgint.jpg` | `491679b8…dcb90963` | same image, second baseline encoder config |
| `testimgari.jpg` | `4672c7f0…e8c89b38` | same image, SOF9 arithmetic + DAC (T.81 default conditioning) |
| `testorig.ppm` | `4afe49cb…3691a002` | the **uncompressed original**: P6, 227×149, maxval 255 |

### Comparing the libjpeg images

Use `testorig.ppm` as the common source for all four 227 × 149
encodings. For each of the 101,469 RGB samples, take the absolute
difference from the corresponding source byte. Results with centred
chroma interpolation (`fdcy.4`) are rounded here.

| File | Encoding | Mean absolute error | Maximum | Within 8 |
|---|---|---:|---:|---:|
| `testorig.jpg` | Baseline | 0.217 | 3 | 100% |
| `testimgint.jpg` | Baseline | 0.492 | 17 | 99.92% |
| `testimgari.jpg` | Arithmetic | 0.492 | 17 | 99.92% |
| `testorig-prog.jpg` | Progressive | 0.936 | 18 | 99.85% |

The tests require a mean below 2, a maximum of 40 or less and at least
97% of samples within 8. Both baselines must also match the top-left
pixel `[48, 47, 45]` exactly and differ from each other by less than
2 on average. The original `w6m` means of 1.365 and 1.428 predate
centred interpolation. Keep these lossy tolerances separate from the
[standalone lossless checks](../dctdecode/PROVENANCE.md).

### Compare the saved page with the source

Use [`renderJpeg`](../../../README.md#compare-arithmetic-and-baseline-jpegs)
on all four files above. Reopen each PDF at scale 1. Drop every fourth
byte (alpha) from the 135,292 RGBA bytes and compare the remaining
101,469 bytes with `readPnm(testorigPpmBytes).data`. Count individual
channels, including all three channels at the partial right and bottom
blocks. The following counts were measured on `58f1da63`.

| Input | Channels within 8 of the PPM | Channels different from `testorig.jpg` | RGB at (226, 148) |
|---|---:|---:|---|
| `testorig.jpg` | 101,469 | 0 | 39, 46, 38 |
| `testimgint.jpg` | 101,388 | 17,160 | 40, 47, 39 |
| `testimgari.jpg` | 101,388 | 17,160 | 40, 47, 39 |
| `testorig-prog.jpg` | 101,320 | 56,128 | 40, 47, 39 |

All four return RGB (54, 46, 43) at (32, 0). That sample alone cannot
identify the correct baseline. Compare the entire arithmetic render with
`testimgint.jpg` for equality. The mean absolute difference between the
two baselines is 0.312. Each page's RGB also matched `decodeJpeg` on
its input exactly. That comparison checks page placement and rendering.
The PPM supplies the independent source values.

### Compare copied JPEG streams

For `w6m`, put the four inputs in the table above on separate
227 × 149 pages in table order. Draw each once at `[0, 0, 227, 149]`
with `AddImage`. Save, reopen and [extract](../../../README.md#extract-selected-pages)
`[3, 2, 1, 4, 3]`. Set only `Pages[4].Rotate = 90`. Repeat with
`compressed` false and true for the excerpt's save.

| Output page | Original JPEG | Encoded bytes | Render size | RGB channels different from output page 1 |
|---:|---|---:|---|---:|
| 1 | `testimgari.jpg` | 5,126 | 227 × 149 | 0 |
| 2 | `testimgint.jpg` | 5,756 | 227 × 149 | 0 |
| 3 | `testorig.jpg` | 5,770 | 227 × 149 | 17,160 |
| 4 | `testorig-prog.jpg` | 6,890 | 227 × 149 | 56,962 |
| 5 | `testimgari.jpg` | 5,126 | 149 × 227 | 0 after aligning the rotation |

On reopening both outputs, each page's `Images[0].RawData` and
`Images[0].Save().bytes` matched its original JPEG exactly. The
five placements referenced four image streams. Pages 1 and 5 shared
the arithmetic stream. Compare scale-1 `ToPixels()` at `(x, y)` on
page 1 with `(148 - y, x)` on page 5. All channels matched.

Use the arithmetic image as the reference **only in this table**.
The [source comparison](#compare-the-saved-page-with-the-source)
uses a different baseline and measures loss against the uncompressed PPM.

## Generated — mozjpeg `cjpeg` over a source we designed

Covers the two configs libjpeg-turbo's `testimages/` does not ship (`ehd`):
1-component grayscale, and 3-component RGB with **no chroma subsampling**.

**Encoder:** `mozjpeg version 3.1 (build 20150904)`, the `cjpeg.exe` vendored by
the `mozjpeg` npm package v8.0.0 (MIT). mozjpeg is a libjpeg-turbo fork, so these
bytes share the libjpeg lineage of the vendored set above.

**Installed one-off and removed.** The encoder is *not* a dev dependency: it ran
once at authoring time, and what is committed is its frozen output. Running the
test suite needs nothing but the bytes in this directory, so the zero-dependency
and hermetic-test conventions hold. This is the same shape as `fonts/` vendoring
TTFs without anyone needing a font compiler.

| File | SHA-256 | What it is |
|---|---|---|
| `synth-gray-baseline.jpg` | `eda86029…f564c48` | JFIF APP0, SOF0, 61×37, **nc=1**, 1×1 |
| `synth-rgb444-baseline.jpg` | `a625efb3…17b578e` | JFIF APP0, SOF0, 61×37, **nc=3, all components 1×1 (4:4:4)**, IDs 1/2/3 |
| `synth-gray.pgm` | `c24c8d28…79bab72` | encoder **input** for the above: P5, 61×37, maxval 255 |
| `synth-rgb.ppm` | `8868fbe5…0f406c1` | encoder **input** for the above: P6, 61×37, maxval 255 |
| `testorig-prog.jpg` | `3190dce1…016c52aa` | JFIF APP0, **SOF2 progressive**, 227×149, 4:2:0, IDs 1/2/3 — encoded from `testorig.ppm`, the vendored set's own source |

### Command lines

```
cjpeg -revert -baseline -quality 90 -grayscale    -outfile synth-gray-baseline.jpg   synth-gray.pgm
cjpeg -revert -baseline -quality 90 -sample 1x1   -outfile synth-rgb444-baseline.jpg synth-rgb.ppm
cjpeg -revert -progressive -quality 90            -outfile testorig-prog.jpg         testorig.ppm
```

`-revert` restores stock libjpeg defaults (Annex K quantization tables, no
mozjpeg trellis), so the output is canonical libjpeg-lineage rather than
mozjpeg-flavoured. `-baseline` is required because mozjpeg defaults to
progressive. `-sample 1x1` is what makes the RGB file 4:4:4.

For partial redaction, compare the reopened replacement with the decoded
JPEG. Use `synth-rgb444-baseline.jpg` for the [61-column check](../../../docs/superpowers/notes/2026-12-16-redaction-coverage.md#baseline-jpeg-redaction)
(`b3b`) and `testorig-prog.jpg` for the [progressive check](../../../docs/superpowers/notes/2026-12-16-redaction-coverage.md#progressive-jpeg-redaction)
(`3ee`). The 227-column example clears through column 113. In row zero
the first retained RGB triple is `[183, 63, 46]` with the default
mapping. For the [inverted mapping check](../../../docs/superpowers/notes/2026-12-16-redaction-coverage.md#check-an-inverted-rgb-mapping),
use the same JPEG bytes and change only the PDF image dictionary.
The PPM comparison above measures the original encoding loss.

The [shared JPEG check](../../../docs/superpowers/notes/2026-12-16-redaction-coverage.md#two-draws-of-one-baseline-jpeg)
draws the same `synth-rgb444-baseline.jpg` XObject twice. Compare the
untouched stream directly with the JPEG file and the edited stream
with the decoded samples.

`testorig-prog.jpg` (added for `10u9.6`) covers standalone **SOF2**,
and it is deliberately encoded from `testorig.ppm` rather than from the 61×37
synthetic source: that keeps the vendored set's lineage *and* its 227×149
geometry, where 227 mod 16 = 3 and 149 mod 16 = 5 both land in the range that
makes the Y plane's MCU-padded block grid one wider and one taller than a
one-component frame needs. `-progressive` is mozjpeg's default and is stated
explicitly only because the two synthetics above pass `-baseline` to suppress
it. A progressive scan reaches `Comp.blocks` through successive approximation
rather than in one pass, and before this file nothing in the suite read a
progressive JPEG we had not written ourselves.

### Why the source images look the way they do

**61×37**: both dimensions are non-multiples of 8, so both edges carry a partial
MCU.

**Low-frequency content** (flat regions, an edge, a smooth ramp, 8px bars): we
chose it, so we chose the loss. Decoded error lands at mean 0.2503 / max **3**
(gray) and 0.7734 / max **6** (RGB). The per-channel checks below help
isolate component order and colour transform errors.

**Distinct per-channel content** in `synth-rgb.ppm`: R ramps on x, G ramps on y,
B is bars, and the flat top-left corner is `32,96,160` — three different values.
A component-order swap therefore cannot alias into a pass; the corner pins order
exactly, with no lossy excuse because the region is flat.

### Grayscale and 4:4:4 sample checks

For `ehd` compare the decoded bytes with the raster after the P5 or P6
header in [the gray source](synth-gray.pgm) or [the RGB source](synth-rgb.ppm).
Both baseline images use an 8 × 5 grid of 8 × 8 units. Only 5 × 5 pixels
of the last unit belong to the image. Compare exactly 2,257 gray samples
or 6,771 interleaved RGB samples, excluding padding.

The [decoder tests](../../jpeg-real.test.ts) require the first gray value
to equal 64 and the first RGB triple to equal (32, 96, 160). The gray
mean absolute error must stay below 0.6 with a maximum of 6. The RGB
limits are a mean below 1.5 and a maximum of 12. The measurements below
use all samples. For the separate PDF check, [compare the page corners](../../../README.md#compare-grayscale-and-full-resolution-colour-jpegs).

| Fixture | mean abs err | max | within 2 | within 8 |
|---|---|---|---|---|
| `synth-gray-baseline.jpg` | 0.2503 | 3 | 99.69% | 100% |
| `synth-rgb444-baseline.jpg` | 0.7734 | 6 | 97.90% | 100% |

---

## Generated — magick-wasm and sharp over a CMYK source we authored

The [`66o` fixtures](../../../docs/superpowers/specs/2026-07-17-jpeg-cmyk-fixture-design.md)
cover four-component Adobe APP14 JPEGs. Both baseline files have 61 × 37
pixels and 1 × 1 sampling for all four components.

Use the same files for the [PDF rendering example](../../../README.md#compare-a-cmyk-jpeg-with-its-page-rendering).
The embedded streams retain the original encoded bytes. For channel
comparisons, use the decoder output and `synth-cmyk.raw`. The
[PDF checks](../../../docs/superpowers/notes/2026-12-17-scanned-images-and-embedded-fonts.md#compare-cmyk-image-outputs)
also exercise an explicit sample mapping and a Flate RGB replacement.

**Encoders:** `@imagemagick/magick-wasm` v0.0.41 (ImageMagick 7.1.2-25 Q8,
Apache-2.0) and `sharp` v0.35.3 (libvips, Apache-2.0). **Both installed one-off
and removed**, same as `cjpeg` above: what is committed is frozen output, so the
suite needs nothing but these bytes.

The two tools emitted different transform bytes with the settings tested.

| Encoder | APP14 | Why |
|---|---|---|
| magick-wasm | **`transform=2`** (YCCK) | always — `jpeg:colorspace` = `cmyk`/`0`/`4`/`12` and an explicit `colorSpace=CMYK` all produce byte-identical output |
| sharp | **`transform=0`** (plain CMYK) | libjpeg's `jpeg_default_colorspace` maps `JCS_CMYK`→`JCS_CMYK`; IM only gets YCCK by explicitly overriding it |

Setting `img.colorSpace = ColorSpace.YCCK` in magick-wasm is **not** a way to
select the transform: it converts pixels, yielding a 3-component JFIF file with
K dropped.

| File | Bytes | SHA-256 |
|---|---:|---|
| `synth-cmyk-t0-baseline.jpg` | 642 | `7194a7ab32dd6aef08082a258fb27fcaf15a94f2feb28eb2ee583311013a2b62` |
| `synth-cmyk-ycck-baseline.jpg` | 852 | `4b7e4462118f8e0016a266d0f266cc4a6053db0a7fd7134653c2921634308120` |
| `synth-cmyk.raw` | 9,028 | `10145c85419756cb3e12948748bf7685e52ed5af913d09c39101490dd5e2ded4` |

### The source is ours, with no colour conversion in the way

Both encoders read CMYK directly, so `synth-cmyk.raw` **is** the exact input they
saw — the same standing `synth-rgb.ppm` has for the `cjpeg` set. No RGB→CMYK
conversion happens, so no encoder's colour management contaminates the reference.

61×37 for the same reason as the `cjpeg` set (partial MCU on both edges). C ramps
on x, M ramps on y, Y is 8px bars, K is flat 128; the flat corner is
`32,96,160,64` — **four distinct values**, so a channel swap cannot alias into a
pass, and a flat region gives a dropped Adobe inversion no lossy excuse.

### Regenerating: `pipelineColourspace` is mandatory

```js
// magick-wasm, transform=2:
const settings = new MagickReadSettings({ format: MagickFormat.Cmyk, width: 61, height: 37, depth: 8 });
ImageMagick.read(raw, settings, (img) => {
  img.quality = 90;
  img.settings.setDefine(MagickFormat.Jpeg, 'sampling-factor', '1x1');
  img.write(MagickFormat.Jpeg, (d) => writeFileSync('synth-cmyk-ycck-baseline.jpg', d));
});

// sharp, transform=0. sharp has no raw-CMYK input path, so IM writes an
// uncompressed CMYK TIFF as a carrier (scaffolding, deliberately not committed).
await sharp('synth-cmyk.tif')
  .pipelineColourspace('cmyk')   // MANDATORY
  .toColourspace('cmyk')
  .jpeg({ quality: 90, chromaSubsampling: '4:4:4' })
  .toFile('synth-cmyk-t0-baseline.jpg');
```

Without `pipelineColourspace('cmyk')`, libvips loads the CMYK TIFF, converts it
to **sRGB** for its working pipeline, and converts back on write — while still
emitting a perfectly plausible `transform=0` file:

| Variant | mean abs err | max | corner (want `32,96,160,64`) | bytes |
|---|---|---|---|---|
| `toColourspace` alone | **32.327** | 213 | `0,84,169,92` ✗ | 1,521 |
| `pipelineColourspace` + `toColourspace` | **0.062** | 3 | `32,96,160,64` ✓ | 642 |

Neither embeds an ICC profile and their marker structure is identical, so the
2.4× size gap is pixel data: the naive variant simply encodes a wrong image. The
failure is quiet — a mean of 32 reads as "CMYK is lossy" and invites loosening
the threshold, which would bake libvips's sRGB round-trip into the reference and
leave a fixture that cannot tell a regression from its own noise. **If a
regenerated `synth-cmyk-t0-baseline.jpg` is ~1,521 bytes, it is wrong.**

### Adobe APP14 sample checks

Run `npm test -- test/jpeg-real.test.ts -t "real CMYK"` from the repository
root. [The test](../../jpeg-real.test.ts) compares `decodeJpeg` output
with all 9,028 interleaved C, M, Y, K bytes in the headerless source.
The first pixel must match `[32, 96, 160, 64]` exactly on both paths.

The [PDF/A comparison](../../../docs/superpowers/notes/2026-12-31-pdfa-colour.md#compare-cmyk-images)
uses the same two JPEGs. It measures the RGB samples before and after
conversion, including the extra JPEG encoding step.

| Comparison | Measured mean absolute error | Measured maximum | Test limits |
|---|---:|---:|---|
| Plain CMYK (transform 0) against source | 0.062 | 3 | Mean < 0.5 and maximum ≤ 6 |
| YCCK (transform 2) against source | 0.680 | 8 | Mean < 1.5 and maximum ≤ 16 |
| Plain CMYK against YCCK | 0.698 | 7 | Mean < 1.5 |

YCCK incurs an extra lossy colour conversion. These checks cover
[JPEG sample decoding](../../../docs/superpowers/notes/2026-12-17-scanned-images-and-embedded-fonts.md#adobe-cmyk-and-ycck).
PDF colour mapping and rendering happen later.

---

## Licence

`LICENSE-IJG.txt` is upstream's `README.ijg`, **verbatim and unaltered** —
IJG licence condition (1) requires it be included with its copyright and
no-warranty notice unmodified. Do not edit it. Notes belong in this file instead.

The `synth-*` source images were authored here. The grayscale and RGB
files use mozjpeg. The CMYK and YCCK files use the tools listed above.

These fixtures are not redistributed to npm consumers: `package.json` declares
`files: ["dist"]`, so `test/` never enters the published tarball.

## Coverage

| Config | Fixture |
|---|---|
| RGB 4:2:0 baseline | `testorig.jpg`, `testimgint.jpg` |
| RGB 4:2:0 arithmetic (SOF9 + DAC) | `testimgari.jpg` |
| Grayscale baseline (1 component) | `synth-gray-baseline.jpg` |
| RGB 4:4:4 baseline (no subsampling) | `synth-rgb444-baseline.jpg` |
| **CMYK / Adobe APP14, transform=0** | `synth-cmyk-t0-baseline.jpg` |
| **CMYK / Adobe APP14, transform=2 (YCCK)** | `synth-cmyk-ycck-baseline.jpg` |
| **RGB 4:2:0 progressive (SOF2)** | `testorig-prog.jpg` |

### Check the arithmetic pair

`testimgari.jpg` exposed the reversed DC conditioning limits in
`parseDAC` (`hof`). Its explicit default byte `0x10` means L = 0 in the
low nibble and U = 1 in the high nibble. The earlier builders made the
same mistake as the parser. The [direct DAC test](../../jpeg.test.ts)
now checks the byte order independently of the arithmetic image test.

For this fixture, the complete DAC segment is
`FF CC 00 0A 00 10 10 05 01 10 11 05`. Both DC tables specify `0x10`
and both AC tables specify Kx = 5. [Omitting the segment in memory](../../../docs/superpowers/notes/2026-12-17-scanned-images-and-embedded-fonts.md#compare-explicit-and-implicit-dac-defaults)
gives the same result as these explicit defaults. Compare all 101,469
RGB bytes to `testimgint.jpg` for equality. Use the error limits above
for comparison to the uncompressed `testorig.ppm`. The [README example](../../../README.md#compare-arithmetic-and-baseline-jpegs)
also checks the saved PDF at the original pixel dimensions.

### Check non-default conditioning

For `ddl`, the [six-block input](../../../docs/superpowers/notes/2026-12-17-scanned-images-and-embedded-fonts.md#arithmetic-jpeg-conditioning)
uses `0x31` (L = 1, U = 3) and two DC differences of +8. Exchanging the
nibbles in the encoded marker changes 63 decoded samples in the sixth
block. This generated input complements the default limits in
`testimgari.jpg`. Keep it free of restart markers. [Compare the two
ramps and the restart controls](../../../docs/superpowers/notes/2026-12-17-scanned-images-and-embedded-fonts.md#separate-dc-and-ac-conditioning)
for sensitivity to the AC threshold (`ulfh`) and to DC context resets.

The CMYK pair guards against changes to the Adobe inversion and YCCK
conversion. Disabling inversion in `cmyk()` changed the corner from
`[32, 96, 160, 64]` to `[223, 159, 95, 191]` and failed the assertions.

## Generated — independent lossless and hierarchical references (`ka3t`)

**Encoder and reference decoder:** Thomas Richter's complete JPEG implementation,
release **1.70**, unmodified commit
[`c719010a26ce0c666e98b2acf924ad5fc24b4f5d`](https://github.com/thorfdbg/libjpeg/tree/c719010a26ce0c666e98b2acf924ad5fc24b4f5d).
This is a different implementation from IJG/libjpeg-turbo. The same executable
encoded each stream and independently decoded it to the adjacent `.decoded.pgm`
or `.decoded.ppm`. Our JPEG implementation and test JPEG builders did neither.

**Why this revision:** upstream `702114c8130ae818ccd2354cc03e879dac69e579`
failed predictive encoding with `DQT marker missing, no quantization table
defined`, even with `-q 100`, and returned exit status zero. The selected revision
precedes the 2025-08-15 quantization-table selection change. The generator checks
the codec's diagnostic output, nonempty artifacts and decoded samples, so this
failure cannot silently produce an empty or stale fixture.

### Source samples and licenses

`reference-gray.pgm` and `reference-rgb.ppm` are **our authored 37×29 P5/P6
sources**, maxval 255; `reference-edge.pgm` is the same gray pattern at **38×30**.
They contain deterministic ramps, discontinuities and alternating high-frequency
samples. RGB channels use different formulas, so channel swaps cannot agree with
the source. The formulas are committed in
[`scripts/gen-jpeg-reference-fixtures.ts`](../../../scripts/gen-jpeg-reference-fixtures.ts).
The samples, their compressed streams and reference pixel outputs are repository
test assets under the project's **MIT license**. No third-party source image,
codec source, library or executable is vendored in this set.

The external tool offers **GPLv3-or-later** or the **ITU Software License Annex A
Option 2**; see its pinned
[source license notice](https://github.com/thorfdbg/libjpeg/blob/c719010a26ce0c666e98b2acf924ad5fc24b4f5d/interface/types.hpp),
[GPL text](https://github.com/thorfdbg/libjpeg/blob/c719010a26ce0c666e98b2acf924ad5fc24b4f5d/README.license.gpl)
and [ITU text](https://github.com/thorfdbg/libjpeg/blob/c719010a26ce0c666e98b2acf924ad5fc24b4f5d/README.license.itu).
It is an authoring tool only, not a project dependency or npm package payload.

### Files and mode checks

For `ac6`, use the final dimensions below when [checking the saved RGB
replacement](../../../docs/superpowers/notes/2026-12-16-redaction-coverage.md#arithmetic-lossless-and-hierarchical-jpegs).
Compare `hier-noexp`, `hier-exp` and `hier-exp-edge` to [check dimensions
after embedding](../../../docs/superpowers/notes/2026-12-17-scanned-images-and-embedded-fonts.md#compare-reference-and-final-jpeg-dimensions).
The reference decodes also distinguish rounding differences from errors
introduced during a partial edit.

All names below start with `reference-`. Every encoded stream has an adjacent
`<name>.decoded.pgm` (or `.ppm` for RGB). Full **SHA-256 hashes** for the encoded
stream, source and reference decode, the codec binary hash, exact command-line
arguments and per-file geometry are in [`reference-manifest.json`](reference-manifest.json).

| JPEG basename | Dimensions | Frames / EXP | Source versus external decode | Our decode versus external decode |
|---|---|---|---|---|
| `lossless-gray` | 37×29 | SOF3 | exact | exact |
| `lossless-rgb` | 37×29 | SOF3, three components | exact | exact |
| `hier-noexp` | 37×29 | SOF1 + SOF7, EXP `00` | exact | max 1; 31 / 1,073 samples differ |
| `hier-exp` | 37×29 | SOF1 19×15 + SOF7, EXP `11` | exact | max 1; 7 / 1,073 differ |
| `hier-dct` | 37×29 | SOF1 19×15 + SOF5, EXP `11` | lossy, max 38 | max 1; 49 / 1,073 differ |
| `hier-prog` | 37×29 | SOF2 19×15 + SOF6, EXP `11` | lossy, max 38 | max 1; 49 / 1,073 differ |
| `hier-arith` | 37×29 | SOF9 19×15 + SOF13, EXP `11` | lossy, max 38 | max 1; 49 / 1,073 differ |
| `hier-arith-prog` | 37×29 | SOF10 19×15 + SOF14, EXP `11` | lossy, max 38 | max 1; 49 / 1,073 differ |
| `hier-exp-edge` | 38×30 | SOF1 19×15 + SOF7, EXP `11` | exact | max 1; 5 / 1,140 differ |
| `hier-lossless-exp` | 37×29 | SOF3 19×15 + SOF7, EXP `11` | max 1, as explained below | **exact** |

Tests inspect the actual marker framing: SOF3 for the single-frame sources, and
DHP, EXP and the required differential SOF for every hierarchy. The two odd
dimensions require a cropped expansion; the even 38×30 output also interpolates
its final row and column, where the reference must replicate the true 19×15
image edge rather than use padded IDCT samples.

**The all-predictive hierarchy is not an exact source round-trip in this external
codec.** At some interpolated positions its decode is one below the authored
source, despite SOF3/SOF7 coding. That behavior is frozen, recorded as
`sourceMaxError: 1`, and checked separately. Our assertion against its **decoded
reference is exact at every sample**, with no IDCT tolerance. The single-frame
SOF3 gray and RGB streams compare exactly against both original and decoded
samples. DCT hierarchies allow only one sample level against the **external
decode**; the source image's lossy error does not justify a wider threshold.

### Reproduction

Built with Visual Studio 2022, MSVC **14.44.35207**, the repository's original
`vs15.0/jpeg/jpeg.sln`, Release / Win32, overriding its old toolset with `v143` and
the installed Windows 10 SDK. No source modifications were made.

```powershell
$pin = 'c719010a26ce0c666e98b2acf924ad5fc24b4f5d'
Invoke-WebRequest "https://codeload.github.com/thorfdbg/libjpeg/zip/$pin" -OutFile source.zip
Expand-Archive -LiteralPath source.zip -DestinationPath . -Force
$codecDir = Join-Path (Get-Location) "libjpeg-$pin"
& 'C:/Program Files/Microsoft Visual Studio/2022/Enterprise/MSBuild/Current/Bin/MSBuild.exe' `
  (Join-Path $codecDir 'vs15.0/jpeg/jpeg.sln') /t:jpeg /p:Configuration=Release `
  /p:Platform=Win32 /p:PlatformToolset=v143 /p:WindowsTargetPlatformVersion=10.0 /m
# Run from this project's root:
npx tsx scripts/gen-jpeg-reference-fixtures.ts (Join-Path $codecDir 'vs15.0/jpeg/Release/jpeg.exe')
```

The generator writes all three sources and ten streams/reference decodes. It uses
`-p -c -h` for single-frame predictive coding, `-q 73 -c -h -y 0` for a same-size
DCT/predictive hierarchy, `-y 1` for a reduced DCT base plus predictive residual,
and `-y 2` for a DCT pyramid. `-v` selects progressive DCT and `-a` arithmetic
coding; arithmetic cases omit `-h`. The all-predictive pyramid uses
`-p -c -h -y 2`. Decoding is simply `jpeg input.jpg output.pgm` / `output.ppm`.
The manifest records every argument without abbreviations. `npm test` runs none
of these commands and requires no external programs.

### Defects found and mutation evidence

These fixtures found real defects (`ka3t.1`): differential DC coefficients were
accumulated rather than coded directly in all four DCT paths; base samples were
clipped before refinement; EXP lost fractional precision and used padded edges;
and precision-width modular composition could wrap white to black. Before the
fix, the first three hierarchy probes differed by maxima of 15, 255 and 12.
The decoder now retains fractional samples and unclipped references, expands
actual image extents, adds signed residuals and clamps only final output.

Each mutation was applied alone to production code and restored immediately:

| Mutation | Failing independent cases, of 10 |
|---|---:|
| EXP odd samples use the preceding sample (nearest neighbor) | 7 |
| Omit residual addition | 8 |
| Expand padded DCT planes instead of actual image extents | 1 (`hier-exp-edge`) |
| Clamp the base before residual composition | 5 |
| Restore accumulating Huffman differential DC | 2 |
| Restore accumulating arithmetic differential DC | 2 |
| Round hierarchical DCT planes to integers before EXP | 1 (`hier-lossless-exp` also protects expansion precision) |

Two additional mutations restored the old DC prediction in each synthetic
encoder helper; each failed its two varying-block-mean cases. A complete second
generation with the same executable reproduced every artifact hash and the
manifest byte-for-byte.
The synthetic hierarchy builder also retains quarter-sample predictions before
forming its residuals; a separate exact-source regression failed before that
helper correction.

The set uses one independent implementation, 8-bit samples, two-frame 1×1-sampled
hierarchies and expansion in both axes (or neither). It is not a conformance
corpus for every JPEG precision, sampling arrangement, restart mode or
multi-level progression. Existing synthetic tests retain that broader branch
coverage, including the four new cases with deliberately varying residual block
means so incorrect fixture-builder DC prediction cannot remain invisible.
