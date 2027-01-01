# Stream ordinary full saves to disk

> [Check publication and
> reopening](../notes/2026-12-19-whole-document-merge.md#check-publication-and-reopening).
> Verify the ten-digit object offset limit separately from the final `startxref` position.

> `qgqh.5` · [File output and buffering](../../../README.md#write-a-pdf-to-disk)
> · [Current verification checks](../notes/2026-12-19-whole-document-merge.md#large-file-checks)

For an ordinary, unencrypted full save, `Document.WriteTo(path)` writes classic PDF objects and records their byte positions in the staging file. Copy an unchanged file-backed stream in bounded chunks. A caller's edits to a materialized stream take precedence. Flush the complete file before renaming it over the destination and remove the staging file on failure.

The public byte-returning save API and specialized save modes continue to use their existing paths. Extending compressed and encrypted output would also require testing object-stream offsets and cipher behavior. The ordinary full-save writer supplies the output path needed for the planned large-file merge.
