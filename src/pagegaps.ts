import type { Document } from './document.js';
import type { Page } from './page.js';
import { isArray, isDict, isName, isString } from './types.js';
import { readContentForSplice, type ContentOpSource, type ContentWrap } from './content.js';
import { EditableContent } from './editcontent.js';
import { contentStreamBytes, mul, visitPageBytes, type Rect } from './text.js';
import { visitDestinations } from './resizepages.js';

export interface PageGapOptions {
  /** Body region in unrotated PDF coordinates. Defaults to the middle 80% of
   * the CropBox height and its full width. */
  body?: readonly [number, number, number, number];
}

export interface PageGapMove {
  from: Rect;
  to: Rect;
  /** Original whitespace above this block, and how much of that gap closes. */
  gapBefore: number;
  removed: number;
  /** Total upward translation, including gaps closed above earlier blocks. */
  shift: number;
}

export type PageGapSkipReason = 'fixed-content' | 'fixed-obstacle' | 'annotations' | 'destination'
  | 'tagged-geometry' | 'complex-content' | 'complex-layout' | 'ambiguous-spacing' | 'no-large-gap';

export interface PageGapReport {
  page: number;
  normalGap?: number;
  moves: PageGapMove[];
  skipped: { reason: PageGapSkipReason; bounds?: Rect }[];
}

interface Show {
  stream: number; index: number; rise: number; scaleY: number;
  bounds?: Rect; fixed: boolean; bytes: number;
}
interface Row { box: Rect; shows: Show[] }

const SHOW = new Set(['Tj', 'TJ', "'", '"']);
// Clipping, arbitrary painting, XObjects, optional content and ExtGStates
// require a different geometric model. An unknown operator also refuses the page.
const SIMPLE = new Set('q Q cm BT ET Tf Tc Tw Tz TL Ts Tr Tm Td TD T* g rg k G RG K BMC BDC EMC'.split(' '));

function validBox(box: readonly number[]): boolean {
  return box.length === 4 && Array.from(box).every(Number.isFinite) && box[0] < box[2] && box[1] < box[3];
}

function union(a: Rect, b: Rect): Rect {
  return [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[2], b[2]), Math.max(a[3], b[3])];
}

function contains(a: readonly number[], b: Rect): boolean {
  return b[0] >= a[0] && b[1] >= a[1] && b[2] <= a[2] && b[3] <= a[3];
}

/** Register shows in content order, retaining the original rise that must be
 * restored after an edit. Text state and graphics saves can span streams. */
function sourceShows(doc: Document, page: Page, sources: ContentOpSource[]): Map<number, Show>[] | undefined {
  const fonts = doc.resolve(page.Resources?.get('Font'));
  const shows: Map<number, Show>[] = [];
  const saved: number[] = [];
  let rise = 0, inText = false, marks = 0;
  for (const [stream, source] of sources.entries()) {
    if (source.trailingOperands) return;
    const local = new Map<number, Show>();
    shows.push(local);
    for (const [index, { operator, operands }] of source.ops.entries()) {
      if (SHOW.has(operator)) {
        const value = operands.at(-1);
        if (!inText || operands.length !== (operator === '"' ? 3 : 1)) return;
        if (operator === '"' && !(typeof operands[0] === 'number' && typeof operands[1] === 'number')) return;
        if (operator === 'TJ' ? !isArray(value) : !isString(value)) return;
        const parts = isArray(value) ? value : [value];
        if (!parts.every(p => isString(p) || typeof p === 'number')) return;
        const bytes = parts.reduce<number>((n, p) => n + (isString(p) ? p.bytes.length : 0), 0);
        local.set(index, { stream, index, rise, scaleY: 1, bytes, fixed: false });
        continue;
      }
      if (!SIMPLE.has(operator)) return;
      const first = operands[0];
      switch (operator) {
        case 'BT': if (inText) return; inText = true; break;
        case 'ET': if (!inText) return; inText = false; break;
        case 'q': saved.push(rise); break;
        case 'Q': if (!saved.length) return; rise = saved.pop()!; break;
        case 'Ts': if (typeof first !== 'number' || !Number.isFinite(first)) return; rise = first; break;
        case 'Tr': if (first !== 0) return; break;
        case 'BMC': case 'BDC':
          if (!isName(first) || first.name !== 'Artifact') return;
          marks++;
          break;
        case 'EMC': if (!marks) return; marks--; break;
        case 'Tf': {
          const font = isDict(fonts) && isName(first) ? doc.resolve(fonts.get(first.name)) : undefined;
          const subtype = isDict(font) ? doc.resolve(font.get('Subtype')) : undefined;
          if (!isName(subtype) || subtype.name === 'Type3') return;
          break;
        }
      }
    }
  }
  return !inText && !saved.length && !marks ? shows : undefined;
}

