# Gradient stroke paint in `PageGraphics` — design

> [Two-pass drawing example](../../../README.md#draw-a-gradient-stroke)
> · [Saved pixel and graphics state checks](../notes/2026-12-18-authoring.md#gradient-strokes)
> [Fill a path with a gradient](../../../README.md#fill-a-path-with-a-gradient)
> · [Compare colour and alpha stops](../notes/2026-12-18-authoring.md#compare-colour-and-alpha-stops)

Issue: `aspose-pdf-foss-for-ts-menf`, the last follow-up filed by
`2026-07-30-axial-gradient-fill-design.md` (epic `lqp5`).
Date: 2026-08-04.

## Stroke rendering

A gradient stroke uses `/Pattern CS` and `/<key> SCN` with the same
`shadingPattern()` as a fill. The [renderer](../../../src/pagerender.ts)
calls `clipToStroke` to restrict the shading to the outline. Fill and
stroke have separate alpha constants (`ca` and `CA`) and share one soft mask.
On a [template with gradient lettering](../notes/2026-12-18-page-rendering.md#compare-a-wordmark-at-two-sizes),
the stroke clip follows the underline. The glyph clip ends with the
text run. Both gradients scale with the placement.

## Scope

`PageGraphics.setStrokeGradient(g: Gradient)` — axial and radial, uniform and
varying stop alpha, symmetric with `setFillGradient` in every respect the two can
be symmetric in.

Before `menf`, a translucent gradient fill also faded strokes. A uniform
opacity below one now writes only `ca` for fills or `CA` for strokes.
`setOpacity` continues to set both channels.

## Module boundaries

```
src/pagecontent.ts   registerExtGStateIn selects channels in the target resources
src/graphics.ts      VectorGraphics shares gradientPaint and the mask guard
                     between page and coloured tile builders
```

No new module. `gradient.ts` is untouched — it is already paint-agnostic, which
is the property that makes this issue small.

## Alpha channels

```ts
export type AlphaChannel = 'both' | 'fill' | 'stroke';

export function registerExtGState(
  doc: Document, page: Page, opacity: number, channel: AlphaChannel = 'both',
): string
```

`'fill'` writes `/ca`, `'stroke'` writes `/CA`, `'both'` writes both. This
page helper delegates to [registerExtGStateIn](../../../src/pagecontent.ts),
which also accepts a tile's resource dictionary.

Match both the presence and the values of `ca` and `CA` before reusing a
graphics state. For example, `<< /ca 0.5 >>` would leave stroke opacity
unchanged when the caller asked for `setOpacity(0.5)`. Check key presence
on the raw dictionary because `doc.resolve(undefined)` returns `null`.

Skip states containing `/SMask` when looking up a plain opacity. Mask
states also have `ca = CA = 1`, so reusing one for `setOpacity(1)` could
install an unrelated mask.

A single stop, zero-length axis or zero radius selects the last stop's
colour and opacity. In this case and for a uniform ramp, opacity below
one replaces the earlier constant in that channel. An opaque stop or
opaque ramp leaves earlier opacity settings in force. A varying ramp
sets **both** constants to one and installs its luminosity mask.

## One core, two entry points

`setFillGradient` and `setStrokeGradient` differ in exactly three things:
operator case (`cs`/`scn` vs `CS`/`SCN`), the degenerate solid (`rg` vs `RG`),
and the alpha channel. Everything else — validation, normalization, the
degenerate predicate, the shading twins, pattern registration, the soft mask — is
shared. So the shipped body becomes:

```ts
private gradientPaint(g: Gradient, ch: PaintChannel, m?: Matrix): this
setFillGradient(g: Gradient): this   { return this.gradientPaint(g, 'fill'); }
setStrokeGradient(g: Gradient): this { return this.gradientPaint(g, 'stroke'); }
```

Writing a second copy is the main thing this design exists to prevent: the fill
path already carries three invariants (default-space coordinates, the inverse-CTM
mask matrix, per-stop opacity on the degenerate collapse) that a parallel
implementation would have to re-derive, and a later fix to one would silently
miss the other.

## The live-soft-mask guard

An `/ExtGState` holds **one** `/SMask`, and it masks fill and stroke alike —
there is no per-channel split the way `ca`/`CA` gives one. So a varying-alpha
fill gradient followed by a varying-alpha stroke gradient loses the first mask
entirely, and a `fillStroke()` paints the fill through the *stroke's* ramp. The
fix is to paint in two operations, the split `svgdraw.ts` already makes in
`resolvePaint`/`gsOps`.

`VectorGraphics` tracks which channel has selected a mask since the
last paint. The [two-line check](../notes/2026-12-18-authoring.md#check-the-stroke-after-a-fade)
distinguishes this guard from the mask in the PDF graphics state.

```ts
private liveMask?: 'fill' | 'stroke';
```

- Set when a varying-alpha gradient registers its mask.
- Each paint operator clears the guard and consumes the path. The PDF
  mask can still affect later shapes until replaced or restored.
- Saved and restored with the CTM. The stack becomes `{ ctm, liveMask }[]`, so a
  `restore()` returns to whatever was live at the matching `save()`.
- Setting the **other** channel's mask while one is live throws
  `UnsupportedFeatureError` naming the fix. Setting the **same** channel's again
  is legal: nothing was painted through the mask being replaced.

```ts
g.setFillGradient(varyingA);
g.setStrokeGradient(varyingB);   // throws
```
```ts
g.save().setFillGradient(varyingA).rect(72, 600, 240, 80).fill().restore();
g.save().setStrokeGradient(varyingB).rect(72, 600, 240, 80).stroke().restore();
```

Use separate builders for the two examples. The first call pair throws
after [registering the second pattern](../notes/2026-12-18-authoring.md#check-resources-after-a-mask-conflict)
(`mgq9`). The second example draws the rectangle twice and restores the
original graphics state after each paint.

## Inherited invariants

The [scaled chart](../notes/2026-12-19-reflow-figures.md#check-a-line-chart-on-a-layer)
checks both the gradient and its mask.

- **Gradient coordinates are in the page's DEFAULT user space and ignore the
  CTM** (PDF 32000-1 §8.7.3.1). A `transform()` moves the path, not the ramp.
- **The soft-mask group gets the inverse CTM as its `/Matrix`** (§11.6.5.2),
  since the mask renders under the CTM in force where its `gs` runs while the
  shading pattern it twins is pinned to the default space.

A third is stroke-specific and worth stating once: the ramp is pinned to page
space, not to the stroke's own path, so a gradient stroke's colour at a point
depends on where that point *is* and not on how far along the outline it lies.
That is what PDF's shading patterns are; a ramp that follows a path is a
different feature and is not this one.

## Testing

**`test/graphics.test.ts`** — a `PageGraphics.setStrokeGradient` describe
mirroring the fill one, reusing its `pageResource` / `extGState` / `maskShading`
helpers:

- `/Pattern CS` and `/P0 SCN` emitted; the page `/Resources /Pattern` entry
  resolves to a `PatternType 2` with a `ShadingType 2` and the right `/Coords`.
- Radial: `ShadingType 3`.
- Both degenerate collapses (fewer than two stops, zero-length axis / zero
  radius) emit `RG`, allocate no pattern, and take the single stop's own opacity.
- Uniform alpha writes `<< /CA a >>` **and no `/ca`**; the fill side gets the
  mirrored assertion, pinning the `ca`-only correction.
- Varying alpha produces the `/SMask` ExtGState over the `/DeviceGray` twin.
- A gradient rejected by input validation leaves the document byte-identical.
  The pending-mask conflict happens later (`mgq9`).
- The CTM invariant: a `transform()` before the call does not move the `/Coords`.
- The guard throws on `fill-then-stroke` and does not throw when a paint op
  separates them.

The [render tests](../../../test/graphics-gradient-render.test.ts) reopen
a thick horizontal line and a radial circle. Check colours on the outline
and unpainted pixels outside the stroke.

**Mutation check.** Per CLAUDE.md, passing on the first run is not evidence.
Break each path deliberately and confirm the suite goes red: swap the `/Coords`
endpoints, emit lowercase `scn` on the stroke path, write `ca` where `CA`
belongs, and remove the live-mask guard.

## Docs

The [public example](../../../README.md#draw-a-gradient-stroke) compares
opaque, uniformly translucent and varying stop opacities.
