# Review and prepress round-trip verification

A two-page proof combined a dashed line with a negative leader length and an arrow ending, an embedded-font FreeText annotation with a cloudy inset box, and a GoTo link targeting page 2. Page 2 carried a page-information mark with a supplied job label and timestamp.

After a full save and reopen, the decoded normal appearance streams and the rendered PNGs for both pages had the same SHA-256 hashes as before reopening. The annotations reopened as their original types. The link retained its push highlight and page 2 destination. `qpdf --check` reported no syntax or stream encoding errors.

The targeted tests also cover the positive leader direction, clipping of plain and rich text, regeneration with an imported font encoding, and full and incremental saves from PDF 1.4. Separate page-information tests exercise content and annotation output, page selection, shared appearance dictionaries, and validation before the first selected page is modified.

## Trace the parent links

Run [`reviewSpan`](../../../README.md#follow-a-review-thread) for
`k4h1.1` and `k4h1.2`. On the reopened page, compare each child with
its immediate parent using `child.InReplyTo?.Dict === parent.Dict`.
The public getters may create new wrappers around the same dictionary.

| Name | Parent | Relationship | State on this record |
|---|---|---|---|
| `span` | None | None | Absent |
| `anchor` | `span` | Group | Absent |
| `question` | `span` | R | Absent |
| `ok` | `span` | R | Ada, Review, Accepted |
| `done` | `ok` | R | Ada, Review, Completed |
| `no` | `span` | R | Bea, Review, Rejected |

Change `done.StateModel` to `'Marked'` and expect `'Unmarked'`.
Set `done.State = 'Completed'` to restore `'Review'`. Clearing just
`State` now gives `'None'`. Clear `StateModel` and check that both
entries disappear. These edits leave `ok` intact. Check invalid
authors and mismatched imported states with the [state tests](../../../test/annotation-state.test.ts).

Repeat on a copy with `Reorder([1, 1])`. Each `done` should refer
to its own page's `ok`. Removing a parent clears the immediate
incoming links. See the [reply tests](../../../test/annotation.test.ts)
for inline dictionaries, removed attachments and shared widgets.
Check the [exchange results](2026-12-21-review-consolidation.md#check-names-and-review-history)
separately. XFDF can lose the group type (`4uf3`) and states (`nz08`).

### Check the version on older input

Set byte 7 of a fresh [one-page fixture](../../../test/helpers/build-text-pdf.ts)
to `0x33` for PDF 1.3. On separate copies add a text note, then try
each edit below. Compare `Document.Version` after reopening both a full
and an incremental save. Inspect the catalog override as well as the
original eight header bytes.

| Edit | Observed effective version | Feature minimum |
|---|---|---|
| `AddReply` with implicit R | 1.3 | [1.5 for /IRT](https://opensource.adobe.com/dc-acrobat-sdk-docs/pdfstandards/pdfreference1.6.pdf#page=605) |
| Set the reply's `ReplyType` to `'Group'` | 1.3 | [1.6 for /RT](https://opensource.adobe.com/dc-acrobat-sdk-docs/pdfstandards/pdfreference1.6.pdf#page=606) |
| `AddStateReply` with `Accepted` | 1.3 | [1.5 for annotation states](https://opensource.adobe.com/dc-acrobat-sdk-docs/pdfstandards/pdfreference1.6.pdf#page=607) |
| Add printer marks | 1.4 | 1.4 |
| Add a measured line | 1.7 | 1.7 |

The first three edits leave the version too low (`8ygz`). Test each
in isolation. A measured line in the same file hides the difference.

## Check a calibrated line

For `k4h1.3` run [`measureSpan`](../../../README.md#set-annotation-measurements)
on a 300 × 300 page. Save and reopen. Check the first X factor, both
distance formats in order, and the origin. Change a returned snapshot
and read `Measure` again. Only assignment should change the dictionary.
The [codec tests](../../../test/annotation-measure.test.ts) cover separate
axes, indirect formats, label encoding and invalid replacements.

Call `ResizePages([1], [0, 0, 600, 600])` and reopen again. The line
changes from `[36, 36, 144, 36]` to `[72, 72, 288, 72]`. The origin
stays at `[36, 36]` and the X factor stays at 1/72. The same span
now indicates 3 feet instead of 1.5 (`x6r5`). If the drawing still
represents the original object, review its calibration before delivery.
Check [data-file exchange](2026-12-21-review-consolidation.md#check-names-and-review-history)
separately from resizing.

## Compare printer mark layers

For `k4h1.4` open `buildMultiPageTextPdf([''])`, set `TrimBox` to
`[12, 12, 288, 288]` and `BleedBox` to `[6, 6, 294, 294]`. Pass the
saved bytes to [`comparePrinterMarks`](../../../README.md#compare-printer-mark-output).
Both modes give a media box of `[-21.25, -28, 321.25, 321.25]`.
The explicit finished and bleed boxes stay in place.

| Expand crop | Compared grid | All appearances | With `annotations: false` |
|---|---|---:|---:|
| Yes | 343 × 349 | 0 changes | 1,724 changes |
| No | 300 × 300 | 0 changes | 16 changes |

The original crop still includes a narrow margin around the bleed.
Inspect `hidden.pages[0].image` for the surviving marks. For an
[implicit finish](2026-12-19-composition-and-navigation.md#print-boundaries-after-adding-marks)
compare the actual dictionary keys before relying on box getters.

In annotation mode expect four of each `MarkName` value, `TrimMark`,
`BleedMark`, `RegistrationTarget` and `ColorBar`. Check the normal
appearance and the Print and ReadOnly flags. In content mode inspect
the artifact scopes and page-local forms. The [mark tests](../../../test/printermarks.test.ts)
also move a mark into the finished area to check PDF/X rejection.

On three pages try `pages: [3, 1, 3]` and `kinds: ['registration', 'registration']`.
The result has eight handles, four on each selected page. In a
[contact sheet](2026-12-18-page-rendering.md#measure-a-contact-sheet)
the same page list gives three tiles, including two copies of page 3.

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
