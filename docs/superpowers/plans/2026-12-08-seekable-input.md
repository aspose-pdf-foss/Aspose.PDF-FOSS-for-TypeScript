# Implement seekable PDF input

> [Compare per-input and combined
> thresholds](../notes/2026-12-19-whole-document-merge.md#check-publication-and-reopening).
> Reopening the merged output can require a larger file limit.

> `qgqh.4` · [Input limits and reader lifetime](../../../README.md#read-and-write-large-pdfs)
> · [Current verification checks](../notes/2026-12-19-whole-document-merge.md#large-file-checks)

1. Implement a descriptor-owned source with bounded reads, absolute offsets, stable deferred stream bytes, and deterministic close. Exercise the lexer and object parser at window boundaries and after close.
2. Read xref tables and streams through the same source. Connect the existing document build and recovery paths, preserve the original source for revision-aware operations, and select file backing at the 64 MiB threshold.
3. Check public file opening, reading, mutation, saving, closing and recovery against byte-backed documents. Measure peak memory in fresh processes, document the lifetime and measured results, and run both repository quality gates.
