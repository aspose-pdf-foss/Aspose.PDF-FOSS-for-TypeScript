# Knockout transparency groups (`/K true`) — raster backend

> [Test separate fill and stroke flags](../notes/2026-12-18-page-rendering.md#compare-fill-and-stroke-overprint)
> outside a group to isolate the combined text paint discrepancy (`7zvk`).

> `076` added per-element knockout for isolated and non-isolated raster groups.
> See the [overlap checks](../notes/2026-12-18-page-rendering.md#knockout-groups).

> **Ink overlap (4gtd.7).** Raster knockout uses the initial group backdrop. Overprint preview uses an independent RGB blend.
> [Output limits](../../../README.md#check-overlapping-inks) · [Rendering checks](../notes/2026-12-18-page-rendering.md)

Issue: `aspose-pdf-foss-for-ts-076` (split out of `bbu`, which covered
non-isolated backdrop removal only). Follows `aspose-pdf-foss-for-ts-9yk`.

## Problem

A knockout group composites each of its elements against the group's **initial**
backdrop rather than the accumulated result of the elements painted before it
(ISO 32000-1 §11.4.6.2, §11.4.8). In an overlap, the topmost element replaces
those beneath it instead of compositing over them.

Before `076`, both backends treated knockout as ordinary compositing.
The [page interpreter](../../../src/pagerender.ts) now reads `/K` on
transparency Forms and brackets their top-level paints. The raster sink
uses those boundaries. SVG and fixed HTML with a vector backdrop still
use ordinary group compositing.

## Choosing an overlap that reveals knockout

With Normal blending and full coverage, an opaque top fill hides the
lower fill in either mode. A half-opaque top fill reveals the difference.
Ordinary compositing mixes it with the lower fill. Knockout mixes it with
the initial backdrop.

Therefore any load-bearing test must use fractional alpha, and the
implementation must separate an element's **shape** (geometric coverage, the
`f_j` of §11.4.8) from its **opacity** (`ca`, the `q_j`). This is the crux of
the spec's compositing formula and cannot be avoided — it is the same lesson as
`9yk`, where the removal term was only load-bearing at fractional alpha.

## Scope

- **In scope.** Raster output supports isolated and non-isolated knockout
  groups. See the [measured limits](../notes/2026-12-18-page-rendering.md#knockout-limits)
  for partial coverage, zero opacity and image paints.
- **Out (documented limitations):**
  - SVG faithful knockout — `ToSvg` renders as an ordinary group; recorded as a
    known limitation.
  - Per-glyph knockout within a single text-showing operator (each `Tj`/`TJ` is
    one element).
  - `/K` is a `/Group` attribute on form XObjects only — not an ExtGState
    concept.

## Design (Approach 1: per-element sub-buffer + shape channel)

A knockout element is essentially a mini backdrop-seeded sub-group over the
group's initial backdrop `B0`, and the knockout merge is a sibling of
`composeGroup`. This reuses the `bbu` machinery (backdrop seeding +
group-only-alpha tracking) rather than adding a parallel path.

### 1. Detection & dispatch — `pagerender.ts`

`drawForm` reads `/K` alongside `/I`:

```ts
const knockout = isTransparencyGroup && ctx.doc.resolve(grp.get('K')) === true;
```

- Within the [offscreen limits](../../../README.md#scope-and-limitations),
  knockout alone triggers buffering even at full opacity with Normal
  blending and no soft mask.
- `needsBackdrop = needsBuffer && !isolated && (innerBlends() || knockout)`.
  A non-isolated knockout group needs the parent pixels even without an
  inner blend.
- The group's `OffscreenUse` (`{ kind: 'group'; ... }`) carries
  `knockout: boolean`.

`walk` takes a `knockout` argument for this level. A nested Form counts
as one element in its parent. Its own group settings determine how it
paints internally. The interpreter brackets each top-level paint.

```
sink.beginKnockoutElement();  <paint op>  sink.endKnockoutElement();
```

Bracketed ops: `doFill` (`f`/`F`/`f*`), `doStroke` (`S`/`s`), the fill+stroke
combinators (`B`/`b`/`B*`/`b*` — each produces one element pair; see note),
`Do` (image or nested form), `sh`, and each text-showing operator. `q`/`Q`,
clipping (`W`/`W*`), and `gs` between paints are **not** elements — only the
paint ops are.

Note on `B`/`b` (fill+stroke in one op): treated as a single element — the fill
and stroke composite together into one element buffer, then knock out as a unit.
This matches the spec's treatment of the combined path-painting operator as one
object.

Text: **each text-showing op (`Tj`/`TJ`) is one element.** Glyphs within one op
do not knock each other out — a documented simplification; per-glyph knockout is
rare and would cost a buffer per glyph.

### 2. Shape channel — `raster.ts` `Canvas` + rasterizers

The optional `shape?: Float32Array` on `Canvas` parallels `groupAlpha`.
The intended input is geometric coverage times clip and soft mask,
before constant opacity. Each pixel accumulates the union of the samples.

```
shape[i] = cov + shape[i] * (1 - cov)
```

where `cov` is the pre-`ca` coverage (geometry × soft mask). This is `f_j` of
§11.4.8, distinct from the color blend's `cov * ca`. The pre-`ca` coverage must
be threaded through `Paint` so it is available at the write point in
`Canvas.blend` (or recorded by the rasterizer alongside the blend call). The
existing `groupAlpha` update in `Canvas.blend` already uses the post-`ca` `sa`;
the `shape` update uses the separate `shapeCov` argument. The fill path
skips the call for zero effective coverage (`0kky`). The image path
omits `shapeCov`, so it defaults to coverage including opacity (`e9ec`).

### 3. Element buffer & knockout merge — `raster.ts` sink

`beginKnockoutElement()` pushes an element buffer `E` initialized to `B0`:
transparent when isolated (a fresh buffer, no seed), or the page seed when
non-isolated (the same seeding loop `beginOffscreen` uses today). `E` also
carries a `shape` channel and a `groupAlpha` channel (element-only alpha,
excluding the seed). The element keeps its own paint settings. Its blend
sees `B0`. `E.groupAlpha` is what feeds the
non-isolated removal's `agn`; `E.shape` is the merge weight `f`; `E.alpha` (which
includes the seed when non-isolated) is the merge's `E_alpha`.

`endKnockoutElement()` merges `E` into the group accumulator `G` — a sibling of
`composeGroup` — per pixel with element shape `f = E.shape`:

```
G_premul'     = (1 - f) * G_premul     + f * E_premul       // color * alpha
G_alpha'      = (1 - f) * G_alpha      + f * E_alpha
G_groupAlpha' = (1 - f) * G_groupAlpha + f * E_groupAlpha
```

- At `f = 1` the element replaces `G` (knockout).
- At `f = 0`, `G` is untouched.
- At an antialiased edge, `E` can already include fractional coverage.
  Weighting it again lightens even a single red rectangle (`tqlx`).

Working in premultiplied space keeps the color correct when `G_alpha` and
`E_alpha` differ. `G`'s `groupAlpha` (element-only alpha, excluding the seed) is
maintained through the merge so the existing §11.4.6 removal still applies at
group-composite time.

The group accumulator `G` is the offscreen buffer created by `beginOffscreen`
for the knockout group; it starts equal to `B0` (transparent when isolated, page
seed when non-isolated). `beginKnockoutElement`/`endKnockoutElement` operate
within that buffer's lifetime.

### 4. Group composite — unchanged

`endOffscreen` composites `G` down via the existing `composeGroup`:

- **Isolated knockout:** `B0` transparent, no removal (`groupAlpha`/seed absent,
  so `composeGroup` takes the plain path).
- **Non-isolated knockout:** `B0` = page seed, and the existing §11.4.6 removal
  (`k = a0 / agn - a0`) subtracts it — now operating on the knockout-accumulated
  `G`. No new composite code.

### 5. SVG — documented limitation

The [SVG sink](../../../src/svgrender.ts) ignores the element boundaries.
An isolated group can still emit `isolation:isolate`. That style
controls which backdrop the group sees. It cannot reset the backdrop
between paints. See [SVG verification](../../../test/fixtures/svg/PROVENANCE.md#does-not-cover).

## Testing

The [raster tests](../../../test/raster-transparency.test.ts) toggle `/K`
on [two fixtures](../../../test/helpers/build-transparency-fixtures.ts).
Both draw red then blue at half opacity with Normal blending. The
isolated test checks the overlap and both individual colours on white.
The non-isolated test checks the overlap on yellow. It exercises
backdrop seeding with no inner blend.

The [mutation results](../../../test/fixtures/svg/PROVENANCE.md#knockout-groups)
record the effect of three changes.

- Drop the per-op reset (`beginKnockoutElement` becomes a no-op / elements
  accumulate) → overlap reads the source-over value.
- Collapse `shape` to `shape * ca` in the merge weight → semi-transparent
  overlap no longer fully knocks out.
- Remove `knockout` from `needsBuffer` → the group draws inline and overlaps
  double-composite.

## Files touched

- `src/pagerender.ts` — read `/K`; extend `needsBuffer` / `needsBackdrop`;
  thread the walk `knockout` flag; bracket top-level paint ops.
- `src/raster.ts` — `shape` channel on `Canvas`; `beginKnockoutElement` /
  `endKnockoutElement`; knockout merge; `knockout` on the group `OffscreenUse`;
  thread pre-`ca` coverage through `Paint` / the rasterizers.
- `src/svgrender.ts` implements both element hooks as no-ops.
- `test/helpers/build-transparency-fixtures.ts` — knockout fixtures.
- `test/raster-transparency.test.ts` — probes.
- `test/fixtures/svg/PROVENANCE.md`, `README.md` — SVG limitation + mutation
  table rows.
