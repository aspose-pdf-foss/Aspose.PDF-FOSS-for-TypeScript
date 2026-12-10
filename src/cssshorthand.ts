/** Shorthand → longhand expansion.
 *
 *  Invariant: a PURE LEAF over cssvalue.js and cssprop.js. No Document, no
 *  PDF object, no `node:` import. It never throws: a value a shorthand's
 *  grammar rejects is `undefined`, and the caller records it for zch2.7.
 *
 *  Invariant: a shorthand sets EVERY longhand it governs, including the ones
 *  the author did not mention — `border: 1px` resets style and colour. That
 *  is modelled by emitting a synthetic `initial` ident for the unmentioned
 *  ones rather than by a second concept, so the CSS-wide keyword machinery
 *  cssvalue.ts already has does the work and there is one reset rule here
 *  rather than two.
 *
 *  Invariant: a CSS-wide keyword on a shorthand passes straight through to
 *  every longhand. `margin: inherit` means four inheriting sides; handling it
 *  inside each shorthand's own grammar would be four more places to get it
 *  wrong.
 *
 *  Invariant: it is its own module rather than a section of cssprop.ts
 *  because expansion is LOGIC where that table is DATA — and because `font`
 *  alone, with its reorderable prefix, its slash-joined size/line-height pair
 *  and the system keywords it must refuse, is larger than several rows. */

import type { CssValue } from './cssparse.js';
import type { CssToken } from './csstoken.js';
import { trimWs, keywordOf, colorOf, cssWideOf } from './cssvalue.js';
import { FONT_SIZE_KEYWORDS, PROPERTIES, PROPERTY_CHECK_CONTEXT } from './cssprop.js';
import { gridLine, isGridNames } from './cssgridvalue.js';
import { splitRadius, splitPosition, splitBackground } from './cssbackground.js';

const SIDES = ['top', 'right', 'bottom', 'left'] as const;

/** A synthetic value meaning "reset this longhand". */
const INITIAL: CssValue[] = [{ kind: 'ident', value: 'initial' } as CssToken];

export const SHORTHANDS: ReadonlySet<string> = new Set([
  'margin', 'padding', 'inset',
  'border', 'border-top', 'border-right', 'border-bottom', 'border-left',
  'border-width', 'border-style', 'border-color',
  'font', 'background', 'list-style', 'text-decoration',
  'border-radius', 'background-position',
  'page-break-before',
  'page-break-inside',
  'flex', 'flex-flow', 'gap',
  'grid-row', 'grid-column', 'grid-area', 'grid-template', 'place-content', 'place-items', 'place-self',
]);

/** Split a value into whitespace-delimited parts. Commas are KEPT inside a
 *  part, because a font family list is one part with commas in it. */
function parts(v: CssValue[]): CssValue[][] {
  const out: CssValue[][] = [];
  let cur: CssValue[] = [];
  for (const x of v) {
    if ((x as CssToken).kind === 'whitespace') {
      if (cur.length > 0) { out.push(cur); cur = []; }
      continue;
    }
    cur.push(x);
  }
  if (cur.length > 0) out.push(cur);
  return out;
}

/** The 1-to-4-value box rule: 1 → all, 2 → TB/LR, 3 → T/LR/B, 4 → clockwise. */
function boxOf(p: CssValue[][]): [CssValue[], CssValue[], CssValue[], CssValue[]] | undefined {
  const [a, b, c, d] = p;
  if (a === undefined) return undefined;
  if (p.length === 1) return [a, a, a, a];
  if (p.length === 2 && b !== undefined) return [a, b, a, b];
  if (p.length === 3 && b !== undefined && c !== undefined) return [a, b, c, b];
  if (p.length === 4 && b !== undefined && c !== undefined && d !== undefined)
    return [a, b, c, d];
  return undefined;
}

// Shorthands are validated before they reach the cascade. Relative sizes
// are resolved again against the real element when computing the longhand.
function validLonghand(name: string, value: CssValue[]): boolean {
  return PROPERTIES.get(name)?.compute(value, PROPERTY_CHECK_CONTEXT) !== undefined;
}

function slashParts(v: CssValue[]): CssValue[][] {
  const groups: CssValue[][] = [[]];
  for (const token of v) {
    if (token.kind === 'delim' && token.value === '/') groups.push([]);
    else groups[groups.length - 1].push(token);
  }
  return groups;
}

