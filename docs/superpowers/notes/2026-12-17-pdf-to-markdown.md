# PDF to Markdown verification

Epic `no93` reconstructs editable Markdown from a PDF. See the
[export examples](../../../README.md#export-pdf-to-markdown) for the public
API and [Markdown authoring](2026-12-17-markdown-authoring.md) for the
reverse direction. The original designs predate several additions,
including [figure crops](2026-12-19-reflow-figures.md) and asynchronous export.
For a [layered plot](2026-12-19-reflow-figures.md#check-a-line-chart-on-a-layer),
count the external PNGs and the caption separately. After a [horizontal cut](2026-12-19-page-layout-and-output.md#check-editable-text-after-a-cut)
the caption can repeat even when there is only one image (`tctk`).
For [tagged plots](2026-12-19-reflow-figures.md#compare-declared-and-measured-bounds),
check that the Markdown link resolves to the same bytes as the HTML
and Word assets. [Check captions without a crop](2026-12-19-reflow-figures.md#check-figures-without-painted-paths)
against the visible source text.

| Issue | Implementation and design | What to check |
|---|---|---|
| `no93.1` | [Document model](../specs/2026-08-13-pdf-to-markdown-export-design.md) · [Plan](../plans/2026-08-13-pdf-to-markdown-export.md) | [Page filtering, headings and figures](../../../test/markdown-export.test.ts). Compare an empty page with a populated one. |
| `no93.2` | [Lists, code and quotes](../specs/2026-08-13-markdown-lists-code-headings-design.md) · [Plan](../plans/2026-08-13-markdown-lists-code-headings.md) | [Round trips](../../../test/markdown-roundtrip.test.ts). Check the first ordinal, nested indentation, task state and code containing backticks. |
| `no93.3` | [Table model](../../../src/tablemodel.ts) and [cell escaping](../../../src/mdescape.ts) | [Pipe tables](../../../test/table-markdown.test.ts). Test an explicit header, unknown header status and a declared body without a header. |
| `no93.4` | [Structure order](../../../src/struct.ts) and [link resolution](../../../src/docmodel.ts) | [URI, GoTo and rectangle tests](../../../test/link-export.test.ts). Check the words before and after the link as well as the destination. |
| `no93.5` | [Asset collector](../../../src/mdexport.ts), [image encoding](../../../src/imagehref.ts) and [file helper](../../../src/node.ts) | [Deduplication](../../../test/markdown-assets.test.ts) and [written paths](../../../test/markdown-file.test.ts). Compare the bytes and count references separately. |
| `no93.6` | [Line classification](../../../src/docinfer.ts) in [block reconstruction](../../../src/docmodel.ts) | [Markers, indentation and ambiguous phrases](../../../test/docinfer.test.ts). Include a numeric sentence and a continuation aligned with an item's body. |

## Run the regression tests

```sh
npm test -- test/markdown-export.test.ts test/markdown-roundtrip.test.ts test/markdown-escape.test.ts test/markdown-assets.test.ts test/markdown-file.test.ts test/link-export.test.ts test/struct-nodes-order.test.ts test/table-markdown.test.ts test/table-markdown-hyphenation.test.ts test/docmodel.test.ts test/docinfer.test.ts test/export-emphasis.test.ts test/export-soft-hyphen.test.ts test/reflow-figure-crops.test.ts test/image-export-alpha.test.ts test/control-export.test.ts
```

## Reproduce the README examples

On 31 December 2026 the [export examples](../../../README.md#export-pdf-to-markdown)
ran on Node.js 24.16.0. Use the `duplicated()` setup in the
[asset tests](../../../test/markdown-assets.test.ts). It copies a page
with a caption and a 1×1 picture into a second page and saves and reopens
the result. The image streams are distinct objects.

1. Pass the PDF bytes to `exportReport`. The page string has an inline
   image. The document Markdown references `figures/img-1.png` twice.
   The returned array has one 69-byte PNG.
2. Save the input as `report.pdf` in a fresh directory. Run the file
   example. The paths list `export/report.md` first and the PNG second.
   Resolve the reference from the Markdown directory. Both the text and
   PNG bytes matched the in-memory export.
3. Repeat with inline images. `ToMarkdownAssets()` should return the same
   text as `ToMarkdown()` and no files. Both copies contain the data URI.
   Only external mode makes file sharing visible.

## Check image paths after parsing

Use `duplicated()` again. Call `ToMarkdownAssets({ images: 'external', imageDir })`
and [`saveMarkdownFile`](../../../README.md#export-pdf-to-markdown)
with the same options. Read the resulting Markdown back and check
`parseMarkdown(markdown, { gfm: true })`. The two caption paragraphs
are text in every case. The other paragraphs should contain images.

| `imageDir` | Asset path | Image nodes |
|---|---|---:|
| `'figures'` | `figures/img-1.png` | 2 |
| `''` | `img-1.png` | 2 |
| `'Review figures'` | `Review figures/img-1.png` | 0 |
| `'fig(1'` | `fig(1/img-1.png` | 0 |

All four runs wrote two files and returned the same PNG bytes.
The [image serializer](../../../src/mdexport.ts) inserts the relative
path directly into the destination. A space or unmatched parenthesis
leaves literal text (`kgub`). Use a simple directory name and compare
parsed destinations with the asset paths.

For `'figures'`, compare the async document result to the synchronous
result. A page call starts its own image numbering. Also compare
[the same PDF after an XMP edit](2026-12-31-xmp-data-model.md#edit-a-report-with-an-existing-packet).
A change to the catalog title leaves both captions and both image
references intact.

## Compare tagged and inferred blocks

Pass this source to [`compareMarkdown`](../../../README.md#compare-tagged-and-untagged-markdown)
with each tagging option. Check the returned text and the parsed
block types independently.

````md
# Notes

See [manual](https://example.org/manual) today.

3. three
4. four

```
a = 1
b = 2
```
````

Both outputs preserve the heading, the URI on `manual`, the first
ordinal 3 and the two code lines. Expect `heading`, `paragraph`,
`list` and `code_block`. For a local GoTo control, use the
[link tests](../../../test/link-export.test.ts). Check the same words
without a URI. Repeating the README bullet and task samples in
isolation gives paragraphs without the original markers on untagged
input. The [authoring guide](2026-12-17-markdown-authoring.md)
explains how to create a tagged input.

## Compare a table with its page export

Use the following source on its own with `compareMarkdown`.

```md
| Item | Cost |
| --- | --- |
| Tea | 5 |
```

Both PDFs return one intact pipe table through
`page.GetTables()[0].toMarkdown()`. The tagged PDF also exports that
table via the document and page Markdown APIs with no image.
On the untagged PDF the two asset exports instead show a 902 × 43 PNG
and a paragraph reading `Tea 5` (`tzou`). Appending `| Coffee | 8 |`
reproduces the split with two body paragraphs. The semantic HTML
output also lacks a table on these untagged inputs.

Inspect [figure detection](2026-12-19-reflow-figures.md) alongside
[table reconstruction](../../../src/docmodel.ts). An inferred crop
overlapping a grid can take precedence. Check that the generated PNG
contains the header and that the table can still be recovered directly.
Keep [cell escaping and span tests](../../../test/table-markdown.test.ts)
separate from this page-level check.

## Inspect reconstruction separately from serialization

Use the [multi-stream formula](2026-12-18-extraction-fidelity.md#styles-and-content-streams)
to check script detection before examining the Markdown tags.
[Change the drawing order](2026-12-18-extraction-fidelity.md#change-the-drawing-order-of-a-formula)
and compare the structured line with both exports. For adjacent words,
[test an inferred space](2026-12-18-extraction-fidelity.md#compare-word-gaps-across-streams)
before and after tagging.

- `reflowModelSteps` shares figure detection with semantic HTML and flow
  DOCX. For an inferred crop without an owning tag it can use geometry on
  that page even when the file has tags. Compare [plot labels and nearby
  captions](../../../test/reflow-figure-crops.test.ts). Check [mask
  transparency](../../../test/image-export-alpha.test.ts) in exported PNGs.
- Use actual text markers for untagged inference. Include a marker painted
  after its body at a lower x coordinate. The author's vector bullets
  and checkboxes supply no marker text. Test tagged lists independently.
  In a tagged paragraph, keep a nested link between its neighbouring
  text runs. [Structure order](../../../test/struct-nodes-order.test.ts)
  and the emitted link label catch different errors.
- Reparse the exported text with `parseMarkdown(text, { gfm: true })`.
  Compare literal punctuation in paragraphs and table cells. Check
  `<br/>`, flattened spans and separately emitted nested tables directly
  in the Markdown. The PDF cannot identify the original Markdown spelling.
- Test resource limits and [cancellation](../../../test/control-export.test.ts)
  separately from malformed input. The serializer can return accumulated
  blocks after damage. A successful call alone cannot establish completeness.
