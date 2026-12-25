# JPEG colour reconstruction and lossless decoding

The JPEGs and RGBA8 `.pixels` files are unmodified copies from
[Aspose.PDF-FOSS-for-Cpp at db3c09f3](https://github.com/aspose-pdf-foss/Aspose.PDF-FOSS-for-Cpp/tree/db3c09f3f4226369d2d5bf5f355a50a4e17b4402/tests/fixtures/dctdecode)
under the included [MIT license](LICENSE). Upstream `generate_fixtures_ext.py`
creates all fourteen 37 × 29 images.

## DCT colour reconstruction

The 8-bit SOF1 file is a baseline JPEG
with its frame marker changed to SOF1. The 12-bit colour image has smooth
gradients and 4:2:0 chroma. The [partial redaction example](../../../README.md#redact-part-of-a-12-bit-jpeg)
uses `ext_sof1_12bit_gray.jpg` as its input. See [the saved image checks](../../../docs/superpowers/notes/2026-12-16-redaction-coverage.md#partial-redaction-of-a-12-bit-jpeg)
for the separately generated constant-gray fixture and expected samples.

Run `npm test -- test/jpeg-chroma.test.ts`. The decoder and a PDF page
rendered at native resolution must each meet the thresholds in
[the upstream test](https://github.com/aspose-pdf-foss/Aspose.PDF-FOSS-for-Cpp/blob/db3c09f3f4226369d2d5bf5f355a50a4e17b4402/tests/dct_ext_smoke_test.cpp).
RGB PSNR uses all three channels, excludes alpha and has a peak of 255.
Grayscale samples repeat across the three channels.

| File stem | Reference | Minimum dB | Whole sample dB | Centred dB |
| --- | --- | ---: | ---: | ---: |
| `ext_progressive_odd` | Pillow JPEG decode | 40 | 23.83 | 57.39 |
| `ext_sof1_8bit` | Pillow decode before marker change | 40 | 23.83 | 57.39 |
| `ext_sof1_12bit_ycc420` | Original RGB scaled to 8 bits | 35 | 38.05 | 46.31 |
| `ext_sof1_12bit_gray` | Original gray scaled to 8 bits | 40 | 55.17 | 55.17 |
| `ext_rgb_adobe` | `djpeg` decode of `cjpeg -rgb` output | 40 | 66.05 | 66.05 |

### Partial redaction across a pixel

For `1hw`, run the [12-bit example](../../../README.md#redact-part-of-a-12-bit-jpeg)
once per SOF1 file below. Each placement measures 370 × 290 points.
The redaction covers 185 points from the left edge, or 18½ source
columns. On 25 December 2026 both full saves reopened as 37 × 29
DeviceRGB images with 8-bit components and Flate compression.

| JPEG | Last covered pixel (18, 0) | First clear pixel (19, 0) | Bottom right (36, 28) |
|---|---|---|---|
| [Grayscale](ext_sof1_12bit_gray.jpg) | 0, 0, 0 | 137, 137, 137 | 149, 149, 149 |
| [YCbCr 4:2:0](ext_sof1_12bit_ycc420.jpg) | 0, 0, 0 | 231, 220, 131 | 205, 72, 91 |

Across each image all 551 covered pixels were black. All 522 remaining
pixels matched the library's original JPEG decode, repeating gray into
three channels where needed. This comparison checks the edit. The
independent source comparisons above check decoder accuracy.

## Component comparison

After dequantization and inverse DCT, the 8-bit SOF1 and progressive
streams agree on every active Y (37 × 29), Cb and Cr (19 × 15) sample.
At output pixel (36, 28), repeating whole samples gives YCbCr
(183, 87, 104). Centred sampling gives (183, 86.0625, 109.8125).
Rounding each interpolated component once before RGB conversion gives
the last column above. Carrying fractions through RGB conversion scored
52.41 dB on the same pair.

The small plane tests use a 2 × 2 component with 255 in the unused
block padding. They expose the interleaved samples with colour transform
zero, checking alignment, edge extension and rounding independently.

## Lossless Huffman JPEG

Run `npm test -- test/jpeg-lossless.test.ts`. Upstream `encode_sof3`
writes the streams and `rgba_from_planes` converts the source samples
to the expected opaque RGBA8 bytes. These nine cases require an exact
match for decoded samples and native page rendering.

| File stem | Input and expected result |
| --- | --- |
| `ext_sof3_psv1` through `ext_sof3_psv7` | One 8-bit grayscale image coded with each predictor. All seven reproduce the same samples. |
| `ext_sof3_16bit_pt3` | Predictor 6 on 16-bit gray. Clear the low three bits of each original sample, then round the restored value times 255 divided by 65535. |
| `ext_sof3_rgb_restart` | Predictor 4 on 8-bit RGB. The frame uses R, G and B component IDs and has no Adobe marker. Restart every 185 MCUs (five rows). |

Before fdcy.5, the first RGB mismatch was at (1, 5) in all three
component planes. The decoder reset only the first sample, so it used
the preceding row too soon. The exact comparison found 2,573 different
channel bytes. After the fix all three planes match before conversion.

The independent four-column test uses six MCUs per interval. Its first
restart is at (2, 1) and the next at (0, 3). The packed differences
exercise left prediction on a partial row and the return to predictor 2
on the following row. The generated RGB tests also cross the RST7 to
RST0 boundary.
