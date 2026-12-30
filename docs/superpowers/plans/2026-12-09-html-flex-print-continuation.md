# Flex print continuation implementation plan

> **Current behaviour (f2jz.2, f2jz.7).** Block and inline flex support baseline alignment. Tall rows can continue across pages.
> [README](../../../README.md#lay-out-an-invoice-with-flex-and-grid) · [Verification](../notes/2026-12-12-html-print-fidelity.md)
> [Check the flex header at 170 and 171 pt](../../../README.md#check-links-when-a-header-moves-below-a-float) and verify that the return destination moves with it.

The work in `f2jz.7` builds on the [block flex design](../specs/2026-12-09-html-flex-design.md).
Reuse the HTML box tree, flex solver, text layout and Flow placement. Keep
Chrome as a fixture generator and preserve the package's zero runtime dependencies.

## Inline layout and baselines

Represent `inline-flex` as one atomic in the containing line. Resolve a stated
width or use the flex container's intrinsic widths for shrink-to-fit sizing,
then lay out its children with the existing flex solver. Paint its flow content
at the atomic's position so text and links remain accessible in the PDF.
Use measured first or last line baselines for flex baseline groups, including
margin and inset offsets. Synthesize the baseline at the border edge for
items without an eligible line. Compare printable geometry against Chrome for
inline neighbors, wrapping, and flex items with mixed heights and font sizes.

## Page fragmentation

Keep the existing whole-band break for a row that fits on a fresh page. For
an oversized row, give its items separate continuation state so each can
consume the available height at its original horizontal position. Reuse Flow's
remaining-element and box decoration logic. Empty fragments and unbreakable
content need an explicit progress path. Compare Chrome's page count and
per-page content, including a sibling that ends before the tall item.

## Float channels

Size an in-flow flex block from the actual float channel before its first
placement, taking the container's width constraints into account. Preserve
that layout across continuations once content is placed. Let a box that cannot
fit the available channel advance to the next sufficient one. Compare left-
and right-float geometry, wrapping, and the fallback below incompatible floats
through both document flow and single-page placement.

## Verification

Run the new or updated Chrome oracle regressions against the current behavior
before implementation. Recheck the flex, grid, inline atomic, float and
positioning suites together, then run both repository quality gates on the
merged revision. Document the supported behavior and any remaining limits.
