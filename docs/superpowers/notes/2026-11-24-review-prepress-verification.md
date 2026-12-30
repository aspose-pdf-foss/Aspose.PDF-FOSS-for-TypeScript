# Review and prepress round-trip verification

A two-page proof combined a dashed line with a negative leader length and an arrow ending, an embedded-font FreeText annotation with a cloudy inset box, and a GoTo link targeting page 2. Page 2 carried a page-information mark with a supplied job label and timestamp.

After a full save and reopen, the decoded normal appearance streams and the rendered PNGs for both pages had the same SHA-256 hashes as before reopening. The annotations reopened as their original types. The link retained its push highlight and page 2 destination. `qpdf --check` reported no syntax or stream encoding errors.

The targeted tests also cover the positive leader direction, clipping of plain and rich text, regeneration with an imported font encoding, and full and incremental saves from PDF 1.4. Separate page-information tests exercise content and annotation output, page selection, shared appearance dictionaries, and validation before the first selected page is modified.

## Repeat the proof

For `4qhc.5`, use the [review styling options](../../../README.md#style-review-annotations)
and [page-information marks](../../../README.md#add-printer-marks).

1. Apply `borderStyle: 'dashed'` and `dashPattern: [6, 3]` to a line.
   Reverse the sign of `leaderLineLength`. Compare the endpoints, side
   of the leaders and appearance bounds. Try an all-zero pattern and
   check that no annotation was added.
2. Create a FreeText note with a cloudy border, an inset `innerRect`
   and an embedded font. Reopen and edit the text. Compare its encoding
   and check that plain and rich text stay inside the inset.
3. Set a link's `highlight` to `'push'` and change its border. Check
   `/H /P`, the target page and any existing appearance on reopening.
4. Add only `pageInformation` with label `Proof A` and timestamp
   `new Date('2026-11-24T12:00:00Z')`. On page 1 expect
   `Proof A  Page 1  2026-11-24T12:00:00.000Z`. Edit `Contents` and compare
   the new normal appearance with any retained alternate appearances.
   Repeat in content mode and check for page artifacts and no new handles.

For the [nonuniform resize comparison](2026-12-19-composition-and-navigation.md#follow-a-link-across-a-resize),
keep the line endpoints distinct. On a Letter page, `line: [30, 40, 30, 40]`
with `leaderLineLength: -5` saves successfully. After reopening,
`ResizePages([1], [0, 0, 500, 700])` throws `PdfParseError` for `/LL`
(`m04r`). Moving the second endpoint to `[30, 45]` avoids the failure.

## Inspect a resized proof

Run the [review proof](../../../README.md#resize-a-review-proof-and-add-a-job-label).
The second page starts with a 200 × 300 crop at (10, 20). Its new trim
is 400 × 450 at (5, 7). Work in unrotated user space even though the
page retains a 90° rotation. Check the reopened annotations by subtype.

| Object | Expected result |
|---|---|
| Link on page one | `Rect` stays [50, 610, 175, 632], `Highlight` is `push`, and the target frames the new FreeText rectangle. |
| Line | `Line` is [45, 67, 285, 67], `LeaderLineLength` is −12 and `DashPattern` is [6, 3]. |
| FreeText | `Rect` is [45, 127, 325, 217] and `InnerRect` is [57, 139, 301, 202]. The cloudy effect retains intensity 1.5. |
| Page information | The caption includes “Proof B”, page 2 and the fixed UTC timestamp. CropBox reaches y = 495 and TrimBox ends at 457. |

The line's perpendicular distance scales vertically. The FreeText insets
scale as distances along their respective axes. Compare the three
[FitR destinations](2026-12-19-composition-and-navigation.md#rename-a-bookmark-after-resizing)
before judging the visible result from the viewer's opening position.

Before closing `saved`, run `saved.AutoTag({ tables: false })` and save
and reopen again. Expect one paragraph and three newly attached
annotations. The link sits inside the paragraph. The line and FreeText
have separate `Annot` owners. Both pages have `/Tabs /S` and the printer
mark has no `StructParent`. Compare with [a linked list](2026-11-24-autotag-inference-verification.md#compare-the-order-book).

```sh
npm test -- test/annot-dash-leader.test.ts test/annot-freetext-style.test.ts test/annot-link-style.test.ts test/freetext-rich.test.ts test/printermarks-page-information.test.ts
```
