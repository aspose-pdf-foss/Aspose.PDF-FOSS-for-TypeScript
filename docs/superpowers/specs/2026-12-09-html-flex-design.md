# Flex layout for HTML print

> **Current behaviour (f2jz.2, f2jz.7).** Block and inline flex support baseline alignment. Tall rows can continue across pages.
> [README](../../../README.md#lay-out-an-invoice-with-flex-and-grid) · [Verification](../notes/2026-12-12-html-print-fidelity.md)

Beads issue `f2jz.2` covers the report layouts that currently fall back to ordinary block flow. The HTML importer will recognize block flex containers and lay out direct children in rows or columns, with wrapping, gaps, flexible sizing, ordering, and main and cross axis alignment.

The CSS cascade expands `flex`, `flex-flow`, and `gap`. Box generation keeps element children separate and wraps each run of direct text in an anonymous flex item. Flex sizing uses the container's content dimensions and the existing text metrics. It distributes free space per line and repeats distribution when an item reaches a minimum or maximum. The mapper measures each item's content at its resolved width before cross-axis alignment.

The importer will place flex items through the same Flow elements used for ordinary HTML. This keeps text selectable and allows links, nesting, and box decoration to use existing code. Whole flex rows or vertically independent bands can advance to the next page. A band larger than a page follows Flow's overflow behavior. Using the browser as a runtime dependency would conflict with the package's zero-dependency design. Treating every flex row as a table would lose flex item sizing, alignment, and nested flow.

The print subset uses horizontal writing and the existing box and text metrics. When floats narrow the available width, the importer advances a flex band below the floats. Inline flex, baseline alignment, and fragmentation inside a single flex band need their own layout work. Grid tracks and transforms have their own roadmap issues.

Chrome print-media fixtures will compare item rectangles against those actually painted into PDF. A multipage case will check that the importer advances whole rows without repeating or losing them.
