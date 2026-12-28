# HTML print fidelity verification

See [HTML import verification](2026-12-18-html-import.md) for parsing,
placement and the distinction between CSS and rendering diagnostics.

Epic `f2jz` closed on 2026-12-12 with all 70 child issues complete. The last fix,
`f2jz.70`, landed on `main` as `10080bed`. Typecheck passed, and the full Vitest
run passed 29,156 tests with 17 skipped. [Parity roadmap](https://chatgpt.com/space/page_4c5f78062b0481919e8111a6a72b7e8b)

| Roadmap item | Verified behavior and evidence |
| --- | --- |
| C1 · Stylesheet fonts | Static `@font-face` selects an embeddable face before measuring HTML text. Data URLs, registered local faces and caller-supplied font bytes use the same import path. [Usage](../../../README.md#use-stylesheet-fonts-in-html-import) · [Font regressions](../../../test/html-font-face.test.ts) |
| C2 · Flex printing | Block and inline flex lay out along rows or columns, support baseline alignment, and can continue a tall row across print pages. Blocks that fit beside a float use its available channel. [Flex print comparisons](../../../test/cssflex-oracle.test.ts) |
| C3 · Grid printing | Numeric and named placement, repeat tracks, and subgrid work in supported grid layouts. Grid fragmentation preserves track geometry and checks whether each item can start on the current page. [Track and placement comparisons](../../../test/cssgrid-oracle.test.ts) · [Fragmentation comparisons](../../../test/cssgrid-fragmentation-oracle.test.ts) |
| C4 · Positioned descendants | Relative offsets and two-dimensional transforms apply to supported boxes and text. Continued painting and link hit areas use the same page-local transformation. [Transform regressions](../../../test/css-transform-print.test.ts) · [Page-break regressions](../../../test/html-page-breaks.test.ts) |
| C5 · RRD filing | The pinned run matched Chrome's 340 pages and 243 section spans with the measured body width and matching serif font. The baseline and reverse controls record the differences with the default settings. [Filing measurements](2026-12-09-rrd-filing-fidelity.md) · [Filing regressions](../../../test/html-filing-import.test.ts) |
| C6 · EOT demand | Closed with a deferral decision. Fixed-layout HTML can inline WOFF fonts. The reviewed evidence did not identify a consumer requiring an EOT sidecar. [Demand review](2026-12-09-eot-demand.md) |

The float regressions check that a wrapper keeps its full-width top edge and
paints continuously when a later child clears a float. They also cover a
clearing child that moves to the next page, a margin on an empty clearing
child and text that still uses an opposing float's narrowed channel.
[Float regressions](../../../test/css-float.test.ts)

For application code and import reports, see the
[HTML print example](../../../README.md#print-html-with-page-breaks-and-local-links)
and [API reference](../../../README.md#api-reference).

## Reproduce the print checks

Run the [invoice example](../../../README.md#lay-out-an-invoice-with-flex-and-grid)
and [float example](../../../README.md#print-html-with-page-breaks-and-local-links).
Reopen each PDF. Both should have two pages and a working destination on
page two. Remove the invoice's translation and compare the link rectangle.
Its left and right edges should both move 4 pt left. The terms should
stay on page two.

Use the committed measurements first. A print-media viewport measures
box geometry. A printed PDF also exercises page cuts, continuation
borders and links. Keep those comparisons separate.

| Change | Check after saving | Evidence |
|---|---|---|
| Font choice and line height | For a 40 px font, the synthetic one-em glyph advances 30 pt. Check the embedded face, the following run and the ink. Reuse a URL in another import with different bytes. Compare mixed sizes, explicit zero leading and table-cell baselines. | [Font sources](../../../test/html-font-face.test.ts) and [line heights](../../../test/html-line-height.test.ts) |
| Flex and grid geometry | Compare item border boxes in CSS pixels. The flex and grid viewport cases allow 0.025 px for rounding. Place a block beside a float, then widen it until it moves below. Check table-cell links after wrapping. | [Flex](../../../test/fixtures/css-flex/PROVENANCE.md), [grid](../../../test/fixtures/css-grid/PROVENANCE.md) and [inline cells](../../../test/html-table-inline-boxes.test.ts) |
| Track placement and page cuts | Check named areas and spans before adding automatic placements. For a subgrid compare inherited axes. Force a break through a spanning item and verify where the next track starts. A fixed row can overflow without shifting later tracks. | [Placement](../../../test/cssgrid-placement-oracle.test.ts), [subgrid](../../../test/csssubgrid-oracle.test.ts) and [page breaks](../../../test/html-page-breaks.test.ts) |
| Position and transform | Compare the transformed ink, link and rectangular widget on each page. Test an automatic inset, a percentage inset spanning fragments and a detached child under a sibling layer. | [Chrome measurements](../../../test/fixtures/css-transform/PROVENANCE.md), [fragments](../../../test/css-position-fragments.test.ts) and [stacking](../../../test/css-position-stacking.test.ts) |
| Frames and floats | Check both edges of split padding and the first line after a clear. Compare an automatic height with a definite height. Inspect adjacent gradient slices for seams. | [Frame slices](../../../test/cssframe-slices.test.ts), [gradients](../../../test/cssframe-gradient-break.test.ts) and [floats](../../../test/css-float.test.ts) |

For grid-area insets away from the origin, the [comparison](../../../test/css-position-inline-static.test.ts)
uses the print-media DOM box plus paper margins. Chrome's PDF can lose the
offset for explicit grid lines. Keep this difference separate from the
corrected leading margin in the automatic-line control.

## Compare a stylesheet face across pages

Run the [stylesheet example](../../../README.md#check-a-stylesheet-font-across-a-page-break)
from the repository root. Replace `woff2` with `otf` in the path, URL
and resolver for a second run. Both imports report empty `skipped` and
`unsupported` arrays. The forced break puts `Café prices` on page 1
and `Δοκιμή` on page 2. Expect one `CIDFontType0C` program for the two
pages. Compare its [18 glyphs and 1,392 decoded bytes](2026-12-19-cff-subsetting.md#measure-the-font-program)
with the direct text example. This checks font selection and reuse
within one import. Separate imports have independent URL caches.

For the [translated HTML input](2026-12-18-form-template-editing.md#check-a-transformed-html-field),
keep the forced break but inspect the editable widget and flattened
page separately. The widget's local clip stays fixed when its page
rectangle moves.

## Check the invoice header and link

Run the [invoice](../../../README.md#lay-out-an-invoice-with-flex-and-grid)
with `PageFormat.A4` and the default fonts. Read `GetTextFragments()` and
the first page's `LinkAnnotation` after reopening. Coordinates are in
PDF points. The two amount fragments both start at x ≈ 372.667.

| Change from the example | First line | Link x range | Link bottom |
|---|---|---|---:|
| None | `Invoice 42 June` | 82–153.664 | 706.196 |
| Remove `translateX(4pt)` | `Invoice 42 June` | 78–149.664 | 706.196 |
| Remove `white-space: nowrap` | `Invoice June` | 82–153.664 | 691.796 |

The last row reproduces `i2p3`. The number drops one line (14.4 pt)
even though June starts at x = 495.004 and the complete label fits
between x = 78 and 130.332. All three runs report empty `skipped` and
`unsupported` arrays. The XYZ destination stays on page 2 at (78, 755.06).

In the [float example](../../../README.md#print-html-with-page-breaks-and-local-links),
compare the x positions of the float (72), the text beside it (151)
and the cleared paragraph (84). Clearing restores the section's
padded left edge. The link starts at 188.992 and targets page 2.

## Filing and export scope

The [filing regression](../../../test/html-filing-import.test.ts) uses
small inputs. For the full comparison follow the [measurement procedure](2026-12-09-rrd-filing-fidelity.md).
The recorded runs isolate the effect of font metrics and available width.

| Generic serif | Body width | Pages | Section spans matching Chrome |
|---|---:|---:|---:|
| Times-Roman | 466 pt | 352 | 231/243 |
| Times New Roman | 466 pt | 344 | 239/243 |
| Times-Roman | 466.50 pt | 347 | 236/243 |
| Times New Roman | 466.50 pt | 340 | 243/243 |

All four runs retained the 242 breaks, 243 section starts and
356 local jumps. A matching total can hide a shifted section.

C6 concerns [fixed HTML export](../../../README.md#export-pdf-to-html).
An embedded WOFF rule in exported HTML and an imported stylesheet font
exercise different code. The [EOT review](2026-12-09-eot-demand.md)
records the evidence needed to revisit the deferral.

## Focused tests

Run from the repository root. These tests use local inputs and recorded
browser measurements. They do not download the full filing or run Chrome.

```sh
npm test -- test/html-font-face.test.ts test/html-line-height.test.ts test/html-page-breaks.test.ts test/html-filing-import.test.ts test/html-table test/html-fragment-links.test.ts test/cssflex test/cssgrid test/csssubgrid test/css-transform test/css-position test/css-float.test.ts test/cssframe
```
