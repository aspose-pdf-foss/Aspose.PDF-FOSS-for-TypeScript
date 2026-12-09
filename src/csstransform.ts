/** Computed CSS 2D transforms. Lengths stay in CSS pixels until placement. */
import type { CssValue } from './cssparse.js';
import { computeBgPosition, splitPosition } from './cssbackground.js';
import { fixedPx, keywordOf, lengthOf, numberOf, type LengthContext, type LengthPct } from './cssvalue.js';
import type { Matrix } from './text.js';

type Pair = [LengthPct, LengthPct];
export type CssTransform = { matrix: Matrix } | { translation: Pair };
export const CENTER_ORIGIN: Pair = [{ px: 0, pct: 50 }, { px: 0, pct: 50 }];
const ZERO: LengthPct = { px: 0, pct: 0 };

function argumentsOf(values: CssValue[]): CssValue[][] {
  const out: CssValue[][] = [[]];
  for (const token of values) {
    if (token.kind === 'comma') out.push([]);
    else out[out.length - 1].push(token);
  }
  return out;
}

function angleOf(values: CssValue[]): number | undefined {
  const [v, rest] = values.filter((x) => x.kind !== 'whitespace');
  if (rest !== undefined) return undefined;
  if (v?.kind === 'number' && v.value === 0) return 0;
  if (v?.kind !== 'dimension' || !Number.isFinite(v.value)) return undefined;
  switch (v.unit.toLowerCase()) {
    case 'deg': return (v.value % 360) * Math.PI / 180;
    case 'rad': return v.value % (2 * Math.PI);
    case 'grad': return (v.value % 400) * Math.PI / 200;
    case 'turn': return (v.value % 1) * 2 * Math.PI;
    default: return undefined;
  }
}

function one(name: string, args: CssValue[][], ctx: LengthContext): CssTransform | undefined {
  const [a, b] = args;
  if (name === 'matrix') {
    if (args.length !== 6) return undefined;
    const numbers = args.map((part) => numberOf(part, ctx));
    if (!numbers.every(Number.isFinite)) return undefined;
    return { matrix: numbers as Matrix };
  }
  if (args.length > 2 || (b !== undefined && !['translate', 'scale', 'skew'].includes(name))) return undefined;
  switch (name) {
    case 'translate':
    case 'translatex':
    case 'translatey': {
      const first = lengthOf(a, ctx), second = b === undefined ? ZERO : lengthOf(b, ctx);
      if (first === undefined || second === undefined) return undefined;
      return { translation: name === 'translatey' ? [ZERO, first] : [first, second] };
    }
    case 'scale':
    case 'scalex':
    case 'scaley': {
      const first = numberOf(a, ctx), second = b === undefined ? first : numberOf(b, ctx);
      if (first === undefined || second === undefined || !Number.isFinite(first) || !Number.isFinite(second))
        return undefined;
      return { matrix: [name === 'scaley' ? 1 : first, 0, 0, name === 'scalex' ? 1 : second, 0, 0] };
    }
    case 'rotate': {
      const angle = angleOf(a);
      if (angle === undefined) return undefined;
      const c = Math.cos(angle), s = Math.sin(angle);
      return { matrix: [c, s, -s, c, 0, 0] };
    }
    case 'skew':
    case 'skewx':
    case 'skewy': {
      const first = angleOf(a), second = b === undefined ? 0 : angleOf(b);
      if (first === undefined || second === undefined) return undefined;
      return { matrix: [1, Math.tan(name === 'skewy' ? first : second),
        Math.tan(name === 'skewy' ? 0 : first), 1, 0, 0] };
    }
    default: return undefined;
  }
}

export function computeTransform(values: CssValue[], ctx: LengthContext): CssTransform[] | undefined {
  if (keywordOf(values) === 'none') return [];
  const list: CssTransform[] = [];
  for (const value of values) {
    if (value.kind === 'whitespace') continue;
    if (value.kind !== 'function' || !('args' in value)) return undefined;
    const result = one(value.name.toLowerCase(), argumentsOf(value.args), ctx);
    if (result === undefined) return undefined;
    list.push(result);
  }
  return list.length ? list : undefined;
}

export function computeTransformOrigin(values: CssValue[], ctx: LengthContext): Pair | undefined {
  const parts = values.filter((v) => v.kind !== 'whitespace').map((v) => [v]);
  // The three-value grammar uses a length for Z. The 2D subset accepts zero.
  if (parts.length === 3) {
    const z = lengthOf(parts.pop()!, ctx);
    if (z === undefined || fixedPx(z) !== 0) return undefined;
  }
  if (parts.length < 1 || parts.length > 2) return undefined;
  const axes = splitPosition(parts);
  if (axes === undefined) return undefined;
  const x = computeBgPosition('x', axes[0], ctx), y = computeBgPosition('y', axes[1], ctx);
  return x === undefined || y === undefined ? undefined : [x, y];
}
