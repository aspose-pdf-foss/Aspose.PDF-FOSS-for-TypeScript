/** A CSS table box to a TableBuilder.
 *
 *  Invariant: a PURE LEAF. It imports cssbox.js, cssprop.js and textdecor.js
 *  for TYPES and uses the same table builder and span grid as direct table
 *  authoring. No Document, no PDF object module, no `node:` import.
 *
 *  Invariant: the px -> pt conversion is INJECTED, never computed here.
 *  CLAUDE.md records that the x 0.75 crosses in cssflow.ts and nowhere else;
 *  a second site is a second thing to get wrong. `scaleRuns` is injected for
 *  the same reason — cssinline.ts emits every TextRun.fontSize in px.
 *
 *  Invariant: NEVER throws. A table it cannot build is `null`, and every
 *  number handed to the authoring layer is guarded first — `addCell` validates
 *  `fontSize` as strictly positive, and a CSS `font-size: 0` is a perfectly
 *  legal declaration whose throw must not escape a mapper whose whole contract
 *  is that damage is a value. */

import type { BoxNode, TableBox, TableCellBox, TableRowBox } from './cssbox.js';
import { cssLineHeight, type AtomicInline } from './cssinline.js';
import type { ComputedStyle } from './cssprop.js';
import type { TextRun } from './textdecor.js';
import { fixedPx, resolveLengthPct } from './cssvalue.js';
import { autoFitWidths, createTable, resolveCellStyle } from './tableauthor.js';
import type { BorderInfo, CellBuilder, CellOptions, TableBuilder } from './tableauthor.js';
import { buildSpanGrid, type SpanGrid } from './tablespan.js';
import type { BorderSides } from './bordersides.js';
import type { NotRendered } from './htmlreport.js';
import type { HtmlElement } from './htmldom.js';
import type { BlockAtomic } from './stamp.js';

type InlineMark = Extract<BlockAtomic, { mark: unknown }>;
type InlineBox = Extract<AtomicInline, { kind: 'box' }>;
type CellAtomic = InlineMark | InlineBox;

export interface TableMapCtx {
  toPt: (px: number) => number;
  scaleRuns: (runs: TextRun[], style: ComputedStyle) => TextRun[];
  skipped: NotRendered[];
  fragmentMark?: (el: HtmlElement | null, beforeRun: number) => InlineMark | undefined;
  inlineBox?: {
    intrinsic: (box: InlineBox['box'], tableWidthPx: number) => { width: number; minWidth: number };
    place: (atomic: InlineBox, cellWidthPt: number) => BlockAtomic;
    imageFallback?: (image: AtomicInline) => InlineBox | undefined;
  };
}

const rgb = (c: ComputedStyle['color']): [number, number, number] => [c.rgb[0], c.rgb[1], c.rgb[2]];

function rowMarks(row: TableRowBox, beforeRun: number, c: TableMapCtx): InlineMark[] {
  const marks: InlineMark[] = [];
  for (const el of [...(row.groupStarts ?? []), row.el]) {
    const mark = c.fragmentMark?.(el, beforeRun);
    if (mark !== undefined) marks.push(mark);
  }
  return marks;
}

/** Every run a box subtree contributes, in order, with a hard break between
 *  sibling blocks.
 *
 *  A cell holding block content FLATTENS: TableBuilder.addCell takes
 *  `string | TextRun[]`, so a cell containing a <p> and a <ul> cannot be
 *  represented. Extending the authoring layer to accept FlowElement[] would
 *  change tableauthor.ts, tablerender.ts and flowtable.ts together and is its
 *  own issue; losing the text instead would break the rule that a construct
 *  which does not render still contributes what it has.
 *
 *  The break matters: `<td><p>alpha</p><p>beta</p></td>` reads `alphabeta`
 *  without it, which is not a degraded rendering but a wrong word. addCell
 *  already splits a cell's text on a newline, so this costs no new vocabulary. */
