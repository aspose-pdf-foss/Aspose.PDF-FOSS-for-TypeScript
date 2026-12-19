# Adjacent page compaction implementation plan

> `y8zk.2` reached main at `83b880a2`. See [adjacent-page checks](../notes/2026-12-19-page-layout-and-output.md#adjacent-pages)
> for full-page fit, link geometry and shared destinations.

Implement the [whole-page design](../specs/2026-12-04-adjacent-page-compaction-design.md) in TypeScript with the existing PDF object model and zero runtime dependencies. Track progress in Beads under `y8zk.2`.

1. In `src/pagegaps.ts`, share the text-show and row measurements with the pair analyzer. Exercise gutter, furniture and incomplete-content skips, and retain the existing within-page tests.
2. In `src/pagepairnavigation.ts`, preflight annotations and incoming destinations. Stage edits until the pair passes. Test shared targets, link geometry and unsupported annotation skips.
3. In `src/pagepair.ts` and `src/document.ts`, implement `AnalyzePagePair(firstPage)` and `CompactPagePair(firstPage)` for a one-based adjacent pair. Fit the source body with six points of separation, isolate graphics state, and resolve font-name collisions. Test through save and reopen, compare rendered output with an independently composed page, and check byte stability for a preview or skip.
4. Update the public API reference, changelog and module inventory. Run typecheck and the full test suite on the merged revision before closing and syncing the issue.