function gridTemplateShorthand(tokens: CssValue[]): [string, CssValue[]][] | undefined {
  const names = GOVERNS['grid-template'];
  if (keywordOf(tokens) === 'none') return names.map((long) => [long, INITIAL]);
  const parts = slashParts(tokens).map((part) => part.filter((token) => token.kind !== 'whitespace'));
  if (parts.length > 2) return undefined;
  const [first, columns] = parts;
  if (!first.some((token) => token.kind === 'string')) {
    if (columns === undefined || !validLonghand(names[0], first) || !validLonghand(names[1], columns))
      return undefined;
    return [[names[0], first], [names[1], columns], [names[2], INITIAL]];
  }
  const rows: CssValue[] = [], areas: CssValue[] = [];
  const addNames = (value: Extract<CssValue, { kind: 'block' }>) => {
    const previous = rows[rows.length - 1];
    if (isGridNames(previous)) rows[rows.length - 1] = { ...previous, contents: previous.contents.concat(value.contents) };
    else rows.push(value);
  };
  for (let i = 0; i < first.length;) {
    const before = first[i];
    if (isGridNames(before)) {
      addNames(before);
      i++;
    }
    const area = first[i++];
    if (area?.kind !== 'string') return undefined;
    areas.push(area);
    const size = first[i];
    if (size === undefined || size.kind === 'string' || isGridNames(size)) {
      rows.push({ kind: 'ident', value: 'auto' });
    } else {
      rows.push(size);
      i++;
    }
    const after = first[i];
    if (isGridNames(after)) {
      addNames(after);
      i++;
    }
  }
  const forbidden = (token: CssValue) => keywordOf([token]) === 'subgrid' || keywordOf([token]) === 'none'
    || token.kind === 'function' && token.name.toLowerCase() === 'repeat';
  if (rows.some(forbidden) || columns?.some(forbidden) || !validLonghand(names[0], rows)
    || columns !== undefined && !validLonghand(names[1], columns) || !validLonghand(names[2], areas))
    return undefined;
  return [[names[0], rows], [names[1], columns ?? INITIAL], [names[2], areas]];
}

function gridPlacementShorthand(name: string, tokens: CssValue[]): [string, CssValue[]][] | undefined {
  const names = GOVERNS[name];
  const values = slashParts(tokens);
  if (values.length > names.length || values.some((value, i) => !validLonghand(names[i], value))) return undefined;
  return names.map((long, i) => {
    const from = values[i] ?? values[i === 3 ? 1 : 0] ?? values[0];
    const line = gridLine(from);
    return [long, values[i] ?? (line !== undefined && line !== 'auto' && !('line' in line) && !('span' in line)
      ? from : INITIAL)];
  });
}

function flex(p: CssValue[][]): [string, CssValue[]][] | undefined {
  const zero: CssValue[] = [{ kind: 'number', value: 0 } as CssToken];
  const one: CssValue[] = [{ kind: 'number', value: 1 } as CssToken];
  const zeroPercent: CssValue[] = [{ kind: 'percentage', value: 0 } as CssToken];
  const k = p.length === 1 ? keywordOf(p[0]) : undefined;
  if (k === 'none' || k === 'auto') {
    const factor = k === 'none' ? zero : one;
    return [['flex-grow', factor], ['flex-shrink', factor], ['flex-basis', INITIAL]];
  }
  const factors: CssValue[][] = [];
  let basis: CssValue[] | undefined;
  for (const [i, part] of p.entries()) {
    if (factors.length < 2 && validLonghand('flex-grow', part)
        && (basis === undefined || factors.length === 0 || i === 2 && p[0] === basis)) {
      factors.push(part);
    } else if (basis === undefined && validLonghand('flex-basis', part)) {
      basis = part;
    } else return undefined;
  }
  return [['flex-grow', factors[0] ?? one], ['flex-shrink', factors[1] ?? one],
    ['flex-basis', basis ?? zeroPercent]];
}

function flexFlow(p: CssValue[][]): [string, CssValue[]][] | undefined {
  let direction: CssValue[] | undefined;
  let wrap: CssValue[] | undefined;
  for (const part of p) {
    if (direction === undefined && validLonghand('flex-direction', part)) direction = part;
    else if (wrap === undefined && validLonghand('flex-wrap', part)) wrap = part;
    else return undefined;
  }
  return [['flex-direction', direction ?? INITIAL], ['flex-wrap', wrap ?? INITIAL]];
}

function box(prefix: string, suffix: string, p: CssValue[][]): [string, CssValue[]][] | undefined {
  const b = boxOf(p);
  if (b === undefined) return undefined;
  return SIDES.map((s, i) => [`${prefix}${s}${suffix}`, b[i] as CssValue[]]);
}

