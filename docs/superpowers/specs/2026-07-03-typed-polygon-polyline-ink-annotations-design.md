# Typed Polygon / Polyline / Ink Annotations

**Issue:** aspose-pdf-foss-for-ts-g6p (sub-issue 2 of 3 under i1p)
**Date:** 2026-07-03

## Context

The path constructors follow the Line, Square and Circle model from
[`i1p`](../../../README.md#edit-rectangles-ellipses-and-lines). After assigning vertices,
check the rectangle and regenerate the appearance. Each accepts the `popup` option introduced by
[FreeText and Popup](2026-07-03-typed-freetext-popup-annotations-design.md)
(`ur5`). Only the parent draws an appearance. Compare the
[popup links after saving](../notes/2026-12-18-authoring.md#freetext-callouts-and-popup-windows)
and the [flattened parent](../notes/2026-12-19-form-removal-and-flattening.md#text-markup-and-popup-windows).

## Scope

Typed handle classes, `Page.Add*` create APIs, live accessors, and generated
`/AP /N` appearance streams for `/Polygon`, `/PolyLine`, and `/Ink`. Tests +
fixtures per subtype. README updated.

The current constructors accept dashed borders. Polygon and polyline
also accept [rectilinear measurements](../../../README.md#set-annotation-measurements).
Ink connects the input points with straight segments. For a polygon
imported with a cloudy border, `polyBody` can draw scallops outside the
vertex boundary.

## Handle classes (`src/annotation.ts`)

### `PolyAnnotation extends MeasuredAnnotation`
Shared by `/Polygon` and `/PolyLine` (as `SquareCircleAnnotation` covers two
subtypes). Accessors:
- `PolyType`: `'polygon' | 'polyline'` derived from `/Subtype`.
- `Vertices`: `/Vertices` as a flat `number[]` (`[x1,y1,x2,y2,…]`); `[]` when
  absent. Setter validates a non-empty list of finite numbers of even length ≥ 4
  (at least two points).
- `InteriorColor`: `/IC` as `[r,g,b]` in 0..1, or `undefined` (fill; primarily a
  closed-polygon feature). Setter validates 0..1; `undefined` deletes `/IC`.
- `BorderWidth`: `/BS /W` number (default 1); setter writes
  `/BS << /Type /Border /W n >>` (shared `readBorderWidth`/`setBorderWidth`).
- `LineEndings`: `/LE` as `[start, end]` of `LineEnding`; `undefined` when
  absent (meaningful for `/PolyLine`). Setter validates both names.

### `InkAnnotation extends DrawingAnnotation`
Accessors:
- `InkList`: `/InkList` as `number[][]` — one flat point list per stroke; `[]`
  when absent. Setter validates a non-empty array of strokes, each a finite,
  even-length (≥ 4) number list.
- `BorderWidth`: `/BS /W`, as above.

## Create API + appearance (`src/annotation.ts`, `src/page.ts`)

All three builders create printable annotations and call
`RegenerateAppearance()`. Shared options include `color` (black),
`width` (1 pt), `borderStyle`, `dashPattern`, `contents`, `opacity`
and `popup`. [`annotdraw.ts`](../../../src/annotdraw.ts) draws in form
coordinates relative to the lower-left corner of `Rect`.

### `Page.AddPolygon(opts): PolyAnnotation`
`PolygonOptions` requires `vertices` and accepts `fill` and `measure`
alongside the shared options.
- `/Rect` = vertices bbox padded by `max(width, 1)`.
- Appearance: move to the first vertex, line to each remaining vertex, close
  (`h`), then `paintOp(width>0, fill!==undefined)` (`B`/`f`/`S`). Fill uses `/IC`.

### `Page.AddPolyline(opts): PolyAnnotation`
`PolylineOptions` requires `vertices` and accepts `measure`,
`startEnding` and `endEnding`. Each ending defaults to `None`.
The ending size is `max(8, 3 * width)`.
- `/Rect` = vertices bbox padded by `endingSize` when either ending is set, else
  `max(width, 1)`.
- Appearance: move to the first vertex, line to the rest, `S`; then a start
  ending at v0 (outward = v1→v0) and an end ending at the last vertex
  (outward = v_{n-2}→v_{n-1}), via `drawEnding`.

### `Page.AddInk(opts): InkAnnotation`
`InkOptions` requires `paths: number[][]` alongside the shared options.
- `/Rect` = bbox over all points across all strokes, padded by `max(width, 1)`.
- Appearance: for each stroke, move to its first point, line to the rest, `S`.

## Editing and validation

The [worked example](../../../README.md#edit-polygons-polylines-and-ink)
edits all three shapes. `BorderStyle`, `DashPattern` and `BorderWidth`
refresh the drawing. After changing points, fill or endings, fit `Rect`
to the updated geometry and regenerate the normal appearance. The
[move check](../notes/2026-12-18-authoring.md#move-an-ink-stroke)
shows that a successful redraw can still leave the path outside the
original bounds (`cctp`).

Use dense coordinate lists with at least two finite x, y pairs.
An odd length, a nonfinite coordinate or an empty stroke list throws
`TypeError`. [Check sparse inputs and single-point strokes](../notes/2026-12-18-authoring.md#check-path-inputs)
separately. A missing array slot can escape validation (`u5hi`).
Imported ink can contain a point the setter rejects (`oswm`).

## Tests (`test/annotation.test.ts`, `test/helpers/build-annot-target.ts`)
- Fixture `buildPathReadTarget()`: a page with `/Polygon` (`/Vertices` + `/IC` +
  `/BS`), `/PolyLine` (`/Vertices` + `/LE`), and `/Ink` (multi-stroke
  `/InkList`).
- Read model: dispatch to `PolyAnnotation`/`InkAnnotation`; accessors read back;
  round-trip + rejection of bad input.
- Create API: `AddPolygon`/`AddPolyline`/`AddInk` set the right dict entries,
  derive `/Rect`, generate the expected `/AP` operators (`re`-free path built
  from `m`/`l`/`h`; `B`/`f`/`S`; `c`-free), apply opacity via `/GS0`, and
  validate before attaching (no stranded objects on throw).

## README
See [the public API](../../../README.md#edit-polygons-polylines-and-ink)
and [saved appearance checks](../notes/2026-12-18-authoring.md#edit-polygons-polylines-and-ink).
