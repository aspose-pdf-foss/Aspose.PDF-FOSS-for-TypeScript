# Embedded destination implementation plan

> [Resolve the same appendix from a link and a bookmark](../notes/2026-12-19-interactive-actions-and-stamps.md#check-a-review-menu-after-stamp-removal).
> Check the page in the child, then request a missing final page at step 1.

> `n4mi.2` shipped in `1b3461ab`. See [embedded destination checks](../notes/2026-12-19-interactive-actions-and-stamps.md#embedded-destinations) for passive reads, resolution and failure steps.

Implement [the approved design](../specs/2026-12-07-embedded-targets-design.md) under Beads issue `n4mi.2`.

1. Add save-and-reopen tests for links and bookmarks using a nested fixture with both a name-tree entry and a file-attachment annotation. Verify the raw target path, selected page, and retained unresolved target.
2. Extend the shared action union, parser and encoder. Preserve exact byte keys, named versus explicit destinations, and missing versus false new-window preferences. Bound target dictionaries and detect cycles.
3. Implement explicit in-memory resolution using the existing name-tree, attachment and destination readers. Test parent traversal, missing files, bad attachment bytes, external references and resource limits.
4. Document the API, run typecheck and the full suite on main, then push and close the issue.
