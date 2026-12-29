# Table / Structured-Data Extraction — Design

> `b96c` · A top-level ruled grid needs an interior divider. A rectangle
> alone leaves its text available for [borderless detection](../notes/2026-12-18-extraction-fidelity.md#borderless-grids).
> Compare the [single label](../../../README.md#distinguish-ruled-tables-from-cards)
> with [aligned rows in a frame](../notes/2026-12-19-semantic-figures-and-tables.md#aligned-text-inside-a-card).
> [Check the HTML cell roles](../notes/2026-12-19-semantic-figures-and-tables.md#compare-a-schedule-with-an-illustration)
> separately from the detected grid dimensions.

Issue `7y8` introduced extraction of text and cell bounds from ruled
and borderless tables. [Extract a table and export its rows](../../../README.md#extract-a-table-and-export-its-rows)
shows the current page API. For document-level grouping see
[cross-page stitching](2026-07-02-cross-page-table-stitching-design.md).

## Goal

Read one page into a list of tables. Each table reports its rectangle,
dimensions and rows. Cells retain their grid positions, spans, text
and bounding rectangles. Callers can use the model directly or export
a table as HTML or Markdown.

## Acceptance criteria (from issue)

Detect both ruled and whitespace-delimited tables, recover cell text
and bounds, and verify both serialization formats with representative
PDFs. See [the fixture measurements](../notes/2026-12-18-extraction-fidelity.md#page-tables-and-exports).

## Scope (confirmed)

Detection is read-only. `page.GetTables(options?)` delegates to
`extractTables(doc, page, options?)`. Both return `Table[]` and an
empty result means no table was found. A selection narrows the search
without forcing its contents into a grid.

## Approach

The two geometry detectors share [grid arithmetic](../../../src/tablegrid.ts)
and the [table model](../../../src/tablemodel.ts). A nonempty
[tagged result](2026-07-01-tagged-table-extraction-design.md) takes
priority over both. With `structure: 'off'` or no tagged result,
run the ruled detector and then inspect the remaining text.

On the tagged path, `region` selects whole tables by the centre of
their outer bounds. Geometry applies the region before building cells.
Only geometry honours `includeHidden` for hidden glyphs (`wrh5`).
[Compare the same page both ways](../notes/2026-12-18-extraction-fidelity.md#tagged-selection-and-hidden-cells).

## Components

### 1. Ruling-line capture

[The content walker](../../../src/text.ts) supplies glyph and path
events with the drawing transform applied. [The detector](../../../src/table.ts)
uses stroked segments and the centerlines of thin filled shapes. It
ignores segments shorter than 3 points and collapses a fill when its
short side is at most 3 points and its long side at least 3. Nearby
cuts snap within 2 points. Hidden layers are excluded by default.

### 2. Detection pipeline

1. Estimate one [dominant angle](2026-07-02-rotated-skewed-table-extraction-design.md)
   for the page before applying `region`. Keep the region in page
   coordinates. On upright pages include whole rules within the snap
   tolerance and fragments whose centers lie inside. With rotation,
   select segment midpoints and glyphs before transforming into the
   upright frame.
2. Cluster nearly aligned spans and join perpendicular crossings within
   2 pt. For `fwc`, [check separate grids](../notes/2026-12-18-extraction-fidelity.md#separate-ruled-grids)
   before grouping contained components under their outer candidate.
   A small offset can merge distant lines during clustering (`1n8h`).
   Horizontal and vertical cuts
   define the grid. `buildCells` merges neighboring positions across
   missing interior separators. A top-level ruled table needs at least
   two rows or two columns. It can contain empty cells.
3. Assign text by fragment center. Collect multiple baselines in reading
   order with line breaks between them. Keep a [nested grid](2026-07-02-geometry-nested-table-extraction-design.md)
   inside its parent cell and retain its text in the child.
4. [Segment the remaining text](../../../src/tablestream.ts) outside
   the accepted ruled rectangles. Require two or more baseline groups
   and columns, with at least one baseline crossing a column gap. Each
   column must contain text in at least half the rows before the span
   pass. A wide fragment can give a horizontal span. The whitespace
   detector leaves vertical spans at one.
5. Sort geometry results from top to bottom and then left to right.
   Recover borders and shading for upright detections after finding
   the cells. A missing `borders` field means the edges were not
   recovered. An empty object means no edge was drawn.

### 3. Public API

The [page method](../../../src/page.ts) accepts the following options.
The model excerpt shows the common fields. See [tablemodel.ts](../../../src/tablemodel.ts)
for optional header associations, row sections, nested tables and styling.

```ts
type Rect = [number, number, number, number];   // reuse text.ts Rect (page space)

interface TableExtractOptions {
  region?: Rect;
  structure?: 'auto' | 'off';
  includeHidden?: boolean;
}

interface TableCell {
  row: number; col: number;        // grid position of the cell's top-left atom
  rowSpan: number; colSpan: number;
  quad: Rect;                      // upright bounds for a rotated detection
  text: string;                    // assembled cell text ('' when empty)
}

interface TableRow { cells: TableCell[]; quad: Rect; }  // span cells listed once, in their top row

class Table {
  angle: number; // radians, zero for an upright table
  quad: Rect;
  rowCount: number;
  colCount: number;
  rows: TableRow[];
  toHtml(): string;      // <table>; td colspan/rowspan honored; text HTML-escaped
  toMarkdown(): string;  // GFM pipe table with header separator; spans approximated
}
```

### Serialization

- `toHtml()` escapes cell text, converts line breaks to `<br/>` and
  preserves row and column spans. Nested tables appear inside the
  parent cell. Tagged data can supply captions, row groups, header
  cells and associations.
- `toMarkdown()` escapes text for a GitHub Flavored Markdown pipe table.
  It repeats text across a horizontal span, leaves blanks below a
  vertical span and preserves line breaks as `<br/>`. Nested tables
  follow the parent as separate blocks.
- Markdown uses the first declared head row, or an all-header first
  row. Without header or section metadata it uses row zero. If the
  table has structural information but no qualifying header, it
  generates an empty header and keeps all data rows.

## Data flow

```text
page.GetTables → extractTables → tagged tables when available
                              → otherwise ruled grids + aligned text
Table[] → table.rows → cell text, spans and rectangles
        → table.toHtml() or table.toMarkdown()
```

## Error handling

An ordinary paragraph can return `[]`. Data and resource-limit errors
from reading page content can still propagate.

## Testing

Use the [PDF fixture builders](../../../test/helpers/build-table-pdf.ts)
and [page tests](../../../test/table.test.ts) for these cases.

1. **Fully-ruled grid** — N×M cells, all borders. Assert `rowCount`/`colCount`,
   each cell's text and quad, and `toHtml`/`toMarkdown` output.
2. **Borderless whitespace table** — aligned columns, no rules. Assert columns
   are detected from gaps, correct row/col counts, cell text, simple grid (no
   spans).
3. **Merged-cell table** — ruled grid with a missing interior rule producing a
   `colSpan`/`rowSpan` cell. Assert span values, cell quad covers the merged
   area, and `toHtml` emits `colspan`/`rowspan`.
4. **Region-constrained** — a page with a table plus surrounding prose; assert
   `region` limits extraction to the table.
5. **Negative** — a page of ordinary paragraph text yields `[]` (guards against
   whitespace false positives).

Test `buildCells` with synthetic cuts and separators in isolation.
Check [HTML header attributes and nesting](../../../test/tablemodel.test.ts)
and [whitespace thresholds](../../../test/tablestream.test.ts) separately.

Run `npm run typecheck` and `npm test` (and target
`npx vitest run test/table.test.ts`) before closing the issue.

## Docs

See [page extraction](../../../README.md#extract-a-table-and-export-its-rows),
[merged cells](../../../README.md#read-merged-cells-and-nested-tables)
and [borderless detection](../../../README.md#detect-a-borderless-table).

## Out of scope (v1)

- [Rotated grids](../../../README.md#map-a-rotated-table-to-the-page) and [nested tables](../../../README.md#read-merged-cells-and-nested-tables) shipped separately. A uniform rotation can align diagonal strokes with table axes.
- [Cross-page table stitching](2026-07-02-cross-page-table-stitching-design.md)
  shipped in `7ac`. A page read can return a complete tagged table on
  its primary page. Use `doc.GetTables({ stitch: false })` for slices.
- Tolerance/heuristic tuning knobs in the public API (module constants only).
- Using the tagged-PDF structure tree (`/Table` structure elements) as a source;
  geometry-only for v1.
