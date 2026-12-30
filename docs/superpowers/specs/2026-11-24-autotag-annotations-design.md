# Annotation reading order in AutoTag

> `blmd.2` retains a repeated header if an annotation overlaps it.
> See the [linked header check](../notes/2026-12-18-accessible-structure.md).

Set /Tabs /S on pages with annotations. Reuse the structure writer for Link, Form (widget) and Annot roles. Attach a link to the paragraph, heading or table cell covering its anchor. Order links within a text region by their position. Append unmatched annotations in their original page order, before advancing to the next page.

Keep valid existing structure ownership during forced re-tagging and count newly tagged annotations. Annotation object references and parent-tree entries must agree after saving and reopening. Popup windows, printer marks and annotations hidden from the reader do not gain semantic elements. Use the page containing the annotation to handle an omitted /P. Compare extracted text and rendered pixels across the operation.

## Verification for 4qhc.3

[Inspect a linked list item](../notes/2026-11-24-autotag-inference-verification.md#compare-the-order-book) and [check a printer mark on a tagged page](../notes/2026-11-24-review-prepress-verification.md#inspect-a-resized-proof).

Tab order applies to a page with annotations even when every entry is
skipped. Widget owners use `Form`. Popups, printer and trapping marks,
invisible or hidden entries and zero-area point widgets are excluded.
A NoView annotation can participate when ToggleNoView is set. Use link
quad points to exclude gaps inside the rectangle. A forced pass can
repair a missing object reference without allocating another owner.

[Inspect object references and tab order](../notes/2026-11-24-autotag-inference-verification.md#check-annotation-ownership).
