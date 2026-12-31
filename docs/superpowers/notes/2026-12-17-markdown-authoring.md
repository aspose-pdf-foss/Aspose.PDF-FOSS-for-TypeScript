# Markdown authoring verification

Epic `gl6o` takes Markdown into PDF. Start with the [authoring examples](../../../README.md#render-markdown-to-pdf)
and [parser reference](../../../README.md#markdown). The parser, page layout
and tagged output have different tests. For the reverse direction see
[PDF to Markdown verification](2026-12-17-pdf-to-markdown.md).

| Issue | Design and plan | Regression coverage |
|---|---|---|
| `gl6o.1` | [CommonMark](../specs/2026-08-11-commonmark-parser-design.md) · [Plan](../plans/2026-08-11-commonmark-parser.md) | [Spec examples](../../../test/commonmark-spec.test.ts), [tree shape](../../../test/markdown-ast.test.ts) and [deep inputs](../../../test/markdown-pathological.test.ts) |
| `gl6o.2` | [GitHub extensions](../specs/2026-08-12-gfm-extensions-design.md) · [Plan](../plans/2026-08-12-gfm-extensions.md) | [Extension examples](../../../test/gfm-spec.test.ts) and [task, table and link nodes](../../../test/gfm-ast.test.ts) |
| `gl6o.3.1` | [Rich text](../specs/2026-08-12-rich-text-runs-design.md) · [Plan](../plans/2026-08-12-rich-text-runs.md) | [Layout](../../../test/layout-runs.test.ts) and [rich runs](../../../test/rich-runs.test.ts) |
| `gl6o.3.2` | [Block mapping](../specs/2026-08-12-markdown-flow-blocks-design.md) · [Plan](../plans/2026-08-12-markdown-flow-blocks.md) | [Inline mapping](../../../test/markdown-runs.test.ts), [blocks](../../../test/markdown-flow.test.ts) and [three entry points](../../../test/markdown-render.test.ts) |
| `gl6o.3.3` | [Tables and links](../specs/2026-08-13-markdown-tables-links-design.md) · [Plan](../plans/2026-08-13-markdown-tables-links.md) | [Repeating headers and cells](../../../test/markdown-tables.test.ts) and [link rectangles](../../../test/markdown-links.test.ts) |
| `gl6o.4` | [Tagged output](../specs/2026-08-13-tagged-markdown-pdfua-design.md) · [Plan](../plans/2026-08-13-tagged-markdown-pdfua.md) | [Tagged output before and after saving](../../../test/markdown-pdfua.test.ts) |

## Run the checks

```sh
npm test -- test/commonmark-spec.test.ts test/gfm-spec.test.ts test/gfm-footnotes-spec.test.ts test/markdown-ast.test.ts test/gfm-ast.test.ts test/rich-runs.test.ts test/layout-runs.test.ts test/markdown-runs.test.ts test/markdown-flow.test.ts test/markdown-render.test.ts test/markdown-tables.test.ts test/markdown-links.test.ts test/markdown-pdfua.test.ts test/markdown-squeeze.test.ts test/markdown-footnotes.test.ts test/markdown-style.test.ts test/markdown-pathological.test.ts test/flow-note-links.test.ts
```

For the combined `gl6o` and `gnr` check, include these files in the same run.
On 30 December 2026 the 27 files passed 1,054 tests on Node.js 24.16.0.

```sh
npm test -- test/sfnt.test.ts test/subset.test.ts test/fontembed.test.ts test/embedded-authoring.test.ts test/rich-run-features.test.ts test/cluster-font-fallback.test.ts test/text-undrawable-report.test.ts test/readme-api.test.ts test/package-metadata.test.ts
```

## Verify the parser independently

[parseMarkdown](../../../src/markdown.ts) parses blocks, resolves inlines
and then resolves footnotes in GFM mode. [The test renderer](../../../test/helpers/md-html.ts)
allows comparison with upstream HTML. Inspect the tree separately for
`tight`, `checked`, column alignment, resolved destinations and note indices.

- [CommonMark 0.31.2](../../../test/fixtures/commonmark/PROVENANCE.md)
  supplies 652 cases. The default run compares all of them. With `gfm: true`
  the expected differences are autolink examples 602, 606, 608, 611 and 612.
- [GitHub's suite](../../../test/fixtures/gfm/PROVENANCE.md) supplies 24
  extension examples out of 672. The remaining cases describe an older
  CommonMark version. The tag filter applies to HTML output only.
- [Footnotes](../../../test/fixtures/gfm-footnotes/PROVENANCE.md) came
  later. [Ten examples](../../../test/gfm-footnotes-spec.test.ts) cover
  the parser. [PDF tests](../../../test/markdown-footnotes.test.ts) check
  repeated citations, table cells, trailing notes and nested references.

### Compare the same input in both modes

Run the [parser example](../../../README.md#compare-commonmark-and-gfm-trees).
With GFM off, expect a paragraph, a list and a paragraph. With GFM on,
check that the first paragraph contains a strikethrough and a link to
`http://www.example.com`, the item has `checked: true` and the table's
first row has `header: true`. The flag belongs to the parse.

For a second control, parse the [Greek stock sheet](../../../README.md#check-unicode-in-tagged-markdown)
with defaults, then pass the tree to `doc.AddMarkdown` with `gfm: true`.
The saved text still contains pipe delimiters and `[x]`. The renderer
reports no skips because those are plain characters in the input tree.

## Compare font settings

Use the stock sheet with the [repository fonts](../../../fonts/SOURCES.md).
Inspect `skipped` before the example's guard, then save each variant for
comparison. Inspect the link annotation and extracted lines after reopening.

| Faces supplied | Observed result |
|---|---|
| None | Only `Café  and`, `Qty` and `12` remain. The validator reports no errors. |
| Liberation Sans Regular in `style.font` | The heading and inline π disappear. The body and table survive. Check `text` and `text:partial`. |
| Same handle for body, heading and code | One TrueType program, one link annotation, five lines and no skips. |
| `LoadFontFamily('Liberation Sans')` in body and heading, Liberation Mono Regular for code | Regular and bold Sans plus regular Mono. Unused italic faces contribute no programs. |

With one handle the saved lines are `Αθήνα`, `Café Δοκιμή and π`,
`Πόλη Qty`, `Αθήνα 12` and `Έτοιμο`. The [subset check](2026-12-23-text-authoring-and-font-subsets.md#compare-two-saves-of-liberation-sans)
follows the same accented character through the font program.

### Compare placement paths

1. Use the same parsed tree and A4 page format. On fresh documents,
   `AddMarkdown` and `AddMarkdownAsync` produced the same lines and one link.
   Register a fresh handle per document (`o5mm`).
2. For `NewFlow` use `tagged: true` and `lang: 'el'`. Add the tree with
   the three font settings and call `Render()`. Set the title and
   `DisplayDocTitle` on the document before saving.
3. For `page.AddMarkdown` use a `Sect` with `Lang = 'el'`. The first
   rectangle `[72, 700, 451, 40]` takes the heading, uses about 28.8 pt
   and returns three elements. Pass those to `placeElements` with
   `[72, 72, 451, 600]` and the same `structParent`. The remainder is
   empty. Set the same title and display preference as in the flow case.

All four paths gave the same five lines, one `Link`, one embedded program
and no `ValidatePdfUa()` errors. Check heading and cell text independently.
With only `style.heading.font` set to Liberation Sans Regular, a GFM table
with heading `Πόλη` and body `qty` retained only `qty` (`0ee3`).
[Header runs](../../../src/mdflow.ts) without a face override can take
the table font. Cover the header characters in the body font as well.

[Compare the reconstructed blocks](2026-12-17-pdf-to-markdown.md#compare-tagged-and-inferred-blocks)
after saving. Ordered markers survive both paths in this example.
Tags retain task state and nesting. Also check the [untagged table
header](2026-12-17-pdf-to-markdown.md#compare-a-table-with-its-page-export) separately from the visible PDF.

## Verify the saved PDF

For embedded emphasis, follow the [four-face example](2026-12-18-font-sourcing.md#check-the-selected-and-embedded-faces).
Check the names in `Fonts` after reopening. Extracted text alone cannot
show which style was used.

1. Run the README stock report. The parsed table produces one page, an
   empty `skipped` array and no `ValidatePdfUa()` errors after reopening.
   Inspect heading levels, table headers, link annotations and their
   structure references. A passing validator alone cannot establish
   that descriptions are meaningful or reading order is correct.
2. Omit `lang` and `title` on a fresh tagged document. Expect
   `NaturalLanguage` and `DocumentTitle` errors. For a page rectangle,
   set `Lang` on the caller's section and set title and display preference
   on the document. Check the [tagging tests](../../../test/markdown-pdfua.test.ts)
   for both paths.
3. Compare [mapping](../../../src/mdflow.ts) with [placement](../../../test/markdown-squeeze.test.ts).
   Try raw HTML, an unavailable image and a deeply nested quote separately.
   Check `skipped` immediately and collect `onSkipped` during `Flow.Render`.
   Verify [font coverage](../../../test/text-undrawable-report.test.ts)
   and note-body diagnostics as well.
4. Force a short rectangle. Pass the remainder to `placeElements` and check
   the final text for omissions and duplicates. For [note links](../../../test/flow-note-links.test.ts)
   spanning pages, use one flow so all destinations exist at finalization.
