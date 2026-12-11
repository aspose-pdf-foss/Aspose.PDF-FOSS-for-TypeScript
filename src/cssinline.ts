/** An inline formatting context's content, lowered to the TextRun model.
 *
 *  Invariant: a PURE LEAF over cssprop.js, textdecor.js, mdstyle.js,
 *  preformat.js and htmldom.js — all for types or pure functions. No
 *  Document, no Page, no PDF object module, no `node:` import.
 *
 *  Invariant: it adds NO wrapping engine. CLAUDE.md's rule is that there is
 *  ONE, `layoutRuns` in layout.ts, and that a second wrapper lets a box
 *  measure one way and paint another. So an IFC lowers to TextRun[] and
 *  layoutRuns wraps it — which also inherits justification, per-line leading
 *  and runlink.ts's link-rect geometry for free.
 *
 *  Invariant: `resolveFamily` is INJECTED. ComputedStyle.fontFamily is a list
 *  of family NAMES and TextRun.font is an AuthoringFont; turning one into the
 *  other needs Document.LoadFontByName, which this module may not import.
 *  zch2.5 supplies the real resolver.
 *
 *  Invariant: adjacent pieces of identical style MERGE into one run. A run per
 *  DOM node gives layoutRuns three runs for `a<span>b</span>c` where one is
 *  right, and moves bytes against the plain-string path. The merge key folds
 *  in the LINK DESTINATION, because `[a](x)[b](y)` styles identically on both
 *  sides and merging would point the whole phrase at the second URI — output
 *  that renders perfectly and links wrongly. mdruns.ts records the same rule. */

import type { HtmlElement, HtmlNode } from './htmldom.js';
import type { ComputedStyle, UnsupportedDeclaration } from './cssprop.js';
import type { Color } from './cssvalue.js';
import { fixedPx } from './cssvalue.js';
import { runSoftWrap, type TextRun, type WrappingTextRun } from './textdecor.js';
import type { ResolvedFamily } from './mdstyle.js';
import type { AuthoringFont } from './stamp.js';
import { faceFor } from './mdstyle.js';
import { preformat } from './preformat.js';
import type { NotRendered } from './htmlreport.js';
import { elementPolicy, selectedOptionText } from './htmlreport.js';
import type { BlockBox, BoxNode } from './cssbox.js';
import type { LinkedRun, RunLink } from './runlink.js';
import type { LineFontMetrics } from './linebox.js';
import type { EmbeddedFont } from './embeddedfont.js';
import { glyphInkBounds, type SfntFont } from './sfnt.js';
import { getStd14Sfnt } from './std14fonts.js';
import type { SoftWrapPolicy } from './layout.js';
import { cssLatinKerning } from './textshape.js';

export type FamilyResolver = (families: string[]) => ResolvedFamily;
export type StyleFontResolver = (style: ComputedStyle) => AuthoringFont | undefined;

export const inlineOffsets = Symbol('inlineOffsets');
export const inlineNormalLeading = Symbol('inlineNormalLeading');
export const inlineLineExtents = Symbol('inlineLineExtents');
export type CssTextRun = WrappingTextRun & {
  [inlineOffsets]?: readonly ComputedStyle[];
  /** Computed CSS size before quantizing the glyph size. */
  [inlineNormalLeading]?: number;
  /** Baseline-relative extents of the run and its contributing inline boxes, in CSS pixels. */
  [inlineLineExtents]?: LineFontMetrics;
};

export interface CssFragmentLinks {
  target(el: HtmlElement): boolean;
  link(el: HtmlElement, href: string, report: NotRendered[]): RunLink | undefined;
}

export type AtomicInline = {
  el: HtmlElement;
  style: ComputedStyle;
  /** The index of the run this sits BEFORE; `runs.length` means at the end. */
  beforeRun: number;
  offsets?: readonly ComputedStyle[];
  softWrap?: SoftWrapPolicy;
} & (
  | { kind: 'image' | 'svg' }
  | { kind: 'box'; box: BlockBox }
  | { kind: 'static-position'; box: BoxNode; block: boolean }
  | { kind: 'containing-edge'; edge: 'start' | 'end' }
  | { kind: 'fragment-anchor' }
);

export interface InlineContent { runs: TextRun[]; atomics: AtomicInline[] }

/** Tabs expand to this many columns under `pre`. CSS's `tab-size` initial. */
const TAB_WIDTH = 8;

