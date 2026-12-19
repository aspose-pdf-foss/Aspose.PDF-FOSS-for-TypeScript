# Within-page gap compaction

> `y8zk.1` reached main at `8318a811`. See [within-page checks](../notes/2026-12-19-page-layout-and-output.md#within-page-gaps)
> for cumulative shifts and fixed obstacles.

Expose a read-only preview on a page and an explicit apply operation that analyzes the current page again. Report the original and proposed text-block bounds, the vertical gap and the amount removed. Preserve the word order, page dimensions, header and footer positions. Apply only to simple horizontal, single-column body text with a clear, repeated normal spacing. Explain skipped pages and fixed content. Cross-page flow belongs to y8zk.2.

Use positioned glyphs and their source operators to move existing text. Reconstructing the page from extracted strings would discard font, spacing and encoding details. The default body excludes the top and bottom tenth of the CropBox. A caller can supply a body rectangle for a different layout.
