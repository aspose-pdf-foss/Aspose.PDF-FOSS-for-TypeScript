# Annotation import preview (r9r0.1)

A reviewer may add a cover page or start from the same PDF as another
reviewer. The destination needs a way to identify each proposed annotation
and resolve name conflicts before any PDF objects are copied.

`Document.PreviewAnnotationImport` accepts an ordered array of source
documents with optional one-based source-to-destination page maps. The
source array index, original page number and raw annotation slot identify
each candidate independently of PDF object numbers and annotation names.
Visit mapped source pages in numeric order so map insertion order cannot
change which comment keeps a name.

Reject invalid page numbers. Report missing pages, malformed entries,
repeated references within a page, widgets and filter mismatches. Apply
subtype and author filters independently to each annotation. Only selected
names compete with existing or previously selected names on the destination
page. Keep unnamed annotations unnamed. Default to skipping conflicts and
offer deterministic suffixes starting at `-2`.

Return detached data. Do not allocate PDF objects, assign names or follow
page content, appearance or relationship graphs. The [copy stage](2026-12-21-review-import-design.md)
repeats selection and checks relationships before writing. A proposed
item can still be skipped as `unsupportedSubtype` or `orphanPopup`.
See the [combined checks](../notes/2026-12-21-review-consolidation.md).
