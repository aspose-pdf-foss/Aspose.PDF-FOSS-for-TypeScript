/** The CSS property table: which properties we compute, whether each
 *  inherits, what its initial value is, and how its declared value becomes a
 *  computed one.
 *
 *  Invariant: a PURE LEAF over cssvalue.js and the two parser modules' TYPES.
 *  No Document, no PDF object, no `node:` import.
 *
 *  Invariant: the set is bounded by the layout capabilities we consume.
 *  A property outside it is recorded as `unknown-property`.
 *
 *  Invariant: `compute` returns `undefined` for a value it cannot read, and
 *  NEVER throws. An empty value is one of those: cssparse.ts reports `color:`
 *  as a valid declaration whose value is `[]`, so every helper below rejects
 *  a zero-length value before doing anything else. */

import type { CssValue } from './cssparse.js';
import type { CssToken } from './csstoken.js';
import type { HtmlElement } from './htmldom.js';
import {
  trimWs, keywordOf, numberOf, lengthOf, absoluteLengthOf, colorOf,
  resolveLengthPct,
} from './cssvalue.js';
import type { Color, LengthPct } from './cssvalue.js';
import {
  computeRadius, computeBgImage, computeBgSize, computeBgRepeat, computeBgPosition,
  type RadiusValue, type BgImageValue, type BgSizeValue, type BgRepeatValue,
} from './cssbackground.js';
import {
  AUTO_TRACK, EMPTY_AREAS, EMPTY_AXIS, gridAreas, gridAutoFlow, gridLine, gridTemplate, gridTracks,
  type GridAutoFlow, type GridAxisTemplate, type GridLine, type GridTemplateAreas, type GridTrack,
} from './cssgridvalue.js';
import { CENTER_ORIGIN, computeTransform, computeTransformOrigin, type CssTransform } from './csstransform.js';

export type LineHeight = 'normal' | { number: number } | { px: number };
export type Auto<T> = T | 'auto';
export type DecorationLine = 'underline' | 'overline' | 'line-through';
type FlexPosition = 'start' | 'end' | 'flex-start' | 'flex-end' | 'center';
type FlexAlignment = FlexPosition | 'normal' | 'stretch';
export type BaselineAlignment = 'baseline' | 'last baseline';
type FlexDistribution = FlexAlignment | 'space-between' | 'space-around' | 'space-evenly';

export type BorderStyle = 'none' | 'hidden' | 'solid' | 'dotted' | 'dashed'
  | 'double' | 'groove' | 'ridge' | 'inset' | 'outset';

