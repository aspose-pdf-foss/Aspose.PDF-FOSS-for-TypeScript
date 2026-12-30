# Effective image DPI implementation plan

> `8v1q.1` binds each measured occurrence to its own edit methods.
> See the [page reorder check](../notes/2026-12-17-image-placement-and-raster-tools.md#reorder-before-selecting-a-draw).

Implement [the approved design](../specs/2026-12-02-image-placement-dpi-design.md) for Beads issue `z9l5.1` using the existing TypeScript content visitor and zero additional dependencies.

1. Exercise the public page method on a PDF with repeated draws, nested form matrices, abbreviated inline dimensions and a non-default page unit. Check both DPI axes, draw order, bounds, and the threshold boundary against hand-calculated values. Run the tests before implementing.
2. Add the placement report in `src/image.ts`, expose the method on `Page`, and export its public result type. Use the existing visitor, inline dictionary normalization and dimension lookup. Cover omitted thresholds, collapsed axes, invalid options and page units.
3. Document the API, example and changelog entry. Run the focused tests, README export checks, typecheck and full test suite before closing the issue.