function flattenRuns(
  content: TableCellBox['content'], out: TextRun[], atomics: CellAtomic[], c: TableMapCtx,
): void {
  if (content.kind === 'inline') {
    let start = 0;
    for (const source of content.atomics) {
      const atomic = source.kind === 'image' ? c.inlineBox?.imageFallback?.(source) : source;
      if (atomic === undefined) continue;
      if (atomic.kind !== 'box' && atomic.kind !== 'fragment-anchor') continue;
      out.push(...content.runs.slice(start, atomic.beforeRun));
      if (atomic.kind === 'fragment-anchor') {
        const mark = c.fragmentMark?.(atomic.el, out.length);
        if (mark !== undefined) atomics.push(mark);
      } else if (c.inlineBox !== undefined) {
        atomics.push({ ...atomic, beforeRun: out.length });
      } else {
        c.skipped.push({ el: atomic.el, kind: 'degraded', construct: 'table-cell-blocks' });
        const nested: TextRun[] = [];
        const nestedAtomics: CellAtomic[] = [];
        collectBox(atomic.box, nested, nestedAtomics, c);
        for (const inner of nestedAtomics) atomics.push({ ...inner, beforeRun: out.length + inner.beforeRun });
        out.push(...nested);
      }
      start = atomic.beforeRun;
    }
    out.push(...content.runs.slice(start));
    return;
  }
  for (const child of content.children) {
    breakBetweenBlocks(out, atomics);
    collectBox(child, out, atomics, c);
  }
}

function breakBetweenBlocks(out: TextRun[], atomics: CellAtomic[]): void {
  if (out.length > 0 || atomics.some(a => 'box' in a)) {
    out.push({ ...out[out.length - 1], text: '\n' });
  }
}

function collectBox(b: BoxNode, out: TextRun[], atomics: CellAtomic[], c: TableMapCtx): void {
  const mark = c.fragmentMark?.(b.el, out.length);
  if (mark !== undefined) atomics.push(mark);
  if (b.kind === 'table') {
    // A nested table cannot BE a cell — addCell takes `string | TextRun[]` —
    // so its cells' text flattens into the outer cell rather than being lost.
    // It WAS lost from zch2.6 until zch2.7, which is a regression against
    // this epic's own rule that a construct we cannot render still
    // contributes what it has.
    c.skipped.push({ el: b.el, kind: 'degraded', construct: 'table' });
    for (const row of b.rows) {
      for (const [i, cell] of row.cells.entries()) {
        breakBetweenBlocks(out, atomics);
        if (i === 0) atomics.push(...rowMarks(row, out.length, c));
        const mark = c.fragmentMark?.(cell.el, out.length);
        if (mark !== undefined) atomics.push(mark);
        flattenRuns(cell.content, out, atomics, c);
      }
    }
    return;
  }
  flattenRuns(b.content, out, atomics, c);
}

/** The painted edges of a CSS border box.
 *
 *  A border edge's USED width is 0 when its style is `none` or `hidden`
 *  (CSS 2.1 §8.5.3) — the rule cssresolve.ts records, and it matters here for
 *  the same reason: the initial border-style is `none` while the initial
 *  border-width is `medium`, so every cell that states no border carries a
 *  computed 3px per edge and would otherwise be drawn boxed. */
function borderOf(s: ComputedStyle, toPt: (px: number) => number): BorderInfo | undefined {
  const edges = [
    { on: s.borderTopStyle, w: s.borderTopWidth, c: s.borderTopColor },
    { on: s.borderRightStyle, w: s.borderRightWidth, c: s.borderRightColor },
    { on: s.borderBottomStyle, w: s.borderBottomWidth, c: s.borderBottomColor },
    { on: s.borderLeftStyle, w: s.borderLeftWidth, c: s.borderLeftColor },
  ].map((e) => ({ ...e, painted: e.on !== 'none' && e.on !== 'hidden' && e.w > 0 }));

  const first = edges.find((e) => e.painted);
  if (first === undefined) return undefined;

  // BorderInfo carries ONE width and ONE colour plus per-edge flags, so four
  // edges that differ collapse to the first painted one. A limitation of the
  // authoring type rather than a dropped construct, so it is documented
  // rather than reported per cell.
  const sides: BorderSides = edges.every((e) => e.painted)
    ? 'all'
    : {
      top: edges[0].painted, right: edges[1].painted,
      bottom: edges[2].painted, left: edges[3].painted,
    };
  const width = toPt(first.w);
  return width > 0 ? { width, color: rgb(first.c), sides } : undefined;
}

const ALIGN: Record<string, 'left' | 'center' | 'right'> = {
  left: 'left', right: 'right', center: 'center', start: 'left', end: 'right',
  justify: 'left',
};
const VALIGN: Record<string, 'top' | 'center' | 'bottom'> = {
  top: 'top', middle: 'center', bottom: 'bottom',
};

const sum = (values: number[]): number => values.reduce((total, width) => total + width, 0);

/** Fit CSS width hints against the space within the table's outer gaps. A
 *  declaration identifies its physical column even in a row of empty cells. */