export interface ComputedStyle {
  fontFamily: string[];
  fontSize: number;
  fontStyle: 'normal' | 'italic' | 'oblique';
  fontWeight: number;
  lineHeight: LineHeight;
  color: Color;
  backgroundColor: Color;
  textAlign: 'start' | 'end' | 'left' | 'right' | 'center' | 'justify';
  textDecorationLine: DecorationLine[];
  textDecorationColor: Color;
  textDecorationStyle: 'solid' | 'double' | 'dotted' | 'dashed' | 'wavy';
  textIndent: LengthPct;
  whiteSpace: 'normal' | 'pre' | 'nowrap' | 'pre-wrap' | 'pre-line';
  verticalAlign: 'baseline' | 'sub' | 'super' | 'top' | 'middle' | 'bottom'
    | 'text-top' | 'text-bottom';
  display: 'inline' | 'block' | 'inline-block' | 'list-item' | 'none' | 'flex' | 'inline-flex' | 'grid' | 'inline-grid'
    | 'table' | 'table-row-group' | 'table-header-group' | 'table-footer-group'
    | 'table-row' | 'table-cell' | 'table-caption';
  float: 'none' | 'left' | 'right';
  clear: 'none' | 'left' | 'right' | 'both';
  breakBefore: 'auto' | 'page';
  breakInside: 'auto' | 'avoid' | 'avoid-page' | 'avoid-column';
  orphans: number;
  widows: number;
  width: Auto<LengthPct>;
  height: Auto<LengthPct>;
  minWidth: Auto<LengthPct>;
  minHeight: Auto<LengthPct>;
  maxWidth: LengthPct | 'none';
  maxHeight: LengthPct | 'none';
  flexDirection: 'row' | 'row-reverse' | 'column' | 'column-reverse';
  flexWrap: 'nowrap' | 'wrap' | 'wrap-reverse';
  flexGrow: number;
  flexShrink: number;
  flexBasis: Auto<LengthPct> | 'content' | '0%';
  order: number;
  justifyContent: FlexDistribution | 'left' | 'right';
  alignItems: FlexAlignment | BaselineAlignment;
  alignSelf: FlexAlignment | BaselineAlignment | 'auto' | 'self-start' | 'self-end';
  alignContent: FlexDistribution;
  rowGap: LengthPct | 'normal';
  columnGap: LengthPct | 'normal';
  gridTemplateRows: GridAxisTemplate;
  gridTemplateColumns: GridAxisTemplate;
  gridTemplateAreas: GridTemplateAreas;
  gridAutoRows: GridTrack[];
  gridAutoColumns: GridTrack[];
  gridAutoFlow: GridAutoFlow;
  gridRowStart: GridLine;
  gridRowEnd: GridLine;
  gridColumnStart: GridLine;
  gridColumnEnd: GridLine;
  justifyItems: FlexAlignment | 'left' | 'right';
  justifySelf: ComputedStyle['justifyItems'] | 'auto' | 'self-start' | 'self-end';
  transform: CssTransform[];
  transformOrigin: [LengthPct, LengthPct];
  position: 'static' | 'relative' | 'absolute' | 'fixed' | 'sticky';
  zIndex: number | 'auto';
  top: Auto<LengthPct>;
  right: Auto<LengthPct>;
  bottom: Auto<LengthPct>;
  left: Auto<LengthPct>;
  marginTop: Auto<LengthPct>;
  marginTopAuthored?: true;
  marginRight: Auto<LengthPct>;
  marginBottom: Auto<LengthPct>;
  marginBottomAuthored?: true;
  marginLeft: Auto<LengthPct>;
  paddingTop: LengthPct;
  paddingRight: LengthPct;
  paddingBottom: LengthPct;
  paddingLeft: LengthPct;
  borderTopWidth: number;
  borderRightWidth: number;
  borderBottomWidth: number;
  borderLeftWidth: number;
  borderTopStyle: BorderStyle;
  borderRightStyle: BorderStyle;
  borderBottomStyle: BorderStyle;
  borderLeftStyle: BorderStyle;
  borderTopColor: Color;
  borderRightColor: Color;
  borderBottomColor: Color;
  borderLeftColor: Color;
  listStyleType: string;
  listStylePosition: 'outside' | 'inside';
  borderCollapse: 'separate' | 'collapse';
  borderSpacing: number;
  /** (v9j3.4) Corner radii, [horizontal, vertical], px or %. */
  borderTopLeftRadius: RadiusValue;
  borderTopRightRadius: RadiusValue;
  borderBottomRightRadius: RadiusValue;
  borderBottomLeftRadius: RadiusValue;
  /** (v9j3.4) One background layer. */
  backgroundImage: BgImageValue;
  backgroundSize: BgSizeValue;
  backgroundRepeat: BgRepeatValue;
  backgroundPositionX: LengthPct;
  backgroundPositionY: LengthPct;
}

/** What relative values resolve against, for ONE element.
 *
 *  `fontSize` is that element's own computed font-size and `parentFontSize`
 *  is its parent's. Both are present because `font-size` is the one property
 *  whose `em` resolves against the parent while every other property's
 *  resolves against the element — see csscompute.ts, the only caller that
 *  makes the distinction. */