/** The `vertical-align` values zch2.11 implements, and only for an ATOMIC.
 *  `middle` is absent: CSS defines it against half the x-height, which the AFM
 *  tables do not expose. */
const ATOMIC_ALIGNS: readonly string[] = ['baseline', 'top', 'bottom'];

/** fontmatch.ts's bold slot is `weight >= 600`, so a family shipping Semibold
 *  and no 700 still has a bold face. One rule, not two. */
const BOLD_AT = 600;

export function resolveCssFont(
  style: ComputedStyle, resolveFamily: FamilyResolver, resolveStyleFont?: StyleFontResolver,
): AuthoringFont {
  return resolveStyleFont?.(style)
    ?? faceFor(resolveFamily(style.fontFamily), style.fontWeight >= BOLD_AT, style.fontStyle !== 'normal');
}

/** Authored CSS line spacing in pixels. */
export function cssLineHeight(style: ComputedStyle): number | undefined {
  const { fontSize, lineHeight } = style;
  if (lineHeight === 'normal') return undefined;
  return 'number' in lineHeight ? lineHeight.number * fontSize : lineHeight.px;
}

/** Blink renders embedded glyphs at a size truncated to hundredths of a CSS
 *  pixel. Use its float precision at the boundary between two hundredths. */
function effectiveGlyphSize(fontSize: number): number {
  const size = Math.floor(Math.fround(Math.fround(fontSize) * 100)) / 100;
  return size > 0 && Number.isFinite(size) ? size : fontSize;
}

/** CSS normal metrics in pixels, when the resolved font provides them. */
export function cssNormalLineMetrics(
  font: AuthoringFont | undefined, fontSize: number,
): LineFontMetrics | undefined {
  return typeof font === 'object' ? cssFontLineMetrics(font.sfnt, fontSize) : undefined;
}

export function cssFallbackLineMetrics(size: number): LineFontMetrics {
  return { ascent: size, descent: 0.2 * size };
}

/** Distribute the difference between the authored height and the font's
 *  extents as half-leading above and below the text. */
export function cssExplicitLineMetrics(font: AuthoringFont | undefined, size: number, height: number): LineFontMetrics {
  const sfnt = typeof font === 'string' ? getStd14Sfnt(font) : font?.sfnt;
  const { ascent, descent } = (sfnt && cssFontLineMetrics(sfnt, size)) ?? cssFallbackLineMetrics(size);
  const baselinePx = (height + ascent - descent) / 2;
  // Match Blink's pixel rounding for the embedded face. Keep the fractional
  // baseline when using a substitute to estimate a built-in font's metrics.
  const baseline = typeof font === 'object' ? Math.floor(Math.fround(baselinePx)) : baselinePx;
  return { ascent: baseline, descent: height - baseline };
}

/** Union of two line extents that use the same baseline. */
export function unionLineExtents(a: LineFontMetrics, b: LineFontMetrics): LineFontMetrics {
  return { ascent: Math.max(a.ascent, b.ascent), descent: Math.max(a.descent, b.descent) };
}

/** Font extents in CSS pixels, using the same measurements for both kinds of leading. */
export function cssFontLineMetrics(sfnt: SfntFont, fontSize: number): LineFontMetrics | undefined {
  if (fontSize <= 0) return undefined;
  const hhea = sfnt.table('hhea', false);
  if (!hhea || hhea.length < 10) return undefined;
  const horizontal = new DataView(hhea.buffer, hhea.byteOffset, hhea.byteLength);
  let ascent = horizontal.getInt16(4);
  let descent = -horizontal.getInt16(6);
  let gap = horizontal.getInt16(8);
  const os2 = sfnt.table('OS/2', false);
  if (os2 && os2.length >= 74) {
    const metrics = new DataView(os2.buffer, os2.byteOffset, os2.byteLength);
    // An explicit USE_TYPO_METRICS flag selects the OpenType text metrics.
    if (metrics.getUint16(0) >= 4 && (metrics.getUint16(62) & 0x80) !== 0) {
      ascent = metrics.getInt16(68);
      descent = -metrics.getInt16(70);
      gap = metrics.getInt16(72);
    }
  }
  if (ascent <= 0 || descent < 0) return undefined;
  // Match the measured Chrome advances by quantizing the CSS size first
  // and rounding the three scaled components individually.
  const scale = Math.floor(fontSize * 64) / (64 * sfnt.unitsPerEm);
  const halfGap = Math.round(gap * scale) / 2;
  const above = Math.round(ascent * scale) + halfGap;
  const below = Math.round(descent * scale) + halfGap;
  const inkScale = fontSize / sfnt.unitsPerEm;
  const inkDescent = descent * inkScale;
  if (!Number.isFinite(above + below) || above < 0 || below < 0 || above + below <= 0
    || inkDescent > above + below) return undefined;
  return { ascent: above, descent: below, inkDescent };
}