function fitColumns(
  box: TableBox, t: TableBuilder, width: number, spacing: number, grid: SpanGrid,
  c: TableMapCtx, inlineCells: ReadonlyMap<CellBuilder, CellAtomic[]>,
): number[] {
  const { placements, columnCount } = grid;
  if (columnCount === 0) return [];
  const gap = c.toPt(spacing);
  const available = Math.max(0, width - spacing * (columnCount + 1));
  const inlineBox = c.inlineBox;
  const { max, min, padding } = t.intrinsicColumnWidths(undefined, grid,
    inlineBox !== undefined && inlineCells.size > 0 ? {
      gap,
      measure: cell => inlineCells.get(cell)?.flatMap(a => 'box' in a
        ? [{ ...inlineBox.intrinsic(a.box, width), beforeRun: a.beforeRun, softWrap: a.softWrap }] : []),
    } : undefined);
  // Keep the text box positive even for columns made exclusively from empty
  // spacer cells or cells spanning several columns. If the requested width
  // is below the content minimum, expand the table to keep the cells legible.
  const floors = min.map((v, i) => Math.max(v, padding[i] + 0.001));
  const minimum = sum(floors);
  const budget = Math.max(c.toPt(available), minimum);
  const hints = new Array<number>(columnCount).fill(0);
  const spans: { col: number; count: number; width: number }[] = [];
  box.rows.forEach((row, r) => row.cells.forEach((cell, i) => {
    if (cell.style.width === 'auto' || cell.el === null) return;
    const p = placements[r][i];
    const hint = positive(c.toPt(resolveLengthPct(cell.style.width, available)));
    if (hint === undefined) return;
    if (p.colSpan === 1) hints[p.col] = Math.max(hints[p.col], hint);
    else spans.push({ col: p.col, count: p.colSpan, width: hint - (p.colSpan - 1) * gap });
  }));
  for (const span of spans) {
    const covered = hints.slice(span.col, span.col + span.count);
    const unspecified = covered.filter(w => w === 0).length;
    if (unspecified === 0) continue;
    const share = (span.width - sum(covered)) / unspecified;
    if (share <= 0) continue;
    for (let i = 0; i < covered.length; i++) if (covered[i] === 0) hints[span.col + i] = share;
  }
  if (!hints.some(w => w > 0)) {
    return autoFitWidths(max.map((w, i) => Math.max(w, floors[i])), floors, budget);
  }

  const desired = hints.map((hint, i) => Math.max(0, hint - floors[i]));
  const requested = sum(desired);
  const room = budget - minimum;
  // Satisfy declared widths first. Auto columns share the remaining width by
  // content size, or every column participates when each has a width hint.
  const reserved = Math.min(requested, room);
  const extra = room - reserved;
  const auto = hints.some(w => w === 0);
  const weights = hints.map((hint, i) => auto ? (hint === 0 ? Math.max(max[i], floors[i]) : 0) : hint);
  const weight = sum(weights);
  return floors.map((floor, i) =>
    floor + (requested === 0 ? 0 : reserved * desired[i] / requested) + extra * weights[i] / weight);
}

/** A size the authoring layer will accept, or undefined for its own default.
 *  `checkPos` rejects 0 and CSS admits `font-size: 0`. */
function positive(n: number): number | undefined {
  return Number.isFinite(n) && n > 0 ? n : undefined;
}

/** A percentage needs a definite table height. Only absolute heights can
 *  contribute to the natural height measured here. */
function fixedHeight(style: ComputedStyle, c: TableMapCtx): number {
  if (style.height === 'auto') return 0;
  return positive(c.toPt(fixedPx(style.height) ?? 0)) ?? 0;
}

