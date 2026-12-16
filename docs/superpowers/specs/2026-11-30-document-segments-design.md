# Document segments (q13b.2)

> Implemented in `d0726429`. See the [split examples](../../../README.md#split-documents-into-segments)
> and [reopened segment checks](../notes/2026-12-16-scan-workflows.md#segmentation).
> Split archives reuse the same source groups through `splitPageGroups`.

`Document.SplitBy(options)` discovers boundaries in source order and returns a `DocumentSegment[]`. Each segment holds a new document and its 1-based physical source page numbers.

## Section starts

Bookmark and text matches mark the first page of a section. Preserve the preamble as its own segment. With no match, copy the entire nonempty input. An empty document has no segments.

Bookmark depth is exact, with top-level bookmarks at depth 1. Follow local destinations, including named destinations and GoTo actions. A shared page object resolves to its first occurrence, consistent with `GetOutlines`. Text matching operates on `Page.GetText()` independently for each page, with case-sensitive substring semantics for strings and JavaScript matching semantics for regular expressions.

## Blank sheets

Use the scan inspector's render settings and near-white tolerance. One run of blank sheets separates two content ranges. Omit these sheets by default. When requested, attach interior separator runs to the previous or next range. Leading and trailing runs have only one neighbor. All-blank input produces no default output, or one retained range.

## Page copying

Complete boundary discovery before copying. Pass each range to `ExtractPages` to reuse its handling of local navigation, editable fields, layers, labels, metadata and tagged structure. This keeps each output self-contained. Blank discovery needs only a render and a threshold test per page, so it skips the scan inspector's duplicate hashing and comparison.
