# Horizontal page slices implementation plan

> `o2vl.3` added [full-size continuation sheets](../../../README.md#slice-pages-at-unequal-heights).
> The original cropped output remains the default. Both modes use the same cuts.

> `y8zk.4` reached main at `f30a356e`. See [horizontal cuts](../notes/2026-12-19-page-layout-and-output.md#horizontal-cuts)
> for rotated boxes, clipped appearances and off-band text.

Implement the [displayed-height design](../specs/2026-12-04-horizontal-page-slices-design.md) under Beads issue `y8zk.4`.

1. In `src/pageslices.ts`, validate page selections and increasing heights, check output counts, and map each displayed band to a source-space rectangle. Test offset CropBoxes, fractional distances, rotations, and invalid cuts.
2. Reuse the [grid extraction](../specs/2026-11-30-scan-cleanup-design.md) appearance handling and explicit clip in `src/scancleanup.ts`. Keep whole pages interactive. Verify the source is unchanged and compare whole pages and sliced pages after reopening.
3. Add `doc.PreviewPageSlices(cuts)` and `doc.SlicePages(cuts)`. Compare whole rendered rows against the corresponding source bands at all four rotations. Verify empty cuts produce an independent document, and that off-band text remains extractable.
4. Update the API and limitations documentation, run typecheck and the full test suite on main, then push and close the issue.
