# Reading-order records implementation plan

`Document.ExportReadingOrder({ includeAssets? })` returns versioned records
and optional figure files. Locations contain one-based page numbers and PDF
page-space bounds. Tagged records follow the tag tree and untagged records use
the inferred document model and displayed page positions.

1. Add failing public API tests for a tagged document, a tag spanning pages
   and an untagged page with interleaved text and repeated image placements.
2. Record source locations during the existing document-model walk only when
   the export requests them. Project the nodes into plain records with text,
   list items, table cells and figure alt text. Encode figure assets on request.
3. Document the schema and run the focused and full checks. Verify typecheck
   and the full test suite on main before closing the issue.