const BORDER_STYLE_WORDS = new Set(['none', 'hidden', 'solid', 'dotted', 'dashed',
  'double', 'groove', 'ridge', 'inset', 'outset']);
const BORDER_WIDTH_WORDS = new Set(['thin', 'medium', 'thick']);

/** Classify the up-to-three components of a `border` value, in any order. */
function borderParts(p: CssValue[][]):
{ width?: CssValue[]; style?: CssValue[]; color?: CssValue[] } | undefined {
  if (p.length === 0 || p.length > 3) return undefined;
  const out: { width?: CssValue[]; style?: CssValue[]; color?: CssValue[] } = {};
  for (const part of p) {
    const k = keywordOf(part);
    if (k !== undefined && BORDER_STYLE_WORDS.has(k)) {
      if (out.style !== undefined) return undefined;
      out.style = part;
      continue;
    }
    if (k !== undefined && BORDER_WIDTH_WORDS.has(k)) {
      if (out.width !== undefined) return undefined;
      out.width = part;
      continue;
    }
    const t = part[0] as CssToken | undefined;
    if (part.length === 1 && t !== undefined
      && (t.kind === 'dimension' || (t.kind === 'number' && t.value === 0))) {
      if (out.width !== undefined) return undefined;
      out.width = part;
      continue;
    }
    if (colorOf(part) !== undefined) {
      if (out.color !== undefined) return undefined;
      out.color = part;
      continue;
    }
    return undefined;                       // a component we cannot classify
  }
  return out;
}

function borderSides(sides: readonly string[], p: CssValue[][]):
[string, CssValue[]][] | undefined {
  const c = borderParts(p);
  if (c === undefined) return undefined;
  const out: [string, CssValue[]][] = [];
  for (const s of sides) {
    out.push([`border-${s}-width`, c.width ?? INITIAL]);
    out.push([`border-${s}-style`, c.style ?? INITIAL]);
    out.push([`border-${s}-color`, c.color ?? INITIAL]);
  }
  return out;
}

const FONT_SYSTEM = new Set(['caption', 'icon', 'menu', 'message-box',
  'small-caption', 'status-bar']);
const FONT_STYLE_WORDS = new Set(['italic', 'oblique']);
const FONT_WEIGHT_WORDS = new Set(['bold', 'bolder', 'lighter']);
const FONT_VARIANT_WORDS = new Set(['small-caps']);

/** `[style || variant || weight] <size>[/<line-height>] <family>`.
 *
 *  Worked at TOKEN level rather than over whitespace-delimited parts, because
 *  `12px/1.5` is one part containing three tokens — measured, not assumed. */
function expandFont(v: CssValue[]): [string, CssValue[]][] | undefined {
  const t = trimWs(v);
  if (t.length === 0) return undefined;

  const lone = keywordOf(v);
  // A system font names a platform face we cannot resolve. Refusing records
  // it for zch2.7; guessing would set a family the author never named.
  if (lone !== undefined && FONT_SYSTEM.has(lone)) return undefined;

  let style: CssValue[] | undefined;
  let weight: CssValue[] | undefined;
  let i = 0;

  // The reorderable prefix. `normal` is legal for style, variant and weight
  // alike and means the initial for all three, so it is consumed and dropped.
  for (; i < t.length; i++) {
    const x = t[i] as CssToken;
    if (x.kind === 'whitespace') continue;
    if (x.kind === 'ident') {
      const k = x.value.toLowerCase();
      if (k === 'normal') continue;
      if (FONT_STYLE_WORDS.has(k)) {
        if (style !== undefined) return undefined;
        style = [x];
        continue;
      }
      if (FONT_WEIGHT_WORDS.has(k)) {
        if (weight !== undefined) return undefined;
        weight = [x];
        continue;
      }
      if (FONT_VARIANT_WORDS.has(k)) continue;   // font-variant is out of scope
      break;                                     // must be the size keyword
    }
    if (x.kind === 'number' && x.value >= 1 && x.value <= 1000) {
      if (weight !== undefined) return undefined;
      weight = [x];
      continue;
    }
    break;                                       // must be the size
  }

  // The size.
  const sizeTok = t[i] as CssToken | undefined;
  if (sizeTok === undefined) return undefined;
  const sizeOk = sizeTok.kind === 'dimension' || sizeTok.kind === 'percentage'
    || (sizeTok.kind === 'ident'
      && Object.prototype.hasOwnProperty.call(FONT_SIZE_KEYWORDS, sizeTok.value.toLowerCase()));
  if (!sizeOk) return undefined;
  const size: CssValue[] = [sizeTok];
  i++;

  // The optional `/ <line-height>`, whose slash may or may not be spaced.
  let lineHeight: CssValue[] | undefined;
  let j = i;
  while (j < t.length && (t[j] as CssToken).kind === 'whitespace') j++;
  const slash = t[j] as CssToken | undefined;
  if (slash !== undefined && slash.kind === 'delim' && slash.value === '/') {
    j++;
    while (j < t.length && (t[j] as CssToken).kind === 'whitespace') j++;
    const lh = t[j] as CssToken | undefined;
    if (lh === undefined) return undefined;
    lineHeight = [lh];
    i = j + 1;
  }

  const family = trimWs(t.slice(i));
  if (family.length === 0) return undefined;

  return [
    ['font-style', style ?? INITIAL],
    ['font-weight', weight ?? INITIAL],
    ['font-size', size],
    ['line-height', lineHeight ?? INITIAL],
    ['font-family', family],
  ];
}