export interface PropContext {
  fontSize: number;
  parentFontSize: number;
  rootFontSize: number;
  parentWeight: number;
  /** The element's ALREADY-computed `color`, for `currentColor`. This is why
   *  `color` is computed before every property that can name it. */
  color: Color;
}

export interface PropDef {
  key: keyof ComputedStyle;
  inherited: boolean;
  initial: unknown;
  compute(v: CssValue[], ctx: PropContext): unknown;
  validate?(v: CssValue[]): boolean;
}

export interface UnsupportedDeclaration {
  /** null for a sheet-level construct — an at-rule belongs to no element. */
  el: HtmlElement | null;
  /** A property name, or '@import'/'@media' naming itself. */
  property: string;
  /** The source text, so a caller can report what it could not render. */
  value: string;
  /** `undefined-var` names a var() referencing a custom property nothing
   *  defines. `var-cycle` is a reference cycle among custom properties, OR an
   *  expansion that exceeded cssvar.ts's budget — a caller's action is the
   *  same for both, and a third reason for input no real document produces
   *  would be noise. */
  reason: 'unknown-property' | 'unparsable-value' | 'unsupported-at-rule'
        | 'unsupported-media-feature' | 'undefined-var' | 'var-cycle';
}

/** The initial value of every length-percentage property here.
 *
 *  A named constant rather than nine object literals, and TYPED rather than
 *  left to `PropDef.initial`'s `unknown` — which is what let nine of them go
 *  on saying `{ px: 0 }` after LengthPct gained its `pct` field, with the
 *  compiler silent and every box in every document coming out NaN wide. */
const ZERO_LENGTH: LengthPct = { px: 0, pct: 0 };

const BLACK: Color = { rgb: [0, 0, 0], a: 1 };
const TRANSPARENT: Color = { rgb: [0, 0, 0], a: 0 };

// Relative sizes are resolved a second time against the real element.
export const PROPERTY_CHECK_CONTEXT: PropContext = {
  fontSize: 16, parentFontSize: 16, rootFontSize: 16, parentWeight: 400, color: BLACK,
};

/** The seven absolute font-size keywords, medium anchored at 16px. */
export const FONT_SIZE_KEYWORDS: Readonly<Record<string, number>> = {
  'xx-small': 9, 'x-small': 10, small: 13, medium: 16,
  large: 18, 'x-large': 24, 'xx-large': 32,
};

/** The ratio `smaller`/`larger` scale by. The spec suggests roughly 1.2 and
 *  does not pin it, which is why the oracle excludes both keywords. */
const FONT_SCALE = 1.2;

// ---- helper factories ------------------------------------------------------
// Each returns a `compute`, so a shared grammar is defined once.

/** One of a fixed set of keywords. */
function kw<T extends string>(...allowed: T[]): PropDef['compute'] {
  const set = new Set<string>(allowed);
  return (v) => {
    const k = keywordOf(v);
    return k !== undefined && set.has(k) ? k : undefined;
  };
}

/** A length or percentage. */
function len(): PropDef['compute'] {
  return (v, c) => lengthOf(v, { fontSize: c.fontSize, rootFontSize: c.rootFontSize });
}

/** A length or percentage, or the keyword `auto`. */
function lenAuto(): PropDef['compute'] {
  return (v, c) => {
    if (keywordOf(v) === 'auto') return 'auto';
    return lengthOf(v, { fontSize: c.fontSize, rootFontSize: c.rootFontSize });
  };
}

/** A length with no percentage form. */
function absLen(): PropDef['compute'] {
  return (v, c) =>
    absoluteLengthOf(v, { fontSize: c.fontSize, rootFontSize: c.rootFontSize });
}

/** A colour, with `currentColor` resolved against the context. */
function col(): PropDef['compute'] {
  return (v, c) => {
    const x = colorOf(v);
    return x === 'currentcolor' ? c.color : x;
  };
}

