# Colour and raster verification

See [document colour conversion](2026-12-18-document-colour-conversion.md)
for RGB and CMYK targets, skipped inline images and destination profiles.
For grayscale, [compare source colour state](2026-12-18-document-colour-conversion.md#check-source-colour-state)
across streams and [check the order of rasterization](2026-12-30-hidden-data.md#rasterization-and-colour-conversion).

For page encoders, bilevel samples and multi-frame TIFF files, see
[raster output verification](2026-12-18-raster-output.md).

Epic `10u9` covers grayscale conversion, BMP and TIFF input, image edits
and mask rendering. See [grayscale conversion](../../../README.md#convert-a-pdf-to-grayscale),
[image insertion](../../../README.md#insert-images) and [resource editing](../../../README.md#replace-or-remove-an-image-resource).
For one draw in a reused form, follow the [placement checks](2026-12-17-image-placement-and-raster-tools.md).

| Issue | Design or source | Regression check |
|---|---|---|
| `10u9.1` | [Grayscale conversion](../specs/2026-08-20-grayscale-conversion-design.md) · [Plan](../plans/2026-08-20-grayscale-conversion.md) | [Document passes](../../../test/grayscale-convert.test.ts), [appearance](../../../test/grayscale-render.test.ts) and [skip reasons](../../../test/color-skips.test.ts) |
| `10u9.2` | [BMP input](../specs/2026-08-21-bmp-decode-design.md) · [Plan](../plans/2026-08-21-bmp-decode.md) | [Strides, palettes, RLE, bitfields](../../../test/bmp.test.ts) and [embedding](../../../test/bmp-embed.test.ts) |
| `10u9.3` | [TIFF input](../specs/2026-08-21-tiff-decode-design.md) · [Plan](../plans/2026-08-21-tiff-decode.md) | [Strips, tiles, predictors and compression](../../../test/tiff.test.ts) and [frame selection](../../../test/tiff-embed.test.ts) |
| `10u9.4` | [Image replacement and removal](../specs/2026-08-21-image-replace-remove-design.md) · [Plan](../plans/2026-08-21-image-replace-remove.md) | [Resource aliases, shared forms, masks and pruning](../../../test/image-edit.test.ts) |
| `10u9.5` | [Mesh conversion](../../../src/colormesh.ts) | [Types 4–7](../../../test/graymesh.test.ts) without a function. Compare flags and coordinate bits as well as vertex colours. |
| `10u9.6` | [JPEG coefficients](../specs/2026-08-24-coefficient-domain-jpeg-greying-design.md) · [Plan](../plans/2026-08-24-coefficient-domain-jpeg-greying.md) | [Luma, quantization and padding](../../../test/jpeg-transcode.test.ts) against [JPEG fixtures](../../../test/fixtures/jpeg/PROVENANCE.md) |
| `10u9.7` | [Colour keys](../../../src/colorkey.ts) | [Image conversion](../../../test/grayimage.test.ts). Preserve indexed keys and turn sample keys into stencils. |
| `10u9.8` | [GDI+ fixture provenance](../../../test/fixtures/bmp/PROVENANCE.md) | [BMP comparisons](../../../test/bmp-real.test.ts) include partial palettes and undeclared alpha. |
| `10u9.9` | [libtiff and utif2 provenance](../../../test/fixtures/tiff/PROVENANCE.md) | [TIFF comparisons](../../../test/tiff-real.test.ts) cover tiled Group 4, RGB JPEG and big-endian data. |
| `10u9.10` | [Inline addressing](../../../src/inlineimage.ts) | [Remove one operator](../../../test/inline-image.test.ts) and retry a stale address. |
| `10u9.11` | [Module inventory](../../../CLAUDE.md#conventions--patterns) | Follow the current `color*.ts` modules and `ColorConvertReport`. [Identity tests](../../../test/grayscale-identity.test.ts) protect the original gray path. |
| `10u9.12` | [Shared RGBA decoder](../../../src/imagergba.ts) | [Render keys, stencils, inversion and soft-mask priority](../../../test/mask-render.test.ts). Compare an existing stencil with a newly generated one. |

## Run the regression tests

```sh
npm test -- test/grayscale-core.test.ts test/grayscale-convert.test.ts test/grayscale-render.test.ts test/grayscale-identity.test.ts test/grayimage.test.ts test/graymesh.test.ts test/grayops.test.ts test/grayshading.test.ts test/jpeg-transcode.test.ts test/jpeg-real.test.ts test/mask-render.test.ts test/color-skips.test.ts test/color-target-convert.test.ts test/colorsep.test.ts test/bmp.test.ts test/bmp-real.test.ts test/bmp-embed.test.ts test/tiff.test.ts test/tiff-real.test.ts test/tiff-embed.test.ts test/image-edit.test.ts test/inline-image.test.ts test/inline-image-render.test.ts test/image-placement-edit.test.ts
```

On 17 December 2026 the above tests, the [Markdown export checks](2026-12-17-pdf-to-markdown.md)
and the README and package metadata tests passed together on Node.js 24.16.0
(598 tests in 42 files). The six new README examples compiled and ran against
the repository sources.

## Reopen the example output

| Probe | Observed result |
|---|---|
| `makeProof` with `gdi-24bpp.bmp` and `utif-multipage-mm.tif` | The page had a 20×12 RGB image and a 24×40 RGB image from TIFF frame 1. Both used Flate. |
| `grayscaleCopy` on that PDF | Both images took `flate` and reopened as DeviceGray. The report had no skips and `lossy` was false. |
| Repeat using `gdi-4bpp-indexed.bmp` | The BMP took `palette`. Its image remained Indexed, with the original sample stream length. Inspect the base space as well as the image label. |
| `editPicture` on the [two-page input](2026-12-17-pdf-to-markdown.md#reproduce-the-readme-examples) | Replacing with `testorig-prog.jpg` produced a 227×149 JPEG on page one. Removing instead left page one without the image. Page two retained its original 1×1 image in both runs. |
| `grayscaleCopy` after that replacement | The JPEG took `jpeg-exact`, stayed DCT encoded and reopened as DeviceGray. Its stream shrank by 1,668 bytes in this fixture. |
| `removeFirstInline` on [buildInlineImagePdf()](../../../test/helpers/build-inline-image-pdf.ts) | One of the two inline images remained, alongside the original image XObject. |

## Check BMP and TIFF input

For [flow image blocks](2026-12-30-flow-layout.md#move-a-picture-intact),
check the frame, column and size after pagination. Compare [document
limits and defaults](2026-12-30-flow-layout.md#compare-image-limits)
when using the same input as a box background.

On 2026-12-25 each of the seven [BMP files](../../../test/fixtures/bmp/PROVENANCE.md)
and ten [TIFF files](../../../test/fixtures/tiff/PROVENANCE.md) was embedded,
saved and reopened. Check `Width`, `Height`, `Bits`, `ColorSpace` and
`Filter` before conversion. Reopen the grayscale output separately.

| Input | Stored samples | Grayscale result |
|---|---|---|
| GDI+ 1, 4 and 8 bpp BMP | 20 × 12, Indexed at the original depth | `palette`, still Indexed |
| GDI+ 555, 565, 24 and 32 bpp BMP | 20 × 12, RGB, no soft mask | `flate`, DeviceGray |
| libtiff Group 4 strips and tiles | 20 × 12, one-bit DeviceGray | No image entry or skip |
| libtiff CMYK, Deflate, RGB JPEG, both LZW files and PackBits | 20 × 12, CMYK or RGB, Flate | `flate`, DeviceGray |
| `utif-rgba-mm.tif` | 20 × 12, RGB with soft mask | `flate`, soft mask retained |
| `utif-multipage-mm.tif` frames 0, 1 and 2 | 40 × 24, 24 × 40 and 33 × 17 | RGB to gray with a soft mask on each frame |

For frame 2, replace the BMP using `editPicture(proof, tiff, 2)`.
The second image remains 24 × 40. Compare with replacing the BMP
by [`testorig-prog.jpg`](../../../test/fixtures/jpeg/PROVENANCE.md).
The standalone JPEG retained DCT encoding and took `jpeg-exact`.
The RGB JPEG inside the TIFF had already become Flate samples at import.

## Compare mask transparency

Open each [mask fixture](../../../test/helpers/build-mask-pdf.ts). Call
`page.ToPixels({ scale: 1, background: [0, 0, 0, 0] })` before conversion
and again after a standalone save and reopen. Read byte
`y * stride + 4 * x + 3` at (10, 10), (30, 10), (10, 30) and (30, 30).
An opaque white background would hide the difference between transparent
and white pixels.

| Input | Alpha before | Alpha after | Observation on 2026-12-25 |
|---|---|---|---|
| RGB key | 0, 255, 255, 255 | 0, 255, 255, 255 | Key becomes a one-bit stencil |
| Indexed key | 0, 255, 255, 255 | 0, 255, 255, 255 | Index range `[0, 0]` survives |
| Soft mask on RGB or DCT | 0, 255, 255, 255 | 0, 255, 255, 255 | `flate` or `jpeg-exact` |
| Existing stencil | 0, 255, 255, 255 | 255, 255, 255, 255 | Stencil lost (`3xo1`) |
| Inverted stencil | 255, 0, 0, 0 | 255, 255, 255, 255 | Stencil lost (`3xo1`) |
| Colour key plus opaque soft mask | 255, 255, 255, 255 | 255, 255, 255, 255 | Image skipped, still RGB |

Both existing stencil conversions report no skips. Compare the stored
`/Mask` too. [Exported image checks](../../../test/image-export-alpha.test.ts)
exercise the shared decoder used by `imagehref.ts` (`2pgr`).

## Check redaction fill after conversion

In the [review example](../../../README.md#review-a-redaction-outline),
use `rect: [68, 692, 230, 718]`, red fill and green caption text.
Use two independent PDFs and reopen each output. Sample (214, 86)
at one pixel per point on Letter paper, clear of the caption.

- Apply first and convert second. The pixel reads `[76, 76, 76, 255]`.
- Convert the pending mark first. Its `/IC` becomes `[0.299]` and
  `InteriorColor` reads as undefined. Application falls back to black
  (`d0tf`). Both copies read `REMOVED`.

## Distinguish the failure modes

- A declined coefficient conversion can still succeed through `jpeg`,
  which sets `lossy`. A rejected image such as an RGB image with `/Decode`
  can remain in colour. Inspect `skipped` and check the rendered result.
  For eligible JPEGs compare the source Y plane and quantized blocks.
  A file-size change alone says nothing about fidelity.
- Test two samples with the same luma but only one keyed out. Render on a
  contrasting background. Also test an inverted stencil. The renderer gives
  a usable soft mask priority, while a colour key plus a soft mask prevents
  conversion of that image. Check [exported alpha](../../../test/image-export-alpha.test.ts)
  separately.
- For BMP compare the four-byte file stride with the packed PDF stride.
  For TIFF compare the last partial tile with the source. Decode CCITT
  using the tile width before cropping to the visible columns. Use the
  committed source and reference files without regenerating them.
- Edit through fresh handles. Check every alias on the chosen page and
  preserve references on another page. With `sanitize` off and on, inspect
  an unrelated unused graphics state. Checking just the removed image
  cannot establish whether the additional cleanup ran.
