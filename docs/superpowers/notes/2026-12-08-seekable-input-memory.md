# Peak memory when opening a PDF

For `qgqh.4`, see [reader lifetime and limits](../../../README.md#read-and-write-large-pdfs).
Check [input size](2026-12-30-resource-limits.md#check-the-first-refusal)
separately from [decoded stream sizes](2026-12-30-resource-limits.md#compare-decoding-and-page-content).
The threshold here applies to one input. [File merges](2026-12-19-whole-document-merge.md#large-file-checks)
can use positional reads for smaller files whose combined size qualifies.
For [`dmin.1`](2026-12-18-migration-and-scope.md#check-the-python-scope-decisions),
the reader still builds the object model at open. The measurements below
isolate the cost of retaining an unread payload.

On Windows x64 with Node 24.16.0, four fresh processes opened PDFs containing
one page, a title and an unread stream. Each process loaded the compiled
library, opened its input, checked the title and page count, and recorded
`process.resourceUsage().maxRSS`. The byte case includes reading the input
buffer from disk. The fixture builder ran in a separate process.

| Unread stream | API | Peak before open (KiB) | Peak after inspection (KiB) |
| --- | --- | ---: | ---: |
| 64 MiB | OpenFile | 108,848 | 109,220 |
| 64 MiB | Open(bytes) | 108,100 | 176,240 |
| 192 MiB | OpenFile | 107,700 | 108,080 |
| 192 MiB | Open(bytes) | 108,576 | 308,704 |

These are process high-water marks for metadata inspection. Reading the
opaque stream or requesting a complete source or output image allocates more
memory. Reproduce from the repository root with `npm run build` followed by
`node --import tsx scripts/bench-seekable.ts`.

A separate Windows x64 check opened a sparse PDF with its classic xref at
byte 2,147,484,127. With the file and object size limits explicitly lifted,
the file reader returned its page and title without recovery.
