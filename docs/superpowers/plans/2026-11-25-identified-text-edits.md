# Identified text edits implementation plan

> `kprh.3` · [Verify occurrence identity and joined paragraph refusals](../notes/2026-12-23-positioned-text.md#check-text-targets-before-and-after-editing).
> [Measure the next word and final line](../notes/2026-12-23-positioned-text.md#measure-one-edit-at-a-time) after reopening.
> [Change the spacing between two source strings](../notes/2026-12-23-positioned-text.md#vary-one-glyph-position)
> and check when the first fragment becomes independently editable.

[Approved design](../specs/2026-11-25-identified-text-edits-design.md)

1. Test duplicate occurrences, neighboring geometry, paragraph alignment, stale and multi-part handles and rollback through the public read methods.
2. Capture provenance while assembling fragments. Share source verification with path editing and use the resolved glyph addresses in the replacement and restyle planner.
3. Apply movement and alignment through compensated show-operator edits. Bind paragraph targets before exposing mutable line and fragment snapshots.
4. Verify focused regressions, update API documentation, integrate on main and run both repository gates before closing the issue.