const LIST_POSITION_WORDS = new Set(['inside', 'outside']);

function expandListStyle(p: CssValue[][]): [string, CssValue[]][] | undefined {
  if (p.length === 0 || p.length > 2) return undefined;
  let type: CssValue[] | undefined;
  let position: CssValue[] | undefined;
  for (const part of p) {
    const k = keywordOf(part);
    if (k === undefined) return undefined;
    if (LIST_POSITION_WORDS.has(k)) {
      if (position !== undefined) return undefined;
      position = part;
      continue;
    }
    // `none` is legal for the type AND the image. The image is out of scope,
    // so the type is the only reading that means anything here.
    if (type !== undefined) return undefined;
    type = part;
  }
  return [['list-style-type', type ?? INITIAL], ['list-style-position', position ?? INITIAL]];
}

const DECORATION_LINE_WORDS = new Set(['none', 'underline', 'overline', 'line-through']);
const DECORATION_STYLE_WORDS = new Set(['solid', 'double', 'dotted', 'dashed', 'wavy']);

function expandTextDecoration(p: CssValue[][]): [string, CssValue[]][] | undefined {
  if (p.length === 0) return undefined;
  const line: CssValue[] = [];
  let style: CssValue[] | undefined;
  let color: CssValue[] | undefined;
  for (const part of p) {
    const k = keywordOf(part);
    if (k !== undefined && DECORATION_LINE_WORDS.has(k)) {
      if (line.length > 0) line.push({ kind: 'whitespace' } as CssToken);
      line.push(...part);
      continue;
    }
    if (k !== undefined && DECORATION_STYLE_WORDS.has(k)) {
      if (style !== undefined) return undefined;
      style = part;
      continue;
    }
    if (colorOf(part) !== undefined) {
      if (color !== undefined) return undefined;
      color = part;
      continue;
    }
    return undefined;
  }
  return [
    ['text-decoration-line', line.length > 0 ? line : INITIAL],
    ['text-decoration-style', style ?? INITIAL],
    ['text-decoration-color', color ?? INITIAL],
  ];
}

/** The longhands each shorthand governs.
 *
 *  Two consumers: the CSS-wide-keyword pass-through below, and cssvar.ts,
 *  which emits one pending-substitution entry per governed longhand when a
 *  shorthand's value contains a `var()`. */
export const GOVERNS: Record<string, string[]> = {
  margin: SIDES.map((s) => `margin-${s}`),
  padding: SIDES.map((s) => `padding-${s}`),
  inset: [...SIDES],
  'border-width': SIDES.map((s) => `border-${s}-width`),
  'border-style': SIDES.map((s) => `border-${s}-style`),
  'border-color': SIDES.map((s) => `border-${s}-color`),
  border: SIDES.flatMap((s) =>
    [`border-${s}-width`, `border-${s}-style`, `border-${s}-color`]),
  'border-top': ['border-top-width', 'border-top-style', 'border-top-color'],
  'border-right': ['border-right-width', 'border-right-style', 'border-right-color'],
  'border-bottom': ['border-bottom-width', 'border-bottom-style', 'border-bottom-color'],
  'border-left': ['border-left-width', 'border-left-style', 'border-left-color'],
  font: ['font-style', 'font-weight', 'font-size', 'line-height', 'font-family'],
  background: ['background-color', 'background-image', 'background-position-x',
    'background-position-y', 'background-size', 'background-repeat'],
  'border-radius': ['border-top-left-radius', 'border-top-right-radius',
    'border-bottom-right-radius', 'border-bottom-left-radius'],
  'background-position': ['background-position-x', 'background-position-y'],
  'page-break-before': ['break-before'],
  'page-break-inside': ['break-inside'],
  'list-style': ['list-style-type', 'list-style-position'],
  'text-decoration': ['text-decoration-line', 'text-decoration-style',
    'text-decoration-color'],
  flex: ['flex-grow', 'flex-shrink', 'flex-basis'],
  'flex-flow': ['flex-direction', 'flex-wrap'],
  gap: ['row-gap', 'column-gap'],
  'grid-row': ['grid-row-start', 'grid-row-end'],
  'grid-column': ['grid-column-start', 'grid-column-end'],
  'grid-area': ['grid-row-start', 'grid-column-start', 'grid-row-end', 'grid-column-end'],
  'grid-template': ['grid-template-rows', 'grid-template-columns', 'grid-template-areas'],
  'place-content': ['align-content', 'justify-content'],
  'place-items': ['align-items', 'justify-items'],
  'place-self': ['align-self', 'justify-self'],
};

