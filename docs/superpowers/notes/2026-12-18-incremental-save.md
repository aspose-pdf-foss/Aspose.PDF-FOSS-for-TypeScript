# Incremental save and revision verification

Epic `msdn` covers object comparison, appending, reading the revision chain
and preserving earlier signed bytes. Start with the [unsigned example](../../../README.md#save-an-incremental-revision).
For the current defaults on protected files, see
[signed saves and file output](2026-12-16-signed-saves-and-file-output.md).

## Check an edit at three levels

1. **Bytes** — Save a one-page PDF. Run `turnFirstPage` on those bytes.
   The output starts with every byte of the input. The appended section
   contains the new page dictionary, a classic xref table and a trailer
   whose `/Prev` points to the original xref. Repeat with a compressed base.
2. **Live state** — Save twice from one open document. Both saves use
   the same baseline. To retain both edits, open the first result before
   making the second. With an initial rotation of 0, the
   [comparison example](../../../README.md#inspect-earlier-revisions)
   should report 0 → 90 for the first append and 90 → 180 for the next.
3. **History** — Reopen the last result. For this ordinary three-section
   chain, compare each `length` with the corresponding saved byte count.
   Reopen the prefixes and inspect the rotations. A linearized file can
   have multiple sections on first write. A damaged section can yield an
   estimated end. Neither case supports inferring edits from a count alone.

| Issue | What to verify | Implementation and tests |
|---|---|---|
| `msdn.1` | Reopen with the original credentials and checked layout. Compare both maps through the same serializer. A direct `Dict.set` bypasses mutation tracking. Reordered dictionary keys can cause an extra replacement. | [Design](../specs/2026-09-03-incremental-save-delta-design.md), [plan](../plans/2026-09-03-incremental-save.md), [serializer](../../../src/serialize.ts) |
| `msdn.2` | Separate added, replaced and freed numbers. Keep a replacement's original generation. Increment it for an `f` row. A changed orphan stays in the delta. Removing a page alone leaves its object in the map. | [Comparison](../../../src/incrementaldelta.ts), [delta tests](../../../test/incremental-delta.test.ts), [generation tests](../../../test/incremental.test.ts), [free entries](../../../test/xref-free-entries.test.ts) |
| `msdn.3` | Inspect the live `/Root` and `/Info` references, including a cleared `/Info`. Preserve the base ID and encryption reference where present. Check the source limits before emitting an append. | [Writer](../../../src/incremental.ts), [save tests](../../../test/save-incremental.test.ts), [load limits](../../../test/append-load-limits.test.ts) |
| `msdn.4` | Follow primary `/Prev` links and reverse the walk. Scan from the parsed section end so binary xref data containing `%%EOF` cannot truncate a prefix. A hybrid `/XRefStm` supplements its table. | [Xref reader](../../../src/xref.ts), [revision tests](../../../test/revisions.test.ts) |
| `msdn.5` | Reopen a signed PDF, edit it and verify the earlier signature after one and two appends. Check that the edit persists. An earlier valid digest can coexist with `coversWholeFile: false`. Check DocMDP and FieldMDP separately. | [Save policy](../../../src/document.ts), [signature survival](../../../test/sign-incremental-survival.test.ts), [signature evidence](2026-12-17-signature-evidence-and-edits.md) |

## Compare saved objects

For `msdn.1` through `msdn.3` start with `Document.New(PageFormat.Letter)`.
Save the default one-page output and reopen it. Each row below starts
from a fresh copy. Call `Save({ incremental: true })` and inspect only
the bytes after the 356-byte input. Check the original prefix first.

| Edit | Objects in the append | Output bytes | Reopened result |
|---|---|---:|---|
| None | No objects, `xref` subsection `0 0` | 429 | 0° |
| `doc.Pages[0].Rotate = 90` | 3 | 548 | 90° |
| `doc.Pages[0].Dict.set('Rotate', 90)` | 3 | 548 | 90° |
| Remove and reinsert `Type` in the page dictionary with its original value | 3 | 537 | 0° |
| `doc.AddPage()` | 2 and 4 | 624 | Two pages |

The direct dictionary edit bypasses modification reporting. The
[comparison](../../../src/incrementaldelta.ts) still sees the new
serialized value. Reordering keys also changes the serialized bytes.
Adding a page replaces the page tree node and adds one page object.
In these files the appended trailer carries `/Prev 213`.

Use finite values in quarter turns. With `-90` the saved value is 270.
On a disposable copy, assigning `NaN` or either infinity writes
`/Rotate NaN`. Reopening then reports `object-parse-failure` recovery
and rotation 0 (`0jom`). Check the recovery report before interpreting
an unexpected value as a lost edit.

## Compare two saves with two appends

Run [`turnFirstPage`](../../../README.md#save-an-incremental-revision)
twice, passing the first result to the second call. Start with the same
Letter page. For the second row, create the base with
`Save({ compressed: true })`. The numbers are measured pairs of
`xrefOffset` and `length`, in bytes, from the final `Revisions` list.

| Base layout | Original | First append | Second append |
|---|---|---|---|
| Classic table | 213, 356 | 455, 548 | 648, 741 |
| Cross-reference stream | 247, 413 | 512, 605 | 705, 798 |

Both chains give 0° → 90° → 180° and both new sections are classic
tables. Compare the entire original against the first prefix and
the entire first output against the second prefix. These offsets are
fixture observations, not fixed sizes for other files.

As a control, open the classic base once. Rotate to 90°, save
incrementally, rotate to 180° on the same handle and save incrementally
again. The live handle still reports one section. The second output
contains 549 bytes and two sections, with the original 356-byte prefix.
The 548-byte first output is a sibling of that file. Reopening between
edits is what creates the three-section chain.

For a load-limit control, open the first append and set
`doc.loadLimits = doc.loadLimits.with({ maxXrefSections: 1 })`.
Both `Save` and `SaveAsync` with `incremental: true` raise
`ResourceLimitError` at section 2 while reading the base. The live
rotation is still 90°. See [append preflight](../../../test/append-load-limits.test.ts).

## Check footer boundaries

For `msdn.4` compare the input byte count with the first `length`
reported after appending a rotation. Vary only the bytes following
the original `%%EOF` marker.

| Original suffix | Input bytes | First reported length after append |
|---|---:|---:|
| LF | 356 | 356 |
| CRLF | 357 | 357 |
| No newline | 355 | 356 |
| LF, three spaces and LF | 360 | 356 |

The writer starts an appended section on a fresh line. The reader
includes one line ending and excludes later whitespace. Preserve the
input separately when the precise original byte count matters.

For `jm0o` insert the line `% File ends at %%EOF` followed by LF
immediately before `startxref` in the unsigned classic base. The file
opens normally at 377 bytes. The [reader](../../../src/xref.ts) reports
357 for the first length, both before and after the append. Slicing
there omits the real footer and reopens through recovery. The
[comparison example](../../../README.md#inspect-earlier-revisions)
rejects this prefix. An ordinary comment without the marker is a control.

For a separate layout control, save the Letter page with
`linearized: true`. The two initial sections give (619, 709) and
(135, 313). The file has a single logical state. A hybrid
`/XRefStm` supplements its table without adding another primary entry.

## Check the scope of an archive approval

For `msdn.5` [trace metadata and rotation](2026-12-19-historical-adobe-signatures.md#track-metadata-and-rotation)
on each `m8ye` fixture. An exact prefix proves which bytes were retained.
Use `VerifySignatures` on the saved output for the original approval
and examine the current page and metadata separately.

## Check the selected save path

For a signature or document timestamp, [trace the field and widget](2026-12-19-document-timestamps-and-fields.md#follow-an-incremental-append).
Verify both the original byte prefix and page membership after reopening.

- An unchanged ordinary unsigned input can acquire an empty `0 0` xref
  subsection on explicit append. An unchanged reopened signed or AppendOnly
  input on the preservation path returns its original bytes.
- New and recovered inputs need a standalone save and reopen. A rebuilt
  xref leaves `Revisions` empty. Object-level recovery can retain the
  chain while still blocking append. Immediately after signing, save the
  sealed bytes and reopen before editing.
- Supported encrypted appends reuse the file key. Test the original
  credential against the output. See [encrypted signing](../../../test/sign-encrypted.test.ts)
  and the [asynchronous key path](../../../README.md#open-a-pubsec-pdf-with-an-external-key).
  AESV4 requires an explicit standalone output choice.
- An append preserves old content. For applied redactions, sanitization,
  PDF 2.0 migration or changes to encryption or layout, follow the
  [rewrite guidance](../../../README.md#choose-a-standalone-rewrite).
- [Page-tree balancing](2026-12-19-page-layout-and-output.md#balanced-page-trees)
  requires standalone output. Check that `balancePageTree: false` keeps
  the ordinary append path and that enabling it rejects an incremental save.
  Repeat with the [historical Adobe fixtures](2026-12-19-historical-adobe-signatures.md#compare-a-rotation-with-a-rewrite)
  to check the default choice and the effects on signature coverage.

## Reproduce the checks

```sh
npm test -- test/incremental-delta.test.ts test/incremental.test.ts test/save-incremental.test.ts test/revisions.test.ts test/sign-incremental-survival.test.ts
npm test -- test/xref-free-entries.test.ts test/qpdf-goldens.test.ts test/append-load-limits.test.ts test/sign-encrypted.test.ts
```

The [qpdf comparisons](../../../test/qpdf-goldens.test.ts) reproduce
committed PDF bytes without running qpdf. The [fixture record](../../../test/fixtures/qpdf/PROVENANCE.md)
distinguishes the three appends from the encrypted standalone rewrite.
With qpdf installed, inspect the deletion independently.

```sh
qpdf --check test/fixtures/qpdf/freed-object.pdf
qpdf --show-xref test/fixtures/qpdf/freed-object.pdf
```

Expect object 5 to be absent and 6 to remain visible. A clean syntax
report alone cannot establish that the intended object disappeared or
that an earlier signature remains valid.
