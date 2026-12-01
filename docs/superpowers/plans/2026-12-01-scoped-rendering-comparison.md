# Scoped rendering comparison implementation plan

[Design](../specs/2026-12-01-scoped-rendering-comparison-design.md) · Beads `kcap.1`

1. Exercise `Document.CompareRendering` in `test/compare-rendering.test.ts`
   with independently numbered pages, overlapping and clipped header masks,
   rotation and cropping, a fully masked page and a body edit at the allowance.
   Include a multi-page comparison whose overall ratio would hide a failure.
   Run the tests against the original implementation to verify they fail.
2. Extend `RenderingCompareOptions` in `src/comparerendering.ts` with
   `pagePairs`, `ignoreRegions` and `allowedRatio`. Validate options before
   rendering. Map rectangles through the reference page's device matrix.
   In `src/pixeldiff.ts`, exclude their union in the pixel comparison and
   count the remaining area. Report `withinAllowance` per pair and overall.
3. Document the options and results in the README and changelog. Run the
   comparison tests, typecheck and full test suite before closing the issue.
