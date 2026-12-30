# Preserve inline formatting boxes in HTML table cells

> **Current behaviour (f2jz.11).** Inline flex and grid participate in cell sizing and preserve links on continuation pages.
> [README](../../../README.md#lay-out-an-invoice-with-flex-and-grid) · [Verification](../notes/2026-12-12-html-print-fidelity.md)
> [Compare block and inline layout in the same cell](../notes/2026-12-12-html-print-fidelity.md#put-the-return-link-in-a-table-cell) and check the return link after reopening.

Beads issue `f2jz.11` covers inline flex and grid. The HTML table adapter
already fits CSS column widths and sends each cell through the shared table
renderer. Use the same inline box layout as HTML paragraphs and lists.

## Implementation

1. Compare printed cell and item geometry with Chrome. Exercise linked text,
   surrounding runs, and a table that repeats its header on continuation.
   Run the regressions against the current flattening behavior.
2. Keep the inline box's run index when collecting cell content. Include its
   minimum and preferred widths in column fitting. Lay it out once at the
   resulting span width after subtracting the cell's horizontal padding.
   Keep CSS unit conversion in `cssflow.ts`.
3. Use each box's baseline in table row measurement so measurement and
   painting agree. Preserve the existing cell link, anchor, and pagination
   paths and the fallback for block content.
4. Update HTML support documentation. Run the focused tests and review the
   diff before merging. Run `npm run typecheck` and `npm test` on `main`
   before closing and syncing the Beads issue.