/** The three border-width keywords, or a length. */
function borderWidth(): PropDef['compute'] {
  const KEYWORDS: Record<string, number> = { thin: 1, medium: 3, thick: 5 };
  return (v, c) => {
    const k = keywordOf(v);
    if (k !== undefined) return KEYWORDS[k];
    return absoluteLengthOf(v, { fontSize: c.fontSize, rootFontSize: c.rootFontSize });
  };
}

const BORDER_STYLES: BorderStyle[] = ['none', 'hidden', 'solid', 'dotted',
  'dashed', 'double', 'groove', 'ridge', 'inset', 'outset'];

/** The length context a compute hands cssbackground.ts. */
const lc = (c: PropContext) => ({ fontSize: c.fontSize, rootFontSize: c.rootFontSize });

function nonnegativeLength(...keywords: string[]): PropDef['compute'] {
  return (v, c) => {
    const word = keywordOf(v);
    if (word !== undefined) return keywords.includes(word) ? word : undefined;
    const value = lengthOf(v, lc(c));
    if (value === undefined || trimWs(v)[0]?.kind === 'function') return value;
    return resolveLengthPct(value, 100) >= 0 ? value : undefined;
  };
}

const nonnegativeNumber: PropDef['compute'] = (v, c) => {
  const value = numberOf(v, lc(c));
  return value !== undefined && Number.isFinite(value) && value >= 0 ? value : undefined;
};

const flexBasisLength = nonnegativeLength('auto', 'content');
const computeFlexBasis: PropDef['compute'] = (v, c) => {
  const first = trimWs(v)[0];
  const value = flexBasisLength(v, c);
  // An indefinite main size resolves even a zero percentage to content.
  return value !== undefined && first?.kind === 'percentage' && first.value === 0 ? '0%' : value;
};

const gapLength = nonnegativeLength();
const computeGap: PropDef['compute'] = (v, c) =>
  keywordOf(v) === 'normal' ? 'normal' : gapLength(v, c);

const FLEX_ALIGNMENTS = ['normal', 'stretch', 'start', 'end', 'flex-start', 'flex-end', 'center'] as const;
const FLEX_DISTRIBUTIONS = [...FLEX_ALIGNMENTS, 'space-between', 'space-around', 'space-evenly'] as const;

function flexAlignment(...extra: string[]): PropDef['compute'] {
  const simple = kw(...FLEX_ALIGNMENTS, 'baseline', ...extra);
  return (v, c) => {
    const [position, baseline, invalid] = v.filter(token => (token as CssToken).kind !== 'whitespace');
    if (position && baseline && !invalid && keywordOf([baseline]) === 'baseline') {
      const side = keywordOf([position]);
      if (side === 'first') return 'baseline';
      if (side === 'last') return 'last baseline';
    }
    return simple(v, c);
  };
}

// ---- the per-property computes that are not a plain factory ----------------

const computeFontSize: PropDef['compute'] = (v, c) => {
  const k = keywordOf(v);
  if (k !== undefined) {
    const abs = FONT_SIZE_KEYWORDS[k];
    if (abs !== undefined) return abs;
    if (k === 'larger') return c.parentFontSize * FONT_SCALE;
    if (k === 'smaller') return c.parentFontSize / FONT_SCALE;
    return undefined;
  }
  // BOTH relative forms resolve against the PARENT here, and this is the one
  // property where that is true. `em` elsewhere resolves against the element's
  // own size; getting this row wrong compounds down the tree, so a nested
  // document ends up off by a factor rather than by a pixel.
  const l = lengthOf(v, { fontSize: c.parentFontSize, rootFontSize: c.rootFontSize });
  if (l === undefined) return undefined;
  const px = resolveLengthPct(l, c.parentFontSize);
  return px >= 0 ? px : undefined;
};

