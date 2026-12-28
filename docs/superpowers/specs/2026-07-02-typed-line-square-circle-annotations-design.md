# Typed Line / Square / Circle Annotations

**Issue:** aspose-pdf-foss-for-ts-i1p (sub-issue 1 of 3)
**Date:** 2026-07-02

## Context

Issue `i1p` extended the annotation model in three passes. Each added
typed accessors for subtypes previously accessed through `Annotation.Dict`.

1. **This spec — simple shapes: Line, Square, Circle.** They share a small,
   self-contained appearance vocabulary (stroke, fill, one Bézier ellipse, a
   couple of arrowhead paths).
2. [Polygon, Polyline and Ink](2026-07-03-typed-polygon-polyline-ink-annotations-design.md) (`g6p`) support vertex lists and freehand strokes.
3. [FreeText and Popup](2026-07-03-typed-freetext-popup-annotations-design.md) (`ur5`). The parent draws the box and leader. The viewer manages the popup.

All three passes shipped. [Compare simple shapes after saving](../notes/2026-12-18-authoring.md#compare-shape-properties-and-appearances)
and use the [public example](../../../README.md#edit-rectangles-ellipses-and-lines)
for the current editing API.

## Scope

Add typed handle classes, `Page.Add*` create APIs, live accessors, and generated
`/AP /N` appearance streams for `/Line`, `/Square`, and `/Circle`, mirroring the
existing Text/Stamp/Markup patterns. Tests + fixtures per subtype. README updated.

Subsequent work added [dashes and leaders](../../../README.md#style-review-annotations)
and [measurement metadata](../../../README.md#set-annotation-measurements).

## Handle classes (`src/annotation.ts`)

### `SquareCircleAnnotation extends DrawingAnnotation`
Shared by both `/Square` and `/Circle` (as `MarkupAnnotation` covers four
subtypes). Accessors:
- `ShapeType`: `'square' | 'circle'` derived from `/Subtype`.
- `InteriorColor`: `/IC` as `[r,g,b]` in 0..1, or `undefined`. Setter validates
  components in 0..1. `undefined` deletes `/IC`. Call `RegenerateAppearance()`
  to replace the saved artwork after either change.
- `BorderWidth`: `/BS /W` number; getter returns the resolved width (default 1
  when absent); setter writes `/BS << /Type /Border /W n >>`, validating a
  non-negative finite number.

### `LineAnnotation extends MeasuredAnnotation`
Accessors:
- `Line`: `/L` as `[x1,y1,x2,y2]`, or `undefined` when missing/malformed.
  Assign four finite coordinates to recompute bounds and redraw.
  Clearing `/L` can leave the earlier drawing in place (`xpvl`).
- `BorderWidth`: `/BS /W`, as above.
- `LineEndings`: `/LE` as `[start, end]` of `LineEnding`; `undefined` when
  absent. Setter validates both names against the supported set.

`DrawingAnnotation` now supplies `BorderWidth` for these shapes and
the later path annotations. [FreeText](2026-07-03-typed-freetext-popup-annotations-design.md#border-width)
uses the same width helpers through its own accessor.

### Dispatch
Add cases to `wrapAnnotation`: `'Line' -> LineAnnotation`,
`'Square' | 'Circle' -> SquareCircleAnnotation`.

## Create API (`Page` methods → `annotation.ts` functions)

Thin `Page` wrappers (as with `AddStamp`/`AddHighlight`) delegating to
`addLine`/`addSquare`/`addCircle` in `annotation.ts`.

```ts
// Module-local ending type in src/annotation.ts
type LineEnding = 'None' | 'OpenArrow' | 'ClosedArrow' | 'Circle' | 'Square';

export interface LineOptions extends DrawingBorderOptions {
  popup?: PopupSpec;
  measure?: RectilinearMeasure;
  leaderLineLength?: number;
  line: [number, number, number, number]; // endpoints x1,y1,x2,y2 (sets /L)
  color?: [number, number, number];        // stroke /C, default black [0,0,0]
  width?: number;                          // /BS /W, default 1
  startEnding?: LineEnding;                // default 'None'
  endEnding?: LineEnding;                  // default 'None'
  contents?: string;
  opacity?: number;                        // /CA, 0..1
}

export interface SquareCircleOptions extends DrawingBorderOptions {
  popup?: PopupSpec;
  rect: [number, number, number, number];
  color?: [number, number, number];       // border /C, default black [0,0,0]
  fill?: [number, number, number];         // interior /IC, optional (omitted → no fill)
  width?: number;                          // border /BS /W, default 1
  contents?: string;
  opacity?: number;                        // /CA, 0..1
}
```

`Page.AddLine(opts: LineOptions): LineAnnotation`,
`Page.AddSquare(opts: SquareCircleOptions): SquareCircleAnnotation`,
`Page.AddCircle(opts: SquareCircleOptions): SquareCircleAnnotation`.

Use dense coordinate arrays. [Sparse drawing inputs](../notes/2026-12-18-authoring.md#check-path-inputs)
can bypass validation (`u5hi`).

## Appearance generation

[`annotation.ts`](../../../src/annotation.ts) stores the live properties.
[`annotdraw.ts`](../../../src/annotdraw.ts) draws the normal appearance
and installs opacity resources when needed.

### Square
`/Rect` is used as given. The stroked rectangle is inset by half the border width
so the stroke stays inside `/Rect`. At creation the inset is recorded in `/RD`
(`[dx dx dx dx]`). Body: optional `r g b rg` (fill) + `r g b RG w` (stroke) +
`x y w h re` + `B` (fill+stroke) / `S` (stroke only) / `f` (fill only, width 0).

### Circle
Ellipse inscribed in the same inset rect, drawn with 4 Bézier curves
(κ = 0.5523). Same fill/stroke selection as Square. Changing the width
on either shape redraws the path but can leave the original `/RD` (`f1ej`).

### Line
`/L` holds the true endpoints in page space. `/Rect` includes the original
and leader-offset endpoints. Padding is `max(width, 1)` without endings
and `max(8, 3 * width)` with endings. Endpoints are translated into form space
(`/BBox [0 0 w h]`). The segment is stroked p1→p2; arrowheads/shapes for
`startEnding`/`endEnding` are drawn oriented along the line direction:
- `OpenArrow`: two stroked barbs forming a "V".
- `ClosedArrow`: filled triangle.
- `Square` / `Circle`: small filled shape centered on the endpoint.
- `None`: nothing.

`endingSize` scales with border width (e.g. `max(8, 3·width)`).

## Testing (`test/`)

Fixtures in `test/helpers/build-annot-target.ts`: read-back builders producing a
page with a `/Square` (with `/IC`, `/BS`), a `/Circle`, and a `/Line`
(with `/L`, `/LE`). Mirror the existing `buildMarkupReadTarget` style.

`test/annotation.test.ts` additions:
- **Read model:** typed handles from `Page.Annotations`; `ShapeType`,
  `InteriorColor`, `BorderWidth`, `Line`, `LineEndings` read correctly.
- **Setters.** Check valid property changes, removing the fill or endings
  with `undefined` and rejecting invalid colour components and ending names.
- **Create:** `AddSquare`/`AddCircle`/`AddLine` attach a well-formed dict to
  `/Annots` with `/Type /Annot`, correct `/Subtype`, `/Rect`, default `/F` print,
  and an installed `/AP /N` Form XObject.
- **Appearance sanity:** decoded `/AP /N` content stream contains the expected
  ops (`re`/`B` for Square, Bézier `c` ops for Circle, `m`/`l`/`S` + arrowhead
  path for Line); `/GS0 gs` present when `opacity < 1`.
- **Validation.** Check invalid coordinates and styles before attachment.
  Include sparse input separately (`u5hi`).

Run `npm run typecheck` and `npm test` green before closing.

## Docs (`README.md`)

The [annotation overview](../../../README.md#create-and-search-annotations)
links all three groups of typed handles. Compare [path editing](../../../README.md#edit-polygons-polylines-and-ink)
and [FreeText with a popup](../../../README.md#add-a-freetext-callout-and-popup)
with the simple shape example.
