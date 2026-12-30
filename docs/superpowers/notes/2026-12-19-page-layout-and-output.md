# Page compaction, slicing and balanced output

Epic `y8zk` covers five independent operations. Start with the
[layout comparison](../../../README.md#choose-a-page-layout-edit) after
checking the [merge result](2026-12-19-whole-document-merge.md). Preview
each edit on the current document. Gap, pair and column edits mutate
eligible pages. Slicing makes a copy. Balancing changes one output file.

## Run locally

```sh
npm test -- test/page-gaps.test.ts test/page-pair.test.ts test/page-pair-geometry.test.ts test/page-pair-navigation.test.ts
npm test -- test/stack-columns.test.ts test/column-content.test.ts test/column-layout.test.ts test/column-highlights.test.ts
npm test -- test/page-slice-geometry.test.ts test/page-slices.test.ts test/page-slice-annotations.test.ts test/page-slice-full-sheet.test.ts test/balanced-page-tree.test.ts test/save-balanced-pages.test.ts
```

## Follow the text through a merge and cut

Use the [two-page example](../../../README.md#join-two-pages-of-columns)
to check how the five `y8zk` operations interact. On a working copy,
preview the pair before stacking either page. Expect `complex-layout`.
After both stacks, `AnalyzeGaps()` on each page reports `normalGap: 6`,
no moves and `no-large-gap`. The pair now fits with `shiftY: -144`.
Reopen the joined PDF. The first eight fragments end with `Bravo line 4`
and the next eight start with `Alpha continued 1`. Both source documents
still report two columns. Check the joined page again with `AnalyzeGaps()`.
It still reports a normal gap of six and no large gap. Repeat with a blank
second page to exercise the `complex-content` return after the first stack.

On the joined page cut at `heights: [264]`. Save each copy with
`balancePageTree: true` and reopen. A cut 264 units from the top of
Letter falls at PDF y = 528, between baselines 534 and 516.

| Mode | Reopened CropBoxes | Line counts from `GetText({ limitToPageBounds: true })` |
|---|---|---|
| `crop` | `[0, 528, 612, 792]` and `[0, 0, 612, 528]` | 8 and 8 |
| `fullSheet` | `[0, 0, 612, 792]` on both pages | 16 and 8 |

`GetTextFragments()` returns all 16 runs on each of the four pages.
The first full sheet clips the second block from view but keeps it
inside the page bounds. The second sheet shifts the first block above
the page. Use the [65-page check](#balanced-page-trees) to exercise
multiple child nodes separately.

### Check editable text after a cut

For `m9ax`, compare the [sliced pages](../../../README.md#slice-pages-at-unequal-heights)
with the unsliced join. The joined Markdown has one `Alpha line 1`.
Both sliced versions contain it twice. Isolate this behavior with just
two lines on a new Letter page. Place `Upper` at (72, 650) and `Lower`
at (72, 200). Cut at `[{ page: 1, heights: [396] }]`, save and reopen.

| Readout | `crop` | `fullSheet` |
|---|---|---|
| Visible text on pages 1 and 2 | Upper / Lower | Upper / Lower |
| `GetText({ limitToPageBounds: true })` | Upper / Lower | Upper and Lower / Lower |
| Semantic HTML, Markdown and reimported flow DOCX | Both lines twice | Both lines twice |

The [copy](../../../src/document.ts) retains content outside the clip.
The full sheet also keeps the original page bounds, so a bounds check
alone cannot isolate the first band. Track the duplicated exports in
`tctk`. Use the joined source for editable output and the sliced copy
for printing. For a [chart with a caption](2026-12-19-reflow-figures.md#check-a-line-chart-on-a-layer),
a cut at 210 on Letter puts the plot above the cut and the caption below.
Markdown gives one PNG but repeats the caption in both modes.

## Page boundaries

Run `npm test -- test/page.test.ts` for `31b`. Start with
[`buildClassicPdf(2)`](../../../test/helpers/build-pdf.ts). Each
page inherits `[0, 0, 200, 200]` from the same `/Pages` dictionary.

1. Set the first page's `MediaBox` to `[0, 0, 300, 400]`. With no
   crop entry, `CropBox` and `Rect` follow. Check the original array
   and a returned array independently by changing each after assignment.
2. On a fresh copy, set `/CropBox [10 10 190 190]` on the parent before
   editing the first page. Its inherited crop survives the media edit.
   Assign `[5, 5, 295, 395]` to that page's `CropBox`.
3. Reopen a full save. The first page has the new media and crop.
   The sibling still reads the original media and the parent's crop.
   Verify text coordinates separately. A [box assignment](../../../README.md#set-the-page-boundaries)
   leaves the content stream in its original coordinate system.
4. Attempt a three-number box, `NaN` and infinity. Each should throw
   `TypeError` with the old value intact. Direct assignment preserves
   the order of four finite numbers, even reversed corners.
5. Use [the print boundary checks](2026-12-19-composition-and-navigation.md#print-boundary-checks)
   for the page-local defaults (`cjc`) and the missing-slot case in
   the shared validator (`5q9q`).

### Check what a crop changes

For the four cases in `ejfh`, first [set the page boundaries](../../../README.md#check-what-a-crop-changes)
and reopen the saved PDF (`31b`). Compare the crop with the original
page coordinates and data.

* [Clip a contextual alternate](2026-12-17-codecs-standards-and-loaders.md#clip-a-contextual-alternate)
  (`2wm`) to check which glyphs fit when their advances differ.
* [Crop a mixed fax strip](2026-12-17-scanned-images-and-embedded-fonts.md#crop-a-mixed-fax-strip)
  (`2qx`) to compare eight visible columns with two full decoded rows.
* [Redact a stencil after cropping](2026-12-16-redaction-coverage.md#redact-a-stencil-after-cropping)
  (`2zs`) to check that the same cut changes the same bits at both rotations.

### Overrides on a rotated page

Use `buildClassicPdf(2, { rotate: 90 })`. Set the parent crop to
`[10, 20, 190, 180]` in the fixture, save and reopen before editing.
Keep both page handles. The media on both pages starts at
`[0, 0, 200, 200]`. For each step read `Rect` and render at scale 1.

| First page edit | First `Rect` | First raster | Second raster |
|---|---|---|---|
| None | `[10, 20, 190, 180]` | 160 × 180 | 160 × 180 |
| Set `MediaBox` to `[0, 0, 300, 400]` | `[10, 20, 190, 180]` | 160 × 180 | 160 × 180 |
| Also set `CropBox` to `[20, 40, 260, 360]` | `[20, 40, 260, 360]` | 320 × 240 | 160 × 180 |

With zero rotation the final sizes are 240 × 320 and 180 × 160.
Reopen both `Save({ incremental: true })` and `Save({ incremental: false })`.
Both retain the two local keys on page one. Page two still inherits
both keys and the extracted labels remain `Page 1` and `Page 2`.
Only the incremental output starts with the entire input byte sequence.
For explicitly stored print boxes, [check the PDF/X samples](2026-12-18-standards-and-document-properties.md#page-geometry-on-the-ghostscript-files).

### Null page boundaries

With no usable ancestor, [compare validation and repair](2026-12-17-damaged-pdf-recovery.md#check-page-tree-repairs)
before relying on the dimensions reported by the getter.

In the same two-page fixture, put `/MediaBox null /CropBox null` on
the first page instead of assigning rectangles. Use the raw test
dictionary for this input. The public setters require arrays.
After a full save and reopen, page one reports `[0, 0, 612, 792]`
for both boxes. Page two still inherits the original media and crop.

[`Page.inherited`](../../../src/page.ts) stops at the nearest key even
when its value resolves to null. The [PDF dictionary rule for null](https://udp.adobe.io/document-services/docs/assets/35e4369068f86065372c18787171a17e/PDF_ISO_32000-1.pdf#page=29)
treats the entry as absent. The [copy tests](../../../test/page-copy-defaults.test.ts)
record the current getter results. The [balancing tests](../../../test/balanced-page-tree.test.ts)
also check the values visible to readers that continue past null.
Track that distinction in `lj73`.

## Within-page gaps

`y8zk.1` shipped in `c0741530` and `8318a811`. Check the
[example](../../../README.md#preview-and-close-gaps-on-a-page) against
the [gap tests](../../../test/page-gaps.test.ts). A 12-point font and
18-unit baseline interval give a normal gap of 6 in the fixture. The
two 82-unit gaps each lose 76. The reported upward shifts are 76 and
152. The header and footer remain fixed and reanalysis after reopening
returns no moves.

[Gap measurement](../../../src/pagegaps.ts) ignores blank rows when
finding typical spacing. Check the original and proposed bounds,
unchanged word order and pixels against an independently drawn compact
page. Compare a neighboring page after a merge. A fixed obstacle in the
swept area, ambiguous spacing or a positioned destination must leave
the page untouched. Repeat a custom body rectangle on both calls.

## Adjacent pages

`y8zk.2` shipped in `83b880a2`. The [pair example](../../../README.md#compact-two-adjacent-pages)
moves the second baseline from 550 to 632. The URI rectangle reopens at
`[70, 632, 108, 644]` on page 1. Check both pre-edit page numbers in
the report. Reacquire later pages by their new positions after removal.

- [Geometry](../../../test/page-pair-geometry.test.ts) must account for
  painted ink as well as line boxes. The [pair editor](../../../src/pagepair.ts)
  leaves six units of clearance. When only a prefix fits, compare stored
  output before and after the refused edit.
- [Pair tests](../../../test/page-pair.test.ts) use a conflicting font key.
  Compare the reopened text order, rendering, link hit area and named
  destination. The receiving page must keep its own font selection.
- [Navigation tests](../../../test/page-pair-navigation.test.ts) check
  annotations and shared local targets. Translate a shared view once.
  Check unsupported actions on other pages as well as the selected pair.

## Column stacking

`y8zk.3` shipped in `e8bcb42e`. In the [two-column example](../../../README.md#stack-columns-on-a-page),
four lines remain in place and the second column moves by `(-180, -72)`.
The fifth extracted fragment after reopening is `Bravo line 1`.

Check [text state](../../../test/column-content.test.ts), [geometry](../../../test/column-layout.test.ts)
and [highlights](../../../test/column-highlights.test.ts) together.
Compare line order, original styling, quad points and the normal appearance.
A cross-gutter highlight, ambiguous grouping or a stack that would overflow
must leave the original page intact. The [integration tests](../../../test/stack-columns.test.ts)
also stack both pages of a merged document before rechecking the pair.

## Horizontal cuts

`y8zk.4` shipped in `f30a356e`. The [rotated example](../../../README.md#slice-pages-at-unequal-heights)
uses a displayed height of 200. Cuts at 30 and 110 produce heights of
30, 80 and 90. The first band has source box `[0, 0, 30, 300]`. The
original two pages remain available and the copy reopens with four.

- Check [cut validation](../../../test/page-slice-geometry.test.ts) for
  repeated pages, heights that round to the same edge and projected page
  counts above the configured limit.
- Compare [saved bands](../../../test/page-slices.test.ts) with the
  corresponding source pixels at all four rotations. Incoming links and
  bookmarks to a split page select its first band. Off-band text can still
  be extracted, so slicing cannot substitute for redaction.
- Check [annotations and fields](../../../test/page-slice-annotations.test.ts)
  on cut and whole pages sharing resources. A visible appearance crossing a
  cut can paint on both bands. Live controls remain on eligible whole pages.

For `o2vl.3`, repeat the example in `fullSheet` mode. The three sheets keep
the source CropBox. Their offsets in PDF coordinates are `[0, 0]`, `[-30, 0]`
and `[-110, 0]`. The [C++ page break operation](https://github.com/aspose-pdf-foss/Aspose.PDF-FOSS-for-Cpp/blob/db3c09f3f4226369d2d5bf5f355a50a4e17b4402/src/public/pdf_file_editor.cpp#L756)
takes positions from the bottom. For this API, measure down from the
displayed top and supply strictly increasing positions inside the page.

The [continuation sheet tests](../../../test/page-slice-full-sheet.test.ts)
place contrasting rows immediately above and below each fractional cut.
At two pixels per unit the 13.5 and 51.5 cuts fall before zero-based
rows 27 and 103. The first pixel of rows 26 and 102 is black. The first
pixel of rows 27 and 103 is yellow.
After saving and reopening, compare the top of every sheet to its source
rows and verify that the rest is blank. Repeat at all four rotations
with an offset CropBox and a visible annotation across the second cut.

## Balanced page trees

`y8zk.5` shipped in `2cf535de`. The [standalone save example](../../../README.md#balance-the-page-tree-on-save)
reopens with 65 pages, `Sheet 65` on the last page and its bookmark still
targeting page 65. The [tree tests](../../../test/balanced-page-tree.test.ts)
walk parent references, descendant counts, inherited values and logical
order. Reject cycles, repeated nodes, inconsistent parents and loss of
private branch data.

The [save tests](../../../test/save-balanced-pages.test.ts) check classic,
compressed and linearized output. Check inherited values past null entries
and preserve missing references during renumbering. Cancel during balancing,
verify the open tree is unchanged, and retry. Also check refusal on sealed
signatures and incremental saves. For reopened signatures, [compare a
rotation with a rewrite](2026-12-19-historical-adobe-signatures.md#compare-a-rotation-with-a-rewrite).
The [recorded measurements](2026-12-04-balanced-page-tree-verification.md)
explain the opt-in policy and 32-child limit.
