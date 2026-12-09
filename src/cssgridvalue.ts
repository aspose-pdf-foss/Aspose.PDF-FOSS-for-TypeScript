/** Computed values for CSS Grid track lists and numeric placement. */
import type { CssValue } from './cssparse.js';
import { type LengthContext, type LengthPct, keywordOf, lengthOf, trimWs } from './cssvalue.js';

type Intrinsic = 'auto' | 'min-content' | 'max-content';
export type TrackMinimum = Intrinsic | LengthPct;
export type TrackBreadth = TrackMinimum | { fr: number };
export interface GridTrack { min: TrackMinimum; max: TrackBreadth }
export type GridLine = 'auto' | { line: number } | { span: number };
export interface GridAutoFlow { column: boolean; dense: boolean }

export const AUTO_TRACK: GridTrack = { min: 'auto', max: 'auto' };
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

export function gridTracks(v: CssValue[], ctx: LengthContext, explicit: boolean): GridTrack[] | undefined {
  if (explicit && keywordOf(v) === 'none') return [];
  const tracks: GridTrack[] = [];
  for (const value of v) {
    if (value.kind === 'whitespace') continue;
    if (explicit && value.kind === 'function' && value.name.toLowerCase() === 'repeat' && 'args' in value) {
      const [count, comma, ...body] = value.args.filter((part) => part.kind !== 'whitespace');
      if (count?.kind !== 'number' || !count.int || count.value < 1 || comma?.kind !== 'comma'
        || body.length === 0 || count.value * body.length + tracks.length > MAX_AUTHORED_TRACKS) return undefined;
      const repeated: GridTrack[] = [];
      for (const part of body) {
        const one = track(part, ctx);
        if (one === undefined) return undefined;
        repeated.push(one);
      }
      for (let i = 0; i < count.value; i++) tracks.push(...repeated);
    } else {
      const one = track(value, ctx);
      if (one === undefined || tracks.length >= MAX_AUTHORED_TRACKS) return undefined;
      tracks.push(one);
    }
  }
  return tracks.length > 0 ? tracks : undefined;
}

export function gridLine(v: CssValue[]): GridLine | undefined {
  const word = keywordOf(v);
  if (word === 'auto') return word;
  const [a, b, extra] = trimWs(v).filter((part) => part.kind !== 'whitespace');
  if (extra !== undefined) return undefined;
  const isSpan = (part: CssValue | undefined) => part?.kind === 'ident' && part.value.toLowerCase() === 'span';
  const n = isSpan(a) ? b : a;
  if (n?.kind !== 'number' || !n.int || !Number.isFinite(n.value) || n.value === 0) return undefined;
  if (b === undefined) return { line: n.value };
  return (isSpan(a) || isSpan(b)) && n.value > 0 ? { span: n.value } : undefined;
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
