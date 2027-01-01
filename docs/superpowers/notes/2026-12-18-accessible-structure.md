# Accessible structure and logical XML verification

For an explicitly authored tree, start with [the tagged PDF checks](2026-12-24-tagged-pdf.md)
(`pjx`). They cover role resolution, parent links, typed attributes,
page copies and PDF/UA findings independently of layout inference.
For `pwi`, [check the underlying page content](2027-01-01-tag-existing-content.md)
before comparing inferred roles and continuations.

Epic `blmd` connects [inferred roles](../../../README.md#infer-and-review-reading-order)
to marked page content, joins [continued tables](../../../README.md#check-tables-across-page-breaks)
and exports [logical XML](../../../README.md#export-tagged-pdf-structure-as-xml).
The [earlier corpus](2026-11-24-autotag-inference-verification.md) checks
page appearance and text. Verify the new roles and their ownership separately.

| Issue | Implementation | Regression checks |
|---|---|---|
| `blmd.1` · `236072f6`, `41e59b8f` | [Role inference](../../../src/autotagroles.ts), [tag creation](../../../src/autotag.ts) and [paint ownership](../../../src/autotagpaint.ts) | [Contents, notes and formulas](../../../test/autotag-roles.test.ts) check real marked content, note IDs, PDF 2.0 references and false positives. |
| `blmd.2` · `232d928b` | [Continuation rules](../../../src/autotagtable.ts), [page slices](../../../src/tablestruct.ts) and [grouping](../../../src/tablestitch.ts) | [Table tests](../../../test/autotag-tables.test.ts) reopen the PDF and inspect cell pages, links, header artifacts, separate neighbours and workbook rows. |
| `blmd.3` · `b455fc0c` | [Ordered nodes](../../../src/struct.ts) and [XML writer](../../../src/taggedxml.ts) | [XML tests](../../../test/taggedxml.test.ts) cover Form content, inline links, nested cells, unusual names and a missing tree. |

## Run locally

```sh
npm test -- test/autotag test/taggedxml.test.ts test/struct-nodes-order.test.ts test/limits-graphs.test.ts test/xlsxtaggedselection.test.ts
```

## Reproduce the README examples

The following checks ran on Node.js 24.16.0. Use the README's `tagReport`
function and reopen the returned `pdf` before inspecting it.

- Pass [`contentsPage()`](../../../test/helpers/build-autotag-roles.ts).
  Expect `H1`, `TOC`, `P` in order, `report.tocs === 1` and four `TOCI`
  children. Repeat with `mathPage().Save()` for one display formula.
- Use [`buildTwoPageTablePdf`](../../../test/helpers/build-table-pdf.ts)
  and [`ruledRows`](../../../test/helpers/build-autotag-tables.ts) as in
  the table tests. Start at 100 points with Item/Count, Pens/3 and Paper/14.
  Start page 2 at 275 points with Item/Count and Books/6. The builder draws
  rows backwards. Expect one logical table with four rows, `pageSpans`
  indexes `[0, 1]` and four `<TR>` elements. With `stitch: false` on
  `GetTables` the row counts are `[3, 1]`. Adding `structure: 'off'` gives
  `[3, 2]` because the repeated labels are still painted.
- Write [`buildTaggedXmlPdf()`](../../../test/helpers/build-tagged-xml-pdf.ts)
  to `tagged.pdf`. The file example wrote `<Link>A &amp; B</Link>` inside
  the custom `Intro` element. Compare the full mixed text and attributes
  with the expected XML in the test.

## Compare the transcription with the XML

Reopen the [math fixture](../../../test/helpers/build-autotag-roles.ts)
after tagging. Its middle child is a `Formula` between two paragraphs.
The element's `ActualText` reads `f^n x = a_k + b (1)`. The XML preserves
the marked characters in this order.

```xml
<Formula BBox="105,201,271.22,218" O="Layout" Placement="Block">fnx = a+ b(1)k</Formula>
```

The same distinction applies to [tagged comparison sheets](2026-12-30-document-comparison.md#reopen-the-tagged-sheets).
An annotation can have a useful description in `Alt` and an empty XML
element. On the contents fixture, check the second entry's
`StartIndent="12"`. The printed gap between the section number and
title contributes no space to `1.1Materials`. Inspect the entry's
`References` on the element when checking a PDF 2.0 target.

## Compare table owners

Run the Item/Count example above twice from the original bytes. After
each save, compare the top-level `Table` elements with `GetTables()`.

| Tagging options | Reported tables | Artifacts | Rows per table in XML and default extraction |
|---|---:|---:|---|
| Defaults | 1 | 1 | 4 |
| `{ stitch: false }` | 2 | 0 | 3, 2 |

On the default result, turn off stitching only for extraction. The
second slice has one row, Books/6. Compare the printed labels using
`structure: 'off'` as well. A forced pass reuses the saved tree, so it
cannot substitute for the second run on the original input.

## Check attribute values

Use [the Form link fixture](../../../test/helpers/build-tagged-xml-pdf.ts).
The page and Form both use MCID 0. The child's `/Stm` selects “A & B”
inside the Form. The catalog lacks the marked flag, yet the tree exists.
The second attribute dictionary replaces Width 30 with 90. The XML
contains `BBox="0,-1.25,98.7654,100"` and the authored role `Intro`.

For `36u6`, replace the bounding box with `[0, 0, 98, 100]`, then
repeat with the third number stored as an indirect object. Reopen
both files. The latter exports `BBox="0,0,,100"`. Inspect the array
in the original attribute dictionary before using the coordinates.

## Check ownership and order

For `4qhc.3` and `4qhc.4`, first [check annotation ownership](2026-11-24-autotag-inference-verification.md#check-annotation-ownership)
and [compare inferred roles](2026-11-24-autotag-inference-verification.md#check-inferred-roles).
An annotation count measures new attachments in that pass. Reopen the
document to inspect reused owners and structure-based tab order.
[Compare the same linked list under five settings](2026-11-24-autotag-inference-verification.md#compare-the-order-book)
and [inspect a review proof](2026-11-24-review-prepress-verification.md#inspect-a-resized-proof)
where a page with structure-based tab order also has an untagged printer mark.

When a region crosses streams, check [every affected MCID](2026-12-18-extraction-fidelity.md#styles-and-content-streams).
`MarkContent` returns the first one and assigns them all to the same element.
After reopening, [compare inferred and literal word gaps](2026-12-18-extraction-fidelity.md#compare-word-gaps-across-streams).
Even with all the letters marked, an inferred space can disappear from
the exported paragraph.

When checking semantic HTML, include a [table whose cells identify its page](2026-12-19-semantic-figures-and-tables.md#tagged-tables-without-a-page-reference).
Verify the header and data cells after saving and reopening.

For tables drawn with `AddTable`, use the [authored table checks](2026-12-18-authoring.md#table-spans).
Their reprinted header rows appear in the structure tree. The checks
below for inferred tables cover how `AutoTag` handles existing page content.

- Resolve each painted glyph's marked-content ID through the page's
  `StructParents` key. Compare the page image independently. For a stacked
  calculation check the rule as well as all three lines. The transcription
  lives in `ActualText` and is separate from the XML's marked characters.
- In PDF 2.0 check a matching heading on the stated physical page and a
  same-title heading on the wrong page. For footnotes, check the ID tree,
  `FENote` namespace and `NoteType`. Repeat with an older PDF for `Note`.
  Include a running footer and a math symbol in ordinary prose.
- Overlap a repeated header with a link. Its cell must retain a tagged
  link on that page. Check a continuation without a header and a third
  page repeating the original header. Distinct tagged tables must stay
  separate in both `GetTables` and [Excel export](2026-12-16-pdf-to-xlsx.md).
- Reverse the order of separate marks in `/K` and check the XML follows
  it. For a link nested inside one mark, check the surrounding text too.
  Verify whitespace-only marks, later direct attributes overriding earlier
  ones, escaping and an empty tree. A missing tree must still raise
  `UnsupportedFeatureError` and leave the document untagged.
