# Vector/Path Content Extraction — `page.GetPaths()`

**Issue:** aspose-pdf-foss-for-ts-8i9
**Date:** 2026-07-17
**Status:** Shipped. [Extract vector paths](../../../README.md#extract-vector-paths)
and [check page coordinates](../notes/2026-12-18-extraction-fidelity.md#vector-path-coordinates).

## Goal

Extract a page's painted vector graphics (path-construction + paint ops) as a
positioned path/shape model, mirroring the text (`GetTextFragments`) and image
extractors. Each returned path carries its subpaths, the paint applied (fill and
stroke color + colorspace family), the fill rule, stroke line width, clip usage,
and the CTM in effect at paint time. This enables analysis, format conversion,
and geometry-based redaction of vector art (a current redaction gap).

## Acceptance Criteria (from the issue)

- `page.GetPaths()` returns positioned path objects with device-space geometry,
  paint color, and stroke/fill kind.
- Covers nested Form XObjects.
- Matches shapes drawn by a fixture.
- Documented model in the README.

## Public API

The page method returns editable handles with snapshot fields.

```ts
GetPaths(options?: ExtractOptions): EditablePagePath[]
```

[`Page.GetPaths`](../../../src/page.ts) calls [`extractPaths`](../../../src/paths.ts)
with `walkOpts(options)`. The page method skips hidden layers by default.
The low-level walker includes them unless `skipHidden: true` is set.
`EditablePagePath` extends `PagePath` with `Remove`, `Recolor` and
`Transform`. After an edit, extract again before using another handle.

### Model

```ts
/** A painted or clipping path, with one entry for a combined fill and stroke. */
export interface PagePath {
  /** Subpaths in the *local user space* of the content stream that drew them
   *  (page space for page content; the XObject's own space inside a Form). */
  subpaths: PathSubpath[];
  /** Affine [a,b,c,d,e,f] mapping that user space to device (page) space at
   *  paint time — the composed CTM including any Form XObject /Matrix. */
  ctm: Matrix;
  /** Bounds of transformed endpoints and cubic control points.
   *  Excludes stroke expansion and does not intersect the active clip. */
  bbox: [number, number, number, number];
  /** Fill paint, or null when the path was not filled. */
  fill: PathPaint | null;
  /** Stroke paint, or null when the path was not stroked. */
  stroke: PathPaint | null;
  /** Winding rule of the fill, or null when not filled. */
  fillRule: 'nonzero' | 'evenodd' | null;
  /** Stroke width in device units; 0 when not stroked. */
  lineWidth: number;
  /** When the path was also used as a clip (W / W*), its clip winding rule. */
  clip: 'nonzero' | 'evenodd' | null;
  /** Innermost active marked-content MCID at paint time, if any. */
  mcid?: number;
  /** True when painted inside an /Artifact marked-content scope. */
  artifact?: boolean;
  /** Inclusive operator span plus the enclosing Form calls. */
  readonly Addr: PagePathAddr;
  /** Terminal paint or end-path operator, identical to Addr.end. */
  addr: ContentAddr;
}

export interface PathSubpath {
  /** True when the subpath was explicitly closed (h, or a re rectangle). */
  closed: boolean;
  segments: PathSegment[];
}

export type PathSegment =
  | { op: 'move'; pt: [number, number] }
  | { op: 'line'; pt: [number, number] }
  | { op: 'cubic'; c1: [number, number]; c2: [number, number]; pt: [number, number] };

export interface PathPaint {
  /** Resolved sRGB, 0–255 per channel (the library's `Rgb` convention). */
  rgb: Rgb;
  /** Color space family label for the resolved paint. */
  space: string;
}
```

`Matrix`, `ContentAddr`, and `Rgb` are the existing types imported from
`text.ts` / `editcontent.ts` / `colorspace.ts`.

## Geometry Normalization

Path-construction ops are recorded in the current stream's user space (points are
**not** pre-multiplied by the CTM; the CTM is reported separately so consumers
can transform as needed and reconstruct the exact device geometry):

- `m x y` → `{ op:'move', pt }`, starts a new subpath.
- `l x y` → `{ op:'line', pt }`.
- `c x1 y1 x2 y2 x3 y3` → `{ op:'cubic', c1:[x1,y1], c2:[x2,y2], pt:[x3,y3] }`.
- `v x2 y2 x3 y3` → cubic with `c1` = current point (per PDF 32000 §8.5.2.1).
- `y x1 y1 x3 y3` → cubic with `c2` = endpoint `pt`.
- `re x y w h` → a **closed** subpath: move(x,y), line(x+w,y), line(x+w,y+h),
  line(x,y+h), close.
- `h` → sets the current subpath `closed = true`.

A degenerate op with the wrong operand count is skipped (never throws).

## Paint & Emission

The walker saves and restores the CTM, colors and line width across
`q` and `Q`. Pending clipping belongs to the current path.

- **Color ops tracked:** `g`/`G` (gray), `rg`/`RG` (rgb), `k`/`K` (cmyk),
  `cs`/`CS` (set colorspace by name → resolve via `/Resources /ColorSpace`),
  `sc`/`scn`/`SC`/`SCN` (set color in the current space). Fill ops are lowercase,
  stroke uppercase; each maintains its own current colorspace + components.
- **Resolution:** the current fill/stroke components are converted to `Rgb`
  through `resolveColorSpace(...).toRgb(...)` from `colorspace.ts` (handles
  Device*, CalGray/RGB, Lab, ICCBased, Indexed, Separation, DeviceN). The
  `space` label is derived independently from the colorspace operand's family.
- **Pattern paint** (`scn`/`SCN` with a name operand): `space:'Pattern'`; `rgb`
  from any numeric components present (uncolored pattern) via the underlying
  space, else `[0,0,0]`. Shadings/gradients are not evaluated (scope cut).
- **Clip:** `W` / `W*` set a pending clip winding; it attaches to the next
  painting/`n` op, then clears.

**Emission.** Each paint operation or clip-only termination snapshots
the current path and state in an `EditablePagePath`.

| Operator            | fill | stroke | fillRule        |
|---------------------|------|--------|-----------------|
| `S`, `s`            | –    | ✓      | –               |
| `f`, `F`            | ✓    | –      | nonzero         |
| `f*`                | ✓    | –      | evenodd         |
| `B`, `b`            | ✓    | ✓      | nonzero         |
| `B*`, `b*`          | ✓    | ✓      | evenodd         |
| `n`                 | –    | –      | –               |

`s`/`b`/`b*` also close the current subpath before painting. A path is emitted
for `n` **only** when a clip is pending (clip-only path); a bare `n` with no clip
and no other paint emits nothing. After any of these ops the path is reset.

`lineWidth` is the current `w` value scaled by the device magnitude of the CTM
(`w * vscale(ctm)`), reported only when stroked (else 0). `mcid`/`artifact` come
from the active marked-content scope (`BDC`/`BMC`/`EMC`), same rules as the text
extractor.

## Form XObjects, Nesting, Guards

`Do` on a Form XObject recurses into the referenced stream with the child CTM =
`Matrix × parentCTM`, its own `/Resources` (falling back to the parent's), and a
fresh path/color state, threading `addr.path` with the XObject name — identical
to the recursion in `imageusage.ts` / `text.ts`. Depth is capped at
`MAX_XOBJECT_DEPTH` (8) and a `seen` set breaks reference cycles. `Do` on an
image XObject and inline images (`BI`) produce no paths.

## Architecture & Isolation

- `src/paths.ts` is self-contained: it owns the content walk (CTM/XObject/mcid
  threading + path construction + color tracking). This deliberately does **not**
  extend the shared `visitContent` walker in `text.ts`, following the precedent
  of `imageusage.ts` (a focused walker with its own CTM threading). Rationale:
  keeps `text.ts` and its `PathEvent`/`table.ts` consumers untouched (zero
  regression risk) and keeps colorspace resolution out of the text path.
- Reused helpers: `Matrix`, `IDENTITY`, `mul`, `apply`, `vscale`,
  `contentStreamBytes` (from `text.ts`); `parseContentStream` (from
  `content.ts`); `resolveColorSpace`, `Rgb` (from `colorspace.ts`);
  `inflateStream` (from `flate.ts`); `ContentAddr` (from `editcontent.ts`).
- [Addresses](2026-11-20-addressable-page-path-design.md) record the
  first construction and final paint or end-path operations, even across
  page streams. Compare `Addr.invocations` from the page inward to
  distinguish repeated calls to the same Form.

## Error Handling

Ordinary page stream decoding failures can return `[]`. A failed
Form can leave other paths available. Resource-limit errors propagate.

## Testing

Fixture builder `test/helpers/build-paths-pdf.ts` produces a single-page PDF with
known, distinct shapes; `test/paths.test.ts` asserts the extracted model:

1. **Filled RGB rectangle** (`re` + `rg` + `f`): one path, `fill.rgb` = the RGB,
   `fill.space === 'DeviceRGB'`, `fillRule === 'nonzero'`, `stroke === null`,
   subpath closed, device bbox matches the rectangle.
2. **Stroked CMYK line** (`m`/`l` + `K` + `w` + `S`): `stroke.space ===
   'DeviceCMYK'`, `stroke.rgb` = cmyk→rgb, `fill === null`, `lineWidth` scaled.
3. **Bezier curve** (`c`): a `cubic` segment with the expected control points.
4. **`v`/`y` normalization**: control points reconstructed to full cubics.
5. **Clipped path** (`re` + `W n`): `clip === 'nonzero'`, no fill/stroke.
6. **Shape inside a Form XObject** drawn via `cm` scale + `Do`: `ctm` reflects
   the composed matrix, device bbox lands at the scaled/translated position,
   `addr.path` names the XObject.
7. **Fill+stroke** (`B`): both `fill` and `stroke` populated.
8. Round-trips through `Document.Open(doc.Save())` and re-extracts identically.

Run `npm run typecheck` and `npm test` green before closing.

## Documentation

See [the coordinate example](../../../README.md#extract-vector-paths)
and [editing constraints](../../../README.md#edit-vector-paths).

## Scope Cuts (YAGNI)

- No shading/gradient color evaluation (patterns reported as `space:'Pattern'`).
- No dash array, line cap, or line join.
- No path-to-path boolean/clip-intersection geometry — `clip` is a flag only.
- Curves are preserved (not flattened); the device `bbox` uses control points.
