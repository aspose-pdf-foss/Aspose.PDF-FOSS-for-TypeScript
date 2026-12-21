# TIFF palette mapping implementation plan (beup.2)

Exercise the public page and document APIs at both depths, including
asynchronous exports, reordered pages and a deterministic color ramp.
Check per-page palette order, reusable buffers and malformed results.

Add the modes and callback contract in the raster module. Keep mode and
background checks ahead of rendering. Use one frame builder and share
sample validation with the raw TIFF writer. Export callback types from
the package entry point.

Check both palette orders and rendered pixels independently in Java
ImageIO. Run TIFF, background, raster backend and README tests, then
typecheck and run the complete suite on merged main.
