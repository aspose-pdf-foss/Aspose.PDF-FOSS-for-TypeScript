# Column stacking implementation plan

> `y8zk.3` reached main at `e8bcb42e`. See [column checks](../notes/2026-12-19-page-layout-and-output.md#column-stacking)
> for reading order, highlights and mixed layouts.

Implement the [stacking design](../specs/2026-12-04-stack-columns-design.md) using the existing TypeScript PDF object model. Beads issue `y8zk.3` tracks the work.

1. Measure eligible horizontal text runs in `src/columncontent.ts` with the existing glyph and ink measurements. Produce a replacement stream in the requested run order while retaining each run's font, encoded text and graphics state. Cover interleaved source order and unsupported operators.
2. Detect two or three separated bands in `src/columnlayout.ts`, group their lines and compute a single translation per column. Test the left-to-right order, a spanning heading, insufficient space, and same-line fragments.
3. Stage highlight geometry in `src/columnhighlights.ts`. Check its quad points against the original lines and move both quads and rectangle. Refuse ambiguous or shared annotations and unsafe positioned navigation before any edit.
4. Expose `page.AnalyzeColumns()` and `page.StackColumns()`. Test preview byte stability, live reanalysis, reopened text order, positions, highlights and raster output against an independently authored single-column page. Update the public API reference, changelog and module inventory, then run typecheck and the full suite on main.
