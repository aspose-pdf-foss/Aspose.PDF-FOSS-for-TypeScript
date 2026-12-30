# Verify extracted content and archives

Epic `2fen` uses four version 1 formats. Reading order follows the
structure tree when available. Text records follow physical pages.
The attachment manifest describes file specifications. The page
manifest describes output files. Preserve the source bytes for
comparisons after reopening.

## Run the examples on one document

This input exercises the [figure export](../../../README.md#export-content-in-reading-order),
[revenue index](../../../README.md#export-word-and-search-records) and
[page selection](../../../README.md#archive-pages-segments-and-renders)
on the same bytes. Put the setup and the three example functions in a
TypeScript file at the repository root. Use the local `Document` import
below for all three functions. Run the file with `npx tsx`. Use a fresh
document for the attachment example below.

```ts
import { Document, PageFormat } from './src/index.js';
import { encodePng } from './src/pngencode.js';

const draft = Document.New();
const root = draft.CreateStructTree().Append('Document');
const image = encodePng(2, 2, new Uint8Array(12), 'rgb');
for (const [i, line] of ['Revenue, revenue', 'Chapter', 'Revenue'].entries()) {
  const page = draft.AddPage(PageFormat.custom(300, 300)).page;
  page.AddText(line, 24, 230, { tag: root.Append('P') });
  if (i === 1) continue;
  const figure = root.Append('Figure');
  figure.Alt = 'Sample ' + (i + 1);
  page.AddImage(image, [30, 95, 25, 25], { tag: figure });
}
const doc = Document.Open(draft.Save());
draft.Close();
```

### Match figures to assets

For `2fen.1`, call `exportIllustrations(doc)`. The five top-level
blocks are paragraph, figure, paragraph, paragraph and figure.
The figures have different descriptions (`Sample 1` and `Sample 3`)
and the same asset ID. The exported JSON has one base64 PNG.
Repeat with `doc.ExportReadingOrder()`. The figures remain and the
asset lists are empty.

In the [reading-order tests](../../../test/reading-order.test.ts),
compare a heading, figure and list painted in a different order with
their tag order. Find the list item's paragraph in `items[].blocks` and
figures through `rows[].cells[].figures`. Check the cell text separately
from the caption. In the untagged case keep prose beside a grid and
check staggered columns (`z259`). The order and grouping of inferred
blocks depend on the layout.

### Locate a word or phrase

For `2fen.2`, run `indexRevenue(doc)`. Keep page 2 in the JSON even
though it contributes no CSV row. The three matches are as follows.

| Page | UTF-16 range | Matched text | Before | After |
|---|---|---|---|---|
| 1 | [0, 7) | `Revenue` | Empty | `, revenue` |
| 1 | [9, 16) | `revenue` | `Revenue, ` | Empty |
| 3 | [0, 7) | `Revenue` | Empty | Empty |

Use the [Unicode fixture](../../../test/text-records.test.ts) to
distinguish UTF-16 offsets from code-point context. With `actualText: true`
the replacement starts with an emoji and a decomposed spelling of café.
The first word spans [2, 7). One preceding code point gives the whole
emoji. The precomposed word spans [8, 12). Compare the quoted CSV
match containing a comma, double quotes and a newline with the JSON
text. Check the original PDF coordinates on the rotated crop as well.

## Check attachment conflicts

For `2fen.3`, run the [two-file transfer](../../../README.md#transfer-attachments-between-pdfs)
three times. Recreate the destination with only its local `z.txt` each
time. On the default conflict, verify that `a.txt` was never published.
After `skip`, read the payloads in catalog order. Expect `local` then
`new`. After `replace`, expect `new` then `incoming`.

The [attachment tests](../../../test/attachment-archive.test.ts) also
cover three file specifications, a second name for the same payload,
a catalog-only file with a custom relationship and the original date
string `D:20240102053405+02'30'`. Compare the exported archive again
after import, save and reopen. Check both name-tree keys before counting
files. Lower `maxTotalDecodedBytes` to one byte below the sum of the
ZIP members. Even a skipped file must be validated. Check the destination
again after both ZIP limit and PDF object limit failures.

To check the boundary of `replace`, give both documents a
`FileAttachment` annotation named `same.txt` with `relationship: 'Data'`
and no name-tree registration. Put `old` in the destination and `new` in
the source. Import with `replace` and reopen. The counts are one imported,
zero skipped and one replaced. The catalog file contains `new` and the
existing annotation's `GetBytes()` still returns `old`. The name tree
remains empty. Use the [annotation API](../../../README.md#embed-files-and-attachments)
to manage the page icon separately.

## Verify the page manifest

For `2fen.4`, run `archiveSelection(doc)` on the three-page sample.
The returned text must read `Revenue`, `Revenue, revenue`, `Revenue`.
Use the following options on the same input. Inspect `manifest.files`
before decoding any payload. The manifest itself counts toward the ZIP
entry and decoded byte limits.

| Options | Output paths and one-based source pages |
|---|---|
| `{ pages: [3, 1, 3] }` | `pages/00001.pdf` through `pages/00003.pdf` with [3], [1], [3] |
| Add `group: 'selection'` | `pages/00001.pdf` with [3, 1, 3] |
| `{ kind: 'split', split: { by: 'text', match: 'Chapter' } }` | `segments/00001.pdf` with [1] and `segments/00002.pdf` with [2, 3] |
| `{ kind: 'render', pages: [3, 1], image: { format: 'jpeg', width: 800 } }` | `renders/00001.jpg` with [3] and `renders/00002.jpg` with [1] |
| `{ pages: [] }` | No payloads |

In the [page archive tests](../../../test/page-archive.test.ts),
compare each render with `ToImage` on its source page. In the grouped
copy inspect field values, labels and link targets after a second save.
Test a missing member, altered digest and tight limits separately.
Close `doc` when the examples finish.

### Repeat a tagged page

Use [the two-page tagged fixture](../../../test/helpers/build-multipage-tagged-pdf.ts)
with `pages: [2, 1, 2]` and `group: 'selection'`. Open the only PDF
member. In both runs `ExportTextRecords({ find: 'body' })` finds the
word on output pages 1, 2 and 3.

| PDF extraction option | Paragraphs in `ExportReadingOrder()` |
|---|---|
| Default | Tagged “Page one body” on output page 2, then “Page two body” on page 1. The repeated page has no second tag. |
| `extract: { preserveStructure: false }` | Three inferred paragraphs in output page order. “Page two body” occurs twice. |

The original tag order survives the default grouped extraction. Use
one PDF per occurrence to keep a separate structure in each file.
See the [page copying checks](2026-12-19-whole-document-merge.md#selected-pages).

## Run the focused tests

```sh
npm test -- test/reading-order.test.ts test/text-records.test.ts test/attachment-archive.test.ts test/page-archive.test.ts
```
