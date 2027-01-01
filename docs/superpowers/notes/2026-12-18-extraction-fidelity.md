# Extraction fidelity verification

Epic `c3t7` covers positioned text, annotation search, table inference
and preservation of character styles in exports. Inspect the extracted
values before comparing formats. A missing glyph, a misplaced tag and a
serializer that drops a style can look identical in the final document.

If a saved label looks wider than expected, [compare advances](2026-12-19-proof-sheets-and-text.md#standard-14-advance-widths)
before changing the grouping of words. If a detected table disappears
from semantic HTML, [check the cells' page references](2026-12-19-semantic-figures-and-tables.md#tagged-tables-without-a-page-reference).

## Page text and drawing order

For `e37`, run the [two-line example](../../../README.md#extract-text) on
the reopened page. Compare the strings including the newline. Reading
order gives `"First\nSecond"` and raw order gives `"Second\nFirst"`.
The [fixed HTML spans](2026-12-18-html-export.md#horizontal-text-placement)
follow the second sequence, with the smaller CSS top on **First**.

Use the [text fixtures](../../../test/helpers/build-text-pdf.ts) and
[integration tests](../../../test/text.test.ts) to separate character
mapping, spacing and visibility.

For [shaped labels](2026-12-23-text-authoring-and-font-subsets.md#check-logical-text-and-coverage),
compare visual order, Unicode mappings and marked replacement text.
Use two separate RTL glyphs to test reordering and a ligature to test
multiple source letters represented by one glyph.

| Input | Expected result |
|---|---|
| WinAnsi `(Hello World) Tj` | `Hello World` with a literal space. |
| `[(Hello)-400(World)] TJ` at 12 pt | The same words. The 4.8 point gap exceeds the 3 point threshold. The two fixed HTML spans contain no space between them. |
| One-byte codes `<010203>` mapped by `/ToUnicode` | `Hi!` |
| Identity-H `<00030004>` with two mapped codes | `Hi` |
| `buildImageOnlyPdf()` | The empty string. No recognition step runs. |

Repeat a text show with `3 Tr` on an active layer. Both settings of
`includeHidden` retain the words. Fixed HTML omits the run. Separately,
put ordinary text on a switched-off layer and compare the two reads.
See [text rendering modes](../../../test/text-render-mode.test.ts) and
[layer visibility](../../../README.md#check-a-visibility-expression).

```sh
npm test -- test/text.test.ts test/text-extraction-modes.test.ts test/text-render-mode.test.ts
```

## Glyph advances and word gaps

Compare [flat and structured reads](2026-12-23-positioned-text.md)
to distinguish a space inferred within a run from one added between fragments.

Run the [Helvetica example](../../../README.md#check-inferred-spaces) and
the explicit width cases from `722`. Verify the text after saving too.

```sh
npm test -- test/text.test.ts test/font.test.ts test/font-program-widths.test.ts test/font-cid-program-widths.test.ts test/std14-widths.test.ts
```

In the [text tests](../../../test/text.test.ts), `/FirstChar 65` puts A
at the start of `/Widths`. Place it at x = 20 with a 12 pt font and
no added spacing. The next glyph is the same size, so the gap must
exceed 3 points before the default reader inserts a space.

| Width of A | End of A | Origin of B | Gap | Text |
|---:|---:|---:|---:|---|
| 1,000 | 32 | 30 | −2 | `AB` |
| 200 | 22.4 | 26 | 3.6 | `A B` |

A half-em estimate would put both ends at 26 and reverse both results.
For [CID widths](../../../test/font.test.ts), `/W [3 [1000] 5 6 400]`
and `/DW 600` give CIDs 3, 5 and 9 advances of 1, 0.4 and 0.6 em.
Check the sum of 2 em before adding spacing. Use the program-width
tests to distinguish an explicit zero default from an omitted default.

### Check a TJ adjustment

Use [buildTextStatePdf](../../../test/helpers/build-text-state-pdf.ts)
with `BT /F1 12 Tf 20 700 Td [(A) -250 <42>] TJ ET`. The two letters
each advance 667 × 12 / 1,000 = 8.004 points. The end of A is x = 28.004.
Change only the number in the [parsed array](2026-12-19-content-editing.md#check-the-operator-stream).

| Adjustment | Origin of B | End of B | Default text and single fragment | Matching search |
|---:|---:|---:|---|---|
| −250 | 31.004 | 39.008 | `AB` | `Search('AB')` |
| −251 | 31.016 | 39.020 | `A B` | `Search('A B')` |

Expect one hit for the indicated search and zero for the other. The
3.012-point gap crosses the word threshold but stays below the six-point
[fragment tolerance](2026-12-23-positioned-text.md#follow-a-run-in-drawing-order).
Compare the right edge of the fragment with a small rounding tolerance.
[Vary the position of a second Courier glyph](2026-12-23-positioned-text.md#vary-one-glyph-position)
to separate spaces inside a run from spaces between runs. Check the
bottom edge as well when the second glyph sits lower (`6zu3`).

## Search boundaries

With `glyphRecovery` enabled, a narrower region can exclude the mapped
control code that enables inference. [Compare both selections](2026-12-17-font-recovery-and-postscript.md#check-the-selection-and-budget)
before diagnosing a missing character.

For `kprh.1–3`, compare [semantic matches and painted glyphs](2026-12-23-positioned-text.md#compare-replacement-bounds)
before [editing a single occurrence](2026-12-23-positioned-text.md#measure-one-edit-at-a-time).
A replacement can cover several glyphs or several lines. Compare the
`GetText` rectangle with the `Search` region on the same page.

Use [the region example](../../../README.md#scope-a-search-to-a-rectangle)
on a page containing “Review” at (60, 710) and (60, 80). Add a visible
FreeText annotation with the same body in `[200, 680, 360, 720]` at 11 pt
and a hidden note with that body in `[72, 630, 90, 648]`. Save and reopen.
The example returns one page box, one appearance box and two stored body
matches. The hidden note lies outside the region and still counts.

| Issue | What to check | Implementation and tests |
|---|---|---|
| `c3t7.2` | Place a glyph centre exactly on an edge, then move the edge inside it. The inclusive filter runs before line assembly, so part of a word can disappear. | [Page search](../../../src/textedit.ts) and [region tests](../../../test/search-region.test.ts) |
| `c3t7.6` | Give two visible appearances a common baseline. No match should join their text. Each result names one annotation and supplies quads without editable glyph hits. | [Appearance walk](../../../src/annotsearch.ts) and [appearance tests](../../../test/annot-search.test.ts) |
| `c3t7.9` | Check all annotations in array order. Within each, expect `Contents`, `T`, `Subj` and then `RC`. Stored matches have no geometry. | [Stored search tests](../../../test/annot-search-text.test.ts) and [rich text tests](../../../test/richtext.test.ts) |

[Stored search](../../../README.md#search-stored-annotation-text) now
includes plain text from rich content (`k2k5`). Repeat the check with
`/RC` as a string and as a stream. Adjacent XHTML paragraphs should have
a line break between them. The button caption under `/MK/RC` is unrelated.
A visible annotation can supply both a stored match and a painted one.

### Cut a word at the region edge

On the reopened page above, take `page.SearchAnnotations('Rev')[0].quads[0]`.
For the 11 pt FreeText appearance the rectangle was
`[203, 708.2, 222.558, 719.2]`. Use it as `region` for the appearance
search. With `wholeWord: true` there is one match for `Rev` and none
for `Review`. In the complete appearance only `Review` matches as a
word. Compare the [page text example](../../../README.md#scope-a-search-to-a-rectangle)
at 10 pt. The same prefix ends at x = 67.78 there.

Repeat with `page.SearchAnnotations(/(?=Review)/)` and no region. The
match has no quads. `page.SearchAnnotationText('Review')` still finds
both stored bodies, with no region argument. Keep the visible FreeText
and the hidden note separate when counting matches.

## Styles and content streams

Run [the formula example](../../../README.md#read-emphasis-and-script-position).
Three calls to `AddText` write three streams. Only the smaller, lower
`2` in H₂O should have `script: 'sub'`. Both semantic HTML and Markdown
should contain `H<sub>2</sub>O` after `AutoTag`. Repeat after saving and
reopening to check that the structure and content still agree.

| Issue | What to check | Implementation and tests |
|---|---|---|
| `c3t7.1` | On a horizontal line the candidate must be at most 85% of the dominant size and displaced by at least 10% of that size. A smaller label on the same baseline stays ordinary. Inspect fill colour on individual glyphs. | [Text assembly](../../../src/text.ts) and [script tests](../../../test/text-script.test.ts) |
| `c3t7.4` | In flow DOCX, inspect `word/document.xml` for `w:vertAlign` with `subscript` or `superscript` on the marker alone. | [Flow DOCX](../../../src/docxflow.ts) and [DOCX tests](../../../test/docx-script.test.ts) |
| `c3t7.7` | Put a script marker in its own marked sequence. Classify it with its neighbours before assigning runs to structure elements. | [Tagged script tests](../../../test/struct-text-script.test.ts) |
| `c3t7.8` | Compare bold, italic, combined emphasis and both script directions. Check half-open `line.styles` offsets against the assembled string, including inferred spaces. | [Shared model](../../../src/docmodel.ts), [style tests](../../../test/docmodel-style.test.ts) and [export tests](../../../test/export-emphasis.test.ts) |
| `c3t7.10` | Each affected stream gets its own balanced marked sequence and MCID under one element. `MarkContent` returns the first MCID or `-1` for no qualifying content. | [Region writer](../../../src/structwrite.ts), [MarkContent tests](../../../test/struct-mark-content.test.ts) and [AutoTag tests](../../../test/autotag.test.ts) |

When a range spans an existing marked section, [check layer visibility](2027-01-01-optional-content.md#check-a-region-across-a-layer-boundary)
as well as MCID ownership. A matching pair of new operators can still
change which content an existing layer hides (`hi7o`).

For a failure confined to one output, compare [semantic HTML](../../../src/htmlsemantic.ts),
[Markdown escaping](../../../src/mdescape.ts) and the [structure checks](2026-12-18-accessible-structure.md#check-ownership-and-order).

### Change the drawing order of a formula

Keep the [formula coordinates](../../../README.md#read-emphasis-and-script-position)
fixed. Save an untagged copy and examine the reopened page before
calling `AutoTag()`. Save and reopen again for the last column.

| Order of `AddText` calls | `GetText()` | First structured line | Untagged Markdown | Tagged Markdown |
|---|---|---|---|---|
| H, 2, O | `H2O` | `H2O` | `H<sub>2</sub>O` | `H<sub>2</sub>O` |
| H, O, 2 | `H2O` | `H O2` | `H O<sub>2</sub>` | `H<sub>2</sub>O` |

In the second case (`ibyr`), `GetTextFragments()` returns `H O` as
one fragment, followed by `2`. The script flag is correct in both
orders. The first fragment already spans the place where the marker
belongs. Check fragment contents before changing the exporters.

For flow DOCX, [unpack the archive](../../../test/helpers/unzip.ts)
and read `word/document.xml`. In the first case, three `w:r` elements
contain H, 2 and O. Only the middle run carries `w:vertAlign` with
`subscript`. Move the marker to y = 203 and repeat for `superscript`.
In the second case the untagged DOCX has two runs, `H O` and the lowered
`2`. The saved tagged version again has three.

[Script detection](../../../src/text.ts) counts text by font size
[rounded to half points](../../../src/textrank.ts). The most frequent
size by character count supplies the reference. Its baseline is the
character-weighted mean of the lower edges in that group. A shift
over 5 pt between a 10 pt body and a 6 pt marker can separate their
lines before the size and shift tests run. Vertical fragments break
the group.

### Compare word gaps across streams

Use [Red and Fox](../../../README.md#check-word-gaps-after-tagging)
with one `AddText` call per word. At x = 72 the gap is 3.66 pt.
The untagged line has a plain range `[0, 3)` and a bold range `[4, 7)`.
The inferred space belongs to neither. After `AutoTag()` and a full
save, semantic HTML and Markdown join the words (`3f2v`). Flow DOCX
loses the trailing space in its first `w:t` while the second run keeps
`w:b`. The page still reads `Red Fox`. [The tagged reader](../../../src/struct.ts)
assembles style runs within each MCID.

- Draw `'Red '` with a literal space. The plain range ends at 4 and
  the tagged HTML contains `Red <b>Fox</b>`.
- Keep `'Red'` and move `Fox` to x = 69. The 0.66 pt gap leaves both
  versions joined. Adding a space at every MCID would change this case
  and the formula.
- For a same-face control, place 10 pt Helvetica `A` and `B` at x = 50
  and 62 on the same baseline. The untagged page reads `A B`. The
  tagged HTML contains `<p>AB</p>`.

## Vector path coordinates

Run [`locatePaths`](../../../README.md#extract-vector-paths) on
`Document.Open(buildXObjectPathPdf())` from [the path fixtures](../../../test/helpers/build-paths-pdf.ts)
for `8i9`. Expect one Form invocation, a blue fill, local origin
`[0, 0]` and transformed bounds `[100, 100, 140, 140]`. Reopen a
saved copy and compare the geometry. Addresses belong to the current
streams and can change on save.

In `buildPathsPdf()`, check the red rectangle at `[10, 10, 60, 40]`,
the four-unit cyan stroke and the even-odd clip with no paint.
Confirm that `v` and `y` yield two explicit control points each.
For repeated Form draws, compare `Addr.invocations` even when
`Addr.end.path` is identical. The [path tests](../../../test/paths.test.ts)
also cover artifact flags, marked content and stale addresses.

### Check path paint and width

Compare `page.GetPaths()` with `page.ToSvg()`. Exporting the selected
snapshots through `PathsToSvg` reuses their paint values, so both sides
of that comparison can contain the same error.

For `t1v7`, change the page and Form streams in a copy of
`buildXObjectPathPdf()`. Update their lengths and reopen the saved PDF.

| Stream | Operators |
|---|---|
| Page | `q 2 0 0 2 100 100 cm 1 0 0 rg 0 1 0 RG 3 w /Fm0 Do Q` |
| Form | `0 0 20 20 re B` |

The bounds stayed at `[100, 100, 140, 140]`. The SVG had a red fill
and a green stroke of width 6. The extracted path reported two black
paints and width 2. A Form that declares its own paint, as the original
fixture does, cannot expose this difference.

For `ni7o`, open each stream with [`buildTablePdf`](../../../test/helpers/build-table-pdf.ts).
The device operator sets the space. The following operator changes
the components in that space.

| Stream | Extracted RGB | Page SVG |
|---|---|---|
| `1 0 0 rg 0 1 0 sc 10 10 20 20 re f` | `[0, 0, 0]` | Green fill |
| `0 0 0 RG 1 0 0 SC 3 w 10 10 20 20 re S` | `[255, 255, 255]` | Red stroke |

For the width calculation, use `2 0 0 3 0 0 cm 4 w 10 10 m 10 20 l S`.
The endpoints lie at (20, 30) and (20, 60). The snapshot reports 12
because [`vscale`](../../../src/text.ts) uses the transformed y-axis.
The bounding box has zero width because it excludes stroke expansion.

Finally try `0 0 20 20 re 30 30 10 10 re W* B*`. Expect one handle
with two closed subpaths, both paints, and `'evenodd'` for both
`clip` and `fillRule`. Compare the clip-only example above.

On damaged input, compare `10 m 20 20 l S` with `10 10 m 20 20 l S`.
The first stream yielded a move point of `[10, undefined]` and bounds
of `[20, 20, 20, 20]` (`iohi`). The README example rejects that point.
Finite bounds alone cannot establish that all coordinates are present.

## Page tables and exports

For `7y8`, run [the price list reader](../../../README.md#extract-a-table-and-export-its-rows)
on a page with a stroked rectangle from `(36, 500)` to `(236, 600)`
and full dividers at `x = 136` and `y = 550`. Put `Name` and `Price`
at `(46, 570)` and `(146, 570)`. Put `Apple` and `3` below them at
`y = 520`. Save and reopen before extraction.

The four cells start with `Name` at `[36, 550, 136, 600]`. Check for
two HTML rows with two data cells each. Markdown should read

```md
| Name | Price |
| --- | --- |
| Apple | 3 |
```

Repeat with the [borderless fixture](../../../test/table.test.ts).
Compare text and row and column indices. The inferred edges can
differ from drawn borders. On a mixed page the untagged detector
should return each ruled and borderless grid once. A paragraph alone
should yield `[]`. Test spans and [nested HTML](../../../test/tablemodel.test.ts)
separately because Markdown expands a span and moves child tables.

### Compare a tagged directory with its drawing

Pass `buildTaggedTablePdf()` from the [directory fixture](../../../test/helpers/build-tagged-table-pdf.ts)
to [readDirectory](../../../README.md#read-a-tagged-table). Compare the
first page twice. Both readings give four rows and three columns.

| Evidence | Default tagged reading (`k33`) | `structure: 'off'` |
|---|---|---|
| Cells in row order | 2, 3, 3, 2 | 3, 3, 3, 3 |
| First row | `Name` at column 0 and `Info` across columns 1 and 2 | `Name`, `Info` and an empty cell |
| Final row | `40` at column 1 and `SF` at 2, with `Bob` spanning from above | An empty first cell followed by `40` and `SF` |
| Export | `Employee directory` caption, `thead` then `tbody`, `Alice` with `headers="h1"` | No caption, section labels or header IDs |

Inspect `Name` for `id === 'h1'` and `scope === 'Column'`. HTML maps
`Column` to `col` and `Row` to `row`. A PDF scope of `Both` has no single
HTML equivalent and the writer omits the attribute. [Check both header
IDs and references](2026-12-19-semantic-figures-and-tables.md#check-html-header-associations)
with quotes and ampersands (`tqw`). Check `NYC` against
its explicit layout box `[250, 312, 285, 328]`. Where that box is absent,
[the reader](../../../src/tablestruct.ts) uses content bounds for a
single-page cell. These can be much smaller than the printed borders.

To test selection, add a second table to the directory page before saving.
Call `createTable({ border: { width: 1, color: [0, 0, 0] } })` and add
rows `['A', 'B']` and `['C', 'D']` with `{ minHeight: 30 }` each.
Use `page.AddTable(grid, 50, 175, { width: 200, bottomMargin: 0 })`.
Reopen the saved PDF. The default call returns only the directory.
The geometry pass returns both grids. With just
`{ region: [48, 110, 252, 180] }` the directory centre falls outside the
region, so the default call falls back to geometry and finds the 2 × 2 grid.

### Tagged selection and hidden cells

Open [the employee directory](../../../test/helpers/build-tagged-table-pdf.ts)
and call `page.GetTables({ region: [166.5, 307.5, 168.5, 309.5] })`.
The outer bounds are `[50, 265, 285, 352]`. The selection contains their
centre, so the result includes all four rows and three columns. The
first heading row exports as `Name`, `Info`, `Info` in Markdown. HTML
retains the two-column span. See [the header cases](../../../test/table-markdown.test.ts)
for a body with no heading and for several heading rows.

For `wrh5`, put the entire marked-content sequence for MCID 2 (`Alice`)
inside `/OC /Draft BDC … EMC`. Register `Draft` in the page resource
dictionary's `/Properties` with the reference from
`doc.OptionalContent.AddLayer('Draft', { visible: false })`. Save and
reopen. Confirm that only `GetText({ includeHidden: true })` finds Alice
when compared with the default text read. The page and document table
methods gave the same first body cell in each case.

| Options | First body cell | Heading above the last two columns |
|---|---|---|
| Default | Empty | `Info` spans both columns |
| `{ includeHidden: true }` | Empty | `Info` spans both columns |
| `{ structure: 'off', includeHidden: true }` | `Alice` | `Info` in column 2, empty column 3 |

The [tagged reader](../../../src/tablestruct.ts) uses the visible glyphs
from [the structure walk](../../../src/struct.ts). The geometry pass can
recover hidden text but loses the declared span.

## Ruled grids

Compare a blank rectangle, a labelled card and the same frame with one
divider. Only the last supplies a ruled grid. A tagged single cell can
still appear with the default extraction policy. See the [detector,
tagging and export checks](2026-12-19-semantic-figures-and-tables.md#ruled-cards-and-tables)
for `b96c`. [Draw a frame around the heading and both body rows](2026-12-19-semantic-figures-and-tables.md#aligned-text-inside-a-card)
in the next example. The outline should leave the column count and
heading span unchanged.

## Borderless grids

Run [the borderless heading example](../../../README.md#detect-a-borderless-table)
with `structure: 'off'` so tags cannot supply the answer. The two body
rows establish two columns. The single heading fragment should span both.

- `c3t7.3` confirmed the existing [whitespace detector](../../../src/tablestream.ts).
  Check aligned baselines and recurring gaps on a page without ruling lines.
- `c3t7.5` derives reference cuts from rows with the most common **fragment**
  count, favouring the larger count in a tie. The full grid must have
  the same number of columns. A row outside the reference group with
  exactly one fragment can span a cut if it starts to the left and
  extends past it by more than 20% of the next reference column's width.
  The detector keeps `rowSpan: 1` and flattens subgrids. Compare the
  [whitespace cases](../../../test/tablestream.test.ts) with
  [nested ruled tables](../../../test/table-nested.test.ts).

Save and reopen after changing only the heading. Keep the Q1 and Q2
columns at x = 20 and 120 and use 10 pt Helvetica throughout.

| Heading | Result with `structure: 'off'` |
|---|---|
| `Q` | One grid. HTML has a second, empty cell. The first Markdown row ends with an empty field. |
| `Quarterly results` | One grid. HTML has one cell with `colspan="2"` and Markdown repeats the label across both columns. |
| `Quarterly results for FY26` | No grid. The heading covers the gap used for detection. |

The reference cuts can open a separator only after a grid passes
detection. They cannot restore a gap lost in the all-row pass.

### Separate ruled grids

For `fwc`, run the [ruled example](../../../README.md#separate-ruled-grids-on-one-page)
on fresh pages. The first grid always spans x = 30–110 and y = 170–250.
Vary the lower-left corner of the second grid and reopen the saved PDF.
Force `structure: 'off'` so the comparison uses the drawn rules.

| Second origin | Whole-page result | First-row check |
|---|---|---|
| (170, 170) | Two 2 × 2 tables | L1, L2 then R1, R2 |
| (30, 40) | Two 2 × 2 tables | Upper grid first |
| (112, 170) | One 2 × 4 table | Adjacent edges within the 2 pt tolerance |
| (113, 170) | Two 2 × 2 tables | Left grid first |
| (170, 171) | Two 2 × 2 tables | Higher right grid first |
| (170, 169) | One 2 × 5 table (`1n8h`) | Empty column between L2 and R1 |
| (31, 40) | One 5 × 2 table (`1n8h`) | Empty row between grids |

[`clusterRules`](../../../src/table.ts) sorts by line position, then
by span start. At identical positions the gaps stay intact. With a
small position offset, the right or upper span can arrive first.
The one-sided overlap check then joins distant spans. For (170, 169)
the [two regions in the example](../../../README.md#separate-ruled-grids-on-one-page)
each recover one 2 × 2 table.

After clustering, `partitionRules` joins horizontal and vertical rules
at crossings, allowing 2 pt at the ends. `buildTables` groups contained
components with their enclosing grid before testing for nesting.
In [the stacked fixture](../../../test/table.test.ts), check for exactly
two outer tables. The bottom-right cell of the lower one has empty text
and a child containing w, x, y and z. See [nested ruled grids](#nested-ruled-grids)
for the separate case of two grids inside a single parent cell.

```sh
npm test -- test/table.test.ts test/table-nested.test.ts test/tablestream.test.ts
```

### Multiple tables on one page

For `ajj`, run the [side-by-side example](../../../README.md#read-several-tables-on-one-page)
and the [segmentation tests](../../../test/table.test.ts). Force geometry
with `structure: 'off'` when comparing a page that also has table tags.

| Layout | Expected outer tables in order |
|---|---|
| Stacked blocks, baselines 300, 280, 260 and 200, 180, 160 | Two 3 × 2 grids headed `Name, Age` then `Item, Qty`. |
| Same three baselines, columns at 50, 110 and 300, 360 | Two 3 × 2 grids headed `Item, Qty` then `Name, Age`. |
| One block with successive baseline distances of 20, 20 and 26 pt | One four-row table. |
| Ruled grid above aligned text | One ruled grid headed `X, Y`, then one borderless grid headed `Name, Age`. Prose in place of the lower grid leaves one result. |

[The geometry pass](../../../src/table.ts) excludes fragment centres
inside accepted ruled grids before [segmenting the rest](../../../src/tablestream.ts).
Measure gaps between fragment bounds. Baseline distances include the
height of the text. A full-width gap of at least twice the median font
size or a full-height gap of at least 2.5 times that size qualifies for
testing. Try the larger ratio to its threshold first. Accept a split
when the recursive results total at least two tables. Otherwise try
the other axis, then the whole block.

```sh
npm test -- test/table.test.ts test/tablestream.test.ts
```

#### Compare narrow and wide gaps

Run the [regional example](../../../README.md#separate-nearby-tables-by-region)
on fresh pages. Use the same three rows of 10 pt text. Compare the
results before and after a full save. In each case the end of `Qty`
is at x = 125.56 pt.

| Column starts in points | Gap after Qty | Whole page with `structure: 'off'` |
|---|---|---|
| 50, 110, 300, 360 | 174.44 pt | Two 3 × 2 tables |
| 50, 110, 160, 220 | 34.44 pt | One 3 × 4 table |
| 50, 110, 150, 210 | 24.44 pt | One 3 × 4 table |

The middle case clears the 25 pt threshold. The gap after `Item` is
larger at 40.55 pt, so [the split search](../../../src/tablestream.ts)
tries that gap on the x axis. It leaves one column on the left and
one qualifying grid on the right. The search considers only the
largest gap per axis at each step. The final case also falls below
the threshold between the two intended grids.

On either close layout, split the selection at x = 135 pt. Check that
the left result begins with `Item, Qty` and the right with `Name, Age`.
Each should contain exactly three rows. This checks which text reached
each detector even when the page-wide result also has four columns.

## Nested table ownership

Use [the tagged fixture](../../../test/helpers/build-nested-table-pdf.ts)
for `84u`. Call `inspectGrid(doc.Pages[0].GetTables()[0])` from
[the recursive example](../../../README.md#walk-nested-tables).
Expect one outer table and nine cell records across three levels.

| Depth | Grid | Cell contents in row order |
|---|---|---|
| 0 | 2 × 2 | A, B, C, then an empty cell holding the next grid |
| 1 | 2 × 2 | D, E, an empty cell holding the last grid, then F |
| 2 | 1 × 1 | G |

Check that `G` occurs once. HTML should put the two child tables
inside their respective cells. Markdown should yield three separate
pipe tables with the container positions blank. Compare [tagged extraction](../../../test/table-tagged.test.ts)
with [ruled examples](../../../test/table-nested.test.ts) and
[Markdown serialization](../../../test/table-markdown.test.ts).

The record for `G` has `parents` equal to
`[{ row: 1, col: 1, child: 0 }, { row: 1, col: 0, child: 0 }]`.
The outer container and its child grid both have bounds
`[160, 250, 248.004, 292]`. Empty container text does not imply
an empty rectangle.

### Two child grids in one cell

Use two sibling tables with identical dimensions to test the child
index in [`inspectGrid`](../../../README.md#walk-nested-tables).
An intervening `Div` checks that the reader looks through wrappers.

```ts
import { Document, PageFormat } from '@asposefoss/pdf';

export function siblingTables(label: boolean) {
  const doc = Document.New(PageFormat.Letter);
  try {
    const page = doc.Pages[0];
    const cell = doc.CreateStructTree().Append('Table').Append('TR').Append('TD');
    if (label) page.AddText('Totals', 40, 740, { tag: cell });
    for (const [i, text] of ['West', 'East'].entries()) {
      const child = cell.Append('Div').Append('Table').Append('TR').Append('TD');
      page.AddText(text, 40, 710 - 25 * i, { tag: child });
    }
    return doc.Save();
  } finally {
    doc.Close();
  }
}
```

Reopen `siblingTables(true)`. The outer cell reads `Totals`. Its two
children both start at row 0, column 0. The record for `West` has
`parents[0].child === 0` and `East` has 1. HTML places both grids
inside the same cell. Markdown yields three tables in that order.

With `siblingTables(false)`, only the inner cells identify the page.
The page and structure tree both read `West` and `East`, but page
and document extraction returned no tables. The page's HTML fragment
and Markdown were empty (`g8b6`). Compare [paragraph and span owners](2026-12-19-semantic-figures-and-tables.md#check-where-the-page-is-recorded).

### Nested ruled grids

For `e2o`, run `npm test -- test/table-nested.test.ts test/table-markdown.test.ts`.
Use `GetTables({ structure: 'off' })` on the [ruled fixtures](../../../test/table-nested.test.ts)
and [inspect the containing cell](../../../README.md#identify-a-nested-ruled-table).
Each stream returns one outer grid. Check the original cell coordinates
before comparing HTML and Markdown.

| Stream | Expected ownership |
|---|---|
| `insetStream` | A, B and C remain outside the inner frame. The lower-right cell has empty text and one child with rows w x and y z. |
| `sharedStream` | The same outer layout. The child rows p q and r s occupy the full cell. Its area is smaller than the outer **table**. |
| `deepStream` | Follow the lower-right cell twice. The innermost rows read 1 2 and 3 4. Markdown has three blocks. |
| `spanStream` | The divider below Header gives the header a column span of two. No cell has a child. |

The [detector](../../../src/table.ts) tries rules inside a cell before
borrowing the cell edges. Check the full-width header and adjacent-column
cases [side by side](../specs/2026-07-02-geometry-nested-table-extraction-design.md#shared-borders-below-a-spanning-header).
The bounds tests also cover one-point drift. A candidate indistinguishable
from the enclosing table within the two-unit tolerance stops recursion.

### Two inset grids in one cell

Compare [tagged siblings](#two-child-grids-in-one-cell) with this
untagged example (`g22i`). Use the [table fixture helpers](../../../test/helpers/build-table-pdf.ts)
and `Document` from the package.

```ts
import { Document } from './src/index.js';
import { buildTablePdf, hline, text, vline } from './test/helpers/build-table-pdf.js';

function grid(x: number, y: number, w: number, h: number) {
  return [0, 0.5, 1].map(t =>
    hline(x, x + w, y + t * h) + vline(x + t * w, y, y + h)
  ).join('');
}
const stream = grid(50, 50, 200, 200) + text(155, 132, 'Totals')
  + grid(155, 60, 35, 60) + text(158, 100, 'a')
  + grid(210, 60, 35, 60) + text(215, 100, 'b');
const doc = Document.Open(buildTablePdf(stream));
const [page] = doc.Pages;
const [outer] = page.GetTables({ structure: 'off' });
console.log(outer.toMarkdown());
doc.Close();
```

The parent retains `Totals`. Its single 2 × 5 child has `a` and `b`
in columns 0 and 3. The gap became a cell spanning both rows. Repeat
with `region: [155, 60, 190, 120]` and `region: [210, 60, 245, 120]`
in separate calls. Each returns one 2 × 2 grid with its own label
in column 0. These separate reads lose the parent relationship.

## Cross-page tables

For `7ac`, compare [the two extraction routes](../../../README.md#read-a-table-across-pages)
on the same bytes. Keep the two page arrays separate when calling
`stitchTables`. The [ruled example](../../../test/table.test.ts) has
boundaries at x = 50, 100 and 150 on both pages. Both slices start with
`Name` and `Qty`. Expect three rows after joining, with Apple before Pear,
and two rows in each unjoined slice.

```sh
npm test -- test/table-stitch.test.ts test/tablemodel.test.ts test/table.test.ts test/autotag-tables.test.ts
```

- In [the geometry cases](../../../test/table-stitch.test.ts), compare a
  three-page chain with the same input separated by an empty page. Check
  that a partial header match keeps the whole row. To test the inclusive
  tolerance, shift every x coordinate by 3 points between pages and repeat
  with 4. Only the first pair should join.
- In the [tagged continuation](../../../test/autotag-tables.test.ts),
  reopen after `AutoTag`. Expect one table with four rows and page indices
  `[0, 1]`. Its `quad` is the first span's rectangle. The Books cell
  remains on the second page with its lower y coordinate above 220.
  `stitch: false` returns row counts `[3, 1]`. Adding `structure: 'off'`
  gives `[3, 2]` because the reprinted heading is a visible artifact.

### Compare three-page grids

Draw a separate untagged table on each of three Letter pages. Use a
0.5-point border, a width of 240 and a top of 720. On page index `i`,
add `['Item', 'Units']` followed by `['Item ' + i, String(2 + i)]`.
Save, reopen and compare the results of `doc.GetTables()`.

| Left edges in points | Row counts | First column in reading order |
|---|---|---|
| 72, 75, 78 | `[4]` | Item, Item 0, Item 1, Item 2 |
| 72, 76, 80 | `[2, 2, 2]` | Each item follows its own heading |

The [stitcher](../../../src/tablestitch.ts) compares boundaries to the
last slice in the chain, so a net shift of 6 points can still work.
It compares the heading to the **first** slice. In the joined case
expect `pageSpans` indices `[0, 1, 2]`. With `stitch: false`, both
layouts give three 2-row tables without spans across pages.

### Check an empty tagged row

Draw a 240-point ruled table at (72, 720) on Letter with `tagged: true`.
Use three 24-point rows with values `['Item', 'Units']`, `['', '']` and
`['Maps', '12']`. Reopen a copy with just that page and another with
a blank second page. In both, count three `TR` children and three rows
from both `Pages[0].GetTables()` and `doc.GetTables({ structure: 'off' })`.

In the two-page copy, `doc.GetTables()` returns only two rows (`vnyu`).
The empty row and its cells have no page reference for
[`taggedTableSlices`](../../../src/tablestruct.ts) to follow. Put text in
the middle row and repeat. Both documents now yield three rows.

## Rotated grids

For `kprh.6`, use the [saved grid coordinates](2026-12-19-semantic-figures-and-tables.md#compare-three-replacements)
after measuring the frame. Check marks in the unused corners as well as
the replacement cells.

For `5ct`, run [`firstCellCorners`](../../../README.md#map-a-rotated-table-to-the-page)
with the two-by-two ruled grid from [the table tests](../../../test/table.test.ts).
[The fixture builder](../../../test/helpers/build-table-pdf.ts) wraps
the grid with `rotate(90, 100, 100, ruledInner)`. Expect rows
`[['X', 'Y'], ['p', 'q']]` and `table.angle` close to `Math.PI / 2`.

The upright grid is `[100, -100, 200, -20]`. For X the upright
rectangle is `[100, -60, 150, -20]`. Rotating all four corners gives
`[60, 100]`, `[60, 150]`, `[20, 150]` and `[20, 100]` in perimeter
order, allowing for floating-point rounding. Negative values in the
upright frame are expected. Compare the 5° ruled case and the 10°
and 90° borderless cases. Also check an upright control with angle zero.

Pass `[19, 99, 101, 201]` as the second argument to `firstCellCorners`.
The same four points should come back. Passing the upright bounds as
the region returns an empty list. A selection that excludes outer rule
midpoints can still detect the text as a borderless grid. Check the
returned rectangle along with the cell text.

Two additional geometry cases were reproduced on 2026-12-25.

- **Child angles (`8ump`).** Wrap `insetStream` from the
  [nested fixtures](../../../test/table-nested.test.ts) in
  `rotate(90, 300, 0, insetStream)`. The bottom-right cell contains the
  grid with rows `[['w', 'x'], ['y', 'z']]`. Its upright bounds are
  `[170, -230, 230, -170]`. The child reports zero radians. Using the
  outer angle π/2 maps the lower-left corner to `[230, 170]`.
- **Near-horizontal text (`2h24`).** Keep the ruled grid horizontal at
  `(100, 100)`. Leave the second row blank. Rotate X by +0.6° and Y by
  −0.6° about their own text origins. The angle estimate favours the
  positive tilt and the table disappears. With both labels horizontal
  the result includes the empty row. With all four labels present, an
  alternating tilt can yield the same text with a smaller bounding box.

[Orientation tests](../../../test/tableorient.test.ts) isolate text and
rule voting. [Border checks](../../../test/table-borders.test.ts) verify
that the rotated result omits inferred ink. Use individual page
detections to inspect orientation before joining slices.

```sh
npm test -- test/tableorient.test.ts test/table.test.ts test/table-borders.test.ts test/table-stitch.test.ts test/detected-table-edits.test.ts
```

### Check a letter near the grid edge

In the [90° grid](#rotated-grids), replace `text(55, 60, 'Y')` with
`text(96, 60, 'i')`. Keep `rotate(90, 100, 100, ruledInner)`. Save
and reopen with `page.Rotate` set to 0, then repeat with 90. Both
display settings gave the same angle (π/2) and upright grid bounds.
Read the cells with `page.GetTables({ structure: 'off', region })`.

| Page-space `region` | First row | Second row |
|---|---|---|
| Omitted | `['X', 'i']` | `['p', 'q']` |
| `[20, 100, 100, 200]` | `['X', '']` | `['p', 'q']` |
| `[19, 99, 101, 201]` | `['X', 'i']` | `['p', 'q']` |

The 10 pt Helvetica `i` advances from y = 196 to 198.22. Its centre
falls inside the tight region. [The region filter](../../../src/table.ts)
uses the midpoint of `GlyphEvent.quad` before transforming the pen span.
It tests y = 201, half a font size above the origin (`z9z7`). Compare
with unrestricted extraction before concluding that a cell is empty.

## Focused tests

Run from the repository root.

```sh
npm test -- test/table.test.ts test/tablemodel.test.ts test/tablestream.test.ts test/table-nested.test.ts
npm test -- test/table-tagged.test.ts test/table-markdown.test.ts test/paths.test.ts test/pathedit.test.ts
npm test -- test/text-script.test.ts test/search-region.test.ts test/annot-search test/richtext.test.ts test/tablestream.test.ts test/table-nested.test.ts test/struct-text-script.test.ts test/docx-script.test.ts test/export-emphasis.test.ts test/docmodel-style.test.ts test/struct-mark-content.test.ts test/autotag.test.ts test/readme-api.test.ts
```
