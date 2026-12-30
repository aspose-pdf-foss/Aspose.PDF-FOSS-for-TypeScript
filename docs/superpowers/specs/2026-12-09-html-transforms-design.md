# Positioned and transformed HTML boxes

> **Current behaviour (f2jz.4, f2jz.9).** Transformed ink and links can cross page cuts. The declared box still determines where later blocks start.
> [README](../../../README.md#lay-out-an-invoice-with-flex-and-grid) · [Verification](../notes/2026-12-12-html-print-fidelity.md)
> [Compare source and destination geometry](../notes/2026-12-12-html-print-fidelity.md#follow-the-return-link) when only the target page has a translated grid.

Beads issue `f2jz.4` calls for printed coordinates for text, links, and
widgets on the same rotated box. The importer supports two-dimensional
CSS transforms and origins, relative offsets, and absolute descendants of
positioned or transformed block containers. Their containing block is the
ancestor's padding box. Layout is measured in its original coordinates.
Relative offsets and transforms change painting and hit areas. Absolute
children occupy space within their containing block without moving siblings.

Use the existing page drawing scope to apply an affine matrix after layout.
This keeps text selectable and allows an oblique link to retain a quad and
its bounding rectangle. A widget keeps a rectangular hit area and a
transformed appearance. Compose nested transforms before calculating the
annotation geometry. The widget appearance retains its original layout box
and matrix when the library regenerates it after an edit. Existing page
content and annotations are independent of an HTML placement.

The existing static form rendering remains the default. The opt-in
`interactiveForms` option, also used by XLSX import, authors named text
inputs, textareas, and checkboxes as block widgets through the same
AcroForm builders used by the PDF API.

A transformed group can advance intact or continue on another page.
Each fragment applies its page-local transform to ink and hit areas.
Fixed boxes can repeat on later pages. Sticky positioning moves the
painted content while preserving its flow position. Check [stacking
order](../../../test/css-position-stacking.test.ts) separately from
[link placement](../notes/2026-12-12-html-print-fidelity.md#check-the-invoice-header-and-link).
The PDF widget rectangle bounds its appearance even at oblique angles.
The print subset supports two-dimensional transforms only.

Verify a rotated box against Chrome in print media for bounding geometry.
Use untransformed PDF text and link coordinates as the font-matched baseline
for applying the independent browser matrix. Examine saved widget appearance
streams and test nesting, pagination, and ordinary HTML compatibility.

Reference [CSS Transforms Level 1](https://www.w3.org/TR/css-transforms-1/).
