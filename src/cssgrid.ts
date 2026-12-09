/** Place CSS Grid items and resolve tracks in CSS pixels. */
import type { ComputedStyle } from './cssprop.js';
import {
  AUTO_TRACK, EMPTY_AXIS, MAX_AUTHORED_TRACKS, type GridAxisTemplate, type GridLine, type GridTrack, type TrackBreadth,
} from './cssgridvalue.js';
import { fixedPx, resolveLengthPct } from './cssvalue.js';

type LineRange = { start?: number; span: number };
type Area<T> = { value: T; row: number; column: number; rows: number; columns: number };

export interface GridNamedRange { name: string; start: number; end: number }
export interface GridInheritedAxis {
  tracks: GridTrack[];
  lines: readonly (readonly string[])[];
  namedAreas?: GridNamedRange[];
}

interface GridAxisOptions {
  available?: number;
  minimum?: number;
  maximum?: number;
  gap?: number;
  inherited?: GridInheritedAxis;
}

interface GridAxis {
  tracks: GridTrack[];
  lines: string[][];
  namedAreas: GridNamedRange[];
  locked: boolean;
  collapse?: [number, number];
}

export function inheritGridAxis(
  tracks: GridTrack[], lines: string[][], namedAreas: GridNamedRange[], start: number, span: number,
): GridInheritedAxis {
  const end = start + span;
  return {
    tracks: tracks.slice(start, end),
    lines: lines.slice(start, end + 1),
    namedAreas: namedAreas.filter((area) => area.start < end && area.end > start).map((area) => ({
      name: area.name, start: Math.max(0, area.start - start), end: Math.min(span, area.end - start),
    })),
  };
}

function namedLine(lines: string[][], from: number, direction: number, name: string, count: number): number {
  let line = from;
  while (count > 0) {
    line += direction;
    if (lines[line]?.includes(name) || direction > 0 && line >= lines.length || direction < 0 && line < 0) count--;
  }
  return line;
}

function lineIndex(edge: GridLine, lines: string[][], start: boolean): number | undefined {
  if (edge === 'auto' || 'span' in edge) return undefined;
  if (!('line' in edge)) {
    const areaName = edge.name + (start ? '-start' : '-end');
    const area = lines.findIndex((line) => line.includes(areaName));
    if (area >= 0) return area;
    return namedLine(lines, -1, 1, edge.name, 1);
  }
  const n = Math.max(-MAX_AUTHORED_TRACKS, Math.min(MAX_AUTHORED_TRACKS, edge.line));
  if (edge.name === undefined) return n > 0 ? n - 1 : lines.length + n;
  return namedLine(lines, n > 0 ? -1 : lines.length, Math.sign(n), edge.name, Math.abs(n));
}

function range(a: GridLine, b: GridLine, lines: string[][]): LineRange {
  const start = lineIndex(a, lines, true), end = lineIndex(b, lines, false);
  if (start !== undefined && end !== undefined)
    return { start: Math.min(start, end), span: Math.max(1, Math.abs(end - start)) };
  const span = a !== 'auto' && 'span' in a ? a : b !== 'auto' && 'span' in b ? b : undefined;
  const bounded = Math.min(MAX_AUTHORED_TRACKS, span?.span ?? 1);
  if (start !== undefined) {
    const last = span?.name === undefined ? start + bounded : namedLine(lines, start, 1, span.name, bounded);
    return { start, span: last - start };
  }
  if (end !== undefined) {
    const first = span?.name === undefined ? end - bounded : namedLine(lines, end, -1, span.name, bounded);
    return { start: first, span: end - first };
  }
  return { span: span?.name === undefined ? bounded : 1 };
}

function absoluteLines(a: GridLine, b: GridLine, lines: string[][], offset: number, count: number) {
  let start = lineIndex(a, lines, true);
  let end = lineIndex(b, lines, false);
  if (start !== undefined && end !== undefined) {
    if (end < start) [start, end] = [end, start];
    if (end === start) end++;
  } else if (start !== undefined && b !== 'auto' && 'span' in b) {
    end = start + range(a, b, lines).span;
  } else if (end !== undefined && a !== 'auto' && 'span' in a) {
    start = range(a, b, lines).start;
  }
  const existing = (line: number | undefined) => {
    if (line === undefined) return undefined;
    const index = line + offset;
    return index >= 0 && index <= count ? index : undefined;
  };
  return [existing(start), existing(end)] as const;
}

