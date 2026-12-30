# Page → raster (PNG) — `Page.ToImage()`

> [Compare clipped glyphs](../notes/2026-12-18-page-rendering.md#compare-text-strokes-and-clips)
> and [separate the two text paints](../notes/2026-12-18-page-rendering.md#compare-fill-and-stroke-overprint)
> when checking the blend state (`7zvk`).

> **Page rendering (4gtd).** The interpreter now handles text paint and clipping modes, forwards mesh streams and distinguishes direct shading from pattern paint.
> The [rasterizer](../../../README.md#choose-an-output-for-shaded-artwork) checks
> pixel centres against the original shading box for all seven types.
> [Mesh coverage tests](../notes/2026-12-18-page-rendering.md#mesh-pattern-coverage)
> distinguish gaps from translucent triangles and check both rotation and skew (`bir1`).

> **Current behaviour (vk5h).** PNG remains the default. The [format table](../../../README.md#choose-a-raster-output-format) covers all six encodings.
> See [raster output checks](../notes/2026-12-18-raster-output.md) for multi-page TIFF, fax compression and import.

**Issue:** aspose-pdf-foss-for-ts-3sh.2 (parent epic 3sh — PDF rendering: page → SVG → raster)
**Date:** 2026-07-06
**Status:** Implemented. [Check all seven raster tasks](../notes/2026-12-18-page-rendering.md#compare-page-coordinates-and-pixels)
on the same viewport as SVG.
**Depends on:** 3sh.1 (Page → SVG) — shipped

## Goal

Add the second rendering pillar: a pure-TypeScript software rasterizer that
renders a page to **PNG bytes**. `page.ToImage(options?)` returns anti-aliased
raster output — vector fills/strokes, clipping, affine-sampled images, gradients,
and glyphs from embedded outlines — using node built-ins only (`zlib`, `Buffer`).

The SVG task (3sh.1) deliberately wrote SVG strings inline with **no shared
display list** and leaned on the browser for glyph shapes. This task supplies
both: a shared content-stream interpreter feeding pluggable **sinks**, and a
glyph-outline pipeline (TrueType `glyf` + CFF Type2 charstrings), since a
rasterizer has no browser to draw text for it.

## Key decisions (locked during brainstorming)

- **Architecture — shared interpreter + sink.** Extract the graphics-state
  interpreter out of `svgrender.ts` into `pagerender.ts`, driving a small
  `RenderSink` interface. The existing SVG output becomes one sink (`SvgSink`);
  the rasterizer is another (`RasterSink`). Minimal duplication; the SVG
  regression surface is small because the SVG tests assert **attributes and
  structure via regex**, not golden `d` strings.
- **Glyphs.** The renderer decodes TrueType `glyf` contours and CFF
  Type 2 charstrings. For unembedded Standard-14 fonts, `3sh.3` added
  [bundled TrueType outlines](2026-07-06-base14-glyph-outlines-design.md).
- **Output — opaque white by default.** RGB PNG composited on white by default
  (matches how PDF pages present); `{ background: 'transparent' }` emits an RGBA
  PNG with unpainted area transparent.
- **Anti-aliasing — analytic coverage.** A signed-area coverage-accumulation
  scanline rasterizer (AGG/stb-style), deterministic and single-pass; no
  supersampled framebuffer. Supports nonzero and even-odd winding.
- **Zero runtime deps:** node built-ins only. Reuses `pngencode.ts` unchanged.

## Module layout

New / changed files under `src/`:

- **`pagerender.ts`** (new) — the shared graphics-state interpreter, moved out of
  `svgrender.ts`. Owns the `q`/`Q` stack, CTM, color state, line style, the text
  machine (`BT…ET`, `Tf/Td/TD/Tm/T*/Tc/Tw/Tz/TL/Ts`, `Tj/TJ/'/"`), path
  construction as **structured subpaths**, image/`Do` dispatch, Form-XObject
  recursion (`/Matrix`∘CTM, `/BBox` clip, depth/cycle guards), and shading
  dispatch. Emits to a `RenderSink`. Colorspace/function/font resolution helpers
  move here (shared by both sinks).
- **`svgrender.ts`** uses `baseMatrix` from `pagerender.ts`. The
  inline emission becomes an `SvgSink implements RenderSink` that serializes
  subpaths → `d`, opens/closes `<g clip-path>` groups on save/restore/addClip,
  builds `<defs>` gradients, and emits `<text>`/`<image>` exactly as today.
- **`raster.ts`** (new) — `renderPageToPng(doc, page, opts): Uint8Array`, the
  `RasterSink`, the canvas, the coverage rasterizer, the stroker, the clip-mask
  stack, and affine image sampling.
- **`cff.ts`** (new) — a CFF parser + Type2 charstring interpreter producing glyph
  outlines (used by the glyph rasterizer for CFF/OpenType-CFF fonts).
- **`sfnt.ts`** (changed) — add a `glyf` **contour decoder** (simple + composite
  glyphs → quadratic-Bézier outline in font units) alongside the existing raw
  `glyphData(gid)`.
- **`page.ts`** (changed) — add `ToImage(options?: ImageOptions): Uint8Array`.
- **`node.ts`** (changed) — add `savePageImageFile(inputPath, pageIndex, outPath,
  options?)`, matching the existing `*File` wrappers.
- **`index.ts`** (changed) — export `ImageOptions`.
- **`pngencode.ts`** (unchanged) — reused (RGB color type 2, RGBA color type 6).

## The `RenderSink` interface

The [shared interface](../../../src/pagerender.ts) includes the following
operations. The interpreter passes paths in user space with the current
transformation matrix. Each renderer applies the geometry in its output
space and keeps the clip scoped to graphics-state saves and restores.

```ts
interface RenderSink {
  save(): void;                                             // q
  restore(): void;                                          // Q
  addClip(path: Path, ctm: Matrix, evenOdd: boolean): void;
  clipToStroke(path: Path, ctm: Matrix, style: StrokeStyle): void;
  clipToGlyphs(infos: readonly TextRunInfo[]): boolean;
  fill(path: Path, ctm: Matrix, color: Rgb, evenOdd: boolean): void;
  stroke(path: Path, ctm: Matrix, color: Rgb, style: StrokeStyle): void;
  image(stream: PdfStream, ctm: Matrix, fillColor: Rgb): void;
  glyphRun(info: TextRunInfo): void;
  shading(shading: PdfDict | PdfStream, ctm: Matrix, pattern: boolean): void;
}
```

`SvgSink` writes SVG. `RasterSink` composites onto the canvas. For
`3sh.4`, direct `sh` passes the current matrix and `pattern: false`.
For `3sh.5`, `scn` and `SCN` select a pattern. A PatternType 2 paint
uses the pattern matrix, clips to the geometry and supplies `true`.
[Compare the gradients](../notes/2026-12-18-page-rendering.md#compare-native-gradients)
inside and outside the painted area.

## Rasterizer core (`raster.ts`)

- **Canvas:** an RGBA buffer at device resolution. Device matrix = the reused
  `baseMatrix(page, box)` post-scaled by the effective scale (from `scale`, or
  derived from `width`/`height`). Background pre-filled white (or left
  transparent).
- **AA fill:** a signed-area coverage-accumulation scanline rasterizer. Flatten
  Bézier subpaths to device-space polylines (tolerance in device pixels), feed
  edges into per-scanline coverage/area cells, sweep to 0..1 coverage. Winding
  rule selects nonzero vs even-odd. Single pass; fully deterministic.
- **Compositing:** source-over with `alpha = coverage × clipMask` and opaque
  source color (matches SVG's no-constant-alpha model). Writes into RGBA; final
  flatten to RGB-on-white unless `background:'transparent'`.

## Stroking

Stroke geometry is generated in **user space** (using the user-space line width),
then the resulting outline is transformed by the CTM and filled with nonzero
winding — this scales strokes correctly under anisotropic and skewed CTMs.

- Flatten curves to polylines; offset each segment by ±width/2 into quads.
- **Caps:** butt (0) / round (1) / square (2) at open ends.
- **Joins:** miter (0, clamped by miter limit) / round (1) / bevel (2).
- **Dashes:** split the flattened path by the dash array before offsetting.

## Clipping

A **clip-mask stack** of 0..1 coverage buffers. `addClip` rasterizes the clip
path's coverage and multiplies it into the current clip mask. `save`/`restore`
push/pop the mask alongside graphics state. Every fill/stroke/image multiplies
its own coverage by the active clip mask before compositing. Masks are lazily
allocated (only once a clip is active) and bbox-tracked to bound memory. Nested
clips compose by multiplication, matching the nested `<g clip-path>` groups on
the SVG side.

## Images (affine sampling)

Decode via the existing `ImageInfo.Decode()` + colorspace conversion (the same
path `svgrender` uses to re-encode PNGs), yielding RGBA (or RGB) samples:

- `/ImageMask` → 1-bit stencil painted in the current fill color (transparent
  where masked out).
- `/SMask` → composited as per-pixel alpha.
- Base colorspaces (Device*, CalGray/RGB, Lab, ICCBased alternate, Indexed,
  Separation/DeviceN) via `colorspace.ts`.

Then map the unit square under the CTM (with the image's local Y-flip) to device
space, compute the transformed bounding box, and for each device pixel
**inverse-map** to image UV and **bilinear-sample**, compositing under the clip.
If decoding returns no samples, the regular raster sink skips that image.
The SVG sink can draw a light gray rectangle in the same position.

## Glyph rasterizer

`glyphRun` resolves each code → gid → outline, scales by
`fontSize / unitsPerEm`, places by `textMatrix × ctm` (with the text Y
convention) and flattens the outline. The [text paint mode](../notes/2026-12-18-page-rendering.md#text-paint-and-clipping)
selects fill, stroke or both. Mode 3 paints nothing. Modes 4–7 also
contribute outlines to the clip at `ET`.

- **Embedded TrueType (`glyf`):** new `sfnt.ts` contour decoder — simple glyphs
  (on/off quadratic points, implied on-curve midpoints, multiple contours) and
  **composite** glyphs (component gid + 2×2/offset transform, recursively).
- **Embedded CFF / OpenType-CFF:** new `cff.ts` — parse Header/Name/Top-DICT/
  String/Global-Subr INDEXes, CharStrings INDEX, charset (gid→SID/CID), Private
  DICT + local subrs; interpret Type2 charstrings (`rmoveto/hmoveto/vmoveto`,
  `rlineto/hlineto/vlineto`, `rrcurveto/hvcurveto/vhcurveto/…`, `hstem/vstem/
  hstemhm/vstemhm/hintmask/cntrmask`, `callsubr/callgsubr/return/endchar`,
  subr bias) → cubic-Bézier outline. CID-keyed CFF resolves FDSelect/FDArray for
  per-glyph Private DICT/subrs.
- **Non-embedded Standard-14.** The renderer can resolve the glyph
  from a substitute face. Unresolved glyphs can still produce boxes.

Glyph id resolution reuses `TextFont` (simple-font encodings, `/Differences`,
Type0/Identity-H, CIDToGIDMap) already used by text extraction and the SVG task.

## Output & API

These are the relevant geometry options for the built-in renderer.
See [the full options](../../../src/raster.ts) for operation controls,
backends and encoding. `ToImage` defaults to PNG. `ToPixels` returns
the straight-alpha RGBA samples and row stride.

```ts
interface PixelOptions {
  scale?: number;                     // multiplier on 72-DPI point size; default 1
  width?: number;                     // target px width  (overrides scale)
  height?: number;                    // target px height (overrides scale)
  box?: 'crop' | 'media';             // default 'crop'
  background?: RasterBackground;      // white, transparent, RGB or RGBA
  annotations?: boolean;              // default true
}
```

- Default `scale: 1` → 72 DPI. `scale: 2` → 144 DPI. If only `width` or only
  `height` is given, the other is derived aspect-preserving; if both, the page is
  fit into the box (may change aspect). `box`/`Rotate`/`CropBox` handled by the
  reused `baseMatrix`.
- `background:'white'` → opaque RGB PNG; `'transparent'` → RGBA PNG.
- `node.ts`: `savePageImageFile(inputPath, pageIndex, outPath, options?)`.
- Export `ImageOptions` from `index.ts`.

## Error handling

Unsupported page content can degrade during rendering. For example,
an unsupported shading type can paint gray inside the active clip
and missing outlines can produce placeholder boxes.

Invalid requests, resource limits, cancellation and backend errors
can prevent the caller from receiving any bytes.

## Testing

vitest, with fixtures built programmatically by `test/helpers/` builders
(reusing the SVG fixtures where possible). Assertions decode the returned PNG and
check **specific pixels** (color + approximate coverage at known coordinates),
plus structural round-trips — deterministic references, not perceptual diffs:

1. **Solid fill** — a filled rect; assert interior pixels are the fill color and
   exterior is background, with anti-aliased edge coverage between.
2. **Even-odd fill** — a rect-with-hole; assert the hole shows background.
3. **Stroke** — a stroked line/rect with width, cap, join; assert stroked pixels
   and clean interior.
4. **Clipping** — content clipped to a rect; assert pixels outside the clip are
   background.
5. **Image** — a small Flate image scaled up; assert sampled pixel colors at
   mapped coordinates.
6. **ImageMask** — a stencil painted in a fill color; assert painted vs
   transparent/background pixels.
7. **glyf text** — an embedded TrueType font; assert glyph ink appears where
   expected and whitespace stays background.
8. **CFF text** — an embedded CFF/OTF font; same shape of assertion.
9. **Standard-14 fallback** — [check the glyph interior](../notes/2026-12-18-page-rendering.md#check-the-bundled-outlines)
   and verify advances separately.
10. **Options** — `scale`/`width`/`height` produce the expected PNG dimensions;
    `transparent` yields an RGBA PNG with transparent unpainted area.

`npm run typecheck` and `npm test` must be green before closing each sub-issue.

## Decomposition (beads sub-issues under 3sh.2)

Ordered phases, each landing with its own tests:

1. **3sh.2.1 — Interpreter/sink refactor.** Extract `pagerender.ts` + `SvgSink`;
   SVG tests stay green (no behavior change).
2. **3sh.2.2 — Raster core + API.** Canvas, AA coverage fill, PNG output,
   `Page.ToImage({scale/width/height, box, background})`, `node.ts` wrapper,
   `index.ts` export.
3. **3sh.2.3 — Stroking + dashes.**
4. **3sh.2.4 — Clipping** (clip-mask stack).
5. **3sh.2.5 — Image affine sampling** (incl. `/ImageMask`, `/SMask`).
6. **3sh.2.6 — glyf glyph rasterizer** (`sfnt.ts` contour decoder + fill;
   Standard-14 placeholder fallback).
7. **3sh.2.7 — CFF Type2 charstring interpreter** (`cff.ts`).

## Follow-ups to the original raster work

- Bundled outlines shipped in `3sh.3`.
- Type1 (PFB) charstring outlines, Type3 glyph procedures.
- Later work added [blending, masks and group opacity](2026-07-21-render-transparency-design.md)
  and [knockout](2026-07-22-knockout-transparency-groups-design.md).
  Check [edge coverage and image opacity](../notes/2026-12-18-page-rendering.md#knockout-limits)
  separately from interior fills.
- [Tiling patterns and masks](../notes/2026-12-18-page-rendering.md#patterns-masks-and-blends)
  have separate checks for opacity and clipping.
- The built-in renderer now evaluates [all seven shading types](../../../README.md#choose-an-output-for-shaded-artwork).
