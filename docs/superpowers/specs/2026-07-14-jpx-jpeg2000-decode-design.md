# JPXDecode (JPEG 2000) image decoding — design

> `kec` · [Compare encoded bytes, colour samples and rendered pixels](../notes/2026-12-16-jpx-acceptance.md#compare-encoded-bytes-and-decoded-samples).
> The centre pixel alone misses differences in the lossy RGB fixture.

> **Historical design from July 2026.** For current support and limitations,
> see the [JPEG 2000 guide](../../../README.md#jpeg-2000-decoding) and the
> [December acceptance results](../notes/2026-12-16-jpx-acceptance.md).

**Issue:** `aspose-pdf-foss-for-ts-kec` — Image decode: JPXDecode (JPEG 2000)
**Date:** 2026-07-14
**Status** Implemented. [Check the original fixtures](../notes/2026-12-16-jpx-acceptance.md#check-the-original-decoder).

## Goal

Issue `kec` added JP2 and bare J2K decoding to `ImageInfo.Decode()`
and the rendering paths. [The implementation plan](../plans/2026-07-14-jpx-jpeg2000-decode.md)
records the baseline. The interfaces below include the later extensions.

## Coverage

The original scope covered a single tile, default precincts, gray
and RGB images, all five progression orders, multiple quality layers
and reversible 5/3 and irreversible 9/7 transforms.

The [extension suite](../notes/2026-12-16-jpx-acceptance.md) covers
multiple tiles and tile-parts, custom precincts, Maxshift ROI, signed
and subsampled components, palette expansion and channel definitions.
The current decoder also handles CMYK. It scales source samples of
1 to 16 bits across the 8-bit output range.

## Architecture

New modules, mirroring the granularity of `jpeg.ts` but split because the EBCOT
entropy path is large. Each has one clear purpose and a narrow interface.

| Module | Responsibility | Isolated test |
|---|---|---|
| `jpx.ts` | Internal `decodeJpx` parses markers and orchestrates decoding. | [End-to-end tests](../../../test/jpx.test.ts) |
| `jp2.ts` and `jpxsamples.ts` | Container, channel mapping, component resampling and output samples | [Channels](../../../test/jpx-channels.test.ts) |
| `jpxgrid.ts`, `jpxheaders.ts` and `jpxparams.ts` | Tile geometry, packet headers and coding parameters | [Geometry](../../../test/jpx-geometry.test.ts) and [overrides](../../../test/jpx-overrides.test.ts) |
| `jpxmq.ts` | MQ arithmetic decoder (ISO/IEC 15444-1 Annex C): Qe probability table (47 states), `INITDEC`/`DECODE`/`RENORMD`/`BYTEIN`. | ISO Annex test vector |
| `jpxt1.ts` | EBCOT Tier-1: code-block bit-plane decode — significance-propagation, magnitude-refinement, and cleanup passes; context formation, sign coding, run-length in cleanup. Produces quantized subband coefficients. | synthetic code-block |
| `jpxt2.ts` | EBCOT Tier-2: tag-tree (quad-tree) decode, packet-header parsing (code-block inclusion + zero-bit-plane trees, pass counts, length signalling), and the packet iterator over the five progression orders across layers/resolutions/subbands/precincts. | tag-tree + iterator units |
| `jpxwavelet.ts` | Inverse DWT: 5/3 and 9/7 lifting, applied 2D per resolution level, with LL/HL/LH/HH subband reassembly. | lifting round-trip |

### Public output type

```ts
export interface JpxImage {
  width: number;
  height: number;
  comps: number;       // colour channels only
  data: Uint8Array;    // width * height * comps bytes, row-major
  bitDepth: number;    // original precision of the first component
  alpha?: Uint8Array;  // one byte per pixel
  premultiplied?: boolean;
  recovery?: JpxRecovery;
}
```

`data` layout matches the interleaved-sample convention already produced by
`decodeJpeg().data`, so downstream color handling in `raster.ts` is uniform.

## Data flow

```
PDF stream bytes after unwrapping filters preceding JPXDecode
  │
  ▼  jpx.ts: detect JP2 box wrapper vs bare codestream → extract codestream
  ▼  jpx.ts: parse markers → Codestream { image size, component precision/sign,
  │          COD/COC (progression, #layers, #levels, code-block size, wavelet,
  │          precincts), QCD/QCC (quantization) }
  │
  ▼  jpxt2.ts: iterate packets (progression order) → per code-block:
  │            coded byte segment, coding-pass count, zero bit planes
  ▼  jpxt1.ts: MQ-decode each code-block → quantized coefficients per subband
  ▼  dequantize (9/7: reconstruction step sizes from QCD/QCC; 5/3: none)
  ▼  jpxwavelet.ts: inverse DWT per component → component sample planes
  ▼  inverse multiple-component transform (RCT / ICT) when COD signals it
  ▼  DC level shift (+2^(bitDepth-1) for unsigned components)
  ▼  map channels, scale to 8 bits and interleave colour samples
  │
  ▼  JpxImage with optional separate alpha and recovery information
```

## Integration points

- [ImageInfo](../../../src/image.ts) delegates to [imagedecode.ts](../../../src/imagedecode.ts).
  `Decode()` returns only `data`. `DecodeJpx(options?)` returns the full
  result. Both use the codestream grid.
- [Rendering and export](../../../README.md#jpeg-2000-decoding) interpret
  `/SMaskInData` and PDF masks. The sample APIs return the stored colour
  values, including associated colour when declared.
- The package exports `JpxImage`, `JpxDecodeOptions` and `JpxRecovery`.
  `decodeJpx` remains internal.

## Error handling

Unsupported features such as derived quantization, more than four
codestream components and precision above 16 bits can raise
`UnsupportedFeatureError`. Malformed streams and truncated packets
can raise `PdfParseError`. [Recovery](../../../README.md#recover-a-truncated-jpeg-2000-image)
is opt-in through `DecodeJpx` and preserves completed packets. Resource
limits still apply.

## Testing

### Unit (hand-computed / spec vectors, no external fixtures)
- `jpxmq`: decode the ISO/IEC 15444-1 Annex C test byte sequence, assert the
  documented decoded-bit output.
- `jpxt2` tag-tree: encode-free structural cases with known packet headers.
- `jpxwavelet`: forward (simple reference in the test) → inverse round-trip for
  both 5/3 and 9/7 recovers the input within tolerance (5/3 exactly).
- `jpx` marker parser: a hand-built `SIZ`/`COD`/`QCD` byte blob parses to the
  expected `Codestream` fields.

### Integration (embedded base64 fixtures)
`test/helpers/jpx-fixtures.ts` holds base64 codestreams. Cases:
1. 5/3 lossless grayscale → **exact** sample match.
2. 9/7 lossy RGB → match within a tolerance.
3. Multi-layer codestream → decodes to full quality.
4. An alternate progression order (e.g. RPCL) → same image as the LRCP variant.
5. JP2 box wrapper vs bare codestream of the same image → identical samples.

### PDF-level
- [The rendering test](../../../test/jpx-render.test.ts) embeds a ramp
  with `buildSingleImagePdfWithCm` from [the image helpers](../../../test/helpers/build-image-pdf.ts).
- Compare decoded samples, then check the rendered gradient.

### Fixture generation pipeline (offline, one-time; preserves zero runtime deps)
Use the regeneration instructions in [the generator](../../../scripts/gen-jpx-fixtures.mjs).
It loads `@cornerstonejs/codec-openjpeg` only for offline fixture creation.
[The re-layering script](../../../scripts/jpx-relayer.mjs) creates multi-layer
inputs and the generator checks them against OpenJPEG before writing.
For `pol`, check the [three-layer fixture hashes and reference samples](../../../test/fixtures/jpx/PROVENANCE.md#three-quality-layers).
Then [compare LRCP and RPCL through a PDF rewrite](../notes/2026-12-16-jpx-acceptance.md#compare-layer-counts-through-pdf-and-png)
and verify exported and rendered pixels.
Only the complete decode has a sample guarantee for these two inputs.
The [extension corpus](../../../test/fixtures/jpx/PROVENANCE.md) is maintained
separately. Local tests use the checked-in bytes.

## Documentation

The [public guide](../../../README.md#jpeg-2000-decoding) covers sample
layout, opacity, masks, compression boundaries and strict decoding.

## Effort & phasing

The original implementation proceeded from the codec primitives to
page-level checks.

1. `jpxmq` — MQ decoder + ISO vector test.
2. `jpxwavelet` — inverse 5/3 and 9/7 + round-trip tests.
3. `jpxt1` — Tier-1 code-block decode + synthetic tests.
4. `jpxt2` — tag-trees, packet parsing, progression iterator + unit tests.
5. `jpx` — container + marker parse + pipeline orchestration; first end-to-end
   fixture (5/3 lossless gray).
6. Remaining fixtures (lossy, multi-layer, progression, JP2 vs raw).
7. Integration: `image.ts`, `raster.ts`, `pagerender.ts`, PDF-level test, README.

The [acceptance notes](../notes/2026-12-16-jpx-acceptance.md) separate
the `kec` fixtures from the subsequent `u2lw` corpus.
