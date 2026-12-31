# Identified text edits

Callers select the existing fragment or paragraph read result. A fragment can replace its text, change its style, or move by a delta in PDF page points. A paragraph can align its lines within the original bounds. Methods edit the document immediately. The enumerable fields continue to describe the original read.

Bind a handle to the page, source streams, Form drawing and encoded glyph ranges. Verify that identity before writing. A stale handle raises `RangeError`. A target composed of incompatible pieces raises `UnsupportedFeatureError`. A refusal must leave saved bytes and live document resources intact.

Preserve text state outside the edit, including the pen position of the next show and the origin used by subsequent relative lines. Paragraph alignment retains line breaks and existing glyph bytes. Joined paragraphs have multiple source rectangles and cannot be aligned as one.

## Verification for kprh.3

Only the flat `GetTextFragments()` results carry edit methods. A successful
write can invalidate other handles into the same source. Resolve fresh
handles before another operation. The original snapshots stay unchanged.
Two source strings can [merge into one readable fragment](../notes/2026-12-23-positioned-text.md#vary-one-glyph-position).
All three fragment edits require a contiguous byte range in one string.
A painted replacement can leave the old `/ActualText` searchable (`e8ur`).
For page-wide cleanup (`kprh.5`), [check the four text-show operators](../notes/2026-12-23-positioned-text.md#verify-page-text-cleanup)
and the scope of shared Form copies.

[Verify occurrence identity and joined paragraph refusals](../notes/2026-12-23-positioned-text.md#check-text-targets-before-and-after-editing).
[Measure the next word and final line](../notes/2026-12-23-positioned-text.md#measure-one-edit-at-a-time) after reopening.
