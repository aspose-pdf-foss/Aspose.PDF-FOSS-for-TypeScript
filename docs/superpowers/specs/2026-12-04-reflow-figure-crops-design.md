# Cropped vector figures in reflow exports

> `6q7v.2` reached main at `0aa17c93`. See [crop ownership and size](../notes/2026-12-19-reflow-figures.md#crop-ownership-and-size)
> for reopened exports, label placement and physical dimensions.
> [Check a nested caption and a clip-only path](../notes/2026-12-19-reflow-figures.md#check-figures-without-painted-paths)
> to catch lost text (`ftfm`) and blank PNGs (`zglu`).

Semantic HTML, Markdown and flow DOCX use [reflowModelSteps](../../../src/docmodel.ts)
to include [detected plots](2026-12-03-figure-regions-design.md). The
semantic HTML bundle also prepares crops for its selected pages. EPUB
and reading-order inspection use the model without this pass.

[figureCropSteps](../../../src/figurecrops.ts) checks tagged regions for
path segments. A text-only figure can have a box without qualifying.
[Clip-only paths](../notes/2026-12-19-reflow-figures.md#check-figures-without-painted-paths)
can currently qualify even though they paint nothing (`zglu`).
The renderer draws the page once on demand at scale 2 and crops in
display orientation. It rounds pixel bounds outwards and retains the
display dimensions for PNG resolution and DOCX layout. The same bytes
can appear inline, as an external file or in the DOCX media directory.

Only a successful crop removes fully contained glyphs from editable
text. Check each glyph in unrotated page coordinates so prose on the
same line can remain. The model indexes crops by page, figure and
enclosing table cell. [Compare the saved output](../notes/2026-12-19-reflow-figures.md#crop-ownership-and-size)
for label placement, alternate text and captions. Fixed HTML and
textbox DOCX use separate rendering paths.
