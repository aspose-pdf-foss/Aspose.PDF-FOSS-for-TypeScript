# Phase 4 — Redaction & Editing (design)

> [Verification and tests for all 14 children](../notes/2026-12-19-content-editing.md)
> · [Redaction coverage](../notes/2026-12-16-redaction-coverage.md)
> · [Edited pages on proof sheets](../notes/2026-12-19-composition-and-navigation.md#compare-edited-pages-with-their-proof-sheets) (`64rc`)

This design (`638.1`) records the shared foundation for epic `638` in the
[content authoring roadmap](2026-06-17-content-authoring-design.md).
The original release introduced rectangle redaction, flattening and
constrained replacement. The API descriptions below include later
support for text-driven redaction, partial image edits, font fallback
and paragraph reflow.

## Scope

Three tracks over a shared foundation:

1. **Redaction** removes intersecting page content, prunes resources,
   updates accessibility text and optionally clears document metadata.
2. **Flattening** appends appearance drawings and removes baked entries
   from the annotation list. The form pass also drops the AcroForm.
3. **Search and replacement** locate text with glyph provenance and
   rewrite the affected operators. Position adjustments are optional.

The editor and visitor support redaction and replacement. Flattening
appends new draws through `pagecontent.ts`. [Compare all three operations](../notes/2026-12-19-content-editing.md#compare-edits-on-the-same-input)
on a page with text, a widget and a FreeText note. Once flattened, the
two appearances contribute to page text search.

### Key decisions (resolved during design)

- **Shared Forms.** Edit the resource path on a private copy. For a
  redaction, isolate affected draws of a repeated Form. Other placements
  can retain the original. A covered field may have widgets on other pages.
  Region-limited replacement can still change another invocation of the
  same Form on that page (`eyrd`). [Test both draws](../notes/2026-12-19-content-editing.md#verify-replacement-and-layout)
  independently of the returned count.
- **Partial images.** The original implementation refused partial overlap.
  The [image rules](../../../README.md#images-under-a-redaction) now cover
  supported XObjects and inline images.
- **Regions.** Rectangle redaction accepts page-space corners.
  [Text redaction](2026-07-03-search-driven-redaction-design.md) passes
  the match's line rectangles to the same removal engine.

### Dependencies (all shipped on `main`)

Phases 1–3 (drawing/`PageGraphics`, image embed, content splicing, form
appearance generation, annotations + `/AP`, XMP) and coordinate text extraction
(`text.ts`, `font.ts`, `content.ts`).

## Existing machinery this builds on

- `content.ts` — `parseContentStream(bytes) → ContentOp[]` and
  `serializeContentStream(ops) → bytes`. The serializer is **re-parse-stable**,
  not byte-identical: re-parsing its output yields the same ops. This is the
  op-level core of F1.
- `text.ts` — `visitContent` tracks graphics and text state through page
  streams and nested Form draws. See [the inspection example](../../../README.md#inspect-the-content-behind-a-match).
- `font.ts` — `TextFont.decodeGlyphs` provides character codes, Unicode
  and advances. Replacement checks that the target font can draw the
  requested characters.
- `pagecontent.ts` — `appendContent` (q/Q-wrapped splicing), `ensureOwnResources`
  /`ensureOwnSubdict` (copy-on-write of inherited resource dicts),
  `registerExtGState`, `freshKey`. Reused by R4 box paint and the flatten track.
- `page.ts` — `Page.Contents` (joined, inflated content bytes), `Page.Resources`
  (inherited-aware).
- `document.ts` — a full rewrite sweeps unreachable objects. Redaction
  requests history removal. `ClearMetadata()` clears document Info and
  catalog XMP when requested.
- `errors.ts` — parsing, unsupported features and resource limits have
  distinct error types.

## Foundation

### F1 — content-stream rewriter (`editcontent.ts`, `EditableContent`)

Represents a page's editable content as a **per-stream op list**:

- **Read.** Normalize `/Contents` to its ordered stream objects; parse each with
  `parseContentStream` into its own `ContentOp[]`. Edits address an op by
  `(streamIndex, opIndex)`.
- **Edit.** Use `topOps(index)` and `setTopOps(index, ops)` on page streams.
  For a Form, use `xobjectOps(path)` and `setXobjectOps(path, ops)`. Call
  `commit()` before saving.
- **Write back.** For each modified stream, `serializeContentStream` the new ops
  into bytes and store them in a **fresh, page-owned** stream object (never
  mutate a possibly-shared input stream). Unmodified streams are left untouched.
- **Copy-on-write for XObjects.** When an edit targets content inside a Form
  XObject reached via `Do`, clone the XObject to a new object number, copy-on-
  write the page's `/Resources` (`ensureOwnResources`/`ensureOwnSubdict`) and
  repoint the `XObject` entry's name to the clone, then edit the clone's content
  stream. Recurse for nested XObjects, carrying the COW path so each level edits
  a page-local copy. The editor caches copied Forms by resource path.

Re-serialization rewrites a whole stream (re-parse-stable, not byte-identical);
acceptable because we are deliberately changing that stream's content.

### F2 — region → glyph/image mapping (provenance walk)

`visitContent(doc, page, visitor, opts?)` emits positioned events. Each
glyph or image has a `quad` and an `addr` containing `path`, `streamIndex`
and `opIndex`. Glyphs also have `elementIndex`, `byteStart`, `byteLen` and
`advance`. An image event identifies a draw of an XObject or inline image.

`mapRegions(doc, page, rects, opts?)` returns `{ glyphs, images }` for
boxes intersecting any input rectangle, including edge contact. A search
region tests the glyph center before layout. Both low-level calls include
hidden layers unless `skipHidden` is true. Use `visitContent` for paths.

## Redaction track (`redact.ts`)

### R1 — glyph-level text removal

Collect F2 `glyph` hits inside the redaction rects; group by
`(cowPath, streamIndex, opIndex)`. For each affected show op, rewrite it to drop
the covered glyphs while preserving the positioning of survivors:

- A glyph whose device quad **intersects** a rect is removed (conservative — any
  overlap removes the whole glyph).
- `Tj`/`'`/`"`: split into a `TJ` (or a sequence of show ops) where removed runs
  become numeric adjustments equal to their text-space advance, so following
  glyphs keep their original positions.
- `TJ`: drop or split covered string elements, inserting a numeric shift equal to
  the removed advance.

The editor replaces each affected stream's operator list once.

### R2 — image removal

For each F2 `image` hit:

- **Fully inside** a rect → remove the draw. For a `Do`, remove the `Do` op; if a
  `q…cm…Do…Q` group exists solely to place this image, remove the group,
  otherwise leave surrounding state ops intact. For an inline image, remove the
  `BI…EI` op.
- **Partial overlap** edits a private image representation where supported.
  Undecodable or unsupported partial images can throw `UnsupportedFeatureError`.

### R3 — resource & metadata sanitization

After R1/R2:

- Recompute the resource names still referenced by the surviving ops of each
  edited stream (`Tf` → Font, `Do` → XObject, `gs` → ExtGState, etc.). Delete
  unused entries from the page's COW'd `/Resources` sub-dicts. Objects that
  thereby become unreachable are swept by a full rewrite. Content still
  in use elsewhere stays reachable. A surviving `Tf` can keep its font.
- Optional `scrubMetadata` flag → call `ClearMetadata()` to drop `/Info` + XMP.

### R4 — redaction box painting

Paint an opaque filled rectangle (default black; configurable fill color) over
each rect via `appendContent` + the `PageGraphics` layer. Appended **after**
removal so the marker sits on top of remaining content.

### R5 — public API + verification

```ts
page.Redact(rects: Rect[], opts?: RedactOptions): void   // Rect = [x0,y0,x1,y1]
doc.Redact(page: number, rects: Rect[], opts?: RedactOptions): void
page.RedactText(find: string | RegExp, opts?: RedactOptions): number
doc.RedactText(find: string | RegExp, opts?: RedactOptions): number
```

Use a one-based document page number. On a private page copy, isolate
repeated Form placements, collect edits for text, images and supported
paths together and prune resources before committing the new streams.
Update marked content and structure bindings, paint the marker and
remove touching annotations and fields unless `keepAnnotations` is true.
Immediate redaction leaves pending marks alone. `scrubMetadata` is opt-in.

Since [`g0rl`](2026-07-03-search-driven-redaction-design.md#behavior),
`RedactText` skips matches without glyph rectangles. A zero count leaves
metadata intact even with `scrubMetadata: true`. An explicit
`page.Redact([], { scrubMetadata: true })` still clears Info and XMP.

Check [the standalone output](../../../README.md#check-the-saved-redaction).
Compare decoded streams, extracted and accessible text, affected pixels
and sibling placements. A raw string scan alone cannot cover all encodings.
For [rotated text](../notes/2026-12-16-redaction-coverage.md#check-rotated-text-after-saving),
compare the first and last glyphs with the full match. An incomplete
edit can prevent another match while leaving individual letters (`i2b5`).

## Flatten track (`flatten.ts`)

### L1 — flatten annotations

For each visible annotation with a resolved normal appearance, including
a supported viewer fallback when `/AP` is absent, perform these steps.

- Register the appearance Form XObject in the page's COW'd `/Resources`
  (`XObject`), under a fresh key.
- Append a draw that maps the XObject's `/BBox` (through its `/Matrix`) onto the
  annotation `/Rect` — the algorithm PDF viewers use: transform the BBox by the
  Matrix, then scale/translate the transformed bounding box to the Rect.
- Remove the annotation from `/Annots`.

Skip Hidden, NoView and switched-off annotations. Never paint a popup.
After collecting painted dictionaries, remove same-page windows whose
direct `/Parent` resolves to one of them. [Check the link direction](../notes/2026-12-19-form-removal-and-flattening.md#check-the-popup-parent)
independently of annotation order. A present but unusable `/AP`
suppresses fallback. Refresh an edited FreeText drawing before baking.
A baked widget may leave its field in the form tree.

### L2 — flatten form fields

Refresh dependent barcodes, generate field appearances, bake eligible
widgets and remove `/AcroForm` including `/XFA`. A skipped widget can
remain in `/Annots`. See [hybrid forms](../notes/2026-12-19-form-removal-and-flattening.md#hybrid-form-comparison).

### L3 — public API

```ts
page.FlattenAnnotations(): number
doc.FlattenAnnotations(): number
doc.FlattenForm(opts?: FieldAppearanceOptions): number
```

The count is the number of appearances painted. Inspect both `/Annots`
and the field tree after reopening. [Apply approved marks](../../../README.md#review-a-redaction-outline)
before flattening to remove marked content.

## Search/replace track (`textedit.ts`)

### S1 — text search

Over F2's positioned glyphs (reusing word/line assembly), find matches for a
string or `RegExp` and return them as `{ text, quads, hits }`, where `hits`
carries op provenance for S2.

### S2 — replacement planning

Plan edits per character and write per glyph. Preserve the unmatched
part of a ligature. A match across several show operators writes its
replacement where the first matched glyph occurs. A complete deletion
requires no encoding. Supported Identity-H and Identity-V fonts can
supply codes for glyphs they actually contain. Callers can request a
font, registered face lookup or fallback fonts.

The default preserves positioning operators. `shiftRest` and `spaceWidth`
adjust the rest of the line. `reflow` can wrap affected paragraphs. See
[replacement behavior and examples](../../../README.md#replace-text).

### S3 — public API

```ts
page.Search(find: string | RegExp, opts?: SearchOptions): TextMatch[]
page.ReplaceText(find: string | RegExp, replacement: string, opts?: ReplaceTextOptions): number
doc.ReplaceText(find: string | RegExp, replacement: string, opts?: ReplaceTextOptions): number
```

The count excludes inferred spaces with no glyphs. Search again after
editing. The document method plans all pages before applying changes.

## Errors

- `UnsupportedFeatureError` can indicate unsupported redaction geometry,
  missing replacement glyphs or an unsafe layout adjustment.
- `TypeError` — malformed rectangles or arguments (non-finite numbers, wrong
  arity), consistent with the rest of the public API.

## Testing strategy

Per-issue vitest TDD with programmatic fixture builders in `test/helpers/`:

- Content with **direct** page text (baseline redaction/replace).
- Text drawn through a **Form XObject shared by two pages** (proves COW
  isolation — the unredacted page keeps its text).
- Image XObjects and inline images with full coverage, partial pixel edits
  and a refusal on undecodable partial input.
- Annotations with `/AP` and AcroForm fields (flatten).

Save and reopen each output. Inspect decoded page and Form streams
as well as the visible and extracted content.

## Limits

The original Phase 4 scope deferred reflow, partial image editing and
search-driven redaction. These are now covered above. A text query cannot
read text stored only in raster pixels. Use explicit rectangles and
verify the rewritten image. Check transparency and blend modes visually
when flattening.

## Module / file layout

| Module | Track | Responsibility |
|---|---|---|
| `editcontent.ts` | F1 | `EditableContent`: per-stream op lists, edit, write-back, XObject COW |
| `text.ts` (refactor) | F2 | content visitor with glyph/image provenance; `extractText` + `mapRegions` consumers |
| `redact.ts` | R1–R5 | glyph removal, image removal, sanitize, box paint, `Redact` API |
| `flatten.ts` | L1–L3 | flatten annotations + form fields, `Flatten*` API |
| `textedit.ts` | S1–S3 | Positioned search, replacement planning and application |

The [foundation plan](../plans/2026-06-19-content-editing-foundation.md)
records the first two implementation steps. The [verification guide](../notes/2026-12-19-content-editing.md)
maps the shipped features to `638.2` through `638.14`.
