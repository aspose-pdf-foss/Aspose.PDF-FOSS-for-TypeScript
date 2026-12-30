# Choose a renderer per call

> `8v1q.2` adds per-call renderers with private snapshots and bounded RGBA output.
> See the [saved preview comparison](../notes/2026-12-17-image-placement-and-raster-tools.md#compare-the-preview-with-the-saved-pages).

For `8v1q.2`, add an optional synchronous `backend` callback to
`PixelOptions`. Both synchronous and cooperative asynchronous calls treat
one render as an atomic operation. No document or global setting changes.

The callback receives a private, unencrypted PDF of the live document
and a one-based page number. Only trusted code should receive the snapshot.
Finalize fonts and appearances on a copy. For multi-page exports serialize
once and isolate the bytes passed to each callback.

Use the existing displayed crop or media box and sizing rules. Report both
axis resolutions in physical DPI, including rotation, scale and UserUnit.
The rounded pixel dimensions are authoritative. Pass normalized RGBA
background components and the annotation switch to the renderer.

Require top-down straight RGBA8 matching the requested width, height,
packed stride and byte count. Opaque backgrounds require opaque samples.
Apply maxCanvasPixels even for explicit backend dimensions. Fail before
encoding on invalid output and propagate callback exceptions. Keep the
built-in float canvas and the existing encoders as the default path.
