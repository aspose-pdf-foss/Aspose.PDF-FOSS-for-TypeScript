# Review consolidation, stamps and media (r9r0)

Start with [the distinction between annotations and page placements](../../../README.md#choose-between-annotations-and-content-stamps).
Use independent copies of one PDF for two reviewers. Save and reopen the
destination before checking links and pixels. Compare an untouched page
as well as the edited one.

## Exchange annotations in data files

For `73p` run [the FDF and XFDF example](../../../README.md#exchange-annotations-through-fdf-or-xfdf)
once per format. Reopen the result and resolve `total-reply` back to
`total`. This workflow uses zero-based pages. Direct PDF review import
below accepts one-based page mappings.

For a review with field values, [compare a missing field with a missing
annotation option](2026-12-19-form-removal-and-flattening.md#import-a-review-with-a-hybrid-field).
The field can be skipped while the comments arrive, or vice versa.
Inspect the saved PDF for both changes.

```sh
npm test -- test/annot-roundtrip.test.ts test/fdfannot.test.ts test/xfdfannot.test.ts
```

The [round-trip fixture](../../../test/helpers/build-annot-roundtrip.ts)
has a note, popup and highlight on page 0, plus a Sound annotation on
page 1. Its Widget uses the field path. The Sound entry has no sample
stream, so this check establishes subtype transport only.

- Enable `annotations` in both directions. Expect four imported annotations,
  no skips and the field value alongside them. Disable either option on a
  fresh copy to check the default. Inspect `importedAnnots` separately
  from the destination count because replacements count as imports.
- [Import a parent alone](../../../test/annot-roundtrip.test.ts) and check
  that its existing reply and popup point to the replacement. Repeat
  names on another page and verify each page independently. An incoming
  reply cycle loses its link. A nested unnamed XFDF popup can match
  through the named owner.
- For an out-of-range page check `skippedAnnots`. For missing artwork,
  check `/AP` separately. Compare the [Acrobat stamp](../../../test/fixtures/xfdf/README.md#verify-the-stamp)
  with a generated square. A stamp can import successfully without an
  appearance and the square can receive a new one. [Check the stream
  length too](../../../test/fixtures/xfdf/README.md#diagnose-missing-artwork).
  An empty normal stream can suppress the fallback drawing.

### Exchange text markup on a CFF label

Run [`reviewLabel`](../../../README.md#exchange-a-mark-on-a-second-page)
with [the two-page Nimbus Sans PDF](2026-12-19-cff-subsetting.md#measure-the-font-program)
from `labelPage`. Use the direct drawing example for these coordinates.
The HTML version positions the words elsewhere. On a fresh copy for
each method, compare `AddHighlight`, `AddUnderline`, `AddStrikeOut`
and `AddSquiggly`.

* Expect one imported annotation, no skips and eight coordinates on
  page index 1. The comment is `Check label`. The highlight reports
  `Opacity === 0.4`. The three strokes report `undefined`.
* Reopen the returned PDF. The selection reads `Δοκιμή`. Compare
  `ToPixels({ scale: 1 }).data` on page 2 with the reviewer's marked
  page. Flatten that page, save and reopen again. Each method painted
  one mark and matched the original marked pixels at both stages.
* Repeat the import on a PDF with two blank pages. The mark and comment
  arrive but the selection is empty. The page font and label belong to
  the target PDF. For an appearance that carries its own nested streams,
  use the [Acrobat stamp](../../../test/fixtures/xfdf/README.md#verify-the-stamp).

### Check names and review history

Run each case with `annotations: true` on both calls. Use a fresh target
for each format and inspect the saved, reopened page. The first three
cases report two accepted entries each. The last reports one. None
report skips.

| Source | FDF result | XFDF result |
|---|---|---|
| Export unnamed note A, add unnamed note B on the same page and export again. Import the second file (`0ixk`). | Both entries use `annot-1`. Only B remains. | Same collision and replacement. |
| Name a note and its reply. Set `reply.ReplyType = 'Group'` (`4uf3`). | `InReplyTo` points to the note and `ReplyType` is `Group`. | The parent survives. The relationship reads `R`. |
| On a named note call `AddStateReply({ state: 'Accepted', author: 'Ada' })` and name the reply (`nz08`). | The reply has state `Accepted` and model `Review`. | The parent survives. Both state properties read `undefined`. |
| Give the [measured line](2026-11-24-review-prepress-verification.md#check-a-calibrated-line) the name `span` (`i5q4`). | The line retains its scale, origin and unit formats. | The line survives with `Measure` undefined. |

For the first control, name the notes `a` and `b` before export. Import
twice and verify that both notes remain. For the other two, compare
the [XFDF attribute map](../../../src/xfdfannot.ts) with the
[FDF dictionary copy](../../../src/fdfannot.ts). A working parent link
alone cannot establish that the grouping or the review decision survived.

## Follow two reviews onto one page

1. [Preview the import](../../../README.md#preview-annotation-imports)
   (`r9r0.1`). Give each review a note named `same`, a reply and a popup.
   Include a cover page in one copy and map its page 2 to destination
   page 1. With rename enabled, expect `same` and `same-2` on a clean page.
   Identify each item by source index, one-based source page and zero-based
   raw annotation slot. Compare both inputs and the destination before and
   after preview. [Preview tests](../../../test/annotimport.test.ts)
   cover missing pages, malformed entries, duplicate references and widgets.
2. [Import and update the reviews](../../../README.md#merge-review-annotations)
   (`r9r0.2`). Check both directions of each popup pair and resolve replies
   to the right source's parent even if the reply appears first. Look for
   excluded entries in `skipped` and omitted keys in `unsupportedLinks`.
   [Import tests](../../../test/annotreview.test.ts) compare original page
   content, stamp appearances, links and repeated metadata edits. A bulk
   update counts each matching dictionary once. Verify an unselected page
   sharing the same annotation prevents the edit.
3. [Read the selection](../../../README.md#read-the-text-selected-by-markup)
   (`r9r0.3`) while the annotation still has one owning page. Its current
   quads select text from that page. Compare the comment separately.
   [Selection tests](../../../test/marked-text.test.ts) cover rotated
   glyphs, overlapping quads, ligatures, unmapped characters and malformed
   groups. Slice `text` with the reported half-open UTF-16 offsets.

## Check placement identity and reversible edits

For `r9r0.4` and `r9r0.5`, follow the [mixed-format stamp checks](2026-12-19-interactive-actions-and-stamps.md#content-stamps).
Keep a rubber stamp annotation on the page while editing content. Compare
numeric and string IDs. Confirm that two moves set the final anchor to the
second requested position, hiding twice returns zero on the second call,
and showing after a save restores the last position. Compare surrounding
operators after removing a C++ block from a shared stream.

## Compare static appearances

- **RichMedia (`r9r0.6`).** [Render and flatten](../../../test/rich-media-preview.test.ts)
  a supplied poster and the default play symbol. Compare the pixels with
  the original annotation render, including when the embedded streams
  cannot be decoded. Check `Player`, `Content` and the asset keys after
  reordering names. A missing player source leaves `Content` undefined.
  Resource limit errors propagate.
- **Watermark (`r9r0.7`).** [Reopen both artwork types](../../../test/watermark-annotation.test.ts).
  Edit the rectangle and description, check custom keys and `/FixedPrint`,
  then flatten. Confirm other stamps and page artwork remain unchanged.
  For an imported mark without a usable appearance, expect `false` and a
  surviving annotation. See the [C++ interoperability results](2026-12-21-watermark-interop.md).

## Run the checks

```sh
npm test -- test/annotimport.test.ts test/annotreview.test.ts test/marked-text.test.ts
npm test -- test/content-stamps.test.ts test/content-stamp-inventory.test.ts test/content-stamp-edits.test.ts
npm test -- test/media.test.ts test/rich-media-preview.test.ts test/watermark-annotation.test.ts
```
