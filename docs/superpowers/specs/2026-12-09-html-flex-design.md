# Flex layout for HTML print

> **Current behaviour (f2jz.2, f2jz.7).** Block and inline flex support baseline alignment. Tall rows can continue across pages.
> [README](../../../README.md#lay-out-an-invoice-with-flex-and-grid) · [Verification](../notes/2026-12-12-html-print-fidelity.md)
> [Check the flex header at 170 and 171 pt](../../../README.md#check-links-when-a-header-moves-below-a-float) and verify that the return destination moves with it.

The HTML importer lays out direct children of `flex` and `inline-flex`
containers in rows or columns. It supports wrapping, gaps, flexible
sizing, ordering and alignment on both axes.

The CSS cascade expands `flex`, `flex-flow`, and `gap`. Box generation keeps element children separate and wraps each run of direct text in an anonymous flex item. Flex sizing uses the container's content dimensions and the existing text metrics. It distributes free space per line and repeats distribution when an item reaches a minimum or maximum. The mapper measures each item's content at its resolved width before cross-axis alignment.

The importer places items through the same Flow elements as ordinary
HTML. This keeps text selectable and preserves links and decoration.
A row can move intact to the next page or continue across a break.
Check the first and last fragments for repeated text and missing links.

The print subset uses horizontal writing. A flex block can start beside
a float when it fits. A wider block starts below the float.

The [print comparisons](../../../test/cssflex-oracle.test.ts) check item
rectangles. Also [check line breaks inside a short label](../notes/2026-12-12-html-print-fidelity.md#check-the-invoice-header-and-link).
The bold automatic-width case can wrap even with room left (`i2p3`).
