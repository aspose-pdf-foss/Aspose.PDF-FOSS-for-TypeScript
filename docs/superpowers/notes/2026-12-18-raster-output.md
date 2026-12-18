# Raster output and TIFF import verification

For text, shading, overprint and the original gray and bilevel modes, see
[page rendering checks](2026-12-18-page-rendering.md).

Epic `vk5h` covers the default PNG contract, four additional page encoders,
multi-page TIFF, frame import and raw Group 4 output. The current
[format table](../../../README.md#choose-a-raster-output-format) also covers
[WebP](../../../README.md#import-animation-frames-and-export-webp).
Check the [raster backend](2026-12-17-image-placement-and-raster-tools.md)
separately when replacing the software renderer.

## Compare page encodings

Use a coloured page with different top and bottom edges, an odd pixel width
and some unpainted area. Include solid red to distinguish Rec. 601 gray
(76) from a simple channel average. Check decoded pixels as well as file
signatures. A valid header alone cannot reveal an inverted row or a lost
alpha channel.

| Issue | What to verify | Source and tests |
|---|---|---|
| `vk5h.1` | Compare implicit and explicit PNG with the recorded digest. Check the runtime list and rejection of an unknown format. | [Dispatch](../../../src/raster.ts), [format tests](../../../test/raster-format.test.ts) |
| `vk5h.2` | Decode the baseline JPEG and compare dimensions and approximate colours. Compare quality 10 with 95. Reject a transparent background and bilevel mode. | [JPEG encoder](../../../src/jpegencode.ts), [JPEG tests](../../../test/raster-jpeg.test.ts), [mode tests](../../../test/raster-mode.test.ts) |
| `vk5h.3` | Compare original samples with decoded strips. Check unassociated alpha, byte count and row boundaries. Include differently sized frames in one file. | [TIFF encoder](../../../src/tiffencode.ts), [TIFF tests](../../../test/raster-tiff.test.ts) |
| `vk5h.5` | Check bottom-up BGR and four-byte row alignment in BMP. In GIF, verify the palette at and above 256 distinct RGB colours. Inspect the GIF LZW stream with the independent test decoder. | [BMP tests](../../../test/raster-bmp.test.ts), [GIF tests](../../../test/raster-gif.test.ts), [quantizer](../../../src/quantize.ts), [test decoder](../../../test/helpers/decode-gif.ts) |

## Follow the TIFF frames

Run [`faxPages`](../../../README.md#export-selected-pages-to-one-tiff) on
three pages of widths 21, 33 and 45 points and height 50 points. At scale
2, expect 42 × 100 and 90 × 100 pixels. Importing frame 1 at 144 DPI gives
one 45 × 50 point page. The exported TIFF has no resolution tags, so the
metadata fallback alone would give a 90 × 100 point page.

| Issue | What to verify | Source and tests |
|---|---|---|
| `vk5h.4` | One-based `pages: [3, 1, 3]` selects pages 1 and 3. Check one file with two linked directories and only one copy of each frame. Reject empty and out-of-bounds selections. | [Page ranges](../../../src/pagerange.ts), [document TIFF tests](../../../test/document-totiff.test.ts) |
| `vk5h.6` | Import zero-based frames. Inspect the page list before saving, then reopen the PDF. For a corrupt frame check the original index in `skipped`. Fail when no chosen frame decodes. | [Page import](../../../src/imagepages.ts), [import tests](../../../test/document-addimagepages.test.ts), [density checks](../../../test/tiff-geometry.test.ts) |
| `vk5h.7` | Use the [nine-pixel row](../../../README.md#encode-raw-raster-samples). Check the first and ninth pixels are black, ignore padding and restart each row at a byte boundary. Decode raw T.6 separately from the TIFF container. | [CCITT encoder](../../../src/ccittencode.ts), [Group 4 tests](../../../test/ccitt-encode.test.ts), [compression tests](../../../test/tiff-compression-output.test.ts) |
| `vk5h.8` | Walk all three directories of the [big-endian utif2 file](../../../test/fixtures/tiff/PROVENANCE.md). Expect 40 × 24, 24 × 40 and 33 × 17 pixels and compare each frame against libvips. | [TIFF reader](../../../src/tiff.ts), [external input tests](../../../test/tiff-real.test.ts) |

The utif2 file exercises uncompressed big-endian directory links. The
library writer produces little-endian output. Use both directions to catch
byte-order errors. For compressed output, check the actual compression tags
and pixels, including rows on both sides of a strip boundary. The optional
Java ImageIO check covers LZW, PackBits and one-dimensional Group 3.

## Run the checks

```sh
npm test -- test/raster-format.test.ts test/raster-jpeg.test.ts test/raster-tiff.test.ts test/raster-bmp.test.ts test/raster-gif.test.ts test/raster-mode.test.ts
npm test -- test/document-totiff.test.ts test/document-addimagepages.test.ts test/ccitt-encode.test.ts test/tiff-real.test.ts test/tiff-compression-output.test.ts
```

With JDK 11 or later, run the independent decoder check in PowerShell.

```powershell
$env:TIFF_JAVA_ORACLE = '1'
npm test -- test/tiff-compression-output.test.ts
```
