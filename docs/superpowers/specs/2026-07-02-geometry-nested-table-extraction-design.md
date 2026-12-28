# Geometry-Path Nested Table Extraction Design

> Issue: `aspose-pdf-foss-for-ts-e2o` — nested tables in the geometry path.
> Follow-up to `aspose-pdf-foss-for-ts-84u` (tagged-path nesting, which shipped
> the `TableCell.tables` model field and nested `toHtml()`) and `7y8` (geometry
> v1). This issue is only the geometry **detection algorithm** — model and
> serialization already support nesting.

## Goal

Detect a table nested inside a ruled table's cell in the untagged (geometry)
path, and attach it to its parent `TableCell` (recursive, arbitrary depth), with
its text removed from the parent cell — reusing the `tables` field and nested
`toHtml()` from 84u.

## Problem

The original detector built a single flat grid from all the page's
ruling lines. An inset grid introduced extra cuts across the outer
table. [Compare the current results](../notes/2026-12-18-extraction-fidelity.md#nested-ruled-grids)
for an inset grid, shared borders and a single partial divider.

## Key insight and the false-positive trap

The one signal that survives regardless of whether the nested table's border
touches the parent cell's border is **rule span**: an outer table's separators
run (near) the full width/height of the table, while a nested table's *interior*
separators run only within one cell. Connectivity alone fails the
shared-border case, so classification is by span, not by touching strokes.

A **spanning cell** can also produce a short divider. A lone divider
stays in the outer grid. A nested candidate needs at least two rows
and two columns, but that test alone can accept a combination of row
and column spans when the candidate borrows its parent's borders.

## Shared borders below a spanning header

**16 December 2026 update · `3b8f` · `3bf880d6`.** The original two-tier
test below can misclassify two intersecting dividers. Borrowing all four
edges of the body under a full-width header gives enough lines for a
2 × 2 child even when one side is a single tall cell.

[The detector](../../../src/table.ts) still tries an inset grid first.
Before the shared-border retry, it leaves the dividers in the outer grid
when all three conditions hold.

1. The structural rules form a single column.
2. The candidate cell starts below the first row.
3. An interior vertical divider spans the cell's height and either end
   of an interior horizontal separator meets that divider. The endpoint
   checks allow the detector's `SNAP` tolerance of two points.

The [reopened .NET layout](../../../test/fixtures/layout-xml/PROVENANCE.md#check-the-reopened-table)
produces a 3 × 2 grid. [Geometry tests](../../../test/table-nested.test.ts)
also cover a textless tall right cell with one-point drift and a genuine
shared-border child with a row span beside a second outer column.

## Architecture

[`table.ts`](../../../src/table.ts) classifies rules and selects child
regions. [`tablegrid.ts`](../../../src/tablegrid.ts) supplies `buildCells`,
`cellText`, `centroid` and `contains`. Both tagged and ruled extraction
return children in [`TableCell.tables`](../../../README.md#identify-a-nested-ruled-table).

## Algorithm

A recursive function replaces the direct `assembleTable` call on the ruled path:

```
buildRuledRegion(horiz: Rule[], vert: Rule[], frags: TextFragment[], bbox: Rect): Table | undefined
```

**Constant:** `SPAN_FRAC = 0.9` (structural-span threshold τ).

1. **Classify** each clustered rule relative to `bbox`
   (`bboxWidth = bbox[2]-bbox[0]`, `bboxHeight = bbox[3]-bbox[1]`):
   - horizontal `h` is *structural* if `h.hi - h.lo >= SPAN_FRAC * bboxWidth`;
   - vertical `v` is *structural* if `v.hi - v.lo >= SPAN_FRAC * bboxHeight`;
   - otherwise *confined*.

2. **Coarse container grid.** Build a *coarse* grid from **structural rules
   only**: `coarse = assembleTable(structuralHoriz, structuralVert, [])`. Its
   cells are the *container* rectangles that a nested table may sit inside. (This
   grid is used only to locate/bound nested tables; it is **not** the returned
   table.) If `coarse` is `undefined` (fewer than 2 structural cuts on an axis),
   there are no container cells → no container qualifies, and step 4 builds the
   outer table from all rules (identical to today's flat path).

3. **Per-container nested detection.** For each coarse cell `C`:
   - `inConfinedH` / `inConfinedV` = confined rules whose extent lies within
     `C.quad` (expanded by `SNAP`).
   - `fragsC` = fragments whose centroid is in `C.quad`.
   - **Tier 1 (inset):** `cand = assembleTable(inConfinedH, inConfinedV, fragsC)`.
   - **Tier 2 (shared border):** if Tier 1 did not find a `≥2×2` grid,
     apply the [spanning-header check](#shared-borders-below-a-spanning-header).
     If the check allows it, retry
     with the container edges added as rules —
     `assembleTable(inConfinedH + [topEdge, bottomEdge], inConfinedV + [leftEdge,
     rightEdge], fragsC)`, where the edges are `Rule`s along `C.quad`'s sides
     (a horizontal rule at `C.top`/`C.bottom` spanning `[C.left, C.right]`, etc.).
   - Require at least two rows and two columns. Reject candidates
     covering the entire coarse grid, even when strokes overhang it.
     `isNestedRegion` requires containment within `SNAP` (2 units),
     distinct bounds at that tolerance and strictly smaller area than
     the enclosing table. The child can fill its containing **cell**.
     Record the accepted rules and `cand.quad`. Unused rules remain
     available for the outer grid.

   A lone confined divider (e.g. a spanning-cell border) never reaches `≥2×2`
   under either tier, so it is not treated as nested.

4. **Build the returned outer table** with `assembleTable(outerHoriz, outerVert,
   outerFrags)` where `outerHoriz`/`outerVert` = **all** rules minus the confined
   rules consumed by a qualified container, and `outerFrags` = `frags` minus
   fragments whose centroid is inside a qualified container's nested `bbox`.
   Because only qualified nested rules are removed, lone dividers stay and
   spanning-cell behavior is preserved. If the outer grid has < 1 row or column,
   return `undefined`.

5. **Attach + recurse.** For each accepted region `{ horiz, vert, bbox }`:
   - find the *outer* cell whose `quad` contains `centroid(bbox)`;
   - recursively `nested = buildRuledRegion(horiz, vert, fragsInBbox,
     bbox)` — so a nested table's own confined clusters become deeper nested
     tables (arbitrary depth);
   - if `nested`, push it onto that outer cell's `tables` and recompute the
     cell's `text = cellText(frags in cell.quad but outside every qualified
     nested bbox)`.

**Regression safety:** when no container qualifies (the common case — no nested
tables), step 4 runs `assembleTable` on all rules and no cell text is
recomputed, so output is byte-identical to today. The coarse grid is internal
and never returned.

**Tier rationale:** an *inset* nested table's own confined lines already form a
`≥2×2` grid (Tier 1). A *shared-border* nested table has only interior confined
lines (e.g. one vertical + one horizontal); it becomes `≥2×2` only once bounded
by the container-cell edges (Tier 2). Preferring Tier 1 keeps the inset nested
table tight rather than padded out to the whole container cell.

## Integration

For `fwc`, [test stacked and side-by-side grids](../notes/2026-12-18-extraction-fidelity.md#separate-ruled-grids).
Count the top-level tables before inspecting children. In the stacked
case, the lower table can own an inset grid without adding a third
top-level result. When a slight offset merges two distant grids,
inspect `clusterRules` first (`1n8h`).

`buildTables` partitions intersecting rules, gathers the components
contained in each outer component and calls `buildRuledRegion` on
each group. It tests all confined rules in a coarse cell together.
[Two inset grids in one cell](../notes/2026-12-18-extraction-fidelity.md#two-inset-grids-in-one-cell)
can therefore merge (`g22i`). Whitespace detection runs on remaining
fragments. Tagged extraction (`84u`) reads structure directly.

## Serialization

[`Table.toHtml()`](../../../README.md#walk-nested-tables) nests the
child grid inside its parent cell. `toMarkdown()` emits the child as
a separate block following the parent. Geometry does not supply the
header associations or summary available from tags.

## Testing

**Fixtures** (built with the existing `hline`/`vline`/`text`/`buildTablePdf`
helpers in `test/helpers/build-table-pdf.ts`):

- **Inset nested:** outer 2×2 ruled grid; one cell contains a 2×2 grid drawn
  with a gap (separate strokes, no shared border).
- **Shared-border nested:** outer 2×2 grid; one cell contains a 2×2 grid whose
  outer border coincides with the parent cell borders (the harder case).
- **Spanning-cell control:** an outer table with a merged 2-column header (a lone
  partial divider) and **no** nested table.
- **Deep nesting:** a nested cell that itself contains a 2×2 grid.

**Tests** (`test/table-nested.test.ts`, new):

- Inset and shared-border: outer table stays 2×2; the container cell has
  `tables.length === 1`; nested is 2×2 with the expected cell text; container
  `text` excludes nested content.
- Spanning-cell control: exactly one flat table, correct colspan, and **no** cell
  has a `tables` field (false-positive guard).
- Deep nesting: the nested cell carries its own `tables`.
- Serialization: `Page.GetTables()[0].toHtml()` nests the child `<table>`.
- Regression: the full existing `test/table.test.ts` stays green (no nested
  clusters ⇒ byte-identical output); `npm test` all green.

## Scope

**In scope:** rule-hierarchy nested detection on the geometry ruled path
(arbitrary depth); the `SPAN_FRAC` threshold constant; parent-cell text
stripping.

Borderless nesting is outside this ruled-grid algorithm. Multiple
tables (`fwc`), [per-page rotation](2026-07-02-rotated-skewed-table-extraction-design.md)
(`5ct`) and [stitching](2026-07-02-cross-page-table-stitching-design.md)
(`7ac`) shipped separately. For a rotated grid use the outer table's
angle to map nested cell coordinates back to page space. See the
[rotated inset grid](../notes/2026-12-18-extraction-fidelity.md#rotated-grids)
for a child whose own `angle` remains zero (`8ump`).

**Files touched:** `src/table.ts` (add `buildRuledRegion` + confined-cluster
helpers; call it from `extractTables`), `README.md` (limitations note), and a new
`test/table-nested.test.ts` with fixtures added to
`test/helpers/build-table-pdf.ts` if new primitives are needed. No public API
signature changes.
