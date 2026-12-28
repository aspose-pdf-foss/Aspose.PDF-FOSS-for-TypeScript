# CCITT: Group 3 support + Group 4 hardening

> `fdcy.6` adds uncompressed runs and transitions back to coded fax rows.
> See the [verification guide](../notes/2026-12-17-scanned-images-and-embedded-fonts.md).

**Issue:** aspose-pdf-foss-for-ts-2qx
**Date:** 2026-07-01
**Status:** Implemented. See [CCITT fax decoding](../../../README.md#ccitt-fax-decoding).

## Row decoding

[imagedecode.ts](../../../src/imagedecode.ts) reads the terminal
`CCITTFaxDecode` (`CCF`) filter's parameters. `Columns` defaults to
1728. `Rows` defaults to the image height or zero if unavailable.
[ccitt.ts](../../../src/ccitt.ts) shares the row loop between
`decodeCcitt` and `decodeCcittConsumed`. The latter also reports
the byte count for embedded JBIG2 MMR data.

| `K` | Encoding | Row selection |
| --- | --- | --- |
| Zero or absent | Group 3 1D | Alternate white and black runs, starting with white. A zero-length white run permits a black first pixel. |
| Positive | Group 3 mixed | After any EOL, read one tag bit. One selects 1D and zero selects 2D. The decoder does not enforce a fixed cadence. |
| Negative | Group 4 | Decode every row in 2D without a tag. |

The initial reference row is white. Each completed row replaces the
reference, including a 1D row in a mixed stream. The 2D reader supports
pass, horizontal and vertical offsets from −3 to +3. The 1D reader and
horizontal mode accumulate makeup codes before the terminating run code.
The uncompressed extension (`fdcy.6`) resumes with the exit colour.

## Framing and output

- `tryEol` accepts at least eleven zeros followed by a one at the row
  boundary. `EndOfLine` defaults to false and remains advisory.
  With `EndOfBlock` enabled (the default), a second consecutive EOL
  ends the block even when the declared row count is too high.
  A mixed Group 3 return-to-control sequence can put a tag between
  those EOLs. With no effective row limit the reader then attempts
  another run and can fail. See the [tagged trailer](../../../test/fixtures/ccitt/PROVENANCE.md#tagged-end-of-data)
  in the Java strip (`q3ti`).
- Positive `Rows` caps output. Zero permits decoding to the marker or
  end of input. The reader also checks for a trailing EOFB after the
  last requested row when reporting bytes consumed.
- `EncodedByteAlign` skips to the next byte boundary after a coded
  row when enabled. Output always occupies `Math.ceil(columns / 8)`
  bytes per row, most significant bit first. Black runs set bits by
  default. `BlackIs1: true` inverts every output byte, including padding.
  Packed DeviceGray rendering complements the ink bits before applying
  `/Decode`. [Stencil painting and sample rewrites](../notes/2026-12-16-redaction-coverage.md#fax-images-after-partial-redaction)
  can miss that step.
- Enforce `maxImagePixels` up front for positive `Rows` and as rows are
  decoded. Invalid codes and truncation inside a run raise `PdfParseError`.
  There is no `DamagedRowsBeforeError` recovery.

## Verification

Run `npm test -- test/ccitt`. Compare the [three 53-column streams](../../../test/fixtures/ccitt/PROVENANCE.md#group-3-and-group-4-coverage)
with their PBM bodies. [Extension tests](../../../test/ccitt-uncompressed.test.ts)
also exercise `image.Decode()` and clipped page rendering.

For `ickw`, the [Java ImageIO strip](../../../test/fixtures/ccitt/PROVENANCE.md#independent-mixed-group-3-strip-ickw)
checks ordinary, extended and chained makeup codes independently of the
project's tables. Its 2D row encodes VR3, VL3, VR3, VL3 and V0.
[Crop to the first changing edge](../notes/2026-12-17-scanned-images-and-embedded-fonts.md#crop-a-mixed-fax-strip)
to check the three-pixel shift while retaining the full 618-byte stride.
The [16-column tests](../../../test/ccitt.test.ts) check the exact bits
for an inward shift of three pixels in one step and in two steps.
Keep the hand-coded and generated cases for alignment, polarity, short
input and termination.
