# Inspect embedded PDF destinations

> [Resolve the same appendix from a link and a bookmark](../notes/2026-12-19-interactive-actions-and-stamps.md#check-a-review-menu-after-stamp-removal).
> Check the page in the child, then request a missing final page at step 1.

> `n4mi.2` shipped in `1b3461ab`. See [embedded destination checks](../notes/2026-12-19-interactive-actions-and-stamps.md#embedded-destinations) for passive reads, resolution and failure steps.
> [Compare `/NM` and numeric positions](../notes/2026-12-19-interactive-actions-and-stamps.md#compare-attachment-names-and-positions)
> after removing a note. Both can resolve to page 1 in different files (`negd`).
> [Remove the page link](../../../README.md#check-links-and-bookmarks-after-applying-a-mark)
> and resolve the bookmark independently. Removing the link leaves
> the embedded file in the catalog.

Links and bookmarks expose a passive `GoToEmbeddedAction` through the existing action API. Its ordered path may ascend to a parent, select a child by its embedded-files name-tree key, or select a file-attachment annotation on a page. Keep named destinations, explicit page views, external file references and the optional new-window flag when saving.

`Document.ResolveEmbeddedDestination(action)` walks only attachments available in memory. A successful result identifies the destination document and page. An unresolved result identifies the step and reason, including a missing attachment or an unavailable external root. Ordinary action reads do not decode attachments. Nested reads use the source document’s load policy.

The wire forms for the destination, root file and target path follow Tables 201 and 202. Public page and annotation positions are one-based. A child obtained through the resolver retains its parent context for subsequent inspections. [ISO 32000-1, §12.6.4.4](https://opensource.adobe.com/dc-acrobat-sdk-docs/standards/pdfstandards/pdf/PDF32000_2008.pdf#page=428)
