# Annotations + XMP Metadata — Design Spec (Phase 3)

> The [text markup example](../../../README.md#mark-up-text-on-a-page) shows
> the shipped `vpm` API and the later popup option. See the [appearance and
> flattening checks](../notes/2026-12-19-form-removal-and-flattening.md#text-markup-and-popup-windows)
> for the current defaults and saved output.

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
   with `/AP` appearance streams built on the shipped drawing + appearance
   layers.
2. **XMP metadata** — read and write the document-level XMP packet, kept
   consistent with `/Info`.

The tracks share only this spec; they can be implemented in parallel.

## Goals

- A typed `Annotation` model (base class + subclasses) exposing the common
  annotation fields with live setters, mirroring the `Field`/`Page` live-dict
  pattern.
- Typed `Page.Add*` methods to create text notes, links, text-markup
  (highlight/underline/strikeout/squiggly), and stamps; `Page.RemoveAnnotation`
  to delete.
- `/AP` appearance generation for markup and stamp annotations, reusing
  `buildAppearanceXObject`/`installAP` and the `PageGraphics`/`pagecontent`
  machinery — no parallel drawing path.
- `Document.GetXmp`/`SetXmp` for the `/Root /Metadata` XMP packet, with shared
  fields auto-mirrored between `/Info` and XMP.
- Use the library's XML and RDF readers and writers with zero runtime dependencies.

## Non-goals (Phase 3)

- Annotation subtypes other than `Text`, `Link`, the text-markup family
  (`Highlight`/`Underline`/`StrikeOut`/`Squiggly`), and `Stamp`. No `FreeText`,
  `Ink`, `Line`, `Square`/`Circle`, `Polygon`/`PolyLine`, `Popup` management,
  `Sound`/`Movie`/`Screen`, `Redact`, `3D`, or `RichMedia`. (`Widget`
  annotations remain owned by the form code.)
- Blend modes / transparency groups. Highlight appearances use a plain fill and
  rely on `/CA` constant opacity (documented limitation).
- Computing `/QuadPoints` from a text search, and annotation/field
  **flattening** — both deferred to Phase 4.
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

```ts
class Annotation {
  constructor(doc: Document, dict: PdfDict);   // live-dict handle
  get Dict(): PdfDict;                          // raw escape hatch
  get Subtype(): string;                        // read-only, from /Subtype

  get Rect(): [number, number, number, number];
  set Rect(r): void;                            // /Rect — 4 finite numbers
  get Color(): [number, number, number] | undefined;
  set Color(c): void;                           // /C — RGB 0..1, undefined deletes
  get Contents(): string | undefined;
  set Contents(s): void;                        // /Contents (text string)
  get Name(): string | undefined;
  set Name(s): void;                            // /NM (annotation name)
  get ModDate(): Date | string | undefined;
  set ModDate(d): void;                         // /M
  get Flags(): number;
  set Flags(n): void;                           // /F bitfield
  get Print(): boolean;  set Print(b): void;    // /F bit 3 (value 4)
  get Hidden(): boolean; set Hidden(b): void;   // /F bit 2 (value 2)
  get Opacity(): number | undefined;
  set Opacity(a): void;                         // /CA — 0..1
}

class TextAnnotation extends Annotation {        // /Subtype /Text
  get Icon(): string | undefined;  set Icon(s): void;   // /Name
  get Open(): boolean;             set Open(b): void;    // /Open
}

class LinkAnnotation extends Annotation {        // /Subtype /Link
  get Action(): LinkAction | undefined;          // parsed from /A (URI / GoTo)
  get Dest(): OutlineDest | undefined;           // parsed from /Dest (reuses outline.ts parseDest)
}

class MarkupAnnotation extends Annotation {      // /Highlight|/Underline|/StrikeOut|/Squiggly
  get MarkupType(): 'highlight' | 'underline' | 'strikeout' | 'squiggly';
  get QuadPoints(): number[];  set QuadPoints(q): void;  // /QuadPoints (8*n)
}

class StampAnnotation extends Annotation {       // /Subtype /Stamp
  get StampName(): string | undefined;  set StampName(s): void;  // /Name
}
```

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
  icon?: string;          // /Name — Note (default), Comment, Help, Insert, Key, …
  open?: boolean;         // default false
  color?: [number, number, number];
  author?: string;        // /T
}
interface LinkOptions {
  rect: [number, number, number, number];
  action: GoToAction | UriAction;
  border?: number;        // border width in points; default 0 (invisible)
}
type GoToAction = { type: 'goto'; page: number; view?: OutlineView };
type UriAction  = { type: 'uri'; uri: string };
type LinkAction = GoToAction | UriAction;       // also the LinkAnnotation.Action read type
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
indirect reference. The new ref is appended to the page's **own** `/Annots`
array (created when absent; the inherited/parent array is never mutated). The
method returns the corresponding typed wrapper.

`RemoveAnnotation` removes the matching ref from the page's `/Annots`
(comparing by dict identity, accepting either an `Annotation` or a raw
`PdfDict`); it is a no-op if the annotation is not on the page.

The [lifecycle tests](../../../test/annotation.test.ts) exercise validation,
dictionary identity and a save/reopen round trip. A new read of
`Page.Annotations` reflects current membership. Existing handles share
the underlying dictionaries. Setters mark the document modified.
Removal detaches surviving replies and cleans up structure and visibility
references. Reacquire the handle after opening the saved bytes.

The four methods share `addMarkup`. It computes `/Rect` across all
points, sets `/QuadPoints` and installs a normal appearance when both
dimensions are positive. Assigning `QuadPoints` later writes a copy of
the new points and marks the document modified. The rectangle and
appearance retain their previous values.

### Validation & errors

- `rect` / `quads` / `color` must be finite numbers of the right length →
  `TypeError`.
- `quads.length` must be a positive multiple of 8 → `TypeError`.
- `AddStamp` requires exactly one appearance source. Zero or multiple
  sources throw `TypeError`. The image branch builds the image before
  modifying the page's annotation list.

## Module C — Appearance generation

Reuses `buildAppearanceXObject(doc, geom, std, fontKey, body)` and `installAP`
from [src/appearance.ts](../../../src/appearance.ts), plus the operator-string
conventions used by `PageGraphics`/`stamp.ts`. Appearance bodies are composed as
PDF content fragments and formatted with the shared `num()` from `pagecontent.ts`.

- **Text, Link:** no `/AP`. Viewers render the text-note icon natively, and a
  link with `border = 0` is intentionally invisible.
- **Markup (`vpm`)** uses `offsetQuads` in [annotdraw.ts](../../../src/annotdraw.ts)
  to subtract the lower-left corner of `/Rect`. The appearance form's
  `/BBox` starts at (0, 0).
  - Highlight fills each quad in perimeter order 1, 2, 4, 3. The default
    yellow fill uses 0.4 opacity and no blend mode.
  - Underline and strikeout run horizontally near the bottom and through
    the middle of each quad's bounding box. Squiggly draws a zigzag along
    the bottom. All three default to opaque black.
- **[Rubber stamps](../../../README.md#add-a-rubber-stamp-annotation) (`82t`).**
  [`addStamp`](../../../src/annotation.ts) returns a `StampAnnotation`.
  `StampName` edits `/Name`. The inherited `Name` edits the review ID
  `/NM`. Neither setter repaints an existing appearance.
  - `name` selects a [caption](../../../src/annotstamp.ts). Standard
    names map to uppercase words, and other names keep their spelling.
    `text` supplies a literal label. Both draw a centered Helvetica Bold
    caption and border in the requested color or red.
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
create an empty Info dictionary. Neither setter calls the other.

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

## Data flow

```
page.AddHighlight(opts) ─▶ alloc /Annot dict ─▶ append to page /Annots
                               │
                               ├─▶ buildAppearanceXObject(...) ─▶ /AP /N
                               └─▶ MarkupAnnotation wrapper (returned)

doc.SetMetadata → mirrorMetaToXmp → prepare shared XMP changes
                → applyUpdate to Info → install prepared packet if present

doc.SetXmp → edit and install XMP → mirrorXmpToMeta → applyUpdate to Info

Save() mark-sweeps /Root (+ /Info) ─▶ new annot/AP/XObject/Metadata objects serialized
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
  `/BBox`; assert highlight uses `/CA`; assert image stamps register an XObject
  reachable by the existing image extractor.
- **Links:** assert `/A /URI` and `/A /GoTo /D` (and the `LinkAnnotation.Action`/
  `.Dest` read side, reusing `outline.ts` dest resolution).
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
- README: add "Annotations" and "XMP metadata" subsections; update the Features
  list and API-overview table; note the **breaking change** to
  `Page.Annotations` and the new error cases; remove annotations/XMP from the
  Limitations section as appropriate.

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