/** Ink extents for the portion of a run that fits on one line. */
export function cssGlyphInkBounds(font: EmbeddedFont, text: string, fontSize: number): {
  inkAscent: number; inkDescent: number;
} {
  const { sfnt } = font;
  const ink = sfnt.outlines === 'glyf' && !font.shape
    ? glyphInkBounds(sfnt, text) : { top: sfnt.bbox[3], bottom: sfnt.bbox[1] };
  const scale = fontSize / sfnt.unitsPerEm;
  return {
    inkAscent: Math.max(0, ink.top) * scale,
    inkDescent: Math.max(0, -ink.bottom) * scale,
  };
}

function rgbOf(c: Color): [number, number, number] {
  return [c.rgb[0], c.rgb[1], c.rgb[2]];
}

/** Apply CSS white-space processing to one text node's data. */
function processText(data: string, ws: ComputedStyle['whiteSpace']): string {
  if (ws === 'pre' || ws === 'pre-wrap') return preformat(data, TAB_WIDTH);
  if (ws === 'pre-line') {
    // Spaces and tabs collapse; newlines survive as hard breaks.
    return data.replace(/[ \t]+/g, ' ').replace(/ ?\n ?/g, '\n');
  }
  // Normal and nowrap collapse CSS document whitespace. Nonbreaking spaces
  // and other Unicode space characters retain their widths and break rules.
  return data.replace(/[\t\n\f\r ]+/g, ' ');
}

/** The styling in force at a point in the inline tree. */
interface State {
  style: ComputedStyle;
  link: RunLink | undefined;
  offsets?: readonly ComputedStyle[];
  containing?: HtmlElement;
  parent?: State;
  depth: number;
  hasExplicitLeading?: boolean;
}

function allowsSoftWrap(style: ComputedStyle): boolean {
  return style.whiteSpace !== 'nowrap' && style.whiteSpace !== 'pre';
}

/** A break between characters uses the white-space of their common ancestor. */
function boundaryWrap(left: State, right: State): boolean {
  while (left !== right) {
    if (left.depth >= right.depth) left = left.parent!;
    else right = right.parent!;
  }
  return allowsSoftWrap(left.style);
}

/** A run's paint and link identity. Font handles are compared separately. */
function keyOf(r: CssTextRun): string {
  return JSON.stringify([
    r.fontSize, r.color, r.underline, r.strikethrough,
    r.background, r[inlineNormalLeading], r[inlineLineExtents], r[runSoftWrap]?.within, r.shape,
  ]);
}

function runFor(
  text: string, s: State, font: AuthoringFont,
  el: HtmlElement | null, unsupported: UnsupportedDeclaration[],
): CssTextRun {
  const st = s.style;
  const run: CssTextRun = {
    text,
    font,
    fontSize: typeof font === 'object' ? effectiveGlyphSize(st.fontSize) : st.fontSize,
    color: rgbOf(st.color),
    ...cssLatinKerning(font, text),
  };
  const height = cssLineHeight(st);
  if (height === undefined) run[inlineNormalLeading] = st.fontSize;
  else run[inlineLineExtents] = cssExplicitLineMetrics(font, st.fontSize, height);
  if (s.offsets !== undefined) run[inlineOffsets] = s.offsets;
  // TextRun.color has no alpha. Flatten and RECORD, rather than dropping the
  // colour or inventing a field every existing caller would have to ignore.
  if (st.color.a < 1) {
    unsupported.push({
      el, property: 'color', value: `alpha ${String(st.color.a)}`,
      reason: 'unparsable-value',
    });
  }
  if (st.textDecorationLine.includes('underline')) run.underline = true;
  if (st.textDecorationLine.includes('line-through')) run.strikethrough = true;
  if (st.textDecorationLine.includes('overline')) {
    unsupported.push({
      el, property: 'text-decoration-line', value: 'overline',
      reason: 'unparsable-value',
    });
  }
  if (st.backgroundColor.a > 0) run.background = { color: rgbOf(st.backgroundColor) };
  if (s.link !== undefined) (run as LinkedRun).link = s.link;
  return run;
}

