# Filing HTML import fidelity

> **Current behaviour (f2jz.10, f2jz.16).** The full comparison matched all 243 section spans with the measured body width and matching serif font.
> [README](../../../README.md#print-html-with-page-breaks-and-local-links) · [Width and font controls](../notes/2026-12-12-html-print-fidelity.md#filing-and-export-scope)
> For a small local navigation check, [follow the return link](../notes/2026-12-12-html-print-fidelity.md#follow-the-return-link) across a forced page break.

`f2jz.10` addresses the three gaps measured in the
[R.R. Donnelley filing comparison](../notes/2026-12-09-rrd-filing-fidelity.md).
The original filing and the six-section excerpt are the end-to-end references.
Use the general HTML import path and small synthetic fixtures for regressions.

## Layout and navigation

Carry an explicit page break from the CSS cascade to the Flow queue, including
at an empty element. The break starts a new physical page in a column flow and
returns a remainder to a caller that supplies a single rectangle.

Resolve fragment references against decoded HTML IDs and named anchors. Record
the target where the formatter actually places the anchor. Reuse the PDF link
and destination geometry for wrapped links, links in table cells, and forward
and backward jumps. Preserve the existing fallback for missing targets.

Use legacy table attributes in the applicable CSS geometry. Apply declared
percentage widths before implicit column fitting and respect zero cell padding
and spacing. Retain the width row that establishes the filing's column widths.
Handle the narrow agenda table through the normal table builder.

## Verification

Reproduce the full-file failure with `scripts/measure-rrd-filing.ts` and the
pinned source hash. After the fixes, run full and excerpt measurements in
TypeScript and Chrome at 658 × 842 pt with the original margins. Record page
counts, top-of-page backlinks, resolvable local destinations, and all five
cover-row text edges. Compare against the measured browser break and geometry
cases and document the tolerance and residual differences before deciding
whether the filing needs its own renderer.

Run the CSS, HTML, table, and Flow regressions and both quality gates on the
merged `main` revision. Keep the public filing and generated PDFs outside the
repository.
