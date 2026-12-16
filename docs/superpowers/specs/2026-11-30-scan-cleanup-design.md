# Scan cleanup and cell extraction

> Implemented in `136fc008`. See the [cleanup guide](../../../README.md#clean-scans-and-extract-grid-cells)
> and [saved cell checks](../notes/2026-12-16-scan-workflows.md#cleanup-and-grid-extraction).

Issue `q13b.3` uses one ordered list of source page numbers and rectangles for preview and application. Each output is a new document. The caller selects pages in source order and identifies duplicates to omit. Each omitted page must have a pixel-identical survivor within that selection. A padding value opts into margin cropping, and blank pages retain their existing visible box.

For grid extraction, divide the trimmed box into equal cells after applying the page’s display rotation. Subtract the full gutter between adjacent cells. Visit cells across rows or down columns, starting at the displayed top left. Map each rectangle back through the inverse transform and preserve the source page rotation. A spread is a two-column, single-row grid.

Ordinary cleanup copies editable pages. Grid extraction refreshes dependent
appearances on a private snapshot with all source fields still available.
Bake supported visible appearances once per retained sheet before copying
its cells. Discard live annotations and fields and omit structure copying.
Set both MediaBox and CropBox to each cell and wrap the content in a clip.
Expanding the boxes cannot reveal the neighboring cell, though the underlying
streams can still contain material outside the clip.
