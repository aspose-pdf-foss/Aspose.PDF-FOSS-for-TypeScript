# Axial and radial gradient fills in `PageGraphics`

The 2026-07-30 design for `lqp5.1` introduced axial fills and the shared
colour-stop model (`lqp5.3`). The same model now drives radial fills
(`lqp5.2`), varying opacity (`lqp5.4`) and [gradient strokes](2026-08-04-stroke-gradient-design.md).
See [Fill a path with a gradient](../../../README.md#fill-a-path-with-a-gradient)
for a complete example.

## Module boundaries

The SVG importer already knew how to stitch colour ramps and their
opacity functions. Moving those operations into `gradient.ts` lets
authoring and import agree on hard edges and transparency without
making the authoring API depend on XML, CSS or SVG geometry.

| Module | Responsibility |
|---|---|
| `src/gradient.ts` | Validate the public gradient, normalize stops and build direct PDF dictionaries with `stopsFunction`, `axialShading`, `radialShading` and `shadingPattern`. |
| `src/graphics.ts` | `gradientPaint` selects the fill or stroke operators, handles solid colours and tracks the transform and mask. |
| `src/pagecontent.ts` | `registerShadingPatternIn` and `registerSoftMaskExtGStateIn` allocate resources in the target page or tile. |
| `src/svggradient.ts` | Resolve SVG units, transforms and spread modes, then reuse the stop and function builders. |
| `src/index.ts` | Export the four public types below. |

## Public types

```ts
export interface GradientStop {
  offset: number;                    // supply a value in 0..1
  color: [number, number, number];   // DeviceRGB
  opacity?: number;                  // default 1
}

export interface LinearGradient {
  kind: 'linear';
  x1: number; y1: number; x2: number; y2: number;   // page user space
  stops: GradientStop[];
  extend?: [boolean, boolean];       // default [true, true]
}

export interface RadialGradient {
  kind: 'radial';
  cx: number; cy: number; r: number;
  fx?: number; fy?: number;          // focal point, defaults to the centre
  stops: GradientStop[];
  extend?: [boolean, boolean];
}

export type Gradient = LinearGradient | RadialGradient;
```

## Selecting the fill

1. `setFillGradient(g)` checks the inputs before resource allocation.
   Supply a nonempty stop list, finite coordinates, a nonnegative radius
   and complete arrays. Keep offsets, RGB channels and opacity in [0, 1].
   The validator checks offset finiteness only. Out-of-range offsets
   (`ycuc`) and sparse RGB or extension arrays (`5cv3`) can pass these
   checks. See [input probes](../notes/2026-12-18-authoring.md#check-gradient-inputs).
2. A single stop, coincident axis endpoints or zero radius selects the
   last stop's solid colour and opacity. This allocates no pattern.
3. `normalizeStops` raises decreasing offsets to their predecessor and
   repeats the adjacent stop at either missing endpoint. Equal offsets
   preserve abrupt colour or opacity changes.
4. `stopsFunction` builds a Type 2 function with `/N 1` for each interval
   of positive width. One interval needs only that function. Multiple
   intervals use a Type 3 stitching function with strictly increasing
   `/Bounds` and a `[0 1]` encode pair per interval. Skipping zero-width
   intervals preserves the colours on either side of a hard edge.
5. The axial shading uses `/ShadingType 2` and `/Coords [x1 y1 x2 y2]`.
   The radial shading uses `/ShadingType 3` and `/Coords [fx fy 0 cx cy r]`.
   Each omitted focus coordinate defaults to its centre coordinate.
   A focus on or beyond the rim moves along the same ray to `0.999 * r`
   from the centre to avoid a degenerate cone. Both shadings default to
   `/Extend [true true]`.
6. Each selection registers a fresh `/PatternType 2` shading pattern
   and emits `/Pattern cs /P0 scn` with the allocated name in place of
   `P0`. Select it once to reuse it across multiple paths.

### Coordinates and transforms

A pattern's `/Matrix` maps into the default user space of its parent
stream (PDF 32000-1 §8.7.3.1). On a page, `transform()` moves the path
while the public gradient stays at its page coordinates. Here the scaled
rectangle spans x = 100 to 300 and matches the axis exactly.

```ts
g.transform(2, 0, 0, 2, 0, 0);
g.setFillGradient({
  kind: 'linear', x1: 100, y1: 100, x2: 300, y2: 100,
  stops: [{ offset: 0, color: [1, 0, 0] }, { offset: 1, color: [0, 0, 1] }],
});
g.rect(50, 50, 100, 50).fill();
```

## Alpha

| Stop opacity | Graphics state |
|---|---|
| All opaque (default) | Keep the current alpha. |
| Uniform value below 1 | Replace the selected channel's alpha, `/ca` for fill or `/CA` for stroke. |
| Varying | Set both alpha constants to 1 and install a luminosity mask that affects both paints. |

The `/DeviceGray` pattern uses the same `/Coords`, `/Extend`, `/Bounds`
and `/Encode` as the `/DeviceRGB` pattern. `stopsFunction(stops, ALPHA)`
uses each stop's opacity as the gray value. A transparency group paints
this pattern in a Form XObject referenced by `/SMask << /S /Luminosity /G form >>`.
The page mask's `/BBox` is the normalized MediaBox. A tile uses its own box.
Areas beyond a nonextended shading have zero luminosity.

The mask group renders under the CTM where the `gs` operator executes
(§11.6.5.2). Its `/Matrix` compensates with the inverse builder CTM,
keeping the fade aligned with the page-space colour ramp. A transformed
fixture is essential to catch missing compensation.

Painting consumes the path and leaves the mask active. Save before
selection and restore after painting. Selecting varying opacity for
both fill and stroke before painting throws `UnsupportedFeatureError`
and can leave an unused pattern (`mgq9`). For independent fades,
[paint the path twice](../../../README.md#draw-a-gradient-stroke).

## Verification

[Sample the saved fills](../notes/2026-12-18-authoring.md#sample-two-gradient-fills)
and [inspect matching colour and opacity functions](../notes/2026-12-18-authoring.md#compare-colour-and-alpha-stops).
`test/gradient.test.ts` covers geometry and stop functions.
`test/graphics.test.ts` and `test/graphics-gradient-render.test.ts` check
resources and pixels. Run `test/svg-gradient.test.ts` and
`test/svg-gradient-render.test.ts` when changing the shared builders.
