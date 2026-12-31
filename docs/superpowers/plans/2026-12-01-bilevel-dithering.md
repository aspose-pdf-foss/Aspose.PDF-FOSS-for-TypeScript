# Bilevel dithering implementation plan

> For `kcap.3`, [compare each packed ramp row](../notes/2026-12-18-raster-output.md#follow-the-diffusion-across-rows)
> in the PNG and both TIFF frames from [the example](../../../README.md#dither-bilevel-images).

> [Check three solid swatches](../notes/2026-12-18-raster-output.md#sample-three-solid-colours)
> with dithering off to establish the global cutoff and decoded polarity.

> **Output modes (4gtd.6).** Thresholding remains the default. [Dithering](../../../README.md#dither-bilevel-images) applies to bilevel PNG and TIFF. [Rendering checks](../notes/2026-12-18-page-rendering.md)

`ImageOptions.dither` selects deterministic Floyd–Steinberg for 1-bit PNG
and TIFF. The default `'none'` uses the existing threshold conversion. The
option propagates through the image, thumbnail and multi-page TIFF APIs.

1. Extend `test/raster-mode.test.ts` with independently calculated bit rows
   for a nine-pixel grayscale ramp. Verify failure on the existing renderer.
   Check TIFF with uncompressed, Deflate and Group 4 output, including a
   multi-page export with identical ramps to catch cross-page error state.
2. In `src/raster.ts`, diffuse from left to right with two error rows and
   quantize at the configured threshold. Feed the resulting binary samples to
   the existing shared bit packer. Validate format and mode in `resolveFormat`.
3. Document the option and run the focused raster, thumbnail and README tests.
   Run both repository quality gates on main before closing `kcap.3`.
