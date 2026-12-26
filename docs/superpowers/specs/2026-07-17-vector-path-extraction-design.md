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
and the CTM in effect at paint time. For edits, see [individual path
operations](../../../README.md#edit-vector-paths) and the separate
[vector redaction rules](../../../README.md#vector-artwork).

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
  /** Local coordinates. Apply ctm even on the page when cm has changed the axes. */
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
  /** Stroke width scaled by vscale(ctm), zero without a stroke or for a hairline. */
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
  /** Closed by h, re, s, b or b*. Filling alone leaves this flag unchanged. */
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

The walker keeps points in the stream's local coordinates and reports
the CTM separately. Apply it once to map the points to the page.

- `x y m` → `{ op:'move', pt }`, starts a new subpath.
- `x y l` → `{ op:'line', pt }`.
- `x1 y1 x2 y2 x3 y3 c` → `{ op:'cubic', c1:[x1,y1], c2:[x2,y2], pt:[x3,y3] }`.
- `x2 y2 x3 y3 v` → cubic with `c1` = current point (per PDF 32000 §8.5.2.1).
- `x1 y1 x3 y3 y` → cubic with `c2` = endpoint `pt`.
- `x y w h re` → a **closed** subpath with move(x,y), line(x+w,y), line(x+w,y+h),
  line(x,y+h), close.
- `h` → sets the current subpath `closed = true`.

The walker skips incomplete line, cubic and rectangle operations.
An incomplete `m` can still emit a point with an undefined coordinate
(`iohi`). Check the point before transforming it.

## Paint & Emission

The walker saves and restores the CTM, colors and line width across
`q` and `Q`. Pending clipping belongs to the current path.

- **Color ops tracked:** `g`/`G` (gray), `rg`/`RG` (rgb), `k`/`K` (cmyk),
  `cs`/`CS` (set colorspace by name → resolve via `/Resources /ColorSpace`),
  `sc`/`scn`/`SC`/`SCN` (set color in the current space). Fill ops are lowercase,
  stroke uppercase. A device operator can leave the preceding converter
  active for `sc` or `SC` (`ni7o`). [Compare the reported RGB with SVG](../notes/2026-12-18-extraction-fidelity.md#check-path-paint-and-width).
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

`lineWidth` is `w * vscale(ctm)` for a stroke, otherwise zero.
`vscale` uses `Math.hypot(c, d) || 1` for `[a, b, c, d, e, f]`.
Under unequal scaling this cannot capture every segment's thickness.
`mcid` and `artifact` come from the active marked-content scope in
the current walk.

## Form XObjects, Nesting, Guards

`Do` on a Form XObject recurses into the referenced stream with the child CTM =
`Matrix × parentCTM`, its own `/Resources` (falling back to the parent's), and a
fresh path state. The walker appends the resource name to `addr.path`.
It also starts each Form with black paint and width 1, so a Form
relying on the caller's paint can report incorrect values (`t1v7`).
Depth is capped at
`MAX_XOBJECT_DEPTH` (8) and a `seen` set breaks reference cycles. `Do` on an
image XObject and inline images (`BI`) produce no paths.

## Architecture & Isolation

- `src/paths.ts` is self-contained: it owns the content walk (CTM/XObject/mcid
  threading + path construction + color tracking). This deliberately does **not**
  extend the shared `visitContent` walker in `text.ts`, following the precedent
  of `imageusage.ts` (a focused walker with its own CTM threading). Rationale:
  keeps `text.ts` and its `PathEvent`/`table.ts` consumers untouched (zero
  regression risk) and keeps colorspace resolution out of the text path.
- Reused helpers include `Matrix`, `IDENTITY`, `mul`, `apply` and `vscale`
  from `text.ts`, `pageContentStreams` and `decodePageContentStreams`
  from `pagecontent.ts`, `parseContentStream` (from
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
5. **Clip-only rectangle** (`re W* n`) has `clip === 'evenodd'` and both paints null.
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
