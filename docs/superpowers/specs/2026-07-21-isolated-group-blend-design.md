# Isolated Transparency Groups With Inner Blend Modes — Design

> `0k7` added Chrome reference images cross-checked with resvg.
> See the [current SVG checks](../notes/2026-12-18-page-rendering.md#svg-transparency-checks).
> [Rotate copies of the Multiply pair](../notes/2026-12-18-page-rendering.md#check-nested-clips-after-page-extraction).
> The centre colours stay cyan and green. Inspect the CSS isolation
> and clip placement separately from those raster samples.

Issue: `aspose-pdf-foss-for-ts-vp8`. Follows `0k7` (SVG golden verification) and
its spec, `2026-07-21-svg-golden-verification-design.md`.

## Failure and fix

At opacity 0.5 the original `isolatedGroupPdf` already created a stacking
context in SVG. Removing the isolation attribute left that image unchanged.
Testing at full opacity exposed a separate error shared by both backends.
When a Form drew cyan with Multiply over a yellow page, both values of
`/I` produced green.

The `gs.blend` in force at `Do` is the outer blend mode. It can be Normal
even when the Form selects Multiply internally. In that case the original
renderer drew the Form directly onto the page. An isolated group needs
its own transparent backdrop for that inner blend, even at full opacity.

### Detection

The [page-resource control](../notes/2026-12-18-page-rendering.md#move-the-blend-state-to-the-page)
exposes a limitation (`ptj3`). Drawing can inherit a resource dictionary
that the scan below never visits. At full opacity the isolated group
can then draw against the page.

`groupContentBlends(doc, stream)` in `pagerender.ts` answers "do this
form's contents use a non-Normal blend mode?" by walking resources, not content:

- scan `/Resources /ExtGState` values for `/BM` other than `Normal`, resolving
  the name through `blendModeFromName` and handling the array form exactly as
  `applyExtGState` already does (first name wins; Illustrator emits the array
  form). Reusing that resolver rather than comparing raw name strings matters:
  it maps both `/Compatible` and unrecognized names to `Normal`, so the scan
  agrees with what the interpreter will actually do;
- recurse into `/Resources /XObject` entries whose `/Subtype` is `/Form`;
- guard resource cycles with a `Set` of visited stream objects, and cap recursion
  at the existing `MAX_OFFSCREEN_DEPTH`.

Rejected alternatives:

- **Parse the content stream** for `gs` operators that actually set a blend. Has
  no false positives, but costs a content parse per group form and duplicates
  work the interpreter already does.
- **Always buffer isolated groups.** Unconditionally correct and trivial, but
  most `/Group` forms are isolated, so it allocates an offscreen buffer for
  nearly every form XObject.

The resource scan over-triggers when an ExtGState is declared but never used.
That is the deliberate direction of error: buffering is always correct and merely
slower, whereas under-triggering is silent wrong pixels.

### Buffer selection

[`drawForm`](../../../src/pagerender.ts) combines the `vp8` rule with
later changes for non-isolated compositing and knockout. Within the
offscreen depth limit, a transparency group needs a buffer when any of
these conditions holds.

- The outer fill alpha is below 1, the outer blend is non-Normal or a
  soft mask applies.
- The group is isolated and its resources indicate an inner blend.
- The group requests knockout.

An inner blend alone can run inline for a non-isolated group. If the
group needs a buffer and blends internally or knocks out, raster output
seeds it with the parent backdrop and removes that contribution during
composition. See [backdrop removal](2026-07-21-non-isolated-group-backdrop-removal-design.md).

## Fixture

`isolatedBlendGroupPdf` in `test/helpers/build-transparency-fixtures.ts`: a
200×200 yellow page, then an isolated group (`/I true`, `ca 1.0`) whose contents
set `/BM /Multiply` and fill a cyan 100×100 square.

- **Isolated** — the blend sees a transparent group backdrop, so it is a no-op;
  the group composites Normal onto the page: `(0,255,255)`.
- **Non-isolated** — the blend sees the yellow page: cyan × yellow `(0,255,0)`.

The colours are chosen so the two answers differ in a channel that is saturated
either way, so antialiasing cannot blur one into the other.

## Verification

The [paired reference images](../../../test/fixtures/svg/PROVENANCE.md#group-isolation-at-full-opacity)
are committed. `otk` added the isolated example and `7wg` added its
non-isolated counterpart. Both have a yellow exterior at (20, 20).

- [Raster tests](../../../test/raster-transparency.test.ts) compare the
  centre at (100, 100) on both PDFs. Removing the inner-blend check
  also fails the isolated case in [the offline comparison](../../../test/svg-golden.test.ts).
- [SVG tests](../../../test/svg-transparency.test.ts) check the CSS
  property `isolation:isolate` on the group at opacity 1 and Multiply
  on the drawing. Chrome and resvg ignored the old presentation
  attribute `isolation="isolate"`. `k01` switched to CSS.
- At the time of `k01` a `<g clip-path>` wrapper independently isolated
  the artwork. `7wg` moved path clips to the painted leaves. Use a
  [fresh browser comparison](../notes/2026-12-18-page-rendering.md#group-isolation)
  to measure a change to the CSS alone. The offline PNG comparison
  runs the PDF rasterizer and never invokes the current SVG writer.

## Risk

Isolated groups that previously drew inline now allocate a buffer, so existing
goldens and raster expectations may shift. Any movement is reported rather than
absorbed by adjusting expectations.
