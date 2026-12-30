# Contextual text records implementation plan

> For `2fen.2`, [check a match inside the page text](../notes/2026-12-30-content-exchange.md#locate-a-word-or-phrase).
> Offsets count UTF-16 code units and the context length counts code points.

`ExportTextRecords` returns versioned JSON-ready data. `ExportTextRecordsCsv`
serializes the same rows as CSV. With a query they return search matches,
and with no query they return Unicode word segments. Offsets index the
assembled text of each source page.

1. Add public tests for repeated matches, one-based page numbers, Unicode
   word boundaries and context, CSV quoting and rotated text geometry.
2. Share page search layout and match ranges with `textedit.ts`. Preserve
   full Unicode characters when moving the search index or slicing context.
   Project glyphs to page-space rectangles with the existing glyph transform.
3. Document the schema, run focused regression tests and verify both quality
   gates on main before closing `2fen.2`.
