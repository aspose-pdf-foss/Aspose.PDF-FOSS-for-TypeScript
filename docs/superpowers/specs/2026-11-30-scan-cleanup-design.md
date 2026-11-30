# Scan cleanup and cell extraction

Issue `q13b.3` uses one ordered list of source page numbers and rectangles for preview and application. Each output is a new document. The caller selects pages in source order and identifies duplicates to omit. Each omitted page must have a pixel-identical survivor within that selection. A padding value opts into margin cropping, and blank pages retain their existing visible box.

For grid extraction, divide the trimmed box into equal cells after applying the page’s display rotation. Subtract the full gutter between adjacent cells. Visit cells across rows or down columns, starting at the displayed top left. Map each rectangle back through the inverse transform and preserve the source page rotation. A spread is a two-column, single-row grid.

Ordinary cleanup copies editable pages. On cell output, bake visible appearances on an extracted sheet before duplicating it, remove live fields and annotations, then set each cell’s media and crop boxes and wrap its content in an explicit clip. The clip controls appearance even if a consumer later expands the page boxes. The output can still contain source content outside the cell.