/** One show is translated as a unit. Reject per-glyph reversals and wide
 * gaps within a show as well as between shows on a common baseline. */
function measure(doc: Document, page: Page, bytes: Uint8Array[], shows: Map<number, Show>[]): boolean {
  let supported = true;
  visitPageBytes(doc, page, { glyph: g => {
    const show = shows[g.addr.streamIndex].get(g.addr.opIndex)!;
    show.bytes -= g.byteLen;
    if (!g.text) supported = false;
    if (!g.text.trim()) return;
    const m = mul(g.tm, g.ctm), box: Rect = [...g.quad];
    // The pen advance includes Tc and, for single-byte code 32, Tw. Blank
    // glyphs and this extra advance cannot supply visible ink across a gutter.
    const spacing = g.charSpacing + (g.code === 32 && g.byteLen === 1 ? g.wordSpacing : 0);
    box[2] -= spacing * g.hscale * m[0];
    if (m[1] !== 0 || m[2] !== 0 || m[0] <= 0 || m[3] <= 0 || g.vertical
      || !box.every(Number.isFinite) || box[2] < box[0] || box[3] <= box[1]
      || (show.bounds && (box[0] < show.bounds[2] - 1 || box[0] - show.bounds[2] > 2 * g.fontSize))) {
      supported = false;
    }
    show.bounds = show.bounds ? union(show.bounds, box) : [...box];
    show.scaleY = m[3];
    show.fixed = !!g.artifact;
  } }, {}, bytes);
  return supported;
}

function normalSpacing(gaps: number[]): number | undefined {
  const sorted = [...gaps].sort((a, b) => a - b);
  let first = 0, bestCount = 0, target: number | undefined;
  for (let last = 0; last < sorted.length; last++) {
    while (sorted[last] - sorted[first] > 1) first++;
    const count = last - first + 1;
    if (count < bestCount) continue;
    const mid = (first + last) / 2;
    const median = (sorted[Math.floor(mid)] + sorted[Math.ceil(mid)]) / 2;
    if (count > bestCount) target = median;
    else if (target !== median) target = undefined;
    bestCount = count;
  }
  return bestCount >= 2 && bestCount * 2 > gaps.length ? target : undefined;
}

function hasPositionedDestination(doc: Document, page: Page): boolean {
  let found = false;
  visitDestinations(doc, doc.Pages, raw => {
    const value = doc.resolve(raw);
    const dest = isDict(value) ? doc.resolve(value.get('D')) : value;
    if (!isArray(dest) || doc.resolve(dest[0]) !== page.Dict) return;
    const kind = doc.resolve(dest[1]);
    if (isName(kind) && !['Fit', 'FitB', 'FitV', 'FitBV'].includes(kind.name)) found = true;
  });
  return found;
}

