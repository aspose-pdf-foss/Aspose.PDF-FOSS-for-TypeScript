# Nested Table Extraction Design

> Issue: `aspose-pdf-foss-for-ts-84u` — Table extraction: nested tables.
> Follow-up to `aspose-pdf-foss-for-ts-7y8` (geometry v1) and
> `aspose-pdf-foss-for-ts-k33` (tagged `/Table` extraction), which explicitly
> deferred nested tables.

## Goal

[Walk nested tables](../../../README.md#walk-nested-tables) shows
the public result for `84u`. A tagged `Table` under a header or data
cell becomes a child of that cell. Its text belongs only to its own
grid. Recursion follows the structure tree, so a tagged child can have
one cell and needs no drawn borders.

The [geometry detector](2026-07-02-geometry-nested-table-extraction-design.md)
also populates `tables` for nested ruled grids (`e2o`). It requires
evidence of at least two rows and two columns in the child. Borderless
extraction keeps the grid flat.

## Data model (`src/tablemodel.ts`)

`TableCell` includes an optional array of child tables.

```ts
export interface TableCell {
  row: number; col: number; rowSpan: number; colSpan: number;
  quad: Rect; text: string;
  isHeader?: boolean; scope?: string; id?: string; headers?: string[];
  /** Tables nested inside this cell (recursive). Absent when none. */
  tables?: Table[];
}
```

- `Table` is unchanged; a nested table is an ordinary `Table` in a parent
  cell's `tables` array.
- When a cell has nested tables, the nested tables' text is **excluded** from
  the parent cell's `text`. So `text` holds the cell's own prose only, and
  `tables` holds the nested structure. A pure container cell has `text: ''`.
- A cell with no nesting leaves `tables` absent → output byte-identical to today.

### Top-level invariant

A nested table appears **only** inside its parent cell's `tables`, never also as
a top-level entry in the `Table[]` returned by `extractTaggedTables` /
`extractTables` / `Page.GetTables()`.

## Tagged path (`src/tablestruct.ts`)

### 1. Collect only top-level tables

[`findTables`](../../../src/tablestruct.ts) stops at the first `Table`
on each branch. `extractTaggedTables` selects outer tables for the page
and applies the region test to their centers. A child is reached through
its parent cell, so counting top-level tables never counts that child
again.

The outer table must still resolve to a page. When only child grids
carry page references, the outer grid and all its descendants can
drop out together (`g8b6`). [Compare two siblings with and without a
parent label](../notes/2026-12-18-extraction-fidelity.md#two-child-grids-in-one-cell).

### 2. `buildTable` recurses over cells

For each `TH` or `TD`, `collectNested` walks through wrappers and
collects the nearest `Table` on each branch. `buildTable` builds each
child in order and repeats the process for its cells. Only successful
results appear in `cell.tables`. With no child, the property is absent.

`textForPage` prunes the `Table` subtrees while reading the containing
cell's own text. A cell can retain its own label alongside a child,
or have an empty string when it contains only a table. Parent row
and column indices stay independent of the child grid.
To distinguish siblings in a flat export, keep each ancestor's row,
column and child index. For a tagged cell with no layout `/BBox`,
`GetBBox` can include descendant glyphs even though `textForPage`
excludes the child text.

Nested tables reuse all existing per-table logic (rows, spans, sections,
headers, scope, id, summary) through the recursive `buildTable`.

## Serialization (`src/tablemodel.ts`)

`toHtml()` — when a cell has `tables`, emit each nested table's HTML **inside**
the parent `<td>`/`<th>`, after the cell text:

```html
<td>Parent cell text
<table>…nested…</table></td>
```

The nested `<table>` is produced by the same recursive `toHtml()`, so nested
`<thead>`/`<th scope>`/`<caption>`/spans carry through. Indentation is
best-effort; correctness over pretty-printing. Cells with no `tables` produce
byte-identical output to today.

`toMarkdown()` emits the parent pipe table first. It then emits child
tables in cell traversal order, separated by blank lines. Descendants
follow their parents recursively. Markdown preserves the cell text
but loses the association between each grid and its containing cell.

## Testing

Use [the nested fixture](../../../test/helpers/build-nested-table-pdf.ts)
and [tagged tests](../../../test/table-tagged.test.ts) to check one
outer result, the two child grids and the deepest cell `G`. Compare
the [expected ownership and output](../notes/2026-12-18-extraction-fidelity.md#nested-table-ownership)
with [Markdown](../../../test/table-markdown.test.ts) and
[HTML](../../../test/tablemodel.test.ts) serialization.

## Scope

`84u` introduced tagged nesting, the recursive `tables` field, HTML
nesting and the text traversal predicate.

[Nested ruled grids](2026-07-02-geometry-nested-table-extraction-design.md)
shipped separately in `e2o`. [Rotation detection](2026-07-02-rotated-skewed-table-extraction-design.md)
(`5ct`) belongs to the geometry path. Tagged tables use the structure
tree. See [cross-page stitching](2026-07-02-cross-page-table-stitching-design.md)
for multi-page results.

**Files touched:** `src/tablemodel.ts` (`tables` field + `toHtml`),
`src/struct.ts` (`GetText` skip predicate), `src/tablestruct.ts` (`findTables`
+ recursive `buildTable` nesting + pruned cell text), `README.md` (limitations
note), plus a fixture and tests. `src/table.ts`, `src/index.ts`, and
`src/page.ts` need no signature changes.
