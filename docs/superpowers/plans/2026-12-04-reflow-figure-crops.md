# Cropped figure export implementation plan

> `6q7v.2` reached main at `0aa17c93`. See [crop ownership and size](../notes/2026-12-19-reflow-figures.md#crop-ownership-and-size)
> for reopened exports, label placement and physical dimensions.
> [Check a nested caption and a clip-only path](../notes/2026-12-19-reflow-figures.md#check-figures-without-painted-paths)
> to catch lost text (`ftfm`) and blank PNGs (`zglu`).
> [Compare the two-bar outputs](../notes/2026-12-19-reflow-figures.md#vary-the-gap-between-two-bars)
> to verify that an uncropped label remains editable.

Implement the [approved design](../specs/2026-12-04-reflow-figure-crops-design.md) for issue `6q7v.2` in TypeScript with Vitest and zero runtime dependencies.

1. Reopen tagged and untagged PDF fixtures with path artwork, interior labels and neighboring text. Check the image bytes and editable text through the public HTML, Markdown and DOCX exports. Include page rotation, external assets and the fixed-layout route. Run the tests before changing the exporters.
2. Connect `detectFigureRegions` and `pageRegionRenderer` to the reflow document model. Keep the rendered PNG with its display size. Use successfully rendered bounds to exclude label glyphs before grouping text. Preserve existing behavior for ordinary image figures and documents with no plots.
3. Feed the PNG to each writer’s existing asset conventions, including HTML bundles and external Markdown. Ensure DOCX image relationships and drawing extents reference the packaged bytes. Document user-visible behavior and run the focused tests, typecheck and full suite.