export function pageGaps(doc: Document, page: Page, options: PageGapOptions, apply: boolean): PageGapReport {
  const crop = page.CropBox, margin = (crop[3] - crop[1]) / 10;
  const body = options.body === undefined ? [crop[0], crop[1] + margin, crop[2], crop[3] - margin] : options.body;
  if (options.body !== undefined && (!Array.isArray(body) || !validBox(body)))
    throw new RangeError('Page gaps: body must be a finite rectangle with positive width and height');
  const report: PageGapReport = { page: page.Number, moves: [], skipped: [] };
  const skip = (reason: PageGapSkipReason): PageGapReport => {
    report.moves = [];
    report.skipped.push({ reason });
    return report;
  };
  if (!validBox(crop) || page.Rotate) return skip('complex-layout');
  const annots = doc.resolve(page.Dict.get('Annots'));
  if (annots !== null && (!isArray(annots) || annots.length)) return skip('annotations');
  if (page.Dict.has('StructParents')) return skip('tagged-geometry');

  const bytes = contentStreamBytes(doc, page), budget = { tokens: 0 };
  const sources = bytes.map(data => readContentForSplice(data, doc.loadLimits, budget));
  const shows = sourceShows(doc, page, sources);
  if (!shows) return skip('complex-content');
  if (!measure(doc, page, bytes, shows)) return skip('complex-layout');

  const rows: Row[] = [];
  for (const local of shows) for (const show of local.values()) {
    if (show.bytes !== 0) return skip('complex-content');
    const box = show.bounds;
    if (!box) continue;
    if (show.fixed || !contains(body, box) || !contains(crop, box)) {
      report.skipped.push({ reason: 'fixed-content', bounds: [...box] });
      continue;
    }
    const last = rows.at(-1);
    const height = box[3] - box[1];
    if (last && Math.abs(last.box[1] - box[1]) <= 0.5) {
      if (box[0] < last.box[2] - 1 || box[0] - last.box[2] > height * 2) return skip('complex-layout');
      last.box = union(last.box, box);
      last.shows.push(show);
    } else {
      if (last && (box[3] > last.box[1] + 0.01 || Math.abs(box[0] - rows[0].box[0]) > height))
        return skip('complex-layout');
      rows.push({ box: [...box], shows: [show] });
    }
  }

  const gaps = rows.slice(1).map((r, i) => Math.max(0, rows[i].box[1] - r.box[3]));
  const normal = normalSpacing(gaps);
  if (normal === undefined) return skip('ambiguous-spacing');
  report.normalGap = normal;
  let move: PageGapMove | undefined;
  const wraps = new Map<number, ContentWrap[]>();
  for (let i = 1; i < rows.length; i++) {
    const { box, shows: line } = rows[i], gap = gaps[i - 1];
    if (gap - normal > Math.max(normal, box[3] - box[1])) {
      const removed = gap - normal;
      move = { from: [...box], to: [...box], gapBefore: gap, removed, shift: (move?.shift ?? 0) + removed };
      report.moves.push(move);
    }
    if (!move) continue;
    move.from = union(move.from, box);
    move.to = [move.from[0], move.from[1] + move.shift, move.from[2], move.from[3] + move.shift];
    if (apply) for (const show of line) {
      const list = wraps.get(show.stream) ?? [];
      list.push({ first: show.index, end: show.index + 1,
        before: [{ operator: 'Ts', operands: [show.rise + move.shift / show.scaleY] }],
        after: [{ operator: 'Ts', operands: [show.rise] }] });
      wraps.set(show.stream, list);
    }
  }

  if (!report.moves.length) return skip('no-large-gap');
  // The moving blocks sweep a single vertical band. Keep fixed furniture
  // outside it, including artifacts authored inside the nominal body area.
  const floor = report.moves.at(-1)!.from[1], ceiling = report.moves[0].to[3];
  if (report.skipped.some(s => s.bounds && s.bounds[1] < ceiling && s.bounds[3] > floor))
    return skip('fixed-obstacle');
  if (hasPositionedDestination(doc, page)) return skip('destination');
  if (apply) {
    const rewritten = new Map<number, Uint8Array>();
    for (const [stream, edits] of wraps) rewritten.set(stream, sources[stream].replaceAll(edits));
    new EditableContent(doc, page).writeTopStreams(rewritten);
  }
  return report;
}
