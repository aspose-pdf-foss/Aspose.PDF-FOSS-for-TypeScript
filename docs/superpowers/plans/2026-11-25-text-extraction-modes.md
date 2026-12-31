# Text extraction modes and paragraph continuation implementation plan

> `kprh.2` · [Compare raw, grid and paragraph output](../notes/2026-12-23-positioned-text.md#check-text-targets-before-and-after-editing).
> [Trace the five lines across two pages](../notes/2026-12-23-positioned-text.md#trace-a-column-break-and-a-page-break) with both paragraph readers.

> `cgs` · [Positioned fragments and blocks](../../../README.md#compare-positioned-fragments-and-text-blocks)
> accept `includeHidden`. Reading modes belong to `GetText`. Compare
> [drawing order and geometric grouping](../notes/2026-12-23-positioned-text.md) before interpreting columns.
> [Check the lower edge of a merged run](../../../README.md#check-the-bounds-of-a-merged-run)
> against individual glyphs before relying on its block bounds (`6zu3`).

> `w7ma.3` added [byte encoding](../../../README.md#encode-extracted-text-as-bytes)
> after extraction. Choose the reading mode on `GetText` and the file encoding on `encodeTextBytes`.

> `jlcc.1` adds opt-in outline recovery to page reads and searches.
> [Check the selection and comparison budget](../notes/2026-12-17-font-recovery-and-postscript.md#check-the-selection-and-budget)
> for both operations using the [recovery example](../../../README.md#recover-unmapped-text-from-glyph-outlines).

[Approved design](../specs/2026-11-25-text-extraction-modes-design.md)

1. Exercise the public text API on a page whose emission and visual order differ. Add a fixed-pitch column fixture, a rotated page and rotated baseline, intersecting clip regions and a partially selected ActualText span. Confirm failures before extending `TextReadOptions` and the extraction path in `src/text.ts`. Keep the default reading layout, font decoding and visibility handling shared with existing reads.
2. Exercise the paragraph API on aligned columns, positive and negative joins, and a continuation onto the next page. Implement column grouping and the conservative Go join rules. Expose the page and document methods with per-segment page geometry. Preserve the existing structured text API.
3. Update the public export table, extraction examples, architecture notes and changelog. Run the focused tests, then the repository typecheck and full suite. Integrate on main and verify both gates before closing and syncing the issue.
