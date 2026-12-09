# HTML transforms implementation plan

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
