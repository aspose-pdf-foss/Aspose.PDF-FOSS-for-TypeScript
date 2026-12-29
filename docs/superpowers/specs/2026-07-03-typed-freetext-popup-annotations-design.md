# Typed FreeText + Popup Annotations

> See the [public callout example](../../../README.md#add-a-freetext-callout-and-popup)
> and [saved geometry](../notes/2026-12-18-authoring.md#freetext-callouts-and-popup-windows).
> The [font checks](../notes/2026-12-18-authoring.md#freetext-appearance-fonts)
> cover the appearance resource key added for `cu3b`.
> [Rectangles, ellipses and lines](../../../README.md#edit-rectangles-ellipses-and-lines)
> also accept a popup. Inspect the parent's appearance and the popup
> links separately.

**Issue:** aspose-pdf-foss-for-ts-ur5 (sub-issue 3 of i1p)
**Date:** 2026-07-03

## Context

Issue `ur5` added typed handles for two subtypes previously accessible
only through `Annotation.Dict`. It shares the page attachment logic with
[geometric annotations](2026-07-02-typed-line-square-circle-annotations-design.md)
and [path annotations](2026-07-03-typed-polygon-polyline-ink-annotations-design.md).
FreeText draws a visible comment. The companion popup records window
placement and initial state for a viewer.

## Scope

- `/FreeText`: a text box drawn directly on the page, including callout leader
  lines (`/CL`, `/IT FreeTextCallout`, `/LE` ending) as well as the plain
  typewriter box.
- `/Popup`: a companion window bound to a parent markup annotation via `/Parent`
  and the parent's `/Popup`. Attach it through `Page.AddPopup` or supply
  `popup` when creating a supported parent.

The first version used Helvetica and plain text. Current FreeText
supports other authoring fonts, a cloudy border, an explicit inner
box and [regeneration after edits](../../../README.md#update-a-freetext-appearance).
Usable rich text in `/RC` takes precedence over `/Contents`.

## Handle classes (`src/annotation.ts`)

### `FreeTextAnnotation extends Annotation`
Live accessors over the annotation dict:

- `Alignment`: `'left' | 'center' | 'right'` ↔ `/Q` (0/1/2). Getter maps the
  number (default `'left'`); setter writes 0/1/2.
- `FontSize`: number ↔ the size operand of `/DA`. Getter parses `/DA` via
  `parseDA` (da.ts); setter rebuilds `/DA` preserving the font token and color.
- `TextColor`: `[r,g,b]` in 0..1 ↔ the fill color of `/DA`. Getter parses `/DA`;
  setter rebuilds `/DA` preserving font token and size. Validates 0..1.
- `BorderWidth`: number ↔ `/BS /W`; reuses `readBorderWidth`/`setBorderWidth`
  (default 1 when absent; setter validates a non-negative finite number).
- `InteriorColor`: `[r,g,b] | undefined` ↔ `/IC` (box background). Setter
  validates components in 0..1; `undefined` deletes `/IC`.
- `Intent`: `string | undefined` ↔ `/IT` name (e.g. `FreeText`,
  `FreeTextCallout`, `FreeTextTypewriter`).
- `CalloutLine`: `number[] | undefined` ↔ `/CL` (a flat list of 4 or 6 finite
  numbers for a tip, optional elbow and attachment).
- `CalloutEnding`: `LineEnding | undefined` ↔ `/LE`. Note `/FreeText /LE` is a
  single name (unlike `/Line /LE`, a `[start, end]` array). Setter validates
  against the existing `LINE_ENDINGS` set.

Setting `FontSize` or `TextColor` rebuilds `/DA` using the existing font
key and preserves the other value. `SetFont` selects a new face and
redraws. After setting text or styling directly, call `RegenerateAppearance`.

`CalloutLine` and `CalloutEnding` also require a redraw. In contrast
to creation, changing `/CL` leaves `/Rect` and `/RD` in place. Keep
the new leader inside the outer rectangle. Assign `'None'` to `/LE`
for a plain line. With `/CL` present and `/LE` absent, the appearance
builder draws an open arrow. Clearing `CalloutLine` leaves `Intent` and
`CalloutEnding` untouched. [Check the saved path](../notes/2026-12-18-authoring.md#edit-the-leader)
and test missing coordinate slots separately (`lu1g`).

### `PopupAnnotation extends Annotation`
- `Open`: `boolean` ↔ `/Open` (mirrors `TextAnnotation.Open`).
- `Parent`: `Annotation | undefined` ↔ `/Parent`, resolved through
  `wrapAnnotation` to the parent's typed handle.

Viewers manage the window. The library writes no popup appearance.
`PopupAnnotation`, `PopupOptions` and `PopupSpec` are module names.
The package entry point exports `FreeTextAnnotation` and `FreeTextOptions`.
Infer the popup type from `page.AddPopup` in public examples.

### Dispatch
`wrapAnnotation` returns a `FreeTextAnnotation` or `PopupAnnotation`
according to `/Subtype`.

### Border width

`DrawingAnnotation` supplies `BorderWidth` for the drawing subtypes,
including [the path annotations](2026-07-03-typed-polygon-polyline-ink-annotations-design.md).
FreeText has its own accessor using the same border width helpers.

## Create API (`Page` methods → `annotation.ts` functions)

The `Page` wrappers delegate to `addFreeText` and `addPopup` in
[annotation.ts](../../../src/annotation.ts). Validate the FreeText
contents, geometry, font and style before attaching the parent.

### FreeText

```ts
export interface FreeTextOptions {
  font?: AuthoringFont;
  innerRect?: FreeTextRect;
  borderEffect?: 'none' | 'cloudy';
  borderEffectIntensity?: number;
  rect: [number, number, number, number];   // the text box, in page space
  contents: string;                          // required displayed text
  fontSize?: number;                         // /DA size, default 12
  textColor?: [number, number, number];      // /DA fill color, default black
  align?: 'left' | 'center' | 'right';       // /Q, default 'left'
  color?: [number, number, number];          // border /C, default black
  fill?: [number, number, number];           // box /IC, omitted -> no fill
  width?: number;                            // border /BS /W, default 1
  callout?: number[];                        // /CL: 4 or 6 finite numbers (page space)
  calloutEnding?: LineEnding;                // /LE at the pointing end; default 'OpenArrow' when callout set
  opacity?: number;                          // /CA, 0..1
  popup?: PopupSpec;                         // auto-attach a companion popup (see below)
}
```

`Page.AddFreeText(opts): FreeTextAnnotation`.

`contents` is required and non-empty. `callout`, when present, must hold exactly
4 or 6 finite numbers. The pointing end of the callout is its first point
(`/CL[0..1]`); the last point attaches to the text box.

### Popup

```ts
export interface PopupSpec {
  rect?: [number, number, number, number];   // popup window box; default derived from parent /Rect
  open?: boolean;                            // /Open, default false
}

export interface PopupOptions extends PopupSpec {
  parent: Annotation | PdfDict;              // the markup this popup belongs to (must be an attached, indirect annotation)
}
```

`Page.AddPopup(opts): PopupAnnotation`. Builds a `/Popup` annotation dict, sets
its `/Parent` to the parent's ref, and sets the parent's `/Popup` to the new
popup's ref. When `rect` is omitted it defaults to a ~200×100 box placed beside
the parent's `/Rect` (right edge, top-aligned).

`addPopup` accepts the parent handle or dictionary. It finds an indirect
reference in this page's `/Annots`. A missing reference, including a parent
on another page, raises `UnsupportedFeatureError`. Invalid rectangle
coordinates raise `TypeError`. The default window is closed.
Each call appends a window, even if the parent already has one
(`nul7`). To change the initial state, [edit the linked popup](../../../README.md#add-a-freetext-callout-and-popup)
and verify both references after reopening.

Pass a boolean `open` on both creation paths. `createPopup` currently
tests truthiness, so JavaScript `'false'` opens the window. The `Open`
setter checks the type (`bjir`). The parent lookup checks page membership
but accepts another popup. [A nested window](../notes/2026-12-19-form-removal-and-flattening.md#check-the-popup-parent)
can retain the flattened parent through two `/Parent` links (`l3ip`).

### Auto-popup

Centralized in the existing `createAnnotation` helper: add an optional
`popup?: PopupSpec` to `BaseAnnotInit`. When set, after the parent dict is
allocated and pushed onto `/Annots`, `createAnnotation` builds and links a popup
via the shared `createPopup(doc, page, parentRef, spec, parentDict)` implementation (the same
one `addPopup` uses).

The `popup` option is available for FreeText, squares, circles, lines,
polygons, polylines, ink, text markup, stamps, text notes, carets and
redaction marks. [Flattening](../notes/2026-12-19-form-removal-and-flattening.md#text-markup-and-popup-windows)
counts a painted parent and removes its linked popup on the same page.
[Direct removal](../notes/2026-12-19-interactive-actions-and-stamps.md#remove-a-note-with-a-popup)
acts on one list entry. Check for a surviving window that still references
the parent.

## Appearance generation

[`addFreeText`](../../../src/annotation.ts) registers the font, writes
`/DA` and `/Q` and calls `RegenerateAppearance()`. The
[appearance builder](../../../src/annotdraw.ts) draws the fill, border,
leader and text. [`wrapTextBody`](../../../src/appearance.ts) takes a
`FontDriver` and the required font key registered in the appearance.
Check the `Tf` operand against that Form's own `/Resources /Font`.
For plain text without a bound resource the drawing uses `AP_FONT_KEY`
(`F0`), even when `/DA` names `Helv`. A bound resource keeps the selected
key. [Compare fonts after reopening](../notes/2026-12-18-authoring.md#compare-page-and-appearance-fonts)
with a different face registered under `F0` on the page.

A plain box uses the normalized rectangle. For a callout, expand it to
enclose the leader points with padding of `max(8, 3 * width)` points.
Record the original text box or supplied `innerRect` as offsets in `/RD`.
The first `/CL` point gets the `/LE` decoration. A six-number leader
bends at its middle point. `/IT` is `FreeTextCallout`.

## Testing (`test/`)

Fixtures in `test/helpers/build-annot-target.ts` (mirroring
`buildShapeReadTarget`): a read-back builder producing a page with a `/FreeText`
(with `/DA`, `/Q`, `/IC`, `/BS`, `/CL`, `/LE`) and a `/Popup` linked to a parent
markup (parent `/Popup` → popup, popup `/Parent` → parent).

`test/annotation.test.ts` additions:

- **Read model:** typed handles from `Page.Annotations`; `Alignment`,
  `FontSize`, `TextColor`, `BorderWidth`, `InteriorColor`, `Intent`,
  `CalloutLine`, `CalloutEnding` read correctly for FreeText; `Open` and a typed
  `Parent` for Popup.
- **Setters:** round-trip each accessor; `FontSize`/`TextColor` each preserve the
  other in `/DA`; `undefined`/out-of-range/malformed inputs rejected with
  `TypeError`.
- **Create FreeText:** `AddFreeText` attaches a well-formed dict to `/Annots`
  with `/Type /Annot`, `/Subtype /FreeText`, `/Rect`, `/DA`, default `/F` print,
  and an installed `/AP /N` Form XObject. Callout variant sets `/CL`, `/LE`,
  `/IT FreeTextCallout`, and an enlarged `/Rect` + `/RD`.
- **Create Popup:** `AddPopup` attaches a `/Popup` dict, sets its `/Parent` to
  the parent ref, and sets the parent's `/Popup` to the popup ref; no `/AP`.
- **Auto-popup:** an `Add*` call with `popup` attaches both the parent and a
  linked popup; the linkage is symmetric.
- **Appearance sanity:** decoded FreeText `/AP /N` contains text (`Tj`), the
  callout stroke (`m`/`l`/`S`) and arrowhead path, and `/GS0 gs` when
  `opacity < 1`.
- **Validate-before-attach:** invalid inputs (empty contents, bad `/CL` length,
  parent with no ref, out-of-range colors) throw before `/Annots` grows.

Run `npm run typecheck` and `npm test` green before closing.

## Docs (`README.md`)

- [Create a callout and popup](../../../README.md#add-a-freetext-callout-and-popup)
  with `AddPopup` or the `popup` option. Check `Open` and `Parent`.
- [Edit the saved leader](../../../README.md#edit-a-saved-callout) and
  [refresh the appearance](../../../README.md#update-a-freetext-appearance)
  before flattening the note.
- Check [the current subtype list](../../../README.md#create-and-search-annotations).
  [Ink, Polygon and Polyline](../../../README.md#edit-polygons-polylines-and-ink)
  also have typed handles (`g6p`).
