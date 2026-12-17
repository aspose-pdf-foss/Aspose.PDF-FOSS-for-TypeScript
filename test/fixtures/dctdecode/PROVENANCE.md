# JPEG colour reconstruction

The JPEGs and RGBA8 `.pixels` files are unmodified copies from
[Aspose.PDF-FOSS-for-Cpp at db3c09f3](https://github.com/aspose-pdf-foss/Aspose.PDF-FOSS-for-Cpp/tree/db3c09f3f4226369d2d5bf5f355a50a4e17b4402/tests/fixtures/dctdecode)
under the included [MIT license](LICENSE). Upstream `generate_fixtures_ext.py`
creates all five 37 × 29 images. The 8-bit SOF1 file is a baseline JPEG
with its frame marker changed to SOF1. The 12-bit colour image has smooth
gradients and 4:2:0 chroma.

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
