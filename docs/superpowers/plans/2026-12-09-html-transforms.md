# HTML transforms implementation plan

> **Current behaviour (f2jz.4, f2jz.9).** Transformed ink and links can cross page cuts. The declared box still determines where later blocks start.
> [README](../../../README.md#lay-out-an-invoice-with-flex-and-grid) · [Invoice link geometry](../notes/2026-12-12-html-print-fidelity.md#check-the-invoice-header-and-link)
> [Compare source and destination geometry](../notes/2026-12-12-html-print-fidelity.md#follow-the-return-link) when only the target page has a translated grid.

[The design](../specs/2026-12-09-html-transforms-design.md) covers `f2jz.4`.
Use the existing inline implementation and Beads workflow.

1. Establish a failing PDF integration case with text, a link, and a widget
   under one rotated box. Capture browser print-media rectangles.
2. Read CSS transform lists, transform origins, and positioning insets.
   Keep absolute children with their nearest containing block.
3. Use the existing box placer and transformed drawing scope to paint
   relative and absolute boxes. Apply the composed affine matrix to links and
   widget appearances as well as page content. Expose interactive HTML
   controls through the existing field builders.
4. Verify nesting, placement in flex and grid, and preservation of existing
   content. Update documentation and changelog, run both quality gates on
   `main`, then close and sync the issue.
