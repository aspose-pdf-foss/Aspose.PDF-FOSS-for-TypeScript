# JPEG 2000 acceptance verification (u2lw)

On 16 December 2026 the public PDF image APIs at `b4be2265` passed all
28 cases from the [C++ extension suite](https://github.com/aspose-pdf-foss/Aspose.PDF-FOSS-for-Cpp/blob/db3c09f3f4226369d2d5bf5f355a50a4e17b4402/tests/jpx_ext_smoke_test.cpp).
The local streams matched the pinned upstream inputs byte for byte.
The comparison used each upstream OpenJPEG reference independently.
The [fixture notes](../../../test/fixtures/jpx/PROVENANCE.md) document
which identical references share a file in this repository.

The final run on `main` at `7771c707` repeated all 28 comparisons with
the same results. All ten child issues and epic `u2lw` closed on
16 December 2026. See the [JPEG 2000 guide](../../../README.md#jpeg-2000-decoding)
for extraction, rendering and recovery examples.

## Check the original decoder

Issue `kec` introduced [JPEG 2000 decoding](../specs/2026-07-14-jpx-jpeg2000-decode-design.md).
The following checks use the [original fixtures](../../../test/helpers/jpx-fixtures.ts)
independently of the 28 extension cases below.

1. Use [the PDF wrapper](../../../test/jpx-render.test.ts) with
   `lossless_gray_j2k`, then `jp2box_j2k`. Both contain the 16 × 16
   grayscale ramp. Through `page.Images[0]` check that `Decode()` and
   `DecodeJpx().data` agree byte for byte. Expect 256 bytes with a value
   of 136 at offset 136. Check the [centre pixel example](../../../README.md#jpeg-2000-decoding)
   and confirm the rendered page gets brighter from left to right.
2. Compare [the lossless cases](../../../test/jpx.test.ts) exactly.
   The lossy RGB fixture allows a maximum absolute error of three
   levels per sample. Verify the layer count of the multi-layer cases
   before comparing their output.
3. Keep the decoded colour bytes separate from alpha and PDF masks.
   Compare [composition](../../../test/jpx-composition.test.ts) and
   [recovery](../../../test/jpx-recovery.test.ts) independently.
   The [JPEG optimizer](2026-12-19-image-optimization.md#check-what-stayed-in-the-pdf)
   skips these streams even when strict decoding succeeds.

## Compare encoded bytes and decoded samples

Wrap each [original stream](../../../test/helpers/jpx-fixtures.ts) with
`buildSingleImagePdfWithCm` from [the image helper](../../../test/helpers/build-image-pdf.ts).
Use width and height 16, 8 bits, `JPXDecode`, `DeviceGray` or `DeviceRGB`,
`cm: '16 0 0 16 0 0'` and `mediaBox: '0 0 16 16'`. Run
[inspectJpx](../../../README.md#jpeg-2000-decoding) and compare every
`Decode()` byte against the corresponding `*_rgb.data` reference.

| Stream | `RawData.length` | Colour bytes | Different samples | Largest absolute error |
|---|---:|---:|---:|---:|
| `lossless_gray_j2k` | 164 | 256 | 0 | 0 |
| `jp2box_j2k` | 249 | 256 | 0 | 0 |
| `rpcl_j2k` | 369 | 768 | 0 | 0 |
| `lossy_rgb_j2k` | 332 | 768 | 257 | 2 |

These are observed differences. Keep the lossy test tolerance of three.
At (8, 8) all four PNG exports and scale-1 page renders read
`[136, 136, 136, 255]`. Checking only that pixel misses every difference.
For each stream repeat with Flate wrapping the bytes and
`/Filter [/FlateDecode /JPXDecode]`, then separately omit the PDF
colour space and precision entries. Decoded samples stay the same.

For a dimension check, set the PDF width and height to 8 while leaving
the 16 × 16 stream intact. The dictionary getters read 8. The decoder
and PNG still yield 16 × 16. On the grayscale ramp call
`page.Redact([[0, 0, 8, 16]], { color: [1, 1, 1] })` and fully save.
The reopened replacement has 768 RGB bytes. Each row has eight black
pixels followed by levels 136 through 255 in steps of 17. The white
page marker covers the cleared pixels. Inspect the replacement bytes
independently of the rendered marker.

## Verify three quality layers

For `pol`, use the [two committed codestreams](../../../test/fixtures/jpx/PROVENANCE.md#three-quality-layers)
from `db45c700`. The [offline transcoder](../../../scripts/jpx-relayer.mjs)
landed in `892fbb05`. Regeneration is unnecessary for these checks.

1. Read each stream's COD marker with `parseCodestream` from
   [jpx.ts](../../../src/jpx.ts). Require `cod.layers === 3` independently
   of the pixel comparison.
2. Wrap each stream using `buildSingleImagePdfWithCm` as in the
   [render test](../../../test/jpx-render.test.ts). Set `width` and
   `height` to 16, `bits` to 8, `filter` to `'JPXDecode'` and `raw` to
   the stream. Choose `'DeviceGray'` or `'DeviceRGB'` to match the input.
3. Open the PDF and compare `Pages[0].Images[0].Decode()` and
   `DecodeJpx().data` with the corresponding reference. On 2026-12-21
   both APIs matched all 256 grayscale bytes and all 768 RGB bytes.
   The hashes in the fixture table were computed from the committed
   codestreams. This check did not rerun the OpenJPEG generator.

```sh
npm test -- test/jpx.test.ts test/jpx-relayer.test.ts test/jpx-render.test.ts
```

### Compare layer counts through PDF and PNG

Use the [16 × 16 PDF wrapper](#compare-encoded-bytes-and-decoded-samples)
with one `JPXDecode` filter and no mask. For two and five layers call
`relayer(lossless_gray_j2k, n)` in memory on the original one-layer
stream each time. Use the committed arrays for the three-layer LRCP
cases. To compare progression orders also run `relayer(rpcl_j2k, 3)`
and compare its decoded samples with `rpcl_rgb.data`.
Read `parseCodestream(raw).cod.layers` before embedding.

Save with `{ incremental: false }` and reopen. All six `RawData`
arrays matched their input codestreams byte for byte. Compare
`Decode()` and `DecodeJpx().data` with `lossless_gray_rgb.data`,
`multilayer_rgb_rgb.data` or `rpcl_rgb.data` as appropriate.
Then decode both `image.Save().bytes`
and `page.ToImage()` with [the PNG helper](../../../test/helpers/decode-png.ts).
For each coordinate compare `at(x, y)` with the reference RGB triple
and alpha 255. Repeat gray across the three colour channels.

| Input | Layers | J2K bytes | Decoded colour bytes | Different pixels in export / render |
|---|---:|---:|---:|---:|
| `lossless_gray_j2k` | 1 | 164 | 256 | 0 / 0 |
| Re-layered gray | 2 | 175 | 256 | 0 / 0 |
| `multilayer_gray_j2k` | 3 | 181 | 256 | 0 / 0 |
| Re-layered gray | 5 | 193 | 256 | 0 / 0 |
| `multilayer_rgb_j2k` (LRCP) | 3 | 438 | 768 | 0 / 0 |
| Re-layered RGB (RPCL) | 3 | 438 | 768 | 0 / 0 |

Both sample APIs matched the complete references on 2026-12-29.
Every PNG was opaque RGB, including the grayscale exports. The
[centre sample](../../../README.md#check-jpeg-2000-quality-layers)
alone would miss errors elsewhere. The COD count is also essential
because replacing the three-layer ramp with the one-layer ramp
preserves every pixel.

The two three-layer RGB streams have different bytes despite their
equal lengths. Check `cod.progression` separately, 0 for LRCP and 2
for RPCL. Use small layer counts in the offline script. It accepts
65,536, writes a zero count in the two-byte COD field and produces
a stream that `parseCodestream` rejects (`jzh0`).

## Pixel results

| Cases | Required | Observed |
|---|---|---|
| 23 exact cases | Every RGBA byte | All matched |
| `ext_offsets_97` | ≥60 dB | 75.72 dB |
| `ext_cblk_all_97` | ≥60 dB | 81.46 dB |
| `ext_comp_overrides` | ≥60 dB | 77.06 dB |
| `ext_roi_97` | ≥60 dB | Exact |
| `ext_truncated` with recovery | ≥22 dB | 25.27 dB |

Each image was embedded in a PDF as a 61×47 `JPXDecode` XObject.
The comparison repeated gray samples across RGB, checked the opaque
fourth byte in the colour reference, and calculated PSNR over 8,601 RGB
samples. All 2,867 separate `ext_rgba_cdef.alpha` values matched.

On all 27 complete streams, strict `DecodeJpx()` and
`DecodeJpx({ recover: true })` returned identical results without a
recovery marker. `Decode()` matched their colour bytes. Saved PNGs
matched the decoded samples and enabled opacity. All 28 original streams
remained unchanged.

For the cut stream, `Decode()`, `DecodeJpx()` and explicit
`recover: false` raised `PdfParseError`. The [documented recovery
option](../../../README.md#recover-a-truncated-jpeg-2000-image) retained
23 of 27 packets and reported `truncated-body`. The isolated prefix
sweep passed its five-second deadline.

## Page checks

[The page composition tests](../../../test/jpx-composition.test.ts) cover embedded opacity, premultiplied
colour, explicit soft masks, stencil masks and colour keys. The transform
test checks a 90° rotation, translation and twofold scaling along one axis
against independently weighted colour and alpha samples on a blue page.
It checks the margins too, with a tolerance of one channel level.

## Reproduce the local checks

From the repository root with development dependencies installed, run

```sh
npm test -- test/jpx test/mask-render.test.ts test/limits-codecs.test.ts
npm run typecheck
npm test
```

The focused run passed 204 tests in 19 files. On `main` at `7771c707`,
typechecking passed and the full suite passed 29,673 tests across 1,292
files with 17 skipped. The local tests use committed fixtures. The separate
upstream comparison used each original `.pixels` file from the pinned
checkout, including duplicates omitted from the local fixture directory.
