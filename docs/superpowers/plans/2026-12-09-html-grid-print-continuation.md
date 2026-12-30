# Grid print continuation implementation plan

> **Current behaviour (f2jz.3, f2jz.8).** Named placement, subgrid and inline grids are available. Page fit depends on whether each item can start in the available space.
> [README](../../../README.md#lay-out-an-invoice-with-flex-and-grid) · [Verification](../notes/2026-12-12-html-print-fidelity.md)
> [Compare grid placement beside and below a float](../notes/2026-12-12-html-print-fidelity.md#follow-the-return-link) at widths one point apart.

`f2jz.8` extends the [block grid design](../specs/2026-12-09-html-grid-design.md).
The CSS mapper resolves grid geometry and uses the existing Flow operations
to paint it. Chrome print fixtures serve as geometry and pagination references
for the [CSS Grid Level 2](https://www.w3.org/TR/css-grid-2/) features.

## Placement and repeat

Parse line names, area strings, and named placement in the cascade. Resolve
each axis's line names and explicit tracks before auto-placement. Expand
`auto-fill` to fit the available definite space and collapse unoccupied
`auto-fit` tracks and their gutters after placement. Keep track expansion
within the authored-grid limit. Compare named placement, area shorthands and
multiple repeat patterns against Chrome.

## Inline grid and subgrid

Put inline grid into the same inline atomic placement as inline flex. Measure
its intrinsic width and baseline with the grid and text engines. Preserve
links and tags through the ordinary paint path.

Pass inherited track positions and line names to a subgrid on each subgridded
axis. Include subgrid descendants in the parent track contributions. Keep the
other axis independent. Check the inherited positions, local lines and content
contributions with nested grids in Chrome.

## Pagination

Use the positioned item continuation from flex for oversized grid rows and
regions crossed by spanning items. Retain each item's horizontal position
and continuation, and keep row gaps and borders with their proper fragments.
Compare page rectangles and text placement against printed Chrome PDFs.

## Verification

Run each new case against the baseline before implementing it. Recheck the
grid, flex, positioning and float suites together. Run both quality gates on
the merged revision. Update the changelog and document the supported subset.
