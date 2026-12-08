# Stream eligible file merges implementation plan

1. Reuse the document merge graph with private, file-backed payloads for the duration of a file merge. Preserve the lifetime and byte ownership of public in-memory merges.
2. Extend the async atomic file publisher to consume the existing classic sink while preserving exclusive creation, permissions and cleanup. Integrate the Node helper, detect file identity and combined size, and close every input on success or error.
3. Check preservation and byte parity against the existing merge, exercise eligibility and failure paths, and verify a multi-gigabyte result with qpdf. Document restrictions and run the project's quality gates.
