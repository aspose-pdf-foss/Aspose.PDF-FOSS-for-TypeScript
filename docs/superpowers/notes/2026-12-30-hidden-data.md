# Hidden-data sanitization verification

Epic `74mf` covers [Document.Sanitize](../../../README.md#remove-hidden-data).
Use fresh opens for each variant of [`sanitizeCopy`](../../../README.md#review-a-sanitized-copy).
Inspect the report, reopened objects, decoded streams and visible output
separately. The [implementation](../../../src/sanitize.ts) counts edits
as the steps run.

## Compare the category switches

For `74mf.1`, create a 200 × 120 pt page. Set the title to Draft and
attach memo.txt with `AddAttachment`. Add BODY at (10, 95), WHITE at
(10, 70) with colour `[1, 1, 1]`, and a text field with value VALUE at
`[15, 30, 175, 60]`. Add a note, a GoTo link to page 1 and a URI link.
Save and reopen before each run.

| Options | Report | Reopened page |
|---|---|---|
| Defaults | Info removed, one XMP entry, one file, three ordinary annotations, one widget. No link actions counted. | BODY, WHITE and VALUE are extractable. No annotations remain. |
| `annotations: false` | Annotation section undefined. One action removed and one converted to a destination. | Note and both links remain. Only the internal link has a destination. |
| `annotations: false, forms: false` | Both sections undefined. Action counts as above. | The widget remains editable. Page text contains BODY and WHITE. |
| `pagesToImages: { dpi: 72 }` | One rendered page at 72 dpi. No structure removed on this untagged input. | One DeviceRGB image, no extracted text. Inspect the pixels for BODY and VALUE. |

Use the [category tests](../../../test/sanitize.test.ts) for a separate
field tree, bookmark actions, popups and file attachment annotations.
The [catalog event check](2026-12-18-authoring.md#catalog-actions)
uses several bindings in one dictionary. Compare the `additionalActions`
count with the number of dictionaries. For optional content, inspect
`layers.unresolved` before assuming hidden sections were deleted.

## Check what survives

Start with the [pending mark over 4821](../../../README.md#review-a-redaction-outline).
Sanitizing the review copy removes one annotation. Reopen the result
and check that Sample code 4821 is still readable. On a fresh review
copy, call `ApplyRedactions()` first. One mark applies, sanitization
counts zero annotations and the reopened page reads REMOVED.

For `74mf.4`, use the [saved-byte tests](../../../test/sanitize-saved-bytes.test.ts).
Confirm each marker is detectable before sanitizing. Check plain and
compressed saves, serialized objects, decoded streams, hex strings and
UTF-16 text. A raw search misses the compressed attachment even in the
control. Verify removal of the earlier revision's subject and rejection
of an explicit incremental save, including on an otherwise clean copy.

Two additional cases reproduced on 2026-12-30 require inspection even
when the ordinary lists are empty.

- **Hidden widget (`x4rv`).** On an otherwise blank page, add a text
  field with value WIDGET-MARKER. Set `page.Annotations[0].Hidden = true`
  and save. Sanitize a reopened copy. The field list becomes empty and
  `forms.widgets` is zero. The reopened page still has a Widget with
  `/V` and `/AP`. The marker remains in the output. With a visible field,
  the count is one and the value becomes page content.
- **Page association (`6nzv`).** Add record.txt containing PAGE-SECRET
  with relationship Data. Copy the catalog `/AF` array to page 1, sharing
  the file specification. Save and reopen. Sanitization counts two file
  removals. Both document attachment lists are empty after saving.
  Follow the page's `/AF[0]` to `/EF /F` and decode the surviving stream.
  It still contains PAGE-SECRET. With only the page association, the
  count is zero and the same payload remains. With only the normal
  document registrations, the count is one and the payload is gone.

Repeat with `pagesToImages: { dpi: 72 }`. Both retained objects survive
because they are reachable outside the page's content and resources.

## Private data and the Acrobat search index

For `74mf.2`, check catalog, page and Form XObject `/PieceInfo` and the
adjacent `/LastModified` keys. A date without piece information stays.
Check `thumbnails` for `/Thumb`, `webCapture` for both `/SpiderInfo` and
page `/ID`, and `permissions` for catalog `/Perms`.

For `74mf.5`, run the [Acrobat fixture test](../../../test/sanitize-search-index-real.test.ts)
on the [three-page source](../../../test/fixtures/acrobat-index/PROVENANCE.md).
The catalog's `/PieceInfo /SearchIndex` directly names PDXFile, IndexFile
and Index1File. The decoded lengths are 399, 4,848 and 23,654 bytes.
Expect `pieceInfo: 1` and `searchIndex: true`, with all three stored
payloads absent after saving. The second page gains a button label as
the form flattens. A second pass on the saved copy reports no index.
On the original with `privateData: false`, check all three decoded
payloads and the modification identifier again.

## Rasterization and colour conversion

For `74mf.3`, use the [image tests](../../../test/sanitize-pages-to-images.test.ts)
to compare a rotated page and an offset crop box. Check retained
annotations separately from the image. On tagged input, inspect
`structureRemoved`, the catalog, page and annotation structure keys,
and any original alternate text. Use fresh OCR for a new text layer.

Pass the saved image-only example above to [`colourCopy`](../../../README.md#review-a-converted-copy)
with `to: 'gray'`. Both 72 and 150 dpi Flate output took the `flate`
route. The 200 dpi JPEG at quality 80 took `jpeg-exact`. Each saved
result contained one DeviceGray image. Reversing the operations produced
a DeviceRGB image. [Check page colours](../../../README.md#check-colour-operands-after-saving)
after the last operation.

## Run locally

```sh
npm test -- test/sanitize.test.ts test/sanitize-pages-to-images.test.ts test/sanitize-saved-bytes.test.ts test/sanitize-search-index-real.test.ts
```
