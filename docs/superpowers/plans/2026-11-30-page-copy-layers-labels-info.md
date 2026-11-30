# Page-copy implementation plan

Implement the [approved catalog-copy design](../specs/2026-11-30-page-copy-layers-labels-info-design.md) for Beads wfgf.3.

1. Reproduce the failures through extraction, merge and insertion. Reopen the saved PDFs to check rendered marks, editable layers, page labels, tags and trailer Info.
2. Register reachable optional-content groups using the importer's reference map. Translate default visibility and usage applications to the copied groups.
3. Rebuild page-label ranges in output order. Copy the source Info dictionary and its values on extraction.
4. Update the public API documentation, obtain an independent code review and run the repository quality gates on main.
