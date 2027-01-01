# Whole-document merge and large-file verification

Epic `qgqh` covers the contents of a merged document and the way the
library moves bytes. Start with the [merge method table](../../../README.md#split-and-merge-documents).
Use the same inputs for `Document.Merge` and `mergePdfFiles`, then reopen
both outputs. Check the document graph as well as the page count.

For [optional edits after merging](2026-12-19-page-layout-and-output.md),
record the original page numbers before compacting a pair. Reopen the
result and check link rectangles and local destinations. A balanced
standalone save should preserve the resulting order and page count.

## Selected pages

For `pjx.2`, [compare physical and logical order](2026-12-24-tagged-pdf.md#page-copies)
on a repeated selection. Check [class definitions](2026-12-24-tagged-pdf.md#class-attributes-after-copying)
separately from custom role mappings.

For `b2p`, run the [selection example](../../../README.md#extract-selected-pages)
on five labelled sheets. Check the text on each reopened page. A count
of three alone would also pass for a sorted or consecutive selection.

| Input to `ExtractPages` | Expected result |
|---|---|
| `[2, 3, 5]` | One document containing sheets 2, 3 and 5 in order. The source still has five pages. |
| `[5, 2, 2]` | Sheet 5 first, then two copies of sheet 2. Changing one page dictionary leaves the other copy and the source alone. |
| `[]`, `[0]`, `[6]`, `[1.5]` | Each throws `RangeError` on this source. |

The [selection tests](../../../test/extract-pages.test.ts) check that
two pages sharing a font still use one font after a save. With
`[2, 3, 2]`, check both copies' self-links and the link from sheet 3
to sheet 2. They should target output pages 1, 3 and 1 respectively.
Verify that an omitted target cannot bring an extra page into the file.

Check [inherited boxes, rotation and resources](../../../test/page-copy-inheritance.test.ts)
with the attributes at different levels. In the [catalog cases](../../../test/page-copy-catalog.test.ts)
repeat a page with a hidden layer. One control must govern both copies
with either value of `preserveStructure`. See [copied fields and navigation](../../../README.md#check-copied-fields-and-navigation).

```sh
npm test -- test/extract-pages.test.ts test/page-copy-inheritance.test.ts test/page-copy-catalog.test.ts
```

### Check inherited geometry and shared fonts

For `ry4`, keep the three [selection tests](../../../test/extract-pages.test.ts)
independent. They use [two small builders](../../../test/helpers/build-pdf.ts).
Save the selection and reopen its bytes before inspecting the final
object count or page geometry.

| Input and selection | Before saving | After reopening |
|---|---|---|
| `buildClassicPdf(2, { mediaBox: [0, 0, 300, 400] })`, `[2]` | Output page 1 carries the box inherited by source page 2. | `MediaBox` is `[0, 0, 300, 400]`. |
| `buildClassicPdf(1, { rotate: 90 })`, `[1]` | `Rotate` is 90. | `Rotate` is still 90. |
| `buildSharedFontPdf()`, `[1, 2]` | Resolve each page's `Resources` and `Font` dictionaries. Both `F1` entries reference the same object number. | `countTypedObjects(reopened, 'Font')` returns 1. |

Equal resource names alone would allow two unrelated fonts. Equal
references alone would miss an extra serialized font. The one-font
expectation depends on this minimal input. Compare reference numbers
within one document because a save can renumber objects.

For a combined check, set `Rotate` to 90 and `MediaBox` to
`[0, 0, 300, 400]` on the shared-font input's `/Pages` root. Call
`SetXmp({ title: 'Review', authors: ['Sam', 'Li'], subjects: ['Proof'] })`
on the source, then save and reopen it. Extract `[2, 1, 2]`. Repeat
with `compressed` false and true on the output save.

- Page text reads `B`, `A`, `B`. All three leaf dictionaries carry
  their own box and rotation. They share the `F1` reference. Pages
  1 and 3 share the content stream but have distinct dictionaries.
- Both source titles read `Review`. In the excerpt, `GetMetadata().title`
  still reads `Review`, `GetXmp()` returns `{}` and `GetXmpRaw()` returns
  `undefined`. [Check both stores](../../../README.md#compare-xmp-and-info-without-editing)
  before deciding whether to copy the packet.
- Repeat with [a review on B](2026-12-19-form-removal-and-flattening.md#flatten-one-copy-of-a-review).
  The appearance adds another Helvetica resource to the **source**.
  The page font is still shared. For a different resource, [repeat a JPEG page](../../../test/fixtures/jpeg/PROVENANCE.md#compare-copied-jpeg-streams)
  and rotate only the second copy.

### Labels and marks on repeated pages

Run the [repeated selection](../../../README.md#identify-repeated-pages-by-position)
with `[5, 2, 2]`. With and without `preserveStructure`, expect labels
`S-5`, `S-2`, `S-2` after saving. Omit `SetPageLabels` on a new source
and expect `1`, `2`, `3` and no label ranges. Use the zero-based output
index for `PageLabelFor` in both cases.

For a separate check, add a pending mark to source sheet 2 before
extracting. Use the five text labels from the README and the explicit
`S-` prefix.

```ts
source.Pages[1].AddRedact({
  rect: [65, 705, 180, 745], overlayText: 'REMOVED',
});
```

Save and reopen the selection. Compare the two annotation dictionaries
by identity. They should be distinct. Repeat with classic and compressed
full saves. Each row describes the reopened result of the previous edit.

| Operation | Page 1 | Page 2 | Page 3 | Pages with a pending mark |
|---|---|---|---|---|
| Extract and save | Sheet 5 | Sheet 2 | Sheet 2 | 2 and 3 |
| Apply on `Pages[1]` only | Sheet 5 | REMOVED | Sheet 2 | 3 |
| Apply on the whole result | Sheet 5 | REMOVED | REMOVED | None |

Each application returns one. The source still has five sheets and
one pending mark on sheet 2. Compare the [outline and appearance checks](2026-12-16-redaction-coverage.md#marks-without-a-visible-outline)
with [shared field values](../../../README.md#check-copied-fields-and-navigation).
A repeated label alone tells you nothing about which copy was edited.

## Navigation, attachments and catalog

For combined form records, [inspect named document scripts and renamed
field references](2026-12-19-interactive-forms-and-xfa.md#check-calculations-after-a-merge)
after reopening. Check the second row's calculation against its own inputs.

Run the [two-chapter example](../../../README.md#check-bookmarks-and-attachments-after-merging).
The result has destination `intro` on page 1, `intro_2` on page 2 and
two attachments named `notes.txt`. Compare the extracted text of both
attachments. The first input determines the language.

| Issue | What to verify | Implementation and tests |
|---|---|---|
| `qgqh.1` | Reserve `intro_2` in the second input before merging. Its colliding `intro` must become `intro_3`. Preserve the destination view, nested bookmark order, local links and action successors. Remote destinations retain their names. | [Navigation copy](../../../src/selectednavigation.ts), [collisions and raw keys](../../../test/merge-navigation.test.ts), [structure destinations](../../../test/merge-structure-destination.test.ts) |
| `qgqh.2` | Reserve an attachment suffix in the incoming name tree. Check both payloads and original filenames. Follow a link into the correct embedded PDF. Confirm a file shared by a page annotation and catalog uses one copied file specification. An associated file can exist solely under `/AF`. | [Attachment copy](../../../src/embeddedfile.ts), [attachment tests](../../../test/merge-attachments.test.ts), [embedded targets](../../../test/merge-embedded-links.test.ts) |
| `qgqh.2` | Try a zero-page first document. Compare XMP, language, supported opening action, page mode, layout and viewer preferences. An absent setting stays absent even if the second document supplies it. Check trailer Info independently. | [Leading catalog tests](../../../test/merge-leading-catalog.test.ts), [document assembly](../../../src/document.ts) |

Use `ValidateNavigation().Issues` to locate unresolved links. Also
compare each resolved target with its intended page. A valid link can
still point to the wrong chapter. Save both sources before and after the
merge to check that copying leaves them unchanged.

### Compare merged metadata

Use the [two chapters](../../../README.md#check-bookmarks-and-attachments-after-merging)
to check `qgqh.1`, `qgqh.2` and `q8t` together. Each chapter writes its
title to Info and XMP and its language to a custom Info key. Save the two
source PDFs before closing them if you also want to test the file helper.

| Merge method | Input bytes | Calls to `Document.openMergeInput` |
|---|---|---:|
| `Document.Merge(first, second)` | Live documents | 0 |
| `mergePdfFiles` with distinct paths | Two small, unpadded files | 0 |
| `mergePdfFiles` with distinct paths | Two files padded to 33,554,432 bytes each | 2 |

Use the [padding helper](../../../test/merge-pdf-files.test.ts) on copies,
leave save options at their defaults and set `overwrite: false` with a
fresh output name. Count the internal opens in the test harness. The
[large file checks](#large-file-checks) cover reader lifetime, offsets
and fallback options separately.

All three results reopened with `GetMetadata()` equal to `{ custom: {} }`
and `GetXmp().title` equal to `Opening`. Call `ClearMetadata()` on each
result, save with `{ incremental: false }` and reopen. `GetXmpRaw()` now
returns `undefined`. The following checks held before and after clearing.

- `Lang` was `en`. The bookmarks retained the titles `Opening` and `Suite`.
- `intro` targeted page 1 and `intro_2` targeted page 2. Navigation
  validation reported no issues.
- Both files were named `notes.txt`. Their payloads decoded to `Opening`
  and `Suite` in that order.

As a separate check, clear the first chapter before `Document.Merge`.
The result has no XMP even though the second chapter still has a title.
For a print copy, [check the declarations after clearing](2026-12-18-standards-and-document-properties.md#clear-metadata-on-a-print-copy).

## Check merged structure

For `qgqh.1`, inspect the [structure destination fixture](../../../test/merge-structure-destination.test.ts).
Follow the bookmark's `/SE`, the GoTo action's `/SD` and the renamed
destination to the copied tree for each input. A successful navigation
check alone cannot establish that the tree retained every marked sequence.

For a positive control merge two copies of the [packing list](../../../README.md#create-a-tagged-pdf).
Run [inspectMergedTags](../../../README.md#check-tags-after-merging) on the
saved bytes. Expect four pages, two top-level `Document` elements and
two repetitions of the three lines in logical text. Check the following
cases separately with `Document.Merge(input, input)`, a full save and a
fresh `Document.Open`.

| Source | Observed result | Beads |
|---|---|---|
| [Form stream fixture](../../../test/struct-form-stream.test.ts) | Set `doc.catalog().set('MarkInfo', new Map([['Marked', true]]))` on `taggedPage()`, save and reopen the source before merging. Both output pages still read `old abc`. Only the page-level `P` containing `abc` survives in each copy. Two top-level children per input disappear. | `jwcv` |
| `root.Append('Aside', { ns: PDF20_NS })` with marked text | Both copied elements retain `Namespace`. The destination root reports `Namespaces` as an empty array. | `x802` |
| [Two indexed footnotes](2027-01-01-structure-edits-and-pdfua.md#check-form-scoped-identifiers) | The four notes carry `fn-1`, `fn-2`, `fn-1`, `fn-2`. The destination root has no `/IDTree`. | `24me` |

Also compare [named class attributes](2026-12-24-tagged-pdf.md#class-attributes-after-copying)
with direct attributes (`mlnw`). Inspect [structure copying](../../../src/structpreserve.ts)
separately from bookmark and attachment name collision handling.

## XFA bindings and page masters

For `qgqh.3`, merge the [hybrid fixtures](../../../test/merge-xfa.test.ts)
in packet-array and single-XDP form. [Packet composition](../../../src/xfamerge.ts)
uses the same top-level names for datasets, templates and AcroForm
widgets. Inspect `GetXfaDatasetFields()` after reopening.

| Data path | Bound widget | Source answer |
|---|---|---|
| `root[0].form1[0].saved[0]` | `root[0].form1[0].Page1[0].f1_01[0]` | `one` |
| `root[0].form1_2[0].saved[0]` | `root[0].form1_2[0].Page1[0].f1_01[0]` | `two` |

Edit the second saved answer and its widget separately. Reopen and check
that the first answer and both sources survive unchanged. With a single
input, expect the original packets and names. With multiple inputs, test
mixed XFA and plain PDFs, an extra packet and conflicting rendering flags.
Expect `UnsupportedFeatureError` before a result is returned. See the
[compatibility rules](../../../README.md#merge-compatible-xfa-forms).

For `qgqh.7`, compare each source's rendered pages with the combined
layout in both orders. The [positioned and flowed fixtures](../../../test/merge-xfa-master.test.ts)
produce one 240 × 360 page and two 300 × 450 pages respectively. Check
the body rectangles, repeated header values and explicit page breaks.

- [Master composition](../../../src/xfamergemasters.ts) gives colliding
  page areas distinct names. In the [hybrid widget case](../../../test/merge-xfa-master-widgets.test.ts),
  check `P1` and `P1_2` under `root[0].#pageSet[0]`. Verify each widget's
  page, binding and reset action. Edit the second and recheck the first.
- [Layout verification](../../../src/xfamergelayout.ts) compares the
  composed output against the individual sources. Check [packet handling](../../../test/xfa-merge-master-packets.test.ts),
  [font differences](../../../test/merge-xfa-master-font.test.ts),
  [lost widgets](../../../test/merge-xfa-master-fidelity.test.ts) and
  [expansion limits](../../../test/merge-xfa-master-limits.test.ts).
  Preserve `ResourceLimitError` for exceeded bounds.

## Large file checks

Use the [file copy](../../../README.md#read-and-write-large-pdfs) and
[chapter merge](../../../README.md#merge-pdf-files-on-disk) examples.
Test the two 64 MiB thresholds independently.

| Issue | Boundary and expected behaviour | Evidence |
|---|---|---|
| `qgqh.4` | A regular input of 64 MiB qualifies for seekable `OpenFile`. Inspect metadata before touching an opaque stream. Close twice, then try reading an unloaded range. Include encrypted streams, a missing xref and replacement with two live readers. | [Source](../../../src/bytesource.ts), [window boundaries](../../../test/seekable-source.test.ts), [open and recovery](../../../test/seekable-open.test.ts), [memory measurements](2026-12-08-seekable-input-memory.md) |
| `qgqh.5` | Compare classic `WriteTo` offsets with the byte writer. Include pending fragments when measuring position. Test the final ten-digit object offset and a larger `startxref`. Fail a later chunk and check the previous destination. | [File writer](../../../src/fileoutput.ts), [offset tests](../../../test/offset-aware-sink.test.ts), [large output](2026-12-08-offset-aware-output.md) |
| `qgqh.6` | Two 32 MiB regular inputs and a distinct output qualify together. Reduce the total by one byte or supply a single input, credentials, an output alias or compression to test buffering. Compare results with a public merge. | [Dispatch](../../../src/node.ts), [file merge tests](../../../test/merge-pdf-files.test.ts), [range ownership](../../../test/merge-file-ranges.test.ts), [large merge](2026-12-08-stream-file-merge.md) |

Cancel during input opening and simulate failure during output. Check
descriptor release and staging cleanup. Race an exclusive write with
another creator and verify the winning bytes. See [publication tests](../../../test/async-sink-output.test.ts)
and [signed save boundaries](2026-12-16-signed-saves-and-file-output.md).

### Merge the same file twice

For `hkyg`, give [`mergePdfFiles`](../../../README.md#merge-pdf-files-on-disk)
the same input path twice and a distinct, unused output. Use one Letter
page containing `Start`, a named destination `intro`, a bookmark to it
and a `file.txt` attachment. Use the [padding helper](../../../test/merge-pdf-files.test.ts)
to put `startxref` at the end of the requested file size. Count calls
to `Document.openMergeInput` in the test harness to identify the path.

| Size per entry | Combined bytes | `compressed` | File-backed opens |
|---:|---:|---|---:|
| 33,554,431 | 67,108,862 | `false` | 0 |
| 33,554,432 | 67,108,864 | `false` | 2 |
| 33,554,432 | 67,108,864 | `true` | 0 |

All three outputs reopened with two pages containing `Start`. The
bookmarks named `intro` and `intro_2` as their respective targets.
`ValidateNavigation().Issues` was empty. Both ordinary writes reported
the same progress phases, so progress alone cannot establish which
readers were used. Compare [TIFF selection](2026-12-18-raster-output.md#verify-selected-frame-order),
which collapses repeated page numbers.

## Check publication and reopening

Use the [file merge example](../../../README.md#merge-pdf-files-on-disk)
to check the full operation, including closing the readers.

1. For a single regular file, `OpenFile` selects positional reads at
   64 MiB. For two or more regular paths totaling at least 64 MiB, the
   eligible merge path opens **each** input with a zero size threshold.
   Use an output distinct from every input. An alias, a password including
   `''`, recipient credentials, encryption, compression, linearization or
   a stream filter selects buffering. `encrypt: false` permits streaming.
2. Keep inputs unchanged until the promise settles. The source uses a
   64 KiB window and reads at most 1 MiB per chunk. A classic `WriteTo`
   has no minimum size. Count pending output bytes in object offsets.
   The largest classic in-use offset is 9,999,999,999. Check the final
   `startxref` position independently. Budget for objects, decoded data
   and recovery even when the stream bytes stay on disk.
3. With `overwrite: false`, expect `EEXIST` on collision and compare the
   existing bytes. Cancel before publication and check for leftover
   staging files. Check that the input files can be replaced afterward.
4. `maxFileBytes` defaults to 1 GiB and applies to each input. Choose a
   separate limit when reopening the combined file, then close that
   reader. An opening limit error after publication leaves the output
   in place. Check page order and compare extracted image bytes. The
   [December repeat measurement](2026-12-08-stream-file-merge.md#repeat-measurement)
   records those checks with qpdf 12.3.2 on a 2,147,484,831-byte output.

## Focused tests

```sh
npm test -- test/merge.test.ts test/merge-navigation.test.ts test/merge-structure-destination.test.ts test/merge-attachments.test.ts test/merge-embedded-links.test.ts test/merge-leading-catalog.test.ts
npm test -- test/merge-xfa.test.ts test/merge-xfa-master.test.ts test/merge-xfa-master-widgets.test.ts test/merge-xfa-master-fidelity.test.ts test/merge-xfa-master-font.test.ts test/merge-xfa-master-limits.test.ts test/xfa-merge-master-packets.test.ts
npm test -- test/seekable-source.test.ts test/seekable-open.test.ts test/offset-aware-sink.test.ts test/merge-file-ranges.test.ts test/merge-pdf-files.test.ts test/async-sink-output.test.ts
```