/** Use ordinary CSS text styling for an unavailable image's alternative text. */
export function imageFallbackRun(text: string, el: HtmlElement, style: ComputedStyle,
  font: AuthoringFont, unsupported: UnsupportedDeclaration[]): CssTextRun {
  const run = runFor(processText(text, style.whiteSpace), { style, link: undefined, depth: 0 }, font, el, unsupported);
  const wrap = allowsSoftWrap(style);
  run[runSoftWrap] = { before: wrap, within: wrap };
  return run;
}

/** Does this inline box state padding a browser would paint and we ignore?
 *
 *  The INITIAL value is 0 on every side, so only a stated one reports —
 *  otherwise every element in every document earns a record and the report
 *  stops being read. A percentage resolves against a containing block this
 *  module does not have, so `fixedPx` returning undefined counts as stated:
 *  we ignore it either way. */
function hasInlineBox(st: ComputedStyle): boolean {
  for (const v of [st.paddingTop, st.paddingRight, st.paddingBottom, st.paddingLeft]) {
    const px = fixedPx(v);
    if (px === undefined || px !== 0) return true;
  }
  return false;
}

function inlineLink(
  el: HtmlElement, report: NotRendered[], fragments?: CssFragmentLinks, inherited?: RunLink,
): RunLink | undefined {
  const href = el.ns === 'html' && el.name === 'a' ? el.attrs.get('href') : undefined;
  if (!href) return inherited;
  if (href.startsWith('#')) {
    if (fragments !== undefined) return fragments.link(el, href, report);
    report.push({ el, kind: 'degraded', construct: 'link', detail: href });
    return inherited;
  }
  return href;
}