function constrain(range: LineRange, limit: number): LineRange {
  if (range.start === undefined) return { span: Math.min(range.span, limit) };
  const start = Math.max(0, Math.min(limit - 1, range.start));
  return { start, span: Math.max(1, Math.min(limit, range.start + range.span) - start) };
}

function repetitions(template: GridAxisTemplate, repeat: NonNullable<GridAxisTemplate['autoRepeat']>, opts: GridAxisOptions): number {
  const available = opts.available ?? opts.maximum;
  const basis = available ?? opts.minimum;
  if (basis === undefined) return 1;
  const gap = opts.gap ?? 0;
  const countSize = ({ min, max }: GridTrack): number | undefined => {
    const lower = breadth(min, available);
    const upper = breadth(max, available);
    if (typeof upper === 'number') return Math.max(upper, typeof lower === 'number' ? lower : 0);
    return typeof lower === 'number' ? lower : undefined;
  };
  const sizes = template.tracks.map(countSize);
  if (sizes.some((size) => size === undefined)) return 1;
  const last = repeat.index + repeat.tracks.length;
  let fixed = 0, repeated = 0;
  for (const [i, size] of sizes.entries()) {
    if (i < repeat.index || i >= last) fixed += size! + gap;
    else repeated += Math.max(1, size!) + gap;
  }
  const times = (basis + gap - fixed) / repeated;
  const max = 1 + Math.floor((MAX_AUTHORED_TRACKS - sizes.length) / repeat.tracks.length);
  const count = available === undefined ? Math.ceil(times) : Math.floor(times);
  return Number.isNaN(count) ? 1 : Math.max(1, Math.min(max, count));
}

function resolveAxis(
  template: GridAxisTemplate, opts: GridAxisOptions, areaCount: number, namedAreas: GridNamedRange[],
): GridAxis {
  if (template.subgrid) {
    const inherited = opts.inherited;
    if (inherited !== undefined && inherited.tracks.length > 0) {
      const count = inherited.tracks.length + 1;
      const local = [...template.lines];
      const repeat = template.subgridRepeat;
      if (repeat !== undefined && local.length < count) {
        const added = Array.from({ length: count - local.length }, (_, i) => repeat.lines[i % repeat.lines.length]);
        local.splice(repeat.index, 0, ...added);
      }
      const lines = Array.from({ length: count }, (_, i) => [...inherited.lines[i] ?? [], ...local[i] ?? []]);
      const areas = [...inherited.namedAreas ?? [], ...namedAreas.filter((area) => area.start < count - 1)
        .map((area) => ({ ...area, end: Math.min(area.end, count - 1) }))];
      addAreaNames(lines, areas);
      return { tracks: inherited.tracks, lines, locked: true, namedAreas: areas };
    }
    template = EMPTY_AXIS;
  }
  let { tracks, lines } = template;
  let collapse: GridAxis['collapse'];
  const repeat = template.autoRepeat;
  if (repeat !== undefined) {
    const count = repetitions(template, repeat, opts);
    const last = repeat.index + repeat.tracks.length;
    const extraTracks: GridTrack[] = [], extraLines: string[][] = [];
    for (let n = 1; n < count; n++) {
      extraTracks.push(...repeat.tracks);
      extraLines.push(repeat.lines[repeat.tracks.length].concat(repeat.lines[0]), ...repeat.lines.slice(1, -1));
    }
    tracks = tracks.slice(0, last).concat(extraTracks, tracks.slice(last));
    lines = lines.slice(0, last).concat(extraLines, lines.slice(last));
    if (repeat.mode === 'auto-fit') collapse = [repeat.index, repeat.index + count * repeat.tracks.length];
  }
  const count = Math.max(tracks.length, areaCount);
  lines = Array.from({ length: count + 1 }, (_, i) => lines[i] ?? []);
  addAreaNames(lines, namedAreas);
  return { tracks, lines, namedAreas, locked: false, collapse };
}

function addAreaNames(lines: string[][], areas: GridNamedRange[]): void {
  const additions = new Map<number, Set<string>>();
  const add = (line: number, name: string) => {
    let names = additions.get(line);
    if (names === undefined) {
      names = new Set(lines[line]);
      additions.set(line, names);
    }
    names.add(name);
  };
  for (const { name, start, end } of areas) {
    add(start, name + '-start');
    add(end, name + '-end');
  }
  for (const [line, names] of additions) lines[line] = [...names];
}

