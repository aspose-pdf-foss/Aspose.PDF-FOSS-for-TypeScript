# Partial image redaction: preserve original colorspace/bit-depth

**Issue:** aspose-pdf-foss-for-ts-njs
**Date:** 2026-07-08
**Status:** Implemented in `ee12683a`. [Compare the saved sample bytes](../notes/2026-12-16-redaction-coverage.md#check-packed-colour-samples).

> The preservation guarantee concerns eligible samples. A replacement
> can lose its own `/OC` binding. [Check hidden placements and edges](../notes/2026-12-16-redaction-coverage.md#check-axis-aligned-image-samples)
> independently of colour space and bit depth.

## Problem

The original implementation (`redact.ts` → `reencodeRedactedImage`) decoded a
partially-covered image to straight-alpha RGBA via `decodeImageRgba`
(`raster.ts`), blanked the covered pixels, and re-encoded the whole raster as a
DeviceRGB 8-bpc FlateDecode image (`encodeRgbaXObject`, `imageredact.ts`). This
converted CMYK, Indexed, ICC and 16-bpc input to DeviceRGB 8-bpc.
Re-quantization could change uncovered samples as well.

## Goal

For eligible unmasked images, blank the covered region at sample level
and re-encode with the original `/ColorSpace`, `/BitsPerComponent` and
`/Decode`. Compare uncovered components after re-inflation, including
components sharing a byte with the cut.

The [regression cases](../../../test/redact-image.test.ts) check colour
space, bit depth and uncovered samples for CMYK and Indexed images.

## Approach

`ImageInfo.Decode()` returns the original sample layout for Flate, LZW
and ASCII filters. The writer decodes once, zeroes the covered samples
and compresses the result with Flate. It excludes DCT, JPX and JBIG2
from this path. See the [filter return types](../../../README.md#inspect-a-scanned-page).

CCITT passes the eligibility test but returns ink bits. Copying these
to Flate can invert the uncovered pixels in [grayscale images and
stencils](../notes/2026-12-16-redaction-coverage.md#fax-images-after-partial-redaction)
(`vfji`, `at8z`).

Blanking writes **0** for every covered component. This selects index 0
for an Indexed image and zero ink for ordinary DeviceCMYK. The visible
colour also depends on the palette and `/Decode`. Marker paint is a
separate operation. Inspect the [underlying samples](../../../README.md#check-packed-samples-after-redaction)
even when the page looks solid black.

### Eligibility

The ordinary sample path requires all of the following conditions.

- effective filter is sample-returning: not `DCTDecode`/`DCT`, `JPXDecode`, or
  `JBIG2Decode`
- not an `/ImageMask`
- no `/SMask` and no `/Mask` — transparency/masked images keep the RGBA path so
  the alpha/mask is destroyed with the color, avoiding a leaked silhouette
- `/ColorSpace` resolves to a known component count `nc` (Indexed → `nc = 1`)
- `/BitsPerComponent` ∈ {1, 2, 4, 8, 16}
- `Decode()` succeeds

Inline stencils use their own bit rewrite. Other ineligible images
use the RGBA path. For a [named inline RGB space](../notes/2026-12-16-redaction-coverage.md#named-inline-colour-spaces)
the fallback can treat the input as gray, changing even the pixels
outside the edit (`nmb1`).

### Sample layout and blanking

PDF image sample streams are row-major with each **row byte-aligned**. For a
`w`-wide image with `nc` components at `bpc` bits:

- row stride (bytes) = `ceil(w * nc * bpc / 8)`
- bit offset of component `c` of pixel `x` within its row =
  `(x * nc + c) * bpc`

`blankSamples(samples, w, h, nc, bpc, boxes)` zeros every component of every
covered pixel:

- `bpc === 8`: write one `0` byte per component
- `bpc === 16`: write two `0` bytes per component (big-endian; value is 0 either
  way)
- `bpc < 8` (1/2/4): clear exactly the `bpc`-bit field at the component's bit
  offset within its byte, leaving the other bit-fields in that byte untouched.
  For example, clearing the first 4-bit sample changes `ab` to `0b`.
  The second sample still has value 11.

`coveredPixelRegion` uses `coveredPixelBox` for axis-aligned placements
and polygon spans for rotation or skew. The ordinary sample path
excludes image masks. [Inline stencils](2026-07-08-partial-inline-image-redaction-design.md)
(`2zs`) have a separate path that writes the non-painting bit for their
`/Decode` mapping. Zeroing ordinary samples would paint under the
default stencil mapping.

## Components

### Pure core — `src/imageredact.ts`

- `blankSamples(samples: Uint8Array, w: number, h: number, nc: number, bpc: number, boxes: PixelBox[]): void`
  — in-place sample zeroing as specified above.
- `encodeSamplesXObject(srcDict: PdfDict, samples: Uint8Array): { dict: PdfDict; raw: Uint8Array }`
  compresses the edited samples. It sets `/Type /XObject` and `/Subtype /Image`,
  copies `Width/Height/ColorSpace/BitsPerComponent/Decode` and `Intent`
  when present, sets `Filter = FlateDecode` and drops
  the original `/Filter` and `/DecodeParms`. `/ColorSpace` and `/Decode` values
  are carried over by reference (the palette/ICC/array objects stay reachable
  and are re-serialized by `Save`).

### Orchestration — `src/redact.ts`

`reencodeRedactedImage(doc, getOwned, stream, ctm, rects)`:

1. Determine eligibility from the source dict + resolved colorspace.
2. **Eligible:** `samples = info.Decode()` (validates decodability);
   collect `coveredPixelRegion` spans for each rect in `boxes`;
   `blankSamples(...)`; `encodeSamplesXObject(...)`. This precedes
   `getOwned()`, but the sample array can still alias an unfiltered
   input. [Check both draws and the original bytes](../notes/2026-12-16-redaction-coverage.md#compare-two-draws-of-an-unfiltered-image)
   before assuming the change is isolated (`sqd2`).
3. **Ineligible:** existing `decodeImageRgba` → `blankPixels` →
   `encodeRgbaXObject` path, unchanged.
4. Register the result as a fresh copy-on-write `RdImg<n>` XObject and return the
   new name — identical to today for both paths.

Component count `nc` is `resolveColorSpace(...).components` (already used by
`raster.ts`); this yields 1 for Indexed, 4 for CMYK/ICC-CMYK/4-colorant DeviceN,
etc.

## Testing (`test/redact-image.test.ts` + fixtures)

[buildPlacedRawImagePdf](../../../test/helpers/build-image-pdf.ts) accepts
`width`, `height`, `colorSpace`, `bits`, `samples` and `cm`. Supply the
colour space as a PDF name or array and optional dictionary entries in
`extra`. The builder applies Flate compression.

Cases:

1. **Indexed 8-bpc** — partial redact; reopened image keeps `/ColorSpace`
   `[/Indexed …]` with the original palette; uncovered index bytes are
   byte-identical; covered indices are 0.
2. **DeviceCMYK 8-bpc** — colorspace stays `DeviceCMYK`; uncovered CMYK samples
   identical; covered samples `0,0,0,0`.
3. **Sub-byte (4-bpc Indexed)** — a box edge that bisects a byte: the covered
   nibble is cleared, the uncovered nibble in the same byte is unchanged.
4. **16-bpc** — colorspace/bit-depth preserved; uncovered 16-bit samples
   identical; covered samples 0.
5. **Fallback** — an image with an `/SMask` still re-encodes to DeviceRGB (RGBA
   path), confirming the eligibility boundary. (DCT fallback already covered by
   existing tests.)

## Non-goals

- Blanking or preserving `/SMask` / `/Mask` at sample level (those images use the
  RGBA fallback).
- Predictor-preserving re-encode (output is raw FlateDecode without a predictor).
- Any change to `coveredPixelBox`, rotation handling, or the marker-box paint.
