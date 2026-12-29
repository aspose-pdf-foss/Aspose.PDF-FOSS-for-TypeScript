# Vector figures in editable exports

Epic `6q7v` covers detection and export. Start with the
[two-bar example](../../../README.md#keep-plots-in-editable-exports).
The reopened source draws two filled rectangles with a label inside one
bar and a caption below. Semantic HTML embeds a PNG. Markdown external
mode returns one image and keeps `Sales by region` in the text. The
label `Peak` appears in the image only. Importing the flow DOCX and
reopening the resulting PDF gives one image.

## Run locally

```sh
npm test -- test/figure-regions.test.ts test/reflow-figure-crops.test.ts test/figure-content.test.ts test/docmodel-figure-size.test.ts test/export-bundle.test.ts
```

## Region detection

`6q7v.1` shipped in `74e5775a`. The [detector](../../../src/figureregions.ts)
returns internal bounds in unrotated PDF coordinates. Use the
[region tests](../../../test/figure-regions.test.ts) to check detection
independently of PNG encoding.

- A tagged figure uses its visible layout box on the owning page. When
  the owner is implicit, a single referenced page can identify it.
  Otherwise measure the figure's marked content per page. Clip the result
  to the CropBox. A structured page with no eligible figure stays empty.
- On a page without structure, the path walk skips hidden content and
  artifacts. Nearby painted marks can join across a gap of up to four
  units. A component needs multiple substantial fills or a qualifying
  trace, and a width and height of at least 12 units. Test a rotated
  Form, separated plots, a curve, a clipped path and a negative page
  with rules and a frame around prose.
- The untagged walk budgets 256 KiB per page. Charge decoded length plus
  one byte for each stream, including each repeated Form invocation.
  The search stops above 256 painted, non-artifact subpaths. Exceeding
  either budget discards all inferred plots on the page, including a
  plot found earlier. The
  document's resource limits apply independently.

### Vary the gap between two bars

In the [README example](../../../README.md#keep-plots-in-editable-exports),
change the second rectangle's x coordinate. The first ends at 97. Keep
the label at 101, the page unrotated and the bar heights unchanged.

| Second x | Gap | External Markdown PNG | Editable text after DOCX reimport |
|---:|---:|---|---|
| 99 | 2 | 104 × 110 pixels | `Sales by region` |
| 101 | 4 | 108 × 110 pixels | `Sales by region` |
| 102 | 5 | None | `Peak` and `Sales by region` |

Compare the embedded HTML image with the external PNG and count the
images after reopening the DOCX import. The first two cases have one
image each. The last has none. Each isolated rectangle supplies only
one fill. A baseline connecting both bars could join them into one
component again, so leave it out of this comparison.

### Check a line chart on a layer

Use the [gradient line chart](../../../README.md#export-a-line-chart-on-a-layer)
to check an untagged figure made from a single stroke. The bent line has
four points and a width of four units. Allow two units on each side for
the stroke. The resulting box is `[70, 598, 194, 662]`. The external
Markdown PNG measures 248 × 128 pixels. Decode it with the
[PNG helper](../../../test/helpers/decode-png.ts) and sample from the
top left. The RGB values at (44, 64) and (204, 64) were (244, 191, 202)
and (74, 38, 219). The left side blends more white into the stroke.
See the [mask checks](2026-12-18-authoring.md#gradient-strokes) for
the effect on the next path.

Repeat with `Trend` hidden and then removed on independent copies. Both
give zero PNGs. Only the hidden case retains the path and its
[page property](2026-12-19-layer-removal.md#check-unused-names-on-another-page).
In each case check for one editable `Weekly sales` in HTML, Markdown and
the reopened DOCX import. The caption sits outside both the layer and
the measured box.

For a negative control omit the last segment and keep the layer visible.
The three remaining points still make a bend, but the detector requires
at least four points for an open, straight-segment trace. A curve can
qualify separately. A gradient alone never establishes a plot.

To check scale, insert `transform(s, 0, 0, s, 0, 0)` after `save()`.
Divide each path coordinate and the line width by `s`. Leave
the gradient endpoints in page coordinates. At scales 0.5, 1, 2 and 4
the reopened page renders and Markdown PNGs matched byte for byte within
each rotation. At 90° the crop measures 128 × 248 pixels. Repeat with
both stops opaque to check the colour ramp independently of the mask.

## Crop ownership and size

`6q7v.2` reached main at `0aa17c93`. The [crop renderer](../../../src/figurecrops.ts)
checks for painted paths before rendering a tagged region. A text-only
figure can have a rectangle. Keep its text when no plot is rendered.
The [shared model](../../../src/docmodel.ts) filters covered label glyphs
only after a successful crop. A caption outside the bounds, neighboring
text on the same baseline and a bitmap outside the declared box can survive.

The [three-writer tests](../../../test/reflow-figure-crops.test.ts)
exercise the following cases.

| Input | Check after export |
|---|---|
| Tagged and inferred plots rotated 90° | The 52 by 55 point region displays at 55 by 52 points. Compare the same 110 by 104 pixel PNG in HTML, Markdown and the DOCX media part. |
| External Markdown and HTML assets | Resolve each returned path and compare bytes with the inline data. Confirm one caption and one body string, and compare the PNG with a label-free control. |
| Standalone Markdown reimport | The PNG resolution restores the displayed 55 by 52 point extent. DOCX stores the corresponding extent as 698500 by 660400 EMUs. |
| Tagged paragraph, table cell or figure spanning pages | Reopen the paragraph exports. Keep each cell's plot with its text and each split HTML entry with its own page's crop. |
| Inferred first page and tagged second page | Check the plot precedes the second page's words in all three outputs. |
| Cancellation during tag discovery | Abort at `figureTags` before rendering begins. The `figures` phase reports progress by page. |

For surrounding behavior see [semantic HTML figure sources](2026-12-19-semantic-figures-and-tables.md#tagged-figure-sources),
[Markdown assets](2026-12-17-pdf-to-markdown.md) and
[fixed HTML backdrops](2026-12-18-html-export.md#check-the-backdrops).