function leadingImplicit(ranges: LineRange[]): number {
  let first = 0;
  for (const range of ranges) if (range.start !== undefined) first = Math.min(first, range.start);
  return -first;
}

function tracksFor(
  count: number, before: number, explicit: GridTrack[], implicit: GridTrack[],
): GridTrack[] {
  return Array.from({ length: count }, (_, i) => {
    const index = i - before;
    if (index >= 0 && index < explicit.length) return explicit[index];
    const offset = index < 0 ? index : index - explicit.length;
    return implicit[(offset % implicit.length + implicit.length) % implicit.length];
  });
}

function placedAxis(
  axis: GridAxis, count: number, before: number, implicit: GridTrack[], taken: (track: number) => boolean,
): { tracks: GridTrack[]; lines: string[][]; namedAreas: GridNamedRange[] } {
  const tracks = tracksFor(count, before, axis.tracks, implicit);
  if (axis.collapse !== undefined) {
    const [start, end] = axis.collapse;
    const zero = { px: 0, pct: 0 };
    for (let i = before + start; i < before + end; i++) {
      if (!taken(i)) tracks[i] = { min: zero, max: zero, collapsed: true };
    }
  }
  return {
    tracks,
    lines: Array.from({ length: count + 1 }, (_, i) => axis.lines[i - before] ?? []),
    namedAreas: axis.namedAreas.map(({ name, start, end }) => ({ name, start: start + before, end: end + before })),
  };
}

