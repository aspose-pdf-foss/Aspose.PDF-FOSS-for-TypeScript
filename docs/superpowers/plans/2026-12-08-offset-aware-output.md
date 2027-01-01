# Offset-aware file output implementation plan

> [Check publication and
> reopening](../notes/2026-12-19-whole-document-merge.md#check-publication-and-reopening).
> Verify the ten-digit object offset limit separately from the final `startxref` position.

> `qgqh.5` · [File output and buffering](../../../README.md#write-a-pdf-to-disk)
> · [Current verification checks](../notes/2026-12-19-whole-document-merge.md#large-file-checks)

1. Exercise classic serialization against a sink that records positions. Share the classic layout with the byte writer, stream unchanged payloads in bounded pieces, and verify exact cross-reference offsets above 2 GiB and the ten-digit entry limit.
2. Connect ordinary full saves to the staged file writer. Preserve signature, encryption, compression, incremental and linearization behavior through the existing save path. Verify byte parity, callbacks, same-path replacement, and cleanup when a read or write fails partway through.
3. Document the eligible saves and memory behavior. Run the TypeScript compiler and full test suite before closing the issue.
