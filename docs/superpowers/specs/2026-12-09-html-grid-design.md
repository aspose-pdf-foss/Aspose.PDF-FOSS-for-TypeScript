# Grid layout for HTML print

> **Current behaviour (f2jz.3, f2jz.8).** Named placement, subgrid and inline grids are available. Page fit depends on whether each item can start in the available space.
> [README](../../../README.md#lay-out-an-invoice-with-flex-and-grid) · [Verification](../notes/2026-12-12-html-print-fidelity.md)

Beads issue `f2jz.3` covers fixed and fractional tracks, automatic placement,
and placement across page boundaries. The HTML importer will recognize
block `display:grid` and preserve each direct element or anonymous run
of text as an item.

The cascade reads explicit and implicit track lists, numeric grid lines,
spans, placement shorthands, and row or column auto-flow. It supports
fixed and percentage lengths, fractions, intrinsic tracks, fixed-count
`repeat()`, and `minmax()`. The placement pass reserves definite areas
before assigning auto positions. Track widths settle first, then the
importer measures text and nested content at those widths to size rows.
Items can stretch within their area or use start, center, and end alignment.

The grid solver produces border boxes in CSS pixels and delegates item
painting and pagination to the same Flow elements as flex. Contiguous rows
crossed by a spanning item advance together. Reusing the table engine would
couple placement to row markup and table cell semantics. Delegating to a
browser would add a runtime dependency.

Headless Chrome in print media supplies measured border-box rectangles.
PDF integration tests verify whole-row movement, spanning rows, and retained
content. Inline grid, subgrid, named lines and areas, repeat-to-fill, and
fragmentation inside a row are outside this print subset.

Reference [CSS Grid Layout Level 1](https://www.w3.org/TR/css-grid-1/).
