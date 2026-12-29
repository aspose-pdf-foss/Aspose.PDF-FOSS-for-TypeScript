# SVG Transparency Golden Verification — Design

> `0k7` added Chrome reference images cross-checked with resvg.
> See the [current SVG checks](../notes/2026-12-18-page-rendering.md#svg-transparency-checks).
> `sel` added [four probes for nested clips](../../../test/fixtures/svg/PROVENANCE.md#check-the-nested-clip).
> The lower-right probe checks chaining. The upper-left one catches `cul`.
> `otk` added the [stroke and isolated blend references](../notes/2026-12-18-page-rendering.md#check-the-stroke-and-blend-references-after-saving).
> The mirrored blend case added in `7wg` detects accidental isolation.

Issue: `aspose-pdf-foss-for-ts-0k7`. Follows `a6i` (render transparency) and its
spec, `2026-07-21-render-transparency-design.md`.

## Problem

Tests of SVG syntax alone could miss a disagreement between the PDF
rasterizer and an SVG viewer. The [fixture record](../../../test/fixtures/svg/PROVENANCE.md)
lists the committed results and remaining gaps.

The initial investigation covered three areas.

1. **Mask luminosity.** PDF computes luminosity as `0.3R + 0.59G + 0.11B` on
   device values. SVG 1.1 masks default to `linearRGB` colour interpolation, and
   CSS `mask-type: luminance` specifies Rec.709 coefficients. Both the
   coefficients and the working space may differ. The black-and-white
   fixture cannot distinguish these effects. See the [proposed colour
   probes](../../../test/fixtures/svg/PROVENANCE.md#what-the-probes-distinguish).
2. **Tiling patterns.** The first comparison exposed a [double transform](../../../test/fixtures/svg/PROVENANCE.md#tiling-patterns-rendered-empty--fixed).
   The accepted fixtures now check tile phase, an offset clip and
   a patterned stroke.
3. **Group isolation.** The original half-opacity case already creates
   a stacking context. [`vp8`](2026-07-21-isolated-group-blend-design.md)
   added an inner Multiply at full opacity. `k01` replaced the inert
   presentation attribute with the CSS property `isolation:isolate`.

## Approach

Move the renderer out of the test run and into a manual generator, following the
existing `gen:fonts` / `gen:ucd` precedent: a script produces committed
artifacts out of band, and the suite consumes them with no new dependency.

The oracle is **a real SVG engine versus our own rasterizer**. `src/raster.ts`
composites blend modes and soft masks directly from the PDF semantics; a browser
composites our emitted markup. These are independent implementations of the same
math, so agreement is evidence and disagreement localizes to one side. This
satisfies the repo rule that a differential test must not run both sides through
the same code.

## Components

### `scripts/gen-svg-goldens.ts`

Run [the generator](../../../test/fixtures/svg/PROVENANCE.md#verify-current-output)
outside the suite. Chrome and resvg render the current `ToSvg()` string.
The generator checks both engines against the probes and each other
before writing Chrome's PNG. Inspect each `SKIP` because an older PNG
can remain on disk.

### `test/fixtures/svg/`

Committed goldens plus `PROVENANCE.md` in the established house style: producer
and version, exact command, SHA-256 of every PNG, and an explicit statement of
what the fixture does **not** cover.

### `test/svg-golden.test.ts`

Per fixture: `page.ToImage()`, decode both PNGs, compare on two axes.

- **Interior samples, ±2/255.** Named sample points inside large flat-color
  regions, where the composite result is a mathematical constant. This is the
  transparency math, and it is immune to antialiasing.
- **Whole image, loose budget.** Per-pixel delta plus a maximum fraction of
  failing pixels, sized to catch gross geometry drift — a mis-phased pattern
  lattice, a mask resolved in the wrong space — without edge antialiasing
  consuming the budget.

### `test/helpers/decode-png.ts`

PNG → RGBA for the test side: `node:zlib` inflate plus PNG unfiltering, mirroring
the logic already in `src/predictor.ts`. `ToImage` returns PNG bytes as well, so
one decoder serves both sides of the comparison.

## Coverage

The [fixture list](../../../test/helpers/svg-golden-fixtures.ts) includes the following cases.

| Fixture | Covers |
|---|---|
| `luminositySoftMaskPdf` | Black and white mask coverage. Distinguishing channel weights requires a coloured sample. |
| `tilingPatternPdf`, `tilingPatternOffsetClipPdf`, `strokePatternPdf` | `patternTransform` vs the device-space covering rect, lattice phase, clip interaction |
| `isolatedGroupPdf` and `nonIsolatedGroupPdf('absent')` | Group opacity 0.5 over overlapping fills with and without explicit isolation |
| `nestedClipPdf` | Intersection of asymmetric clips, including areas inside just one clip |
| `isolatedBlendGroupPdf(true)` and `isolatedBlendGroupPdf(false)` | Cyan vs green at full opacity with an inner Multiply |
| `constantAlphaPdf` | A red fill at `/ca 0.5`. The fixture sets `/CA` too but draws no stroke. |
| `blendModePdf(mode)` | Seven blend modes with interior probes. Three pairs produce identical pixels on this input. |

Those builders were written for markup-shape assertions, so some lack wide flat
interiors. Where that is true, add golden-specific builders alongside them in the
same helper file rather than reshaping builders the current tests depend on.

## Scope of fixes

Divergences whose fix is contained to emission in `src/svgrender.ts` — forcing
`color-interpolation` on the mask, adjusting the covering rect — are fixed here.
Anything requiring structural rework becomes its own bd issue referencing the
failing golden. Every divergence is recorded in `PROVENANCE.md` regardless of
which side of that line it falls on.

## Testing

[Mutation checks](../../../test/fixtures/svg/PROVENANCE.md#mutation-checks)
separate changes to PDF buffering from changes to SVG emission.
Removing the buffer for an isolated inner blend fails the offline pixel
comparison. Changes to CSS need a fresh render in both engines.

## Risk

The design's value depends on the goldens staying regenerable. If
`gen-svg-goldens.ts` bit-rots against a future Chrome, the committed PNGs become
unfalsifiable frozen bytes that no one can reproduce or challenge. Pinning exact
tool versions in `PROVENANCE.md` mitigates this; it does not cure it.
