# HTML to PDF verification

Epic `zch2` covers [HTML input](../../../README.md#render-html-to-pdf).
Keep a copy of the input bytes. Check the parsed tree, the diagnostics
and the reopened PDF separately. For the reverse direction, see
[HTML export](2026-12-18-html-export.md).

## Parsing and CSS

| Issue | What to check | Regression coverage |
|---|---|---|
| `zch2.1`, `zch2.1.1`, `zch2.1.2` | Character references, malformed input, implied elements and tree construction. Compare tokens first when the tree differs. | [Tokenizer](../../../test/html5lib-tokenizer.test.ts) and [tree construction](../../../test/wpt-tree.test.ts) |
| `zch2.1.3`, `zch2.1.3.1`–`zch2.1.3.3` | SVG and MathML namespaces, template contents held in a separate fragment, and context-sensitive fragment parsing. Only whole-document parsers are public. | [Tree builder](../../../src/htmltree.ts), [WPT loader](../../../test/wpt-tree-suite.test.ts) and [public API](../../../test/html-public-api.test.ts) |
| `zch2.8` | A byte order mark wins over an explicit recognised encoding. Otherwise a tentative UTF-8 parse can restart once for a meta declaration beyond byte 1024. Compare file input with `parseHtmlBytes`. | [Byte parsing](../../../test/html-parse-bytes.test.ts) and [file import](../../../test/html-file.test.ts) |
| `zch2.9` | Check `<?target data?>` as a `pi` node. The special `xml` and `xml-stylesheet` cases use comment recovery. | [Token](../../../test/htmltoken-pi.test.ts) and [tree tests](../../../test/htmltree-pi.test.ts) |
| `4h3p` | The parser leaves `<selectedcontent>` unpopulated by the selection. Static rendering collapses whitespace in the first selected option's text, falling back to the first option. | [Selection policy](../../../src/htmlreport.ts) and [render tests](../../../test/htmlreport-render.test.ts) |
| `zch2.2`, `zch2.2.1`–`zch2.2.3` | Start with component values, then check selector matching and specificity, origin, inheritance, shorthands and computed values. | [Syntax](../../../test/css-parsing-suite.test.ts), [selectors](../../../test/cssselect-suite.test.ts) and [cascade](../../../test/csscascade-suite.test.ts) |
| `zch2.2.4`–`zch2.2.7` | Exercise relational selectors, inherited language and direction, calculated lengths and custom property fallback. | [`:has()`](../../../test/cssselect-has.test.ts), [`:lang()` and `:dir()`](../../../test/cssselect-lang-dir.test.ts), [`calc()`](../../../test/csscalc.test.ts) and [`var()`](../../../test/cssvar.test.ts) |
| `zch2.3` | Compare used content widths and collapsed vertical margins under a known containing width. | [Box model](../../../test/cssbox-suite.test.ts) |

The [WPT suite](../../../test/fixtures/wpt/PROVENANCE.md) runs 1,918
of 1,936 cases. The exclusions cover 14 scripted cases and four selected
content cases. Processing instructions run in WPT. The older
[html5lib expectations](../../../test/fixtures/html5lib/PROVENANCE.md)
disagree on 38 tokenizer cases. Keep that exclusion specific to this
corpus. These counts describe the parser fixtures alone.

## Import and placement

For a form template, [fill an imported input](../../../README.md#fill-a-translated-html-control)
after the HTML layout pass. Check the widget rectangle, the local
text clip and the second page after a forced break. For static text,
[compare the embedded font across the same break](2026-12-12-html-print-fidelity.md#compare-a-stylesheet-face-across-pages).

[`htmlElements`](../../../src/htmlflow.ts) accepts a string or the
[parsed document](../../../README.md#html) and a width in points. Use a
percentage width or margin to check which containing width the importer
used. Line breaks alone depend on the space available during placement.

| Issue | What to check | Regression coverage |
|---|---|---|
| `zch2.4`, `zch2.5` | Compare document pagination, a two-column flow and a page rectangle. Only document import adopts the source title. Keep extra paragraph spacing at zero when checking collapsed margins. | [Box conversion](../../../test/cssflow.test.ts), [entry points](../../../test/htmlflow.test.ts) and [rendering](../../../test/html-render.test.ts) |
| `zch2.6` | Inspect table spans, image resources and links in the saved document. In the [page break example](../../../README.md#print-html-with-page-breaks-and-local-links) follow the link from page one to Appendix on page two. | [Tables](../../../test/csstable.test.ts) and [fragment links](../../../test/html-fragment-links.test.ts) |
| `zch2.10`, `zch2.15` | Check that lines narrow beside the float and recover below it. A tall splittable float can continue in the next column with its own exclusion area. | [CSS floats](../../../test/css-float.test.ts), [splitting](../../../test/flowfloat.test.ts) and [rectangles](../../../test/flowplace-floats.test.ts) |
| `zch2.11`, `zch2.12` | Compare a lone image, two images among words and inline SVG. Check the image on the text line, its dimensions, and the text after it. | [Line layout](../../../test/linebox.test.ts) and [SVG](../../../test/css-svg.test.ts) |
| `zch2.16` | On a fresh column, check image scaling and overflow of indivisible content separately. A fixed rectangle can instead return unplaced elements. | [Over-tall reports](../../../test/css-overtall-report.test.ts) and [pagination](../../../test/flow-overtall.test.ts) |

Run [`placeReport`](../../../README.md#continue-html-in-another-rectangle).
A forced break leaves space below First. Continue the returned elements
in the second rectangle and reopen the saved PDF. Expect First on page
one and Second on page two. Avoid retrying an unchanged remainder in a
rectangle too small for its first element.

## Diagnostics

Use [`convertHtml`](../../../README.md#convert-html-bytes-and-inspect-diagnostics)
with the Report sample and the default font. Inspect both result arrays.

- `zch2.7` separates unsupported CSS declarations from [rendering reports](../../../src/htmlreport.ts).
  Expect `unknown-property` for `unknown-flag` and a dropped `iframe`.
  Reports follow processing phases. An anonymous box can have `el: null`.
  See [report tests](../../../test/cssflow-report.test.ts).
- `zch2.13` and `zch2.14` cover [glyph loss](../../../src/textcoverage.ts).
  Expect degraded `text:При`, with alpha, omega and tail still readable.
  Repeat with a paragraph made entirely of missing characters. It should
  be dropped without a pagination loop. Compare with a [covering font](2026-12-18-font-sourcing.md).
  See [empty runs](../../../test/flow-draws-nothing.test.ts) and
  [coverage diagnostics](../../../test/text-undrawable-report.test.ts).
- For [`renderReport`](../../../README.md#mix-html-with-flow-content), pass
  `<p style="font-size:900px">W</p>`. Capture `overflow` via `onNotRendered`
  during `Render`. Document and page imports include placement reports in
  `skipped` already. Counting the callback again duplicates those records.

For stylesheet fonts, flex and grid breaks, transformed links and
the filing comparison, see [print fidelity](2026-12-12-html-print-fidelity.md).

## Focused tests

Run from the repository root.

```sh
npm test -- test/html5lib test/wpt-tree test/htmltoken test/htmltree test/html-parse-bytes.test.ts test/html-public-api.test.ts test/html-file.test.ts test/htmlflow.test.ts test/html-render.test.ts test/htmlreport test/css test/linebox.test.ts test/flow-draws-nothing.test.ts test/flow-overtall.test.ts test/flowfloat.test.ts test/flowplace-floats.test.ts test/textcoverage.test.ts test/text-undrawable-report.test.ts test/svgserialize.test.ts
```
