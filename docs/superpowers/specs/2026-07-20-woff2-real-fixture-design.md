# Real-world WOFF2 regression fixture — design

Issue: `aspose-pdf-foss-for-ts-da9`. Depends on `6al` (WOFF/WOFF2 ingestion), closed.

## Problem

The WOFF2 tests landed by `6al` (`test/woff.test.ts`) assert against bytes this
repo produced: fixtures from `test/helpers/build-woff.ts`, a null-transform
cross-check, and hand-built golden `glyf`/`hmtx` vectors. That suite cannot see a
shared-convention bug — one where `src/woff.ts` and the test helper agree with
each other and both disagree with the format. `test/fixtures/jpeg/` exists for
exactly this reason on the JPEG side, and it caught a real defect (`parseDAC`
nibble order, `aspose-pdf-foss-for-ts-hof`) that the synthetic round-trip suite
structurally could not.

This adds the same class of guard for WOFF2: bytes from a trusted encoder,
checked in, read back and compared against a known-good sfnt.

## Decisions

### Bytes come from Google's reference encoder, not from the wild

`wawoff2` (npm, 2.0.1, MIT) is the Emscripten build of Google's `woff2`
reference implementation. Encoding a TTF ourselves beats vendoring a downloaded
`.woff2` because it gives us **ground truth**: we hold the exact sfnt the encoder
consumed, so the test can assert what the reconstruction *should* have produced
rather than merely that it parsed.

The encoder is installed one-off and removed. Only its output is committed —
the same shape as the `cjpeg`/magick-wasm/sharp fixtures in
`test/fixtures/jpeg/PROVENANCE.md`. Running the suite needs nothing but the
committed bytes plus `node:zlib` brotli, so the zero-runtime-dependency and
hermetic-test conventions hold.

### The source font is `fonts/LiberationSans-Regular.ttf`

The two small vendored fonts are blind to the hard part of the WOFF2 `glyf`
transform, which splits `glyf` into seven sub-streams:

| Font | Glyphs | Composites | Simple glyphs with instructions | `indexToLocFormat` |
|---|---|---|---|---|
| `StandardSymbolsPS.ttf` | 191 | **0** | **0** | 0 (short) |
| `D050000L.ttf` | 226 | **0** | **0** | 0 (short) |
| `LiberationSans-Regular.ttf` | 2620 | 1076 | 1484 | **1 (long)** |

A font with no composites and no hinting never populates `compositeStream` or
`instructionStream`, and short `loca` never exercises the long-`loca` path. The
small fonts are cheap and would leave the trickiest reconstruction code
untested; the ~120–160 KB fixture buys all three dimensions.

Liberation carries a second advantage: **the ground truth is already in the
tree**. The fixture is one new binary compared directly against
`fonts/LiberationSans-Regular.ttf` — no reference sfnt to commit or keep in sync.

### Assertions are layered, and the layers are measured, not assumed

A WOFF2 round-trip is not guaranteed byte-identical to its input. The encoder
recomputes `loca`, may flip `head.indexToLocFormat`, reorders the table
directory, and glyph padding can legitimately differ. So "matches the original"
must be given a precise, empirically established meaning before the test is
written. See "Measurement pass" below.

## Layout

```
test/fixtures/fonts/
  LiberationSans-Regular.woff2   # the fixture
  PROVENANCE.md                  # encoder, command, hashes, measured table partition
test/woff2-real.test.ts          # the tests
```

`test/fixtures/` is where fixtures live (`jpeg/`, `xfdf/`, `unicode/`), so a
test-only artifact goes there rather than into `fonts/`, which is the curated
home of the Standard-14 substitute faces.

### Licence

The fixture is the same OFL-1.1 font as its source, so `fonts/LICENSE-OFL.txt`
already grants it. `PROVENANCE.md` points at that file rather than duplicating
it. The [package file list](../../../package.json) includes `dist` and
licence notices. The WOFF2 test fixture stays outside the npm package.

## Measurement pass

The [measured partition](../../../test/fixtures/fonts/PROVENANCE.md#liberationsans-regularwoff2)
for `da9` compares the reconstructed sfnt against `fonts/LiberationSans-Regular.ttf`.
All 19 tables survive. Sixteen match exactly. The decoder sets bit 11 in
`head.flags` and recalculates `checkSumAdjustment`. Re-encoding point
deltas and repeated flags changes `glyf` and therefore the offsets in `loca`.
The long offset format stays unchanged. See the [reconstruction checks](../notes/2026-12-18-font-sourcing.md#liberation-sans-reconstruction)
for the current sizes and an independent inspection of the embedded subset.

## Tests — `test/woff2-real.test.ts`

| Test | Asserts |
|---|---|
| Parse | `parseSfnt` accepts the fixture; reconstructed table set matches the original's |
| Byte-exact tables | Every table on the measured byte-identical list equals the original's bytes |
| `glyf` structure | Outlines for 2,620 glyphs, component ID lists for 1,076 composites and instruction bytes for 1,484 simple glyphs |
| `glyf` packing (`8me`) | Require at least the source counts for short x and y deltas and repeated flag runs. The rebuilt table must fit within the original size. |
| `hmtx` | `advanceWidth` and `lsb` for every glyph equal the original's |
| `head` / `maxp` | Check flag bit 11 and long `loca`, compare remaining `head` bytes except the checksum adjustment, and compare `maxp` exactly |
| End-to-end | Reopen and extract `Hamburgefonstiv`. A separate `Hi` PDF must be smaller than 100,000 bytes. |

The suite uses committed files and needs no encoder. A separate
[manual comparison](../notes/2026-12-18-font-sourcing.md#compare-composite-instructions)
checks 849 composite instruction programs (`766r`). The metrics table
here uses the null transform. [Liberation Mono Italic](../../../test/woff2-hmtx-real.test.ts)
exercises the optional `hmtx` transform (`p6p`). [Inspect the two trailing bearings](../notes/2026-12-18-font-sourcing.md#liberation-mono-italic-horizontal-metrics)
directly because the selected character map does not reach either glyph.

## Source changes

[The measurements](../../../test/fixtures/fonts/PROVENANCE.md#woff2-fixtures)
exposed a size regression despite matching outlines. Restoring compact
encoding in `src/woff.ts` reduced the reconstructed table from 346,100
to 266,882 bytes. The original TTF used 269,356 bytes.
The [saved subset comparison](../notes/2026-12-18-font-sourcing.md#compare-the-saved-liberation-sans-subsets)
tracks the effect on `/FontFile2` for a label with a composite glyph.

## Out of scope

**CFF-flavoured (OTF) WOFF2.** This path skips the `glyf` transform.
The [Nimbus Sans regression](../../../test/woff2-cff-real.test.ts)
checks it separately (`spv`). See [the measured `head` fields](../notes/2026-12-18-font-sourcing.md#nimbus-sans-reconstruction)
and the independent bearing check for CFF paths.

## Risks

| Risk | Response |
|---|---|
| ~120–160 KB binary in the tree | Accepted; no smaller font provides composite + instruction + long-`loca` coverage |
| Measurement shows wide deviation, degrading the byte-exact and `head`/`maxp` tests toward semantic-only | Acceptable and documented — that would be a fact about the encoder, not a weakened test |
| `wawoff2` must run once on the build host | One-off at authoring time; the suite never needs it again |

## Success criteria

- `test/woff2-real.test.ts` passes against committed bytes, with no network or optional tooling.
- `PROVENANCE.md` records encoder version, exact command, SHA-256 of input and output, and the measured table partition with reasons.
- `npm run typecheck` and `npm test` green.
- CFF-flavoured WOFF2 has separate regression coverage.
