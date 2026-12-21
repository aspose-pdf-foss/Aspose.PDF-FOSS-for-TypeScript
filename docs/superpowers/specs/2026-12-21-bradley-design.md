# Bradley thresholding for bilevel TIFF (beup.3)

A global cutoff can hide dark marks in bright areas and fill shaded
backgrounds with black. Offer local comparison through `binarizeBradley`
for TIFF bytes and `bradley` for PDF output in bilevel TIFF mode.

Use the C++ implementation's inclusive comparison. Round the fractional
threshold to a whole percent. A pixel is black when its luminance times
the window population times 100 is at most the window sum times the
remaining percent. Default to 15 percent and a window size of
`max(2, floor(width / 8))`. Clip the centered square at every edge.

Preflight input bytes, per-frame pixels and aggregate TIFF pixels before
decoding. Keep one decoded frame at a time and retain only packed output
between frames. Rolling sums use eight bytes per position on the shorter
side. Rendered pages check their own canvas limit even at explicit sizes.
Reuse the existing TIFF writer for compression, polarity and page order.

For TIFF input, flatten alpha over white and apply `maxImagePixels`
per frame and `maxCanvasPixels` to the sum of all frame areas. For PDF
input, require opaque bilevel TIFF and check `maxCanvasPixels` per page.
Reject a simultaneous global threshold or error diffusion. See the
[endpoint and readback checks](../notes/2026-12-18-raster-output.md#bradley-thresholding).
