# JPEG (DCTDecode) decode — design

> `1hw` added 12-bit DCT decoding with 8-bit output for partial redaction.
> [Check the saved image](../notes/2026-12-16-redaction-coverage.md#partial-redaction-of-a-12-bit-jpeg)
> and compare the [boundary pixels on both SOF1 scans](../../../test/fixtures/dctdecode/PROVENANCE.md#partial-redaction-across-a-pixel).

> `fdcy.4–5` cover centred chroma sampling and standalone SOF3 at 2–16 bits.
> See the [verification guide](../notes/2026-12-17-scanned-images-and-embedded-fonts.md).

**Issue:** aspose-pdf-foss-for-ts-b3b
**Date:** 2026-07-07
**Status:** Historical baseline design. [Progressive decoding](2026-07-08-jpeg-progressive-sof2-design.md) followed in `3ee`.
**Discovered from:** aspose-pdf-foss-for-ts-gq8 (partial image redaction)

## Goal

Decode JPEG image samples for rendering and partial redaction.
[The baseline example](../../../README.md#redact-part-of-a-baseline-jpeg)
uses a white page marker. [The saved replacement](../notes/2026-12-16-redaction-coverage.md#baseline-jpeg-redaction)
holds opaque black in the covered columns and decoded RGB elsewhere.
Extraction of the unedited image continues to return encoded JPEG bytes.
If [two draws use one XObject](../notes/2026-12-16-redaction-coverage.md#two-draws-of-one-baseline-jpeg),
editing one draw can leave those bytes accessible to the other.

## Scope (locked decisions)

- **Coding processes:** baseline sequential DCT Huffman (SOF0, and SOF1
  extended-sequential which shares the same entropy coding), 8-bit precision.
  Later work added [progressive and other JPEG modes](../../../README.md#jpeg-decoding).
- **Components / color:** 1 (grayscale), 3 (YCbCr → RGB, honoring the Adobe
  APP14 transform flag), 4 (YCCK → CMYK or CMYK, honoring Adobe inversion).
  Chroma subsampling (e.g. 4:2:0, 4:2:2) and restart markers (DRI/RSTn) are
  handled.
- **CMYK is best-effort:** 4-component JPEGs are converted CMYK → RGB and
  re-encoded as DeviceRGB. Adobe-inverted CMYK is handled
  by the decoder; non-Adobe CMYK edge cases may be imperfect. This is a
  documented fidelity note, not a correctness guarantee.
- **Soft masks.** `hu8` added DCT-encoded `/SMask` support.
- **`ImageInfo.Decode()` is unchanged:** it keeps passing DCT bytes through
  (extraction and `Save` still preserve the original JPEG). The new decoder is
  used only on the rasterizer / redaction path.

## Approach

### New module: `src/jpeg.ts`

A pure decoder with no `Document` coupling:

```ts
export interface JpegImage {
  width: number;
  height: number;
  comps: number;          // 1, 3, or 4
  data: Uint8Array;       // interleaved 8-bit, comps per pixel, row 0 = top
}
export function decodeJpeg(data: Uint8Array, limits?: LoadLimits): JpegImage;
```

`decodeJpeg` throws `UnsupportedFeatureError` for unsupported coding
processes or precision and
`PdfParseError` for malformed / truncated streams. The `data` channels are the
final color-transformed samples:

- 1 comp → gray.
- 3 comp → R,G,B. Adobe transform 0 or, without an Adobe marker,
  component IDs `R`, `G`, `B` indicate that the input is already RGB.
- 4 comp → C,M,Y,K (YCCK → CMYK applied when Adobe transform == 2; Adobe
  inversion applied when the APP14 marker is present, so the caller receives
  conventional CMYK where 0 = no ink).

**Decoder pipeline:**

1. **Marker walk.** SOI; APPn (capture APP14 "Adobe" transform byte, mirroring
   the scan already in `imageembed.ts`); DQT (up to 4 quantization tables, stored
   in zig-zag order); DHT (Huffman tables → fast lookup built from the
   `bits[16] + values` encoding); DRI (restart interval); SOFn (frame header:
   precision, dimensions, per-component id + H/V sampling factors + quant-table
   id), SOS (scan header) and EOI. The SOF marker selects the coding process.
2. **Geometry.** Compute `maxH`/`maxV`, MCUs per line/column, and per-component
   block grid. Allocate an `Int32Array` coefficient store per component sized to
   its block grid × 64.
3. **Entropy decode (per SOS scan).** Baseline sequential: per 8×8 block, DC =
   previous-DC + Huffman-decoded diff; AC = run/size Huffman with the 0..63
   zig-zag walk. Interleaved (multi-component MCU) or single-component
   (non-interleaved) ordering. Restart markers reset the DC predictors and
   resync the bit reader every `DRI` MCUs.
4. **Reconstruct.** After all scans: dequantize each block, run a float
   separable 8×8 inverse DCT, and write spatial samples into each component's
   full-resolution plane, upsampling subsampled components with centred bilinear interpolation to the
   image size.
5. **Color transform.** Apply YCbCr → RGB / YCCK → CMYK and Adobe CMYK inversion
   per the rules above; emit interleaved `data`.

The IDCT is the float separable form (row 1-D IDCT then column 1-D IDCT) for
clarity and correctness; redaction tolerates the tiny rounding cost.

### Integration

[imagergba.ts](../../../src/imagergba.ts) routes the DCT filter to
`decodeJpeg` with the document limits. It converts decoded components to
RGBA and combines the image with any supported soft mask. A DCT-encoded
soft mask also uses the JPEG decoder. [redact.ts](../../../src/redact.ts)
clears covered pixels and [imageredact.ts](../../../src/imageredact.ts)
encodes the RGB replacement with Flate. A non-opaque replacement
XObject can carry a separate DeviceGray soft mask.
The [mask checks](../notes/2026-12-16-redaction-coverage.md#jpeg-soft-masks)
use a larger JPEG mask to exercise nearest-neighbour sampling. Mask
inversion and decode failures can affect pixels outside the cut.

## Testing

JPEG bytes cannot be produced by `node:zlib` alone, so add a **minimal,
dependency-free baseline JPEG encoder** as a fixture builder in `test/helpers/`
(`build-jpeg.ts`). This keeps tests deterministic and self-contained (no external
tool, no runtime dep), mirroring the existing programmatic-fixture convention.
The [external decoder checks](../../../test/fixtures/jpeg/PROVENANCE.md#comparing-the-libjpeg-images)
added under `w6m` compare two baseline streams and an arithmetic stream
with the same PPM source. A later progressive case reuses that source.

### `test/jpeg.test.ts` (new) — decoder unit tests

Round-trip encode → `decodeJpeg` → compare, with a small per-channel tolerance
(DCT is lossy; flat-color blocks assert near-exact via DC-only energy):

- Grayscale (1 comp) round-trips.
- YCbCr 4:4:4 (no subsampling) round-trips to RGB.
- YCbCr 4:2:0 / 4:2:2 (subsampled) round-trips within tolerance; correct
  dimensions and upsampling.
- CMYK / Adobe (4 comp) decodes to sane CMYK (inversion handled).
- Restart interval (DRI) stream decodes identically to the non-restart version.
- The [SOF2 checks](2026-07-08-jpeg-progressive-sof2-design.md) include DC-only and refinement scans.

### `test/redact-image.test.ts` (update) — end-to-end

- Place a baseline JPEG with a known `cm` transform, redact part of it
  and reopen the saved PDF. Check that the covered samples are black
  and compare the uncovered samples within JPEG tolerance.
- Full-coverage JPEG removal is unchanged (op dropped, resource pruned) — still
  works because it never needed a decoder.
- [Progressive JPEGs](../notes/2026-12-16-redaction-coverage.md#progressive-jpeg-redaction)
  also undergo partial redaction. The replacement stores eight-bit RGB.

## Related codecs

- [JPXDecode](../../../README.md#jpeg-2000-decoding) (`kec`) and [JBIG2Decode](../../../README.md#jbig2-decoding) (`8t9`) shipped separately.
- Arithmetic and 12-bit JPEGs have [dedicated coverage](../../../README.md#images-under-a-redaction).
- No change to `ImageInfo.Decode()` DCT passthrough, extraction, or `Save`
  (original JPEG bytes are still preserved when an image is not redacted).
- No new runtime dependencies (`node:` built-ins only; the test encoder lives in
  `test/helpers/`).
