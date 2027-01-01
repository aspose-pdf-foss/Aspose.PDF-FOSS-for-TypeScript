# AutoTag inference corpus verification

For `pwi`, first [check headings, paragraphs and figures](2027-01-01-tag-existing-content.md#check-inferred-text-and-figures)
on the small fixtures. Compare the reopened content with its structure owner.

For the later `blmd` checks, see [inferred roles, continued tables and
logical XML](2026-12-18-accessible-structure.md). The corpus below predates
those additions.

## Check annotation ownership

Run the [linked paragraph example](../../../README.md#tag-a-heading-and-its-linked-paragraph)
for `4qhc.3`. Reopen the result. Expect `H1` and `P` at the top level and
a `Link` under `P`. Check the link's object reference (`OBJR`) points to
the page annotation and its `StructParent` key maps back to that owner.
This example sets `/Tabs /S` and reports one new annotation. Repeat with
`force: true` and the same options. The owner and key should survive and
the new annotation count should be zero.

Use [the placement tests](../../../test/autotag-annotations.test.ts) to
compare two links on a line, links in a multiline cell, an annotation-only
page and a link with separated quad points. Check reading order from
the text anchors. A popup, printer mark or hidden annotation can appear
on a page with structure-based tab order without gaining a structure
element. Check rendered pages and page text as well as the tag tree.

## Check inferred roles

For `4qhc.4` compare the same document under each heading strategy.
Use [the heading fixtures](../../../test/autotag-heading.test.ts) for
the following checks.

- With `headingThresholds: [18, 12]` and `headingStrategy: 'thresholds'`,
  sizes 18, 17.9, 12 and 11.9 produce `H1`, `H2`, `H2` and `P`.
  A three-line block at 18 points stays a paragraph.
- With `headingStrategy: 'outline'`, compare a unique title on its
  destination page with repeated text and conflicting bookmark depths.
  Keep ambiguous matches as paragraphs.
- Inspect `L`, `LI`, `Lbl` and `LBody` in reading order. Count nested lists
  separately. Repeat with `lists: false` and check the surrounding text.
- On four pages, place a matching header on at least two pages. Enable
  `furniture` and check the artifact's subtype. Keep repeated column
  headings in their table. For central `DRAFT` text also supply
  `watermark: text => text === 'DRAFT'` and check the rendered ink survives.

```sh
npm test -- test/autotag-annotations.test.ts test/autotag-heading.test.ts test/autotag-list.test.ts test/autotag-list-table.test.ts test/autotag-furniture.test.ts test/autotag-mcid.test.ts test/autotag-reading-order.test.ts
```

## Compare the order book

Run the [linked list example](../../../README.md#tag-a-linked-list-using-bookmark-headings)
from fresh input for each row below. Keep `headingStrategy: 'outline'`
and `tables: false`. Use the predicate `text => text === 'DRAFT'` when
the watermark column says yes.

| Furniture | Watermark | Lists enabled | Paragraphs | Lists | Artifacts |
|---|---|---|---|---|---|
| No | No | Yes | 6 | 2 | 0 |
| No | No | No | 8 | 0 | 0 |
| Yes | No | Yes | 2 | 2 | 4 |
| No | Yes | Yes | 4 | 2 | 2 |
| Yes | Yes | Yes | 0 | 2 | 6 |

All five runs found two headings and attached one annotation. On each
page, compare the pre-tag `GetText()` and `ToImage()` with the reopened
results. Text and PNG bytes matched in every run. Only page one has an
annotation, so only that page acquired `/Tabs /S`.

With both detectors enabled, read the first list's second `LI`. Its
children are `Lbl` and `LBody`. The latter contains the `Link`. With
lists disabled the link belongs to a paragraph. A forced pass over
each saved result reported zero new annotations and zero new headings.
Use the original bytes to try different settings.

[Heading inference](../../../src/autotagheading.ts) normalizes complete
titles with NFKC, whitespace folding and lowercase conversion. One title
and one block must match on that page. Depth beyond six maps to `H6`.
[Recurring text](../../../src/autotagfurniture.ts) uses the displayed
crop's outer tenths for marginal candidates, with two points of tolerance
for placement. Try moving a header into the page body or varying the
stated page count. A changing physical folio is recognized separately
from arbitrary changing digits. Compare [table headers](2026-12-18-accessible-structure.md)
before classifying repeated lines as decoration.

## Original corpus results

The automated AutoTag tests construct PDFs with explicit expected role trees. They exercise outline and threshold headings, ambiguous titles, split marker/body text, nested and wrapped lists, table boundaries, annotated items, interleaved drawing streams, pagination artifacts and caller-confirmed watermarks. The combined document checks logical order after reopening, along with extracted text and rendered pixels.

For a separate producer corpus, AutoTag ran with furniture detection enabled on six untagged PDFs in the Go reference testdata. Each of the 19 pages retained the same extracted text and the same SHA-256 hash of its rendered image at scale 0.35 after saving and reopening. The post-tag structure roles and logical text also matched across reopening.

| PDF | Pages | Table detection |
| --- | ---: | --- |
| PdfWithLinks.pdf | 2 | Enabled |
| PdfWithImages2.pdf | 1 | Enabled |
| marketing.pdf | 2 | Enabled |
| openpdf-demo-generation.pdf | 11 | Enabled |
| PdfWithTable.pdf | 2 | Disabled |
| word-umlauts.pdf | 1 | Disabled |

The initial run disabled table detection on the last two PDFs because nested-table extraction exceeded the call stack. After the `scsg` fix, default `AutoTag()` tagged one table on each of their three pages. All three pages retained their extracted text and the SHA-256 hash of their rendered image at scale 0.35 after saving and reopening. The automated fixtures check the expected hierarchy and reading order separately.
