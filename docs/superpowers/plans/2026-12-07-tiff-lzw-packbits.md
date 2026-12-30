# TIFF LZW and PackBits implementation plan

> [Compression options and tag values](../../../README.md#choose-tiff-compression)
> apply to page, document and raw frame encoding. See [the independent pixel checks](../notes/2026-12-18-raster-output.md#verify-tiff-compression)
> for `cb4g.1` and `cb4g.2`. To test the three encodings on identical
> input, [use two nine-pixel rows](../notes/2026-12-18-raster-output.md#compare-a-nine-pixel-frame).
> [Check page order across differently sized frames](../notes/2026-12-18-raster-output.md#verify-selected-frame-order)
> for synchronous and asynchronous document export (`hkyg`).
> [Change only the last seven bits of each row](../notes/2026-12-18-raster-output.md#check-row-padding)
> to check that both byte encodings preserve padding.

The approved design for Beads issue `cb4g.1` extends the existing TIFF compression option on page and document exports. Deflate stays the default. The project keeps its zero-runtime-dependency contract.

1. Exercise both named options in the public API. Export two distinct pages with each codec, read tag 259 from each image directory and compare every pixel against independently decoded output using the JDK TIFF reader. Keep ordinary regression tests runnable with Node alone.
2. Extend the compression type in `src/tiffencode.ts` and share it with `src/raster.ts`. Emit tag 5 for LZW and 32773 for PackBits. Start a fresh LZW stream in every strip. Reuse the run-length packet encoder in `src/ascii.ts` for one complete scanline at a time, omitting the PDF end marker. Check row boundaries, 128-byte packets, LZW code-width changes, dictionary resets and multiple strips.
3. Update the public options in `README.md` and the unreleased changelog. Run the independent comparison, focused tests, typecheck and full test suite before closing the issue.
