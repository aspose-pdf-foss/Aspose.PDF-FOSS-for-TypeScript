# Effective image DPI per placement

> `8v1q.1` binds each measured occurrence to its own edit methods.
> See the [page reorder check](../notes/2026-12-17-image-placement-and-raster-tools.md#reorder-before-selecting-a-draw).

Print QA needs to locate the particular use of an image that falls below a job's resolution requirement. An image resource can be drawn repeatedly at different scales.

## Public API

`page.GetImagePlacements({ minDpi })` returns image occurrences in drawing order. The options argument and threshold are optional. Each record identifies the one-based page, image kind, axis-aligned bounds in PDF page coordinates, effective DPI along each image axis, and whether either measured axis is strictly below the supplied threshold. Omitting the threshold leaves all occurrences unflagged.

## Approaches

The page content visitor sees inline images and each invocation of an image XObject, including draws inside nested forms. Use its composed matrix and bounds. A resource inventory loses repeated draws. Rasterizing the page loses the source pixel dimensions and adds decoding costs.

Divide the source pixels on each axis by the physical length of its transformed unit vector in inches. Apply the page's `/UserUnit` to physical lengths. Report an unmeasurable axis as `null`.
