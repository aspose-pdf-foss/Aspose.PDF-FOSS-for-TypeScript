# Resolve text selected by markup (r9r0.3)

A reviewer needs the selected words alongside the author's comment.
`MarkupAnnotation.GetMarkedText()` returns a string. `InspectMarkedText()`
returns the same text, the optional comment from `/Contents`, mapping
spans and indexes of invalid quadrilaterals. Both reads require one
owning page and respect the page's optional content visibility by default.

Read each eight-number group independently. Sort its corners into convex
perimeter order and skip invalid groups without shifting later groups.
Use the current points even if the appearance or rectangle is stale.
Select a physical glyph occurrence once when its transformed cell has
positive overlap with any quad. For a zero-area cell, test its midpoint
and report the containing fragment's bounds as uncertain.

Use page reading order. Preserve a whole ligature and one half-open
UTF-16 range per glyph. Keep unmapped glyphs in layout to account for
their advance and report zero-length spans. Label inserted spacing,
guessed character mappings and missing characters so the caller can
review the evidence. Never synthesize page text from the comment.
