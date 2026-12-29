# Verifying a file merge across 2 GiB

For a smaller check of the selection threshold, [merge a 32 MiB file
twice](2026-12-19-whole-document-merge.md#merge-the-same-file-twice).
To compare buffered and file-backed output, [use two different chapters](2026-12-19-whole-document-merge.md#compare-merged-metadata)
and verify bookmarks, attachments and metadata after reopening.
The measurements below cover large offsets and memory use.

On Windows x64 with Node 24.16.0, merging two 1,073,742,497-byte inputs
produced a 2,147,484,831-byte PDF with its final xref at byte 2,147,484,581.
The merge took 7.03 seconds. The worker's peak RSS was 111,296 KiB after
loading the library and 226,096 KiB after merging.

qpdf 12.3.2 read both pages in argument order. The SHA-256 digests of the
images it extracted matched the corresponding source samples.

| Page | MediaBox | Image SHA-256 |
| --- | --- | --- |
| 1 | `[0 0 420 297]` | `d2345adae94cd83ab86bb1c37913c8f4b723f581bba1bf4ee1152f1853d18ca7` |
| 2 | `[0 0 297 420]` | `c1b0858cd651e2ed59f427d676fb6c6e38664a850d02fd67c86812d2d7099358` |

Only the two inputs and the final PDF remained when the merge returned.
The benchmark removed its temporary directory and exited successfully.

## Repeat measurement

On 2026-12-19 the same script with Node 24.16.0 and qpdf 12.3.2 on
Windows x64 reproduced the output size, xref offset, page boxes and
both image digests above. The worker reported 124,812 KiB before merging
and 245,400 KiB peak RSS after 31.93 seconds of merging. Timing and
memory vary with the run. Use the page order and extracted samples as
correctness checks. See [streaming eligibility](../../../README.md#merge-pdf-files-on-disk)
and [the smaller boundary tests](2026-12-19-whole-document-merge.md#large-file-checks).

## Reproduction

From the repository root, run `npm run build` and then
`node --import tsx scripts/bench-file-merge.ts`. Put qpdf on the path or set
`QPDF` to its executable. The system temporary directory needs 4.25 GiB free
for two inputs, the output and working space. The script removes its temporary
directory after either success or failure.

Each source page paints a 1 GiB uncompressed grayscale image. The fill byte
differs between the pages and every 1 MiB block contains its sequence number.
The benchmark hashes the bytes as it generates each input. A fresh Node
process loads the compiled package and calls `mergePdfFiles` with finite
`maxFileBytes` and `maxObjectBytes` limits of 1 GiB plus 4 KiB per input.
It reports the peak RSS before the merge and the lifetime peak when the call
returns. Fixture generation and qpdf run outside that process.

The script checks that the output and its final xref start past 2 GiB.
qpdf independently walks the page tree, identifies each page's image and
exports its raw samples. The script checks the two distinct MediaBoxes in
argument order, compares both SHA-256 digests and checks the temporary
directory for leftover staging files.
