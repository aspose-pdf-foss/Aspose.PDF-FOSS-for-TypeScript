# Real-World JPEG Regression Fixtures — Design

> `fdcy.4–5` cover centred chroma sampling and standalone SOF3 at 2–16 bits.
> See the [verification guide](../notes/2026-12-17-scanned-images-and-embedded-fonts.md).
> The [copied stream comparison](../../../test/fixtures/jpeg/PROVENANCE.md#compare-copied-jpeg-streams)
> distinguishes equal rendered samples from identical encoded streams.

**Issue:** aspose-pdf-foss-for-ts-w6m · Real-world JPEG regression fixtures from a trusted encoder
**Date:** 2026-07-17

## Purpose

Before `w6m`, the JPEG decoder relied on in-tree builders. A builder
and decoder can agree on the same incorrect convention. A committed
stream from another encoder tests that assumption independently.
`testimgari.jpg` exposed exactly this problem with the order of the
DC conditioning limits.

Keep the test suite offline and dependency-free at runtime. The first
fixtures came directly from libjpeg-turbo. Later cases use external
encoders once, during fixture creation, and keep the exact inputs
beside their output. See the [fixture record](../../../test/fixtures/jpeg/PROVENANCE.md)
for versions, commands, hashes and source images. These are decoder
checks. See the [encoder design](2026-07-15-jpeg-encoder-design.md#known-blind-spot)
for the scope of round trips.

## Source

**libjpeg-turbo `testimages/`**, pinned by commit. Three JPEGs of one 227×149
image, plus that image uncompressed:

| File | Size | Frame | Role |
|---|---|---|---|
| `testorig.jpg` | 5,770 B | SOF0 baseline, JFIF APP0, 4:2:0, IDs 1/2/3 | primary baseline fixture |
| `testimgint.jpg` | 5,756 B | SOF0 baseline, 4:2:0 | second encoder config, same image |
| `testimgari.jpg` | 5,126 B | SOF9 arithmetic + DAC, 4:2:0 | arithmetic fixture (green since `hof`) |
| `testorig.ppm` | 101,484 B | P6 227×149 maxval 255 | **ground truth for all three** |

`testorig.ppm` supplies the uncompressed RGB pixels for all three files.
The later progressive case uses the same source. Measure lossy error
against those pixels and keep the measurements separate from the
acceptance bounds.

### Licensing and placement

Vendored to `test/fixtures/jpeg/` with two files alongside:

- `LICENSE-IJG.txt` — upstream's `README.ijg`, **verbatim**. IJG licence
  condition (1) requires that README be included "with this copyright and
  no-warranty notice unaltered"; copying it byte-for-byte discharges that with
  no judgement call.
- `PROVENANCE.md` — our notes: upstream URL, pinned commit, per-file SHA-256,
  and the source-vs-reference-decode fact. Kept separate precisely so the
  licence file stays unaltered.

This follows established house practice rather than inventing any:

- `fonts/` already vendors 12 Liberation TTFs (~300 KB *each*, dwarfing this
  fixture set) with `LICENSE-OFL.txt` and `LICENSE-URW-AGPL.txt` beside them.
- `test/fixtures/unicode/BidiCharacterTest.txt` is already a committed
  third-party conformance fixture.

Redistribution scope is narrow: `package.json` declares `files: ["dist"]`, so
test fixtures never enter the npm tarball.

Assets are committed directly, with **no generator script**. `scripts/gen-ucd.mjs`
fetches into a gitignored cache because the UCD is versioned data that gets
refreshed; these fixtures are frozen bytes pinned to a commit and must never
change silently — a regression fixture that re-downloads is not a regression
fixture. This matches how `fonts/` vendors.

## Assertions

[`readPnm`](../../../test/helpers/read-pnm.ts) reads binary P5 and P6
and returns `magic`, `width`, `height`, `max` and `data`.
[`jpeg-real.test.ts`](../../../test/jpeg-real.test.ts) checks the frame
dimensions, component count, mean and maximum absolute error and the
fraction of samples within eight levels of the original. The baseline
checks also compare the flat corner exactly and the two decodes against
each other. Use the [current measurements and thresholds](../../../test/fixtures/jpeg/PROVENANCE.md#comparing-the-libjpeg-images)
after changes to colour reconstruction. The original 1.365 and 1.428
means used repeated chroma samples.

For the [public page rendering comparison](../../../test/fixtures/jpeg/PROVENANCE.md#compare-the-saved-page-with-the-source)
strip alpha at scale 1 before comparing against the source. Only
`testimgint.jpg` provides an exact baseline match for the arithmetic file.

## What this found

Before `hof` the arithmetic stream diverged after the first 32 pixels
(two minimum coded units). Of 504 blocks, 401 decoded flat. The mean
absolute error was 112.67 and the maximum was 236. Cb and Cr already
shared their statistics correctly by table index.

### Resolution (hof, 2026-07-17)

The decoder and test builders reversed the DC conditioning limits.
In `0x10` the low nibble gives L = 0 and the high nibble gives U = 1.
Swapping them changed the DC context and desynchronized the decoder.

Both of our JPEG builders wrote that byte as `(L << 4) | U` — the *same* swap —
which is why the round-trip suite stayed green: the fixtures never disagreed with
the parser. This is the shared-convention blind spot the spec predicted, landing
in a place nobody was looking. It survived because the DAC marker is optional and
our builders only emitted one for *non-default* conditioning, while libjpeg emits
one on every arithmetic frame.

The pixel-tolerance assertion is a soft check, so the fix was verified against a
much sharper oracle: re-encoding the arithmetic decoder's output reproduces
libjpeg's entire 4,921-byte entropy stream byte-for-byte. The guard against
regression is a direct `parseDAC` unit test in `jpeg.test.ts` asserting the
nibble order against the wire format rather than against our own writer.

With the current chroma interpolation, [the explicit and implicit DAC
defaults](../notes/2026-12-17-scanned-images-and-embedded-fonts.md#compare-explicit-and-implicit-dac-defaults)
both give an exact match to `testimgint.jpg`. Reversing just the two
DC values changes 99,585 samples. The measurements above describe the
original decoder.

## Coverage after w6m

- `hof` corrected the parser and the two builders. The arithmetic
  regression runs alongside both baseline files.
- `ehd` added two mozjpeg baselines with separate 61 × 37 sources.
  [Check gray and RGB samples](../../../test/fixtures/jpeg/PROVENANCE.md#grayscale-and-444-sample-checks)
  to cover component order and partial edge blocks without chroma
  upsampling. [Reopen both as PDF images](../notes/2026-12-17-scanned-images-and-embedded-fonts.md#grayscale-and-colour-baselines)
  to distinguish encoded bytes from rendered pixels.
- [`66o`](2026-07-17-jpeg-cmyk-fixture-design.md) added Adobe APP14
  transforms 0 and 2 over one authored CMYK source.
- `10u9.6` added progressive SOF2 over `testorig.ppm`. `ka3t` added
  [lossless and hierarchical references](../../../test/fixtures/jpeg/PROVENANCE.md#files-and-mode-checks).