export function inlineContentOf(
  nodes: HtmlNode[],
  parentStyle: ComputedStyle,
  styles: Map<HtmlElement, ComputedStyle>,
  resolveFamily: FamilyResolver,
  unsupported: UnsupportedDeclaration[],
  report: NotRendered[],
  resolveStyleFont?: StyleFontResolver,
  parent?: HtmlElement,
  positionChild?: (el: HtmlElement) => { box: BoxNode; block: boolean } | null | undefined,
  inlineBox?: (el: HtmlElement) => BlockBox | undefined,
  fragments?: CssFragmentLinks,
): InlineContent {
  const runs: CssTextRun[] = [];
  const atomics: AtomicInline[] = [];
  const inlineContaining = new Set<HtmlElement>();
  let ancestorExtents: WeakMap<State, LineFontMetrics> | undefined;

  // Nested inline boxes contribute even when their text all belongs to a
  // descendant with different leading. The block's strut is added in cssflow.
  function inlineExtents(s: State): LineFontMetrics {
    ancestorExtents ??= new WeakMap();
    const found = ancestorExtents.get(s);
    if (found !== undefined) return found;
    const font = resolveCssFont(s.style, resolveFamily, resolveStyleFont);
    const size = s.style.fontSize;
    const height = cssLineHeight(s.style);
    const own = height === undefined ? cssNormalLineMetrics(font, size) ?? cssFallbackLineMetrics(size)
      : cssExplicitLineMetrics(font, size, height);
    const merged = s.parent?.depth ? unionLineExtents(own, inlineExtents(s.parent)) : own;
    ancestorExtents.set(s, merged);
    return merged;
  }

  /** An atomic is a MERGE BARRIER, and that is not cosmetic. An atomic records
   *  `beforeRun: runs.length`, so the text after it must land in a NEW run —
   *  otherwise `a<img>b` merges into the single run `ab`, whose index 0 the
   *  image then claims to precede, and the picture moves to the front of the
   *  line. The two texts are identically styled precisely when this bites. */
  let barrier = false;
  let previous: State | undefined;
  let previousWasBox = false;

  const wrapFor = (s: State): SoftWrapPolicy => ({
    within: allowsSoftWrap(s.style), before: previous === undefined || boundaryWrap(previous, s),
  });
  const pushBox = (box: AtomicInline, parent: State): void => {
    atomics.push({ ...box, softWrap: wrapFor(parent) });
    previous = parent;
    previousWasBox = true;
    barrier = true;
  };

  const push = (text: string, s: State, el: HtmlElement | null): void => {
    if (text === '') return;
    const font = resolveCssFont(s.style, resolveFamily, resolveStyleFont);
    const run = runFor(text, s, font, el, unsupported);
    if ((s.hasExplicitLeading || s.style.lineHeight !== 'normal') && s.parent?.depth) {
      const ancestors = inlineExtents(s.parent);
      const own = run[inlineLineExtents];
      run[inlineLineExtents] = own === undefined ? ancestors : unionLineExtents(own, ancestors);
    }
    const last = runs[runs.length - 1];
    const wrap = wrapFor(s);
    run[runSoftWrap] = wrap;
    // No-wrap spaces travel inside layout units, so collapse adjacent
    // spaces across DOM nodes and zero-size source marks before layout.
    if (!previousWasBox && last?.text.endsWith(' ') && (!last[runSoftWrap]?.within || !wrap.within)) {
      run.text = run.text.replace(/^ +/, '');
      if (run.text === '') return;
    }
    previous = s;
    previousWasBox = false;
    if (!barrier && wrap.before === wrap.within && last !== undefined && last.font === run.font
      && (last as LinkedRun).link === (run as LinkedRun).link
      && last[inlineOffsets] === run[inlineOffsets] && keyOf(last) === keyOf(run)) {
      last.text += run.text;
      return;
    }
    barrier = false;
    runs.push(run);
  };

  const visit = (n: HtmlNode, s: State): void => {
    if (n.kind === 'text') { push(processText(n.data, s.style.whiteSpace), s, null); return; }
    if (n.kind !== 'element') return;               // comment, doctype

    const st = styles.get(n) ?? s.style;
    if (st.display === 'none') return;              // no box, no text, no margin
    const positioned = positionChild?.(n);
    if (positioned !== undefined) {
      if (positioned !== null && st.position === 'absolute' && s.containing !== undefined) {
        positioned.box.inlineContaining = s.containing;
        inlineContaining.add(s.containing);
      }
      if (positioned?.box.hasStaticPosition) {
        atomics.push({ kind: 'static-position', el: n, style: st, beforeRun: runs.length,
          offsets: s.offsets, ...positioned });
        barrier = true;
      }
      return;
    }

    const offsets = st.position === 'relative' ? [...s.offsets ?? [], st] : s.offsets;
    if (fragments?.target(n)) {
      atomics.push({ kind: 'fragment-anchor', el: n, style: st, beforeRun: runs.length, offsets });
      barrier = true;
    }
    if (n.ns === 'html' && n.name === 'input') {
      // A browser draws the VALUE in the box, and before zch2.7 we drew
      // nothing at all. Two refusals: `hidden` is hidden by definition, and
      // `password` must never reach a content stream — CLAUDE.md records that
      // rule under formfield.ts, because flattening bakes the plaintext into
      // permanent page content where no viewer will ever mask it again. An
      // HTML password value is the same disclosure by a different route.
      const type = (n.attrs.get('type') ?? 'text').toLowerCase();
      const secret = type === 'hidden' || type === 'password';
      report.push({
        el: n, kind: secret ? 'dropped' : 'degraded',
        construct: 'input', detail: type,
      });
      if (secret) return;
      push(n.attrs.get('value') ?? '', { style: st, link: s.link, offsets, parent: s, depth: s.depth + 1 }, n);
      return;
    }
    if (n.ns === 'html' && n.name === 'select') {
      // Its children are never visited, which is how the unselected options
      // are suppressed without a policy entry saying so a second time.
      report.push({ el: n, kind: 'degraded', construct: 'select' });
      push(selectedOptionText(n) ?? '', { style: st, link: s.link, offsets, parent: s, depth: s.depth + 1 }, n);
      return;
    }

    // What HTML says about this element's children. Applied here AND in
    // cssbox.ts's boxFor, because the two walks are separate: an element is
    // inline by default and reaches this one, but `display: block` routes it
    // to the other, and a policy applied in only one is silent for the other.
    // An inline <svg> is ONE atomic: its subtree is rendered by the SVG
    // importer, never walked as content — which is what keeps its <text> out
    // of the paragraph flow, the leak zch2.7 closed by suppressing it.
    if (n.ns === 'svg' && n.name === 'svg') {
      pushBox({ kind: 'svg', el: n, style: st, beforeRun: runs.length }, s);
      return;
    }

    const policy = elementPolicy(n);
    if (policy !== undefined) {
      report.push({ el: n, kind: policy.kind, construct: policy.construct });
      if (policy.content === 'suppress') return;
    }

    if (n.ns === 'html' && n.name === 'br') {
      // layoutRuns breaks on a newline, so a hard break needs no run kind of
      // its own — the rule mdruns.ts already follows.
      push('\n', s, n);
      return;
    }
    if (n.ns === 'html' && n.name === 'img') {
      // TWO rules where the block below has one, and both are needed. An
      // ATOMIC implements baseline/top/bottom (zch2.11), so reporting those
      // for one would be false; a NON-atomic inline still reports every
      // non-baseline value, because for text none of them are implemented.
      // A single widened rule satisfies either fixture alone.
      if (!ATOMIC_ALIGNS.includes(st.verticalAlign)) {
        report.push({
          el: n, kind: 'degraded', construct: 'vertical-align',
          detail: st.verticalAlign,
        });
      }
      pushBox({ kind: 'image', el: n, style: st, beforeRun: runs.length }, s);
      return;
    }

    if (st.display === 'inline-flex' || st.display === 'inline-grid') {
      const box = inlineBox?.(n);
      if (box !== undefined) {
        if (!ATOMIC_ALIGNS.includes(st.verticalAlign)) {
          report.push({ el: n, kind: 'degraded', construct: 'vertical-align', detail: st.verticalAlign });
        }
      pushBox({ kind: 'box', el: n, style: st, beforeRun: runs.length, box }, s);
        return;
      }
    }

    // Three properties this stack COMPUTES and never reads. They get no
    // backstop from the cascade's unknown-property report, which fires only
    // for a name outside the 43 longhands — so without these they are silent
    // by omission rather than by decision.
    //
    // `visit` is reached only for non-block-level nodes (contentOf routes
    // block-level children to boxFor), so no display check is needed here:
    // whatever arrives is an inline-level box whose padding is ignored.
    if (st.display === 'inline-block')
      report.push({ el: n, kind: 'degraded', construct: 'inline-block' });
    if (st.verticalAlign !== 'baseline') {
      report.push({
        el: n, kind: 'degraded', construct: 'vertical-align',
        detail: st.verticalAlign,
      });
    }
    if (hasInlineBox(st))
      report.push({ el: n, kind: 'degraded', construct: 'inline-box', detail: 'padding' });

    const start = runs.length;
    const containing = st.position === 'relative' ? n : s.containing;
    const next: State = { style: st, link: inlineLink(n, report, fragments, s.link), offsets, containing,
      parent: s, depth: s.depth + 1, hasExplicitLeading: s.hasExplicitLeading || st.lineHeight !== 'normal' };
    for (const c of n.children) visit(c, next);
    if (inlineContaining.has(n)) {
      atomics.push({ kind: 'containing-edge', el: n, style: st, beforeRun: start, offsets, edge: 'start' });
      atomics.push({ kind: 'containing-edge', el: n, style: st, beforeRun: runs.length, offsets, edge: 'end' });
    }
  };

  let link: RunLink | undefined;
  for (let ancestor: HtmlNode | null = parent ?? null; ancestor?.kind === 'element'; ancestor = ancestor.parent) {
    if (ancestor.ns === 'html' && ancestor.name === 'a') {
      link = inlineLink(ancestor, report, fragments);
      break;
    }
  }
  const root: State = { style: parentStyle, link, depth: 0, hasExplicitLeading: parentStyle.lineHeight !== 'normal' };
  for (const n of nodes) visit(n, root);

  // CSS strips whitespace at the start and end of a line. Only the ends of the
  // whole context are knowable here; the interior ones are layoutRuns'.
  //
  // A PLAIN SPACE trim, and that is what makes it safe under `pre`:
  // preformat has already turned a leading run of spaces into U+00A0, which
  // `/^ +/` does not match, so indentation survives a trim that prose needs.
  const first = runs[0];
  const last = runs[runs.length - 1];
  const boxes = atomics.filter(a => a.kind !== 'static-position' && a.kind !== 'containing-edge'
    && a.kind !== 'fragment-anchor');
  if (first !== undefined && boxes[0]?.beforeRun !== 0) first.text = first.text.replace(/^ +/, '');
  if (last !== undefined && boxes.at(-1)?.beforeRun !== runs.length) last.text = last.text.replace(/ +$/, '');
  const kept: TextRun[] = [];
  if (inlineContaining.size > 0) atomics.sort((a, b) => a.beforeRun - b.beforeRun);
  let atomic = 0;
  for (let i = 0; i <= runs.length; i++) {
    while (atomics[atomic]?.beforeRun === i) atomics[atomic++].beforeRun = kept.length;
    if (runs[i]?.text) kept.push(runs[i]);
  }
  return { runs: kept, atomics };
}
