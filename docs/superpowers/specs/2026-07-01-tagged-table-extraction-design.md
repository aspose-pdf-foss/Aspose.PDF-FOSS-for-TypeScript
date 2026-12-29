# Tagged-PDF `/Table` structure-tree extraction — design (k33)

> `k33` · [Read the directory](../../../README.md#read-a-tagged-table)
> and [compare the two passes](../notes/2026-12-18-extraction-fidelity.md#compare-a-tagged-directory-with-its-drawing).
> On a mixed page, any selected tagged table suppresses the geometry pass.

> `6g6o` · Semantic HTML builds a [tagged table](../../../README.md#export-a-tagged-table-to-html)
> from its element. Its cells can supply the only page references.
> [Compare a direct cell tag and a tagged child](../notes/2026-12-19-semantic-figures-and-tables.md#check-where-the-page-is-recorded)
> when `primaryPage` finds no page (`g8b6`).

> `b96c` · An authored `/Table` can still describe one cell. The divider
> requirement applies only to [grids inferred from lines](../notes/2026-12-19-semantic-figures-and-tables.md#ruled-cards-and-tables).

> `blmd.2` adds [page slices of a tagged table](../notes/2026-12-18-accessible-structure.md)
> for document extraction and Excel export.

Issue: `aspose-pdf-foss-for-ts-k33` — follow-up to `7y8` (geometry-only table
extraction, shipped in `src/table.ts`).

## Goal

When a tagged PDF exposes `/Table → TR → TH/TD` structure elements, use the
structure tree as the **authoritative** source for rows, cells, and spans
instead of reconstructing them from ruling-line/text geometry. The structure
tree also carries semantics geometry cannot recover — header vs. data cells,
`scope`, header/id associations, `THead`/`TBody`/`TFoot` sections, and a table
`Summary` — all of which this feature surfaces.

Related features shipped separately:

- [Cross-page extraction](2026-07-02-cross-page-table-stitching-design.md)
  (`7ac`, `blmd.2`) now exposes page slices. `doc.GetTables()` groups
  adjacent slices by owner and can rebuild the complete tagged grid.
  `stitch: false` returns the separate projections.
  Check [empty tagged rows](../notes/2026-12-18-extraction-fidelity.md#check-an-empty-tagged-row)
  with no page reference. A projection can omit them (`vnyu`).
- [Nested tables](2026-07-02-nested-table-extraction-design.md) (`84u`)
  belong to the containing header or data cell. Each grid owns its text.

## Building blocks (already shipped)

- `src/table.ts` (7y8): `extractTables(doc, page, opts) → Table[]`,
  `Page.GetTables(opts?)`. `Table`/`TableRow`/`TableCell` model with
  `toHtml()`/`toMarkdown()`.
- `src/struct.ts` (Phase 8 read model): `doc.GetStructTree()`, `doc.IsTagged`,
  `StructElement` with `StandardType`, `Children`, `ContentItems`, `GetText()`,
  `Page`, `ID`. Internal per-page `mcidGlyphs(doc, page): Map<number,
  GlyphEvent[]>` — each `GlyphEvent` carries a page-space `quad`.
- `src/structattr.ts` (S4): `StructElement.TableAttributes` →
  `{ rowSpan, colSpan, headers, scope, summary }` (merged `/A` + `/C`, defaults
  `rowSpan`/`colSpan` = 1 on read); `LayoutAttributes` with `bbox`.

## Decisions

1. **Integration** — `Page.GetTables()` defaults to `structure: 'auto'`.
   If no tagged table qualifies on the page and in the region, try
   geometry. Use `structure: 'off'` to force geometry. Combine it with
   `includeHidden: true` to [check for hidden cell text](../notes/2026-12-18-extraction-fidelity.md#tagged-selection-and-hidden-cells)
   that the structure walk omits (`wrh5`).
2. **Cell quads** — prefer a cell's `LayoutAttributes` `/BBox`; fall back to the
   union of the glyphs behind the cell's marked content; degenerate zero-quad
   for empty cells.
3. **Model richness** — full: capture header/data distinction, `scope`,
   header/id associations, `THead`/`TBody`/`TFoot` sections, and table
   `Summary`.
4. **Page assignment** — the whole table is emitted once on its primary page
   (page of its first content-bearing cell, or the Table element's `/Pg`).
5. **Nesting** — follow [`cell.tables`](../../../README.md#walk-nested-tables).
   Child cells have their own row and column coordinates.

## Architecture & module layout

The geometry extractor and the tagged extractor both produce the shared `Table`
model, and the dispatcher needs both — so the model is factored out to break the
import cycle.

- **`src/tablemodel.ts` (new)** — the shared model: `Rect`,
  `TableExtractOptions`, `TableCell`, `TableRow`, and the `Table` class
  (`toHtml`/`toMarkdown`). No document/page dependencies beyond types.
- **`src/tablestruct.ts` (new)** — `extractTaggedTables(doc, page, options):
  Table[]`. Walks the structure tree into the shared model. Imports
  `tablemodel.ts` + `struct.ts`.
- **`src/table.ts`** — keeps geometry detection; re-exports the model from
  `tablemodel.ts` for backwards compatibility (existing import sites unchanged).
  `extractTables()` becomes the **dispatcher**: when `options.structure !==
  'off'` and `extractTaggedTables()` returns a non-empty result, return it;
  otherwise fall back to geometry.
- **`src/page.ts`** — `Page.GetTables(options?)` unchanged in signature; the new
  `structure` option rides on `TableExtractOptions`.
- **`src/struct.ts`** — add `StructElement.GetBBox(page?): Rect | undefined`:
  the union of descendant glyph quads on `page` (defaults to the element's own
  `Page`), or `undefined` when the element contributes no glyphs. Mirrors the
  recursion in `GetText()`. Reused for the cell-quad fallback and generally
  useful.
- **`src/index.ts`** — export any newly public types (`extractTaggedTables` stays
  internal; the public surface remains `Page.GetTables` + `Table`).

## Extraction algorithm (`extractTaggedTables`)

1. **Find tables for the page.** Return `[]` when `doc.GetStructTree()`
   has no root. Walk `Children` and stop at the first element with
   `StandardType === 'Table'` on each branch. Its primary page is the page
   of its first content-bearing cell (first cell whose `GetBBox()`/content items
   resolve to a page), or the Table element's inherited `Page`. Keep only tables
   whose primary page `===` this page. When `options.region` is set, further
   keep only tables whose overall quad centroid falls inside the region.

2. **Rows & sections.** Iterate the Table's `Children` in document order:
   - `TR` → one row, section `'body'`.
   - `THead` / `TBody` / `TFoot` → iterate their `TR` children, tagging rows
     `'head'` / `'body'` / `'foot'` respectively.
   - Rows preserve authored order. (A table with no section wrappers yields rows
     with `section` left `undefined`.)

3. **Cells & grid placement (HTML-style occupancy).** Maintain a set of occupied
   `(r, c)` slots carried down by earlier `rowSpan`s. For each row `r`, iterate
   its `TH`/`TD` children left-to-right; each cell takes the next free column
   `c`. Read `rowSpan`/`colSpan` from `TableAttributes` (default 1). Mark every
   covered slot `(r..r+rowSpan-1, c..c+colSpan-1)` occupied. `colCount` = max
   grid width observed; `rowCount` = number of rows.

4. **Cell fields.**
   - `text` comes from `textForPage` with nested tables excluded.
   - `tables` holds the nearest child grids, recursively, when present.
   - `isHeader` = `StandardType === 'TH'`.
   - `scope` = `TableAttributes.scope`; `headers` = `TableAttributes.headers`;
     `id` = `StructElement.ID`.
   - `quad` = `LayoutAttributes.bbox` when present, else `GetBBox(primaryPage)`,
     else the degenerate zero-quad `[0,0,0,0]`.

5. **Table & row aggregates.** Row `quad` = union of its cells' quads; table
   `quad` = union of all cells' quads; `summary` = `TableAttributes.summary` on
   the Table element. Rows with no cells are still emitted (preserving row
   indices) with a degenerate quad.

## Model extensions (`tablemodel.ts`)

```ts
interface TableExtractOptions {
  region?: Rect;
  structure?: 'auto' | 'off';
  includeHidden?: boolean;  // geometry detection
}

interface TableCell {
  row: number; col: number; rowSpan: number; colSpan: number;
  quad: Rect; text: string;
  isHeader?: boolean;   // TH — tagged path only
  scope?: string;       // 'Row' | 'Column' | 'Both' (TableAttributes)
  id?: string;          // element /ID, for header association
  headers?: string[];   // TD → ids of associated header cells
}

interface TableRow {
  cells: TableCell[];
  quad: Rect;
  section?: 'head' | 'body' | 'foot';
}

class Table {
  constructor(
    public quad: Rect,
    public rowCount: number,
    public colCount: number,
    public rows: TableRow[],
    public summary?: string,   // Table /Summary
  ) {}
  toHtml(): string;
  toMarkdown(): string;
}
```

The geometry path leaves every new field `undefined` and omits `summary`, so its
behavior and existing tests are unchanged.

## Serialization

- **`toHtml`** — when any row has a `section`, group rows into
  `<thead>`/`<tbody>`/`<tfoot>` (in head→body→foot order); emit `<caption>` from
  `summary`. Header cells render as `<th>`. The writer maps `Column` to
  `col` and `Row` to `row`. It omits scope for `Both` and retains explicit
  `headers` associations. Escape double quotes as well as ampersands and
  angle brackets in IDs and references. See [the HTML cases](../notes/2026-12-19-semantic-figures-and-tables.md#check-html-header-associations)
  (`tqw`). Nested tables appear
  after the containing cell's own text.
- **`toMarkdown`** uses the first declared header row where available.
  It emits nested tables as separate blocks following the parent.
  See [the serialization rules](2026-07-01-table-structured-data-extraction-design.md#serialization).

## Testing

- **Fixture** `test/helpers/build-tagged-table-pdf.ts` (mirrors
  `build-tagged-pdf.ts`): a marked-content page with a real `/StructTreeRoot` →
  `Table` → `THead`/`TBody` → `TR` → `TH`/`TD`, including: a `colSpan` header, a
  `rowSpan` data cell, `scope` on headers, an `/ID` + `headers` association, a
  table `/Summary`, and at least one cell with **no** `/BBox` so its quad
  exercises the glyph-union fallback.
- **Tests** `test/table-tagged.test.ts`:
  - auto-selection: tagged extraction is used over geometry when the page is
    tagged with `/Table`;
  - `structure: 'off'` forces the geometry path;
  - grid placement with `rowSpan`/`colSpan` (correct `row`/`col`/`rowCount`/
    `colCount`);
  - section tagging (`head`/`body`/`foot`);
  - `isHeader`, `scope`, `id`, `headers` populated;
  - `summary` populated;
  - cell quad from `/BBox` and from glyph union;
  - Check HTML captions, sections, scoped headers and nested cells.
    Check Markdown headers and the separate child blocks.
  - a non-tagged page still uses geometry (regression).
- `npm run typecheck` and `npm test` must be green before closing k33.

## Risks / notes

- Changing `GetTables()` default output for tagged PDFs is intentional (tagged is
  more authoritative); `structure: 'off'` is the escape hatch.
- `/BBox` coordinate space: `LayoutAttributes.bbox` is taken as page default
  user space (consistent with how glyph quads are reported). No CTM composition
  is attempted for v1; if a fixture reveals a mismatch, prefer the glyph-union
  path.
- README (Features / API overview / Limitations) updated to note tagged-table
  extraction and the `structure` option.
