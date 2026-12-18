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
