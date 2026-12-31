# Text extraction modes and paragraph continuations

> `cgs` · [Positioned fragments and blocks](../../../README.md#compare-positioned-fragments-and-text-blocks)
> accept `includeHidden`. Reading modes belong to `GetText`. Compare
> [drawing order and geometric grouping](../notes/2026-12-23-positioned-text.md) before interpreting columns.
> The [saved two-letter example](../../../README.md#check-the-bounds-of-a-merged-run)
> shows how a missing glyph edge propagates to line and block boxes (`6zu3`).

> `w7ma.3` added [byte encoding](../../../README.md#encode-extracted-text-as-bytes)
> after extraction. Choose the reading mode on `GetText` and the file encoding on `encodeTextBytes`.

> `jlcc.1` adds opt-in outline recovery to page reads and searches.
> [Check the selection and comparison budget](../notes/2026-12-17-font-recovery-and-postscript.md#check-the-selection-and-budget)
> for both operations using the [recovery example](../../../README.md#recover-unmapped-text-from-glyph-outlines).

Issue `kprh.2` extends the read API for callers extracting fixed-format reports or following prose across a column or page break.

`page.GetText()` keeps its existing reading order. The caller can request content-stream order with `mode: 'raw'` or fixed-pitch columns with `mode: 'grid'`. A page-space rectangle and an option to limit extraction to the CropBox compose by intersection. Both ends of the glyph's baseline advance must fall inside the region. Keep the opt-in ActualText behavior established in `kprh.1`, including whole-span selection.

The approved paragraph API adds `page.GetParagraphs()` and `doc.GetParagraphs()`. It reads paragraphs in column order. Joining is opt-in. Each continuation carries its own page number, bounds and lines, so a caller can highlight the source of text that spans two pages. Existing structured-text callers depend on their page-local bounds and line grouping. A dedicated paragraph read lets them adopt column grouping independently.

## Verification for kprh.2

Use `joinContinuations: true` for joined reads. Page reads stop at the
page boundary. Document reads can also follow the next page. Keep
the first segment's bounds and expose the later ones in `continuations`.
The source advances for `rectangle` are in unrotated user space, with
a 0.01 point tolerance on both endpoints.

[Compare raw, grid and paragraph output](../notes/2026-12-23-positioned-text.md#check-text-targets-before-and-after-editing).
[Trace the five lines across two pages](../notes/2026-12-23-positioned-text.md#trace-a-column-break-and-a-page-break) with both paragraph readers.

The behavioral references are the Go implementation at `dfa75dbfb300e6eb5a8e5d2199f81d07ed602916`, particularly `text.go`, `text_clip_test.go`, and `paragraph_multicolumn.go`.
