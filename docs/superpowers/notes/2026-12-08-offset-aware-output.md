# Large classic file output verification

For `qgqh.5`, compare [the ordinary full write](../../../README.md#read-and-write-large-pdfs)
with [buffered saves and streamed merges](2026-12-19-whole-document-merge.md#large-file-checks).
The classic ten-digit limit applies to individual object offsets.

On Windows x64 with Node 24.16.0, a sparse input contained one page and an
opaque stream of 2 GiB plus 17 bytes. Its final four bytes spelled `last`.
The writer process opened the input with `Document.OpenFile` and explicitly
lifted `maxFileBytes` and `maxObjectBytes`. A catalog reference made the
stream reachable before `WriteTo` wrote to a separate file.

The output measured 2,147,484,284 bytes. Reopening it gave an xref offset of
2,147,484,062 and returned the original page and title without recovery.
qpdf 12.3.2 passed `--check` and reported one page with `--show-npages`.
The writer's peak RSS was 232,320 KiB, measured with
`process.resourceUsage().maxRSS` after closing the input. The peak before
opening was 115,944 KiB. Fixture construction and qpdf ran outside the
measured process.