export function expandShorthand(
  name: string, v: CssValue[],
): [string, CssValue[]][] | undefined {
  const n = name.toLowerCase();
  if (!SHORTHANDS.has(n)) return undefined;

  // A CSS-wide keyword goes to every longhand this shorthand governs, before
  // the shorthand's own grammar is consulted at all.
  if (cssWideOf(v) !== undefined) {
    const value = trimWs(v);
    return (GOVERNS[n] as string[]).map((k) => [k, value]);
  }

  const p = parts(trimWs(v));
  if (p.length === 0) return undefined;

  switch (n) {
    case 'page-break-before': {
      const value = keywordOf(v);
      if (value !== 'always' && value !== 'auto') return undefined;
      return [['break-before', [{ kind: 'ident', value: value === 'always' ? 'page' : 'auto' }]]];
    }
    case 'page-break-inside': {
      const value = keywordOf(v);
      return value === 'avoid' || value === 'auto' ? [['break-inside', [{ kind: 'ident', value }]]] : undefined;
    }
    case 'grid-row':
    case 'grid-column':
    case 'grid-area': return gridPlacementShorthand(n, v);
    case 'grid-template': return gridTemplateShorthand(v);
    case 'place-content':
    case 'place-items':
    case 'place-self': {
      const [first, second = first] = p;
      const [align, justify] = GOVERNS[n];
      return p.length <= 2 && validLonghand(align, first) && validLonghand(justify, second)
        ? [[align, first], [justify, second]] : undefined;
    }
    case 'flex': return flex(p);
    case 'flex-flow': return flexFlow(p);
    case 'gap': {
      const [row, column = row] = p;
      return p.length <= 2 && validLonghand('row-gap', row) && validLonghand('column-gap', column)
        ? [['row-gap', row], ['column-gap', column]] : undefined;
    }
    case 'margin': return box('margin-', '', p);
    case 'padding': return box('padding-', '', p);
    case 'inset': {
      const expanded = box('', '', p);
      return expanded?.every(([name, value]) => validLonghand(name, value)) ? expanded : undefined;
    }
    case 'border-width': return box('border-', '-width', p);
    case 'border-style': return box('border-', '-style', p);
    case 'border-color': return box('border-', '-color', p);
    case 'border': return borderSides(SIDES, p);
    case 'border-top': return borderSides(['top'], p);
    case 'border-right': return borderSides(['right'], p);
    case 'border-bottom': return borderSides(['bottom'], p);
    case 'border-left': return borderSides(['left'], p);
    case 'font': return expandFont(v);
    // (v9j3.4) One layer — colour, image, position / size and repeat — is in
    // scope. What is still refused is refused WHOLE (a second layer, `fixed`,
    // a box keyword) rather than reduced to its colour: taking the red out of
    // a two-layer value renders a flat panel where the author wrote pictures.
    case 'background': {
      const m = splitBackground(trimWs(v));
      return m === undefined ? undefined : Object.entries(m) as [string, CssValue[]][];
    }
    case 'border-radius': {
      const r = splitRadius(p);
      return r === undefined ? undefined
        : (['top-left', 'top-right', 'bottom-right', 'bottom-left'] as const).map((k, i) => [`border-${k}-radius`, r[i]]);
    }
    case 'background-position': {
      const xy = splitPosition(p);
      return xy === undefined ? undefined : [['background-position-x', xy[0]], ['background-position-y', xy[1]]];
    }
    case 'list-style': return expandListStyle(p);
    case 'text-decoration': return expandTextDecoration(p);
    default: return undefined;
  }
}
