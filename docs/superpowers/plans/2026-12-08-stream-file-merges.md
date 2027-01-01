# Stream eligible file merges implementation plan

> [Check publication and
> reopening](../notes/2026-12-19-whole-document-merge.md#check-publication-and-reopening) with
> exclusive output and separate input and output limits.

> `qgqh.6` · [File thresholds and fallback options](../../../README.md#merge-pdf-files-on-disk)
> · [Current verification checks](../notes/2026-12-19-whole-document-merge.md#large-file-checks)
> · [Repeated input at the 64 MiB boundary](../notes/2026-12-19-whole-document-merge.md#merge-the-same-file-twice)
> (`hkyg`). Count each occurrence for both page order and total input size.

1. Reuse the document merge graph with private, file-backed payloads for the duration of a file merge. Preserve the lifetime and byte ownership of public in-memory merges.
2. Extend the async atomic file publisher to consume the existing classic sink while preserving exclusive creation, permissions and cleanup. Integrate the Node helper, detect file identity and combined size, and close every input on success or error.
3. Check preservation and byte parity against the existing merge, exercise eligibility and failure paths, and verify a multi-gigabyte result with qpdf. Document restrictions and run the project's quality gates.
