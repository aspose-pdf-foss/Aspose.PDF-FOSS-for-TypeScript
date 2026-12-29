# Redact annotation: mark mode, overlay text and style

> `ar2o` · [Compare four saved copies](../notes/2026-12-16-redaction-coverage.md#compare-four-saved-copies).
> Deleting a mark and applying it can leave identical annotation counts.
> On a [shared field](../../../README.md#review-a-mark-over-a-shared-field),
> inspect every widget and the saved value. Flattening a visible
> widget can add its answer to the page text.

> `mssf`, `nmjf` · Applying a mark now handles [overlapping annotations](../notes/2026-12-16-redaction-coverage.md#overlapping-annotations-and-fields)
> and [marks the replacement](../notes/2026-12-16-redaction-coverage.md#marker-and-overlay-tagging) when a structure tree exists.

> `ar2o` · A pending mark outlines each quad. Flattening consumes a
> [baked mark](../notes/2026-12-16-redaction-coverage.md#pending-marks-and-flattening)
> and leaves the original content intact. [Hidden marks and missing appearances](../notes/2026-12-16-redaction-coverage.md#marks-without-a-visible-outline)
> can survive flattening and still apply.
> The [page warning](../notes/2026-12-16-redaction-coverage.md#what-the-warning-can-establish)
> checks the applied fill. Test the pending annotation through its appearance.

> [Applying a mark](../../../README.md#mark-then-apply) uses each quad's
> bounding rectangle for glyphs, images and supported paths. Saving a
> pending mark leaves the underlying content intact.
> See the [cid0 regression checks](../notes/2026-12-16-redaction-coverage.md).

Closes `0pvw.1` (epic `0pvw`, annotation coverage completion). Parity target:
`Aspose-PDF-FOSS-for-Go` `_examples/feature_showcase/main.go`.

[`AddRedact` and `MarkRedactText`](../../../README.md#mark-then-apply)
create pending annotations. `ApplyRedactions` consumes those marks and
uses the shared region editor. `Redact` and `RedactText` remain available
for immediate edits.

## API

```ts
// page.ts
AddRedact(opts: RedactAnnotationOptions): RedactAnnotation
MarkRedactText(find: string | RegExp, opts?: MarkRedactTextOptions): number
ApplyRedactions(opts?: ApplyRedactionsOptions): number

// document.ts — mirrors, as Redact/RedactText already have
MarkRedactText(find: string | RegExp, opts?: MarkRedactTextOptions): number
ApplyRedactions(opts?: ApplyRedactionsOptions): number
```

`MarkRedactTextOptions` combines the annotation options except `quads` and
`rect` with `SearchOptions` except `actualText` and `glyphRecovery`.
The search forwards `region`, `ignoreCase` and `wholeWord` and always
includes hidden layers. Like [immediate redaction](2026-07-03-search-driven-redaction-design.md#behavior),
it skips matches with no glyph rectangles (`g0rl`). A match across two
lines adds one annotation with two quads. The return value counts
annotations added. On [rotated text](../notes/2026-12-16-redaction-coverage.md#check-rotated-text-after-saving),
one mark and one application can still leave the first and last
characters of a match on the page (`i2b5`).

`ApplyRedactionsOptions` accepts `scrubMetadata` and `keepAnnotations`,
both false by default. Each applied region takes its colour from the mark.
Applied marks are consumed even when overlapping annotations are kept.

`RedactAnnotationOptions` reuses the `FreeTextOptions` vocabulary already in
`annotation.ts`, so the two text-bearing annotations read alike:

| Option | Writes | Default |
|---|---|---|
| `quads` \| `rect` | `/QuadPoints` (exactly one of the two; `rect` expands to a single quad) | required |
| `color` | `/C` — the pending-mark outline | `[1, 0, 0]` red |
| `fill` | `/IC` — painted over the region on apply | `[0, 0, 0]` black |
| `overlayText` | `/OverlayText` | absent |
| `repeat` | `/Repeat` | `false` |
| `align` | `/Q` (`'left'` \| `'center'` \| `'right'`) | `'left'` |
| `fontSize`, `textColor` | `/DA` (font `Helv`) | `12`, `[1, 1, 1]` white |
| `contents`, `author`, `opacity`, `popup` | `/Contents`, `/T`, `/CA`, `/Popup` | absent |

The name distinguishes it from `RedactOptions` in `redact.ts`, which configures
the unrelated destructive `Redact`. This is the same collision
`StampAnnotationOptions` resolved against `stamp.ts`'s `StampOptions`.

`RedactAnnotation` exposes `QuadPoints`, `InteriorColor`, `OverlayText`,
`Repeat`, `Alignment`, `FontSize`, `TextColor`, `Author` and a read-only
`Overlay` for `/RO`. Check [edited regions](../notes/2026-12-16-redaction-coverage.md#check-edited-regions)
separately. Changing `QuadPoints` alone leaves the original rectangle
and preview in place (`irag`). Complete zero-area quads can be counted
as applied (`cpw3`).

`/RO` is read but never authored. It is a form XObject holding arbitrary overlay
artwork; honouring one that Acrobat wrote costs a `Do`, while authoring one adds
a second way to say what `/IC` + `/OverlayText` already say.

### Shared accessors

`QuadPoints` already exists on `MarkupAnnotation`, and `Alignment` and
`InteriorColor` on `FreeTextAnnotation`. `RedactAnnotation` needs all three and
TypeScript has single inheritance, so the bodies move to module-private
get/set helpers in `annotation.ts` that all three classes delegate to. A third
copy of the same `/QuadPoints` validation is how the two halves of a shared
grammar drift apart.

## Modules

| File | Change |
|---|---|
| `src/annotation.ts` | `RedactAnnotation`, `RedactAnnotationOptions`, `addRedact`, the `wrapAnnotation` case, shared accessor helpers |
| `src/annotdraw.ts` | `redactMarkBody(qs, color)` — the pending-mark outline |
| `src/redactapply.ts` | **new**: `applyRedactions`, `paintRedactOverlay`, `markRedactText` |
| `src/redact.ts` | Select matches with `redactionMatches` and apply region edits with `redactRegions`. |
| `src/page.ts`, `src/document.ts`, `src/index.ts` | wiring and exports |
| `README.md`, `CLAUDE.md` | user-facing docs and the architecture note |

`redactapply.ts` is its own module because `redact.ts` owns destructive content
surgery — glyph rewriting, image re-encoding, resource pruning — and imports no
annotation code. The apply layer reads annotation dicts and paints overlays,
which is a different job with a different dependency set. Same split as
`imageredact.ts` out of `redact.ts`, `annotdraw.ts` out of `annotation.ts`,
`tocrender.ts` out of `toc.ts`.

No cycle: `page.ts → redactapply.ts → { redact.ts, annotation.ts, stamp.ts }`,
and nothing in that second row imports `redactapply.ts`.

### The redact.ts seam

`redactPage` fuses four steps: remove content, sanitize resources, commit, paint.
The first three are exactly what apply needs and their order is load-bearing —
the module's own comment records that a split pass lets glyph rewrites and image
removals drift each other's op indices. So the painter becomes a parameter:

```ts
export function redactRegions(
  doc: Document, page: Page, rects: Rect[], paint: (rects: Rect[]) => void,
): void
```

`redactPage` passes `rs => paintRedactionBoxes(doc, page, rs, opts.color)`;
`applyRedactions` passes a closure that paints each annotation's overlay. One
copy of the ordering, two painters.

**Invariant:** the removal → sanitize → commit ordering lives in `redactRegions`
and nowhere else. A second caller that re-derives it is a caller that will
eventually re-derive it wrong, and the failure is silent: the content looks
redacted and the op indices are off by the length of an earlier edit.

## Mark appearance

`AddRedact` installs an `/AP /N` that strokes each quad's outline in `/C`, with
no fill. The content underneath stays readable.

**Decision `ar2o`.** `ToImage`, `ToSvg` and `FlattenAnnotations` use the
same normal appearance. An opaque preview could hide extractable text
in all three. Keep `/IC` and `/OverlayText` for application. A review
label drawn separately with `AddText` belongs to page content and can
outlive the mark. See the [consumer checks](../../../test/redact-mark-preview.test.ts).

## Apply pipeline

```
page.ApplyRedactions(opts)
  1. collect RedactAnnotation[] from the page's own /Annots, in /Annots order
  2. rects = each annotation's /QuadPoints reduced to one Rect per quad
     (the quad's bounding box, via quadsBBox), falling back to its /Rect
     — one with neither is skipped and not counted, never thrown
  3. rects empty -> return 0; no content rewrite, no metadata scrub
  4. redactRegions(doc, page, rects, paint):
        removeRegionContent    glyphs + images, one fused pass
        sanitizeResources      prune what that orphaned
        ec.commit()
        paint -> paintRedactOverlay per annotation
  5. page.RemoveAnnotation(annot) for each
  6. opts.scrubMetadata -> doc.ClearMetadata()
  7. return the number of annotations applied
```

Steps 4 and 5 must stay in that order. The overlay painter needs the annotation
dicts alive, and the paint must land after `ec.commit()` so it sits on top of
what survived.

Removal goes through `Page.RemoveAnnotation`, not a raw `/Annots` splice, because
that is what calls `untagObjects` — the invariant recorded in `CLAUDE.md` for
`struct.ts`. A tagged annotation is also named by an `/OBJR` reachable from
`/Root`, so a raw splice leaves it in the saved bytes with no `/Annots` entry
anywhere. Once detached, the pending-mark `/AP` is unreachable and `Save()`'s
mark-sweep collects it.

Falling back to `/Rect` when `/QuadPoints` is absent is for documents we did not
author; `AddRedact` always writes `/QuadPoints`.

## Overlay painting

1. A usable imported `/RO` Form takes precedence. The pending preview
   still uses its own normal appearance.
2. Otherwise `paintRedactionBoxes` fills the bounding rectangle of
   each quad with the RGB `InteriorColor`, defaulting to black.
   [Converting a pending mark to gray](../notes/2026-12-17-colour-and-raster.md#check-redaction-fill-after-conversion)
   can cause the fallback because the getter expects three components (`d0tf`).
3. `stampText` draws a nonempty caption in Helvetica using the
   `/DA` colour and positive size, or 12 pt if the size is zero.
   `/Q` selects the anchor for one caption. With `Repeat`, the painter
   starts at the left and advances by 1.2 times the measured width
   across and 1.2 times the size down. A box too small for one tile
   can show no caption.

The [annotation sweep](2026-08-05-redact-annotations-design.md) removes
overlapping annotations by default. In a tagged document check both
[artifact boxes and tagged captions](../notes/2026-12-16-redaction-coverage.md#marker-and-overlay-tagging).

## Errors

Validation runs before any allocation, so a rejected call leaves the document
byte-identical — the rule `formcreate.ts` states and the whole `Add*` family
follows.

| Case | Behaviour |
|---|---|
| Both `quads` and `rect`, or neither | `TypeError`; no annotation added |
| Malformed quads, colour out of 0..1, non-positive `fontSize`, bad `align` | `TypeError`; no annotation added |
| `ApplyRedactions` with no marks | returns `0`; document untouched |
| `/Redact` with neither `/QuadPoints` nor `/Rect` | skipped, not counted, not thrown |
| Partially-covered undecodable image | `UnsupportedFeatureError` from the existing pipeline |

The last one is why step 5 follows step 4: the throw happens inside
`removeRegionContent`, before `ec.commit()`, so a failed apply leaves both the
page content and the marks intact and the call can be retried.

## Testing

Programmatic fixtures via `test/helpers/`, matching the existing builder style.

1. **A mark is not a redaction.** `AddRedact`, `Save`, `Open`, and `GetText()`
   still returns the secret. This is the assertion the whole design exists to
   make true; it must fail if `AddRedact` ever starts removing content.
2. **Apply is destructive.** After `ApplyRedactions()`, `GetText()` no longer
   contains the secret, no `/Redact` annotation remains, and the count is right.
3. Round-trip: every authored key reads back through `wrapAnnotation` as a
   `RedactAnnotation` with working accessors.
4. Overlay: the `/IC` fill and the overlay text reach page content; `/Q` moves
   the anchor; `/Repeat` emits more than one draw of the text.
5. `/RO` precedence, on a hand-built annotation: the form is drawn and the
   `/IC` fill and overlay text are not.
6. [Check page and document marking](../../../test/redact-search.test.ts)
   with a lookahead, an inferred space and a line break. Each alone
   returns zero without adding a mark. In a mixed search, check that
   the multiline match produces one mark, then verify the original text
   remains until application.
7. Empty page: `ApplyRedactions()` returns `0` and rewrites nothing.
8. Validation: `quads` and `rect` together throw and add no annotation.
9. A tagged `/Redact` annotation is untagged on apply — no surviving `/OBJR`.
10. A partially-covered undecodable image throws, leaving content and marks
    intact.

Assertions 1 and 9 are the ones to mutation-test: both pass trivially on a
correct implementation and both cover a failure that is invisible in the
rendered page.
