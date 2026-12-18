# Java bookmark XML interchange

> `eti2` keeps the Java format separate from the C# and C++ title trees.
> See [shared import checks and format differences](../notes/2026-12-18-bookmark-interchange.md).

Exchange the tree written and read by the pinned Java PdfBookmarkEditor. Preserve title text, order, hierarchy, and 1-based local pages. An import appends to the receiving document. Existing bookmark objects retain their identity and properties.

The document methods return structured losses with a 1-based sibling-index path, title, and reason. Export withholds XML and import appends nothing when losses exist unless the caller passes `{ allowLoss: true }`. Local pages use Java’s default XYZ view. Preserve a named target’s resolved page where available and report the name loss. Report unsupported actions, view parameters and presentation details that cannot travel in the format.

Use the repository XML parser and document load limits. Verify both directions with independent Java fixtures.
