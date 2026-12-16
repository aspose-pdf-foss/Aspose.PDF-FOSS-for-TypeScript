# Inspect scanned pages

> Implemented in `e2506c40`. See the [inspection guide](../../../README.md#inspect-scanned-pages)
> and [inspection checks](../notes/2026-12-16-scan-workflows.md#inspection).
> Rendered dimensions are in pixels. Ink bounds use the original PDF
> coordinates, clamped to the CropBox even at a fractional edge.

Issue `q13b.1` adds read-only discovery for a caller preparing to split or clean a PDF. `Document.InspectScans(options?)` inspects every displayed CropBox and returns per-page ink bounds in PDF page coordinates, 1-based blank-page candidates and groups of visually identical pages.

## Ink and equality

Use the existing RGB renderer at 72 dpi with visible annotations enabled by default. Count a pixel as ink when any channel differs from white by more than `inkTolerance` (integer 0–255, default 8). This default ignores near-white scanner noise. Zero detects every nonwhite sample. Report a null rectangle for a blank candidate.

Visual equality requires identical rendered dimensions and every RGB byte, including near-white pixels ignored for blank detection. Hidden text may differ. Use a digest to find candidates and compare candidate pixels with a representative before grouping. Keep page numbers and hashes across the scan and re-render representatives on demand to bound raster memory independently of document length. Respect document rendering limits and propagate rendering errors.

## Approaches

Object identity or text inspection would miss visible appearances and treat differing invisible OCR as a page difference. Rendered samples support all three results. Retaining an image of every page saves some repeated rendering but makes memory proportional to the combined size of all page rasters.
