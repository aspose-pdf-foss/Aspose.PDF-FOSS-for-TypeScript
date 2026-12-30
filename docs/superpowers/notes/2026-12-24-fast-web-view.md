# Verify Fast Web View output

Epic `cu8` introduced classic linearization. The writer now also supports
[compressed sections](2026-12-17-secure-input-trust-and-output.md#h1--compressed-fast-web-view).
Run the [classic example](../../../README.md#save-and-check-a-fast-web-view-pdf)
and repeat with `compressed: true`. Use the same input for each save.
Write each result to `report-web.pdf` before running both qpdf commands.
Look for confirmation of linearization in the output as well as status 0.

```sh
npm test -- test/linearize test/control-save.test.ts test/readme-api.test.ts
qpdf --check report-web.pdf
qpdf --check-linearization report-web.pdf
```

## Check the input and the saved bytes

| Check | Expected result |
|---|---|
| Header (`cu8.1`) | [`IsLinearized`](../../../src/xref.ts) examines the first object within 1,024 bytes. The new document reports false, the reopened output true. The [synthetic header](../../../test/linearize.test.ts) tests detection without a valid layout. |
| Save options (`cu8.2`) | Require pages and a plaintext full rewrite. Reject encryption, incremental output and `streamFilter`. Use `encrypt: false` to remove input encryption. Compression requires PDF 1.5 or later and excludes a PDF/A-1 declaration. |
| Page groups (`cu8.3`) | Compare [one page, several pages and a shared font](../../../test/linearize-partition.test.ts). Inspect the actual output too. [`computeLinearLayout`](../../../src/linearize.ts) groups page-private objects and collects resources shared only among later pages separately. |
| Offsets (`cu8.4`) | Final `startxref` points to the front section. Its `/Prev` points forward to the main section. `/T` locates the first main table entry for classic output or the main cross-reference stream object for compressed output. |
| Primary hints (`cu8.5`) | `/H` gives the hint object's offset and full span. Decode its stream before using `/S` to find the shared-object table after the page-offset table. [Packing and hint compression](2026-12-17-secure-input-trust-and-output.md#object-packing-and-hint-streams) are independent. |
| Reopen (`cu8.6`) | Require `linearized` and no `errors`. Verify both page texts, count, order and resources. Two entries in `Revisions` are expected for the initial layout. |

## Reproduce the measurements

On Node.js 24.16.0 and qpdf 12.3.2, both qpdf commands exited 0 on all
four files. The [built-in verifier](../../../src/linearize.ts) returned
`{ linearized: true, errors: [] }` for each. Save the [packing list](../../../README.md#create-a-tagged-pdf)
with the same options to exercise tags. Its three lines survived in
structure order in both layouts.

| Input | Object packing | Bytes (`/L`) | First page object (`/O`) | End of first page section (`/E`) | `/H` offset and span |
|---|---|---:|---:|---:|---|
| Overview and Details | Off | 1,416 | 3 | 925 | 354, 124 |
| Overview and Details | On | 1,577 | 11 | 1,001 | 341, 125 |
| Packing list | Off | 3,167 | 3 | 1,358 | 407, 127 |
| Packing list | On | 2,987 | 20 | 1,414 | 372, 128 |

These are sample sizes. The compressed version of the short untagged
document grew. Check offsets against the bytes from the current run.

Append a single newline byte to a copy of the first file. Header detection
still succeeded, but the verifier reported `/L 1416 != file length 1417`.
For independent failure cases, run the [offset and hint mutations](../../../test/linearize-serialize.test.ts)
and the [compressed reference check](../../../test/linearize-compressed.test.ts).
The latter suite also reads the first page using the prefix through `/E`.
Check [tag ownership and accessibility](2026-12-24-tagged-pdf.md) separately.

## Check the version and page count

Use the two-page Overview and Details file in each layout. Start each
check with fresh bytes. Change one digit in the first dictionary so
the file length, object offsets and page tree all stay intact.

| Change | Built-in checks | qpdf 12.3.2 `--check-linearization` |
|---|---|---|
| None | Header true, no errors | No linearization errors, status 0 |
| `/Linearized 1` to `/Linearized 0` | Header true, no errors | Reports the file is not linearized, status 0 (`vt0t`) |
| `/N 2` to `/N 1` | Header true, no errors | Warns that `/N` disagrees with the page count, status 3 (`x9z7`) |

[`IsLinearized`](../../../src/xref.ts) and [`verifyLinearization`](../../../src/linearize.ts)
both search for text in a 1,024-byte window. Even an ordinary catalog
containing the literal string `(/Linearized)` can set both flags. The
verifier reports missing fields in that case. In the page-count case
it reads the declared number of hint rows. Compare `/N` with
`Document.Open(bytes).Pages.length` separately.

## Check a paginated flow

Save the [dispatch example](../../../README.md#build-multi-column-flow-layouts)
in both layouts. The heading moves within page one and the explicit
column break creates page two. [Check both pages](2026-12-30-flow-layout.md#follow-the-column-breaks)
after reopening, including the nested list. Both layouts passed the
built-in checks and both qpdf commands on 30 December 2026.

| Object packing | Bytes (`/L`) | First page (`/O`) | End (`/E`) | Hint offset and span (`/H`) |
|---|---:|---:|---:|---|
| Off | 6,578 | 3 | 1,758 | 456, 132 |
| On | 4,893 | 47 | 1,694 | 381, 132 |

The hint span stayed at 132 bytes while the file shrank by 1,685 bytes.
Compare with the short untagged file above before choosing a layout on
size grounds.

## Check the first shared object offset

Use [`packedSectionsDoc()`](../../../test/helpers/build-linear-fixtures.ts).
Pages two and three share fonts that page one never uses. This exercises
the second part of the shared-object table. A single font shared by
all pages lives in the first page block and leaves this offset zero.

Read the stream at `/H[0]` and take `/Length` bytes of payload. Inflate
it if the dictionary names `/FlateDecode`. At decoded byte `/S`, read two
unsigned 32-bit big-endian integers, the first later shared object number
and its adjusted offset. Add **the full object span** `/H[1]` to the
offset to recover the file position. Check it against the object's
cross-reference row. These values came from the [same fixture in both layouts](2026-12-17-secure-input-trust-and-output.md#inspect-the-streams).

| Hints | `/S` | Object | Adjusted offset | `/H[1]` | File position |
|---|---:|---:|---:|---:|---:|
| Raw, classic tables | 47 | 15 | 1,471 | 134 | 1,605 |
| Flate, packed sections | 45 | 7 | 1,702 | 139 | 1,841 |

For a negative check, change just the raw table's offset at `/S + 4`
from 1,471 to 1,472. On 26 December 2026, qpdf 12.3.2 reported 1,606
against 1,605 and exited with status 3. [`verifyLinearization`](../../../src/linearize.ts)
still returned `{ linearized: true, errors: [] }`. It checks that the
object exists but skips this offset comparison (`iw2f`).