const computeFontWeight: PropDef['compute'] = (v, c) => {
  const n = numberOf(v, { fontSize: c.fontSize, rootFontSize: c.rootFontSize });
  if (n !== undefined) return n >= 1 && n <= 1000 ? n : undefined;
  const k = keywordOf(v);
  if (k === 'normal') return 400;
  if (k === 'bold') return 700;
  // Relative to the PARENT's computed weight, via CSS Fonts 4's table
  // collapsed to its two useful steps for the weights documents actually use.
  if (k === 'bolder') return c.parentWeight < 350 ? 400 : c.parentWeight < 550 ? 700 : 900;
  if (k === 'lighter') return c.parentWeight < 550 ? 100 : c.parentWeight < 750 ? 400 : 700;
  return undefined;
};

/** A comma-separated family list. A quoted family keeps its spaces; an
 *  unquoted one may be several idents (`Times New Roman`) and is rejoined
 *  with single spaces. Case is KEPT: a family name is matched by
 *  fontmatch.ts, which has its own folding rule. */
const computeFontFamily: PropDef['compute'] = (v) => {
  const t = trimWs(v);
  if (t.length === 0) return undefined;
  const out: string[] = [];
  let part: string[] = [];
  const flush = (): boolean => {
    if (part.length === 0) return false;
    out.push(part.join(' '));
    part = [];
    return true;
  };
  for (const x of t) {
    const tok = x as CssToken;
    if (tok.kind === 'whitespace') continue;
    if (tok.kind === 'comma') { if (!flush()) return undefined; continue; }
    if (tok.kind === 'string') { part.push(tok.value); continue; }
    if (tok.kind === 'ident') { part.push(tok.value); continue; }
    return undefined;
  }
  if (!flush()) return undefined;
  return out;
};

/** A NUMBER stays a number and a PERCENTAGE becomes px. They are different
 *  values, not two spellings: a number inherits as a number so every
 *  descendant multiplies by its own size, while a percentage inherits as the
 *  px it already computed to. A single-font-size document cannot tell them
 *  apart, which is why the fixture for this nests a heading. */
const computeLineHeight: PropDef['compute'] = (v, c) => {
  if (keywordOf(v) === 'normal') return 'normal';
  const n = numberOf(v, { fontSize: c.fontSize, rootFontSize: c.rootFontSize });
  if (n !== undefined) return n >= 0 ? { number: n } : undefined;
  const l = lengthOf(v, { fontSize: c.fontSize, rootFontSize: c.rootFontSize });
  if (l === undefined) return undefined;
  return { px: resolveLengthPct(l, c.fontSize) };
};

/** A SET of lines in any order, or `none` as the empty set. A repeat is a
 *  syntax error rather than a silently deduplicated value. */
const computeDecorationLine: PropDef['compute'] = (v) => {
  const t = trimWs(v);
  if (t.length === 0) return undefined;
  if (keywordOf(v) === 'none') return [];
  const order: DecorationLine[] = ['underline', 'overline', 'line-through'];
  const seen = new Set<string>();
  for (const x of t) {
    const tok = x as CssToken;
    if (tok.kind === 'whitespace') continue;
    if (tok.kind !== 'ident') return undefined;
    const k = tok.value.toLowerCase();
    if (!order.includes(k as DecorationLine) || seen.has(k)) return undefined;
    seen.add(k);
  }
  if (seen.size === 0) return undefined;
  return order.filter((o) => seen.has(o));
};

/** `list-style-type` takes a long open-ended keyword list plus a string
 *  counter, so it is stored as the raw lowercased keyword and validated
 *  against the small set zch2.4 can actually draw. */
const LIST_TYPES = ['disc', 'circle', 'square', 'decimal', 'decimal-leading-zero',
  'lower-alpha', 'upper-alpha', 'lower-roman', 'upper-roman', 'none'];

// ---- the table -------------------------------------------------------------

function def(
  key: keyof ComputedStyle, inherited: boolean, initial: unknown,
  compute: PropDef['compute'],
): PropDef {
  return { key, inherited, initial, compute };
}

