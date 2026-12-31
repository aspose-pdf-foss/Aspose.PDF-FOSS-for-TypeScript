# Opt-in marked-content text extraction

> `kprh.1` · [Match marked content to glyphs and check the saved replacement](../notes/2026-12-23-positioned-text.md#check-text-targets-before-and-after-editing).
> [Compare clipping and search bounds](../notes/2026-12-23-positioned-text.md#compare-replacement-bounds)
> on the same span, then check a structure element separately.

Callers can request `{ actualText: true }` on `Page.GetText` and `Page.Search`. A replacement covers its enclosing marked sequence, including nested content and glyphs painted by Forms. Search for any part of a replacement returns the glyphs and line boxes for the whole span. The default read path and all editing operations use decoded glyph text. A glyph replacement can leave the old semantic label in place (`e8ur`).
For the separate page-wide operation (`kprh.5`), [check text cleanup](../notes/2026-12-23-positioned-text.md#verify-page-text-cleanup)
on shared Forms and marked sequences.

1. Exercise both public methods with inline and named property lists, nested and adjacent spans, multi-line replacements and repeated Form invocations. Check raw glyph geometry and edit behavior on the same fixtures.
2. Track the enclosing replacement by occurrence during the content walk. Use the existing line layout for placement and share the semantic text and provenance between extraction and search.
3. Document the option, run the focused tests, typecheck and full suite, then verify on main before closing the issue.
