# Cropped vector figures in reflow exports

> `6q7v.2` reached main at `0aa17c93`. See [crop ownership and size](../notes/2026-12-19-reflow-figures.md#crop-ownership-and-size)
> for reopened exports, label placement and physical dimensions.

Semantic HTML, Markdown and flow DOCX should carry a detected plot through export. Render each region in page display orientation. Preserve plot labels as pixels in the crop and retain captions and body text outside it as editable text. Keep the structure element’s alternative text and the displayed size of the plot.

Use the shared figure detector and page region renderer so all three writers see the same crop. The writers retain their existing conventions for inline images, external assets and package parts. A per-writer detector would repeat the geometry and let the formats disagree. A page-sized image would also capture surrounding editable text. Fixed-layout export remains available.
