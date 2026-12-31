# Java bookmark XML interchange

> [Compare three identical child titles](../notes/2026-12-19-interactive-actions-and-stamps.md#check-a-review-menu-after-stamp-removal).
> The export paths distinguish actions that import as plain headings.

> `n4mi.4` shipped in `cea1d5d2`. See [Java XML checks](../notes/2026-12-19-interactive-actions-and-stamps.md#java-bookmark-xml) for fixture results and loss paths.
> A [named attachment selector](../notes/2026-12-19-interactive-actions-and-stamps.md#compare-attachment-names-and-positions)
> can survive PDF edits but is lost when projecting the bookmark to a page number.
> [Compare GoToE and Named actions](../notes/2026-12-19-interactive-actions-and-stamps.md#follow-actions-through-a-redaction).
> Accepting the losses exports headings with page zero. The importer
> receives no action data to restore.

> `eti2` keeps the Java format separate from the C# and C++ title trees.
> See [shared import checks and format differences](../notes/2026-12-18-bookmark-interchange.md).

Exchange the tree written and read by the pinned Java PdfBookmarkEditor. Preserve title text, order, hierarchy, and 1-based local pages. An import appends to the receiving document. Existing bookmark objects retain their identity and properties.

The document methods return structured losses with a 1-based sibling-index path, title, and reason. Export withholds XML and import appends nothing when losses exist unless the caller passes `{ allowLoss: true }`. Local pages use Java’s default XYZ view. Preserve a named target’s resolved page where available and report the name loss. Report unsupported actions, view parameters and presentation details that cannot travel in the format.

Use the repository XML parser and document load limits. Verify both directions with independent Java fixtures.
