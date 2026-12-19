import type { Document } from './document.js';
import type { Page } from './page.js';
import { isArray, isDict, isName, isStream, isString, type PdfDict, type PdfObject } from './types.js';
import { rethrowLimit } from './errors.js';
import { readContentForSplice, type ContentOpSource, type ContentWrap } from './content.js';
import { EditableContent } from './editcontent.js';
import { contentStreamBytes, mul, visitPageBytes, type GlyphEvent, type Rect } from './text.js';
import { buildGlyphSource, gidForCode, type GlyphSource } from './raster.js';
import { matchStd14 } from './metrics.js';
import { visitDestinations } from './resizepages.js';

export interface PageGapOptions {
  /** [left, bottom, right, top] in unrotated PDF coordinates. Defaults to
   *  the middle 80% of the CropBox height and its full width. The rectangle
   *  must be finite with positive width and height. */
  body?: readonly [number, number, number, number];
}

export interface PageGapMove {
  /** Original block bounds in PDF coordinates. */
  from: Rect;
  /** Block bounds after all upward moves above and including this block. */
  to: Rect;
  /** Original whitespace above this block. */
  gapBefore: number;
  /** Amount closed at this gap alone. */
  removed: number;
  /** Total upward translation, including gaps closed above earlier blocks. */
  shift: number;
}

export type PageGapSkipReason = 'fixed-content' | 'fixed-obstacle' | 'annotations' | 'destination'
  | 'tagged-geometry' | 'complex-content' | 'complex-layout' | 'ambiguous-spacing' | 'no-large-gap';

export interface PageGapReport {
  /** 1-based page number. */
  page: number;
  /** Typical vertical gap between body lines when a majority agrees. */
  normalGap?: number;
  /** Proposed or applied moves. Empty if the page cannot be compacted. */
  moves: PageGapMove[];
  /** Fixed content can have bounds even when other blocks move. */
  skipped: { reason: PageGapSkipReason; bounds?: Rect }[];
}

interface Show {
  stream: number; index: number; rise: number; scaleY: number;
  bounds?: Rect; fixed: boolean; bytes: number;
  first?: GlyphEvent; span?: Rect; ink?: Rect; text?: string[];
}
interface Row { box: Rect; shows: Show[] }

const SHOW = new Set(['Tj', 'TJ', "'", '"']);
// Clipping, arbitrary painting, XObjects, optional content and ExtGStates
// require a different geometric model. An unknown operator also refuses the page.
const SIMPLE = new Set('q Q cm BT ET Tf Tc Tw Tz TL Ts Tr Tm Td TD T* g rg k G RG K BMC BDC EMC'.split(' '));

function validBox(box: readonly number[]): boolean {
  return box.length === 4 && Array.from(box).every(Number.isFinite) && box[0] < box[2] && box[1] < box[3];
}

