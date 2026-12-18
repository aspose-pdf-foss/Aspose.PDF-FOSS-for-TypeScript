# TIFF LZW and PackBits implementation plan

> **Current behaviour.** The [TIFF options](../../../README.md#export-selected-pages-to-one-tiff) apply to page, document and raw frame encoding.
> See [raster output verification](../notes/2026-12-18-raster-output.md#run-the-checks) for the Java ImageIO checks.

The approved design for Beads issue `cb4g.1` extends the existing TIFF compression option on page and document exports. Deflate stays the default. The project keeps its zero-runtime-dependency contract.

1. Exercise both named options in the public API. Export two distinct pages with each codec, read tag 259 from each image directory and compare every pixel against independently decoded output using the JDK TIFF reader. Keep ordinary regression tests runnable with Node alone.
2. Extend the compression type in `src/tiffencode.ts` and share it with `src/raster.ts`. Emit tag 5 for LZW and 32773 for PackBits. Start a fresh LZW stream in every strip. Reuse the run-length packet encoder in `src/ascii.ts` for one complete scanline at a time, omitting the PDF end marker. Check row boundaries, 128-byte packets, LZW code-width changes, dictionary resets and multiple strips.
3. Update the public options in `README.md` and the unreleased changelog. Run the independent comparison, focused tests, typecheck and full test suite before closing the issue.
