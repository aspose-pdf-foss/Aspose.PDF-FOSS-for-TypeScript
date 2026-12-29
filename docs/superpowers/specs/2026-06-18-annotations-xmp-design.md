# Annotations + XMP Metadata — Design Spec (Phase 3)

> **Implementation guide (`crz`).** The [saved-file example](../notes/2026-12-19-interactive-actions-and-stamps.md#phase-3-annotation-and-metadata-checks)
> checks the four original annotation families alongside the document
> properties. See [link actions and destinations](../../../README.md#add-and-inspect-links)
> and [metadata mirroring](../../../README.md#mirror-document-properties)
> for the current public API.
> The [saved review checks](../notes/2026-12-19-interactive-actions-and-stamps.md#edit-and-exchange-a-saved-review)
> cover editing, deleting and exchanging the four `tum` annotation
> families while retaining the target document's Info and XMP authors.
>
> The [text markup example](../../../README.md#mark-up-text-on-a-page) shows
> the shipped `vpm` API and the later popup option. See the [appearance and
> flattening checks](../notes/2026-12-19-form-removal-and-flattening.md#text-markup-and-popup-windows)
> for saved output. `byx` added the [0.4 highlight default](../notes/2026-12-19-form-removal-and-flattening.md#highlight-opacity)
> while preserving explicit opacity and opaque stroke defaults.

Date: 2026-06-18

## Context

This is **Phase 3** of the content-authoring roadmap
(`docs/superpowers/specs/2026-06-17-content-authoring-design.md`). Phases 1,
1b, 2a, and 2b have shipped on `main`: a buffered `PageGraphics` drawing layer
(`graphics.ts`), shared page-content helpers (`pagecontent.ts`), image
embedding (`imageembed.ts`), text stamping (`stamp.ts`), encrypted `Save`
(`encrypt.ts`), and form-field appearance generation (`appearance.ts` + `da.ts`
+ Standard-14 metrics in `metrics.ts`).

Before Phase 3, `Page.Annotations` exposed raw dictionaries and the
metadata API covered the trailer's `/Info` dictionary. The XMP work
added the catalog's `/Metadata` stream. See [the current structured
write API](../../../README.md#mirror-document-properties) for `82q`.

Phase 3 delivers two independent tracks:

1. **Annotations** — a typed model over `/Annots`, plus create/edit/delete and
   four concrete subtype families (text notes, links, text-markup, stamps),
   with generated `/AP` appearance streams for text markup and stamps.
   Text notes and links are created without an appearance stream.
2. **XMP metadata** — read and write the document-level XMP packet, kept
   consistent with `/Info`.

Annotation properties belong to the annotation dictionary. Changing
the author of a text note leaves the document's Info and XMP authors alone.

## Goals

- A typed `Annotation` model (base class + subclasses) exposing the common
  annotation fields with live setters, mirroring the `Field`/`Page` live-dict
  pattern.
- Typed `Page.Add*` methods to create text notes, links, text-markup
  (highlight/underline/strikeout/squiggly), and stamps; `Page.RemoveAnnotation`
  to delete.
- Build markup and stamp appearances as Form XObjects with local resources.
  See [appearance generation](#module-c--appearance-generation) for the
  operators used by each subtype.
- `Document.GetXmp`/`SetXmp` for the `/Root /Metadata` XMP packet, with shared
  fields auto-mirrored between `/Info` and XMP.
- Use the library's XML and RDF readers and writers with zero runtime dependencies.

## Original scope and later additions

- The original families were Text, Link, text markup and Stamp. The
  [current annotation guide](../../../README.md#create-and-search-annotations)
  also covers shapes, ink, FreeText, popups and other subtypes.
  Form code manages widgets.
- Highlight appearances fill the quads and select a local graphics
  state for opacity below one. [Group compositing](../notes/2026-12-18-page-rendering.md#group-opacity-with-omitted-isolation)
  belongs to rendering.
- [Text markup](../../../README.md#mark-up-text-on-a-page) takes
  caller-supplied corners. Later work added [annotation and field flattening](../../../README.md#flatten-annotations-and-forms).
- The original structured view covered Dublin Core, XMP basic and PDF.
  Later work added [custom properties](../../../README.md#edit-custom-xmp-properties)
  and [typed writes](2026-09-24-xmp-typed-writes-design.md).
- CMYK / ICC / Separation colors. Annotation colors are DeviceRGB `0..1` only
  (matching the drawing-layer non-goals).

## Module A — Annotation model & read API

### Public surface

```ts
// page.ts — BREAKING: return type changes from PdfDict[] to Annotation[]
get Annotations(): Annotation[]
```

`Page.Annotations` now returns typed wrappers. Each element is an instance of
`Annotation` or one of its subclasses, chosen by `/Subtype`; an unrecognized
subtype yields a base `Annotation`. Every wrapper still exposes `.Dict` as a raw
escape hatch, so callers who relied on the old `PdfDict[]` can read
`page.Annotations.map(a => a.Dict)`.

### Class hierarchy (`src/annotation.ts`)

The [current declarations](../../../src/annotation.ts) define the live
handles. These are the members used by the original four families.

| Handle | What to read or edit |
|---|---|
| `Annotation` | `Subtype` is read-only. `Dict` references the live dictionary. `Rect` reads the first four entries as two opposite corners, or returns `undefined` if any is missing or nonnumeric. Assign four numbers to replace it. |
| Common properties | Assign RGB to `Color`. [Check the imported `/C` length](../notes/2026-12-19-interactive-actions-and-stamps.md#read-common-annotation-properties) before treating the first three values as RGB. `Contents`, `Name` and `ModDate` map to `/Contents`, `/NM` and `/M`. `Opacity` reads the stored `/CA`. Assigning `undefined` clears the corresponding entry. |
| Flags | `Flags` is an integer bitmask. `Print` and `Hidden` edit bits with values 4 and 2 independently. |
| `TextAnnotation` | `Icon` maps to `/Name`, `Author` to `/T` and `Open` to the note's own `/Open`. A companion popup has an independent flag. |
| `LinkAnnotation` | Read `Action` (`PdfAction`) and `Dest` (`OutlineDest`) independently. Either can be `undefined`. Edit `Highlight` and `BorderWidth` without changing the target. |
| `MarkupAnnotation` | Read `MarkupType` and assign `QuadPoints` in groups of eight numbers. |
| `StampAnnotation` | `StampName` edits `/Name`. Changing it leaves existing artwork in place. |

Validation matches `stamp.ts`/`page.ts` style: setters throw `TypeError` on
non-finite numbers, wrong array lengths, or out-of-range colors/opacity. Date
reads reuse `parsePdfDate`; date writes reuse `formatPdfDate`. Text reads/writes
reuse `decodePdfText`/`encodePdfText`.

`wrapAnnotation(doc, dict): Annotation` is the internal factory that selects the
subclass from `/Subtype`.

## Module B — Annotation create / edit / delete

The shipped API for `pjo` uses type-specific page methods. The generic
`Page.AddAnnotation` proposed in the issue became an internal helper,
`createAnnotation`. A structure element's `AddAnnotation` tags an existing
annotation. See the [note lifecycle](../../../README.md#create-edit-and-remove-a-note)
for the public create, edit, save and remove sequence.

### Public surface (`src/page.ts`)

```ts
AddTextNote(opts: TextNoteOptions): TextAnnotation;
AddLink(opts: LinkOptions): LinkAnnotation;
AddHighlight(opts: MarkupOptions): MarkupAnnotation;
AddUnderline(opts: MarkupOptions): MarkupAnnotation;
AddStrikeOut(opts: MarkupOptions): MarkupAnnotation;
AddSquiggly(opts: MarkupOptions): MarkupAnnotation;
AddStamp(opts: StampAnnotationOptions): StampAnnotation;
RemoveAnnotation(a: Annotation | PdfDict): void;

interface TextNoteOptions {
  rect: [number, number, number, number];
  popup?: PopupSpec;
  contents?: string;
  icon?: string;          // /Name defaults to Note. The separate Name property writes /NM.
  open?: boolean;         // defaults to false. Use popup to create a companion.
  color?: [number, number, number];
  author?: string;        // /T
}
interface LinkOptions {
  rect: [number, number, number, number];
  action: PdfAction;
  border?: number;        // border width in points; default 0 (invisible)
  highlight?: LinkHighlightMode; // default 'invert'
}
type LinkHighlightMode = 'invert' | 'none' | 'outline' | 'push';
type GoToAction = { type: 'goto'; page: number; view?: OutlineView };
type UriAction  = { type: 'uri'; uri: string };
type LinkAction = PdfAction;                    // deprecated compatibility alias
// `view` reuses outline.ts's OutlineView; GoTo dests are encoded via encodeDest.

interface MarkupOptions {
  quads: number[];        // one or more groups of (x, y) pairs in TL, TR, BL, BR order
  color?: [number, number, number];   // default yellow for highlight, black otherwise
  contents?: string;
  opacity?: number;       // 0..1, default 0.4 for highlight and 1 for strokes
  popup?: { rect?: [number, number, number, number]; open?: boolean };
}
interface StampAnnotationOptions {
  rect: [number, number, number, number];
  // Provide exactly one of name, text or image.
  name?: string;          // /Name, available through StampName
  text?: string;          // custom WinAnsi caption
  image?: Uint8Array;     // encoded image, for example JPEG or PNG
  color?: [number, number, number];   // label and frame, default red
  popup?: PopupSpec;
}
```

### Shared create behaviour

The shared builder allocates a dict via `Document.allocObject`, sets `/Type /Annot`,
the appropriate `/Subtype`, the validated `/Rect`, `/F` = **Print (4)** by
default, `/M` = current time (`formatPdfDate`), and `/P` → the page's own
indirect reference. The builder reads `/Annots` directly from the page,
creates an array if needed and appends the new reference. It returns a
typed wrapper through the page method. A page-local entry can still
refer to [an array shared by multiple pages](../notes/2026-12-19-interactive-actions-and-stamps.md#check-annotation-list-ownership)
(`ccra`).

For [sticky notes](../../../README.md#choose-a-sticky-note-icon-and-window)
(`fu3`), the builder attaches the note and optional window before
applying the icon, open flag and author. A failing setter can leave
[entries in the page array](../notes/2026-12-19-interactive-actions-and-stamps.md#check-sticky-note-options)
(`iyzm`).

`RemoveAnnotation` removes the matching ref from the page's `/Annots`
(comparing by dict identity, accepting either an `Annotation` or a raw
`PdfDict`); it is a no-op if the annotation is not on the page.

The [lifecycle tests](../../../test/annotation.test.ts) exercise validation,
dictionary identity and a save/reopen round trip. A new read of
`Page.Annotations` reflects current membership. Existing handles share
the underlying dictionaries. Setters mark the document modified.
For `Rect`, `Color`, `Opacity` and `Contents`, that can occur before
validation. [Compare signed output on failure](../notes/2026-12-19-historical-adobe-signatures.md#check-a-rejected-annotation-edit)
(`9czr`). Editing contents leaves `/M` alone. Moving a note leaves
[the popup's own rectangle](../notes/2026-12-19-interactive-actions-and-stamps.md#move-a-note-and-its-popup) in place.
Removal detaches surviving replies and cleans up structure and visibility
references. Reacquire the handle after opening the saved bytes.

Check [both links of a popup](../notes/2026-12-19-interactive-actions-and-stamps.md#remove-a-note-with-a-popup)
separately. A popup left in `/Annots` can retain its removed parent
through `/Parent` (`35np`). To discard the pair, remove the linked
windows and the parent. Clearing the document's metadata leaves the
annotation author and comment intact.

`AddLink` (`c9p`) encodes the [viewer action](../../../src/actions.ts)
before creating the annotation. It writes `/A` and `/Border [0 0 width]`
and omits `/H` for the default feedback. A local page starts at 1 and
defaults to `Fit`. On import, `Dest` can retain a name even if the
page cannot be found. A direct `/Dest` without `/A` leaves `Action`
undefined. Neither getter activates the link. A [page insertion](../notes/2026-12-19-interactive-actions-and-stamps.md#insert-a-page-before-the-target)
can change the page number returned by both getters for a local GoTo.

The four text-markup methods share `addMarkup`. It computes `/Rect` across all
points, sets `/QuadPoints` and installs a normal appearance when both
dimensions are positive. Assigning `QuadPoints` later writes a copy of
the new points and marks the document modified. The rectangle and
appearance retain their previous values. The highlight appearance
paints one fill per quad. [Overlapping areas](../notes/2026-12-19-form-removal-and-flattening.md#overlapping-highlight-quads)
receive the opacity twice when two quads cover them.

### Validation & errors

- `rect` / `quads` / `color` must be finite numbers of the right length →
  `TypeError`.
- `quads.length` must be a positive multiple of 8 → `TypeError`.
- `AddLink` raises `RangeError` for an invalid local page and `TypeError`
  for an empty URI, invalid highlight mode or negative or non-finite
  border width. Validate numeric view operands before calling it
  ([`2fig`](../notes/2026-12-19-interactive-actions-and-stamps.md#local-links-and-uri-actions)).
- `AddStamp` requires exactly one appearance source. Zero or multiple
  sources throw `TypeError`. The image branch builds the image before
  modifying the page's annotation list.

## Module C — Appearance generation

Reuses `buildAppearanceXObject(doc, geom, std, fontKey, body)` and `installAP`
from [src/appearance.ts](../../../src/appearance.ts), plus the operator-string
conventions used by `PageGraphics`/`stamp.ts`. Appearance bodies are composed as
PDF content fragments and formatted with the shared `num()` from `pagecontent.ts`.

- **Text.** New notes omit `/AP`. For rendering and flattening,
  [annoticon.ts](../../../src/annoticon.ts) supplies the icon only when
  `/AP` is absent. An unknown icon draws as `Note`. Without `/C`
  the fill is yellow. Flattening paints the icon without the review text.
- **Link.** A new link with `border = 0` is intentionally invisible.
- **Markup (`vpm`)** uses `offsetQuads` in [annotdraw.ts](../../../src/annotdraw.ts)
  to subtract the lower-left corner of `/Rect`. The appearance form's
  `/BBox` starts at (0, 0).
  - Highlight fills each quad in perimeter order 1, 2, 4, 3. The default
    yellow fill uses 0.4 opacity and no blend mode.
  - Underline and strikeout run horizontally near the bottom and through
    the middle of each quad's bounding box. Squiggly draws a zigzag along
    the bottom. All three default to opaque black.
  - [Check sparse inputs](../notes/2026-12-19-form-removal-and-flattening.md#check-for-missing-coordinates)
    before relying on failure atomicity (`gijy`). For valid inputs,
    [inspect the flattened resources](../../../test/fixtures/pdfx/PROVENANCE.md#check-a-flattened-review-mark)
    as well as the drawing (`lbs4`).
- **[Rubber stamps](../../../README.md#add-a-rubber-stamp-annotation) (`82t`).**
  [`addStamp`](../../../src/annotation.ts) returns a `StampAnnotation`.
  `StampName` edits `/Name`. The inherited `Name` edits the review ID
  `/NM`. Neither setter repaints an existing appearance.
  - `name` selects a [caption](../../../src/annotstamp.ts). Standard
    names map to uppercase words, and other names keep their spelling.
    `text` supplies a literal label. Both draw a centered Helvetica Bold
    caption and border in the requested color or red. Both use WinAnsi
    and drop unsupported characters (`b6dz`). Check the annotation list
    after rejecting a non-string label because attachment can precede
    the error (`g9vq`).
  - `image` stretches the embedded XObject to the box. The appearance
    Form registers `/Im0` in its own resources and retains a soft mask
    when present. `StampName` starts absent for text and image stamps.
  - `Opacity` writes `/CA` after creation. The options omit rotation.
    [Check the saved artwork](../notes/2026-12-19-interactive-actions-and-stamps.md#rubber-stamp-annotations)
    separately from the fallback used for a missing `/AP`.

Markup creation records `/CA` for explicit opacity and for the highlight
default. Below 1 the form selects its own `/GS0` graphics state with both
stroking and nonstroking alpha set to the chosen value.

## Module D — XMP metadata

### Public surface (`src/document.ts`)

The example shows the shared fields and selected XMP-only fields.
[The complete types](../../../src/xmp.ts) also include identification
properties and custom literals.

```ts
GetXmp(): XmpMetadata;
SetXmp(update: XmpUpdate): void;
SetMetadata(update: MetadataUpdate): void;
SyncMetadata(direction: SyncDirection): MetadataSyncReport;
ClearInfo(): void;
ClearXmp(): void;
ClearMetadata(): void;

interface XmpMetadata {
  title?: string;                 // dc:title
  authors?: string[];             // dc:creator (ordered)
  description?: string;           // dc:description
  subjects?: string[];            // dc:subject (keywords as a bag)
  keywords?: string;              // pdf:Keywords
  creatorTool?: string;           // xmp:CreatorTool
  producer?: string;              // pdf:Producer
  createDate?: Date | string;     // xmp:CreateDate
  modifyDate?: Date | string;     // xmp:ModifyDate
  rights?: string;                // dc:rights — XMP-only example field
  raw?: string;                   // original packet text, preserved on read
}
type XmpUpdate = {
  [K in keyof Omit<XmpMetadata, 'raw'>]?: XmpMetadata[K] | null;  // null deletes
};
```

### Read (`src/xmp.ts`)

`Document.GetXmp()` resolves and decodes the catalog metadata stream.
It returns `{}` for a missing packet. [`readXmp`](../../../src/xmp.ts)
returns decoded text as `raw`, reads ordered authors and subject tags,
and exposes dates as `Date` or the original string. Malformed input
has a lenient fallback. Decode and XML resource limits still apply.

For `rwn`, [read the same packet by URI](../notes/2026-12-18-standards-and-document-properties.md#compare-summary-and-namespace-reads)
before editing it. The summary takes the first listed alternative.
The typed reader can select a language and resolves the namespace
in scope. Test alternate prefixes, comments and CDATA separately.

### Write (`src/xmp.ts` + `document.ts`)

`SetXmp` edits the [RDF model](2026-09-23-xmp-rdf-data-model-design.md)
of a parseable packet. `editXmpPacket` changes only requested properties,
then writes escaped XML with `x:xmpmeta` and `rdf:RDF`. The catalog
references an uncompressed `/Type /Metadata /Subtype /XML` stream.
A fresh document with no resulting properties needs no stream.
On a malformed packet, reconstruction is limited to recoverable fields.
Use [raw bytes](2026-11-27-exact-xmp-design.md) for an exact copy.

[Preservation on write](2026-09-23-xmp-preserve-on-write-design.md)
includes unedited structured data. Updating a title or description
replaces `x-default` and retains translations. A null value deletes
the entire property. Passing `custom` replaces the editable set of
top-level custom literals.

### Auto-mirror between `/Info` and XMP

Each structured setter mirrors only shared fields present in its update.
An omitted or undefined field leaves existing differences alone.

| Logical field   | `/Info` key      | XMP property        |
|-----------------|------------------|---------------------|
| title           | `/Title`         | `dc:title`          |
| author          | `/Author`        | `dc:creator`        |
| subject         | `/Subject`       | `dc:description`    |
| keywords        | `/Keywords`      | `pdf:Keywords`      |
| creator (tool)  | `/Creator`       | `xmp:CreatorTool`   |
| producer        | `/Producer`      | `pdf:Producer`      |
| creationDate    | `/CreationDate`  | `xmp:CreateDate`    |
| modDate         | `/ModDate`       | `xmp:ModifyDate`    |

`SetMetadata` computes the edited packet before changing Info. A
resource-limit refusal therefore leaves Info alone. Custom Info keys
alone need no XMP edit. `SetXmp` installs the edited packet and calls
`applyUpdate` on `ensureInfo()` even for XMP-only changes. This can
create an empty Info dictionary and [fail the PDF/A-4 Info check](../notes/2026-12-18-standards-and-document-properties.md#xmp-only-edits-on-pdfa-4)
(`c2pf`). Neither setter calls the other. The Info writer applies
custom keys last, so a custom key such as `Title` can overwrite the
shared value in Info alone (`7mrf`).

`/Author` splits at commas with whitespace trimmed and empty items
discarded. The reverse projection joins authors with a comma and space.
The `dc:subject` bag stays in XMP. Recognized date strings change
syntax while retaining the offset. An unrecognized string passes
through on this path.

For an [exact mirror](2026-09-24-xmp-info-sync-design.md), `SyncMetadata`
also removes fields absent from the source and reports unreadable
source dates in `skipped`. Raw writes bypass mirroring. Check the
[saved document](../notes/2026-12-18-standards-and-document-properties.md#shared-document-properties)
on both sides.

### Clearing metadata

Since `q8t`, [ClearMetadata](../../../README.md#clear-document-metadata)
unlinks both the trailer Info entry and the catalog metadata packet.
This removes XMP-only fields even when no corresponding Info key exists.
The [independent clearing APIs](2026-11-27-exact-xmp-design.md) allow
callers to retain either store. [XMP tests](../../../test/xmp.test.ts)
cover missing packets and reopening. [Raw packet tests](../../../test/xmp-raw.test.ts)
cover shared streams and both save modes.
On a [merged document](../notes/2026-12-19-whole-document-merge.md#compare-merged-metadata)
the catalog can retain XMP even when Info is absent. On a
[PDF/X-4 copy](../notes/2026-12-18-standards-and-document-properties.md#clear-metadata-on-a-print-copy)
clearing both stores removes the identification packet and `/Trapped`.

## Data flow

```
page.AddHighlight(opts) ─▶ alloc /Annot dict ─▶ append to page /Annots
                               │
                               ├─▶ buildAppearanceXObject(...) ─▶ /AP /N
                               └─▶ MarkupAnnotation wrapper (returned)

doc.SetMetadata → mirrorMetaToXmp → prepare shared XMP changes
                → applyUpdate to Info → install prepared packet if present

doc.SetXmp → edit and install XMP → mirrorXmpToMeta → applyUpdate to Info

Save({ incremental: false }) ─▶ rewrite reachable objects, including annotations and metadata
```

## Testing

TDD with vitest; fixtures built programmatically in `test/helpers/`.

- **Annotation model:** build a page with mixed annotation subtypes; assert
  `Page.Annotations` returns the right subclass per `/Subtype`, that getters
  decode `/Rect`/`/C`/`/Contents`/`/F`/dates, and that `.Dict` exposes the raw
  dict. Assert setter round-trips mutate the live dict.
- **Create/delete:** for each `Add*`, assert the new dict's `/Type`/`/Subtype`/
  `/Rect`/`/F`/`/M`/`/P`, that it lands in the page's own `/Annots`, and that a
  `Save()`→`Open()` round-trip reads it back through the typed accessor. Assert
  `RemoveAnnotation` removes exactly the target. Assert `TypeError` on bad
  geometry/color/quads and the `AddStamp` argument constraints.
- **Appearances:** parse the generated `/AP /N` stream with
  `parseContentStream` and assert the expected fill/stroke/`Do` operators and
  `/BBox`. Check highlight `/CA`. Locate an image stamp's `/Im0` in the
  appearance Form, then [check page images after flattening](../notes/2026-12-19-interactive-actions-and-stamps.md#rubber-stamp-annotations).
- **Links.** Check `/S /URI` and `/S /GoTo` in the action dictionary.
  Compare [explicit, named and direct targets](../notes/2026-12-19-interactive-actions-and-stamps.md#local-links-and-uri-actions)
  after reopening. [Edit border width and feedback](../../../test/annot-link-style.test.ts)
  without altering the destination.
- **XMP:** craft fixtures with and without an existing packet; assert
  `GetXmp()` parses dc/xmp/pdf fields and ordered `dc:creator`/`dc:subject`;
  assert `buildXmp` round-trips through `readXmp`; assert malformed XMP reads
  leniently; assert the `/Info`↔XMP mirror in both directions
  (`SetMetadata`→XMP, `SetXmp`→`/Info`) and that XMP-only/`/Info`-only fields are
  left alone.

New helpers: `test/helpers/build-annot-target.ts`, `test/helpers/build-xmp-pdf.ts`.

## Public API / docs

- `index.ts` exports `Annotation`, `TextAnnotation`, `LinkAnnotation`,
  `MarkupAnnotation`, `StampAnnotation`, the option interfaces, `XmpMetadata`,
  and `XmpUpdate`.
- The README covers [annotation handles](../../../README.md#create-edit-and-remove-a-note),
  [links](../../../README.md#add-and-inspect-links) and
  [XMP metadata](../../../README.md#read-and-write-xmp-metadata).

## Files

- New: `src/annotation.ts` (model + subclasses + create/edit helpers),
  `src/xmp.ts` (parse/build), `test/helpers/build-annot-target.ts`,
  `test/helpers/build-xmp-pdf.ts`, `test/annotation.test.ts`, `test/xmp.test.ts`.
- Changed: `src/page.ts` (typed `Annotations`, `Add*`, `RemoveAnnotation`),
  `src/document.ts` (`GetXmp`/`SetXmp`, mirror in `SetMetadata`),
  `src/index.ts`, `README.md`.

## Implementation sequencing (beads)

Epic `aspose-pdf-foss-for-ts-tum`. This spec is `…-crz`.

```
crz (spec) ─┬─▶ tpa  Annotation model + read API
            │        └─▶ pjo  Lifecycle (create/edit/delete)
            │                 ├─▶ fu3  Text (sticky note) annotations
            │                 ├─▶ c9p  Link annotations (GoTo + URI)
            │                 ├─▶ vpm  Markup (highlight/underline/strikeout/squiggly)
            │                 └─▶ 82t  Stamp annotations + appearance
            └─▶ rwn  XMP metadata read
                     └─▶ 82q  XMP metadata write / sync
```

Each downstream issue gets its own plan under `docs/superpowers/plans/`.
