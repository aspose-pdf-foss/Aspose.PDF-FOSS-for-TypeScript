# JPX Multi-Layer Quality-Layer Fixture — Design

> **Historical design from July 2026.** For current support and limitations,
> see the [JPEG 2000 guide](../../../README.md#jpeg-2000-decoding) and the
> [December acceptance results](../notes/2026-12-16-jpx-acceptance.md).

**Issue:** aspose-pdf-foss-for-ts-pol · JPX: add multi-layer quality-layer test fixture
**Date:** 2026-07-20
**Parent:** kec (Image decode: JPXDecode) — closed

## Implemented coverage

Issue `pol` added [two three-layer codestreams](../../../test/fixtures/jpx/PROVENANCE.md#three-quality-layers)
and [decoder assertions](../../../test/jpx.test.ts). Both inputs are
16 × 16 lossless LRCP streams. The grayscale and RGB cases check the
declared count and all decoded bytes. See the [PDF image API comparison](../notes/2026-12-16-jpx-acceptance.md#verify-three-quality-layers).
The [render and export checks](../notes/2026-12-16-jpx-acceptance.md#compare-layer-counts-through-pdf-and-png)
include an additional RPCL stream with the same length as the LRCP RGB fixture.

The original single-layer inputs could not exercise repeated contributions
to a code-block. The [Tier-2 decoder](../../../src/jpxt2.ts) must carry
inclusion state, length coding and accumulated passes and bytes across
packets. The fixtures check the combined result. They do not measure
branch coverage or require useful previews at intermediate layers.

## Fixture selection in July 2026

The premise recorded on `kec` was re-verified rather than assumed.

Unpacking `@cornerstonejs/codec-openjpeg@1.3.0` and extracting the embind symbol
table from `openjpegwasm.wasm` gives the full encoder surface:

```
setBlockDimensions  setCompressionRatio  setDecompositions  setDownSample
setImageOffset      setNumPrecincts      setPrecinct        setProgressionOrder
setQuality          setTileOffset        setTileSize
```

There is no `setNumLayers`. The wrapper pins `tcp_numlayers` to 1. `getNumLayers`
exists, but on the **decoder** — which matters later.

The alternative encoders were unavailable in the original environment.
The conformance samples considered then also used tiles or subsampling,
outside the July decoder's scope. Later [decoder tests](../../../test/fixtures/jpx/PROVENANCE.md)
cover tile geometry and subsampled components separately.

## Approach: an offline re-layering transcoder

Rather than encode from samples, take a codestream the WASM encoder already
produced and **redistribute its existing code-block data across N layers**. No new
runtime dependency, no toolchain build, and the output stays inside the supported
envelope (one tile, one precinct, no sub-sampling).

### Why an arbitrary split is legal

In default mode — no `TERMALL`, no bypass — all coding passes of a code-block form
a **single MQ codeword segment**. A real encoder chooses layer boundaries at
rate-distortion-optimal truncation points and knows the byte length of each pass
prefix. A transcoder splitting an already-encoded segment does not.

This does not threaten the fixture, because the decoder concatenates per-layer
chunks (jpxt2.ts:165-170) and then runs the accumulated pass count over the
reassembled bytes. **Total passes and total bytes are preserved by any split**, so
a fully-decoded multi-layer stream is bit-identical to its single-layer source
regardless of where the cuts fall.

What an arbitrary split *does* forfeit is meaning for a partially-received stream:
truncate at a non-optimal offset and the surviving passes decode to noise, not to
a coarser image. The fixture therefore asserts nothing about intermediate layers,
and the generator documents the cut points as arbitrary-but-legal.

### Scope boundary

Out of scope, deliberately: truncated-stream decode tests (no sound quality claim
available, per above), and any change to `src/`. This issue adds coverage for code
that already exists; if the tests fail, that is a separate bug to file.

## Components

### `scripts/jpx-relayer.mjs` (new)

Offline, dev-only, never shipped or imported by `src/`. Single entry point:

```js
relayer(j2kSingleLayer, nLayers) -> j2kMultiLayer
```

**Self-contained**, not importing `dist/jpxt2.js`. `scripts/gen-jpx-fixtures.mjs`
is standalone plain `.mjs` whose documented workflow is `npm install` the codec →
`node script` → `npm uninstall`; adding an `npm run build` prerequisite adds a
failure mode to a script run perhaps once a year. Cost is roughly 90 duplicated
lines of `Bio` and `TagTree`. Accepted.

Three stages:

1. **Parse.** Walk the main header, then run a tier-2 packet parse over the tile
   data, recovering per code-block `{ zeroBitPlanes, passes, segment }`. Mirrors
   `readPacket` (jpxt2.ts:134-173) and the geometry built by `buildComponent`
   (jpxt2.ts:90).

2. **Split.** Use the minimum of the requested layers, pass count and
   segment byte length as the number of contributing layers. Divide
   passes and bytes independently among those layers. The first layers
   get any remainder. Every contribution includes at least one pass
   and one byte. An excluded block stays excluded.

3. **Emit.** Follow the input progression order. Both committed
   three-layer streams use LRCP. The [RPCL test](../../../test/jpx-relayer.test.ts)
   checks a different packet order. For each packet, encode inclusion
   and zero bit planes with tag trees. Signal the first contributing
   layer for each block. Write the pass count and increase `lblock`
   until the length fits `lblock + floor(log2(passes))` bits. The bit
   writer emits the header most significant bit first, stuffs bits
   after `0xFF` and aligns to a byte boundary before the packet body.

**Rewrite.** The script copies the main header, patches the COD layer
count read by [jpxparams.ts](../../../src/jpxparams.ts), replaces the tile
data, recomputes `Psot` and emits EOC.

### `scripts/gen-jpx-fixtures.mjs` (modified)

Gains a lossless RGB **LRCP** encode (`progression: 0`) as the RGB source — the
existing lossless RGB fixture is RPCL — then calls `relayer(..., 3)` on it and on
the existing lossless gray source.

Three layers let a code-block contribute again after its first two
packets. The tests compare the fully assembled samples.

### The validation gate

After transcoding, each stream is decoded through the WASM OpenJPEG **decoder**
(the generator's existing `decode()` helper) and asserted equal to the source
samples. The generator throws and writes nothing if this fails.

This is the point of leverage the decoder/encoder asymmetry gives us. The chosen
approach means our packet writer is checked by our packet reader, where a shared
misreading of Annex B.10 would pass silently. Routing the bytes through OpenJPEG
first means an independent implementation must accept them before the fixture is
ever committed.

### `test/helpers/jpx-fixtures.ts` (regenerated)

Adds `multilayer_gray_j2k`, `multilayer_rgb_j2k`, `multilayer_rgb_rgb`.
`multilayer_gray_j2k` reuses the existing `lossless_gray_rgb` as ground truth,
since re-layering is sample-preserving.

### `test/jpx.test.ts` (modified)

Two cases in the existing `decodeJpx end-to-end` block, matching its style:

- `'multi-layer (3 quality layers) grayscale decodes exactly'` — bit-exact
  `toEqual` against `lossless_gray_rgb`.
- `'multi-layer (3 quality layers) RGB decodes exactly'` — bit-exact against
  `multilayer_rgb_rgb`.

Each also asserts `parseCodestream(fixture).cod.layers === 3`. Without it, a
regeneration that silently produced a single-layer stream would leave both tests
passing while covering nothing — the exact failure this issue exists to end.

## Verification

- `npx vitest run test/jpx.test.ts` — new cases green.
- `npm test` and `npm run typecheck` — both green before close.
- [Re-layering tests](../../../test/jpx-relayer.test.ts) exercise packet
  writing, alternate layer counts and rejection of an already layered input.
