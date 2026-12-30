# Raster backend implementation plan

> `8v1q.2` adds per-call renderers with private snapshots and bounded RGBA output.
> See the [saved preview comparison](../notes/2026-12-17-image-placement-and-raster-tools.md#compare-the-preview-with-the-saved-pages).

Implement [the callback contract](../specs/2026-12-14-raster-backend-design.md)
for Beads `8v1q.2` in the shared rendering pipeline.

1. Exercise edited, encrypted and reordered pages, exact samples, invalid
   requests and replies, batch output, and default rendering with Vitest.
2. Use the private export copy in `document.ts` for current PDF bytes.
   Dispatch in `raster.ts` after geometry and allocation checks, outside
   the interpreter's error recovery. Reuse image and TIFF encoders.
3. Export callback types, document ownership and limits, and check the
   README inventory. Verify the feature tests, typecheck and full suite.
