# Partial image redaction (clip + re-encode) — design

> **Later support for inline images.** The original exclusion below predates
> `357` and `2zs`. See the [implemented inline paths](2026-07-08-partial-inline-image-redaction-design.md)
> and the [saved sample check](../../../README.md#redact-part-of-an-inline-image).
> [Compare the two draws of a Form](../../../README.md#check-two-placements-of-an-inline-image)
> when only one occurrence intersects the rectangle.
> [Compare uncovered fax pixels](../notes/2026-12-16-redaction-coverage.md#fax-images-after-partial-redaction)
> when the input uses CCITT and the output uses Flate.

> `1hw` added 12-bit DCT decoding with 8-bit output for partial redaction.
> [Check the saved image](../notes/2026-12-16-redaction-coverage.md#partial-redaction-of-a-12-bit-jpeg)
> and compare the [boundary pixels on both SOF1 scans](../../../test/fixtures/dctdecode/PROVENANCE.md#partial-redaction-across-a-pixel).

**Issue:** aspose-pdf-foss-for-ts-gq8
**Date:** 2026-07-07
**Status:** Historical design for the initial XObject implementation. See [subsequent changes](#subsequent-changes) for current support.

## Goal

The [original redaction engine](2026-06-19-redaction-editing-design.md#r2--image-removal)
refused partial coverage. This extension decodes supported images, replaces
the covered pixels and re-encodes the result. See the [current image rules](../../../README.md#images-under-a-redaction)
for supported formats and cases that still throw `UnsupportedFeatureError`.

Acceptance (from the issue): redacting over a region covering part of an image
removes only the covered pixels (re-encoded), leaving the rest; vitest; README
redaction note updated.

## Scope (locked decisions)

- **Undecodable images.** Partial coverage raises `UnsupportedFeatureError`
  if decoding fails. The original implementation lacked JPEG, JPEG 2000
  and JBIG2 decoders. [Current examples](../notes/2026-12-16-redaction-coverage.md#baseline-jpeg-redaction)
  show all three taking the RGB path.
- The original implementation accepted scale, reflection and translation.
  [Rotation and skew](#rotation-and-skew) followed in `66r`.
- **Inline images** (`BI…EI`): partial coverage throws; partial redaction is
  image-XObject-only in this landing. Full-coverage inline-image removal is
  unchanged.
- **Fully-covered images** are dropped wholesale, exactly as today.

## Approach

For each image *draw op* (`Do`) whose placement box is partially covered by one
or more redaction rects:

1. **Decode** the image XObject to straight-alpha RGBA via
   `decodeImageRgba`. When it returns `undefined`, throw
   `UnsupportedFeatureError`.
2. **Map** each covering device rect through the inverse image CTM to a pixel
   box and **blank** those pixels (RGB → 0, alpha → 255: opaque black). Multiple
   rects over one placement union their boxes.
3. **Re-encode** the RGBA raster as a fresh DeviceRGB, 8-bit, `FlateDecode`
   image XObject. When any source pixel had alpha < 255, also emit a DeviceGray
   `/SMask` (8-bit `FlateDecode`) carrying the alpha channel.
4. **Copy-on-write**: register the re-encoded image as a *new* indirect object
   under a fresh `/XObject` resource name in the draw op's content scope, and
   rewrite the `Do` operand to that name. The original XObject is untouched, so
   other placements / shared uses are unaffected; if it becomes unreferenced,
   `Save`'s mark-sweep drops it.

Re-encoding through RGBA normalizes colorspace to DeviceRGB, so uncovered pixels
of a CMYK/Indexed source are converted (a documented fidelity note). This reuses
the rasterizer's proven, colorspace-and-bit-depth-agnostic decoder rather than
adding per-colorspace sample-blanking code.

## Geometry (axis-aligned mapping)

Image space is the unit square `[0,1] × [0,1]` with sample **row 0 at the top**
(`v = 1`). Given a device rect `R = [x0,y0,x1,y1]` and the image placement matrix
`M` (the CTM active at the `Do`, with `b == c == 0`):

```
Minv          = invert(M)                       // 2×3 affine inverse
(u0,v0)       = apply(Minv, x0, y0)             // map both corners
(u1,v1)       = apply(Minv, x1, y1)
uLo,uHi       = sort(clamp01(u0), clamp01(u1))
vLo,vHi       = sort(clamp01(v0), clamp01(v1))
pxLo          = floor(uLo * W); pxHi = ceil(uHi * W)
pyLo          = floor((1 - vHi) * H); pyHi = ceil((1 - vLo) * H)   // v flips
```

`invert([a,b,c,d,e,f])` for a 2×3 affine (`det = a*d - b*c`, throw on
`det == 0`):

```
[  d/det, -b/det, -c/det,  a/det,
   (c*f - d*e)/det, (b*e - a*f)/det ]
```

## Rotation and skew

Since `66r`, [`coveredPixelRegion`](../../../src/imageredact.ts) delegates
to `coveredPixelBox` only when both off-diagonal terms have absolute
value at most `1e-6`. Otherwise it maps all four rectangle corners through
the inverse placement matrix and converts each point to `(u × w, (1 − v) × h)`.
The bounding box limits the search to candidate rows and columns.

For each center `(x + 0.5, y + 0.5)`, the four edge cross products must
all be nonnegative or all nonpositive. This includes boundary points and
works for either winding. Convexity gives one contiguous half-open span
per covered row. A miss returns an empty list. Both XObject and inline
sample and RGBA paths use these spans, as does the inline stencil path.

The cross products use the computed floating-point corners. For a 5 × 5
image rotated 90° in a 100 × 100 square, the inverse transform can place
an edge just short of the first row's centres. [Compare the saved rows](../notes/2026-12-16-redaction-coverage.md#check-a-cut-through-pixel-centres)
on both sides of the boundary and at the exact page coordinate (`xf1h`).

## Module changes

Files that change together, grouped by responsibility.

### `text.ts`

- Add `ctm: Matrix` to `ImageEvent` (the placement matrix, already in scope in
  `emitImage` at the `image` visitor call). Consumers that ignore it are
  unaffected.
- Add and export `invert(m: Matrix): Matrix` next to `mul` / `apply`.

### `raster.ts`

The shared decoder `decodeImageRgba(doc, stream, fill)` and its
`ImageRgba` result type now live in [imagergba.ts](../../../src/imagergba.ts).
`raster.ts` re-exports them for the redaction path.

### `imageredact.ts` (new)

The pure, testable core — no `Document` mutation:

- `coveredPixelBox(ctm: Matrix, w: number, h: number, rect: Rect): PixelBox | undefined`
  — the axis-aligned pixel box for one device rect, or `undefined` when the rect
  misses the image. Throws `UnsupportedFeatureError` on rotated/skewed `ctm`.
- `blankPixels(img: ImageRgba, boxes: PixelBox[]): void` — set RGB → 0, alpha →
  255 inside each box (mutates `img.data`).
- `encodeRgbaXObject(img: ImageRgba): { dict: PdfDict; raw: Uint8Array; smask?: { dict: PdfDict; raw: Uint8Array } }`
  — deflate the RGB planes into a DeviceRGB 8bpc `FlateDecode` image dict; when
  any alpha < 255, also produce the DeviceGray `/SMask` stream.

`PixelBox = { x0: number; y0: number; x1: number; y1: number }` (half-open).

### `redact.ts`

- In `removeRegionContent`, replace the partial-image throw: bucket
  partially-covered `Do` ops per stream as
  `{ opIndex, stream, ctm, boxes: PixelBox[] }` during the provenance walk
  (using the new `ImageEvent.ctm`). Fully-covered images keep the existing
  drop-op path; only partial ones take the re-encode path.
- In the per-stream rebuild loop, for each partial-image op: decode → blank →
  encode; allocate the new image XObject (and `/SMask`) via `doc.allocObject`;
  register it under a fresh name in the scope's resources
  (`ensureOwnResources` for page content, `ec.xobjectResources(path)` for a Form
  XObject) — deriving a unique name (e.g. `RdImg0`, `RdImg1`, …); rewrite the
  `Do` op's name operand to the new name; keep the op.
- Apply the same partial path to the standalone `removeImagesUnder` export for
  consistency.
- `sanitizeResources` runs after, as today; the re-added redacted image is
  referenced by the rewritten `Do`, so it is retained, while an original that
  loses all references is pruned/swept.

## Testing

`test/imageredact.test.ts` (new) — unit tests of the pure core with hand-built
`ImageRgba` and matrices:

- `coveredPixelBox`: a device rect covering the left half of a unit-square-placed
  image yields the left pixel columns; a flipped (`d < 0`) placement maps rows
  correctly; a rect outside the image → `undefined`; a rotated CTM throws.
- `blankPixels` zeroes RGB and sets alpha 255 only inside the box.
- `encodeRgbaXObject` round-trips: inflate the output and confirm pixel values;
  an all-opaque image emits no `/SMask`; an image with alpha emits one.

`test/redact-image.test.ts` (new) — end-to-end through `redactPage`, fixtures
building a page with a Flate DeviceRGB image XObject placed by a known `cm`:

- Partial coverage: re-open the saved PDF, decode the redacted image, assert the
  covered pixel box is black and a sampled uncovered pixel is unchanged.
- Full coverage still drops the image (op removed, resource pruned).
- [Rotated placement](../notes/2026-12-16-redaction-coverage.md#rotated-and-skewed-images)
  clears the top left 2 × 2 pixels of the quarter-turned 4 × 4 test image.
- A truncated JPEG that cannot be decoded raises `UnsupportedFeatureError`
  on partial coverage.
- Shared image drawn twice, one placement partially covered. The Flate
  control keeps the other placement unchanged. [Repeat with no filter](../notes/2026-12-16-redaction-coverage.md#compare-two-draws-of-an-unfiltered-image)
  to check for changes to the source buffer and the second draw (`sqd2`).
- The opaque marker box is still painted over the region.

## Subsequent changes

- For [JPEG soft masks](../../../README.md#check-a-jpeg-soft-mask-after-redaction)
  (`hu8`), compare the replacement alpha with the input mask. A missing
  mask on output can indicate either opaque samples or a decode failure.
- [Check the saved samples](../notes/2026-12-16-redaction-coverage.md#check-axis-aligned-image-samples)
  on exact boundaries (`g1sf`) and adjacent placements (`hjtp`).
  Even a replacement with unchanged samples can expose a hidden image
  by losing its `/OC` binding (`shrt`).
- [Baseline JPEG redaction](../../../README.md#redact-part-of-a-baseline-jpeg) (`b3b`)
  preceded [progressive](../../../README.md#redact-part-of-a-progressive-jpeg)
  and [12-bit input](../../../README.md#redact-part-of-a-12-bit-jpeg).
- [Rotation and skew](#rotation-and-skew) use polygon spans (`66r`).
- [Inline redaction](2026-07-08-partial-inline-image-redaction-design.md) keeps partial replacements inline, including stencils (`2zs`).
- The [sample-preserving path](2026-07-08-redact-preserve-colorspace-design.md) retains eligible colour spaces and bit depths.

## Non-goals

- No change to text-glyph redaction or fully-covered image removal.
- No new runtime dependencies (decode/encode stay on `node:zlib` + existing code).
