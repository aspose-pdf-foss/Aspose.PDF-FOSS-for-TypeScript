# Grid layout for HTML print

> **Current behaviour (f2jz.3, f2jz.8).** Named placement, subgrid and inline grids are available. Page fit depends on whether each item can start in the available space.
> [README](../../../README.md#lay-out-an-invoice-with-flex-and-grid) · [Verification](../notes/2026-12-12-html-print-fidelity.md)
> [Compare grid placement beside and below a float](../notes/2026-12-12-html-print-fidelity.md#follow-the-return-link) at widths one point apart.

The HTML importer preserves each direct element or anonymous run of
text as an item in `grid` and `inline-grid` containers. A subgrid can
inherit the parent tracks and line names on either axis.

The cascade reads explicit and implicit tracks, named areas, numeric
and named lines, spans, placement shorthands and row or column auto-flow.
It supports fixed and percentage lengths, fractions, intrinsic tracks, `minmax()`
and `repeat()` with a count, `auto-fill` or `auto-fit`.
The placement pass reserves definite areas
before assigning auto positions. Track widths settle first, then the
importer measures text and nested content at those widths to size rows.
Items can stretch within their area or use start, center, and end alignment.

The grid solver produces border boxes in CSS pixels and delegates item
painting and pagination to the same Flow elements as flex. At a page
cut, the importer checks whether each item can start. A spanning item
can continue across the cut while the resolved columns stay aligned.

Headless Chrome in print media supplies measured border-box rectangles.
The [fragmentation tests](../../../test/cssgrid-fragmentation-oracle.test.ts)
check page cuts separately. In the [invoice](../notes/2026-12-12-html-print-fidelity.md#check-the-invoice-header-and-link),
compare the amount positions even when a header wraps above the grid.

Reference [CSS Grid Layout Level 1](https://www.w3.org/TR/css-grid-1/).
