# Scoped rendering comparisons

> For `aq4a.5` and `kcap.1`, [check the changed area](../notes/2026-12-30-document-comparison.md#compare-the-pixels)
> at two resolutions. Compare the allowance for each page pair with the overall ratio.
> [Sample the masked PNG](../notes/2026-12-30-document-comparison.md#check-a-masked-proof)
> for visible header text and check the combined grid when the two page sizes differ.

Proofreaders comparing revisions can supply ordered, one-based page pairs to
`Document.CompareRendering` after pages have moved or been inserted. The
default still pairs by position and compares trailing pages against white.

An optional list of rectangles applies to every pair in the same page space as
the reported regions. Ignore pixels whose centers fall inside those rectangles
before counting changes, grouping regions or coloring the difference image.
The denominator counts unmasked pixels, including unchanged ones. A fully
masked pair reports zero compared pixels and a zero ratio.

Apply the inclusive changed-area allowance to each pair. A document passes
when every pair passes, so an unchanged page cannot dilute a localized change.
Keep the measured counts, ratio, regions and difference image available even
when a pair passes. Exact equality means zero unmasked differences.
