# Reversible content stamp edits (r9r0.5)

A page edit addresses all placements with one typed ID. A numeric ID and
its decimal string are distinct. Return the number of placements changed.
Repeated requests for the same position or visibility are no-ops. Refuse
overlapping identities or unsupported wrappers before publishing any edits.

The [C++ editor](https://github.com/aspose-pdf-foss/Aspose.PDF-FOSS-for-Cpp/blob/db3c09f3f4226369d2d5bf5f355a50a4e17b4402/src/public/document.cpp#L14007)
computes translation from the stored anchor on every move. Keep its original
X and Y, update Dx, Dy and Hidden, then replace the matching graphics
header. The original drawing and its closing graphics and marked-content
operators stay in place. Preserve bytes outside each selected interval.

Record the author's anchor on new TypeScript placement streams. Recover
the text origin or placement corner for older files when possible. Keep
the original drawing inside one graphics-state wrapper. Each edit replaces
that wrapper. Restore the original bytes at zero offset when visible.
An empty clip hides artwork while preserving tags and recoverable content.

Use the inventory's joined token stream to verify scope balance and locate
edits across stream boundaries. Stage changed bytes per original stream
slot, then attach fresh streams through a new page-local contents array.
Removal releases only the deleted marked-content references. Unrelated
pages, resource dictionaries and content streams keep their identities.