function defaultBody(crop: readonly number[]): Rect {
  const margin = (crop[3] - crop[1]) / 10;
  return [crop[0], crop[1] + margin, crop[2], crop[3] - margin];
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
function measure(doc: Document, page: Page, bytes: Uint8Array[], shows: Map<number, Show>[], ink?: PairInk,
  captureRuns = false): boolean {
  let supported = true;
  visitPageBytes(doc, page, { glyph: g => {
    const show = shows[g.addr.streamIndex].get(g.addr.opIndex)!;
    show.bytes -= g.byteLen;
    const painted = ink?.include(g);
    if (captureRuns) {
      show.first ??= g;
      (show.text ??= []).push(g.text);
      if (painted) show.ink = show.ink ? union(show.ink, painted) : painted;
      show.span = show.span ? union(show.span, g.quad) : [...g.quad];
      if (!validBox(g.quad)) supported = false;
    }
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

function measureRows(doc: Document, page: Page, bytes: Uint8Array[], sources: ContentOpSource[],
  body: readonly number[], fixed: (bounds: Rect) => void): Row[] | 'complex-content' | 'complex-layout' {
  const shows = sourceShows(doc, page, sources);
  if (!shows) return 'complex-content';
  if (!measure(doc, page, bytes, shows)) return 'complex-layout';
  return groupRows(shows, page.CropBox, body, fixed);
}

function groupRows(shows: Map<number, Show>[], crop: readonly number[], body: readonly number[],
  fixed: (bounds: Rect) => void): Row[] | 'complex-content' | 'complex-layout' {
  const rows: Row[] = [];
  for (const local of shows) for (const show of local.values()) {
    if (show.bytes !== 0) return 'complex-content';
    const box = show.bounds;
    if (!box) continue;
    if (show.fixed || !contains(body, box) || !contains(crop, box)) {
      fixed([...box]);
      continue;
    }
    const last = rows.at(-1);
    const height = box[3] - box[1];
    if (last && Math.abs(last.box[1] - box[1]) <= 0.5) {
      if (box[0] < last.box[2] - 1 || box[0] - last.box[2] > height * 2) return 'complex-layout';
      last.box = union(last.box, box);
      last.shows.push(show);
    } else {
      if (last && (box[3] > last.box[1] + 0.01 || Math.abs(box[0] - rows[0].box[0]) > height))
        return 'complex-layout';
      rows.push({ box: [...box], shows: [show] });
    }
  }
  return rows;
}

function readPageSources(doc: Document, page: Page) {
  const bytes = contentStreamBytes(doc, page), budget = { tokens: 0 };
  const sources = bytes.map(data => readContentForSplice(data, doc.loadLimits, budget));
  return { bytes, sources, tokens: budget.tokens };
}

// The content walker accepts missing and mistyped numeric operands when
// extracting damaged text. Such estimates cannot justify deleting a page.
const numericArity = new Map([
  ['q', 0], ['Q', 0], ['BT', 0], ['ET', 0], ['T*', 0], ['cm', 6], ['Tm', 6],
  ['Td', 2], ['TD', 2], ['Tc', 1], ['Tw', 1], ['Tz', 1], ['TL', 1], ['Ts', 1], ['Tr', 1],
  ['g', 1], ['G', 1], ['rg', 3], ['RG', 3], ['k', 4], ['K', 4],
]);
const pairFontTypes = new Set(['Type0', 'Type1', 'MMType1', 'TrueType']);
const textPosition = new Set(['Td', 'TD', 'Tm', 'T*']);

function supportedPairFont(doc: Document, font: PdfObject | undefined): boolean {
  if (!isDict(font) || !isName(doc.resolve(font.get('BaseFont')))) return false;
  const subtype = doc.resolve(font.get('Subtype'));
  if (!isName(subtype) || !pairFontTypes.has(subtype.name)) return false;
  if (subtype.name !== 'Type0') return true;
  const descendants = doc.resolve(font.get('DescendantFonts')), encoding = doc.resolve(font.get('Encoding'));
  if (!isArray(descendants) || descendants.length !== 1 || !(isName(encoding) || isStream(encoding))) return false;
  const cidFont = doc.resolve(descendants[0]);
  const cidType = isDict(cidFont) ? doc.resolve(cidFont.get('Subtype')) : undefined;
  return isName(cidType) && (cidType.name === 'CIDFontType0' || cidType.name === 'CIDFontType2');
}

// Bézier curves lie inside the hull of their control points. In em units,
// this bounds every painted point without depending on raster resolution.
function glyphInk(source: GlyphSource, gid: number): Rect | null {
  const program = source.cff ?? source.type1;
  const em = (program ?? source.sfnt)?.unitsPerEm;
  if (!em || em <= 0) return null;
  const box: Rect = [Infinity, Infinity, -Infinity, -Infinity];
  const add = (x: number, y: number) => {
    box[0] = Math.min(box[0], x / em); box[1] = Math.min(box[1], y / em);
    box[2] = Math.max(box[2], x / em); box[3] = Math.max(box[3], y / em);
  };
  if (program) {
    for (const seg of program.glyphPath(gid)) {
      if (seg.op === 'Z') continue;
      add(seg.x, seg.y);
      if (seg.op === 'C') { add(seg.x1, seg.y1); add(seg.x2, seg.y2); }
    }
  } else if (source.sfnt) {
    for (const contour of source.sfnt.glyphOutline(gid)) for (const p of contour) add(p.x, p.y);
  }
  return validBox(box) ? box : null;
}

class PairInk {
  bounds?: Rect;
  unknown = false;
  private readonly fonts = new Map<PdfDict, { source: GlyphSource; glyphs: Map<number, Rect | null> }>();
  constructor(private readonly doc: Document) {}

  within(body: Rect): Rect | 'complex-content' | 'page-chrome' {
    if (!this.bounds || this.unknown) return 'complex-content';
    return contains(body, this.bounds) ? this.bounds : 'page-chrome';
  }

  include(g: GlyphEvent): Rect | undefined {
    if (this.unknown) return;
    let face = this.fonts.get(g.font.dict);
    if (!face) {
      const source = buildGlyphSource(this.doc, g.font.dict);
      // Other readers can supply a different program for a missing custom
      // face. Its substitute's outlines cannot certify a placement.
      if (source.substituted && (source.isType0 || source.substituteFamily ||
        !g.font.name || matchStd14(g.font.name) !== g.font.name)) { this.unknown = true; return; }
      face = { source, glyphs: new Map() };
      this.fonts.set(g.font.dict, face);
    }
    const gid = gidForCode(face.source, face.source.isType0 ? g.cid : g.code, g.text);
    if (!gid) { this.unknown = true; return; }
    let local = face.glyphs.get(gid);
    if (local === undefined) {
      local = glyphInk(face.source, gid);
      face.glyphs.set(gid, local);
    }
    if (!local) { if (g.text.trim()) this.unknown = true; return; }
    // Whitespace with an outline cannot be safely omitted from the row model.
    if (!g.text.trim()) { this.unknown = true; return; }
    const m = mul(g.tm, g.ctm), [x, y] = g.quad;
    const sx = g.tfSize * g.hscale * m[0], sy = g.tfSize * m[3];
    const box: Rect = [x + local[0] * sx, y + local[1] * sy, x + local[2] * sx, y + local[3] * sy];
    this.bounds = this.bounds ? union(this.bounds, box) : box;
    return box;
  }
}

type PairGeometry = { body: Rect; rows: Rect[]; ink: Rect; sources: ContentOpSource[]; byteLengths: number[]; tokens: number };
type GeometryRefusal = 'complex-content' | 'complex-layout' | 'page-chrome';

/** Decode and certify all shows before an edit that will relocate page content.
 * The column editor also keeps each show's original pen and ink bounds. */
export function readStrictTextPage(doc: Document, page: Page, captureRuns = false) {
  const crop = page.CropBox, body = defaultBody(crop);
  if (page.Rotate || !validBox(crop) || !validBox(body)) return 'complex-layout';
  try {
    const contents = doc.resolve(page.Dict.get('Contents'));
    if (!isStream(contents) && !(isArray(contents) && contents.every(item => isStream(doc.resolve(item)))))
      return 'complex-content';
    const { bytes, sources, tokens } = readPageSources(doc, page);
    const fonts = doc.resolve(page.Resources?.get('Font'));
    let replayTokens = 0, inText = false;
    for (const source of sources) for (const { operator, operands } of source.ops) {
      const first = operands[0], count = numericArity.get(operator);
      if (captureRuns) {
        if (inText && (operator === 'q' || operator === 'Q' || operator === 'cm')
          || !inText && textPosition.has(operator)) return 'complex-content';
        if (operator === '"' && !(Number.isFinite(first) && Number.isFinite(operands[1]))) return 'complex-content';
        if (operator === 'TJ' && isArray(first) && first.some(p => typeof p === 'number' && !Number.isFinite(p)))
          return 'complex-content';
        if (operator === 'BT') inText = true;
        if (operator === 'ET') inText = false;
        // Every supported operand is an atomic token except a flat TJ array.
        // The extraction parser discards stray closing delimiters. Replaying a
        // source span containing one would carry that damage into fresh bytes.
        replayTokens += 1 + operands.length + (isArray(first) ? first.length + 1 : 0);
      }
      if (count !== undefined && (operands.length !== count || !operands.every(Number.isFinite))) return 'complex-content';
      if (operator === 'Tz' && typeof first === 'number' && first <= 0) return 'complex-content';
      if ((operator === 'BDC' || operator === 'BMC') && isName(first) && first.name === 'Artifact') return 'page-chrome';
      if (operator === 'Tf') {
        const font = isDict(fonts) && isName(first) ? doc.resolve(fonts.get(first.name)) : undefined;
        const size = operands[1];
        if (operands.length !== 2 || typeof size !== 'number' || !Number.isFinite(size) || size <= 0
          || !supportedPairFont(doc, font)) return 'complex-content';
      }
    }
    const shows = sourceShows(doc, page, sources);
    if (!shows || captureRuns && replayTokens !== tokens) return 'complex-content';
    const ink = new PairInk(doc);
    if (!measure(doc, page, bytes, shows, ink, captureRuns)) return 'complex-layout';
    return { body, shows, ink, sources, bytes, tokens };
  } catch (e) {
    rethrowLimit(e);
    return 'complex-content';
  }
}

/** Measure every printed row of a page before moving its entire content. */
export function measurePairPage(doc: Document, page: Page): PairGeometry | GeometryRefusal {
  const measured = readStrictTextPage(doc, page);
  if (typeof measured === 'string') return measured;
  const { shows, body, sources, bytes, tokens } = measured;
  let hasFixed = false;
  const rows = groupRows(shows, page.CropBox, body, () => { hasFixed = true; });
  if (typeof rows === 'string') return rows;
  const ink = measured.ink.within(body);
  if (typeof ink === 'string') return ink;
  if (hasFixed) return 'page-chrome';
  return { body, rows: rows.map(row => row.box), ink, sources, byteLengths: bytes.map(b => b.length), tokens };
}

export function pageGaps(doc: Document, page: Page, options: PageGapOptions, apply: boolean): PageGapReport {
  const crop = page.CropBox, body = options.body === undefined ? defaultBody(crop) : options.body;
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

  const { bytes, sources } = readPageSources(doc, page);
  const rows = measureRows(doc, page, bytes, sources, body, bounds => report.skipped.push({ reason: 'fixed-content', bounds }));
  if (typeof rows === 'string') return skip(rows);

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
