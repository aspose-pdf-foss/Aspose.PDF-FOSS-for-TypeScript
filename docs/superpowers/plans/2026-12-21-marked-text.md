# Selected markup text implementation plan (r9r0.3)

Exercise all four markup kinds against the public API on authored and
reopened PDFs. Include reversed and overlapping quads, repeated words,
rotated baselines, repeated form placements, ligatures, unmapped codes,
zero-width glyphs, hidden layers and malformed selections.

Share convex quad normalization with text links. Preserve link rectangle
checks. Track unresolved simple-font differences during decoding. Use
the content visitor and transformed glyph corners to select runs, then
the existing line layout to assign reading order and UTF-16 offsets.
Fill fragment bounds after selection so equal positions retain content
order.

Verify unchanged saved bytes, separate comments and ownership errors.
Check font, text link, annotation and README regressions and the source
module inventory. Run typechecking and the full suite on merged main.
