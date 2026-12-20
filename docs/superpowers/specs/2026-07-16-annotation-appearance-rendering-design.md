# Render annotation & form-field /AP appearances in ToImage/ToSvg

Issue: `aspose-pdf-foss-for-ts-57b`
Date: 2026-07-16

## Result

`57b` added normal appearances to static renders. `vdp` then aligned
[flattening](../../../README.md#flatten-annotations-and-forms) with
rendering. Both skip popup windows, including an open popup with a
usable appearance. The original implementation sequence follows.

## Approach

Both backends already funnel through `interpret()` (`src/pagerender.ts`), and
`drawForm()` in the same module already implements everything an `/AP` stream
needs: `/Matrix ∘ CTM`, a clip to `/BBox`, the stream's own `/Resources`, and
depth + cycle guards. The feature is therefore a post-content pass over
`/Annots` that reuses `drawForm`. SVG and raster both light up with no backend
changes.

Both consumers use the read-only appearance resolver. Only flattening
allocates new indirect objects for the page's resources.

## Components

### `src/annotappearance.ts`

The single home for the `/AP` resolution rules. Read-only — never mutates the
document.

```ts
export interface AnnotAppearance {
  entry: PdfObject;   // the raw /N (or /AS-selected) entry, un-promoted
  stream: PdfStream;  // the resolved appearance stream
  place: Matrix;      // /Rect + /BBox + /Matrix placement matrix
}

export function isAnnotVisible(doc: Document, annot: PdfDict): boolean;
export function resolveAppearance(doc: Document, annot: PdfDict): AnnotAppearance | undefined;
```

`isAnnotVisible` rejects Hidden (flag 2), NoView (flag 32), `/Popup`
and annotations hidden by the default optional-content configuration.
Rendering, drawn-text search and flattening share this check.

`resolveAppearance` selects the normal stream or the state named by
`/AS`. A missing `/AP` allows a supported viewer fallback, including
text markup. An unusable existing `/AP` suppresses that fallback.
A missing bounding box or degenerate placement can also prevent painting.

### `src/flatten.ts`

Only flattening promotes a direct appearance to an indirect object for
the page's XObject resources. It uses `place` for the transformation
and counts each painted appearance.

After the pass, `flattenPageAnnots` checks the remaining popups against
the set of dictionaries baked on this page. A popup can appear before
its parent. Removing it with the baked parent prevents `/Parent` from
keeping the old annotation reachable on save. A standalone popup or a
popup whose parent survived stays in `/Annots`. See the [green square
and yellow popup checks](../notes/2026-12-19-form-removal-and-flattening.md#text-markup-and-popup-windows).

### `src/pagerender.ts`

[`interpret`](../../../src/pagerender.ts) walks page content and then
calls `drawAnnots` unless `annotations` is false. Each visible annotation
with a usable appearance starts with a fresh graphics state. Its colour,
clip and text state cannot leak into the next annotation.

### Matrix composition

`placementMatrix(bbox, matrix, rect)` (`src/text.ts`) maps the *`/Matrix`-
transformed* BBox onto `/Rect`. `drawForm` then re-applies the stream's
`/Matrix`, so the effective transform is `Matrix × place × base` and the BBox
clip is computed under the same CTM. This matches PDF 32000-1 §12.5.5 (the
appearance-stream placement algorithm).

## Public API

`SvgOptions.annotations?: boolean` and `ImageOptions.annotations?: boolean`,
both defaulting to `true`, plumbed through to `interpret`.

Appearances composite by default: that matches every viewer, and a default that
omitted them would leave the reported bug unfixed. Callers wanting content-only
output pass `annotations: false`.

## Error handling

`drawAnnots` handles errors around each `drawForm` call. In ordinary
preview mode a malformed appearance can be skipped while following
annotations still draw. Strict mode propagates the failure. Resource
limits are rethrown in both modes.

## Testing

New `test/annotrender.test.ts`, with fixtures authored through the public API
(`page.AddStamp` and friends already generate `/AP` streams), mirroring the
existing `test/helpers/` builder style. Where a case needs an `/AP` shape the
public API will not produce (a custom `/Matrix`, a widget `/AS` sub-state
dictionary), the fixture builds the annotation dict directly.

- a stamp `/AP` composites at its `/Rect` — SVG assertion on the emitted
  transform; raster pixel probe inside vs. outside the Rect
- `/BBox` smaller than `/Rect` scales the placement; a `/Matrix` rotation
  produces correct bounds
- `/F` Hidden (2) and NoView (32) are skipped
- `/Subtype /Popup` is skipped
- a widget `/AS` selects the right `/N` sub-state (checkbox on vs. off)
- a filled text field and a signature appearance render
- `annotations: false` suppresses the pass
- supported annotations without `/AP` can draw a fallback
- a missing `/AS` match in an existing state dictionary prevents painting
- a malformed `/AP` does not suppress a following good annotation

The [flattening tests](../../../test/flatten-annotations.test.ts) check
the draw count, retained annotations and full-save reachability. The
[tagged cases](../../../test/flatten-struct.test.ts) distinguish a
painted parent from a discarded popup.

## Out of Scope

- **`/D` (down) appearances.** `/D` is shown only while a mouse button is held
  on a widget. A static page render has no mouse state, so `/D` is unreachable
  and every viewer composites `/N`. The issue's acceptance criteria mention
  `/D`; it is dropped as YAGNI. `/AS` is still honored — it selects the
  sub-state *within* `/N`.
- Tiling patterns, soft masks, blend modes, transparency groups inside
  appearance streams — they degrade exactly as they do in page content today
  (see [transparency groups](2026-07-21-render-transparency-design.md)).
