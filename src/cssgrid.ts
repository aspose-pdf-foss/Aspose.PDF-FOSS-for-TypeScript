/** Place CSS Grid items and resolve tracks in CSS pixels. */
import type { ComputedStyle } from './cssprop.js';
import { MAX_AUTHORED_TRACKS, type GridLine, type GridTrack, type TrackBreadth } from './cssgridvalue.js';
import { fixedPx, resolveLengthPct } from './cssvalue.js';

type LineRange = { start?: number; span: number };
type Area<T> = { value: T; row: number; column: number; rows: number; columns: number };

function range(a: GridLine, b: GridLine, count: number): LineRange {
  const index = (edge: GridLine): number | undefined => {
    if (edge === 'auto' || !('line' in edge)) return undefined;
    const n = Math.max(-MAX_AUTHORED_TRACKS, Math.min(MAX_AUTHORED_TRACKS, edge.line));
    return n > 0 ? n - 1 : count + 1 + n;
  };
  const start = index(a), end = index(b);
  if (start !== undefined && end !== undefined)
    return { start: Math.min(start, end), span: Math.max(1, Math.abs(end - start)) };
  const span = a !== 'auto' && 'span' in a ? a.span : b !== 'auto' && 'span' in b ? b.span : 1;
  const bounded = Math.min(MAX_AUTHORED_TRACKS, span);
  return { start: start ?? (end === undefined ? undefined : end - bounded), span: bounded };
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

/** CSS Grid §8.5, with the axes transposed for column flow. */
export function placeGrid<T>(
  input: T[], container: ComputedStyle, itemStyle: (value: T) => ComputedStyle,
): { areas: Area<T>[]; rows: GridTrack[]; columns: GridTrack[] } {
  const { gridTemplateRows, gridTemplateColumns, gridAutoFlow: { column, dense } } = container;
  const items = input.map((value) => ({ value, style: itemStyle(value) }))
    .sort((a, b) => a.style.order - b.style.order)
    .map(({ value, style }) => {
      const row = range(style.gridRowStart, style.gridRowEnd, gridTemplateRows.length);
      const col = range(style.gridColumnStart, style.gridColumnEnd, gridTemplateColumns.length);
      return { value, major: column ? col : row, minor: column ? row : col };
    });
  const beforeMajor = leadingImplicit(items.map((it) => it.major));
  const beforeMinor = leadingImplicit(items.map((it) => it.minor));
  const explicitMajor = column ? gridTemplateColumns.length : gridTemplateRows.length;
  const explicitMinor = column ? gridTemplateRows.length : gridTemplateColumns.length;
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
    item.major.start = major;
    item.minor.start = minor;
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
    while (true) {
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
      while (conflict(major, minor, item.major.span, item.minor.span) !== minor) major++;
    } else {
      while (true) {
        if (minor + item.minor.span > minorCount) {
          major += 1;
          minor = 0;
        }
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
  const rows = tracksFor(column ? minorCount : majorCount, column ? beforeMinor : beforeMajor,
    gridTemplateRows, container.gridAutoRows);
  const columns = tracksFor(column ? majorCount : minorCount, column ? beforeMajor : beforeMinor,
    gridTemplateColumns, container.gridAutoColumns);
  return { areas, rows, columns };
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
  const gapTotal = Math.max(0, tracks.length - 1) * gap;
  const sumBases = () => tracks.reduce((n, t) => n + t.base, 0);
  const sorted = [...contributions].sort((a, b) => a.span - b.span);

  // Items of the same span size plan growth independently. Commit the
  // maximum per track after each group so overlap does not favor DOM order.
  for (let i = 0; i < sorted.length;) {
    const span = sorted[i].span;
    let end = i + 1;
    while (end < sorted.length && sorted[end].span === span) end++;
    const group = sorted.slice(i, end);
    const gapSize = (span - 1) * gap;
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
      distribute(minimum - gapSize - covered.reduce((n, t) => n + t.base, 0), intrinsic,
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
      const deficit = preferred - gapSize - covered.reduce((n, t) => n + Math.max(t.base, t.preferred), 0);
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
      unit = Math.max(unit, fraction(item.max - (item.span - 1) * gap,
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
  if (free > 0 && tracks.length > 0) {
    if (align === 'space-between' && tracks.length > 1) extra = free / (tracks.length - 1);
    if (align === 'space-around') { extra = free / tracks.length; offset = extra / 2; }
    if (align === 'space-evenly') { extra = free / (tracks.length + 1); offset = extra; }
  }
  const offsets = tracks.map((track) => {
    const start = offset;
    offset += track.base + gap + extra;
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