/** CSS Grid §8.5, with the axes transposed for column flow. */
export function placeGrid<T>(
  input: T[], container: ComputedStyle, itemStyle: (value: T) => ComputedStyle,
  options: { rows?: GridAxisOptions; columns?: GridAxisOptions } = {},
): { areas: Area<T>[]; rows: GridTrack[]; columns: GridTrack[]; rowLines: string[][]; columnLines: string[][];
  rowNamedAreas: GridNamedRange[]; columnNamedAreas: GridNamedRange[];
  absoluteArea(style: ComputedStyle): {
    rows: readonly [number | undefined, number | undefined];
    columns: readonly [number | undefined, number | undefined];
  };
} {
  const {
    gridTemplateRows, gridTemplateColumns, gridTemplateAreas, gridAutoFlow: { column, dense },
  } = container;
  // Chrome uses automatic tracks on a subgridded axis even when it falls
  // back to a standalone grid. The subgrid print-media fixture pins this.
  const gridAutoRows = gridTemplateRows.subgrid ? [AUTO_TRACK] : container.gridAutoRows;
  const gridAutoColumns = gridTemplateColumns.subgrid ? [AUTO_TRACK] : container.gridAutoColumns;
  const { rows: areaRows, columns: areaColumns, areas: namedAreas } = gridTemplateAreas;
  const rowAxis = resolveAxis(gridTemplateRows, options.rows ?? {}, areaRows,
    Array.from(namedAreas, ([name, area]) => ({ name, start: area.row, end: area.rowEnd })));
  const colAxis = resolveAxis(gridTemplateColumns, options.columns ?? {}, areaColumns,
    Array.from(namedAreas, ([name, area]) => ({ name, start: area.column, end: area.columnEnd })));
  const items = input.map((value) => ({ value, style: itemStyle(value) }))
    .sort((a, b) => a.style.order - b.style.order)
    .map(({ value, style }) => {
      const row = range(style.gridRowStart, style.gridRowEnd, rowAxis.lines);
      const col = range(style.gridColumnStart, style.gridColumnEnd, colAxis.lines);
      const resolvedRow = rowAxis.locked ? constrain(row, rowAxis.tracks.length) : row;
      const resolvedCol = colAxis.locked ? constrain(col, colAxis.tracks.length) : col;
      return { value, major: column ? resolvedCol : resolvedRow, minor: column ? resolvedRow : resolvedCol };
    });
  const beforeMajor = leadingImplicit(items.map((it) => it.major));
  const beforeMinor = leadingImplicit(items.map((it) => it.minor));
  const majorAxis = column ? colAxis : rowAxis, minorAxis = column ? rowAxis : colAxis;
  const explicitMajor = majorAxis.lines.length - 1, explicitMinor = minorAxis.lines.length - 1;
  const majorLimit = majorAxis.locked ? explicitMajor : Infinity;
  const minorLimit = minorAxis.locked ? explicitMinor : Infinity;
  let majorCount = explicitMajor + beforeMajor;
  let minorCount = explicitMinor + beforeMinor;
  for (const item of items) {
    if (item.major.start !== undefined) item.major.start += beforeMajor;
    if (item.minor.start !== undefined) {
      item.minor.start += beforeMinor;
      minorCount = Math.max(minorCount, item.minor.start + item.minor.span);
    }
  }

  const occupied = new Map<number, [number, number][]>();
  const conflict = (major: number, minor: number, majors: number, minors: number): number => {
    let next = minor;
    for (let r = major; r < major + majors; r++) {
      for (const [left, right] of occupied.get(r) ?? []) {
        if (left < minor + minors && right > minor) next = Math.max(next, right);
      }
    }
    return next;
  };
  const reserve = (item: typeof items[number], major: number, minor: number): void => {
    item.major = constrain({ start: major, span: item.major.span }, majorLimit);
    item.minor = constrain({ start: minor, span: item.minor.span }, minorLimit);
    major = item.major.start!;
    minor = item.minor.start!;
    for (let r = major; r < major + item.major.span; r++) {
      const line = occupied.get(r);
      const interval: [number, number] = [minor, minor + item.minor.span];
      if (line === undefined) occupied.set(r, [interval]);
      else line.push(interval);
    }
    majorCount = Math.max(majorCount, major + item.major.span);
    minorCount = Math.max(minorCount, minor + item.minor.span);
  };

  for (const item of items) {
    if (item.major.start !== undefined && item.minor.start !== undefined)
      reserve(item, item.major.start, item.minor.start);
  }
  const rowCursors = new Map<number, number>();
  for (const item of items) {
    if (item.major.start === undefined || item.minor.start !== undefined) continue;
    const major = item.major.start;
    let minor = dense ? 0 : rowCursors.get(major) ?? 0;
    while (minor < minorLimit) {
      const next = conflict(major, minor, item.major.span, item.minor.span);
      if (next === minor) break;
      minor = next;
    }
    reserve(item, major, minor);
    rowCursors.set(major, minor + item.minor.span);
  }
  for (const item of items) minorCount = Math.max(minorCount, item.minor.span);

  let major = 0, minor = 0;
  for (const item of items) {
    if (item.major.start !== undefined) continue;
    if (dense) { major = 0; minor = 0; }
    if (item.minor.start !== undefined) {
      if (item.minor.start < minor) major += 1;
      minor = item.minor.start;
      while (major < majorLimit && conflict(major, minor, item.major.span, item.minor.span) !== minor) major++;
    } else {
      while (major < majorLimit) {
        if (minor + item.minor.span > minorCount) {
          major += 1;
          minor = 0;
        }
        if (major >= majorLimit) break;
        const next = conflict(major, minor, item.major.span, item.minor.span);
        if (next === minor) break;
        minor = next;
      }
    }
    reserve(item, major, minor);
  }

  const areas = items.map(({ value, major, minor }): Area<T> => {
    const [row, col] = column ? [minor, major] : [major, minor];
    return { value, row: row.start!, column: col.start!, rows: row.span, columns: col.span };
  });
  const placedRows = placedAxis(rowAxis, column ? minorCount : majorCount, column ? beforeMinor : beforeMajor,
    gridAutoRows, (track) => areas.some((area) => track >= area.row && track < area.row + area.rows));
  const placedCols = placedAxis(colAxis, column ? majorCount : minorCount, column ? beforeMajor : beforeMinor,
    gridAutoColumns, (track) => areas.some((area) => track >= area.column && track < area.column + area.columns));
  return {
    areas, rows: placedRows.tracks, columns: placedCols.tracks,
    rowLines: placedRows.lines, columnLines: placedCols.lines,
    rowNamedAreas: placedRows.namedAreas, columnNamedAreas: placedCols.namedAreas,
    absoluteArea(style) {
      return {
        rows: absoluteLines(style.gridRowStart, style.gridRowEnd, rowAxis.lines,
          column ? beforeMinor : beforeMajor, placedRows.tracks.length),
        columns: absoluteLines(style.gridColumnStart, style.gridColumnEnd, colAxis.lines,
          column ? beforeMajor : beforeMinor, placedCols.tracks.length),
      };
    },
  };
}

