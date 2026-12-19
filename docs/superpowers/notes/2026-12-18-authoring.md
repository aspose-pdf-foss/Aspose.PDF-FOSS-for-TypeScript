# PDF authoring verification

For [proof sheets, rotated labels and Standard-14 widths](2026-12-19-proof-sheets-and-text.md),
compare the saved page geometry with the original layout.

For opening actions, stored scripts and opt-in form calculations, see
[the script checks](2026-12-18-migration-and-scope.md#separate-storage-calculation-and-conversion).

Epic `lucg` covers four ways to author PDF content and behaviour. Start with
the linked README examples. Reopen each saved PDF with `Document.Open(bytes)`
before inspecting its structure, resources or catalog.

| Issue | Implementation | Regression tests |
|---|---|---|
| `lucg.1` | [Grid](../../../src/tablespan.ts), [page breaks](../../../src/tablerender.ts), [flow breaks](../../../src/flowtable.ts) and [cell attributes](../../../src/tabletag.ts) | [Grid cases](../../../test/tablespan.test.ts), [layout and tags](../../../test/table-rowspan.test.ts), [repeated headers](../../../test/table-authoring-tagged.test.ts) |
| `lucg.2` | [Tile geometry](../../../src/tiling.ts) and [drawing state](../../../src/graphics.ts) | [Matrices and validation](../../../test/tiling.test.ts), [pattern resources and painting](../../../test/tiling-pattern.test.ts) |
| `lucg.3` | [Template and placement](../../../src/template.ts) | [Form creation](../../../test/template.test.ts), [fit, opacity and tagging](../../../test/template-place.test.ts) |
| `lucg.4` | [Catalog actions](../../../src/docaction.ts) and [name trees](../../../src/nametree.ts) | [Opening behaviour](../../../test/docaction.test.ts), [named scripts](../../../test/docjs.test.ts), [tree updates](../../../test/nametree.test.ts) |

## Run locally

```sh
npm test -- test/readme-api.test.ts test/table-rowspan.test.ts test/tablespan.test.ts test/table-authoring-tagged.test.ts test/table-tagged.test.ts test/table-slice-identity.test.ts test/flow-table.test.ts test/flow-overtall.test.ts test/tiling.test.ts test/tiling-pattern.test.ts test/template.test.ts test/template-place.test.ts test/svg-embed.test.ts test/docaction.test.ts test/docjs.test.ts test/nametree.test.ts test/pdfaconvert.test.ts test/pdfxconvert.test.ts
```

## Table spans

In the [sales table](../../../README.md#span-table-rows-and-columns), inspect
the first `TR` in the saved structure tree. Region and Sales are column
headers. Region has `rowSpan` 2 and Sales has `colSpan` 2. Change Region to
`rowSpan: 4`. The repeated header ends after row two, so the recorded span
stays at two. A span reduced to one needs no attribute.

Test a break inside a group connected by overlapping spans. Both page and
flow layout move the break before the group. In a fresh 400-point flow
column, two rows of minimum height 240 joined by a span stay together and
overflow. Check the last row's position as well as the extracted text.
A tagged auto-paginated table has one `Table` with a `TR` for each reprinted
header. [Inferring structure from existing pages](2026-12-18-accessible-structure.md)
has separate rules for repeated headers.

## Tiling patterns

The [hatch and dots example](../../../README.md#fill-and-stroke-with-tiling-patterns)
uses one page `apply()`. Inspect `Pages[0].Resources` for two `Pattern`
entries. The coloured hatch supplies its own colour. The uncoloured dots
use the same pattern for a fill (`scn`) and stroke (`SCN`) with different
RGB operands. Compare the pattern references even if the resource names
change. Check that the uncoloured callback rejects a colour setter.

## Template placement

In the [badge example](../../../README.md#place-a-reusable-template) compare
the two pages' `XObject` references. Both point to the same form. Containing
160 × 40 inside `[40, 700, 200, 80]` gives `1.25 0 0 1.25 40 715 cm`.
The first placement has a `Figure` with alt text “Review copy”. The second
is an artifact at half opacity. Accessing `badge.page` after placement must
throw. Create a second template to test a different drawing.

## Reusing SVG artwork

Issue `4p2w` closed without adding an SVG-specific handle. Each
[direct import](../../../src/svgembed.ts) builds a form and reports
skipped and rasterized elements. The [repeated logo](../../../README.md#reuse-an-svg-on-several-pages)
imports the SVG on a template page before either placement.

1. Save without optimization and inspect each destination page's
   `/Resources /XObject`. Both placements must refer to the same indirect
   form. Matching resource names alone cannot prove sharing.
2. Follow that form's resources to the SVG form. The simple example has
   **two** Form XObjects in total, one wrapper and one SVG. A template
   containing plain text alone can have just one. More complex SVGs can
   introduce additional forms.
3. Render both Letter pages at the same scale. In this example the
   images should match. Try a second size with `fit: 'contain'` and check
   the proportions. Place tags or artifact flags on the destination page.
4. Compare with two direct calls to `AddSVGObject`. On 2026-12-19 the
   simple logo imported directly on two pages yielded different form
   references before `Optimize({ dedup: true })` and the same reference
   afterwards. Deduplication cannot avoid the two parses.

See [template placement tests](../../../test/template-place.test.ts),
[SVG import tests](../../../test/svg-embed.test.ts) and the [showcase wordmark](../../../examples/feature-showcase/furniture.ts).
For gradient lettering, check [the rendered text](2026-12-18-page-rendering.md#pattern-fills-on-text)
as well as the import report.

## Catalog actions

The [opening example](../../../README.md#set-document-open-behaviour-and-document-level-javascript)
first reports `dest`. A GoTo action targeting the same page reopens as
`action`. Replacing `init` leaves one script, `var total = 10;`. Removing
the opening action leaves the named script available. Removing `init`
twice returns `true` then `false`.

For each conversion below, start with a fresh one-page document. Call
`SetOpenAction({ type: 'javascript', script: 'var x = 1;' })` and
`SetJavaScript('hello', 'var y = 2;')`. Convert with default options,
save and reopen. Read both getters. Viewer execution is unnecessary.

| Conversion | `GetOpenAction()` | `GetJavaScripts()` |
|---|---|---|
| `ConvertToPdfA('1b')` | `undefined` | Empty |
| `ConvertToPdfA('4')` | JavaScript action | `hello` retained |
| `ConvertToPdfX('4')` | `undefined` | `hello` retained |

For the font used in a drawing, see [font sourcing verification](2026-12-18-font-sourcing.md).
