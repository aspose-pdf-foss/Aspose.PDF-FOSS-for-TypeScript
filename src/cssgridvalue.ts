/** Computed values for CSS Grid tracks, line names, areas and placement. */
import type { CssValue } from './cssparse.js';
import { type LengthContext, type LengthPct, keywordOf, lengthOf, trimWs } from './cssvalue.js';

type Intrinsic = 'auto' | 'min-content' | 'max-content';
export type TrackMinimum = Intrinsic | LengthPct;
export type TrackBreadth = TrackMinimum | { fr: number };
export interface GridTrack { min: TrackMinimum; max: TrackBreadth; collapsed?: true }
export type GridLine = 'auto' | { line: number; name?: string } | { span: number; name?: string } | { name: string };
export interface GridAutoFlow { column: boolean; dense: boolean }

interface NamedTracks { tracks: GridTrack[]; lines: string[][] }
export interface GridAxisTemplate extends NamedTracks {
  /** tracks and lines already include one repetition. */
  autoRepeat?: NamedTracks & { index: number; mode: 'auto-fill' | 'auto-fit' };
  subgrid?: true;
  subgridRepeat?: { index: number; lines: string[][] };
}
export interface GridTemplateAreas {
  rows: number;
  columns: number;
  areas: Map<string, { row: number; column: number; rowEnd: number; columnEnd: number }>;
}

export const AUTO_TRACK: GridTrack = { min: 'auto', max: 'auto' };
export const EMPTY_AXIS: GridAxisTemplate = { tracks: [], lines: [[]] };
export const EMPTY_AREAS: GridTemplateAreas = { rows: 0, columns: 0, areas: new Map() };
// CSS Grid permits clamping the authored grid to a supported range. Keep
// numeric placement and repeat() expansion within the same explicit range.
export const MAX_AUTHORED_TRACKS = 1000;

function breadth(value: CssValue, ctx: LengthContext): TrackBreadth | undefined {
  const word = keywordOf([value]);
  if (word === 'auto' || word === 'min-content' || word === 'max-content') return word;
  if (value.kind === 'dimension' && value.unit.toLowerCase() === 'fr')
    return value.value >= 0 && Number.isFinite(value.value) ? { fr: value.value } : undefined;
  if ((value.kind === 'dimension' || value.kind === 'percentage') && value.value < 0) return undefined;
  return lengthOf([value], ctx);
}

function track(value: CssValue, ctx: LengthContext): GridTrack | undefined {
  if (value.kind === 'function' && value.name.toLowerCase() === 'minmax' && 'args' in value) {
    const [a, comma, b, extra] = value.args.filter((v) => v.kind !== 'whitespace');
    if (a === undefined || comma?.kind !== 'comma' || b === undefined || extra !== undefined) return undefined;
    const min = breadth(a, ctx), max = breadth(b, ctx);
    if (min === undefined || max === undefined || typeof min === 'object' && 'fr' in min) return undefined;
    return { min, max };
  }
  const size = breadth(value, ctx);
  if (size === undefined) return undefined;
  const min = typeof size === 'object' && 'fr' in size ? 'auto' : size;
  return { min, max: size };
}

function significant(v: CssValue[]): CssValue[] {
  return v.filter((part) => part.kind !== 'whitespace');
}

function customName(v: CssValue): string | undefined {
  if (v.kind !== 'ident') return undefined;
  const word = v.value.toLowerCase();
  return ['inherit', 'initial', 'unset', 'revert', 'revert-layer', 'default', 'span', 'auto'].includes(word)
    ? undefined : v.value;
}

export function isGridNames(v: CssValue | undefined): v is Extract<CssValue, { kind: 'block' }> {
  return v?.kind === 'block' && v.open === '[';
}

function lineNames(value: CssValue): string[] | undefined {
  if (!isGridNames(value)) return undefined;
  const names: string[] = [];
  for (const token of value.contents) {
    if (token.kind === 'whitespace') continue;
    const name = customName(token);
    if (name === undefined || names.length >= MAX_AUTHORED_TRACKS) return undefined;
    names.push(name);
  }
  return names;
}

function repeatParts(value: CssValue): { count: number | 'auto-fill' | 'auto-fit'; body: CssValue[] } | undefined {
  if (value.kind !== 'function' || value.name.toLowerCase() !== 'repeat' || !('args' in value)) return undefined;
  const [count, comma, ...body] = significant(value.args);
  if (count === undefined || comma?.kind !== 'comma' || body.length === 0) return undefined;
  if (count.kind === 'number' && count.int && count.value >= 1 && count.value <= MAX_AUTHORED_TRACKS)
    return { count: count.value, body };
  const mode = keywordOf([count]);
  return mode === 'auto-fill' || mode === 'auto-fit' ? { count: mode, body } : undefined;
}

function subgridTemplate(values: CssValue[]): GridAxisTemplate | undefined {
  const lines: string[][] = [];
  let subgridRepeat: GridAxisTemplate['subgridRepeat'];
  for (const value of values) {
    if (isGridNames(value)) {
      const names = lineNames(value);
      if (names === undefined || lines.length >= MAX_AUTHORED_TRACKS + 1) return undefined;
      lines.push(names);
      continue;
    }
    const repetition = repeatParts(value);
    if (repetition === undefined || repetition.count === 'auto-fit') return undefined;
    if (repetition.body.length > MAX_AUTHORED_TRACKS + 1) return undefined;
    const pattern: string[][] = [];
    for (const group of repetition.body) {
      const names = lineNames(group);
      if (names === undefined) return undefined;
      pattern.push(names);
    }
    if (repetition.count === 'auto-fill') {
      if (subgridRepeat !== undefined) return undefined;
      subgridRepeat = { index: lines.length, lines: pattern };
    } else {
      if (lines.length + repetition.count * pattern.length > MAX_AUTHORED_TRACKS + 1) return undefined;
      for (let i = 0; i < repetition.count; i++) lines.push(...pattern);
    }
  }
  return { tracks: [], lines, subgrid: true, subgridRepeat };
}

