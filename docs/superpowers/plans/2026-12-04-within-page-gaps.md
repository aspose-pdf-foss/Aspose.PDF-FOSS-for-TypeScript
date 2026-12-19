# Within-page gap compaction implementation plan

> `y8zk.1` reached main at `8318a811`. See [within-page checks](../notes/2026-12-19-page-layout-and-output.md#within-page-gaps)
> for cumulative shifts and fixed obstacles.

1. Test the public page preview and apply methods with independent expected positions for a sparse single column. Compare saved bytes before and after preview, then reopen the compacted PDF and compare text, positions and rendered ink. Exercise ambiguous spacing, a second column and anchored content.
2. In `pagegaps.ts`, validate eligibility before editing, measure whitespace between text rows, and identify a majority spacing. Group contiguous rows into move candidates. Use content operator addresses and page-owned stream copies so shared pages and other text state retain their original semantics. Recompute the plan on apply.
3. Export the report and options, update the README and changelog, run the focused suite and an independent code review, then verify typecheck and the full suite on main.
