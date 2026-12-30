# Implement path-drawn figure recognition

> `6q7v.1` reached main at `74e5775a`. See [region detection](../notes/2026-12-19-reflow-figures.md#region-detection)
> for tagged bounds and bounded path inference.
> [Compare declared and measured bounds](../notes/2026-12-19-reflow-figures.md#compare-declared-and-measured-bounds)
> before checking PNG dimensions. A candidate box alone does not establish painted ink.
> [Change the gap between two bars](../notes/2026-12-19-reflow-figures.md#vary-the-gap-between-two-bars)
> to test when two fills stop forming a plot.

Implement the [approved design](../specs/2026-12-03-figure-regions-design.md) for Beads issue `6q7v.1` in TypeScript with the existing content walkers.

1. Use real PDF content in `test/figure-regions.test.ts` to establish expected page-space rectangles for two plots, rotated placement, tagged layout bounds, and a curved stroke. Exercise framed text, artifacts, and an over-budget page.
2. Add an optional detector budget to the internal path walk in `src/paths.ts`. Charge decoded content across nested forms and bound path grouping. Preserve existing extraction behavior for ordinary callers.
3. Implement `detectFigureRegions(doc, pages)` in `src/figureregions.ts`. Use existing tagged extent resolution and group visible subpaths on untagged pages. Keep the module internal for the export integration in `6q7v.2`.
4. Verify the fixture suite, existing path and tagged-content tests, typecheck, and the full suite. Record the result in Beads.
