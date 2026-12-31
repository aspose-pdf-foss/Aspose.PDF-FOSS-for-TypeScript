# Semantic HTML figures and ruled tables

Use these checks for `6g6o`, `btqp` and `b96c` in [semantic HTML](../../../README.md#export-pdf-to-html).
Start with `ToHtml({ fragment: true })` on a reopened PDF so the result
shows the body without the shell. Inspect fixed output separately using
the [backdrop checks](2026-12-18-html-export.md).

## Tagged figure sources

Issue `btqp` fixed a loss of visible images. The exporter used to write the
description alone even when the figure marked an encodable image XObject.
Check both the encoded bytes and the description on the same element.
For a path-based figure, [compare declared and measured crop sizes](2026-12-19-reflow-figures.md#compare-declared-and-measured-bounds).
Check a [nested caption with and without a crop](2026-12-19-reflow-figures.md#check-figures-without-painted-paths)
before treating a matching description as evidence that all text survived.

1. In the [HTML tests](../../../test/html.test.ts), export the untagged
   image first to check the encoder. Tag a fresh copy with `AutoTag({ alt })`,
   save and reopen it. The PNG data URI and the supplied description should
   appear together.
2. Use [two distinct images](../../../test/helpers/build-edit-pdf.ts)
   on one page. Verify that the white image has `alt="upper"` and the
   black image has `alt="lower"`. Counting two sources cannot detect a swap.
   The [HTML snapshots](../../../test/html-identity.test.ts) preserve both pairs.
3. Run [`exportPair`](../../../README.md#keep-figures-and-descriptions-together-in-html)
   with two different unmasked JPEGs. Decode each base64 payload and compare
   with the corresponding input. The first exported part gets the description
   and the second gets `alt=""`. Move the second draw to a child element on
   page two. Check that the full document still describes the pair once and
   each page export contains only its own image.
4. Remove `alt` from the figure and supply `actualText`. Check the fallback.
   Separately test a tagged figure with no exportable stream and an untagged
   image with an invalid width. The former retains an `img` with alt text
   alone. The latter disappears. A [vector plot](../../../test/reflow-figure-crops.test.ts)
   can have a rendered PNG even without an image XObject. Compare
   [label ownership and crop size](2026-12-19-reflow-figures.md#crop-ownership-and-size)
   in the three editable exports.

[FigureContent](../../../src/figurecontent.ts) indexes visible image draws by
page and MCID. It follows child elements and filters other pages before
looking up a draw. Reuse its per-page map across figures. Resource order
cannot identify the owner. The [document model](../../../src/docmodel.ts)
passes streams to the [serializer](../../../src/htmlsemantic.ts), which
assigns the description after discarding failed encodings. For a
[bundle](../../../test/export-bundle.test.ts), resolve the relative source
against the returned files instead of looking for a data URI.

### Check the order of a composite figure

Run [`exportPair`](../../../README.md#keep-figures-and-descriptions-together-in-html)
with [the baseline JPEG](../../../test/fixtures/jpeg/synth-rgb444-baseline.jpg)
first and [the progressive JPEG](../../../test/fixtures/jpeg/testorig-prog.jpg)
second. Vary only the `tag` in each `AddImage` call. Each
`pair.Append('Span')` creates a new child immediately before the draw.

| First tag | Second tag | JPEGs in semantic HTML |
|---|---|---|
| `pair` | `pair` | Baseline, progressive |
| `pair` | `pair.Append('Span')` | Baseline, progressive |
| `pair.Append('Span')` | `pair.Append('Span')` | Baseline, progressive |
| `pair.Append('Span')` | `pair` | Progressive, baseline (`5stj`) |

After saving and reopening, decode each base64 payload in the document
and page HTML and compare it with the input files. In the last row, the figure's
`/K` lists the child first and MCID 1 second. The child holds MCID 0.
[`collectImages`](../../../src/figurecontent.ts) visits direct items before
children, so the second picture comes first and receives the description.
Both image counts and alt counts still look correct.

For a separate page-filter check, move the second draw in the second row
to a new page. The full document describes the first part once. Each page
fragment has one image with the figure description, even if the two pages
reuse the same MCID.

## Tagged tables without a page reference

For a new table, [author the tags directly](../../../README.md#tagged-tables).
The [two-page example](2026-12-18-authoring.md#tagged-table-authoring)
checks explicit row headers, inferred column headers and the repeated row.
The example below exercises structure inferred from an existing page.

Issue `6g6o` affected tables that put page references on their cells.
The previous exporter skipped a table when its `StructElement.Page`
was undefined, even when extraction found them. This is separate from the [ruled card check](#ruled-cards-and-tables),
which decides whether an untagged frame should become a table at all.

1. Run the [tagged grid example](../../../README.md#export-a-tagged-table-to-html).
   Before closing the reopened document, inspect the first child of
   `tagged.GetStructTree()`. For this input the `Table` has no `/Pg` and
   its `Page` is undefined. Both `TR` elements also have undefined
   `Page` values. All four cells resolve to page 1.
2. Check both document and page fragments for a single table with two
   rows, two column headers and two data cells. A header such as **Item**
   must remain a `th` with column scope. Do not rely on the presence of
   the word alone. It can also appear in ordinary prose.
   In the `469o` example, both HTML fragments match exactly. The
   first row reads **Item**, **Units** and the second **Maps**, **12**.
   Equality alone would also pass for two empty fragments.
3. Compare a [tagged fixture](../../../test/html.test.ts) with a caption
   and explicit header section. Check the caption, `thead` and scope as
   well as row order. For multi-page inputs also check [slice identity](../../../test/table-slice-identity.test.ts).

The [document model](../../../src/docmodel.ts) passes each element directly
to [tableFromStruct](../../../src/tablestruct.ts). Using the index in a
page's table list can shift every later match if one element has no rows.
A page reference on a cell is sufficient for the example above. An empty
structure element alone does not guarantee output.

### Check HTML header associations

For `tqw` (`7a71e074`), extend the [two-row example](../../../README.md#preserve-table-header-associations-in-html)
before saving. Reopen and compare `GetTables()[0].toHtml()` on page one
with the table inside `doc.ToHtml({ fragment: true })`. Inspect the
extracted cell values as well as the serialized HTML.

| Input | Expected HTML |
|---|---|
| `TH` with `Column`, ID `qty"&` | `<th scope="col" id="qty&quot;&amp;">Units</th>` |
| `TH` with `Row`, ID `maps` | `<th scope="row" id="maps">Maps</th>` |
| `TD` with both IDs in `headers` | `<td headers="qty&quot;&amp; maps">12</td>` |
| Change Units to `Both` | The header keeps its ID and loses `scope`. The two references on 12 stay intact. |

The [reader](../../../src/tablestruct.ts) keeps PDF names such as
`Column`. The [cell writer](../../../src/tablemodel.ts) converts them
when emitting markup. Supplying an already escaped ID would escape its
ampersands again. To check a table without explicit associations, omit
the call setting `headers` and verify the writer adds none.

Two variations expose current limitations.

- Replace the Units ID and its reference with `net qty`. The emitted
  `headers="net qty maps"` contains three tokens for two IDs (`mhkn`).
- Set `scope: 'Row'` on the data cell holding 12. Both outputs include
  `<td scope="row"` (`vmd2`). Keep scope on header cells when authoring.

Run the [mapping tests](../../../test/tablemodel.test.ts), [tagged
extraction tests](../../../test/table-tagged.test.ts) and [HTML tests](../../../test/html.test.ts)
together.

### Check where the page is recorded

Create `Table > TR > TD` with `Append` and draw `Sample` at (36, 700)
using the cell as the text's `tag`. Reopen the PDF. Repeat on a fresh
document with a paragraph or span under the cell as the text owner.

| Text owner | Cell page | Child page | Reopened semantic HTML |
|---|---|---|---|
| `TD` | 1 | — | One table containing `<td>Sample</td>` |
| `TD > P` | Undefined | 1 | Empty (`g8b6`) |
| `TD > Span` | Undefined | 1 | Empty (`g8b6`) |

In all three cases `page.GetText()` and `doc.GetStructTree()?.GetText()`
return `Sample`. With only a child page, `page.GetTables()` returns no
tables and both HTML fragments and Markdown lose the text.
The same omission occurs when [two child tables](2026-12-18-extraction-fidelity.md#two-child-grids-in-one-cell)
identify the page but the enclosing table and cell do not.

To check pairing, insert an empty `Table` before two single-cell tables
with directly tagged text `A & B` and `C < D`. The output should contain
exactly two tables in order with `A &amp; B` and `C &lt; D`.

### Compare document and page rows

For independent grids, draw the [AutoTag example](../../../README.md#export-a-tagged-table-to-html)
once per page, changing the second data row to Pens and 4. After tagging
and reopening, the document has two tables. Each page has one with the
correct item. Neither table has a page of its own.

Then use [one authored table spanning two pages](2026-12-18-authoring.md#tagged-table-authoring).
Count `tr` elements and check the item names in each output.

| Export | Rows | Items |
|---|---:|---|
| `doc.ToHtml({ fragment: true })` | 5 | Maps, Pens, Pads |
| `page.ToHtml({ fragment: true })` on either page | 5 | Maps, Pens, Pads (`hz7m`) |
| Split bundle, `page-1.html` | 3 | Maps, Pens |
| Split bundle, `page-2.html` | 2 | Pads |

Both printed headers belong in the document export. In the [split bundle](../../../README.md#export-table-rows-by-page)
each page should have one. Check the page filter passed to `tableFromStruct`
in [the document model](../../../src/docmodel.ts) if the outputs diverge.

## Ruled cards and tables

Issue `b96c` fixed geometry detection shared by extraction, tagging and
reflow. The [ruled detector](../../../src/table.ts) excludes a one-row,
one-column outline before it sets aside text belonging to tables. The
[whitespace detector](2026-12-18-extraction-fidelity.md#borderless-grids)
can still consider the text in that area.

| Input | Expected result |
|---|---|
| Blank frame or frame around one label | No ruled table in either case. The label remains available as prose. |
| Frame with one full horizontal or vertical divider | A 2 × 1 or 1 × 2 grid respectively. Empty cells do not disqualify the grid. |
| Card beside a real grid | Only the grid appears in `GetTables()`. In semantic HTML the label stays outside the table. |
| Authored `Table > TR > TD` with a single labelled cell | Default extraction can return the 1 × 1 table. With only a frame around that label, `structure: 'off'` returns no grid. |

Run the [schedule example](../../../README.md#distinguish-ruled-tables-from-cards).
Compare the HTML before tagging with the result after saving and reopening
the tagged PDF. Both should contain one table, with Monday and Tuesday in
separate rows. Delivery instructions should remain a paragraph.
Check the [geometry tests](../../../test/table.test.ts), [tagged tables](../../../test/table-tagged.test.ts)
and [AutoTag tests](../../../test/autotag-tables.test.ts) independently.
Filtering empty cells in the HTML serializer would still leave unwanted
structure in the PDF and would miss a card that contains text.

### Aligned text inside a card

Run [the quarterly results example](../../../README.md#detect-a-borderless-table)
twice. In the second copy draw a rectangle at (10, 215) with width 160
and height 65 before placing the text. Save and reopen each copy, then
read the page before calling `AutoTag()`.

| Check | With or without the frame |
|---|---|
| `GetTables({ structure: 'off' })` | One 3 × 2 table. The first cell spans both columns. |
| `ToHtml({ fragment: true })` | One `<table>` with `colspan="2"` on Quarterly results. |
| `AutoTag().tables` on the document | 1 |

Remove the four body values and keep the label in the frame as a control.
The count should drop to zero. A count of zero **with** the aligned body
can mean the ruled pass discarded the outline but still claimed its text.

### Compare a schedule with an illustration

Run the [ruled card example](../../../README.md#distinguish-ruled-tables-from-cards)
twice, using `doc.AddFont` with the bytes of `NimbusSans-Regular.otf`
and then `NimbusSans-Regular.woff2` from [the font fixtures](../../../test/fixtures/fonts/PROVENANCE.md#nimbussans-regularwoff2).
Pass `{ font, fontSize: 12 }` to all three `AddText` calls. Before saving,
call `page.AddImage(jpeg, [260, 660, 90, 60])` with the bytes of
[the RGB JPEG](../../../test/fixtures/jpeg/synth-rgb444-baseline.jpg).

On each reopened page, `GetTables({ structure: 'off' })` returned one
two-row, one-column grid. The font program was `CIDFontType0C`.
Decoding the two `ToImage()` PNGs gave identical 612 × 792 pixels
(maximum channel difference zero). [Compare source font tables](2026-12-18-font-sourcing.md#nimbus-sans-reconstruction)
separately.

Replace the example's `AutoTag()` call with
`saved.AutoTag({ alt: () => 'Route map' })`. Use this constant only
for the single-image check. Expect one paragraph, one table and one
figure. Save, reopen and compare the fragments in order.

| Export | Expected sequence |
|---|---|
| Page `ToHtml({ fragment: true })` before tagging | Paragraph “Delivery instructions”, table with two bordered data cells, image with empty `alt`. |
| Document `ToHtml({ fragment: true })` after reopening | Image with `alt="Route map"`, same paragraph, table with `<th scope="col">Monday</th>` and `<td>Tuesday</td>`. |

Decode the image data URI in each fragment and compare with the original
JPEG bytes. Both copies matched. The card stayed out of the grid, but
the reading order changed and the first day became a header. Review
both decisions before publishing. The detector cannot infer from the
divider alone that the two days have the same role.

## Showcase comparison

Run `npm run example:showcase` from the repository root. The [example](../../../examples/feature-showcase/htmlexport.ts)
exports the tagged document before filling the HTML and signing sections.
Inspect the generated `docs/feature-showcase.html` directly. Its headings
alone cannot distinguish tagged from inferred markup.

On 2026-12-19 and again on 2026-12-29 the 21-page showcase produced
**11 images with data URIs**,
each with the sample description from the [alt callback](../../../examples/feature-showcase/tagged.ts),
and **six tables**, all containing text. All six tagged tables in the
saved PDF lacked their own `/Pg`. The original `6g6o` fix (`ea062ad4`)
restored 13 tables on the August input, before the ruled detector changed.
These counts depend on the input and the version of the detector.
The August fixes recorded 11 images gaining sources (`91f63bc1`) and seven
tables remaining after the card correction (`d4f41a18`). The small cases
above isolate each behaviour as the showcase changes. Neither image
counts nor table counts establish PDF/UA conformance.

## Verify detected table edits

Run `npm test -- test/detected-table-edits.test.ts`. Start from the
[price list](../../../README.md#edit-a-detected-table) and use a fresh
`page.GetTables()` handle after each successful edit.

| Case | What to compare after reopening |
|---|---|
| `kprh.4`, untagged | Remove one copy on a repeated page. Check its neighboring text and the untouched grid on the other page. Try an oversized builder and compare the saved bytes before and after refusal. |
| `kprh.6`, rotated | Check the original top-left corner, angle and width in table coordinates. Check link hit areas in page coordinates. A mark outside the rotated grid can survive inside its enclosing page rectangle. A crossing path should block the edit. |
| `kprh.7`, tagged | Check the `$4` cell through extraction and the structure tree. Verify the table retains its reading position, new headers and spans come from the builder and old cell IDs have no surviving references. |

In [the tagged fixture](../../../test/detected-table-edits.test.ts), put a
tagged paragraph after the table. Remove the table. Parent-tree slots
0 through 9 on page key 0 should be empty and slot 10 should still own
`neighbor`. Add a surviving reference to a header and verify that the
edit fails without changing either content or structure.

### Compare three replacements

Use [`replaceGrid`](../../../README.md#check-a-table-replacement-after-saving)
with the `grid` and `replacement()` helpers from the
[edit tests](../../../test/detected-table-edits.test.ts). For the upright
case, use `open().Save()` to include `neighbor` below the grid.
For the rotated case, use `buildTablePdf(rotate(30, 200, 80, grid))`.
Compare table coordinates before and after the edit, rounded here to
three decimal places.

| Source | Original quad | Saved quad |
|---|---|---|
| Upright | `[20, 120, 180, 200]` | `[20, 181.6, 180, 200]` |
| Rotated 30° | `[233.205, 89.282, 393.205, 169.282]` | `[233.205, 150.882, 393.205, 169.282]` |

Both yield one row with `new` and `cells`. Check `neighbor` on the upright
page and `angle` near 0.523599 radians on the rotated page. Repeat at
90°, −30° and 180°. Compare equivalent angles modulo a full turn.
The top left stays fixed in each table's frame. Calling `Remove()` on
the reopened replacement leaves no grid in these fixtures.

For a tagged example, open [`buildTaggedTablePdf()`](../../../test/helpers/build-tagged-table-pdf.ts)
and append `neighbor` in a tagged paragraph. Replace the table with a
bordered builder whose first row uses `addCell('Heading', { header: 'column' })`
and whose second contains `Value`. Reopen and check the structure order
(`Table`, `P`), the first cell's `Column` scope and the paragraph text.

Finally, run the README price list with `tagged` first false and then true.
Add a third row `['Too', 'many']` to the proposed replacement. Expect
`RangeError` and identical saved bytes. Reuse that same handle with the
two-row `prices('$4')`. Both saved grids measure `[72, 663.2, 312, 700]`.
The untagged source already has those bounds. The tagged source reports
`[74, 667.6, 221.336, 698]` for the text. Its ruled outline determines
the space available for the replacement.

### Empty grid after removal

Repeat the README example with `original.Remove()` in place of replacement.
On this two-by-two bordered table the saved page has empty text, no
painted paths and no `Table` child. `GetTables()` still detects four empty
cells (`g5xu`). The residual `re n` operations describe rectangles without
painting them. As an independent check, use [`buildTablePdf`](../../../test/helpers/build-table-pdf.ts)
with `80 × 40` rectangles at each combination of `x = 20, 100` and
`y = 100, 140`. Both `n` and `W n` currently produce the same grid count
as the stroked control `S`.

## Focused tests

```sh
npm test -- test/html.test.ts test/html-identity.test.ts test/figure-content.test.ts test/reflow-figure-crops.test.ts test/export-bundle.test.ts test/table.test.ts test/tablemodel.test.ts test/table-tagged.test.ts test/table-slice-identity.test.ts test/table-nested.test.ts test/tablestream.test.ts test/autotag-tables.test.ts test/readme-api.test.ts
```
