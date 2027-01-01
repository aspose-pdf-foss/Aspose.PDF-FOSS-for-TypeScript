# Seekable input for large files

> [Compare per-input and combined
> thresholds](../notes/2026-12-19-whole-document-merge.md#check-publication-and-reopening).
> Reopening the merged output can require a larger file limit.

> `qgqh.4` · [Input limits and reader lifetime](../../../README.md#read-and-write-large-pdfs)
> · [Current verification checks](../notes/2026-12-19-whole-document-merge.md#large-file-checks)

`Document.OpenFile` automatically opens regular files of 64 MiB or more through a synchronous seekable source. The document owns its file descriptor. `doc.Close()` releases it and is safe to repeat. Byte-backed documents and small files retain their existing lifetimes.

Use the existing xref, lexer, and object grammar in absolute file coordinates. Cache a bounded input window. Read a stream dictionary and its boundary during open, then materialize its opaque payload only when requested. A loaded stream keeps its writable byte array so edits survive a save. Source-specific operations such as incremental signing can request a complete byte image when they need it. Preserve load limits, object-stream decoding, encryption and damage recovery. Recovery may take a whole-file snapshot when its size is representable and within policy.

The alternative of an explicit seekable option would keep a single lifetime for existing file callers. Automatic selection follows the C# reader and benefits those callers without changing their open calls. A whole-file read for every input also keeps today's lifetime but retains the full byte image even when most of it is never used.

Compare metadata, pages, saved bytes and revision offsets across the two input paths. Measure peak resident memory in separate processes opening the same PDF with a large opaque stream.
