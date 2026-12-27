# Phase 5 — Page Composition & Navigation (design)

> `o2vl.1` added [matching pages across documents](../../../README.md#place-matching-pages-from-multiple-pdfs-on-one-sheet)
> at original scale. For a grid of consecutive pages, use `NUp`.

> `cyiw` · `NUp` now supports [frames around occupied cells](../../../README.md#frame-pages-on-a-proof-sheet).
> Use `drawBorder: true` for a 0.5 pt black line or override its width and colour.

This design (`639.1`) follows [Phase 4](2026-06-19-redaction-editing-design.md)
on the [content authoring roadmap](2026-06-17-content-authoring-design.md).
Epic `639` covers placement, sheet imposition, in-place geometry changes
and document navigation. See the [verification guide](../notes/2026-12-19-composition-and-navigation.md)
for the eight child issues.

## Scope

Two tracks over one new foundation:

1. **Composition** (`compose.ts`) — stamps and N-up sheets use imported
   Form XObjects. `Resize` and `Scale` edit existing boxes and streams.
2. **Navigation metadata** (`pagelabels.ts`, plus `outline.ts` extensions) —
   `/PageLabels` read/write with label resolution, and named-destination CRUD.

### Key decisions (resolved during design)

- **Import page artwork.** Read decoded page content and copy the graph
  reachable from its resources. The Form XObject can be placed many times
  with different transforms. Source annotations and navigation stay behind.
  `Overlay` shares one imported Form across its selected target pages.
- **N-up returns a new `Document`.** Imposition changes page count and size, so
  it is non-destructive, mirroring `Split` / `ExtractPages`.
- **Explicit geometry.** `Resize` accepts a box. For coordinated changes
  to annotations and incoming destinations see [`ResizePages`](../../../README.md#resize-pages-with-interactive-geometry).

### Dependencies (all shipped on `main`)

- `extractor.ts` — `cloneShallow` and `rewriteRefs` support graph import.
  `compose.ts` maintains the reference map for each import.
- `pagecontent.ts` — `appendContent` (q/Q-wrapped splice), `ensureOwnResources` /
  `ensureOwnSubdict` (copy-on-write resource dicts), `registerExtGState`,
  `freshKey`, `streamOf`, `num`.
- `page.ts` — `Page.Contents`, `Page.Resources`, the five boundary boxes
  (read/write), `Rotate` (read/write).
- `outline.ts` — `PageDest` and `OutlineView` with `encodeDest` and
  `decodeDest`. `nametree.ts` owns name-tree writes.
- `text.ts` — affine matrix helpers (`mul` / `apply` / `translate`).

## Foundation — import a page as a Form XObject (`compose.ts`)

```ts
// Internal import used for stamps and imposed pages.
function importPageAsXObject(target: Document, src: Page, formMatrix?: Matrix): PdfRef
```

Algorithm:
1. **Read content.** `src.Contents` joins the decoded source streams.
   `src.Resources` includes inherited resources.
2. **Copy resources.** `importGraphInto` clones the resource dictionary
   and remaps references into the target. Register each clone before
   following its references so cycles terminate and sharing survives.
   A self-stamp also copies the graph. The source nesting limit applies.
3. **Build the Form XObject dictionary.**
   - `/Type /XObject`, `/Subtype /Form`, `/FormType 1`.
   - `/BBox` is the source CropBox.
   - `/Matrix` subtracts the CropBox origin, then applies clockwise `/Rotate`
     in PDF coordinates. For a crop of width W and height H, the local
     point (x, y) becomes (y, W − x) at 90° or (H − y, x) at 270°.
     [Verify the placement and comparison marks](../notes/2026-12-19-composition-and-navigation.md#import-and-place-a-page)
     after reopening (`eibe`).
   - `/Resources` contains the copied graph.
4. Allocate and return the XObject `PdfRef` in `target`.

One import makes one clone. Multiple placements can reuse that Form
through separate `Do` operators. An explicit `formMatrix` supplies the
transform for a caller that has already planned the displayed geometry.

The page resource graph can reference optional content without carrying
the catalog's visibility settings. [Check hidden artwork](../notes/2026-12-19-composition-and-navigation.md#check-hidden-artwork-after-import)
after import (`ll8g`). Flatten the desired layer view on a copy before
making static sheets or stamps.

### Underlay support (`pagecontent.ts` extension)

`appendContent` draws after the original content. Use `prependContent`
to put artwork behind the page.

```ts
export function prependContent(doc: Document, page: Page, body: Uint8Array): void
```

Both helpers wrap the existing content in `q` and `Q`. The placement
supplies its own `q` and `Q` around the new drawing. An opaque background
in the original page content can hide an underlay.

## Track A — Composition: public API

### A1 — `page.StampWith`

```ts
page.StampWith(src: Page, opts?: StampWithOptions): void

interface StampWithOptions {
  stampId?: string | number;          // nonempty string or safe integer
  mode?: 'overlay' | 'underlay';      // default 'overlay' (on top)
  rect?: [number, number, number, number];  // defaults to the target CropBox
  opacity?: number;                   // 0..1, via registerExtGState; default 1
  rotate?: 0 | 90 | 180 | 270;        // extra rotation of the placed content; default 0
}
```

Import the source once and register the Form under a fresh resource name.
`placementMatrix` maps the transformed bounding box onto the target
rectangle after any extra clockwise rotation. The artwork fills both
axes, which can stretch it. The drawing uses `Do` with an optional opacity
graphics state. See [placement examples](../../../README.md#stamp-one-page-or-many)
and [removable stamps](../notes/2026-12-19-interactive-actions-and-stamps.md#content-stamps).

### A2 — `doc.Overlay`

```ts
doc.Overlay(src: Page | Document, opts?: OverlayOptions): void

interface OverlayOptions {
  pages?: number[];        // 1-based target pages; default = all pages
  underlay?: boolean;      // default false (overlay)
  rect?: [number, number, number, number];
  opacity?: number;
  rotate?: 0 | 90 | 180 | 270;
}
```

When `src` is a document, `Overlay` imports the first page. It registers
one shared Form on each target and draws once per selected entry.
Repeating a page number repeats the drawing. Cross-document import
leaves the source unchanged. Check opacity before either placement call.
Values outside 0–1 can pass through unchecked (`030e`).

### A3 — `doc.NUp`

```ts
doc.NUp(cols: number, rows: number, opts?: NUpOptions): Document

interface NUpOptions {
  pageSize?: [number, number];   // width and height in points
  margin?: number;               // outer margin in points; default 0
  gutter?: number;               // spacing between cells; default 0
  order?: 'row' | 'column';      // cell fill order; default 'row'
  drawBorder?: boolean | Partial<NUpBorder>; // occupied cells only
}
```

Returns a **new** imposed `Document`. For every group of `cols*rows` source
pages: create one output sheet, import each source page as an XObject, and place
it scaled-to-fit into its grid cell (preserving aspect ratio, centered in the
cell). The last sheet may be partly empty. The source document is unmodified.
Both dimensions must be positive integers. An empty source or invalid
grid throws `RangeError`. The first unrotated CropBox supplies the default
cell dimensions. The default sheet size adds margins and gutters around
those cells. The [rotated sheet example](../../../README.md#size-a-sheet-for-rotated-pages)
shows how to keep a quarter-turned page at original scale. Original
labels and named destinations stay in the source.

The frame uses the cell rectangle before fitting. [Check both sheets](../notes/2026-12-19-proof-sheets-and-text.md#check-embedded-labels)
with five pages in a two-by-two grid. Save and reopen newly authored
sources first so the imported font dictionary is complete (`drj0`).
Check [sparse arrays and width rounding](../notes/2026-12-19-proof-sheets-and-text.md#check-frame-inputs)
separately from margins and gutters that leave no room for a cell.

### A4 — `page.Resize` / `page.Scale`

```ts
page.Resize(box: [number, number, number, number], opts?: ResizeOptions): void
page.Scale(factor: number): void
```

- `Resize` sets MediaBox and CropBox to `box`. With `scaleContent: true`
  (default `false`), it wraps existing content in a `cm` that maps the old
  CropBox onto `box` (anisotropic scale + translate), so the visible content
  fills the new box; with `false` the boxes change but content keeps its
  coordinates. Other boxes (Bleed/Trim/Art) that fall outside the new box are
  left as-is (documented; callers manage them explicitly).
- `Scale` multiplies content and all boundary boxes by a uniform `factor > 0`
  (content wrapped in `factor 0 0 factor 0 0 cm`). `RangeError` for non-finite or
  non-positive factors; malformed `box` throws `TypeError`.

Neither method moves annotation rectangles or incoming destinations.
Use [the geometry comparison](../../../README.md#resize-or-scale-a-page)
to choose between them and `ResizePages`.

## Track B — Navigation metadata

### B1 — Page labels (`pagelabels.ts`)

The `/Root /PageLabels` number tree maps page indices to label dictionaries.

```ts
doc.GetPageLabels(): PageLabel[]
doc.SetPageLabels(labels: PageLabel[]): void
doc.PageLabelFor(pageIndex: number): string   // 0-based page index → resolved label

interface PageLabel {
  startIndex: number;   // 0-based page index where this range begins
  style?: 'decimal' | 'roman' | 'Roman' | 'alpha' | 'Alpha' | 'none';
  prefix?: string;      // label prefix (e.g. "A-")
  start?: number;       // first numeric value in the range (default 1)
}
```

- `GetPageLabels` parses the number tree into ascending `PageLabel` ranges
  (`/S` style → enum, `/P` prefix, `/St` start). Leniently read.
- `SetPageLabels` validates and writes a fresh number tree under
  `/Root /PageLabels` (sorted by `startIndex`; first range must start at 0 or a
  `RangeError` is thrown). An empty array removes `/PageLabels`.
  Supply distinct indices and positive integer `start` values. The
  writer currently accepts duplicates and fractional starts (`m8xc`).
- `PageLabelFor` resolves a page index to its rendered label
  (`prefix + numeral(style, start + offset)`), with `decimal`/`roman`/`Roman`/
  `alpha`/`Alpha` numeral formatting. `none` or omitted style gives the
  prefix alone. Without a range the decimal page number is used. A lookup
  outside the document throws `RangeError`.

### B2 — Named destinations (`outline.ts` extension)

Manage the modern `/Root /Names /Dests` name tree (and read the legacy
`/Root /Dests` dictionary), reusing the existing destination codecs.

```ts
doc.GetNamedDestinations(): NamedDestination[]
doc.SetNamedDestination(name: string, dest: PageDest): void
doc.RemoveNamedDestination(name: string): void

interface NamedDestination { name: string; dest: PageDest; }
```

- `GetNamedDestinations` merges both sources (name-tree entries and the legacy
  dict), decoding each value with `decodeDest`. The list is sorted by
  name and gives the legacy entry precedence. PDF string references can
  resolve an exact name-tree key first.
- `SetNamedDestination` upserts into the `/Names /Dests` name tree (creating
  `/Names` and the tree as needed), encoding `dest` with `encodeDest`. Writes a
  single flat node and retains legacy entries. Use a nonempty name, a
  one-based page number and an optional view (default `Fit`).
- `RemoveNamedDestination` deletes the entry from the name tree and the legacy
  dict; removing the last entry prunes the now-empty containers.

## Module / file layout

| Module | Track | Responsibility |
|---|---|---|
| `compose.ts` | A | `importPageAsXObject` primitive + `StampWith` / `Overlay` / `NUp` / `Resize` / `Scale` |
| `pagecontent.ts` (extend) | A | add `prependContent` (underlay) beside `appendContent` |
| `pagelabels.ts` | B | `/PageLabels` number-tree read/write + label resolution |
| `outline.ts` and `nametree.ts` | B | Resolve destination views and update the name tree |
| `page.ts` / `document.ts` (wire) | A,B | public methods delegating to the modules above |

## Errors

- `TypeError` for malformed boxes, unsupported quarter turns, invalid
  sheet settings, an empty destination name or an empty overlay source.
- `RangeError` for invalid grid dimensions, empty N-up input, non-positive
  or non-finite scale factors, invalid page targets or label indices.
- `ResourceLimitError` can propagate while copying a nested resource graph.

## Testing strategy

For `64rc`, [compare the same edited input](../notes/2026-12-19-composition-and-navigation.md#compare-edited-pages-with-their-proof-sheets)
through a stamp and a two-column proof. Check the printed widget
appearance before adding [sheet labels and a new view](../../../README.md#point-a-destination-at-a-proof-cell).

Per-issue vitest TDD with programmatic fixture builders in `test/helpers/`:

- A page carrying content + its own resources (font/image) to import.
- A two-document fixture for cross-document overlay (letterhead onto every page),
  asserting the **source document is unmodified** after the stamp.
- A multi-page document for N-up (verify cell count, placement matrices, that the
  result is a new Document with the expected page count/size).
- A page with non-trivial boxes for `Resize` / `Scale`.
- A `/PageLabels` fixture with multiple ranges (roman front matter → decimal
  body) for label resolution.
- A name-tree (and legacy-dict) fixture for named-destination CRUD.

Every operation asserts a `Save()` / `Open` round-trip.

## Scope of the original phase

[Optimization](../../../README.md#optimize-fonts-images-and-structure)
and [save selection](../../../README.md#save-a-reopened-signed-pdf) are
separate features. Composition does not compute a tight crop around
painted content or flatten transparency groups. Name-tree updates use
a flat array.

## Beads decomposition

Epic `639` shipped all eight children.

| ID | Title | Depends on |
|---|---|---|
| 639.1 | Phase 5 design spec (this document) | — |
| 639.2 | C0 — `importPageAsXObject` primitive + `prependContent` underlay splice | 639.1 |
| 639.3 | C1 — `page.StampWith` (single-page overlay/underlay) | 639.2 |
| 639.4 | C2 — `doc.Overlay` (multi-page / cross-document) | 639.3 |
| 639.5 | C3 — `doc.NUp` imposition (new Document) | 639.2 |
| 639.6 | C4 — `page.Resize` / `page.Scale` geometry | 639.1 |
| 639.7 | N1 — `/PageLabels` read/write + resolution | 639.1 |
| 639.8 | N2 — named-destination CRUD | 639.1 |

The [import plan](../plans/2026-06-22-phase5-c0-import-primitive.md)
records the foundation. The [README](../../../README.md#stamp-one-page-or-many)
and [verification guide](../notes/2026-12-19-composition-and-navigation.md)
describe the current public behavior.
