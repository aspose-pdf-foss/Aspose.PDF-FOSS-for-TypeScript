# Content stamp inventory (r9r0.4)

Keep the existing `Page.GetContentStamps()` result shape and include both
stream dictionary identities and C++ marked text placements in paint order.
Expose the additional information through `Page.InspectContentStamps()`.
Numeric and string IDs are distinct. Mark every occurrence of a repeated
ID. Separately flag overlapping placements so an editor can distinguish
two independently addressable marks from two claims over the same content.

The [C++ writer](https://github.com/aspose-pdf-foss/Aspose.PDF-FOSS-for-Cpp/blob/db3c09f3f4226369d2d5bf5f355a50a4e17b4402/src/public/document.cpp#L4639)
stores the integer StampId, X, Y, Dx, Dy and Hidden in a property list on
an AspStamp BDC. Its [editor](https://github.com/aspose-pdf-foss/Aspose.PDF-FOSS-for-Cpp/blob/db3c09f3f4226369d2d5bf5f355a50a4e17b4402/src/public/document.cpp#L13599)
retains the original position and updates offsets and visibility. Read
these values from tokens. Keep each block's opening and closing operator
addresses, including when a page splits a scope across content streams.

Read page content under the document limits. Exclude malformed blocks and
report diagnostics. Keep existing stream IDs available if a content filter
is unsupported. Inspection leaves page programs and structure trees intact.
The [editor](2026-12-21-content-stamp-edits-design.md) uses these locations
to move, hide, show or remove whole TypeScript placements and individual
C++ blocks. Removing a block preserves unrelated bytes in the same stream.
