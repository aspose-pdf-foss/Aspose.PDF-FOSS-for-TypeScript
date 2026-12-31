# Interactive actions, stamp identity and Java bookmarks

Epic `n4mi` covers four round trips. Test each through a saved PDF so
the result includes serialization, object references and page ownership.
The [historical signature checks](2026-12-19-historical-adobe-signatures.md)
cover a separate question when the input is signed. A successful edit
can still leave an earlier signature covering only the original revision.

## Run locally

```sh
npm test -- test/actions.test.ts test/outline-actions.test.ts test/embedded-goto.test.ts test/merge-embedded-links.test.ts
npm test -- test/content-stamps.test.ts test/content-stamp-inventory.test.ts test/content-stamp-edits.test.ts
npm test -- test/java-bookmark-export.test.ts test/java-bookmark-import.test.ts test/java-bookmark-fixtures.test.ts
```

On 31 December 2026 these ten files passed alongside the
[codec and loader checks](2026-12-17-codecs-standards-and-loaders.md)
on Node.js 24.16.0. The combined run passed 404 tests in 25 files.
The [review menu](#check-a-review-menu-after-stamp-removal) also ran
against the TypeScript package entry point.

## Local links and URI actions

Run [Add and inspect links](../../../README.md#add-and-inspect-links)
for `c9p`. After reopening, the first link targets page 2 with `FitH`
at 720. Its border is 0.5 points and its feedback is `push`. The second
link retains its URI, one-point border and `outline` feedback. Both
links have `/A` and neither needs an `/AP`.

To check imported targets, start with a fresh copy for each row.
Call `doc.SetNamedDestination('intro', { page: 2 })` and add a local
link to page 2 with no explicit view. In a repository test, use
[PDF names](../../../src/types.ts) for the name operands. Save, reopen
and read the [typed handle](../../../src/annotation.ts).

| Change to the link dictionary | `Action` | `Dest` |
|---|---|---|
| Move the action's `/D` array to `/Dest` and remove `/A` | `undefined` | Page 2, `Fit` |
| Set `/Dest /intro` and remove `/A` | `undefined` | `{ name: 'intro' }` |
| Replace the GoTo action's `/D` with `/intro` | GoTo page 2, `Fit` | `{ name: 'intro' }` |
| Replace that name with `/missing` | `undefined` | `{ name: 'missing' }` |

The [action parser](../../../src/actions.ts) needs a page for a local
GoTo. The [destination reader](../../../src/outline.ts) can keep the
name alone. [Style edits](../../../test/annot-link-style.test.ts)
preserve the target, appearance and shared border data.

**Invalid view coordinates (`2fig`).** In the README example, replace
`top: 720` with `top: NaN`. The writer emits `/FitH NaN`. Reading the
reopened page's annotations raises `PdfParseError`. Either infinity
reproduces the failure. An out-of-range page instead raises `RangeError`
before attachment.

### Insert a page before the target

In [the link example](../../../README.md#add-and-inspect-links), keep
`const original = jump.Action` and call `doc.InsertPage(2, PageFormat.Letter)`
before saving. [`encodeAction`](../../../src/actions.ts) writes a page
reference into the GoTo destination. Reading the handle again resolves
that reference against the current page list.

| Read | Expected local target |
|---|---|
| `original` captured before insertion | Page 2, `FitH`, top 720 |
| Fresh `jump.Action` and `jump.Dest` after insertion | Page 3, `FitH`, top 720 |
| First link on page one after reopening | Page 3, where `GetText()` returns `Results` |

The URI link still has no `Dest`. Compare both links' `BorderWidth` and
`Highlight` with the original values above. These checks cover viewer
feedback. [Text highlight opacity](2026-12-19-form-removal-and-flattening.md#highlight-opacity)
belongs to a separate markup annotation.

## Phase 3 annotation and metadata checks

The [original design](../specs/2026-06-18-annotations-xmp-design.md)
(`crz`) covers four annotation families and document metadata.
Use a fresh Letter document to check the two stores independently.

```ts
import { Document, PageFormat } from '@asposefoss/pdf';

const doc = Document.New(PageFormat.Letter);
const page = doc.Pages[0];
page.AddTextNote({ rect: [36, 700, 60, 724], author: 'Reviewer' });
page.AddLink({ rect: [72, 680, 160, 698], action: { type: 'goto', page: 1 } });
page.AddHighlight({ quads: [72, 660, 160, 660, 72, 644, 160, 644] });
page.AddStamp({ rect: [72, 580, 180, 620], name: 'Approved' });
doc.SetMetadata({ title: 'Review' });
doc.SetXmp({ authors: ['Ada', 'Jo'], subjects: ['proof'] });

const saved = Document.Open(doc.Save());
for (const a of saved.Pages[0].Annotations) {
  console.log(a.Subtype, a.Dict.has('AP'), a.Print);
}
console.log(saved.GetMetadata().author, saved.GetXmp().title); // Ada, Jo Review
console.log(saved.GetXmp().subjects); // ['proof']
saved.Close();
doc.Close();
```

All four have the Print flag. Only the highlight and stamp carry
appearances. The note's author stays on the annotation. The document
authors mirror into Info and the subject bag stays in XMP. Compare
[appearance checks](2026-12-19-form-removal-and-flattening.md#highlight-opacity)
and [shared properties](2026-12-18-standards-and-document-properties.md#shared-document-properties).

```sh
npm test -- test/annotation.test.ts test/annot-link-style.test.ts test/actions.test.ts test/xmp.test.ts test/metadata-sync.test.ts
```

### Edit and exchange a saved review

The [round trip](../../../README.md#edit-a-saved-review-without-changing-the-document-authors)
exercises the original `tum` workflow. Use annotation `Name` to find
the saved handle. Check the subtype before reading the typed properties.

| Check | Before editing | After another save and reopen |
|---|---|---|
| Note (`fu3`) | `Text`, author Jo, contents `Verify` | Author Sam, contents `Verified` |
| URI link (`c9p`) | `link` targets `https://example.org/` | Same action and target |
| Text markup (`vpm`) | `mark` is a highlight with an appearance | No handle named `mark` |
| Stamp (`82t`) | `Name` is `stamp`, `StampName` is `Approved` | Both names and the appearance survive |
| Document properties (`rwn`, `82q`) | Info author `Ada, Lin`, XMP authors `['Ada', 'Lin']` | Same authors and XMP subject bag `['proof']` |

For the handle and lifecycle checks (`tpa`, `pjo`), enumerate
`page.Annotations` again after removing the highlight. A previously
returned array still has its original entries. For an imported review,
run the [hybrid field comparison](2026-12-19-form-removal-and-flattening.md#import-a-review-with-a-hybrid-field)
on the four original annotations. Both FDF and XFDF report `Text`,
`Link`, `Highlight` and `Stamp` on page index 0. Only the highlight
and stamp have `/AP` among those four. The field's widget is separate.

### Read common annotation properties

Start with [the inventory example](../../../README.md#read-annotations-on-a-page)
for `tpa`. Read `page.Annotations` twice on the same open page. The two
arrays and handles differ, but corresponding handles share `Dict`. Set a
note's `Name` through the first handle and read it through the second.
Edit a coordinate on a returned `Rect` tuple, read the property again,
then assign the edited tuple. Only the assignment changes `/Rect`.
After saving and reopening, compare names and values across documents.

For imported annotations, compare the getters with the resolved entries.
The following checks use a text note on a new Letter page.

| Stored entry | Read after reopening |
|---|---|
| `/C [0.5]` | `Color` is `undefined`. |
| `/C [0.2 0.3 0.4]` | `Color` is `[0.2, 0.3, 0.4]`. |
| `/C [0 1 1 0]` | `Color` is `[0, 1, 1]`. The fourth component remains in the dictionary. This is truncation, with no colour conversion (`ct4m`). |

Use `note.Dict.set('C', [0, 1, 1, 0])` to construct the imported
CMYK case. The public setter expects RGB. For the layer check (`rlbu`),
create two fresh Letter documents and add one layer to each before
creating the note. Name the layers `Local` and `Foreign`. Set the first
layer's `Visible` to false. Both groups had reference `4 0 R`. Assigning
the second group's handle to the first document's note made
`note.Layer?.Name` read `Local` immediately and after reopening.
Use a layer owned by the note's document.

### Move a note and its popup

Run [`reviewCopies`](../../../README.md#create-edit-and-remove-a-note)
on a fresh Letter PDF for `pjo`. In the annotated copy, check `Text`
then `Popup`. The note has `/P` pointing to page 1. The popup identifies
the note through `/Parent`. Compare resolved dictionaries inside the
same document. A handle retained from the input cannot remove a note
from the reopened copy.

| Edit | Note `Rect` | Popup `Rect` |
|---|---|---|
| At creation | `[72, 600, 96, 624]` | `[96, 524, 296, 624]` |
| Move only the note | `[108, 600, 132, 624]` | `[96, 524, 296, 624]` |
| Set both as in the example | `[108, 600, 132, 624]` | `[132, 524, 332, 624]` |

The default window position is calculated at creation. To check the
other setters, assign `ModDate = new Date('2026-03-01T00:00:00Z')`
and `Flags = 100` before editing the note. Skip the final date assignment.
Set `Print = false` and `Hidden = true`. Reopening retains that date
and flags 98. Bits 32 and 64 survive both changes. For a failed edit
on signed input, [compare saved bytes as well as property values](2026-12-19-historical-adobe-signatures.md#check-a-rejected-annotation-edit).

### Check annotation list ownership

On a new two-page Letter document, allocate `const list = doc.allocObject([])`
and call `page.Dict.set('Annots', list)` on both pages. Save and reopen.
The [shared list check](../../../README.md#check-which-pages-share-an-annotation-list)
returns `[2]` even though the array is empty. With two separate arrays
the same check returns `[]`.

On the shared input add a note with `popup: { open: true }` to page 1.
Both pages now list Text and Popup on reopening. The note's `/P`
resolves to page 1 only. Removing the note through page 2 leaves
just the popup on **both** pages (`ccra`). The [builder](../../../src/annotation.ts)
and [removal method](../../../src/page.ts) mutate the resolved array in
place. Test this separately from [a popup retaining its parent](#remove-a-note-with-a-popup)
and [shifting numeric attachment targets](#compare-attachment-names-and-positions).

### Check sticky note options

Run the [sticky note example](../../../README.md#choose-a-sticky-note-icon-and-window)
for `fu3`. Find the reopened note by `Name` (`/NM`) and follow its
`/Popup` reference. Changing `Icon` from `Comment` to `Help` writes
`/Name` and preserves `proof-17`. Compare these creation options on
fresh pages with the same rectangle and contents.

| Options | Reopened annotations | Note `Open` | Popup `Open` |
|---|---|---|---|
| Neither flag | Text | false | — |
| `open: true` | Text | true | — |
| `popup: { open: true }` | Text, Popup | false | true |

The default window extends 200 pt right and 100 pt down from the
note's top-right corner. Only the note has the Print flag. On the
first page without a companion, `FlattenAnnotations()` returns 1.
The icon remains visible, `Annotations` is empty and `GetText()`
returns an empty string. Compare [fallback icons](../../../test/annot-icon.test.ts)
and [property edits](../../../test/annotation.test.ts).

For `iyzm`, pass `author: 22, popup: {}` from JavaScript. After the
`TypeError`, a full save and reopen still shows both annotations.
An invalid `icon: 42` or `open: 'false'` alone leaves a Text entry.
Validate the option types before calling `AddTextNote` on untyped data.

### Remove a note with a popup

Start with a Letter page and just the note from the Phase 3 example.
Add `contents: 'Proof note', popup: { open: true }` to its options.
Set `page.Annotations[1].Contents = 'Window data'`. Keep both metadata
calls. Save once, then reopen those bytes afresh for each row. After
the edit, reopen `Save({ incremental: false })` and inspect the links.

| Edit | Entries in `page.Annotations` | What survives |
|---|---|---|
| `ClearMetadata()` | Text and Popup | The note still names `Reviewer`. Both strings remain. Info has no author and `GetXmpRaw()` returns `undefined`. |
| Remove only the note | Popup | `popup.Parent?.Contents` still reads `Proof note`. The parent stays reachable through `/Parent` (`35np`). |
| Remove only the popup | Text | The note's `/Popup` still resolves to the window with `Window data`. See the [related redaction case](2026-12-16-redaction-coverage.md#when-only-the-popup-overlaps) (`4tob`). |
| Remove the popup, then the note | None | Neither string occurs in the rewritten file. |

All three removal cases retain `Ada, Jo` in Info, `['Ada', 'Jo']` in
XMP and the `proof` tag. The [README example](../../../README.md#create-edit-and-remove-a-note)
matches windows by parent dictionary identity. Checking only the
parent's `/Popup` can miss an [earlier window](2026-12-18-authoring.md#freetext-callouts-and-popup-windows).
An incremental save keeps the earlier revision even after both removals.

## Viewer commands and visibility

For a Hide action on a signed page, [compare two incremental saves](2026-12-19-historical-adobe-signatures.md#follow-a-review-across-two-appends).
The target note shares its identifier with a removable text placement.

For `w7ma.2`, compare the [formatter example](../../../README.md#format-a-viewer-action-as-javascript)
with the [action script tests](../../../test/actionscript.test.ts). A GoTo
for page 3 yields `this.pageNum = 2;`. Adding a view keeps the same text
and reports `view-omitted`. A submission with `fields: []` must produce
`field-selection` and no script. Use typed actions directly for layer
and annotation visibility.

`n4mi.1` shipped in `ac453f4d` and `f1d050d8`. The [README example](../../../README.md#control-layer-and-annotation-visibility)
stores three actions on links and bookmarks. The field's validation
trigger asks the viewer to show the field and the second link. Reading
the trigger changes neither. [Check both saves](#check-a-review-menu-after-stamp-removal)
to verify the order and identity of the targets.

- In the [action tests](../../../test/actions.test.ts), compare the raw
  `/State` array with the reopened layer references. Two layers have the
  same name. Preserve order and repetitions, including a layer used in
  several operations. Missing `/H` and `/PreserveRB` each mean true.
- [Visibility handling](../../../src/visibilityactions.ts) checks indirect
  annotations against the document's pages and layers against its catalog.
  A foreign handle must fail before a link or trigger is installed. When a
  target is deleted, check surviving operands and the successor `/Next`.
- Use the [outline tests](../../../test/outline-actions.test.ts) to compare
  a title-only edit with a changed operand. A same-document shallow copy
  retains the original action, including unrecognized keys. JSON omits
  the private reference. A named viewer command such as `NextPage` and a
  destination with a name have different PDF representations.

When removing a layer, also check [surviving membership dictionaries](2026-12-19-layer-removal.md#inspect-a-shared-membership-dictionary).
Action operands and page property mappings are separate references.

### Check a review menu after stamp removal

Run [`makeReview()`](../../../README.md#control-layer-and-annotation-visibility)
and pass its bytes to [`removeDraft`](../../../README.md#check-actions-after-removing-a-draft).
Open both outputs independently. The first is compressed. The second
has one additional revision. Its first page extracts as `KEEP` and
lists only the string ID `'7'`. The original also has `DRAFT` with
numeric ID `7`. Inspect the remaining references on **both** saves.

| Read on page 1 or under the `Menu` bookmark | Expected result |
|---|---|
| First link and first child | `preserveRB: false`. The `off` step uses two distinct `Notes` layers. The `on` step reuses the second. |
| Second link and second child | `named` with command `NextPage`. |
| Validation trigger on `city` | `hide: false`. The first target is the field name. The second target shares `Dict` with the second link. |
| Third link and third child | `newWindow: false` and one attachment hop. Resolve each to page 2 with text `Results`. |

Read the first three entries of `page.Annotations` as links after
checking `instanceof LinkAnnotation`. Compare the layers by `Ref.num`
in the reopened file. The observed arrays were `[[3, 4], [4]]`.
The relationship between operands matters more than their specific
numbers. For a negative check, pass a copy of the third action with
`dest: { page: 3 }` to `ResolveEmbeddedDestination`. The one hop
succeeds and the final lookup returns `destination-not-found` at step 1.
Close each resolved appendix after checking its text.

Each export without `allowLoss` withholds the XML. The three children
all have title `Open`. Match paths to the omitted PDF actions in order.

| Path | Action |
|---|---|
| `[1, 1]` | `/SetOCGState` |
| `[1, 2]` | `/Named` |
| `[1, 3]` | `/GoToE` |

Repeat [Java export](../../../README.md#exchange-bookmarks-with-java)
with `allowLoss: true` and import the XML into a new one-page PDF
using the default import options. The result is `{ imported: 4, losses: [] }`.
Reopening that PDF gives `Menu` and three title-only children. The
import can only report losses from the XML it receives. Retain the
original PDF and the export report when actions matter.

To test a compressed attachment as well, save just the appendix
[with Brotli](../../../README.md#save-streams-with-brotli). The two
explicit resolutions still return `Results` from a PDF 2.0 child.

### Follow actions through a redaction

Run the [tagged link example](../../../README.md#check-links-and-bookmarks-after-applying-a-mark)
with and without `keepAnnotations`. It combines `n4mi.1`, `n4mi.2`
and `n4mi.4`. Reopen the PDF before inspecting the targets.

| Result | Default | `keepAnnotations: true` |
|---|---|---|
| Marks applied | 1 | 1 |
| Remaining page annotations | Two links named `next` and `hide` | All three links and the note |
| Targets of the surviving Hide action | The `next` link | The note and `next` link |
| Page artifacts and structure text | One artifact, `REMOVED` | One artifact, `REMOVED` |
| Destination of the Appendix bookmark | Page 2 of the attachment | Page 2 of the attachment |

The embedded link beginning at x = 160 touches the mark's right edge. Removing
it leaves the independent bookmark's `GoToE` action and the file in the
embedded-files tree. The [overlay checks](2026-12-16-redaction-coverage.md#marker-and-overlay-tagging)
cover the page only. Also check [explicit widget targets](2026-12-16-redaction-coverage.md#check-a-widget-targeted-by-a-hide-action)
before relying on the absence of an annotation.

Export both bookmarks as Java XML. The first loss at `[1]` reports
the omitted `/GoToE` and the second at `[2]` the omitted `/Named`.
The default result has no XML. With `allowLoss: true`, both titles
have `PageNumber` zero. Importing that XML into a separate one-page
PDF gives `imported: 2` and no new losses. Neither heading has a
destination or action. The information was lost during export.

On a fresh copy, add a visible layer named `Plans`. Add another link
outside the cut with a [setOCGState action](../../../README.md#control-layer-and-annotation-visibility)
that switches `Plans` off and then on. Both operations still reference
`Plans` in that order after either edit. Reading the action leaves
`Visible` true.

## Embedded destinations

`n4mi.2` shipped in `1b3461ab`. The [README example](../../../README.md#inspect-an-embedded-pdf-destination)
selects page 2 in the appendix. Remove the attachment to get
`attachment-not-found` at step 0. Keep only one page in the appendix
to get `destination-not-found` at step 1.

The [nested fixture](../../../test/embedded-goto.test.ts) goes from
`child.pdf` through the `paperclip` annotation to `Chapter` in the leaf
PDF. Read the link, reuse its action on a bookmark, then reopen. Check
the explicit `newWindow: false`, the exact byte keys and the final
`FitH` view on page 3 with top 72. Numeric page and annotation selectors
start at one in the API and zero in the PDF.

Keep [resolution](../../../src/embeddedgoto.ts) explicit. Passive reads
bound the path without decoding attachments. The resolver remembers
parents of children it opens, shares the traversal's decode budget and
stops for external files. A resource limit failure must propagate even
when an ordinary unreadable attachment would yield an unresolved result.

### Compare attachment names and positions

Use the [named attachment example](../../../README.md#target-a-file-attachment-by-annotation-name)
with three annotations in this order on page 1. Add a note, then
`one.pdf` and `two.pdf` with `Name` values `one` and `two`. Give each
child a single page containing its name. Append two links with
`kind: 'annotation', page: 1` and destination page 1, view `Fit`.
Reuse their actions on two root bookmarks, `Number` and `Name`.

Save and reopen, resolve all four actions, then repeat after removing
the note with `RemoveAnnotation`. Read `result.document.Pages[0].GetText()`
for each resolved target before closing the returned child.

| `annotation` selector | Original child text | After note removal |
|---|---|---|
| `2` | `one` | `two` for both link and bookmark (`negd`) |
| `'one'` | `one` | `one` for both |

All eight calls reported `'resolved'`. Numeric positions count the raw
`/Annots` entries, even entries skipped by `page.Annotations`. A missing
or duplicate `/NM` can also make a name unsuitable for identifying a file.

On both saves, `ExportJavaBookmarkXml()` withheld XML and reported
`Action /GoToE is omitted.` at paths `[1]` and `[2]`. With `allowLoss: true`,
both titles survived as headings with `PageNumber` zero. Check the PDF
actions before export since neither heading identifies the child.

## Rubber stamp annotations

For `82t`, run [the example with three stamps](../../../README.md#add-a-rubber-stamp-annotation)
on a fresh page with a JPEG or PNG seal. Save, reopen and inspect
`page.Annotations`. Each entry should be a `StampAnnotation` with
`/Subtype /Stamp` and a normal appearance.

| Mark | Check after reopening |
|---|---|
| Named decision | `StampName` is `NotApproved` and `Name` is `review-17`. The appearance says `NOT APPROVED`. The comment and 0.8 opacity are annotation entries. |
| Custom label | `StampName` is absent. The framed label retains the case of `Check total`. |
| Image | The appearance's own resources supply `/Im0` for `/Im0 Do`. Check the soft mask on a transparent PNG. |

Change `StampName` while retaining `/AP` and check that the old
caption still paints. On the named decision, setting `StampName` to
`'Final'` leaves `SearchAnnotations('NOT APPROVED')` with one result.
`SearchAnnotationText('Please check the total')` finds the comment.
Both counts are page-wide. Start with a blank Letter page so there
are no other matches.

Use [the PNG fixture](../../../test/fixtures/svg-input/icon.png) for
the seal. Save, reopen and flatten a copy with `page.FlattenAnnotations()`.
The count was three. After a second save and reopen the annotation
list was empty, the page text read `NOT APPROVED` and `Check total`
on separate lines, and the page had one image. [Path extraction](2026-12-18-extraction-fidelity.md#vector-path-coordinates)
now reported two stroked frames. Each had one enclosing Form invocation
and a width of 1.6 pt. The first stroke was `[204, 0, 0]`, the second
`[255, 0, 0]`. Before flattening, both the path and image lists were empty.

Repeat with a single custom caption. The [label builder](../../../src/annotstamp.ts)
drops characters outside WinAnsi (`b6dz`). `AB東CD` became `ABCD` and
`核准` left only a frame. Check for an appearance after an invalid
JavaScript call too (`g9vq`). With `text: 42` and a valid rectangle,
creation threw `TypeError` but the saved page retained a stamp without
`/AP`. A zero-width rectangle with a valid name also left no appearance.

For a stamp without artwork the renderer uses
the name, then the first nonempty contents line, then `DRAFT`.
[Fallback rendering](../../../test/annot-stamp.test.ts) leaves the
dictionary alone. Compare [creation and editing](../../../test/annotation.test.ts)
and [XFDF transfer](../../../README.md#preserve-annotation-artwork-in-xfdf).

```sh
npm test -- test/annotation.test.ts test/annot-stamp.test.ts test/ap-font-key.test.ts test/xfdfannot.test.ts
```

## Verify page decoration

For `krf2`, compare [typed decoration](../../../test/decorate-artifacts.test.ts),
[scope removal](../../../test/artifact-remove.test.ts) and
[recurrence detection](../../../test/watermark-detect.test.ts) on reopened
PDFs. Check the content streams and the resources left on other pages.

```sh
npm test -- test/decorate test/artifact test/page-artifacts.test.ts test/watermark-detect.test.ts test/watermark-annotation.test.ts
```

For `h8s`, reopen the [three-page exhibit](../../../README.md#add-watermarks-headers-and-bates-numbers).
Repeat with `pages: '3,1,3'`. Both inputs produce the same two stamped
pages. Page 2 stays blank. Check the original `Body` text on page 1.
The [selection tests](../../../test/pagerange.test.ts) cover both open
ends of a range. [TIFF uses the same selector](2026-12-18-raster-output.md#verify-selected-frame-order).

- On each stamped page `Artifacts` reports Watermark, Header, Footer
  and Footer in opening order. The header attaches to Top and both
  footers attach to Bottom. `CASE-098` and `CASE-100` consume two
  counters. The returned 102 starts the supplement. Reapply `step: 2`
  there and expect 104. See [Bates tests](../../../test/decorate-bates.test.ts)
  and [artifact tests](../../../test/decorate-artifacts.test.ts).
- Change the last cell to `'{bates}'` or `'{pages}'`. Both raise
  `TypeError` and leave an earlier valid header unstamped.
  `'{Page}'` prints as written and `'{{page}'` prints `{page}`.
  A Bates prefix of `'{page}-'` stays literal. [Template expansion](../../../src/decorate.ts)
  runs once.
- On three fresh pages use `start: Number.MAX_SAFE_INTEGER, digits: 1`.
  Pages 2 and 3 both show `9007199254740992` and the call returns
  `9007199254740994` (`vu2a`). For a sequence with `n` distinct pages,
  check `Number.isSafeInteger(start + step * n)` before stamping.

### Remove one number from the exhibit

For `krf2.1`, compare omitted `artifact` with `artifact: false`. The
content bytes match. With `artifact: true` each stamp gets its own
`/Artifact` scope. The three-page exhibit yields eight scopes and
`FindWatermarks()` returns an empty list. Use [`listArtifacts`](../../../README.md#inspect-page-artifacts)
to check the first page. Coordinates below are in points, rounded to
three decimal places.

| Content | Subtype | Attached edge | Measured bounds |
|---|---|---|---|
| DRAFT | Watermark | None | `[236.007, 381.3, 375.993, 423.3]` |
| S-1 | Header | Top | `[36, 746, 51.56, 756]` |
| 1 of 3 | Footer | Bottom | `[293.49, 36, 318.51, 46]` |
| CASE-098 | Footer | Bottom | `[528.76, 36, 576, 46]` |

Run [`removeExhibitNumber`](../../../README.md#remove-a-marked-decoration)
and compare the saved text. Page 1 gives `S-1\nBody\nDRAFT\n1 of 3`.
Page 2 stays empty. Page 3 keeps `CASE-100`. On a fresh copy,
`RemoveArtifacts({ subtype: 'Footer' })` on page 1 returns 2.
Test the counter separately at `top-left`, `bottom-right`, `center`
and `diagonal`. The last two have neither a subtype nor an attached edge.

### Check artifact identity after an edit

For `krf2.2`, use the [removal fixtures](../../../test/helpers/build-artifact-remove-pdf.ts).

- `buildArtifactRemovePdf()` opens a watermark in one page stream and
  closes it in the next. Removing it on page 1 leaves the Form's header
  there. Page 2 retains both scopes. Check `/F1` in the resources used
  by `/Fm2`, which inherits the page dictionary.
- In `buildNestedAcrossFormPdf()`, select `Page` alone, `Layout` alone
  or both on fresh copies. The return counts are 1, 1 and 2. Selecting
  the outer `Page` takes the inner `Layout` with it. Selecting only
  `Layout` leaves the enclosing `Page` with no measured bounds.
- `buildThreeArtifactsPdf()` draws three rectangles at different x
  coordinates. After removing the first, the old second handle lands
  on the third opening operator. The changed bounds trigger `RangeError`.

For the equal-bounds case (`b05d`), pass the stream below to
[`buildSimpleTextPdf`](../../../test/helpers/build-text-pdf.ts) with
`{ baseFont: 'Courier' }`.

```text
/Artifact BMC BT /F1 10 Tf 20 80 Td (A) Tj ET EMC
/Artifact BMC BT /F1 10 Tf 20 80 Td (B) Tj ET EMC
/Artifact BMC BT /F1 10 Tf 20 80 Td (C) Tj ET EMC
```

All three boxes are `[20, 80, 26, 90]`. Capture the first two handles.
Removing the first leaves `BC`. Calling `Remove()` on the old second
handle deletes `C` and the saved page reads `B`. The metadata and box
comparison cannot distinguish these labels. Obtain fresh handles after
every removal or select all intended scopes with one filter.

### Compare repeated draws with repeated lines

For `krf2.3`, make five blank Letter pages and one `doc.NewTemplate(50, 20)`.
Draw `Proof` at (0, 5) in the template. Place it at `[x, 10, 50, 20]`
on pages 1–3 with x values 10, 11 and 13. On those pages draw
`Page 1`, `Page 2` and `Page 3` respectively at (72, 50). Repeat the
page 1 placement at its original position. Save and reopen.

| Options | Pages in the text group | Pages in the Form group | Form draws |
|---|---|---|---:|
| Defaults | 1, 2, 3 | None | 0 |
| `{ minPages: 2, tolerance: 0 }` | 1, 2, 3 | None | 0 |
| `{ minPages: 2 }` | 1, 2, 3 | 1, 2 | 3 |
| `{ tolerance: 3 }` | 1, 2, 3 | 1, 2, 3 | 4 |
| `{ pages: '1,3,5' }` | 1, 3 | None | 0 |

The first box is `[10, 10, 60, 30]`. At tolerance 2 the third page
falls outside it even though its x differs by only 2 from page 2.
The default threshold over five pages is three distinct pages.
[`reviewRepeats`](../../../README.md#review-repeated-content-before-removal)
uses two. Approve only that Form group and check that `removed` is 3.
All three labels remain and only page 3 still contains `Proof`.
In `buildRepeatedFormsPdf()` the first two pages have a transformed
Form at `[16, 20, 36, 30]`. The last two draw inside an MCID and
produce no group.

Two cases need separate checks.

- **Literal hash (`xjh4`).** Draw `Case #` and `Case 2` in 10-point
  Courier at (20, 80) on separate pages. Both occupy `[20, 80, 56, 90]`.
  Digit folding uses a literal `#` and groups these even at tolerance 0.
- **Page membership (`2pnj`).** Add one shared image watermark at
  `center` with width 72 across three Letter pages. Save, reopen and
  retain the candidate. Scaling page 1 by 2 then removing through that
  handle throws `RangeError` without changing the saved bytes. Starting
  again with `Reorder([2, 3])` instead, the old handle reports three
  removals for two live pages. With `Reorder([1, 1, 2, 3])` one copy
  survives. Run detection again after changing the page list.

### Check a shared image watermark

Render a solid red 12 × 6 point page to PNG at `scale: 1`. Make three
Letter pages and set `Rotate = 90` on the last. Call `AddWatermark` with
`image` set to the PNG, `width: 72`, `position: 'top-right'`, `opacity: 1`,
`pages: '3,1,3'` and `artifact: true`. Save in full and reopen.

| Page | Display size at scale 1 | Red columns | Red rows from the top |
|---|---|---|---|
| 1 | 612 × 792 | 504–575 | 36–71 |
| 2 | 612 × 792 | None | None |
| 3 | 792 × 612 | 684–755 | 36–71 |

Both placements leave 36 points above and to the right of the image.
Check the indirect reference behind each `Im0` in the reopened file.
Both point to one [shared image](../../../test/decorate-image.test.ts).
Equal resource names alone would not prove reuse. Compare the
[annotation version](2026-12-21-watermark-interop.md) separately.

## Content stamps

For a placement and a note both called `proof`, [check the signed revisions](2026-12-19-historical-adobe-signatures.md#follow-a-review-across-two-appends)
after removing just the placement.

[Compare `StampWith` and `Overlay`](2026-12-19-composition-and-navigation.md#import-and-place-a-page)
to check a removable placement separately from a shared Form reference.
For a rotated source, check its displayed orientation before applying
the optional clockwise `rotate` value. The [stamp test](../../../test/compose-rotation.test.ts)
combines 270° on the page with 90° on the placement and compares the
reopened pixels with the upright source.

`n4mi.3` shipped in `af1c5cd1`. The [README example](../../../README.md#remove-content-stamps-by-id)
lists the underlay first. Removing numeric `7` returns 2, then 0, and
the text placement identified by string `'7'` survives an incremental save.

The [placement stream](../../../src/contentstamps.ts) carries
`/AsposeStampID`, `/AsposeStampKind` and, for tagged placements,
`/AsposeStampMCID`. Check [image edits](2026-12-17-image-placement-and-raster-tools.md)
for retention of these keys. A rubber stamp annotation or an artifact
marker alone does not identify a placement.

For `r9r0.4`, [inspect mixed inputs](../../../test/content-stamp-inventory.test.ts).
New TypeScript streams can carry `/AsposeStampOrigin`. A C++ `/AspStamp`
block can share a stream with other placements or end in a later stream.
Check the full opening and closing positions. Report repeated typed IDs
separately from overlapping scopes and malformed markers.

For `r9r0.5`, [move, hide and restore](../../../test/content-stamp-edits.test.ts)
each kind of placement. Reopen the PDF between edits and inspect the
original anchor plus offsets. An empty clip preserves recoverable artwork
and tags. Removal releases the selected tags only. Compare the other
page when two pages share streams. See the [review checks](2026-12-21-review-consolidation.md)
for rubber stamps, Watermark annotations and their separate appearances.

The [stamp tests](../../../test/content-stamps.test.ts) compare reopened
pixels with a separately authored control after compressed and incremental
saves. Inspect the other page when the pages share a contents array.
For tagged output, check the page-specific structure child and null
parent-tree slot. Remaining marked-content IDs must keep their indexes.

### Compare a redacted image stamp with a rubber stamp

For `n4mi.3`, put the [red tile](../../../README.md#check-the-pixels-under-a-redaction)
at `[0, 0, 100, 100]` on a Letter page with numeric `stampId: 7`. Add
text at (150, 150) with string `stampId: '7'`. Place an Approved stamp
annotation at `[25, 10, 85, 50]`. Save and reopen. Only the image and
text appear in `GetContentStamps()`.

Redact `[0, 0, 25, 100]`. Repeat on a fresh copy by applying a mark.
After a full save both edits give the following results.

- The annotation disappears because it touched the cut (`mssf`).
- The image still draws. Its first RGB triple is zero and its second
  is red. [Check both the resource and placement](2026-12-17-image-placement-and-raster-tools.md#enumerate-image-resources).
- The text ID survives but the image ID disappears (`2hp6`).
  `RemoveContentStamps(7)` returns 0. Repeat without the annotation
  to isolate the placement rewrite.

As a control, extend the rectangle to x = 100. The entire image draw
and its ID disappear together.

## Java bookmark XML

`n4mi.4` shipped in `cea1d5d2`. The [Java example](../../../README.md#exchange-bookmarks-with-java)
imports two items without losses. Reopening shows `Existing` and `Manual`
as roots with `Start` under `Manual`. A receiver with no pages reports
`[1, 1]` and imports zero items. Accepting that loss keeps both titles.

- [Export tests](../../../test/java-bookmark-export.test.ts) check the
  default XYZ view, named targets, style and action losses. Distinguish
  repeated titles by their 1-based sibling paths.
- [Import tests](../../../test/java-bookmark-import.test.ts) check the
  whole tree before append and retain the original bookmark dictionaries
  across full and incremental saves. `allowLoss` applies to one call.
  Invalid markup and limit violations still throw.
- [Fixture tests](../../../test/java-bookmark-fixtures.test.ts) compare
  the five-item Java export with the reopened tree and check the reverse
  direction against the recorded Java import. See [fixture provenance](../../../test/fixtures/java-bookmarks/PROVENANCE.md)
  and the [shared reader checks](2026-12-18-bookmark-interchange.md).
  The committed fixtures run without a Java installation.
