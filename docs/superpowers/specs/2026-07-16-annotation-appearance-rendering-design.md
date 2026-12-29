# Render annotation & form-field /AP appearances in ToImage/ToSvg

Issue: `aspose-pdf-foss-for-ts-57b`
Date: 2026-07-16

## Result

`57b` added normal appearances to static renders. `vdp` then aligned
[flattening](../../../README.md#flatten-annotations-and-forms) with
rendering. Both skip popup windows, including an open popup with a
usable appearance. [Flatten one of two copies](../notes/2026-12-19-form-removal-and-flattening.md#flatten-one-copy-of-a-review)
to check that the other copy keeps an interactive popup even though
both page rasters match. The original implementation sequence follows.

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
The current key-presence check also suppresses it for `/AP null` (`xou4`).
Compare the [three square variants](../notes/2026-12-18-page-rendering.md#annotation-and-widget-previews)
before changing the resolver shared by previews and flattening.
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

The test uses the window's direct `/Parent`. A missing reverse `/Popup`
link does not prevent removal. Two windows pointing to the same baked
parent both leave the list. A window pointing to another window can
retain a chain back to the baked markup (`l3ip`). [Compare all three
flattening entry points](../notes/2026-12-19-form-removal-and-flattening.md#check-the-popup-parent)
on fresh copies. Check the saved annotation list and reachable parents
separately from the draw count.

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

`ToSvg`, `ToImage` and `ToPixels` accept `annotations?: boolean`. It
defaults to `true`. The built-in renderers pass the selection to
`interpret` for each call. A custom raster backend receives the resolved
boolean in its request.

The [preview example](../../../README.md#preview-annotations-and-widgets)
compares the default appearance pass with `annotations: false`. Artwork
already flattened into page content remains visible in both outputs.

## Error handling

`drawAnnots` handles errors around each `drawForm` call. In ordinary
preview mode a malformed appearance can be skipped while following
annotations still draw. Strict mode propagates the failure. Resource
limits are rethrown in both modes.

## Testing

The [rendering tests](../../../test/annotrender.test.ts) use constructed
appearance streams and widget states. See the [PNG and SVG checks](../notes/2026-12-18-page-rendering.md#annotation-and-widget-previews)
for the expected path coordinates and sample pixels.

- a stamp paints inside its `/Rect` and leaves outside pixels unchanged
- the SVG path coordinates include the appearance's 2× `/Matrix` scale
- `/F` Hidden (2) and NoView (32) are skipped
- `/Subtype /Popup` is skipped
- a widget `/AS` selects the right `/N` sub-state (checkbox on vs. off)
- visible text fields and signature widgets can supply normal appearances
- `annotations: false` suppresses the pass
- supported annotations without `/AP` can draw a fallback
- a missing `/AS` match in an existing state dictionary prevents painting
- a malformed `/AP` does not suppress a following good annotation

The [flattening tests](../../../test/flatten-annotations.test.ts) check
the draw count, retained annotations and full-save reachability. The
[tagged cases](../../../test/flatten-struct.test.ts) distinguish a
painted parent from a discarded popup.

## Out of Scope

- Static rendering has no pointer state. It ignores rollover (`/R`) and
  mouse-down (`/D`) appearances. `/AS` selects a state within `/N`.
- Tiling patterns, soft masks, blend modes, transparency groups inside
  appearance streams — they degrade exactly as they do in page content today
  (see [transparency groups](2026-07-21-render-transparency-design.md)).
