# Positioned HTML print continuation

> **Current behaviour (f2jz.4, f2jz.9).** Transformed ink and links can cross page cuts. The declared box still determines where later blocks start.
> [README](../../../README.md#lay-out-an-invoice-with-flex-and-grid) · [Verification](../notes/2026-12-12-html-print-fidelity.md)
> [Compare source and destination geometry](../notes/2026-12-12-html-print-fidelity.md#follow-the-return-link) when only the target page has a translated grid.

`f2jz.9` extends the [transforms design](../specs/2026-12-09-html-transforms-design.md).
CSS box geometry stays in untransformed coordinates until painting. Chrome
print fixtures measure page-local geometry, drawing order, and page breaks.

## Fragmentation and static position

Use the positioned-item Flow continuation for oversized transformed groups and
absolute descendants. Carry each child's unpainted content across a break.
Apply the current fragment's transform to both the drawing and its annotations.
Keep the space consumed by out-of-flow content independent of the normal flow.

Retain an out-of-flow child's source position until its containing block and
static position are known. Use that position only on axes with two automatic
insets. Offset positioned inline runs after line breaking so they keep their
original width, wrapping, and baseline contribution.

## Page placement and drawing order

Repeat page-relative fixed boxes in the print area and use the transformed
ancestor for a fixed box with a local containing block. Measure sticky boxes
against Chrome print, where no scrolling takes place.

Keep CSS drawing order separate from the sequence that determines flow layout.
Compose positioned layers by `z-index` with stable order for ties. Keep a
nested stacking context within its parent's layer. Preserve existing page
content and graphics state when appending HTML.

## Verification

Capture Chrome print references and run the new cases against the baseline.
Verify text, links, and widgets on both sides of page breaks and compare
overlapping colors in browser print output. Run the HTML, CSS, and Flow
regression suites, then both quality gates on the merged `main` revision.

[CSS Positioned Layout Level 3](https://www.w3.org/TR/css-position-3/) and
[CSS Transforms Level 1](https://www.w3.org/TR/css-transforms-1/) define the
placement and drawing rules.
