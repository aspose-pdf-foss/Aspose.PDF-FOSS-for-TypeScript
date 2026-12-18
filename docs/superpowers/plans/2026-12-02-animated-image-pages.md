# Animated image pages and optional WebP

> **Current behaviour.** Animated inputs share the [zero-based frame selection](../../../README.md#import-scans-at-their-recorded-size) introduced for TIFF.
> See [multi-frame verification](../notes/2026-12-18-raster-output.md#follow-the-tiff-frames) for the corresponding PDF page numbers.

GIF import belongs in the base package. `AddImagePages` and its async counterpart will emit one logical-screen-sized page for each selected frame. Preserve transparency, palettes, interlacing and disposal, including intermediate frames on which a selected frame depends.

WebP uses an explicitly supplied ImageMagick 7 executable through the per-call option `webpExecutable`. Import reads fully composited frames. Page raster export writes a single lossless WebP image with alpha. Both operations report `UnsupportedFeatureError` when the required executable is absent. The package keeps zero runtime dependencies.

1. Implement and test a bounded GIF reader in `src/gif.ts`, using independent pixel expectations for offsets, disposal, alpha and frame order.
2. Implement the WebP adapter in `src/webp.ts`. Check input geometry and resource limits before decoding, use direct process arguments, and test missing-codec handling and real WebP conversion.
3. Connect WebP output to the page raster APIs and the archive member naming convention. File helpers retain their explicit format option. Verify that alpha survives export.
4. Connect both readers to `src/imagepages.ts`. Exercise frame selection and save/reopen through the public API, update README and changelog, and run typecheck and the full suite.