export function gridTracks(v: CssValue[], ctx: LengthContext): GridTrack[] | undefined {
  const tracks: GridTrack[] = [];
  for (const value of v) {
    if (value.kind === 'whitespace') continue;
    const one = track(value, ctx);
    if (one === undefined || tracks.length >= MAX_AUTHORED_TRACKS) return undefined;
    tracks.push(one);
  }
  return tracks.length > 0 ? tracks : undefined;
}

function trackList(values: CssValue[], ctx: LengthContext, repeat: boolean): GridAxisTemplate | undefined {
  const tracks: GridTrack[] = [], lines: string[][] = [[]];
  let autoRepeat: GridAxisTemplate['autoRepeat'];
  let previousNames = false;
  const addNames = (names: string[]) => { lines[tracks.length] = lines[tracks.length].concat(names); };
  for (const value of values) {
    if (isGridNames(value)) {
      const names = lineNames(value);
      if (previousNames || names === undefined) return undefined;
      addNames(names);
      previousNames = true;
      continue;
    }
    previousNames = false;
    const repetition = repeat ? repeatParts(value) : undefined;
    if (repetition === undefined) {
      const one = track(value, ctx);
      if (one === undefined || tracks.length >= MAX_AUTHORED_TRACKS) return undefined;
      tracks.push(one);
      lines.push([]);
      continue;
    }
    const body = trackList(repetition.body, ctx, false);
    if (body === undefined) return undefined;
    let count = repetition.count;
    if (typeof count !== 'number') {
      if (autoRepeat !== undefined) return undefined;
      autoRepeat = { index: tracks.length, mode: count, tracks: body.tracks, lines: body.lines };
      count = 1;
    }
    if (tracks.length + count * body.tracks.length > MAX_AUTHORED_TRACKS) return undefined;
    for (let i = 0; i < count; i++) {
      addNames(body.lines[0]);
      tracks.push(...body.tracks);
      lines.push(...body.lines.slice(1));
    }
  }
  if (!tracks.length || autoRepeat !== undefined && tracks.some((track) =>
    typeof track.min !== 'object' && !(typeof track.max === 'object' && !('fr' in track.max)))) return undefined;
  return { tracks, lines, autoRepeat };
}

export function gridTemplate(v: CssValue[], ctx: LengthContext): GridAxisTemplate | undefined {
  if (keywordOf(v) === 'none') return EMPTY_AXIS;
  const values = significant(v);
  if (values[0] !== undefined && keywordOf([values[0]]) === 'subgrid') return subgridTemplate(values.slice(1));
  return trackList(values, ctx, true);
}

export function gridLine(v: CssValue[]): GridLine | undefined {
  if (keywordOf(v) === 'auto') return 'auto';
  let name: string | undefined, number: number | undefined, span = false;
  for (const part of significant(v)) {
    const id = customName(part);
    if (keywordOf([part]) === 'span' && !span) span = true;
    else if (part.kind === 'number' && part.int && Number.isFinite(part.value) && part.value !== 0
      && number === undefined) number = part.value;
    else if (id !== undefined && name === undefined) name = id;
    else return undefined;
  }
  if (number === undefined && name === undefined) return undefined;
  if (span) return number !== undefined && number < 0 ? undefined : { span: number ?? 1, name };
  if (number !== undefined) return { line: number, name };
  return { name: name! };
}

export function gridAreas(v: CssValue[]): GridTemplateAreas | undefined {
  if (keywordOf(v) === 'none') return EMPTY_AREAS;
  const values = significant(v);
  if (!values.length || values.length > MAX_AUTHORED_TRACKS) return undefined;
  const areas = new Map<string, { row: number; column: number; rowEnd: number; columnEnd: number; size: number }>();
  let columns = 0;
  for (const [row, value] of values.entries()) {
    if (value.kind !== 'string') return undefined;
    const cells = /([-_a-zA-Z0-9\u0080-\uFFFF]+)|(\.+)|[\t\n\f\r ]+|([^])/g;
    let column = 0;
    for (const [, name, dots, invalid] of value.value.matchAll(cells)) {
      if (invalid !== undefined) return undefined;
      if (dots === undefined && name === undefined) continue;
      if (++column > MAX_AUTHORED_TRACKS) return undefined;
      if (name === undefined) continue;
      const area = areas.get(name);
      if (area === undefined) {
        areas.set(name, { row, column: column - 1, rowEnd: row + 1, columnEnd: column, size: 1 });
      } else {
        area.column = Math.min(area.column, column - 1);
        area.rowEnd = row + 1;
        area.columnEnd = Math.max(area.columnEnd, column);
        area.size++;
      }
    }
    if (column === 0 || row > 0 && column !== columns) return undefined;
    columns = column;
  }
  for (const area of areas.values()) {
    if ((area.rowEnd - area.row) * (area.columnEnd - area.column) !== area.size) return undefined;
  }
  return { rows: values.length, columns, areas };
}

export function gridAutoFlow(v: CssValue[]): GridAutoFlow | undefined {
  const values = trimWs(v).filter((part) => part.kind !== 'whitespace');
  let axis: 'row' | 'column' | undefined;
  let dense = false;
  for (const part of values) {
    const k = keywordOf([part]);
    if (k === 'dense' && !dense) dense = true;
    else if ((k === 'row' || k === 'column') && axis === undefined) axis = k;
    else return undefined;
  }
  return values.length === 0 ? undefined : { column: axis === 'column', dense };
}
