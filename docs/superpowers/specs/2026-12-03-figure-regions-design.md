# Path-drawn figure regions

> `6q7v.1` reached main at `74e5775a`. See [region detection](../notes/2026-12-19-reflow-figures.md#region-detection)
> for tagged bounds and bounded path inference.

The [detector](../../../src/figureregions.ts) returns unrotated rectangles
in page coordinates and retains the source figure tag when present. It
visits selected pages in request order. For tagged figures it prefers a
visible layout box on the owning page, measuring marked content elsewhere.
Both routes clip to the CropBox. A page referenced by structure or carrying
`/StructParents` skips path inference even if it has no eligible figure.

On unstructured pages the path walk retains Bézier controls and Form
transforms. Two visible marks can join when the gap on each axis is at
most four page units. The resulting component must span at least 12 units
on both axes and contain two substantial fills or a qualifying curved or
bent trace. Each qualifying fill or trace spans at least three units on
both axes before stroke padding. Plain stroked frames are excluded.
[Vary the gap](../notes/2026-12-19-reflow-figures.md#vary-the-gap-between-two-bars)
without adding a connecting baseline to test the boundary.

The untagged search budgets 256 KiB per page, charging the decoded length
plus one byte for every stream and each Form invocation. It considers
at most 256 painted, non-artifact subpaths. Going
over either limit discards the page's inferred regions. The [crop renderer](2026-12-04-reflow-figure-crops-design.md)
handles page rotation and image dimensions.
