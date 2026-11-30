# Existing text links implementation plan

Implement the [text-link design](../specs/2026-11-30-existing-text-links-design.md) for Beads `wfgf.5`.

1. Add round-trip tests for auto-detected URLs and emails, repeated literal phrases, a rotated text matrix, read-only preview, and repeated application.
2. Match text with the existing text extraction and glyph provenance. Use the glyph transforms to construct PDF link hit regions. Give each decision a page number, matched text, disposition, and a reason where the match is ambiguous or conflicts.
3. Classify existing link annotations by geometry and target before mutation. Test preservation by default, explicit replacement of a single matching annotation, and refusal to replace a partial or competing overlap. Validate inputs and target pages before writing annotations.
4. Expose the two methods on Document and document their options, counts and examples. Run the focused tests, get an independent review, and run the repository quality gates on main before closing the issue.
