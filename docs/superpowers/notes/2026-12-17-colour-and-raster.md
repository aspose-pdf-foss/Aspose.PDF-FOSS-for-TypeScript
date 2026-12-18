# Colour and raster verification

See [document colour conversion](2026-12-18-document-colour-conversion.md)
for RGB and CMYK targets, skipped inline images and destination profiles.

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
| `10u9.12` | [Page rendering](../../../src/raster.ts) | [Key, stencil, inversion and soft-mask priority](../../../test/mask-render.test.ts) before and after conversion |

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
