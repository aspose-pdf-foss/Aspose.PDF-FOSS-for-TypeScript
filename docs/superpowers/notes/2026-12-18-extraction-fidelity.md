# Extraction fidelity verification

Epic `c3t7` covers positioned text, annotation search, table inference
and preservation of character styles in exports. Inspect the extracted
values before comparing formats. A missing glyph, a misplaced tag and a
serializer that drops a style can look identical in the final document.

If a saved label looks wider than expected, [compare advances](2026-12-19-proof-sheets-and-text.md#standard-14-advance-widths)
before changing the grouping of words. If a detected table disappears
from semantic HTML, [check the cells' page references](2026-12-19-semantic-figures-and-tables.md#tagged-tables-without-a-page-reference).

## Search boundaries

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

For a failure confined to one output, compare [semantic HTML](../../../src/htmlsemantic.ts),
[Markdown escaping](../../../src/mdescape.ts) and the [structure checks](2026-12-18-accessible-structure.md#check-ownership-and-order).

## Ruled grids

Compare a blank rectangle, a labelled card and the same frame with one
divider. Only the last supplies a ruled grid. A tagged single cell can
still appear with the default extraction policy. See the [detector,
tagging and export checks](2026-12-19-semantic-figures-and-tables.md#ruled-cards-and-tables)
for `b96c`. With a frame around aligned text, also check the whitespace
detector below.

## Borderless grids

Run [the borderless heading example](../../../README.md#detect-a-borderless-table)
with `structure: 'off'` so tags cannot supply the answer. The two body
rows establish two columns. The single heading fragment should span both.

- `c3t7.3` confirmed the existing [whitespace detector](../../../src/tablestream.ts).
  Check aligned baselines and recurring gaps on a page without ruling lines.
- `c3t7.5` uses rows with the most common column count to establish reference
  boundaries. A fragment reaching far enough across a boundary can have
  `colSpan: 2`. A short label should remain in one column. The detector
  keeps `rowSpan: 1` and flattens subgrids. Compare the [whitespace cases](../../../test/tablestream.test.ts)
  with [nested ruled tables](../../../test/table-nested.test.ts).

## Focused tests

Run from the repository root.

```sh
npm test -- test/text-script.test.ts test/search-region.test.ts test/annot-search test/richtext.test.ts test/tablestream.test.ts test/table-nested.test.ts test/struct-text-script.test.ts test/docx-script.test.ts test/export-emphasis.test.ts test/docmodel-style.test.ts test/struct-mark-content.test.ts test/autotag.test.ts test/readme-api.test.ts
```
