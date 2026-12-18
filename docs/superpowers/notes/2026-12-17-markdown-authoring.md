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

On 17 December 2026, the recovery and Markdown commands together with
`test/readme-api.test.ts` and `test/package-metadata.test.ts` passed
1,118 tests in 32 files on Node.js 24.16.0.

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