export interface GridContribution {
  start: number;
  span: number;
  min: number;
  max: number;
  /** Automatic minimum with no content-based floor for a flexible span. */
  constrainedMin?: number;
}

type Breadth = 'auto' | 'min-content' | 'max-content' | number | { fr: number };
interface SizingTrack {
  min: Breadth;
  max: Breadth;
  base: number;
  preferred: number;
}

function breadth(value: TrackBreadth, basis: number | undefined): Breadth {
  if (typeof value === 'string' || 'fr' in value) return value;
  const length = basis === undefined ? fixedPx(value) : resolveLengthPct(value, basis);
  return length !== undefined && Number.isFinite(length) ? Math.max(0, length) : 'auto';
}

function fr(track: SizingTrack): number {
  return typeof track.max === 'object' ? track.max.fr : 0;
}

/** Grow unfrozen tracks equally, redistributing amounts that hit a limit. */
function distribute(extra: number, tracks: SizingTrack[], limit: (t: SizingTrack) => number): void {
  let active = tracks.filter((t) => t.base < limit(t));
  while (extra > 1e-8 && active.length > 0) {
    const share = extra / active.length;
    let remaining = 0;
    active = active.filter((t) => {
      const growth = Math.min(share, limit(t) - t.base);
      t.base += growth;
      remaining += share - growth;
      return t.base + 1e-8 < limit(t);
    });
    extra = remaining;
  }
}

/** Amount per fraction after a track's base size freezes it. The scale
 *  keeps the sum of large authored flex factors finite. */
function fraction(available: number, tracks: SizingTrack[]): number {
  let flex = tracks.filter((t) => fr(t) > 0);
  let space = available - tracks.filter((t) => fr(t) === 0).reduce((n, t) => n + t.base, 0);
  while (space > 0 && flex.length) {
    let scale = 1;
    for (const track of flex) scale = Math.max(scale, fr(track));
    const units = flex.reduce((n, t) => n + fr(t) / scale, 0);
    const unit = (space / Math.max(1 / scale, units)) / scale;
    const remaining = flex.filter((t) => {
      if (t.base <= unit * fr(t) + 1e-8) return true;
      space -= t.base;
      return false;
    });
    if (remaining.length === flex.length) return unit;
    flex = remaining;
  }
  return 0;
}

type Alignment = ComputedStyle['justifyContent'] | ComputedStyle['justifySelf'];

export function gridOffset(align: Alignment, free: number): number {
  if (align === 'center') return free / 2;
  if (align === 'end' || align === 'flex-end' || align === 'self-end' || align === 'right') return free;
  return 0;
}

