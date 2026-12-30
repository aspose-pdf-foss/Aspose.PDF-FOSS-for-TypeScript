# Redaction coverage after a full save

Epic `cid0` covered three ways a redacted PDF could still expose content
or lose information from an untouched copy. The [redaction guide](../../../README.md#redact-content)
describes the public methods. These checks use small, controlled fixtures.
A passing result applies to those fixtures. Other occurrences, attachments
and metadata in a particular file need separate review.
If the workflow also calls `Sanitize()`, [compare pending and applied
marks](2026-12-30-hidden-data.md#check-what-survives). A removed mark
can leave the underlying text readable.

Use the [stream and resource checks](2026-12-19-content-editing.md#inspect-removal-before-trusting-the-marker)
to distinguish a painted marker from verified removal.

## Search matches and removal boxes

Issue `vcc` connects [page search](../../../src/textedit.ts) to
[rectangle removal](../../../src/redact.ts). Run the
[README example](../../../README.md#redact-matching-text) on an unsigned
two-page file. Put `Case` at (72, 700) and `1234` at (72, 680) on page one.
Write `case 5678` at (72, 700) on page two and set the title to `Dispatch`.

1. Run the README preview on each page with `ignoreCase`, `wholeWord` and
   `includeHidden` set to `true`. Filter on `m.quads.length > 0` before
   flattening. The observed `[count, boxes.length]` pairs were `[1, 2]`
   and `[1, 1]`. The two pages supply three boxes for two matches.
2. Run `redactCases` on fresh bytes. The returned count was 2. After
   reopening the full save, both pages returned empty strings from
   `GetText()` and `GetMetadata().title` was absent.
3. On another fresh copy, compare an absent literal with `/(?=Case)/`.
   Only the lookahead yields a search match on page one. Its `quads` and
   `hits` are empty. Since `g0rl`, both patterns return zero from
   `RedactText` and `MarkRedactText` and leave the title and text intact.
   See the [selection rule](../specs/2026-07-03-search-driven-redaction-design.md#behavior)
   before comparing a redaction count with the length of a search result.

The [regression fixture](../../../test/redact-search.test.ts) positions
`Case` and `1234` apart on one line and `Keep` on the next. Page two
contains only `Case`. Check the inferred space, line break and lookahead
separately on the page and document. With `scrubMetadata: true`, reopen
an incremental save and verify the Info author, XMP title and content.
An explicitly drawn space in `(A B) Tj` still has a glyph rectangle.

For `/(?=Case)| |1234\nKeep/`, the four search matches across both pages
supply zero, zero, two and zero rectangles. Expect a count of one. After
immediate redaction, both pages read `Case` and only page one has a marker.
For review, expect one annotation with two quads on page one and all the
original text after reopening.

The [search regression tests](../../../test/redact-search.test.ts) check
the marker fill, no-match behaviour and total across pages. Also check
[region boundaries](../../../test/search-region.test.ts), [hidden layers](../../../test/optional-content-extract.test.ts)
and [path preflight](../../../test/redact-paths.test.ts) before changing
how [the document method](../../../src/document.ts) batches pages.

### Check rotated text after saving

For `vcc` and `i2b5`, use a fresh Letter page for each angle. Rotate
the text block itself. Leave the page display rotation at zero.

```ts
page.AddTextBlock('SECRET', [300, 400, 120, 32], {
  font: 'Courier', fontSize: 12, rotate: 180,
});
page.AddText('Keep', 72, 700);
```

Save and reopen. Inspect `page.Search('SECRET')[0].quads` before
editing. Compare `page.RedactText('SECRET')`, `doc.RedactText('SECRET')`
and `doc.MarkRedactText('SECRET')` followed by `doc.ApplyRedactions()`
on separate copies. Every call returned 1 on `65ec1663`. After a full
save, [inspect the fragments](../../../README.md#check-the-saved-redaction)
and repeat the search.

| Rotation | Search rectangle, rounded to 0.1 pt | Reopened `GetText()` | Whole-word occurrences of `SECRET` |
|---|---|---|---:|
| 0° | `[300, 420, 343.2, 432]` | `Keep` | 0 |
| 90° | `[280, 400, 280, 448]` | `Keep` | 0 |
| 180° | `[264, 380, 292.8, 392]` | `Keep\nS T` | 0 |

At 180° the first and last characters survive as separate fragments.
For this fixture only, `page.Redact([[250, 360, 310, 400]])` on the
original 180° page leaves only `Keep`. At 90° the search rectangle
has zero width. Inspect the painted marker even if the text is gone.

Repeat with `color: [1, 0, 0]` for immediate removal or `fill: [1, 0, 0]`
for review marks. In `ToPixels({ scale: 1 })` sample columns 240–369
and rows `height - 1 - y` for integer y from 350 through 469. Count red
pixels with R > 240 and both G and B < 10. Count dark pixels with R < 200.
The control word `Keep` lies outside this area.

| Edit | Red pixels | Dark pixels |
|---|---:|---:|
| 0° search | 516 | 0 |
| 90° search | 0 | 0 |
| 180° search | 336 | 41 |
| 180° explicit rectangle above | 2,400 | 0 |

These are measurements for this fixture. The immediate and reviewed
paths agreed. At 90° there was no painted marker. At 180° both the
marker and surviving ink were visible.

Compare [the search box](../../../src/textedit.ts) with the pen span
and transformed font height. [The removal test](../../../src/redact.ts)
also uses the stored glyph quad. Check both paths independently of
[fragment reporting](2026-12-19-proof-sheets-and-text.md#compare-a-rotated-label-with-its-advance).

### Password-protected pages with a FreeText comment

To check the examples together (`7qyl`), open the bytes from
[`makeCallout()`](../../../README.md#add-a-freetext-callout-and-popup).
Set the FreeText `Contents` to `Case 1234` and regenerate its appearance.
Put `Case` at (72, 740) and `1234` at (72, 720), above both annotation
rectangles. Add a second page with `case 5678` at (72, 700). Set the
title to `Dispatch` and save with distinct nonempty user and owner passwords.

For each of [the three password writers](2026-12-16-protected-document-interoperability.md#password-protected-inputs),
pass the user password to [`redactCases`](../../../README.md#redact-matching-text).
The returned count was two. Reopening still required a password.
Both pages had empty text and the title was absent. On page one,
`SearchAnnotationText('Case 1234')` and `SearchAnnotations('Case 1234')`
each returned one result. The popup was still present. An empty page
search alone would miss the surviving comment and its appearance.

Run [`inspectRedaction`](../../../README.md#check-the-saved-redaction)
on page 1 with the output user password. Expect `auth.role` to be
`user`, `title` to be absent and `fragments` to be empty. The surviving
annotation list still contains `FreeText` with `Case 1234` and `Popup`.
Inspect the preview alongside the stored comment.

### Compare redaction and flattening order

Repeat with `Case 1234` only in the FreeText comment and its regenerated
appearance. Keep the original leader, border and fill from `makeCallout`
and set the title to `Dispatch`. Start each row with a new copy, opened
using the owner password. Call `RedactText(/Case\s+\d{4}/, { scrubMetadata: true })`
directly so that a zero count can be inspected.

| Operations | Observed result |
|---|---|
| Redact | 0 matches. Both annotations and the title remain. Each annotation search finds one hit. |
| Redact, then `FlattenAnnotations()` | 0 matches, 1 draw. After reopening, `Case 1234` is page text, the title remains and the annotation list is empty. |
| Flatten, then redact | 1 draw. Redaction throws `UnsupportedFeatureError` for a partial complex stroke on this callout. Discard that working copy. |

The same results held for the three password writers. A flattened
appearance can bring vector artwork into the removal area. Inspect
[the drawing before flattening](2026-12-18-authoring.md#edit-the-leader)
and [the parent and popup after flattening](2026-12-19-form-removal-and-flattening.md#check-the-popup-parent).

```sh
npm test -- test/redact-search.test.ts test/redact-apply.test.ts test/search-region.test.ts test/optional-content-extract.test.ts test/redact-annots.test.ts test/redact-paths.test.ts test/replace-options.test.ts
```

## Carets and redaction marks

The two review annotations in epic `0pvw` have different effects.
[`AddCaret`](../../../README.md#mark-a-text-insertion) (`0pvw.2`) records
a suggested insertion. [`AddRedact`](../../../README.md#review-a-redaction-outline)
(`0pvw.1`) records regions that can later be removed. Neither creation
call changes the original page text.

Run the caret example with both symbols and reopen each save. The page
still reads `Terms`. The caret stores the editor and suggestion separately.
Check for the ¶ in the default SVG and its absence with
`annotations: false`. On a separate copy flatten the paragraph caret.
The ¶ can appear in the extracted text. The suggested words stay out of
the page text. See the [authoring cases](../../../test/annotation.test.ts)
and [appearance bodies](../../../test/annotdraw.test.ts).

On 2026-12-25, switching `Symbol` from `'none'` to `'paragraph'` changed
`/Sy` but left the original wedge in the SVG after reopening. The reverse
edit retained the ¶, including after flattening (`7t5y`). For a separate
import check, omit `/AP` and compare direct and indirect `/Sy /P` entries.
Both previews draw ¶, but the indirect value reads as `'none'` (`g0uq`).

### Check edited regions

Write `FIRST` at (72, 700) and `LAST` at (72, 600) on a Letter page.
Add a mark with `rect: [68, 690, 160, 720]`. Change only its `QuadPoints`.
Save, reopen and inspect the preview before applying on an independent copy.

| Coordinates | Saved outline | Apply count | Text after application |
|---|---|---:|---|
| Original | FIRST | 1 | LAST |
| `[68, 620, 160, 620, 68, 590, 160, 590]` | FIRST | 1 | FIRST (`irag`) |
| Eight values of 10 | FIRST | 1 | Both lines (`cpw3`) |

These are observed results, including the two defects. The apply count
alone cannot confirm that the reviewed area was removed. Compare the
saved coordinates, appearance and text. For a coloured replacement
also [check conversion order](2026-12-17-colour-and-raster.md#check-redaction-fill-after-conversion).

## Pending marks and flattening

Decision `ar2o` keeps each library-generated `/Redact` appearance unfilled.
Start with the [outline example](../../../README.md#review-a-redaction-outline)
and open independent copies of `review`. Applying and flattening both
remove a usable annotation, so counting annotations cannot establish
that the underlying content was removed.

| Copy | Check after reopening |
|---|---|
| Pending | One `Redact` annotation. The original code can be selected and extracted. The normal appearance draws a border without the replacement caption. |
| Flattened | Call `FlattenAnnotations()` on a fresh copy. The outline becomes page content. The code survives. A later `ApplyRedactions()` returns zero for this sample. |
| Applied | Call `ApplyRedactions()` on a fresh copy. The original code disappears and the replacement caption appears. Inspect the standalone output. |

Check [the appearance body](../../../test/annotdraw.test.ts) first.
`redactMarkBody` closes and strokes each quad with `h S` at one point.
It emits no fill or overlay text. `opacity` affects the preview, while
the ordinary replacement fill stays opaque. Then use
[the preview tests](../../../test/redact-mark-preview.test.ts) to
compare pixels inside the quad before and after marking. Exclude its
border. In SVG check the outline path has a stroke and no fill. Repeat
the extraction check after flattening. These tests cover the normal
appearance generated by [annotdraw.ts](../../../src/annotdraw.ts).
An imported appearance can look different.

The [showcase](../../../examples/feature-showcase/redaction.ts) applies
the first two marks before adding the last two. The saved PDF therefore
contains two pending annotations. Their adjacent labels are ordinary
page text. Their overlay captions do not appear in the preview.
For a port of the Go showcase, keep any extra review tint or caption
separate from the mark. An opaque preview can hide extractable values
from the reviewer. Revisit this decision only if a reader can distinguish
pending from applied regions in external viewers, raster and SVG output
and a flattened copy.

```sh
npm test -- test/annotdraw.test.ts test/redact-mark-preview.test.ts test/redact-annot.test.ts test/redact-apply.test.ts
```

### Compare four saved copies

Use a 240 × 110 page with language `en-US` and a `Document` structure
element. Draw `Sample code 4821` at `(25, 55)` in a tagged `P` at 12 pt.
Call `page.AddRedact({ rect: [15, 43, 175, 75], color: [1, 0.5, 0], fill: [0, 0, 0], overlayText: 'REMOVED' })`.
Save once. Reopen those same bytes for each operation and save each
result with `{ incremental: false }`. Pass the bytes to
[inspectReviewCopy](../../../README.md#compare-review-and-release-copies).

| Operation | Page text | Annotations | Pages with `UntaggedContent` |
|---|---|---:|---|
| Keep the pending mark | Sample code 4821 | 1 | None |
| `doc.FlattenAnnotations()` | Sample code 4821 | 0 | 1 |
| `page.RemoveAnnotation(page.Annotations[0])` | Sample code 4821 | 0 | None |
| `doc.ApplyRedactions()` | REMOVED | 0 | None |

Flattening puts an unmarked stroke in page content. Applying wraps
`15 43 160 32 re f` as an artifact and draws the caption under a new
`P` with MCID 1. The original paragraph remains empty. Deletion leaves
the original paragraph intact. This is why the last two rows need a
text check even though their annotation and warning counts agree.

### Marks without a visible outline

For `ar2o`, keep the handle returned by `AddRedact` in the
[orange outline example](../../../README.md#review-a-redaction-outline).
Use a fresh document for each row and save the review copy first.
[`pendingRegions`](../../../README.md#find-pending-redactions) should
report one mark in each case.

Compare `ToPixels({ scale: 1 })` with the same render using
`annotations: false`. Then flatten, save and reopen. Check the page pixels,
the remaining marks and the count from a subsequent application.

| Change to the mark | Visible outline before / after flattening | Baked | Pending after reopening | Applied after flattening |
|---|---|---:|---:|---:|
| None | Yes / yes | 1 | 0 | 0 |
| `mark.Hidden = true` | No / no | 0 | 1 | 1 |
| `mark.Flags \|= 32` (NoView) | No / no | 0 | 1 | 1 |
| Omit the appearance with `mark.Dict.delete('AP')` | No / no | 0 | 1 | 1 |
| Pass `opacity: 0` at creation | No / no | 1 | 0 | 0 |

All five flattened copies still contain `4821`. On an independent
copy of each original review file, direct application consumes one
mark and leaves `REMOVED` in the page text. [Flattening](../../../src/flatten.ts)
requires a drawable appearance. [Application](../../../src/redactapply.ts)
collects regions by geometry. For repeated sheets, [inspect each output
page](2026-12-19-whole-document-merge.md#labels-and-marks-on-repeated-pages).

## Overlapping annotations and fields

For `mssf`, run [the overlap example](../../../README.md#check-the-replacement-in-the-structure-tree)
from fresh copies. The note starts at x = 160, exactly where the mark
ends. Both runs applied one mark. After reopening, the default left zero
annotations and `keepAnnotations: true` left one. Both files lost `A123`
from page text. Only the retained note returned a hit for `Private note`
in both stored text and appearance searches.

| Case | What to check after saving |
|---|---|
| `Redact`, `RedactText` and `ApplyRedactions` | Compare a partial overlap with a disjoint note. Check saved strings and SVG output. An annotation can still paint over the marker even if page text is gone. |
| Popup outside the region | A popup on the same page follows a removed parent. Check both entries in `/Annots` and look for stale structure references through `/OBJR`. |
| No readable rectangle | The geometry check skips this entry. Inspect it separately. Pending `/Redact` marks also bypass the overlap check. Only application consumes usable marks. |
| Widget of a shared field | Check the field, its value, calculation order and every sibling widget across pages. Repeat without a reachable field in `/AcroForm /Fields`. |

The [removal pass](../../../src/redactannots.ts) runs after painting.
The [overlap tests](../../../test/redact-annots.test.ts) cover the default
and opt-out. The [orphan widget tests](../../../test/redact-orphan-widget.test.ts)
check the fallback when the form tree cannot locate the field.

### Compare a mark over a shared field

For `ny1p`, combine the [pending outline](#pending-marks-and-flattening)
with [terminal field removal](2026-12-18-form-template-editing.md#removing-a-terminal-field).
On two Letter pages, give one text field named `code` the value `AB-123`
and a widget at `[72, 650, 252, 674]` on each page. Use `AttachWidget`
for page 2. Add one mark on page 1 with `rect: [68, 645, 256, 677]`
and `overlayText: 'REMOVED'`. Save and reopen a fresh copy for each row.

Keep `const held = doc.Form` and look up `code` before editing. Compare
`held.Fields.length` with a fresh `doc.Form.Fields.length` immediately
after the edit. Save, reopen and inspect both pages. Here the reopened
field count always matched the fresh lookup.

| Edit | Return | Held / fresh fields | Annotations on pages 1 / 2 | Pages showing AB-123 in `ToSvg()` |
|---|---|---|---|---|
| None | — | 1 / 1 | Widget and Redact / Widget | Both |
| `held.RemoveField('code')` | true | 0 / 0 | Redact / none | Neither |
| `doc.ApplyRedactions()` | 1 | 1 / 0 | None / none | Neither |
| `doc.ApplyRedactions({ keepAnnotations: true })` | 1 | 1 / 1 | Widget / Widget | Both |
| `doc.FlattenAnnotations()` | 3 | 1 / 1 | None / none | Both |

Both application paths yielded `REMOVED` as page 1 text. Only the
flattened file yielded `AB-123` from `GetText()` on both pages. The
[field removal helper](../../../src/redactannots.ts) can leave a
held form out of date (`vh22`). Use a new lookup and check for
[other references to the widget](#check-a-widget-targeted-by-a-hide-action)
before drawing conclusions about the saved answer.

### Check a widget targeted by a Hide action

For `mssf`, repeat the removal with a [viewer action](../../../README.md#control-layer-and-annotation-visibility)
outside the cut. In a Letter PDF place text `A123` at (72, 700), then a
text field named `phone` at `[72, 690, 150, 720]`. Set its value to
`Example321`. Add a link at `[200, 500, 310, 525]` with the action
`{ type: 'hide', targets: [page.Annotations[0]] }`. The first annotation
is the field's widget. Save and reopen the input before each edit.

Use the rectangle `[68, 690, 160, 720]` for `Redact` and for a mark
followed by `ApplyRedactions`. On another copy use `RedactText('A123')`.
Keep the default annotation removal and reopen a standalone save.

| Target on the surviving link | Fields left | Saved value |
|---|---:|---|
| Widget handle | 0 | `Example321` remains reachable through the link |
| Field name `'phone'` | 0 | The name remains, but the answer is absent |
| Control with no link | 0 | The answer is absent |

All three edits gave the same results. Resolve the surviving link's
`/A`, then `/T` and inspect the referenced dictionary's `/V`. A target
can also be an array. The typed action and the field list alone can
miss this value (`iifw`). Compare [ordinary note removal](2026-12-19-interactive-actions-and-stamps.md#follow-actions-through-a-redaction)
where the surviving action drops its reference.

### When only the popup overlaps

The [tagged replacement example](../../../README.md#check-the-replacement-in-the-structure-tree)
connects the four checks in `8pm0`. Regenerate a [FreeText appearance](2026-12-18-authoring.md#freetext-appearance-fonts)
and verify its local font (`cu3b`). Compare stored text and painted text
after removal (`mssf`). Then check the marker and paragraph (`nmjf`)
and the [painted path warning](2026-12-18-authoring.md#painted-paths-and-pdfua)
(`hdsx`). Keeping the comment changes both search results without
changing the warning count.

To check the reverse popup link (`4tob`), keep the mark's right edge
at 160. Set the comment's `rect` to `[161, 690, 260, 730]` and add
`popup: { rect: [80, 700, 140, 750], open: true }`. Set the popup's own
`Contents` to `'Popup data'`. Apply the mark with default options and
reopen a full save.

| Comment left edge | Remaining page entries | Reachable from the parent |
|---|---|---|
| 160 | None | Both dictionaries leave the saved document. |
| 161 | FreeText only | `saved.resolve(parent.Dict.get('Popup'))` still returns the window and its text. |

Both runs consumed one mark. At 161 the saved bytes still contained
`Popup data`. Check the surviving parent's dictionary even if the
page lists no popup. This case is distinct from [adding a second window](../../../README.md#add-a-freetext-callout-and-popup).

## Marker and overlay tagging

For `nmjf` and `p7se`, set a language and start with a tagged page that has no
`UntaggedContent` warning. Compare the full set of rules before and after
the edit. Inspect the stream and structure independently.

- Immediate redaction and the normal applied fill put the marker inside
  `/Artifact BMC … EMC`. An unwrapped fill can trigger the
  [painted path warning](2026-12-18-authoring.md#painted-paths-and-pdfua)
  (`hdsx`). A page warning cannot identify which operation caused it.
- The [overlay writer](../../../src/redactapply.ts) allocates one `P`
  per text-bearing mark. Follow the marked text back to the same paragraph
  across multiple quads and repeats. In the reopened README example,
  `GetStructTree()?.GetText()` contained `REMOVED` with either annotation
  setting. Check the paragraph's position as well as its text.
- A usable imported `/RO` takes precedence. Check that the paragraph wraps
  the Form draw (`Do`) and that its paths inherit the marking. A paragraph
  around artwork supplies no textual description by itself.
- Repeat without a structure tree. The replacement still paints and the
  writer adds no marked-content wrappers.

For a combined `nmjf` and `mssf` check, [apply a mark beside a link](../../../README.md#check-links-and-bookmarks-after-applying-a-mark).
The reopened page has one artifact and the tree reads `REMOVED` with
either annotation setting. Compare the remaining annotations, viewer
actions and attachment destination independently.

### Locate a warning after application

For `p7se` use [the replacement example](../../../README.md#check-the-replacement-in-the-structure-tree).
Omit the FreeText annotation to isolate the mark. On each pass reopen
the saved output, inspect `page.Contents` and compare the extracted
page text with `GetStructTree()?.GetText()`. Filter `Warnings` by
`UntaggedContent` for parts 1 and 2. Both gave these page lists.

| Operation on a fresh copy | Text on page and in tree | Pages flagged |
|---|---|---|
| Hide the mark and save | `A123` | `[]` |
| Remove the mark | `A123` | `[]` |
| Flatten the visible mark | `A123` | `[1]` |
| Apply the mark, visible or hidden | `REMOVED` | `[]` |
| Clear `OverlayText` and apply | Empty | `[]` |
| Apply, then paint an unmarked square at (18, 18) | `REMOVED` | `[1]` |

The applied fill has `68 690 92 30 re` and `f` between `/Artifact BMC`
and its `EMC`. The caption appears in a separate `/P` sequence with
an MCID. Without the caption the artifact still encloses the fill.
The last row adds `18 18 8 8 re` and `f` outside both sequences.
The flattened copy instead places a preview Form with `Do`. The two
warnings identify the same page for different reasons. Check the
operators around each paint and the caption's parent tree entry.

### What the warning can establish

The [validator](../../../src/structvalidate.ts) checks page content,
including filled and stroked paths. A pending mark's appearance is
separate from that content. Once an untagged annotation is flattened,
its outline becomes a page drawing that the rule can see.

For `p7se`, draw a black rectangle with `PageGraphics` and a white
`REMOVED` caption with `AddText` on otherwise empty tagged pages. Vary
the artifact wrapper around the rectangle and the paragraph tag on the
caption independently. Compare with a real applied mark. The reopened
copies on 2026-12-19 gave these results.

| Fill | Caption | `UntaggedContent` warnings on the page |
|---|---|---:|
| Unmarked | Paragraph | 1 |
| Artifact | Unmarked | 1 |
| Unmarked | Unmarked | 1 |
| Artifact from application | Paragraph from application | 0 |

The first three reports are indistinguishable by count. Check that the
fill itself occurs inside `/Artifact BMC … EMC` and that the replacement
is reachable through its paragraph. The same [two checks for table
decoration](2026-12-18-authoring.md#tagged-table-authoring) distinguish
a missed border or background from untagged cell text.

Run the [tagging](../../../test/redact-tagging.test.ts) and
[vector](../../../test/untagged-vector.test.ts) cases together.

```sh
npm test -- test/redact-annots.test.ts test/redact-orphan-widget.test.ts test/redact-tagging.test.ts test/redact-apply.test.ts test/untagged-vector.test.ts test/readme-api.test.ts
```

## Accessibility text

In [the semantic tests](../../../test/redact-semantics.test.ts) (`cid0.1`,
`fda29eff`), the rectangle `[49, 99, 55, 113]` removes the first glyph of
`abc`. After saving and reopening, `bc` remains. The test decodes content
operands and inspects dictionaries and indirect strings. It finds none of
the original `private-` strings. The public owner survives in both the
saved objects and Markdown.

Partial edits clear `/ActualText`, `/Alt` and `/E` on enclosing marks,
their structure owners and ancestors. Verify that other uses of shared
named properties keep their attributes and that inherited resources do
not leave an unused private description reachable. See also the
[inherited Form](../../../test/redact-inherited-form.test.ts) and
[shared resource](../../../test/shared-resources-edit.test.ts) tests.
`scrubMetadata` controls document Info and catalog XMP separately.

## Check axis-aligned image samples

Run the [red tile example](../../../README.md#check-the-pixels-under-a-redaction)
for `gq8`. Compare `Decode()` on the saved Flate image with `ToPixels()`
on the page. A white marker can cover zeroed samples. To check for
unintended disclosure, repeat with `const layer = doc.OptionalContent.AddLayer('Scan', { visible: false })`
and pass `{ layer }` as the third `AddImage` argument. With the layer
still hidden, column 90 of row 0 changes from white to red. The
replacement lacks the original image's `/OC` (`shrt`).

For two placements, use [`buildPlacedImagePdf`](../../../test/helpers/build-image-pdf.ts)
with the [4 × 4 RGB grid](../../../test/redact-image.test.ts). Red
values run from 10 to 25 in row order, green is 100 and blue is 200.
Draw `Im0` in adjacent 100-point squares starting at x = 0 and x = 100.
On fresh copies, redact `[0, 0, x, 100]`, save in full and reopen.

| Right edge | Left draw | Right draw |
|---|---|---|
| 50 | `RdImg0` starts with red values 0, 0, 12, 13. | `Im0` retains every original sample. |
| 99 | The cut reaches the fourth column. | `Im0` keeps its original binding. |
| 100 | The entire draw disappears. | Edge contact alone creates `RdImg0` with unchanged samples (`hjtp`). |

Give `Im0` a direct binding to a hidden layer. At x = 100 the right
draw loses that binding. Column 150 of row 0 changes from white to
RGB (12, 100, 200) even though the cut covers none of that placement.

For `g1sf` draw a single 10 × 10 RGB image with every component set to
100 in the first square. Count zeroed RGB triples after reopening.
The inverse transform can place an exact edge just beyond a pixel
boundary before outward rounding. `[0, 0, 70, 100]` cleared 80 pixels
instead of 70. Cutting from the bottom to y = 70, 80 and 90 across
the full width cleared 80, 90 and 100 pixels respectively.

### Check packed colour samples

For `njs` (`ee12683a`), use [buildPlacedRawImagePdf](../../../test/helpers/build-image-pdf.ts)
with `width: 4`, `height: 1` and `cm: '100 0 0 100 0 0'`. Supply the
bytes below as `samples`. The builder wraps them in Flate. Redact
`[0, 0, 25, 100]`, then repeat with a mark and `ApplyRedactions()` on
another copy. Both paths give the following hex bytes from `Decode()`
after a full save. Each replacement uses Flate and keeps the listed
colour space and bit depth.

| Colour space | Bits per component | Before | After |
|---|---:|---|---|
| DeviceGray | 1 | `bf` | `3f` |
| DeviceGray | 2 | `e4` | `24` |
| Indexed, gray palette | 4 | `ab cd` | `0b cd` |
| Indexed, RGB palette | 8 | `01 02 01 02` | `00 02 01 02` |
| DeviceCMYK | 8 | `0a 0b 0c 0d 0e 0f 10 11 12 13 14 15 16 17 18 19` | `00 00 00 00 0e 0f 10 11 12 13 14 15 16 17 18 19` |
| DeviceGray | 16 | `12 34 56 78 9a bc de f0` | `00 00 56 78 9a bc de f0` |

The [public example](../../../README.md#check-packed-samples-after-redaction)
uses `[/Indexed /DeviceGray 15 <000102030405060708090a0b0c0d0e0f>]`.
For the RGB palette use `[/Indexed /DeviceRGB 2 <ff000000ff000000ff>]`.
Index zero selects red even though the default marker paints black.
The [sample writer](../../../src/imageredact.ts) clears only the covered
bits. The low four bits in the first row of the table are padding.
The low four bits in the 4-bit example belong to the next pixel.

### Compare two draws of an unfiltered image

Use [emitObjs](../../../test/helpers/build-image-pdf.ts) to place one
4 × 1 DeviceGray XObject twice on a 200 × 100 page. Start with
8-bit samples `[10, 20, 30, 40]`. Use these page operators.

```text
q 100 0 0 100 0 0 cm /Im0 Do Q
q 100 0 0 100 100 0 cm /Im0 Do Q
```

Save an independent snapshot of the input before opening. Cut the
first column of the left draw with `Redact([[0, 0, 25, 100]])`.
Compare the input with its snapshot and inspect both resources after
a full save. Look up the images by name. Resource order can differ
from placement order.

| Source filter | Input array changed | `Im0` on right | `RdImg0` on left | Red at (110, 0), scale 1 |
|---|---|---|---|---:|
| FlateDecode | No | 10, 20, 30, 40 | 0, 20, 30, 40 | 10 |
| None | Yes | 0, 20, 30, 40 | 0, 20, 30, 40 | 0 |

The [partial rewrite](../../../src/redact.ts) blanks samples in place.
For raw streams the decoded array can share storage with the original
PDF (`sqd2`). The replacement has a separate name in both cases.
With packed 4-bit input `ab cd` the same problem changes both draws
to `0b cd`. Opening a byte copy protects the caller's original array
but leaves the two draws in the edited document sharing a source.

### Compare grayscale samples with the preview

Repeat the single-placement test above with a row of four black
DeviceGray pixels and default decoding. At scale 1 inspect (80, 50)
outside the cut. Before and after editing, 1-bit and 8-bit inputs
give red 0. For 2, 4 and 16 bits, the page shows white even though
the sample bytes are zero (`y5xv`). The [RGBA decoder](../../../src/imagergba.ts)
can skip the image. Verify packed data separately.

For 8-bit input add `extra: '/Decode [1 0]'`. All-zero input still
shows black and all-255 input still shows white at that position
(`77fs`). The replacement keeps the inverted mapping in its dictionary.
Check the source first to distinguish an existing rendering problem
from a change made during redaction.

## Rotated and skewed images

For `66r`, verify the [pixel selection rule](../../../README.md#redact-a-rotated-or-skewed-image)
on the stored image. A solid marker can hide a missed pixel. The
[geometry tests](../../../test/imageredact.test.ts) exercise both
`coveredPixelBox`, which rejects a quarter turn, and `coveredPixelRegion`,
which handles it. The [saved PDFs](../../../test/redact-image.test.ts)
exercise the latter for both an XObject and an inline image.

```sh
npm test -- test/imageredact.test.ts test/redact-image.test.ts
```

To check skew as well, use [`buildPlacedImagePdf`](../../../test/helpers/build-image-pdf.ts)
with `width: 4`, `height: 4`, `samples: new Uint8Array(48).fill(120)`,
`mediaBox: '0 0 120 100'` and one placement from the table. Pass the
rectangle in a one-element array to `page.Redact`. Reopen `doc.Save()`
and read `page.Images[0].Decode()`. Each row below lists the zero-based
columns whose RGB triples changed to zero. Rows start at the top.

| Placement matrix | Rectangle | Row 0 | Row 1 | Row 2 | Row 3 |
|---|---|---|---|---|---|
| `0 100 -100 0 100 0` | `[0, 0, 50, 50]` | 0, 1 | 0, 1 | none | none |
| `80 0 40 80 0 0` | `[40, 0, 80, 80]` | 0, 1 | 1, 2 | 1, 2 | 2, 3 |
| `80 0 -40 80 40 0` | `[40, 0, 80, 80]` | 2, 3 | 1, 2 | 1, 2 | 0, 1 |

All other components remain 120. The skewed case distinguishes a test
of each pixel center from clearing the bounding box of the mapped cut,
which would erase all four columns on every row.

### Check a cut through pixel centres

Run [`checkRotatedCut`](../../../README.md#redact-a-rotated-or-skewed-image)
with the quarter turn above. For an N × N image initialize all 3 × N × N
bytes to 120. The top row's centres map to page x = 50 / N. With a cut
`[0, 0, right, 100]`, compare the saved top row with the other rows.

| N | Right edge | Expected cleared rows | Observed cleared rows |
|---:|---:|---|---|
| 4 | 10 | None | None |
| 4 | 12.5 | Row 0 | Row 0 |
| 5 | 9.99 | None | None |
| 5 | 10 | Row 0 | None (`xf1h`) |
| 5 | 10.01 | Row 0 | Row 0 |

Repeat with an inline RGB image using `/BPC 8`, `/F /AHx` and `78`
for each sample byte. Inspect `page.InlineImages[0].Decode()` on the
reopened page. Both paths give the same results. At N = 5, an inverse
coordinate of 0.9 gives `(1 - 0.9) * 5` just below 0.5. The strict edge
test can exclude a centre even when its forward position lies on the cut.
The 0.01 pt change is a diagnostic control for these placements only.

For a skewed 3 × 3 control with matrix `80 20 20 80 0 0`, the centre
of column 2, row 2 maps to (70, 30). A cut at `[0, 0, 70, 125]`
leaves this sample unchanged too. Inspect decoded bytes even if the
page marker looks complete.

## Partial inline images

For `357`, place an image over `[0, 0, 100, 100]` and redact the left half.
Use a full save and inspect the reopened content beneath the marker. In
the [DeviceGray example](../../../README.md#redact-part-of-an-inline-image)
the original page content is

```text
q 100 0 0 100 0 0 cm BI /W 8 /H 1 /CS /G /BPC 1 /F /AHx ID ff> EI Q
```

Expect one inline image with filter `FlateDecode`. The decoded row changes
from `0xFF` to `0x0F`. The covered high bits share a byte with the four
uncovered pixels. A stencil has a different [clearing rule](#inline-image-masks).

The [integration cases](../../../test/redact-image.test.ts) also check
that a 4 × 4 RGB image stays inline with the first two columns blanked,
that a rotated placement selects the intended samples and that an opaque
JPEG becomes RGB. A truncated JPEG must raise `UnsupportedFeatureError`
on partial coverage. Full coverage can remove the operator without decoding.

```sh
npm test -- test/redact-image.test.ts test/imageredact.test.ts test/inline-image.test.ts test/redact-form-placements.test.ts
```

### Two placements of one inline image

Use [`buildSvgPdf`](../../../test/helpers/build-svg-fixtures.ts) with a
100 × 20 page. Give the Form a `/BBox [0 0 40 20]`, an empty resource
dictionary and this content. Use its byte length for `/Length`.

```pdf
q 40 0 0 20 0 0 cm BI /W 4 /H 2 /CS /RGB /BPC 8 /F /AHx
ID 112233445566778899aabbcc0102030405060708090a0b0c> EI Q
```

Register the Form as `/Fm` in the page's XObject resources. Draw it
twice with `q /Fm Do Q q 1 0 0 1 60 0 cm /Fm Do Q`. For a control,
put the same inline operators directly at both locations. Start
each case from the original. Save a standalone PDF and check the
[reopened draws](../../../README.md#check-two-placements-of-an-inline-image).

| Rectangles passed to `Redact` | First draw | Second draw |
|---|---|---|
| `[[10, 10, 30, 20]]` | Top row becomes `112233 000000 000000 AABBCC` | Original ASCIIHex data |
| `[[10, 10, 30, 20], [60, 0, 70, 10]]` | Same top row edit | Bottom row becomes `000000 040506 070809 0A0B0C` |
| `[[0, 0, 40, 20]]` | Removed | Only remaining inline image |
| `[[50, 0, 55, 15]]` | Unchanged | Unchanged |

The direct and Form cases give the same samples. Each partial edit
uses Flate. `page.Images` stays empty. An inline handle obtained before
the edit retains the old samples. Check the [Form isolation code](../../../src/redactformplacements.ts)
and [tagged Form restrictions](#repeated-tagged-forms) separately.

### Named inline colour spaces

Use a single copy of the RGB image above on a 4 × 2 page with matrix
`4 0 0 2 0 0`. Change `/CS /RGB` to `/CS /MyRGB` and put
`/ColorSpace << /MyRGB /DeviceRGB >>` in the page or Form resources.
Before redaction, both variants return the same 24 bytes from
`InlineImages[0].Decode()`. At scale 1, the first pixel from
`ToPixels()` is `[17, 34, 51, 255]` with the direct name and
`[17, 17, 17, 255]` with the alias (`16fq`).

Redact `[[1, 1, 3, 2]]`. The top row starts with `112233` for direct
RGB but `111111` for the alias. Even the untouched bottom row changes
from `010203 040506 070809 0A0B0C` to `555555 666666 777777 888888`
(`nmb1`). The [sample layout check](../../../src/redact.ts) cannot
determine the component count from the resource name alone. Compare
the entire decoded image after saving, including pixels outside the cut.

## Inline image masks

For `2zs`, compare [the saved bytes](../../../README.md#redact-part-of-an-inline-stencil)
with the [inline fixtures](../../../test/redact-image.test.ts). Both
images paint all eight pixels before editing. The placement spans
`[0, 0, 100, 100]` and the redaction covers `[0, 0, 50, 100]`.

Pass one of these content streams at a time to
[`buildMultiStreamPage`](../../../test/helpers/build-edit-pdf.ts) in a
one-element array. Use the resulting PDF with `redactHalfStencil`.

```pdf
q 100 0 0 100 0 0 cm BI /W 8 /H 1 /IM true /BPC 1 /F /AHx ID 00> EI Q
q 100 0 0 100 0 0 cm BI /W 8 /H 1 /IM true /BPC 1 /D [1 0] /F /AHx ID FF> EI Q
```

| Input | After `Save()` and reopen | What to inspect |
|---|---|---|
| `/IM true` with byte `00` | `F0` | Left four bits become 1. |
| `/IM true /D [1 0]` with byte `FF` | `0F` | Left four bits become 0. |

Use `page.InlineImages[0].Decode()` and inspect the normalized
`Dict.get('ImageMask')`. Expect `true` and `Filter === 'FlateDecode'`.
The placement still contains a `BI` operator. It needs no new image
resource or soft mask. The opaque marker hides both successful and
failed edits, so a screenshot cannot establish the stored values.

The [bit tests](../../../test/imageredact.test.ts) also cover a three-pixel
row. Editing the first pixel on row two must leave row one and the
unused low bits untouched. Compare with full coverage, which removes
the inline operator, and a truncated inline JPEG, which fails partial
redaction.

```sh
npm test -- test/imageredact.test.ts test/redact-image.test.ts test/inline-image.test.ts test/inline-image-render.test.ts
```

### Check a cut across two bytes

Use a 10 × 2 mask with no explicit `/BPC`. The image reports one bit
per pixel. The two rows have different padding so a row mix-up is visible.

```pdf
q 100 0 0 20 0 0 cm BI /W 10 /H 2 /IM true /F /AHx ID 0015002A> EI Q
```

Redact columns 7 and 8. Use a fresh input for each rectangle and read
the four bytes from the reopened page. Each pair of bytes starts a new
row. The low six bits of the second byte in each row are padding.

| Mapping and initial bytes | Top row `[70, 10, 90, 20]` | Bottom row `[70, 0, 90, 10]` |
|---|---|---|
| Default, `00 15 00 2A` | `01 95 00 2A` | `00 15 01 AA` |
| Add `/D [1 0]` and use `FF EA FF D5` | `FE 6A FF D5` | `FF EA FE 55` |

### Redact a stencil after cropping

Repeat the two-byte cut above on fresh pages. Set `MediaBox` to
`[0, 0, 100, 20]` and `CropBox` to `[60, 0, 100, 20]`. Try `Rotate`
values 0 and 90. In both cases use `page.Redact([[70, 10, 90, 20]])`.
Count columns from the image's left edge in unrotated page space.
The cut clears columns 7 and 8 of the top row, counting from zero.

| Stencil | Before | `InlineImages[0].Decode()` after reopening |
|---|---|---|
| Default | `00 15 00 2A` | `01 95 00 2A` |
| `/D [1 0]` | `FF EA FF D5` | `FE 6A FF D5` |

Rotation changes the scale-1 preview from 40 × 20 to 20 × 40 pixels.
The saved bytes agree across rotations, including the bottom row and
unused bits. Cropping alone leaves all the original samples in place.

### Fax images after partial redaction

The [fax decoder](../../../src/ccitt.ts) returns packed ink bits.
For the following Group 4 row, `Decode()` returns `F0`. The corresponding
PDF samples for an unfiltered image are `0F`. Use a white 8 × 1 page
at scale 1. Compare black (`B`) and white (`W`) pixels from left to right.

```pdf
q 0 g 8 0 0 1 0 0 cm BI /W 8 /H 1 /IM true
/F [/AHx /CCF] /DP [null << /K -1 /Columns 8 /Rows 1 >>]
ID 26ae002002> EI Q
```

For the plain control, replace the filters, parameters and data with
`/F /AHx ID 0F>`. For grayscale, replace `/IM true` with `/CS /G /BPC 1`.
Redact `[0, 0, 2, 1]`, save and reopen. Inspect both the decoded byte
and columns 2–7 beyond the marker.

| Input | Before | Saved Flate byte | After |
|---|---|---|---|
| Plain stencil | `BBBBWWWW` | `CF` | `BBBBWWWW` |
| Fax stencil | `WWWWBBBB` | `F0` | `BBWWBBBB` |
| Plain DeviceGray | `BBBBWWWW` | `0F` | `BBBBWWWW` |
| Fax DeviceGray | `BBBBWWWW` | `30` | `BBWWBBBB` |

The [stencil renderer](../../../src/imagergba.ts) already reverses
the fax marks before editing (`90jh`). The [inline stencil rewrite](../../../src/redact.ts)
writes the uncovered ink bits directly into Flate (`at8z`). A visual
comparison alone can miss this because both paths use the same polarity.
The DeviceGray result also reproduces with an image XObject (`vfji`).

## JPEG soft masks

For `hu8` the JPEG is the grayscale `/SMask` of an image XObject.
The [regression test](../../../test/redact-image.test.ts) cuts the left
half of a 4×4 image and checks the remaining alpha against 128 within
six levels. To test resampling and the marker separately, use the
[image builder](../../../test/helpers/build-image-pdf.ts) and each
[JPEG encoder](../../../test/helpers/build-jpeg.ts) in turn.

1. Encode 16×8 samples with `comps: 1`. In each row set columns 0–7
   to 64 and 8–15 to 192. Use `encodeBaselineJpeg`, then
   `encodeProgressiveJpeg` with `successive: true`.
2. Pass the bytes to `buildPlacedImageWithSMaskPdf` as
   `smask: { width: 16, height: 8, filter: 'DCTDecode', raw }`.
   Use eight red RGB pixels in a 4×2 grid, `mediaBox: '0 0 40 20'`
   and `placements: ['40 0 0 20 0 0']`.
3. Run the [PNG check](../../../README.md#check-a-jpeg-soft-mask-after-redaction).
   Inspect both rows after a full save. At base pixel `(x, y)` the
   [decoder](../../../src/imagergba.ts) samples mask pixel `(4x, 4y)`.
   The white marker paints over the black replacement pixels.

| Mask | Alpha before the edit | Alpha after clearing column 0 |
|---|---|---|
| Baseline or progressive | 64, 64, 192, 192 | 255, 64, 192, 192 |
| All samples 255 | 255, 255, 255, 255 | All opaque, no replacement mask |
| Same two tones with `/Decode [1 0]` | 64, 64, 192, 192 | Expected 255, 191, 63, 63. Observed 255, 64, 192, 192 (`xl3q`). |
| Only the first eight JPEG bytes | Opaque fallback | All opaque, no replacement mask (`40do`) |

The [writer](../../../src/imageredact.ts) stores straight RGB and,
when needed, a separate 8-bit DeviceGray mask, both with Flate.
An undecodable base image can stop the edit. A failed mask decode
can instead expose previously transparent areas. Compare the original
mask itself with saved alpha before sharing the result.

## Baseline JPEG redaction

For `b3b`, run the [white marker example](../../../README.md#redact-part-of-a-baseline-jpeg)
from the repository root. The [mozjpeg fixture](../../../test/fixtures/jpeg/PROVENANCE.md#comparing-the-libjpeg-images)
is an 8-bit, 61 × 37, 4:4:4 JPEG. The placement starts at x = 40 and
spans 305 points. The right edge of the redaction falls at
`(192.5 - 40) / 5 = 30.5` in image coordinates.

1. Before editing, `ImageInfo.Decode()` returns the encoded JPEG.
   For an RGB reference, run the internal [`decodeJpeg(jpeg).data`](../../../src/jpeg.ts)
   on the fixture. The original PPM predates JPEG compression.
2. Reopen the full save and check for one `FlateDecode` image with
   8-bit DeviceRGB samples. Its `Decode()` result has 6,771 bytes.
   In every row, compare columns 0–30 against black and 31–60 against
   the decoded JPEG. The check found 1,147 cleared pixels and 1,110
   unchanged pixels. The first surviving triple was (118, 10, 59).
3. Check the [redaction tests](../../../test/redact-image.test.ts) for
   the 8 × 8 baseline input and a truncated stream. The former clears
   exactly four columns. The latter raises `UnsupportedFeatureError` on
   partial coverage. A fully enclosed draw can be removed without decoding.

[`decodeImageRgba`](../../../src/imagergba.ts) also handles other
decodable images outside the sample-preserving path. Redacting the left
half of the [JPX ramp](../../../test/jpx-render.test.ts) and the JBIG2
[`generic_pdf`](../../../test/helpers/jbig2-fixtures.ts) produced an
8-bit Flate RGB replacement in each case.

```sh
npm test -- test/redact-image.test.ts test/imageredact.test.ts test/jpeg.test.ts test/jpeg-real.test.ts
```

### Two draws of one baseline JPEG

Reuse the [same JPEG](#baseline-jpeg-redaction) in one image XObject
named `/Im0` on a 400 × 500 page. Use these two draws in content order.

```text
q 305 0 0 185 40 100 cm /Im0 Do Q
q 305 0 0 185 40 300 cm /Im0 Do Q
```

Call `page.Redact` once per experiment on a fresh copy. Use the white
marker from the example. After a full save and reopen, compare the
[placements](../../../README.md#edit-one-image-placement) and
[image resources](../../../README.md#extract-and-replace-embedded-images).

| Rectangles | Reopened `page.Images` in resource order |
|---|---|
| `[[40, 100, 192.5, 285]]` | Original DCT stream first, then one Flate replacement. The **first draw** uses the replacement. |
| `[[40, 100, 192.5, 285], [40, 300, 192.5, 485]]` | Two Flate replacements. Each passes the 61-column comparison above. |

Both runs retain two draws. In the first run the untouched draw still
needs the entire 1,262-byte JPEG. Its `Decode()` result matches the
fixture byte for byte. In the second run that byte sequence is absent
from the saved PDF. This last check applies to this fixture only.
Re-encoding can change bytes while preserving visible content.

## Progressive JPEG redaction

For both this image and the [12-bit sample](#partial-redaction-of-a-12-bit-jpeg),
[check the final encoding](2026-12-17-codecs-standards-and-loaders.md#re-encode-redacted-images)
if applying a save filter. The examples below use ordinary saves.

For `3ee`, run [the README example](../../../README.md#redact-part-of-a-progressive-jpeg)
with the eight-pixel square from [the redaction test](../../../test/redact-image.test.ts).
[The fixture encoder](../../../test/helpers/build-jpeg.ts) uses
`successive: true` for a flat RGB colour of `[200, 100, 50]`.
After saving, expect a single Flate-compressed DeviceRGB image.
Every row starts with four black pixels. The example prints the
last cleared pixel and its neighbour, `[0, 0, 0, 200, 100, 50]`.

For an independent input, place [mozjpeg's progressive image](../../../test/fixtures/jpeg/PROVENANCE.md#comparing-the-libjpeg-images)
with `buildSingleImagePdfWithCm` from [the image helper](../../../test/helpers/build-image-pdf.ts).
Use `width: 227`, `height: 149`, `bits: 8`, `colorSpace: 'DeviceRGB'`,
`filter: 'DCTDecode'` and `cm: '100 0 0 100 0 0'` with the JPEG as `raw`.
Keep the same redaction rectangle and compare all reopened RGB triples
with `decodeJpeg(raw).data` from [jpeg.ts](../../../src/jpeg.ts).
The width is odd, so rounding the left half outwards clears columns
0–113. The manual check found 16,986 black pixels in that region and
16,837 unchanged pixels in columns 114–226. This comparison checks
the stored replacement independently of the visible page marker.
The [README example](../../../README.md#redact-part-of-a-progressive-jpeg)
prints `[0, 0, 0, 183, 63, 46]` across the cut in row zero.

### Check an inverted RGB mapping

Repeat with `extra: '/Decode [1 0 1 0 1 0]'` in the same JPEG placement
(`0i1c`). For each retained channel, subtract the decoded sample from
255 before comparing it with the replacement. The first retained pixel
should be `[72, 192, 209]`. On `81f805b3` it was `[183, 63, 46]`, and all
16,837 retained pixels matched the unadjusted JPEG. The replacement
had no `/Decode` entry. The cleared region was still black.

The [DCT path](../../../src/imagergba.ts) supplies pixels for both
rendering and editing. Comparing two renders through that path can
miss the lost mapping. Use the decoded samples and the explicit
inversion above as the reference.

```sh
npm test -- test/jpeg.test.ts test/jpeg-real.test.ts test/redact-image.test.ts
```

## Arithmetic, lossless and hierarchical JPEGs

For `ac6`, run [`redactHalfJpeg`](../../../README.md#redact-part-of-a-progressive-jpeg)
with one image per PDF. Use [`buildSingleImagePdfWithCm`](../../../test/helpers/build-image-pdf.ts)
with `filter: 'DCTDecode'`, `bits: 8`, `cm: '100 0 0 100 0 0'`, the
original JPEG as `raw` and `DeviceGray` or `DeviceRGB` as appropriate.
Use the final width and height from the [fixture table](../../../test/fixtures/jpeg/PROVENANCE.md#files-and-mode-checks).
This isolates redaction from the [first-frame issue](2026-12-17-scanned-images-and-embedded-fonts.md#compare-reference-and-final-jpeg-dimensions)
in `AddImage`.

On 30 December 2026, Node.js 24.16.0 passed these checks for 15 inputs.
The [boundary examples](../../../README.md#redact-arithmetic-lossless-and-hierarchical-jpegs)
give the first surviving sample in row zero.

| Inputs | Process | Cleared pixels per image | Retained pixels per image |
|---|---|---:|---:|
| `testimgari.jpg` | SOF9, 227 × 149 | 16,986 | 16,837 |
| Both `reference-lossless-*.jpg` | SOF3, 37 × 29 | 551 | 522 |
| Seven 37 × 29 `reference-hier-*.jpg` | Differential SOF5, 6, 7, 13 or 14 | 551 | 522 |
| `reference-hier-exp-edge.jpg` | SOF7, 38 × 30 | 570 | 570 |
| Four 16 × 16 RGB controls | SOF9, 10, 11 or 15 | 128 | 128 |

For the four controls, repeat `[200, 100, 50]` across a 16 × 16 RGB array.
Encode with the [arithmetic helpers](../../../test/helpers/build-jpeg-arith.ts)
(sequential and progressive with `successive: true` on the latter),
[lossless](../../../test/helpers/build-jpeg-lossless.ts) with `mode: 'arithmetic'`
and [hierarchical](../../../test/helpers/build-jpeg-hier.ts) with
`mode: 'arithmetic', residual: 'lossless', expand: 'hv'`.

Before editing, `image.Decode()` matched the encoded JPEG bytes. After a
full save, the replacement used Flate and DeviceRGB. Check every row.
Columns before `Math.ceil(width / 2)` contained black triples. All other
bytes matched [`decodeJpeg`](../../../src/jpeg.ts) on the original JPEG,
repeating each gray value across RGB. This comparison checks the edit.
The [independent decoder tests](../../../test/jpeg-real.test.ts) check
the reconstruction itself against external decodes. For shared images,
also [inspect the untouched draw](#two-draws-of-one-baseline-jpeg).

```sh
npm test -- test/jpegarith.test.ts test/jpeg.test.ts test/jpeg-real.test.ts test/jpeg-lossless.test.ts test/redact-image.test.ts
```

## Partial redaction of a 12-bit JPEG

Issue `1hw` shipped in `b5e1085e`. Run the [public example](../../../README.md#redact-part-of-a-12-bit-jpeg)
from the repository root. The [37 × 29 grayscale scan](../../../test/fixtures/dctdecode/ext_sof1_12bit_gray.jpg)
has `DCTDecode` and 12 bits per component.
The reopened edited placement uses `FlateDecode`, 8 bits per component
and `DeviceRGB`. Repeat with [the 4:2:0 colour scan](../../../test/fixtures/dctdecode/ext_sof1_12bit_ycc420.jpg).

Use the [boundary samples](../../../test/fixtures/dctdecode/PROVENANCE.md#partial-redaction-across-a-pixel)
to check the original and the replacement independently.

1. Compare `source.Decode()` with the JPEG file before editing. The
   original has compressed data even though `source.Bits` is 12.
2. The cut is 185 points into a 370-point placement. The
   [pixel bounds](../../../src/imageredact.ts) round 18.5 up to 19.
   In each row of the replacement, bytes 0–56 must all be zero.
3. Compare the remaining 54 bytes in each row with the corresponding
   [decoded JPEG samples](../../../src/jpeg.ts). Replicate each grayscale
   byte across RGB. Row zero starts at the top. Inspect all 29 rows.

```sh
npm test -- test/jpeg.test.ts test/jpeg-chroma.test.ts test/redact-image.test.ts
```

- The [decoder test](../../../test/jpeg.test.ts) compares reconstructed
  samples with the 12-bit input shifted right by four bits, allowing for
  DCT rounding. The [external JPEG fixtures](../../../test/fixtures/dctdecode/PROVENANCE.md#dct-colour-reconstruction)
  provide independent grayscale and subsampled colour comparisons.
- The [redaction test](../../../test/redact-image.test.ts) places an 8 × 8
  grayscale JPEG with a constant value of 3600 in a 100 × 100 rectangle.
  Redact the left half, reopen and inspect the replacement samples.
  Covered pixels are black. The right side stays within five levels
  of 225. Check the image bytes separately from the marker painted on top.
- [Partial redaction](../../../src/redact.ts) creates a private replacement
  for the affected draw. [Image encoding](../../../src/imageredact.ts)
  writes Flate RGB and a soft mask if transparency remains. Other draws
  of the original can survive. Use a full save and inspect every affected
  placement.

## Vector artwork

The [path tests](../../../test/redact-paths.test.ts) (`cid0.2`, `6a57a4a9`)
construct a transformed rectangle in one stream and fill it in the next.
Cutting `[75, 40, 105, 50]` leaves two red pieces with page-space bounds
`[80, 20, 100, 40]` and `[80, 50, 100, 80]`. The original rectangle and
its `diagram` description disappear from the decoded content.

For a reused stroked Form, the test removes the black marker from a
reopened test copy and compares every rendered pixel with separately
authored artwork. A stroke left intact beneath the marker would fail
that comparison. A crossing cubic and a partial stroke with incompatible
opacity must raise `UnsupportedFeatureError` before publishing the edit.
See [supported geometry](../../../README.md#vector-artwork).

## Repeated tagged Forms

The [structure tests](../../../test/redact-form-structure.test.ts)
(`cid0.3`, `fb319911`) edit either draw on one page and across two pages.
After a full save, the edited owner reads `isible`, the untouched owner
still reads `visible` and both upper labels remain. The tests compare the
untouched region or page pixel for pixel with the original.

Each Form has its own `/StructParents` key. For each marked-content ID,
follow the parent-tree entry to its owner. Check `/Stm` and any `/StmOwn`
against the invoked stream and resolve `/Pg` through the reference or its
ancestors. Verify reading order again after editing the other placement.

- [Draw copies](../../../test/redact-form-draw-copies.test.ts) and
  [placements](../../../test/redact-form-placements.test.ts) cover aliases,
  nested draws and the limits of object-level tagging.
- [Tree ownership](../../../test/redact-form-tree.test.ts) covers sparse
  arrays, siblings and shared descriptions. Ambiguous ownership must leave
  the original intact.
- [Structure lookup](../../../test/struct-form-stream.test.ts) checks how
  readers resolve marked content in a Form stream.

## Reproduce the checks

Run from the repository root with the development dependencies installed.
The focused run on 2026-12-16 passed 252 tests in 24 files, including
[save selection](../../../test/sign-incremental-survival.test.ts) and
[README API coverage](../../../test/readme-api.test.ts).

```sh
npm test -- test/redact test/imageredact.test.ts test/struct-form-stream.test.ts test/shared-resources-edit.test.ts test/sign-incremental-survival.test.ts test/readme-api.test.ts
```

The four [README examples](../../../README.md#redact-by-rectangle-or-text)
also compiled against the local TypeScript API. The review copy retained
`PRIVATE`. Both direct text redaction and applying the saved marks removed
it, kept `Public` and cleared the test title with `scrubMetadata: true`.
Each reopened output contained one revision and no pending marks.

### Independent page check

This optional Python check uses pypdf 6.21.4, pypdfium2 5.13.0 and Pillow.
Run it from the repository root. Node writes the saved PDF to memory.
pypdf checks the decoded operators and PDFium samples the two surviving
pieces and the marker. The observed RGB samples were red, black and red.

```python
from io import BytesIO
from subprocess import check_output
from pypdf import PdfReader
import pypdfium2 as pdfium

source = """
import { Document } from './src/index.ts';
import { buildMultiStreamPage } from './test/helpers/build-edit-pdf.ts';
const input = buildMultiStreamPage([
  'q 0 2 -1 0 100 20 cm 1 0 0 rg /Span << /ActualText (diagram) >> BDC 0 0 30 20 re',
  'f EMC Q',
]);
const doc = Document.Open(input);
doc.Pages[0].Redact([[75, 40, 105, 50]]);
process.stdout.write(doc.Save({ incremental: false }));
"""
data = check_output(["node", "--import", "tsx", "--input-type=module", "-e", source])
page = PdfReader(BytesIO(data)).pages[0]
ops = page.get_contents()
assert b"diagram" not in ops.get_data()
assert all(op != b"re" or args != [0, 0, 30, 20] for args, op in ops.operations)
assert all("/ActualText" not in args[-1] for args, op in ops.operations if op == b"BDC")
pdf = pdfium.PdfDocument(data)
image = pdf[0].render(scale=1).to_pil().convert("RGB")
samples = [image.getpixel((90, image.height - y)) for y in (30, 45, 70)]
assert samples == [(255, 0, 0), (0, 0, 0), (255, 0, 0)]
pdf.close()
print(samples)
```
