# Scan import geometry implementation plan

Implement the [approved opt-in design](../specs/2026-12-02-scan-import-geometry-design.md) for issue `z9l5.2` in the shared sync and async frame pipeline.

1. Add bounded TIFF and EXIF directory reads for per-axis rational density and orientation. Exercise both byte orders, per-frame resolution, missing and malformed fields.
2. Read JPEG EXIF/JFIF, BMP and PNG density. Validate units, keep density fallback independent per axis, and leave the JPEG payload intact.
3. Use a PDF placement matrix for each JPEG orientation. Test all eight on non-square images, swapped physical dimensions, numeric and omitted DPI, source-byte preservation, and async parity.
4. Document import options and precedence, verify typecheck and the full suite, then synchronize code and Beads.
