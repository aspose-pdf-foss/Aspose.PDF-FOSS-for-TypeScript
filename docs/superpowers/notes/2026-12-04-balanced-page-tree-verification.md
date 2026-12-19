# Balanced page-tree fanout measurements

For `y8zk.5`, see [how to enable balancing](../../../README.md#balance-the-page-tree-on-save)
and the [current save and reopen checks](2026-12-19-page-layout-and-output.md#balanced-page-trees).
The fanouts below compare benchmark candidates. The public option is a
boolean and the writer uses 32 when enabled.

The opt-in writer uses at most **32 children per node**. On 8,192 synthetic pages, this reduced the mean number of child references examined by a count-guided lookup from 4,096.5 to 37.5 and added 39,456 bytes (5.1%) to classic output. Fanout 16 saved another 10.5 references per lookup at the cost of 29,896 more bytes. Fanout 64 saved 16,728 bytes and raised the mean to 66.5 references. The two content-heavy documents gained less than 0.04% in classic file size at 32. Poppler timings give little reason to enable balancing automatically.

| Corpus | Max kids | Classic bytes | Compressed bytes | Mean child refs | Poppler ms |
|---|---:|---:|---:|---:|---:|
| Synthetic | Flat | 767,031 | 102,980 | 4,096.5 | 56.1 |
| | 8 | 899,959 | 119,437 | 19.5 | 59.4 |
| | 16 | 836,383 | 111,712 | 27.0 | 57.4 |
| | **32** | **806,487** | **107,670** | **37.5** | **57.1** |
| | 64 | 789,759 | 104,353 | 66.5 | 54.0 |
| Word merge | Flat | 19,683,791 | 18,172,273 | 256.5 | 36.6 |
| | 8 | 19,698,207 | 18,178,506 | 13.5 | 36.6 |
| | 16 | 19,694,067 | 18,177,950 | 18.5 | 36.4 |
| | **32** | **19,683,840** | **18,174,539** | **25.0** | **38.1** |
| | 64 | 19,682,562 | 18,174,265 | 37.0 | 36.9 |
| Everything curl | Flat | 14,726,027 | 5,684,063 | 255.5 | 58.8 |
| | 8 | 14,783,110 | 5,683,458 | 13.5 | 58.1 |
| | 16 | 14,779,094 | 5,683,262 | 18.4 | 59.7 |
| | **32** | **14,731,370** | **5,685,849** | **24.9** | **57.7** |
| | 64 | 14,730,078 | 5,685,768 | 36.9 | 58.3 |

## Reader checks

qpdf checked the classic, compressed and linearized balanced output of a 1,501-page document. Poppler also checked four one-page fixtures where a leaf or intermediate node supplied a literal null or missing reference for inherited attributes. In all twelve balanced outputs, `pdfinfo` reported the source rotation of 90°, MediaBox `[0 0 200 300]` and CropBox `[5 10 150 280]`. `pdftotext` recovered the same text through the inherited font resources.

## Reproduce

Run `node --import tsx scripts/bench-balanced-page-tree.ts` from the repository root with Poppler's `pdfinfo` on PATH, or set `PDFINFO` to its executable path. The default inputs are 8,192 numbered blank pages and a 512-page merge alternating the two Word 2010 revisions in `test/fixtures/compare/`. An optional PDF path adds a corpus. The book used here was the 510-page November 2023 Chromium/Skia PDF (SHA-256 `43d7e4150d341134ac58f55a9224e9b3bb68e84307500fb6ed2acc8fb1cbe8e1`). The benchmark imports its pages through `Document.Merge` to obtain the flat control.

Node 24.16.0 and Poppler 23.08.0 ran on Windows 10.0.26300, Core i5-9600K. All candidates use the library's serializer. Balanced candidates also use its tree builder. The blank pages inherit an empty resource dictionary from the root, and all five classic synthetic PDFs passed `qpdf --check` with qpdf 12.3.2. Mean child refs is an exact average over the reopened tree for a reader that scans each child array from the left and skips subtrees by their page count.

Poppler time is the median of 31 fresh `pdfinfo -f N -l N -box` processes per classic file. All candidates use the same seeded random page numbers with rotating execution order. Each file had a warm-up lookup. Times include process startup, file open and box retrieval with a warm filesystem cache. Rendering and network reads were outside this measurement. The TypeScript reader builds its page array at open. Its subsequent random `Pages[i].Number` accesses took 1.7–3.6 ns each in this run and require one array lookup at every fanout.