export function sizeGridTracks(
  definitions: GridTrack[], contributions: GridContribution[],
  available: number | undefined, gap: number, align: Alignment = 'normal',
): { used: number; interval(start: number, span: number): [position: number, size: number] } {
  const tracks = definitions.map(({ min, max }): SizingTrack => {
    const lower = breadth(min, available);
    const upper = breadth(max, available);
    const base = typeof lower === 'number' ? lower : 0;
    return { min: lower, max: upper, base, preferred: base };
  });
  const limit = (t: SizingTrack) => typeof t.max === 'number' ? Math.max(t.max, t.base) : Infinity;
  const liveBefore = [0];
  for (const track of definitions) liveBefore.push(liveBefore[liveBefore.length - 1] + (track.collapsed ? 0 : 1));
  const live = liveBefore[tracks.length];
  const gapsIn = (start: number, span: number) => Math.max(0, liveBefore[start + span] - liveBefore[start] - 1) * gap;
  const gapTotal = gapsIn(0, tracks.length);
  const sumBases = () => tracks.reduce((n, t) => n + t.base, 0);
  const sorted = [...contributions].sort((a, b) => a.span - b.span);

  // Items of the same span size plan growth independently. Commit the
  // maximum per track after each group so overlap does not favor DOM order.
  for (let i = 0; i < sorted.length;) {
    const span = sorted[i].span;
    let end = i + 1;
    while (end < sorted.length && sorted[end].span === span) end++;
    const group = sorted.slice(i, end);
    const plannedBases = new Map<number, number>();
    for (const item of group) {
      const covered = tracks.slice(item.start, item.start + span).map((t) => ({ ...t }));
      const flexible = covered.some((t) => fr(t) > 0);
      const intrinsic = covered.filter((t) => typeof t.min === 'string' && (!flexible || fr(t) > 0));
      const minimum = intrinsic.some((t) => t.min === 'max-content') ? item.max
        : flexible && span > 1 && intrinsic.every((t) => t.min === 'auto')
          ? item.constrainedMin ?? item.min : item.min;
      // An intrinsic minimum can raise a minmax() track above its maximum.
      // A fixed cap applies to an automatic content-based contribution,
      // while an item's explicit size or minimum is still honored.
      distribute(minimum - gapsIn(item.start, span) - covered.reduce((n, t) => n + t.base, 0), intrinsic,
        (t) => t.min === 'auto' ? Math.max(limit(t), span === 1 ? item.constrainedMin ?? 0 : 0) : Infinity);
      for (const [j, t] of covered.entries()) {
        const index = item.start + j;
        if (t.base > (plannedBases.get(index) ?? tracks[index].base)) plannedBases.set(index, t.base);
      }
    }
    for (const [index, base] of plannedBases) tracks[index].base = base;

    const plannedPreferred = new Map<number, number>();
    for (const item of group) {
      const covered = tracks.slice(item.start, item.start + span);
      if (covered.some((t) => fr(t) > 0)) continue;
      const automatic = covered.filter((t) => typeof t.max === 'string');
      if (!automatic.length) continue;
      const preferred = automatic.every((t) => t.max === 'min-content') ? item.min : item.max;
      const deficit = preferred - gapsIn(item.start, span) - covered.reduce((n, t) => n + Math.max(t.base, t.preferred), 0);
      if (deficit <= 0) continue;
      for (const [j, t] of covered.entries()) {
        if (typeof t.max !== 'string') continue;
        const index = item.start + j;
        const goal = Math.max(t.base, t.preferred) + deficit / automatic.length;
        if (goal > (plannedPreferred.get(index) ?? t.preferred)) plannedPreferred.set(index, goal);
      }
    }
    for (const [index, preferred] of plannedPreferred) tracks[index].preferred = preferred;
    i = end;
  }
  const nonFractional = tracks.filter((t) => typeof t.max !== 'object');
  const goal = (t: SizingTrack) => typeof t.max === 'number' ? limit(t) : Math.max(t.base, t.preferred);
  if (available === undefined) {
    for (const track of nonFractional) track.base = goal(track);
  } else {
    distribute(available - gapTotal - sumBases(), nonFractional, goal);
  }

  let unit = 0;
  if (available !== undefined) {
    unit = fraction(available - gapTotal, tracks);
  } else if (tracks.some((t) => fr(t) > 0)) {
    for (const t of tracks) if (fr(t) > 0) unit = Math.max(unit, t.base / Math.max(1, fr(t)));
    for (const item of sorted) {
      unit = Math.max(unit, fraction(item.max - gapsIn(item.start, item.span),
        tracks.slice(item.start, item.start + item.span)));
    }
  }
  for (const t of tracks) t.base = Math.max(t.base, fr(t) * unit);

  let free = available === undefined ? 0 : available - sumBases() - gapTotal;
  if ((align === 'normal' || align === 'stretch') && free > 0) {
    const auto = tracks.filter((t) => t.max === 'auto');
    if (auto.length) {
      for (const t of auto) t.base += free / auto.length;
      free = 0;
    }
  }
  let extra = 0, offset = gridOffset(align, free);
  if (free > 0 && live > 0) {
    if (align === 'space-between' && live > 1) extra = free / (live - 1);
    if (align === 'space-around') { extra = free / live; offset = extra / 2; }
    if (align === 'space-evenly') { extra = free / (live + 1); offset = extra; }
  }
  const offsets = tracks.map((track, i) => {
    if (!definitions[i].collapsed && liveBefore[i] !== 0) offset += gap + extra;
    const start = offset;
    offset += track.base;
    return start;
  });
  return {
    used: available ?? sumBases() + gapTotal,
    interval(start, span) {
      const last = start + span - 1;
      return [offsets[start], offsets[last] + tracks[last].base - offsets[start]];
    },
  };
}
