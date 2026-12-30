# Progressive JPEG (SOF2) decode — design

> `1hw` added 12-bit DCT decoding with 8-bit output for partial redaction.
> [Check the saved image](../notes/2026-12-16-redaction-coverage.md#partial-redaction-of-a-12-bit-jpeg)
> and compare the [boundary pixels on both SOF1 scans](../../../test/fixtures/dctdecode/PROVENANCE.md#partial-redaction-across-a-pixel).

**Issue:** aspose-pdf-foss-for-ts-3ee
**Date:** 2026-07-08
**Status:** Implemented
**Discovered from:** aspose-pdf-foss-for-ts-b3b (baseline JPEG / DCTDecode decode)

## Result

[Partial redaction of a progressive JPEG](../../../README.md#redact-part-of-a-progressive-jpeg)
reconstructs the image before clearing covered pixels. The replacement
contains Flate-compressed DeviceRGB samples. An unedited DCT image still
returns encoded JPEG bytes from `ImageInfo.Decode()`.

## Background: how progressive differs from baseline

Sequential DCT (baseline SOF0 or extended SOF1) codes every block fully in a single scan: DC diff then the
full AC run to zig-zag index 63. Progressive (SOF2) spreads each block's
coefficients across **multiple scans**, so coefficients must **accumulate in a
persistent store before dequant+IDCT**. Each scan header carries:

- **Spectral selection** `Ss..Se` — which zig-zag coefficient band this scan
  codes. DC scans use `Ss=Se=0`; AC scans use `1 <= Ss <= Se <= 63` and are
  always **single-component**.
- **Successive approximation** `Ah`/`Al` — bit-plane refinement. `Ah==0` is the
  *first* scan for a band (values shifted left by `Al`); `Ah!=0` is a *refinement*
  scan appending one lower-order bit.

This yields four entropy procedures: **DC-first**, **DC-refine**, **AC-first**,
**AC-refine**, the latter two with **EOB-run** tracking (a run of blocks whose
current band ends immediately).

## Scope

`3ee` added 8-bit SOF2 with one, three or four components, chroma
subsampling and restart markers. Related work added 12-bit precision
(`1hw`), [arithmetic, lossless and hierarchical modes](../notes/2026-12-16-redaction-coverage.md#arithmetic-lossless-and-hierarchical-jpegs) (`ac6`) and
[DCT-encoded soft masks](../notes/2026-12-16-redaction-coverage.md#jpeg-soft-masks)
(`hu8`). Check alpha after redaction for both baseline and progressive
masks. See [decoder coverage](../../../README.md#jpeg-decoding).

## Approach

### `src/jpeg.ts` changes

**1. Marker walk.** SOF2 (`0xc2`) shares the SOF0/SOF1 frame header
parser and sets `frame.progressive = true`.

**2. Persistent coefficient store.** Allocation moves out of `decodeScan` into a
one-time setup after the first SOF, sized to the MCU-padded block grid
(`bpl = mcusPerLine * c.h`, `bpc = mcusPerColumn * c.v`, `× 64`). Each component
also records its **actual** non-interleaved block extent:

- `blocksPerLine   = ceil(ceil(width  * c.h / maxH) / 8)`
- `blocksPerColumn = ceil(ceil(height * c.v / maxV) / 8)`

Blocks are stored in **natural order**, coefficient `k` at index `ZIGZAG[k]`, as
today — but **raw** (not multiplied by the quant table).

**3. Scan dispatch.** `decodeScan` reads `Ss/Se/Ah/Al` before
checking Huffman table availability. A first DC-only scan may arrive
before the AC tables. Scan dispatch uses the frame and scan headers.

- **Sequential** (`Ss==0 && Se==63 && Ah==0 && Al==0`) → existing full-block
  decode, now writing raw coefficients (no `* q`).
- **Progressive**, by `(Ss==0)` × `(Ah==0)`:
  - **DC-first** (`Ss==0, Ah==0`): accumulate the DC difference into the component predictor, then store `predictor << Al`.
  - **DC-refine** (`Ss==0, Ah!=0`): read one bit; if set, `coeff[0] |= 1 << Al`.
  - **AC-first** (`Ss>0, Ah==0`): run/size decode over band `Ss..Se`; place
    `extend(receive(size),size) << Al` at `ZIGZAG[k]`; `size==0` means either ZRL
    (`run==15`, skip 16) or **EOB-run** `eobrun = (1<<run) + receive(run)` which
    ends this and the next `eobrun-1` blocks' band.
  - **AC-refine** (`Ss>0, Ah!=0`): walk the band applying **correction bits** to
    already-nonzero coefficients and inserting new `±1<<Al` coefficients per the
    canonical libjpeg/pdf.js refinement algorithm, honoring the running `eobrun`.

**4. MCU traversal.**

- **Interleaved** (any scan with ≥2 components — always a DC or sequential scan):
  iterate MCUs; each MCU visits `c.h * c.v` blocks per component in the padded
  grid, as baseline does today.
- **Non-interleaved** (single-component scan — all AC scans, and single-component
  DC scans): iterate `blockRow = 0..blocksPerColumn-1`,
  `blockCol = 0..blocksPerLine-1`, one block each, addressing the padded grid.

Restart markers reset the DC predictors **and** `eobrun`, then resync the bit
reader (existing `BitReader.restart()`).

**5. Reconstruct.** `assemble` gains a dequantize step: for each block, multiply
raw coefficients by the component's quant table into a scratch block, then run the
**existing** float separable IDCT. Upsampling and color transform are unchanged.

### Integration

[imagergba.ts](../../../src/imagergba.ts) supplies decoded pixels to
[redact.ts](../../../src/redact.ts). For a partial placement the writer
blanks the covered pixels and encodes a private RGB replacement.
A remaining alpha channel can be stored in a separate soft mask for
an XObject. [Inline replacements](2026-07-08-partial-inline-image-redaction-design.md)
have their own transparency limits.

The default RGB mapping preserves the decoded colours outside the cut.
With an inverted RGB `/Decode`, the replacement loses the mapping
(`0i1c`). [Check the first surviving pixel](../notes/2026-12-16-redaction-coverage.md#check-an-inverted-rgb-mapping)
against the inverted sample from the original JPEG.

## Testing

[The fixture encoder](../../../test/helpers/build-jpeg.ts) can split
spectral bands, refine successive bits, subsample chroma and insert
restart markers. [Decoder tests](../../../test/jpeg.test.ts) compare
grayscale and RGB against baseline reconstruction and check restart
equivalence. The [redaction test](../../../test/redact-image.test.ts)
reopens a saved eight-pixel square and checks both halves.

### External progressive input

`10u9.6` added `testorig-prog.jpg` from mozjpeg using the original PPM
from `w6m`. The [comparison](../../../test/fixtures/jpeg/PROVENANCE.md#comparing-the-libjpeg-images)
runs in `test/jpeg-real.test.ts`. The first DC-only scan precedes its
AC tables, so this file catches a decoder that requires both tables
before determining which coefficients the scan uses.

## Verification boundaries

Compare [all pixels after redaction](../notes/2026-12-16-redaction-coverage.md#progressive-jpeg-redaction).
Keep this test separate from the [output encoder tests](../../../test/jpeg-progressive.test.ts),
which exercise spectral selection during image optimization.

- No change to `ImageInfo.Decode()` DCT passthrough, extraction, or `Save` (original
  JPEG bytes preserved when an image is not redacted).
- No new runtime dependencies (`node:` built-ins only; the synthetic fixture encoder lives in
  `test/helpers/`).
