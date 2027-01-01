# Verify structure on existing page content

For `pwi`, check the page, the structure tree and the PDF/UA findings
separately. Start each comparison from the untagged bytes. A forced
`AutoTag` pass reuses the existing tree and can leave earlier decisions
in place.

```sh
npm test -- test/struct-mark-content.test.ts test/autotag
```

## Check a manual selection

Run [the packing slip example](../../../README.md#tag-an-existing-region)
for `pwi.1`. The three `AddText` calls produce separate content streams.
The first two intersect the heading rectangle. After reopening, check
`IsTagged`, the `H1` and `P` children and both heading `ContentItems`.
For each `mcid` item use the page's `/StructParents` number and the ID
with `tree.ElementFor`. Both entries must resolve to the same heading.
`MarkContent` returned only the first ID, 0. On reopening, `tree.GetText()`
returned `"Order\n42\nPaid"`. The heading owns both parts even though
the reader separates them with a newline.

In [the region fixtures](../../../test/struct-mark-content.test.ts),
a box covering the first line excludes the second. An empty rectangle
away from the drawing returns `-1`. With the split line, check all three
words and exclude the fourth stream. Also check [inferred spaces between
streams](2026-12-18-extraction-fidelity.md#compare-word-gaps-across-streams)
(`3f2v`).

[Region selection](../../../src/structwrite.ts) uses box intersection,
including hidden glyphs and images. A single hit can select a whole
text-showing operation. Two hits in one stream include everything between
them. Compare [a selection crossing a layer boundary](2027-01-01-optional-content.md#check-a-region-across-a-layer-boundary)
before relying on the result.

## Check inferred text and figures

Run [the tagging example](../../../README.md#infer-and-review-reading-order)
for `pwi.2`. In [the basic tests](../../../test/autotag.test.ts), the
20-point title and two 10-point paragraphs produce `H1`, `P`, `P`.
Verify the title and both paragraphs with `GetText()` after saving. With
`lang` and `title` set, check the catalog language, metadata title and
`DisplayDocTitle`. Compare the PDF/UA error rules before and after the
pass. Fewer errors still leave reading order to review.

Use the caption and image fixture twice. With `alt: () => 'a company logo'`,
expect one `Figure` with that `Alt` value. Without the callback, expect
one artifact, no `Figure` and an `/Artifact BMC` wrapper. Verify the
[image and description in HTML](2026-12-19-semantic-figures-and-tables.md#tagged-figure-sources).
For lists, outline levels, recurring text and annotation owners use
[the inference corpus](2026-11-24-autotag-inference-verification.md).

[Automatic marking](../../../src/autotagpaint.ts) assigns individual
operations to owners. It skips nested Form draws, existing MCIDs,
artifacts and hidden text and images. On a page with one visible line
and a second on a hidden layer, expect one paragraph. Turn on the layer
after tagging. Page text gains the second line while tree text still
contains just the first.

## Check inferred table cells

For `pwi.3`, run [the cell inspection](../../../README.md#review-inferred-table-cells)
on `buildTablePdf(ruledRows(250, [['Item', 'Count'], ['Pens', '3']]))`
using [the page builder](../../../test/helpers/build-table-pdf.ts) and
[the reversed rows](../../../test/helpers/build-autotag-tables.ts).
The fixture paints data before headings and right before left. The saved
tree should have one `Table` and two `TR` children in reading order.

| Row | Roles | Text in order | Scope |
|---|---|---|---|
| First | `TH`, `TH` | Item, Count | `Column` on each |
| Second | `TD`, `TD` | Pens, 3 | Unset |

Inspect each cell's `GetText()`, `ContentItems` and `TableAttributes`.
Check any `rowSpan` and `colSpan` against the source grid. The table
text should appear once. Check `ValidatePdfUa().Errors` for `TableStructure`
and review the meaning of the first row separately. In the two-row
fixture above, the only initial error was `Tagged`. After `tagReport`
the saved document had no PDF/UA-1 errors. On a fresh copy with
`tables: false`, expect no inferred table and look for the words in prose.

Repeat with [aligned borderless rows and a spanning header](../../../test/autotag-tables.test.ts).
For adjacent pages [compare the owners](2026-12-18-accessible-structure.md#compare-table-owners)
with `stitch` on and off. Check a repeated header, a continuation starting
with data and an annotation overlapping the reprinted header.