/** Build a TableBuilder, or null when there is nothing to build. */
export function buildTable(box: TableBox, c: TableMapCtx, width?: number, spacing = 0): TableBuilder | null {
  if (box.rows.length === 0) return null;

  const s = box.style;
  // Only `outerBorder`. TableDefaults' `border` is the per-CELL default, so
  // seeding it from the table's own border would draw a grid where CSS draws
  // one frame — `table { border: 1px }` says nothing about `td`.
  const t = createTable({
    fontSize: positive(c.toPt(s.fontSize)),
    color: rgb(s.color),
    outerBorder: borderOf(s, c.toPt),
  });

  // The LEADING run of header rows is what setRepeatingRowsCount can express;
  // a header row anywhere else gets an explicit header instead, because the
  // repeating-header default cannot reach it.
  let leadingHeaders = 0;
  while (leadingHeaders < box.rows.length
    && box.rows[leadingHeaders].cells.length > 0
    && box.rows[leadingHeaders].cells.every((x) => x.header)) leadingHeaders += 1;

  let reportedBlocks = false;
  const inlineBox = width === undefined ? undefined : c.inlineBox;
  const cellCtx = inlineBox === c.inlineBox ? c : { ...c, inlineBox };
  const inlineCells = new Map<CellBuilder, CellAtomic[]>();
  box.rows.forEach((row, ri) => {
    const bg = row.style.backgroundColor;
    const r = t.addRow(undefined, {
      minHeight: row.el === null ? 0 : fixedHeight(row.style, c),
      ...(bg.a > 0 ? { background: rgb(bg) } : {}),
    });
    const targets = rowMarks(row, 0, c);
    if (targets.length > 0) {
      r.markAnchor = (...args) => { for (const { mark } of targets) mark(...args); };
    }
    for (const cell of row.cells) {
      const runs: TextRun[] = [];
      const atomics: CellAtomic[] = [];
      flattenRuns(cell.content, runs, atomics, cellCtx);
      if (cell.content.kind === 'blocks' && !reportedBlocks) {
        c.skipped.push({
          el: cell.el, kind: 'degraded', construct: 'table-cell-blocks',
        });
        reportedBlocks = true;
      }
      const cs = cell.style;
      const opts: CellOptions = {
        colSpan: cell.colSpan,
        rowSpan: cell.rowSpan,
        align: ALIGN[cs.textAlign] ?? 'left',
        valign: VALIGN[cs.verticalAlign],
        color: rgb(cs.color),
        padding: {
          top: Math.max(0, c.toPt(resolveLengthPct(cs.paddingTop, width ?? 0))),
          right: Math.max(0, c.toPt(resolveLengthPct(cs.paddingRight, width ?? 0))),
          bottom: Math.max(0, c.toPt(resolveLengthPct(cs.paddingBottom, width ?? 0))),
          left: Math.max(0, c.toPt(resolveLengthPct(cs.paddingLeft, width ?? 0))),
        },
      };
      const fontSize = positive(c.toPt(cs.fontSize));
      if (fontSize !== undefined) opts.fontSize = fontSize;
      const lineHeight = cssLineHeight(cs);
      if (lineHeight !== undefined) opts.leading = positive(c.toPt(lineHeight));
      const cellBorder = borderOf(cs, c.toPt);
      if (cellBorder !== undefined) opts.border = cellBorder;
      if (cs.backgroundColor.a > 0) opts.background = rgb(cs.backgroundColor);
      // Only outside the repeating block, where the default cannot reach.
      if (cell.header && ri >= leadingHeaders) opts.header = 'column';
      const built = r.addCell(c.scaleRuns(runs, cs), opts);
      if (cell.el !== null) built.minContentHeight = fixedHeight(cs, c);
      if (atomics.some(a => 'box' in a)) inlineCells.set(built, atomics);
      else if (atomics.length > 0) built.atomics = atomics.filter(a => 'mark' in a);
      const markAnchor = c.fragmentMark?.(cell.el, 0);
      if (markAnchor !== undefined) built.markAnchor = markAnchor.mark;
    }
  });

  if (leadingHeaders > 0) t.setRepeatingRowsCount(leadingHeaders);
  if (width === undefined) t.autoFitColumns();
  else {
    const grid = buildSpanGrid(box.rows.map(r => r.cells), t.repeatingRowCount);
    const widths = fitColumns(box, t, width, spacing, grid, c, inlineCells);
    if (widths.length > 0) t.setColumnWidths(widths.map(fixed => ({ fixed })));
    if (inlineBox !== undefined && inlineCells.size > 0) {
      // These columns stay fixed across continuations. Lay out each box in
      // the same padded span the table renderer will give its line of text.
      const gap = c.toPt(spacing);
      t.rows.forEach((row, r) => row.cells.forEach((cell, i) => {
        const atomics = inlineCells.get(cell);
        if (atomics === undefined) return;
        const { col, colSpan } = grid.placements[r][i];
        const { padding } = resolveCellStyle(cell, row.style, t.defaults);
        const outer = sum(widths.slice(col, col + colSpan)) + (colSpan - 1) * gap;
        const inner = outer - padding.left - padding.right;
        cell.atomics = atomics.map(a => 'box' in a ? inlineBox.place(a, inner) : a);
      }));
    }
  }
  return t;
}
