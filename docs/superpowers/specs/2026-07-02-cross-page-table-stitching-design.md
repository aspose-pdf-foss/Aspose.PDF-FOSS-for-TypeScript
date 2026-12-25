# Cross-page table stitching — design

Issue `7ac` extended [page extraction](2026-07-01-table-structured-data-extraction-design.md)
with a read-only document pass. [Read a table across pages](../../../README.md#read-a-table-across-pages)
shows the two entry points. Later work (`blmd.2`) added matching by
structure owner to the document path.

## API surface

| Call | Behavior |
|---|---|
| `page.GetTables(options?)` | Read one page with `TableExtractOptions`. Preserve its detected angle for mapping rotated cells. |
| `doc.GetTables(options?)` | Read all pages with `TableExtractOptions & TableStitchOptions`. Use tag identity when available. Set `structure: 'off'` to detect grids geometrically. |
| `stitchTables(perPage, options?)` | Group a `Table[][]` using geometry alone. The outer array supplies the page indices. Keep an empty array for each blank page. |

All return `Table[]`. `TableStitchOptions.stitch` defaults to true.
When false, the last two calls flatten the per-page results in order.
They leave any PDF tags unchanged. [`AutoTag`](../../../README.md#check-tables-across-page-breaks)
has its own continuation rules and writes structure.

## Algorithm

[`groupTables`](../../../src/tablestitch.ts) records each table with its
page and original index. A chain can extend only from the immediately
preceding page. Process the new tables in input order and use the first
compatible chain that has not already extended on this page. Start a new
chain on a miss. A page without tables ends all preceding chains.

### Signature match

If either slice has a known structure owner, both must have the same
owner. This keeps two distinct tagged tables separate even with identical
edges. It also lets a table continue when its text bounds change.

For two untagged slices, compare the new grid with the **previous**
slice. Require equal `colCount`. Sort all left and right cell edges and
keep the first and each subsequent edge more than 3 points from the
last retained edge. Require equal list lengths and corresponding
positions within 3 points, inclusive. There is no page-width normalization
or requirement that the tables touch the margins. Matching can therefore
join unrelated grids. Changing column counts breaks a geometric chain.

### Repeated-header drop

When concatenating slices, `emitChain` compares each later first row
with the **original** first row. Sort cells by `col`, trim their text
and require equal counts and case-sensitive equality of all strings.
Only the matching first row is dropped. A partial match is retained.
A repeated header is optional, and identical first data rows can also
match. There is no header-role check on this path.

### Emit

Chains appear in order of first occurrence. A single member passes
through unchanged. For multiple slices `emitChain` copies retained rows,
renumbers `cell.row` from zero and keeps the first table's `colCount`,
`quad` and `summary`. It leaves local cell geometry intact and does not
infer spans across the break.

[`Document.GetTables`](../../../src/document.ts) can instead rebuild a
complete tagged grid from its owner when the chain covers all the
owner's pages. That path preserves structure-defined cells spanning the
break and [every tagged copy of a header](../notes/2026-12-18-authoring.md#read-back-the-repeated-header).
A partial selection or unsuccessful reconstruction uses the
concatenation path. An [empty row without a page reference](../notes/2026-12-18-extraction-fidelity.md#check-an-empty-tagged-row)
can be missing from a single projected slice (`vnyu`).

## Model change

A joined `Table` has `pageSpans?: { page: number, quad: Rect }[]` in
page order. `page` indexes `Document.Pages` or the outer array passed
to `stitchTables` from zero. The top-level
`quad` belongs to the first slice. Single-page detections have no
`pageSpans`. Each span uses its slice's local coordinates. For
[rotated grids](2026-07-02-rotated-skewed-table-extraction-design.md)
retain the individual page detections because a span has no angle.

## Testing

[Verify both paths](../notes/2026-12-18-extraction-fidelity.md#cross-page-tables).
The [pure tests](../../../test/table-stitch.test.ts) cover multiple pages,
gaps, header comparison, changed boundaries and opting out. Compare the
[ruled two-page PDF](../../../test/table.test.ts) with a
[reopened tagged continuation](../../../test/autotag-tables.test.ts).
Check page indices and row text as well as the number of tables.