function gridDef(key: keyof ComputedStyle, initial: unknown, compute: PropDef['compute']): PropDef {
  return { ...def(key, false, initial, compute), validate: (v) => compute(v, PROPERTY_CHECK_CONTEXT) !== undefined };
}

const breakBefore = kw('auto', 'page');
const breakInside = kw('auto', 'avoid', 'avoid-page', 'avoid-column');

const lineCount: PropDef['compute'] = (v, c) => {
  const n = numberOf(v, lc(c));
  return n !== undefined && Number.isSafeInteger(n) && n > 0 ? n : undefined;
};

export const PROPERTIES: ReadonlyMap<string, PropDef> = new Map<string, PropDef>([
  ['font-family', def('fontFamily', true, ['serif'], computeFontFamily)],
  ['font-size', def('fontSize', true, 16, computeFontSize)],
  ['font-style', def('fontStyle', true, 'normal', kw('normal', 'italic', 'oblique'))],
  ['font-weight', def('fontWeight', true, 400, computeFontWeight)],
  ['line-height', def('lineHeight', true, 'normal', computeLineHeight)],
  ['color', def('color', true, BLACK, col())],
  ['background-color', def('backgroundColor', false, TRANSPARENT, col())],
  ['text-align', def('textAlign', true, 'start',
    kw('start', 'end', 'left', 'right', 'center', 'justify'))],
  ['text-decoration-line', def('textDecorationLine', false, [], computeDecorationLine)],
  ['text-decoration-color', def('textDecorationColor', false, 'currentcolor', col())],
  ['text-decoration-style', def('textDecorationStyle', false, 'solid',
    kw('solid', 'double', 'dotted', 'dashed', 'wavy'))],
  ['text-indent', def('textIndent', true, ZERO_LENGTH, len())],
  ['white-space', def('whiteSpace', true, 'normal',
    kw('normal', 'pre', 'nowrap', 'pre-wrap', 'pre-line'))],
  ['vertical-align', def('verticalAlign', false, 'baseline',
    kw('baseline', 'sub', 'super', 'top', 'middle', 'bottom', 'text-top', 'text-bottom'))],
  ['display', def('display', false, 'inline',
    kw('inline', 'block', 'inline-block', 'list-item', 'none', 'table', 'flex', 'inline-flex', 'grid', 'inline-grid',
      'table-row-group', 'table-header-group', 'table-footer-group',
      'table-row', 'table-cell', 'table-caption'))],
  ['float', def('float', false, 'none', kw('none', 'left', 'right'))],
  ['clear', def('clear', false, 'none', kw('none', 'left', 'right', 'both'))],
  ['break-before', {
    ...def('breakBefore', false, 'auto', breakBefore),
    validate: (value) => breakBefore(value, PROPERTY_CHECK_CONTEXT) !== undefined,
  }],
  ['break-inside', {
    ...def('breakInside', false, 'auto', breakInside),
    validate: (value) => breakInside(value, PROPERTY_CHECK_CONTEXT) !== undefined,
  }],
  ['orphans', { ...def('orphans', true, 2, lineCount),
    validate: (value) => lineCount(value, PROPERTY_CHECK_CONTEXT) !== undefined }],
  ['widows', { ...def('widows', true, 2, lineCount),
    validate: (value) => lineCount(value, PROPERTY_CHECK_CONTEXT) !== undefined }],
  ['width', def('width', false, 'auto', lenAuto())],
  ['height', def('height', false, 'auto', lenAuto())],
  ['min-width', def('minWidth', false, 'auto', nonnegativeLength('auto'))],
  ['min-height', def('minHeight', false, 'auto', nonnegativeLength('auto'))],
  ['max-width', def('maxWidth', false, 'none', nonnegativeLength('none'))],
  ['max-height', def('maxHeight', false, 'none', nonnegativeLength('none'))],
  ['flex-direction', def('flexDirection', false, 'row', kw('row', 'row-reverse', 'column', 'column-reverse'))],
  ['flex-wrap', def('flexWrap', false, 'nowrap', kw('nowrap', 'wrap', 'wrap-reverse'))],
  ['flex-grow', def('flexGrow', false, 0, nonnegativeNumber)],
  ['flex-shrink', def('flexShrink', false, 1, nonnegativeNumber)],
  ['flex-basis', def('flexBasis', false, 'auto', computeFlexBasis)],
  ['order', def('order', false, 0, (v, c) => {
    const value = numberOf(v, lc(c));
    return Number.isInteger(value) ? value : undefined;
  })],
  ['justify-content', def('justifyContent', false, 'normal', kw(...FLEX_DISTRIBUTIONS, 'left', 'right'))],
  ['align-items', def('alignItems', false, 'normal', flexAlignment())],
  ['align-self', def('alignSelf', false, 'auto', flexAlignment('auto', 'self-start', 'self-end'))],
  ['align-content', def('alignContent', false, 'normal', kw(...FLEX_DISTRIBUTIONS))],
  ['row-gap', def('rowGap', false, 'normal', computeGap)],
  ['column-gap', def('columnGap', false, 'normal', computeGap)],
  ['grid-template-rows', gridDef('gridTemplateRows', EMPTY_AXIS, (v, c) => gridTemplate(v, lc(c)))],
  ['grid-template-columns', gridDef('gridTemplateColumns', EMPTY_AXIS, (v, c) => gridTemplate(v, lc(c)))],
  ['grid-template-areas', gridDef('gridTemplateAreas', EMPTY_AREAS, gridAreas)],
  ['grid-auto-rows', gridDef('gridAutoRows', [AUTO_TRACK], (v, c) => gridTracks(v, lc(c)))],
  ['grid-auto-columns', gridDef('gridAutoColumns', [AUTO_TRACK], (v, c) => gridTracks(v, lc(c)))],
  ['grid-auto-flow', gridDef('gridAutoFlow', { column: false, dense: false } satisfies GridAutoFlow, gridAutoFlow)],
  ['grid-row-start', gridDef('gridRowStart', 'auto', gridLine)],
  ['grid-row-end', gridDef('gridRowEnd', 'auto', gridLine)],
  ['grid-column-start', gridDef('gridColumnStart', 'auto', gridLine)],
  ['grid-column-end', gridDef('gridColumnEnd', 'auto', gridLine)],
  ['justify-items', def('justifyItems', false, 'normal', kw(...FLEX_ALIGNMENTS, 'left', 'right'))],
  ['justify-self', def('justifySelf', false, 'auto', kw('auto', ...FLEX_ALIGNMENTS, 'left', 'right', 'self-start', 'self-end'))],
  ['transform', def('transform', false, [], (v, c) => computeTransform(v, lc(c)))],
  ['transform-origin', def('transformOrigin', false, CENTER_ORIGIN, (v, c) => computeTransformOrigin(v, lc(c)))],
  ['position', def('position', false, 'static', kw('static', 'relative', 'absolute', 'fixed', 'sticky'))],
  ['z-index', def('zIndex', false, 'auto', (v) => {
    if (keywordOf(v) === 'auto') return 'auto';
    const [token, extra] = trimWs(v);
    return extra === undefined && token?.kind === 'number' && token.int && Number.isFinite(token.value)
      ? token.value : undefined;
  })],
  ['top', def('top', false, 'auto', lenAuto())],
  ['right', def('right', false, 'auto', lenAuto())],
  ['bottom', def('bottom', false, 'auto', lenAuto())],
  ['left', def('left', false, 'auto', lenAuto())],
  ['margin-top', def('marginTop', false, ZERO_LENGTH, lenAuto())],
  ['margin-right', def('marginRight', false, ZERO_LENGTH, lenAuto())],
  ['margin-bottom', def('marginBottom', false, ZERO_LENGTH, lenAuto())],
  ['margin-left', def('marginLeft', false, ZERO_LENGTH, lenAuto())],
  ['padding-top', def('paddingTop', false, ZERO_LENGTH, len())],
  ['padding-right', def('paddingRight', false, ZERO_LENGTH, len())],
  ['padding-bottom', def('paddingBottom', false, ZERO_LENGTH, len())],
  ['padding-left', def('paddingLeft', false, ZERO_LENGTH, len())],
  ['border-top-width', def('borderTopWidth', false, 3, borderWidth())],
  ['border-right-width', def('borderRightWidth', false, 3, borderWidth())],
  ['border-bottom-width', def('borderBottomWidth', false, 3, borderWidth())],
  ['border-left-width', def('borderLeftWidth', false, 3, borderWidth())],
  ['border-top-style', def('borderTopStyle', false, 'none', kw(...BORDER_STYLES))],
  ['border-right-style', def('borderRightStyle', false, 'none', kw(...BORDER_STYLES))],
  ['border-bottom-style', def('borderBottomStyle', false, 'none', kw(...BORDER_STYLES))],
  ['border-left-style', def('borderLeftStyle', false, 'none', kw(...BORDER_STYLES))],
  ['border-top-color', def('borderTopColor', false, 'currentcolor', col())],
  ['border-right-color', def('borderRightColor', false, 'currentcolor', col())],
  ['border-bottom-color', def('borderBottomColor', false, 'currentcolor', col())],
  ['border-left-color', def('borderLeftColor', false, 'currentcolor', col())],
  ['list-style-type', def('listStyleType', true, 'disc', kw(...LIST_TYPES))],
  ['list-style-position', def('listStylePosition', true, 'outside', kw('outside', 'inside'))],
  ['border-collapse', def('borderCollapse', true, 'separate', kw('separate', 'collapse'))],
  ['border-spacing', def('borderSpacing', true, 0, absLen())],
  // (v9j3.4) The grammar is cssbackground.ts's; none of these inherit.
  ['border-top-left-radius', def('borderTopLeftRadius', false, [ZERO_LENGTH, ZERO_LENGTH], (v, c) => computeRadius(v, lc(c)))],
  ['border-top-right-radius', def('borderTopRightRadius', false, [ZERO_LENGTH, ZERO_LENGTH], (v, c) => computeRadius(v, lc(c)))],
  ['border-bottom-right-radius', def('borderBottomRightRadius', false, [ZERO_LENGTH, ZERO_LENGTH], (v, c) => computeRadius(v, lc(c)))],
  ['border-bottom-left-radius', def('borderBottomLeftRadius', false, [ZERO_LENGTH, ZERO_LENGTH], (v, c) => computeRadius(v, lc(c)))],
  ['background-image', def('backgroundImage', false, { kind: 'none' }, (v, c) => computeBgImage(v, lc(c), c.color))],
  ['background-size', def('backgroundSize', false, ['auto', 'auto'], (v, c) => computeBgSize(v, lc(c)))],
  ['background-repeat', def('backgroundRepeat', false, ['repeat', 'repeat'], (v) => computeBgRepeat(v))],
  ['background-position-x', def('backgroundPositionX', false, ZERO_LENGTH, (v, c) => computeBgPosition('x', v, lc(c)))],
  ['background-position-y', def('backgroundPositionY', false, ZERO_LENGTH, (v, c) => computeBgPosition('y', v, lc(c)))],
]);

/** Every property at its initial value.
 *
 *  The three `'currentcolor'` initials are resolved by csscompute.ts against
 *  the element's own computed `color`, exactly as a declared `currentColor`
 *  is — one rule rather than two. */
export const INITIAL_STYLE: ComputedStyle = (() => {
  const s: Record<string, unknown> = {};
  for (const d of PROPERTIES.values()) {
    s[d.key] = d.initial === 'currentcolor' ? BLACK : d.initial;
  }
  return s as unknown as ComputedStyle;
})();
