import { runOperation, type OperationContext, type OperationSteps } from './operation.js';
/** The styled box tree to a flat list of Flow elements.
 *
 *  This module owns the MAPPING and nothing else: it knows about columns,
 *  rects and pagination not at all. Both consumers — Flow's column engine and
 *  flowplace.ts's rect placer — take the FlowElement[] it returns, which is
 *  what makes zch2.5's three entry points cost one implementation. mdflow.ts
 *  is the same shape for the same reason.
 *
 *  Invariant: it does NOT import document.ts or page.ts. `resolveFamily` is
 *  an ARGUMENT — ComputedStyle.fontFamily is a list of NAMES and TextRun.font
 *  is an AuthoringFont, and bridging them needs Document.LoadFontByName. The
 *  seam cssbox.ts, cssinline.ts and cssresolve.ts already take.
 *
 *  Invariant: collapsed gaps resolve at BUILD time against the caller's
 *  containing width, including for flex boxes that are narrowed in a float
 *  channel during placement. Three call
 *  sites read spaceBefore before place() ever runs (flowplace.ts:63,
 *  flow.ts:1298, and flow.ts:1330's keep-with-next lookahead, which reads the
 *  NEXT element's), so a gap computed inside place() can never reach the
 *  engine. Every zch2.5 entry point has a width: a Flow knows its column
 *  width, page.AddHtml is given a rect.
 *
 *  Invariant: the collapsed gap goes ENTIRELY in spaceBefore, with every
 *  spaceAfter zero. flow.ts adds `spaceAfter + paragraphSpacing +
 *  spaceBefore` rather than collapsing, so that reproduces the collapsed
 *  result exactly with no change to Flow. THE CALLER MUST PLACE WITH
 *  `paragraphSpacing: 0`, or a constant is added between every pair.
 *
 *  Invariant: CSS px -> points (x 0.75) happens HERE and nowhere else — and
 *  it includes every TextRun.fontSize, which cssinline.ts emits in px because
 *  it reads ComputedStyle.fontSize directly. Miss that one and all text
 *  renders 33% too large, which reads as a style choice rather than a fault.
 *
 *  Invariant: a construct that does not render names itself in `skipped` and
 *  still contributes what text it has — svgdraw.ts's rule, which zch2.7
 *  formalizes. Float PLACEMENT is zch2.10's and an image sharing its line with
 *  text is zch2.11's; each is reported rather than silently dropped.
 *
 *  Invariant: a table's CAPTION is emitted BEFORE the table as ordinary block
 *  content. TableBuilder has no caption vocabulary, so the alternative is
 *  losing its text.
 *
 *  Note: the root box's escaped top margin is DROPPED. `body { margin: 8px }`
 *  collapses up and out under rule 2, and both engines drop spaceBefore above
 *  the first element anyway. Consistent with Flow, a divergence from a
 *  browser. */

import { LoadLimits } from './loadlimits.js';
import { elementDepth } from './htmldom.js';
import type { HtmlDocument, HtmlElement } from './htmldom.js';
import type { ComputedStyle, UnsupportedDeclaration } from './cssprop.js';
import type { BoxNode } from './cssbox.js';
import { buildBoxes } from './cssbox.js';
import type { ResolvedBox } from './cssresolve.js';
import { marginPx, resolveBoxes, resolveInsets } from './cssresolve.js';
import { collapseMargins } from './cssmargin.js';
import { flexAxes, layoutFlex, type FlexItem } from './cssflex.js';
import { gridOffset, placeGrid, sizeGridTracks, type GridContribution } from './cssgrid.js';
import type { AtomicInline, FamilyResolver, StyleFontResolver } from './cssinline.js';
import type { CssFontFace } from './cssfontface.js';
import type { TextRun } from './textdecor.js';
import type { BlockAtomic } from './stamp.js';
import { decodeDataUri } from './datauri.js';
import { fixedPx, resolveLengthPct, type LengthPct } from './cssvalue.js';
import { buildImageXObject, imageSize, type BuiltImage } from './imageembed.js';
import type { CornerSpec, BgLayer, Len } from './boxpaint.js';
import type { GradientSpec } from './boxdraw.js';
import type { NotRendered } from './htmlreport.js';
import type { Undrawable } from './textcoverage.js';
import type { FloatContent } from './flowelement.js';
import type { BuiltSvg } from './svgembed.js';
import { serializeSvg } from './svgserialize.js';
import { svgFigure } from './cssframe.js';
import { floatElement } from './flowfloat.js';
import { textExtents } from './textextents.js';
import { MIN_CONTENT_WIDTH, type FlowClear, type FlowElement } from './flowelement.js';
import {
  htmlList, htmlText, image,
  type FlowListItem, type FlowParagraphOptions,
} from './flow.js';
import {
  firstPageOverlay, floatAvoidingBlock, frameBoxes, inlinePositionedBox, offsetBoxes, positionedBoxes,
  type BoxFrame, type FloatBlockLayout, type FrameEdge, type PositionedBox,
} from './cssframe.js';
import { buildTable } from './csstable.js';
import { table } from './flowtable.js';
import { rethrowLimit } from './errors.js';
import { measureElements, measureElementBaselines } from './flowplace.js';
import { htmlFieldNames, widgetElement } from './csscontrol.js';
import { IDENTITY, mul, translate, type Matrix } from './text.js';

/** A CSS px is 1/96 in and a point 1/72, so a px is 0.75pt. */
export const PT_PER_PX = 0.75;

/** CSS px to points. The ONE place this conversion happens. @internal */
const pt = (px: number): number => px * PT_PER_PX;

export interface CssFlowOptions {
  interactiveForms?: boolean;
  /** The document's policy (`ibzo.11`): the tree's element depth and its CSS
   *  block depth against `maxNestingDepth`. Default {@link LoadLimits.defaults}. */
  limits?: LoadLimits;
  /** The containing-block width, IN POINTS — what the caller will place into.
   *  Divided by PT_PER_PX on the way into resolveBoxes, which works in px. */
  width: number;
  /** Turns a CSS family list into the four faces TextRun.font needs.
   *  zch2.5 supplies the real resolver. */
  resolveFamily: FamilyResolver;
  /** Builds the per-import font resolver when the cascade collects font faces. */
  stylesheetFonts?: (faces: readonly CssFontFace[]) => StyleFontResolver;
  /** Supply the bytes for an `<img src>` that is not a `data:` URI. Returning
   *  undefined reports the image in `skipped`; the rest still renders. */
  resolveImage?: (src: string, alt: string) => Uint8Array | undefined;
  /** Turns a float box's elements into a FloatContent. INJECTED because the
   *  adapter must capture a Document and this module is a pure leaf —
   *  htmlflow.ts supplies it, exactly as it supplies resolveFamily. Omitted:
   *  floats lay out in flow, which is the pre-zch2.10 behaviour. */
  makeFloat?: (
    elements: FlowElement[], width: number, spacing: number,
    onDegraded?: () => void,
  ) => FloatContent;
  /** Import an inline <svg>'s markup as a Form XObject. INJECTED because the
   *  importer needs a Document and this module is a pure leaf — htmlflow.ts
   *  supplies it, exactly as it supplies resolveFamily, resolveImage and
   *  makeFloat. Called at BUILD time, which is what lets the importer's report
   *  reach the one AddHtml hands back. Returns undefined when the import
   *  failed; omitted, an inline <svg> is reported and draws nothing, which is
   *  the pre-zch2.12 behaviour. */
  renderSvg?: (markup: string, size: [number, number]) => BuiltSvg | undefined;
  /** Placement-time reports (`zch2.16`). Separate from `skipped`, which is
   *  handed back at BUILD time — a scale, an overflow and a float degrade are
   *  all decided by the ENGINE, after this module has returned. */
  onNotRendered?: (r: NotRendered) => void;
}

export interface CssFlowResult {
  /** Ready for a Flow or for placeElements — place with `paragraphSpacing: 0`,
   *  or a constant is added between every pair of elements. */
  elements: FlowElement[];
  /** Every construct that did not render as the source specified, in report
   *  order. `kind` separates `dropped` (nothing drawn) from `degraded`
   *  (drawn, but not as specified); `htmlreport.describe` gives the flat
   *  string form for a caller that only logs.
   *
   *  ORDER is by PHASE, then document order within a phase: everything found
   *  while BUILDING boxes precedes everything found while LOWERING them,
   *  because each walks the whole tree. A single global document order would
   *  need a preorder index on every element carried on every record, for a
   *  guarantee no caller has asked for. */
  skipped: NotRendered[];
  /** Passed through from the cascade and the box model, for zch2.7. */
  unsupported: UnsupportedDeclaration[];
}

/** @internal Everything the per-box builders share. */
interface Ctx {
  skipped: NotRendered[];
  unsupported: UnsupportedDeclaration[];
  resolveImage?: (src: string, alt: string) => Uint8Array | undefined;
  imageData: WeakMap<HtmlElement, Uint8Array | undefined>;
  backgroundImages: WeakMap<HtmlElement, BuiltImage | undefined>;
  nextFieldName: ReturnType<typeof htmlFieldNames>;
  makeFloat?: (
    elements: FlowElement[], width: number, spacing: number,
    onDegraded?: () => void,
  ) => FloatContent;
  renderSvg?: (markup: string, size: [number, number]) => BuiltSvg | undefined;
  /** Placement-time reports (`zch2.16`). Separate from `skipped`, which is
   *  handed back at BUILD time — see the spec's Decision 7. */
  onNotRendered?: (r: NotRendered) => void;
  /** The containing width in px, for the same-side stacking report. */
  containingWidthPx: number;
  /** Widest float so far on each side, in px — see the same-side rule. */
  lastFloat?: { left?: number; right?: number };
}

function imageDataOf(el: HtmlElement, c: Ctx): Uint8Array | undefined {
  if (c.imageData.has(el)) return c.imageData.get(el);
  const src = el.attrs.get('src') ?? '';
  const data = decodeDataUri(src) ?? c.resolveImage?.(src, el.attrs.get('alt') ?? '');
  c.imageData.set(el, data);
  return data;
}

/** The image element for a lone atomic, or null when its bytes cannot be had
 *  or decoded. Reported by the caller either way. */
function imageElement(
  a: AtomicInline, widthPx: number, spaceBefore: number, c: Ctx, heightPx?: number,
): FlowElement[] | null {
  const alt = a.el.attrs.get('alt') ?? '';
  const data = imageDataOf(a.el, c);
  if (data === undefined) return null;
  try {
    // Attributed to the <img> itself rather than to the block that holds it
    // (`zch2.16`): a lone image is lowered by its CONTAINER's mapBoxInner, so
    // without this the scale would be reported against the enclosing block.
    return attribute(image(data, {
      width: pt(widthPx),
      height: heightPx === undefined ? undefined : pt(heightPx),
      alt: alt !== '' ? alt : undefined,
      spaceBefore,
    }), a.el, c);
  } catch (caught) { rethrowLimit(caught);
    // buildImageXObject rejects anything that is not JPEG or PNG. The report
    // has to survive that rather than letting the throw escape a mapper whose
    // whole contract is that damage is a value.
    return null;
  }
}

/** The CSS used size of an `<img>`, in POINTS.
 *
 *  Stated width/height win; otherwise the intrinsic pixel size is read as CSS
 *  px, with the aspect preserved when only one is stated. The `x 0.75` px->pt
 *  conversion happens HERE and nowhere else, which is CLAUDE.md's rule. */
function atomicBox(
  a: AtomicInline, data: Uint8Array,
): { width: number; height: number } | undefined {
  const nat = imageSize(data);
  if (nat === undefined || nat.width <= 0 || nat.height <= 0) return undefined;
  const s = a.style;
  const wPx = s.width === 'auto' ? undefined : fixedPx(s.width);
  const hPx = s.height === 'auto' ? undefined : fixedPx(s.height);
  const aspect = nat.height / nat.width;
  let w = wPx ?? (hPx !== undefined ? hPx / aspect : nat.width);
  let h = hPx ?? (wPx !== undefined ? wPx * aspect : nat.height);
  if (!(w > 0) || !(h > 0)) { w = nat.width; h = nat.height; }
  return { width: pt(w), height: pt(h) };
}

/** zch2.11 implements these three and nothing else; cssinline.ts reports any
 *  other value, so mapping it to baseline here is a fallback rather than a
 *  silent substitution. */
const ALIGN_OF: Record<string, 'baseline' | 'top' | 'bottom'> = {
  baseline: 'baseline', top: 'top', bottom: 'bottom',
};

/** Resolve inline images and independent formatting contexts. */
function atomicsOf(
  content: { runs: TextRun[]; atomics: AtomicInline[] }, width: number, c: Ctx,
): BlockAtomic[] {
  const out: BlockAtomic[] = [];
  for (const a of content.atomics) {
    if (a.kind === 'flex') {
      out.push(inlineFlex(a, width, c));
      continue;
    }
    const src = a.el.attrs.get('src') ?? '';
    const data = imageDataOf(a.el, c);
    const box = data === undefined ? undefined : atomicBox(a, data);
    if (data === undefined || box === undefined) {
      c.skipped.push({ el: a.el, kind: 'dropped', construct: 'image', detail: src });
      continue;
    }
    out.push({
      beforeRun: a.beforeRun, built: buildImageXObject(data), width: box.width, height: box.height,
      align: ALIGN_OF[a.style.verticalAlign] ?? 'baseline',
    });
  }
  return out;
}

/** Is this inline content ONE atomic and nothing else that draws?
 *
 *  MEANINGFUL matters: cssinline.ts filters only `text !== ''`, so
 *  `<p>\n  <img>\n</p>` arrives with whitespace runs either side of the
 *  atomic, and a naive "no runs" test would report the commonest formatting
 *  of an image in real markup. mdflow.ts's `loneImage` says the same thing as
 *  "ignoring surrounding whitespace". */
function loneAtomic(
  content: { runs: TextRun[]; atomics: AtomicInline[] },
): AtomicInline | null {
  if (content.atomics.length !== 1) return null;
  return content.runs.every((r) => r.text.trim() === '') ? content.atomics[0] : null;
}


/** height / width from a `viewBox`, or undefined when there is none to read. */
function svgAspect(el: HtmlElement): number | undefined {
  const vb = el.attrs.get('viewBox');
  if (vb === undefined) return undefined;
  const n = vb.trim().split(/[\s,]+/).map(Number);
  if (n.length !== 4 || !n.every((v) => Number.isFinite(v))) return undefined;
  return n[2] > 0 && n[3] > 0 ? n[3] / n[2] : undefined;
}

/** A `width`/`height` ATTRIBUTE on an `<svg>`, in px; a percentage resolves
 *  against the containing block, which is what Chrome does — measured. */
function svgAttrPx(el: HtmlElement, which: 'width' | 'height', cw: number): number | undefined {
  const v = el.attrs.get(which);
  if (v === undefined) return undefined;
  const pct = /^\s*([0-9.]+)\s*%\s*$/.exec(v);
  if (pct) return (parseFloat(pct[1]) / 100) * cw;
  const f = parseFloat(v);
  return Number.isFinite(f) && f > 0 ? f : undefined;
}

/** The CSS used size of an inline `<svg>`, in POINTS.
 *
 *  MEASURED against Chrome/152 — the table in
 *  docs/superpowers/specs/2026-09-02-inline-svg-design.md. CSS wins; then the
 *  element's own width/height attributes; then, with a viewBox to give an
 *  aspect ratio, FILL the available width and take the height from it; then
 *  300x150.
 *
 *  The viewBox row is the counter-intuitive one and the reason this is measured
 *  rather than reasoned about: `<svg viewBox="0 0 100 50">` with no width or
 *  height is 800x400 in an 800px container, NOT a small default box. The
 *  300x150 default applies only when there is no aspect ratio to work from. */
function svgBox(a: AtomicInline, availPx: number): { width: number; height: number } {
  const s = a.style;
  const aspect = svgAspect(a.el);
  const cssW = s.width === 'auto' ? undefined : fixedPx(s.width);
  const cssH = s.height === 'auto' ? undefined : fixedPx(s.height);
  const w = cssW ?? svgAttrPx(a.el, 'width', availPx)
    ?? (aspect !== undefined ? availPx : 300);
  const h = cssH ?? svgAttrPx(a.el, 'height', availPx)
    ?? (aspect !== undefined ? w * aspect : 150);
  return { width: pt(Math.max(0, w)), height: pt(Math.max(0, h)) };
}

/** The figure for a lone inline `<svg>`, or null when it could not be imported.
 *  Reported by the caller either way. */
function svgElement(
  a: AtomicInline, availPx: number, spaceBefore: number, c: Ctx,
): FlowElement[] | null {
  if (c.renderSvg === undefined) return null;
  const { width, height } = svgBox(a, availPx);
  if (!(width > 0) || !(height > 0)) return null;
  const built = c.renderSvg(serializeSvg(a.el), [width, height]);
  if (built === undefined) return null;
  for (const nameOf of built.skipped) {
    c.skipped.push({ el: a.el, kind: 'degraded', construct: 'svg', detail: nameOf });
  }
  // Rasterizing draws correctly but is resolution-bound and its text stops
  // being extractable — "drawn, but not as specified", which is `degraded`.
  for (const nameOf of built.rasterized) {
    c.skipped.push({ el: a.el, kind: 'degraded', construct: 'svg', detail: nameOf });
  }
  const fig = svgFigure(built, [width, height]);
  return [{ ...fig, spaceBefore, spaceAfter: 0 }];
}
/** A colour that paints nothing is absent, not black at alpha 0. */
function paintColor(c: ComputedStyle['backgroundColor']): [number, number, number] | undefined {
  return c.a > 0 ? [c.rgb[0], c.rgb[1], c.rgb[2]] : undefined;
}

/** An edge whose style is `none`/`hidden` has a USED width of 0 — CSS 2.1
 *  §8.5.3, the rule cssresolve.ts already applies to the insets. The initial
 *  border-style is `none` and the initial width `medium` (3px), so without
 *  this every box in every document grows a 3px border. */
function edgeOf(
  width: number, style: ComputedStyle['borderTopStyle'], color: ComputedStyle['borderTopColor'],
): FrameEdge | undefined {
  if (style === 'none' || style === 'hidden' || !(width > 0)) return undefined;
  const c = paintColor(color);
  return c === undefined ? undefined : { width: pt(width), color: c };
}

/** A computed LengthPct as boxpaint's Len, crossing px -> pt here (the one
 *  crossing). A math expression is sampled at basis 0 and 100 — exact for
 *  calc(), whose value is linear in the basis, and an approximation for
 *  min()/max(), which is recorded rather than chased. */
function lenPt(v: LengthPct): Len {
  if (!('expr' in v)) return { abs: v.px * PT_PER_PX, frac: v.pct / 100 };
  const a = resolveLengthPct(v, 0), b = resolveLengthPct(v, 100);
  return { abs: a * PT_PER_PX, frac: (b - a) / 100 };
}

/** The corner radii, or undefined when every corner is square — which keeps
 *  a plain box's frame object exactly what it was (v9j3.4). */
function radiiOf(s: ComputedStyle): CornerSpec[] | undefined {
  const c = [s.borderTopLeftRadius, s.borderTopRightRadius, s.borderBottomRightRadius, s.borderBottomLeftRadius];
  if (c.every(([h, v]) => fixedPx(h) === 0 || fixedPx(v) === 0)) return undefined;
  return c.map(([h, v]) => ({ x: lenPt(h), y: lenPt(v) }));
}

/** The background layer (v9j3.4). An image resolves through a data: URI or
 *  the caller's resolveImage; one that will not is reported ONCE, here, and
 *  the box's colour still paints. An anonymous box (no element) paints no
 *  background of its own: CSS paints the element's box, not its wrappers. */
function layerOf(s: ComputedStyle, el: HtmlElement | null, c: Ctx): BoxFrame['layer'] {
  const img = s.backgroundImage;
  if (img.kind === 'none' || el === null) return undefined;
  const layer: BgLayer = {
    size: s.backgroundSize === 'cover' || s.backgroundSize === 'contain' ? s.backgroundSize
      : [s.backgroundSize[0] === 'auto' ? 'auto' : lenPt(s.backgroundSize[0]),
        s.backgroundSize[1] === 'auto' ? 'auto' : lenPt(s.backgroundSize[1])],
    posX: lenPt(s.backgroundPositionX), posY: lenPt(s.backgroundPositionY),
    repeatX: s.backgroundRepeat[0] === 'repeat', repeatY: s.backgroundRepeat[1] === 'repeat',
  };
  if (img.kind === 'url') {
    if (!c.backgroundImages.has(el)) {
      const data = decodeDataUri(img.url) ?? c.resolveImage?.(img.url, '');
      let built: BuiltImage | undefined;
      if (data !== undefined) {
        try { built = buildImageXObject(data); } catch (caught) { rethrowLimit(caught); }
      }
      c.backgroundImages.set(el, built);
    }
    const built = c.backgroundImages.get(el);
    const w = built?.stream.dict.get('Width'), h = built?.stream.dict.get('Height');
    if (built === undefined || typeof w !== 'number' || typeof h !== 'number') {
      c.skipped.push({ el, kind: 'dropped', construct: 'image', detail: `background-image: ${img.url}` });
      return undefined;
    }
    return { source: { kind: 'image', built, width: w * PT_PER_PX, height: h * PT_PER_PX }, layer };
  }
  const stops = img.stops.map((st) => ({
    color: st.color.rgb, alpha: st.color.a, ...(st.pos !== undefined ? { pos: lenPt(st.pos) } : {}),
  }));
  const g: GradientSpec = img.kind === 'linear'
    ? { kind: 'linear', ...(img.to !== undefined ? { to: img.to } : { angle: img.angle ?? 180 }), stops }
    : { kind: 'radial', shape: img.shape,
      extent: Array.isArray(img.extent) ? { rx: lenPt(img.extent[0]), ry: lenPt(img.extent[1]) } : img.extent,
      at: [lenPt(img.at[0]), lenPt(img.at[1])], stops };
  return { source: { kind: 'gradient', g }, layer };
}

/** The frame for one resolved box, in POINTS. */
function frameOf(r: ResolvedBox, c: Ctx): BoxFrame {
  const s = r.box.style;
  const radii = radiiOf(s);
  const layer = layerOf(s, r.box.el, c);
  return {
    ...(radii !== undefined ? { radii } : {}),
    ...(layer !== undefined ? { layer } : {}),
    marginLeft: pt(r.marginLeft),
    marginRight: pt(r.marginRight),
    insetLeft: pt(r.insetLeft),
    insetRight: pt(r.insetRight),
    insetTop: pt(r.insetTop),
    insetBottom: pt(r.insetBottom),
    background: paintColor(s.backgroundColor),
    borderTop: edgeOf(s.borderTopWidth, s.borderTopStyle, s.borderTopColor),
    borderRight: edgeOf(s.borderRightWidth, s.borderRightStyle, s.borderRightColor),
    borderBottom: edgeOf(s.borderBottomWidth, s.borderBottomStyle, s.borderBottomColor),
    borderLeft: edgeOf(s.borderLeftWidth, s.borderLeftStyle, s.borderLeftColor),
    minHeight: pt(r.minHeight),
    sliceBottomOnContinuation: s.display === 'flex' && flexAxes(s).row,
  };
}

/** CSS `start`/`end` are writing-mode relative; this stack is LTR only. */
function alignOf(a: ComputedStyle['textAlign']): FlowParagraphOptions['align'] {
  if (a === 'start') return 'left';
  if (a === 'end') return 'right';
  return a;
}

/** Baseline-to-baseline distance in POINTS, or undefined for the builder's
 *  own 1.2x default. A NUMBER line-height multiplies the element's own font
 *  size; a px one is already absolute. */
function leadingOf(s: ComputedStyle): number | undefined {
  if (s.lineHeight === 'normal') return undefined;
  if ('number' in s.lineHeight) return pt(s.lineHeight.number * s.fontSize);
  return pt(s.lineHeight.px);
}

/** Every run's fontSize crosses the px -> pt boundary here. cssinline.ts
 *  emits px because it reads ComputedStyle.fontSize directly. */
function scaleRuns(runs: TextRun[]): TextRun[] {
  return runs.map((r) => (
    r.fontSize === undefined ? r : { ...r, fontSize: pt(r.fontSize) }));
}

function clearOf(c: ComputedStyle['clear']): FlowClear | undefined {
  return c === 'none' ? undefined : c;
}

/** The heading level an element states, or 0. A DOM fact rather than a CSS
 *  one: no computed property says "this is a heading". */
function headingLevel(el: HtmlElement | null): number {
  if (el === null || el.ns !== 'html') return 0;
  const m = /^h([1-6])$/.exec(el.name);
  return m === null ? 0 : Number(m[1]);
}

/** The word-wrapped element for one inline formatting context.
 *
 *  A heading goes through `heading()` with the cascade's font and size passed
 *  EXPLICITLY, so the builder's own defaults (Helvetica-Bold, and
 *  24/18/14/12/10/8 by level) never double-apply on top of the UA sheet's.
 *  What that buys is exactly what `paragraph()` cannot give: /H1../H6 in a
 *  tagged flow, and keepWithNextEligible so a heading is not orphaned at the
 *  foot of a column. Both are SILENT losses — the rendering is identical. */
function textElement(
  runs: TextRun[], el: HtmlElement | null, style: ComputedStyle,
  atomics: BlockAtomic[] | undefined, c: Ctx,
): FlowElement[] {
  // Blame is at BLOCK granularity: the builder sees the <p>, not a <span>
  // inside it. That is the accepted cost of one detection site, and `detail`
  // carries the actionable half — which characters were lost.
  const onUndrawable = (u: Undrawable): void => {
    c.skipped.push({
      el, kind: u.all ? 'dropped' : 'degraded', construct: 'text', detail: u.lost,
    });
  };
  const opts: FlowParagraphOptions = {
    align: alignOf(style.textAlign),
    leading: leadingOf(style),
    onUndrawable,
  };
  const level = headingLevel(el);
  return htmlText(level, runs, level === 0 ? opts : {
    ...opts,
    font: runs[0]?.font,
    fontSize: runs[0]?.fontSize,
  }, atomics?.length ? atomics : undefined);
}

/** Map one box, floating it when it says so.
 *
 *  A float box lowers to exactly ONE wrapper element: a marker on the first of
 *  several would leave the rest in the queue to be placed a second time. That
 *  the wrapper holds a group is allowed because a float never SPLITS — see
 *  flowfloat.ts. */
function mapBox(
  r: ResolvedBox, spaceBefore: number, c: Ctx, containingHeight?: number, ordinal?: number,
): FlowElement[] {
  const { box } = r;
  if (box.float === 'none' && box.kind !== 'table' && box.style.display === 'flex' && box.content.kind === 'blocks') {
    return mapFloatAvoidingFlex(r, spaceBefore, c, containingHeight, ordinal);
  }
  const els = mapBoxElements(r, spaceBefore, c, containingHeight, ordinal);
  const side = box.float;
  if (side === 'none' || els.length === 0 || c.makeFloat === undefined)
    return attribute(els, box.el, c);
  // What the float physically occupies: border and padding exclude space too.
  const borderBoxWidth = r.contentWidth + r.insetLeft + r.insetRight;
  // CSS puts two same-side floats side by side when there is room; Flow stacks
  // them, because ActiveFloat.band is one width from the column edge and
  // insetsAt takes the MAX per side — side-by-side needs a SUM, a change to the
  // band model that AddFloatBox shares. Widths resolve at BUILD time, so the
  // divergence is knowable right here.
  const prev = c.lastFloat?.[side];
  if (prev !== undefined && prev + borderBoxWidth <= c.containingWidthPx) {
    c.skipped.push({ el: box.el, kind: 'degraded', construct: 'float', detail: side });
  }
  (c.lastFloat ??= {})[side] = borderBoxWidth;
  // spacing is the float's own margin on the CHANNEL side: the engine excludes
  // width + spacing, so a float with no margin sits flush against the text.
  const spacing = pt(side === 'left' ? r.marginRight : r.marginLeft);
  const content = c.makeFloat(els, Math.max(pt(borderBoxWidth), 1e-8), spacing,
    once(c, { el: box.el, kind: 'degraded', construct: 'float', detail: side }));
  return attribute([floatElement(els, side, content, spaceBefore, 0)], box.el, c);
}

function mapBoxElements(
  r: ResolvedBox, spaceBefore: number, c: Ctx, containingHeight?: number, ordinal?: number,
  offsetWidth = r.containingWidth ?? r.contentWidth,
): FlowElement[] {
  const box = r.box;
  const rootOverlay = box.el?.parent?.kind === 'document' && box.style.position === 'static'
    && box.style.transform.length === 0 ? box.positioned : undefined;
  const grouped = box.el !== null && (box.style.transform.length > 0 || (box.positioned?.length && !rootOverlay));
  let els = grouped ? mapPositionedBlock(r, spaceBefore, c, containingHeight, ordinal)
    : ordinal !== undefined ? mapList([r], [0], spaceBefore, c, ordinal) : mapBoxInner(r, spaceBefore, c);
  if (!grouped && box.el !== null && box.style.position === 'relative') {
    const [dx, dy] = relativeOffset(box.style, offsetWidth, containingHeight);
    els = offsetBoxes(els, pt(dx), -pt(dy));
  }
  if (rootOverlay?.length) {
    els.unshift(firstPageOverlay((width, height) =>
      rootOverlay.map((child) => absoluteItem(child, width / PT_PER_PX, height / PT_PER_PX, 0, 0, c))));
  }
  return els;
}

/** Use the containing block for percentages and the float channel for the
 *  space remaining after its edges. A fixed width (or a container minimum)
 *  can require the next, wider channel. */
function flexInChannel(r: ResolvedBox, width: number, left: number, right: number): ResolvedBox | undefined {
  const basis = r.containingWidth ?? width + left + right;
  const style = r.box.style;
  const declaredLeft = marginPx(style.marginLeft, basis);
  const declaredRight = marginPx(style.marginRight, basis);
  const leftMargin = left > 0 ? Math.max(0, (declaredLeft ?? 0) - left) : declaredLeft ?? 0;
  const rightMargin = right > 0 ? Math.max(0, (declaredRight ?? 0) - right) : declaredRight ?? 0;
  const horizontal = r.insetLeft + r.insetRight;
  const room = width - horizontal;
  const autoWidth = Math.max(0, room - leftMargin - rightMargin);
  const contentWidth = Math.max(layoutLength(style.minWidth, basis) ?? 0,
    Math.min(layoutLength(style.width, basis) ?? autoWidth, layoutLength(style.maxWidth, basis) ?? Infinity));
  if (leftMargin + contentWidth > room + 1e-8) return undefined;
  const free = room - contentWidth;
  const marginLeft = declaredLeft === undefined
    ? declaredRight === undefined ? free / 2 : Math.max(0, free - rightMargin)
    : leftMargin;
  return { ...r, containingWidth: width, contentWidth, marginLeft, marginRight: free - marginLeft };
}

function mapFloatAvoidingFlex(
  r: ResolvedBox, spaceBefore: number, c: Ctx, containingHeight?: number, ordinal?: number,
): FlowElement[] {
  const el = r.box.el;
  const reportStart = c.skipped.length;
  const lastFloat = c.lastFloat && { ...c.lastFloat };
  const normal = attribute(mapBoxElements(r, 0, c, containingHeight, ordinal), el, c);
  if (normal.length === 0) return [];
  const reported = c.skipped.slice(reportStart);
  let last: { width: number; left: number; right: number; layout: FloatBlockLayout } | undefined;
  const block = floatAvoidingBlock(({ width, besideFloat, floatInsets }) => {
    if (!besideFloat || floatInsets === undefined) return { elements: normal, width };
    const { left, right } = floatInsets;
    if (last?.width === width && last.left === left && last.right === right) return last.layout;
    const narrowed = flexInChannel(r, width / PT_PER_PX, left / PT_PER_PX, right / PT_PER_PX);
    if (narrowed === undefined) return undefined;
    const next = { ...c, skipped: [] as NotRendered[], lastFloat: lastFloat && { ...lastFloat } };
    const elements = attribute(mapBoxElements(narrowed, 0, next, containingHeight, ordinal, r.containingWidth), el, next);
    const layout: FloatBlockLayout = { elements, width, onPlaced: () => {
      for (const record of next.skipped) {
        if (reported.some((r) => r.el === record.el && r.kind === record.kind
          && r.construct === record.construct && r.detail === record.detail)) continue;
        reported.push(record);
        c.onNotRendered?.(record);
      }
    } };
    last = { width, left, right, layout };
    return layout;
  }, { spaceBefore, clear: clearOf(r.box.clear) });
  return attribute([block], el, c);
}

/** Give every element this box produced a channel back for the two compromises
 *  the ENGINE decides (`zch2.16`): a scale and an overflow cannot be predicted
 *  here, since this module knows the container WIDTH and never the column
 *  HEIGHT.
 *
 *  Only an element NOBODY has claimed is attributed, and that is the whole
 *  rule: `mapBox` recurses, so a child's elements are already tagged by the
 *  time its ancestors run — assigning unconditionally lets the outermost box
 *  win and every compromise in the document is reported against `<html>`. */
function attribute(
  els: FlowElement[], el: HtmlElement | null, c: Ctx,
): FlowElement[] {
  const scaled = once(c, {
    el, kind: 'degraded', construct: 'image', detail: 'scaled-to-fit',
  });
  const overflowed = once(c, { el, kind: 'degraded', construct: 'overflow' });
  const squeezed = once(c, { el, kind: 'degraded', construct: 'squeezed' });
  for (const el of els) {
    if (el.onCompromise !== undefined) continue;
    el.onCompromise = (how) => {
      (how === 'scaled' ? scaled : how === 'squeezed' ? squeezed : overflowed)();
    };
  }
  return els;
}

/** A one-shot report: the engine may fire a callback more than once for one
 *  box (a retry after a column advance does), and one box is one record. */
function once(c: Ctx, r: NotRendered): () => void {
  let done = false;
  return () => {
    if (done) return;
    done = true;
    c.onNotRendered?.(r);
  };
}

/** Map one box to the elements its subtree produces, already framed. */
function mapBoxInner(
  r: ResolvedBox, spaceBefore: number, c: Ctx, unframed = false, allocatedHeight?: number,
): FlowElement[] {
  const box = r.box;

  if (box.kind === 'table') {
    const els: FlowElement[] = [];
    // A caption is ordinary block content emitted BEFORE the table:
    // TableBuilder has no caption vocabulary, and dropping it loses its text.
    // Resolved HERE rather than through mapSiblings so the table's own
    // collapsed gap lands on whichever of the two comes first; mapSiblings
    // zeroes the gap above its first box, which would drop it.
    if (box.caption !== null) {
      const [cr] = resolveBoxes([box.caption], r.contentWidth);
      els.push(...mapBox(cr, spaceBefore, c));
    }
    const built = buildTable(box, { toPt: pt, scaleRuns, skipped: c.skipped });
    // A table with no rows builds nothing, and the caller carries its gap
    // forward exactly as it does for any other box that produced no element.
    if (built !== null) {
      els.push(...table(built, {
        // A cell never passes through the shared flow builders, so `table()`
        // walks them itself — one site, shared with Markdown and a hand-built
        // Flow, rather than a copy of the walk in each mapper.
        onUndrawable: (u) => {
          c.skipped.push({
            el: box.el, kind: u.all ? 'dropped' : 'degraded',
            construct: 'text', detail: u.lost,
          });
        },
        width: pt(r.contentWidth),
        spaceBefore: els.length === 0 ? spaceBefore : 0,
        clear: clearOf(box.clear),
      }));
    }
    return els;
  }

  const style = box.style;
  const spacing = { spaceBefore, clear: clearOf(box.clear) };
  const wrap = (elements: FlowElement[], framed = r): FlowElement[] =>
    unframed ? elements : frameBoxes(elements, frameOf(framed, c), spacing);

  if (box.control !== undefined) {
    const height = allocatedHeight ?? layoutLength(style.height) ?? style.fontSize;
    if (r.contentWidth <= 0 || height <= 0) return [];
    return wrap([widgetElement(box.control, pt(height), {
      fontSize: pt(style.fontSize), textColor: paintColor(style.color),
      backgroundColor: paintColor(style.backgroundColor) ?? [1, 1, 1],
    }, c.nextFieldName)], { ...r, minHeight: 0 });
  }
  if ((style.display === 'flex' || style.display === 'inline-flex') && box.content.kind === 'blocks') {
    return wrap(mapFlex(r, box.content.children, c, allocatedHeight), { ...r, minHeight: 0 });
  }
  if (style.display === 'grid' && box.content.kind === 'blocks') {
    return wrap(mapGrid(r, box.content.children, c, allocatedHeight), { ...r, minHeight: 0 });
  }

  if (box.content.kind === 'inline') {
    // A LONE image is a figure and renders. One sharing its line with text is
    // zch2.11's: layoutRuns cannot place an atomic inside a line, so the text
    // renders and the picture is reported.
    const lone = loneAtomic(box.content);
    if (lone !== null && lone.kind === 'svg') {
      // A lone inline <svg> is a figure and renders through the SVG importer
      // (zch2.12). One sharing its line with text is reported below, the same
      // rule zch2.11 applies to an image.
      const els = svgElement(lone, r.contentWidth, spaceBefore, c);
      if (els !== null) return wrap(els);
      c.skipped.push({ el: lone.el, kind: 'dropped', construct: 'svg' });
      return [];
    }
    if (lone?.kind === 'image') {
      const els = imageElement(lone, r.contentWidth, spaceBefore, c);
      if (els !== null) return wrap(els);
      // It did not resolve. Report it HERE and fall through to the text with
      // NO atomics: atomicsOf would ask the resolver for the same src a
      // second time, and a caller that counts its calls (or fetches) would
      // see the work done twice.
      c.skipped.push({
        el: lone.el, kind: 'dropped', construct: 'image',
        detail: lone.el.attrs.get('src') ?? '',
      });
      const loneRuns = scaleRuns(box.content.runs);
      if (loneRuns.length === 0) return [];
      return wrap(textElement(loneRuns, box.el, style, undefined, c));
    }
    // Not a lone image: each atomic that resolves rides the paragraph as an
    // inline box (zch2.11), and only the ones we cannot resolve are reported.
    const atomics = atomicsOf(box.content, r.contentWidth, c);
    const runs = scaleRuns(box.content.runs);
    // (v9j3.4) Through frameBoxes, which keeps an empty box that still paints.
    if (runs.length === 0 && atomics.length === 0) return wrap([]);
    return wrap(textElement(runs, box.el, style, atomics, c));
  }

  // A block container: its children flatten, each wrapped in THIS box's frame.
  const kids = mapSiblings(box.content.children, r.contentWidth, c, allocatedHeight ?? layoutLength(style.height));
  return wrap(kids);
}

function layoutLength(
  value: LengthPct | 'auto' | 'none' | 'content' | '0%', basis?: number,
): number | undefined {
  if (value === '0%') return basis === undefined ? undefined : 0;
  if (typeof value === 'string') return undefined;
  const n = basis === undefined ? fixedPx(value) : resolveLengthPct(value, basis);
  return n !== undefined && Number.isFinite(n) ? Math.max(0, n) : undefined;
}

/** Intrinsic CSS-pixel widths used by flex items and grid tracks. */
function intrinsicWidth(box: BoxNode, width: number, c: Ctx): { min: number; max: number } {
  if (box.kind === 'table') return { min: 0, max: width };
  if (box.content.kind === 'inline') {
    const runs = box.content.runs;
    const atomics = box.content.atomics.map((atomic) => {
      if (atomic.kind === 'flex') return { width: inlineFlexWidth(atomic.box, width, c).outerWidth };
      const stated = layoutLength(atomic.style.width, width);
      if (stated !== undefined) return { width: stated };
      if (atomic.kind === 'svg') return { width: svgBox(atomic, width).width };
      const bytes = imageDataOf(atomic.el, c);
      const measured = bytes === undefined ? undefined : atomicBox(atomic, bytes);
      return { width: measured === undefined ? 0 : measured.width / PT_PER_PX };
    });
    const { longestWord, longestLine } = textExtents(runs, runs[0]?.font ?? 'Helvetica', box.style.fontSize, atomics);
    const unwrapped = box.style.whiteSpace === 'nowrap' || box.style.whiteSpace === 'pre';
    return { min: unwrapped ? longestLine : longestWord, max: longestLine };
  }
  if (box.style.display === 'grid') {
    const grid = placeGrid(box.content.children, box.style, (child) => child.style);
    if (grid.columns.length === 0) return { min: 0, max: 0 };
    const contributions = grid.areas.map((area) => columnContribution(area, width, c));
    const gap = layoutLength(box.style.columnGap) ?? 0;
    const min = sizeGridTracks(grid.columns, contributions, 0, gap, 'start');
    const max = sizeGridTracks(grid.columns, contributions, undefined, gap, 'start');
    return { min: min.interval(0, grid.columns.length)[1], max: max.used };
  }
  let min = 0;
  let max = 0;
  const horizontal = (box.style.display === 'flex' || box.style.display === 'inline-flex') && flexAxes(box.style).row;
  const singleLine = horizontal && box.style.flexWrap === 'nowrap';
  for (const child of box.content.children) {
    const sizes = intrinsicWidth(child, width, c);
    const stated = layoutLength(child.style.width);
    const insets = resolveInsets(child.style, width);
    const extra = insets.insetLeft + insets.insetRight
      + (marginPx(child.style.marginLeft, width) ?? 0) + (marginPx(child.style.marginRight, width) ?? 0);
    const childMin = (stated ?? sizes.min) + extra;
    min = singleLine ? min + childMin : Math.max(min, childMin);
    const childMax = (stated ?? sizes.max) + extra;
    max = horizontal ? max + childMax : Math.max(max, childMax);
  }
  if (horizontal) {
    const gaps = Math.max(0, box.content.children.length - 1) * (layoutLength(box.style.columnGap) ?? 0);
    max += gaps;
    if (singleLine) min += gaps;
  }
  return { min, max };
}

function inlineFlexWidth(box: BoxNode, width: number, c: Ctx) {
  const s = box.style;
  const insets = resolveInsets(s, width);
  const left = marginPx(s.marginLeft, width) ?? 0;
  const right = marginPx(s.marginRight, width) ?? 0;
  const horizontal = insets.insetLeft + insets.insetRight;
  const available = Math.max(0, width - left - right - horizontal);
  const intrinsic = intrinsicWidth(box, width, c);
  const natural = Math.max(intrinsic.min, Math.min(available, intrinsic.max));
  const contentWidth = Math.max(layoutLength(s.minWidth, width) ?? 0,
    Math.min(layoutLength(s.maxWidth, width) ?? Infinity, layoutLength(s.width, width) ?? natural));
  return { insets, left, contentWidth, outerWidth: Math.max(0, left + contentWidth + horizontal + right) };
}

function inlineFlex(a: Extract<AtomicInline, { kind: 'flex' }>, width: number, c: Ctx): BlockAtomic {
  const { style, box } = a;
  const { insets, left, contentWidth, outerWidth } = inlineFlexWidth(box, width, c);
  const top = marginPx(style.marginTop, width) ?? 0;
  const bottom = marginPx(style.marginBottom, width) ?? 0;
  const value = layoutItem(box, insets, c);
  const height = Math.max(layoutLength(style.minHeight) ?? 0,
    Math.min(layoutLength(style.maxHeight) ?? Infinity, layoutLength(style.height) ?? value.prepare(contentWidth).height));
  const placed = positionedItem({
    value, x: left, y: top,
    width: contentWidth + insets.insetLeft + insets.insetRight,
    height: height + insets.insetTop + insets.insetBottom,
  }, width, undefined, c);
  const offsets = measureElementBaselines(placed.elements, placed.contentWidth);
  const baseline = placed.y + (offsets ? placed.frame.insetTop + offsets[0] : placed.height);
  return {
    beforeRun: a.beforeRun, width: pt(outerWidth), height: Math.max(0, placed.y + placed.height + pt(bottom)),
    align: ALIGN_OF[style.verticalAlign] ?? 'baseline', baseline,
    paint: inlinePositionedBox(placed, once(c, { el: a.el, kind: 'degraded', construct: 'overflow' })),
  };
}

interface PreparedLayoutContent {
  elements: FlowElement[];
  width: number;
  height: number;
  skipped: NotRendered[];
}

interface PreparedLayoutItem {
  box: BoxNode;
  prepare(width: number, height?: number): PreparedLayoutContent;
  frame: BoxFrame;
}

function layoutItem(
  box: BoxNode, insets: ReturnType<typeof resolveInsets>, c: Ctx, start?: number,
): PreparedLayoutItem {
  const s = box.style;
  const control = box.kind !== 'table' && box.control !== undefined;
  const lone = box.kind !== 'table' && box.content.kind === 'inline' ? loneAtomic(box.content) : null;
  const raster = lone?.kind === 'image' && lone.el === box.el ? lone : undefined;
  const item = { box, ...insets, marginLeft: 0, marginRight: 0, marginTop: 0, marginBottom: 0, minHeight: 0 };
  const preparations = new Map<number, PreparedLayoutContent>();
  const prepare = (w: number, h?: number) => {
    w = Math.max(0, w);
    if (control && w === 0) return { elements: [], width: 0, height: 0, skipped: [] };
    const known = preparations.get(w);
    const needsHeight = (raster !== undefined || control || s.display === 'flex' || s.display === 'inline-flex' || s.display === 'grid') && h !== undefined
      && (known === undefined || Math.abs(h - known.height) > 1e-8);
    if (known !== undefined && !needsHeight) return known;
    const next = { ...c, skipped: [] as NotRendered[] };
    if (raster !== undefined && (w === 0 || needsHeight)) {
      const elements = w > 0 && (h ?? 0) > 0 ? imageElement(raster, w, 0, next, h) : [];
      if (w === 0 && imageDataOf(raster.el, c) === undefined) {
        next.skipped.push({ el: raster.el, kind: 'dropped', construct: 'image',
          detail: raster.el.attrs.get('src') ?? '' });
      }
      if (elements !== null) return { elements, width: pt(w), height: h ?? 0, skipped: next.skipped };
    }
    // Text can overflow a zero-width item. Use a positive layout width
    // without changing the item's border box or its siblings' positions.
    const contentWidth = w > 0 ? w : MIN_CONTENT_WIDTH / PT_PER_PX;
    const resolved = { ...item, contentWidth };
    const mapped = start !== undefined && s.listStyleType !== 'none'
      ? mapList([resolved], [0], 0, next, start) : mapBoxInner(resolved, 0, next, true, h);
    const elements = attribute(mapped, box.el, next);
    const prepared = {
      elements, width: pt(contentWidth), height: measureElements(elements, pt(contentWidth)) / PT_PER_PX,
      skipped: next.skipped,
    };
    if (h === undefined) preparations.set(w, prepared);
    return prepared;
  };
  return { box, prepare, frame: frameOf({ ...item, contentWidth: 0 }, c) };
}

function flexGeometry(r: ResolvedBox, children: BoxNode[], c: Ctx, allocatedHeight?: number) {
  const style = r.box.style;
  const axes = flexAxes(style);
  const { row, reverse, wrapReverse } = axes;
  const width = r.contentWidth;
  const minContainerHeight = layoutLength(style.minHeight) ?? 0;
  const maxContainerHeight = layoutLength(style.maxHeight) ?? Infinity;
  const stated = layoutLength(style.height);
  const height = allocatedHeight ?? (stated === undefined ? undefined
    : Math.max(minContainerHeight, Math.min(stated, maxContainerHeight)));
  const mainSize = row ? width : height;
  const rowGap = layoutLength(style.rowGap, height) ?? 0;
  const columnGap = layoutLength(style.columnGap, width) ?? 0;

  let listIndex = 0;
  const items = children.map((box): FlexItem<PreparedLayoutItem> => {
    const s = box.style;
    const insets = resolveInsets(s, width);
    const horizontal = insets.insetLeft + insets.insetRight;
    const vertical = insets.insetTop + insets.insetBottom;
    const left = marginPx(s.marginLeft, width), right = marginPx(s.marginRight, width);
    const top = marginPx(s.marginTop, width), bottom = marginPx(s.marginBottom, width);
    const [mainStart, mainEnd] = row ? [left, right] : [top, bottom];
    const [crossStart, crossEnd] = row ? [top, bottom] : [left, right];
    const align = s.alignSelf === 'auto' ? style.alignItems : s.alignSelf;
    const statedWidth = layoutLength(s.width, width);
    const statedHeight = layoutLength(s.height, height);
    const minWidth = layoutLength(s.minWidth, width);
    const minHeight = layoutLength(s.minHeight, height);
    const maxWidth = layoutLength(s.maxWidth, width) ?? Infinity;
    const maxHeight = layoutLength(s.maxHeight, height) ?? Infinity;
    const intrinsic = intrinsicWidth(box, width, c);
    const start = box.kind === 'list-item' ? listStart(box) + listIndex++ : undefined;
    const item = layoutItem(box, insets, c, start);
    const { prepare } = item;

    // A non-wrapping column has a definite cross size. Measure its items at
    // that width when stretched, or at their fit-content width otherwise.
    const available = Math.max(0, width - horizontal - (left ?? 0) - (right ?? 0));
    const stretches = (align === 'normal' || align === 'stretch') && left !== undefined && right !== undefined;
    const autoWidth = stretches && !axes.wrap ? available : Math.max(intrinsic.min, Math.min(available, intrinsic.max));
    const columnWidth = Math.max(minWidth ?? 0, Math.min(maxWidth, statedWidth ?? autoWidth));
    const naturalMain = row ? intrinsic.max : prepare(columnWidth).height;
    const minimum = row
      ? minWidth ?? Math.min(intrinsic.min, statedWidth ?? Infinity, maxWidth)
      : minHeight ?? Math.min(naturalMain, statedHeight ?? Infinity, maxHeight);
    const mainProperty = row ? statedWidth : statedHeight;
    const basis = layoutLength(s.flexBasis, mainSize)
      ?? (s.flexBasis === 'auto' ? mainProperty : undefined) ?? naturalMain;

    return {
      value: item,
      order: s.order, grow: s.flexGrow, shrink: s.flexShrink, basis,
      min: minimum, max: row ? maxWidth : maxHeight,
      mainInsets: row ? horizontal : vertical,
      crossInsets: row ? vertical : horizontal,
      mainMargins: reverse ? [mainEnd, mainStart] : [mainStart, mainEnd],
      crossMargins: wrapReverse ? [crossEnd, crossStart] : [crossStart, crossEnd],
      align,
      crossSize: (main) => {
        const stated = row ? statedHeight : statedWidth;
        const min = (row ? minHeight : minWidth) ?? 0;
        const max = row ? maxHeight : maxWidth;
        const content = row ? prepare(main) : undefined;
        const natural = content?.height ?? columnWidth;
        const offsets = content !== undefined && (align === 'baseline' || align === 'last baseline')
          ? measureElementBaselines(content.elements, content.width) : undefined;
        const baselines = offsets && [
          insets.insetTop + offsets[0] / PT_PER_PX,
          insets.insetTop + offsets[1] / PT_PER_PX,
        ] as const;
        return { min, max, auto: stated === undefined, size: Math.max(min, Math.min(max, stated ?? natural)), baselines };
      },
    };
  });
  return layoutFlex(items, style, axes, width, height,
    row ? columnGap : rowGap, row ? rowGap : columnGap, minContainerHeight, maxContainerHeight);
}

function mapFlex(r: ResolvedBox, children: BoxNode[], c: Ctx, allocatedHeight?: number): FlowElement[] {
  const layout = flexGeometry(r, children, c, allocatedHeight);
  return positionLayoutItems(layout.rects, r.contentWidth, layout.height, c, undefined, flexAxes(r.box.style).row);
}

interface LayoutRect {
  value: PreparedLayoutItem;
  x: number;
  y: number;
  width: number;
  height: number;
  containingWidth?: number;
  row?: { top: number; height: number };
  baselineGroup?: 0 | 1;
}

function positionLayoutItems(
  rects: LayoutRect[], width: number, height: number, c: Ctx, rows?: { top: number; height: number }[],
  fragmentRows = false,
): FlowElement[] {
  return positionedBoxes(rects.map((rect) => positionedItem(rect, rect.containingWidth ?? width, rect.row?.height ?? height, c)),
    pt(width), pt(height), rows?.map((row) => ({ top: pt(row.top), height: pt(row.height) })), { fragmentRows });
}

function insetOffset(value: ComputedStyle['left'], basis?: number): number | undefined {
  if (value === 'auto') return undefined;
  const offset = basis === undefined ? fixedPx(value) : resolveLengthPct(value, basis);
  return offset !== undefined && Number.isFinite(offset) ? offset : undefined;
}

function relativeOffset(style: ComputedStyle, width: number, height?: number): [number, number] {
  return [
    insetOffset(style.left, width) ?? -(insetOffset(style.right, width) ?? 0),
    insetOffset(style.top, height) ?? -(insetOffset(style.bottom, height) ?? 0),
  ];
}

function transformFor(
  box: BoxNode, width: number, height: number, containingWidth: number, containingHeight?: number,
): PositionedBox['transform'] {
  if (box.el === null) return undefined;
  const style = box.style;
  const [dx, dy] = style.position === 'relative' ? relativeOffset(style, containingWidth, containingHeight) : [0, 0];
  if (!style.transform.length) return dx || dy ? () => translate(pt(dx), -pt(dy)) : undefined;

  let css = IDENTITY;
  for (const step of style.transform) {
    const m = 'matrix' in step ? step.matrix
      : translate(resolveLengthPct(step.translation[0], width), resolveLengthPct(step.translation[1], height));
    css = mul(m, css);
  }
  const [a, b, d, e, x, y] = css;
  if (!css.every(Number.isFinite) || a * e - b * d === 0) return () => null;
  // CSS's downward Y axis reverses the off-diagonal terms and Y translation.
  const pdf: Matrix = [a, -b, -d, e, pt(x), -pt(y)];
  const ox = pt(resolveLengthPct(style.transformOrigin[0], width));
  const oy = pt(resolveLengthPct(style.transformOrigin[1], height));
  return (left, top) => {
    const px = left + ox, py = top - oy;
    const matrix = mul(mul(translate(-px, -py), pdf), translate(px + pt(dx), py - pt(dy)));
    return matrix.every(Number.isFinite) ? matrix : null;
  };
}

function positionedItem(rect: LayoutRect, cw: number, ch: number | undefined, c: Ctx): PositionedBox {
  const { box, prepare, frame } = rect.value;
  const content = prepare(rect.width - (frame.insetLeft + frame.insetRight) / PT_PER_PX,
    Math.max(0, rect.height - (frame.insetTop + frame.insetBottom) / PT_PER_PX));
  c.skipped.push(...content.skipped);
  const style = box.style;
  const borderLeft = style.borderLeftStyle === 'none' || style.borderLeftStyle === 'hidden' ? 0 : style.borderLeftWidth;
  const borderRight = style.borderRightStyle === 'none' || style.borderRightStyle === 'hidden' ? 0 : style.borderRightWidth;
  const borderTop = style.borderTopStyle === 'none' || style.borderTopStyle === 'hidden' ? 0 : style.borderTopWidth;
  const borderBottom = style.borderBottomStyle === 'none' || style.borderBottomStyle === 'hidden' ? 0 : style.borderBottomWidth;
  const paddingWidth = Math.max(0, rect.width - borderLeft - borderRight);
  const paddingHeight = Math.max(0, rect.height - borderTop - borderBottom);
  return {
    x: pt(rect.x), y: pt(rect.y), width: pt(rect.width), height: pt(rect.height),
    row: rect.row && { top: pt(rect.row.top), height: pt(rect.row.height) },
    baselineGroup: rect.baselineGroup,
    frame, elements: content.elements, contentWidth: content.width, contentHeight: pt(content.height),
    transform: transformFor(box, rect.width, rect.height, cw, ch),
    positioned: box.positioned?.map((child) =>
      absoluteItem(child, paddingWidth, paddingHeight, borderLeft, borderTop, c)),
  };
}

function absoluteItem(box: BoxNode, cw: number, ch: number, x: number, y: number, c: Ctx): PositionedBox {
  const s = box.style;
  const insets = resolveInsets(s, cw);
  const horizontal = insets.insetLeft + insets.insetRight;
  const vertical = insets.insetTop + insets.insetBottom;
  const left = insetOffset(s.left, cw), right = insetOffset(s.right, cw);
  const top = insetOffset(s.top, ch), bottom = insetOffset(s.bottom, ch);
  const ml = marginPx(s.marginLeft, cw) ?? 0, mr = marginPx(s.marginRight, cw) ?? 0;
  const mt = marginPx(s.marginTop, cw) ?? 0, mb = marginPx(s.marginBottom, cw) ?? 0;
  const available = cw - (left ?? 0) - (right ?? 0) - horizontal - ml - mr;
  let width = layoutLength(s.width, cw);
  if (width === undefined) {
    if (left !== undefined && right !== undefined) width = available;
    else {
      const { min, max } = intrinsicWidth(box, cw, c);
      // The text is measured in CSS pixels and later wrapped in points.
      // Allow the rounding difference when it fits without reducing the room.
      width = Math.max(min, Math.min(available, max + 1e-8));
    }
  }
  width = Math.max(layoutLength(s.minWidth, cw) ?? 0, Math.min(width, layoutLength(s.maxWidth, cw) ?? Infinity));
  const value = layoutItem(box, insets, c);
  const wanted = layoutLength(s.height, ch)
    ?? (top !== undefined && bottom !== undefined ? ch - top - bottom - mt - mb - vertical : value.prepare(width).height);
  const height = Math.max(layoutLength(s.minHeight, ch) ?? 0, Math.min(wanted, layoutLength(s.maxHeight, ch) ?? Infinity));
  const w = width + horizontal, h = height + vertical;
  return positionedItem({
    value,
    x: x + (left ?? (right === undefined ? 0 : cw - right - w - ml - mr)) + ml,
    y: y + (top ?? (bottom === undefined ? 0 : ch - bottom - h - mt - mb)) + mt,
    width: w, height: h,
  }, cw, ch, c);
}

function mapPositionedBlock(
  r: ResolvedBox, spaceBefore: number, c: Ctx, containingHeight?: number, ordinal?: number,
): FlowElement[] {
  const value = layoutItem(r.box, r, c, ordinal);
  const { frame } = value;
  const width = r.contentWidth + (frame.insetLeft + frame.insetRight) / PT_PER_PX;
  const contentHeight = layoutLength(r.box.style.height, containingHeight) ?? value.prepare(r.contentWidth).height;
  const height = contentHeight + (frame.insetTop + frame.insetBottom) / PT_PER_PX;
  const containingWidth = r.containingWidth ?? width;
  const positioned = positionedItem({ value, x: r.marginLeft, y: 0, width, height }, containingWidth, containingHeight, c);
  const expectedWidth = r.box.float === 'none' ? containingWidth : width;
  return positionedBoxes([positioned], pt(expectedWidth), pt(height), [],
    { spaceBefore, clear: clearOf(r.box.clear) });
}

function columnContribution(
  area: { value: BoxNode; column: number; columns: number }, width: number, c: Ctx,
): GridContribution {
  const box = area.value;
  const s = box.style;
  const natural = intrinsicWidth(box, width, c);
  const stated = layoutLength(s.width);
  const min = layoutLength(s.minWidth);
  const max = layoutLength(s.maxWidth) ?? Infinity;
  // Percentages on the item resolve against its area after the tracks size.
  const edges = resolveInsets(s, 0);
  const extra = edges.insetLeft + edges.insetRight
    + (marginPx(s.marginLeft, 0) ?? 0) + (marginPx(s.marginRight, 0) ?? 0);
  return {
    start: area.column,
    span: area.columns,
    min: extra + Math.max(min ?? 0, Math.min(max, stated ?? natural.min)),
    max: extra + Math.max(min ?? 0, Math.min(max, stated ?? natural.max)),
    constrainedMin: extra + Math.max(min ?? 0, Math.min(max, stated ?? 0)),
  };
}

type GridAlignment = Exclude<ComputedStyle['justifySelf'] | ComputedStyle['alignSelf'], 'auto'>;

/** Place a grid item's border box inside one axis of its assigned area. */
function gridItemAxis(
  area: number, inset: number, margins: [number | undefined, number | undefined],
  align: GridAlignment, replaced: boolean,
  sizes: { stated?: number; min?: number; max?: number; natural: number },
): { offset: number; borderSize: number; contentSize: number } {
  const [before, after] = margins;
  const available = area - inset - (before ?? 0) - (after ?? 0);
  const automatic = Number(before === undefined) + Number(after === undefined);
  const stretch = automatic === 0 && (align === 'stretch' || (align === 'normal' && !replaced));
  const contentSize = Math.max(sizes.min ?? 0, Math.min(sizes.max ?? Infinity,
    sizes.stated ?? (stretch ? available : sizes.natural)));
  const borderSize = contentSize + inset;
  const free = area - borderSize - (before ?? 0) - (after ?? 0);
  const offset = (before ?? 0) + (automatic === 0
    ? gridOffset(align === 'baseline' ? 'start' : align === 'last baseline' ? 'end' : align, free)
    : before === undefined ? Math.max(0, free) / automatic : 0);
  return { offset, borderSize, contentSize };
}

function mapGrid(r: ResolvedBox, children: BoxNode[], c: Ctx, allocatedHeight?: number): FlowElement[] {
  const style = r.box.style;
  const width = r.contentWidth;
  const minHeight = layoutLength(style.minHeight) ?? 0;
  const maxHeight = layoutLength(style.maxHeight) ?? Infinity;
  const statedHeight = layoutLength(style.height);
  const height = allocatedHeight ?? (statedHeight === undefined ? undefined
    : Math.max(minHeight, Math.min(statedHeight, maxHeight)));
  const grid = placeGrid(children, style, (box) => box.style);
  const columnGap = layoutLength(style.columnGap, width) ?? 0;
  const rowGap = layoutLength(style.rowGap, height) ?? 0;
  const columnContributions = grid.areas.map((area) => columnContribution(area, width, c));
  const columns = sizeGridTracks(grid.columns, columnContributions, width, columnGap, style.justifyContent);
  const ordinal = new Map<BoxNode, number>();
  for (const box of children) if (box.kind === 'list-item') ordinal.set(box, listStart(box) + ordinal.size);

  const items = grid.areas.map((area, i) => {
    const box = area.value;
    const s = box.style;
    const [left, areaWidth] = columns.interval(area.column, area.columns);
    const insets = resolveInsets(s, areaWidth);
    const horizontal = insets.insetLeft + insets.insetRight;
    const vertical = insets.insetTop + insets.insetBottom;
    const leftMargin = marginPx(s.marginLeft, areaWidth), rightMargin = marginPx(s.marginRight, areaWidth);
    const topMargin = marginPx(s.marginTop, areaWidth), bottomMargin = marginPx(s.marginBottom, areaWidth);
    const replaced = box.el?.name === 'img' || box.el?.ns === 'svg';
    const justify = s.justifySelf === 'auto' ? style.justifyItems : s.justifySelf;
    const align = s.alignSelf === 'auto' ? style.alignItems : s.alignSelf;
    const intrinsic = columnContributions[i];
    const inlineRoom = areaWidth - horizontal - (leftMargin ?? 0) - (rightMargin ?? 0);
    const intrinsicEdges = resolveInsets(s, 0);
    const intrinsicExtra = intrinsicEdges.insetLeft + intrinsicEdges.insetRight
      + (marginPx(s.marginLeft, 0) ?? 0) + (marginPx(s.marginRight, 0) ?? 0);
    const inline = gridItemAxis(areaWidth, horizontal, [leftMargin, rightMargin], justify, replaced, {
      stated: layoutLength(s.width, areaWidth),
      min: layoutLength(s.minWidth, areaWidth),
      max: layoutLength(s.maxWidth, areaWidth),
      natural: Math.max(intrinsic.min - intrinsicExtra, Math.min(inlineRoom, intrinsic.max - intrinsicExtra)),
    });
    const value = layoutItem(box, insets, c, ordinal.get(box));
    const natural = value.prepare(inline.contentSize).height;
    const fixedHeight = layoutLength(s.height);
    const intrinsicHeight = Math.max(layoutLength(s.minHeight) ?? 0,
      Math.min(layoutLength(s.maxHeight) ?? Infinity, fixedHeight ?? natural));
    return { area, value, x: left + inline.offset, width: inline.borderSize, areaWidth, vertical, replaced,
      topMargin, bottomMargin, align, natural, intrinsicHeight };
  });
  const rowContributions = items.map(({ area, vertical, topMargin, bottomMargin, intrinsicHeight }) => {
    const s = area.value.style;
    const edges = vertical + (topMargin ?? 0) + (bottomMargin ?? 0);
    const size = intrinsicHeight + edges;
    const constrainedMin = Math.max(layoutLength(s.minHeight) ?? 0,
      Math.min(layoutLength(s.maxHeight) ?? Infinity, layoutLength(s.height) ?? 0)) + edges;
    return { start: area.row, span: area.rows, min: size, max: size, constrainedMin };
  });
  let rows = sizeGridTracks(grid.rows, rowContributions, height, rowGap, style.alignContent);
  if (height === undefined) {
    const bounded = Math.max(minHeight, Math.min(maxHeight, rows.used));
    // Cyclic percentages contribute as auto tracks and zero gaps during
    // intrinsic sizing. Resolve them against that height for placement.
    const finalGap = layoutLength(style.rowGap, bounded) ?? 0;
    const relativeTracks = grid.rows.some(({ min, max }) => [min, max].some(
      (value) => typeof value === 'object' && !('fr' in value) && fixedPx(value) === undefined));
    if (bounded !== rows.used || relativeTracks || finalGap !== rowGap)
      rows = sizeGridTracks(grid.rows, rowContributions, bounded, finalGap, style.alignContent);
  }
  const rects = items.map(({ area, value, x, width, areaWidth, vertical, replaced, topMargin, bottomMargin, align, natural }) => {
    const s = area.value.style;
    const [top, areaHeight] = rows.interval(area.row, area.rows);
    const block = gridItemAxis(areaHeight, vertical, [topMargin, bottomMargin], align, replaced, {
      stated: layoutLength(s.height, areaHeight), min: layoutLength(s.minHeight, areaHeight),
      max: layoutLength(s.maxHeight, areaHeight), natural,
    });
    return { value, x, y: top + block.offset, width, height: block.borderSize, containingWidth: areaWidth,
      row: { top, height: areaHeight } };
  });
  const rowBounds = grid.rows.map((_, i) => {
    const [top, height] = rows.interval(i, 1);
    return { top, height };
  });
  return positionLayoutItems(rects, width, rows.used, c, rowBounds);
}

/** CSS list-style-type values that NUMBER rather than bullet. */
const ORDERED_TYPES = new Set([
  'decimal', 'decimal-leading-zero', 'lower-alpha', 'upper-alpha',
  'lower-roman', 'upper-roman', 'lower-latin', 'upper-latin',
]);

/** The end of the run of consecutive list-item boxes starting at `i`. */
function listRunEnd(resolved: ResolvedBox[], i: number): number {
  let j = i;
  while (j < resolved.length && ordinaryListItem(resolved[j].box)) j += 1;
  return j;
}

function ordinaryListItem(box: BoxNode): boolean {
  return box.kind === 'list-item' && box.style.transform.length === 0
    && box.style.position === 'static' && !box.positioned?.length;
}

/** An `<ol start>` on the run's shared parent element, or 1. */
function listStart(first: BoxNode): number {
  const parent = first.el?.parent;
  if (parent === null || parent === undefined || parent.kind !== 'element') return 1;
  const raw = parent.attrs.get('start');
  const n = raw === undefined ? Number.NaN : Number.parseInt(raw, 10);
  return Number.isInteger(n) ? n : 1;
}

/** Map a RUN of consecutive list-item boxes to ONE list().
 *
 *  A run rather than an item: `list()` owns the ordinal counter, so one call
 *  per item restarts it and every marker reads "1.". Markers, the auto indent
 *  and /L > /LI > /LBody all come free, and an item's own content goes
 *  through the SAME builders a standalone box would — which is what makes a
 *  nested list arrive as an ordinary element in `blocks` and need no second
 *  path. */
function mapList(
  run: ResolvedBox[], gaps: number[], spaceBefore: number, c: Ctx, start = listStart(run[0].box),
): FlowElement[] {
  const first = run[0];
  const style = first.box.style;
  const atomics = new Map<FlowListItem, BlockAtomic[]>();
  const items: FlowListItem[] = run.map((r, i) => {
    // gaps[0] belongs to the whole list; the later ones space the items.
    const item: FlowListItem = { spaceBefore: i === 0 ? 0 : pt(gaps[i]) };
    const box = r.box;
    // A table cannot carry display:list-item, so this run holds BlockBoxes
    // only; the guard narrows the type rather than claiming anything.
    if (box.kind === 'table') { item.text = ''; return item; }
    if (box.content.kind === 'inline') {
      if (box.content.atomics.some(a => a.kind === 'flex')) {
        atomics.set(item, atomicsOf(box.content, r.contentWidth, c));
        item.text = scaleRuns(box.content.runs);
        return item;
      }
      for (const a of box.content.atomics) {
        c.skipped.push({
          el: a.el, kind: 'dropped', construct: 'image',
          detail: a.el.attrs.get('src') ?? '',
        });
      }
      const runs = scaleRuns(box.content.runs);
      // An item must carry `text` or `blocks`; '' is the empty-item spelling.
      item.text = runs.length > 0 ? runs : '';
      return item;
    }
    // `blocks` ALONE — setting `text: ''` beside it emits an extra empty text
    // element which then owns the marker, so an item opening with a nested
    // list would draw its marker on a blank line.
    const blocks = mapSiblings(box.content.children, r.contentWidth, c);
    if (blocks.length === 0) item.text = '';
    else item.blocks = blocks;
    return item;
  });
  return htmlList(items, {
    ordered: ORDERED_TYPES.has(style.listStyleType),
    start,
    fontSize: pt(style.fontSize),
    align: alignOf(style.textAlign),
    spaceBefore,
  }, atomics);
}

/** Intrinsic widths of a box's own content, in CSS px, for a float's
 *  shrink-to-fit. `resolveBoxes` has accepted this since zch2.3 and nothing
 *  passed one, so an auto-width float came out FULL WIDTH — excluding the whole
 *  channel and indistinguishable from ordinary flow.
 *
 *  textExtents returns POINTS and resolveBoxes works in px, so the result is
 *  divided by PT_PER_PX. Backwards, every float is 33% too wide, which reads as
 *  a style choice rather than a fault. */
function measureBox(box: BoxNode): { min: number; max: number } {
  if (box.kind === 'table') return { min: 0, max: 0 };
  if (box.content.kind === 'inline') {
    const runs = box.content.runs;
    const e = textExtents(runs, runs[0]?.font ?? 'Helvetica', runs[0]?.fontSize ?? 12);
    return { min: e.longestWord / PT_PER_PX, max: e.longestLine / PT_PER_PX };
  }
  // A block container takes the max over its children, which is what CSS's
  // shrink-to-fit does.
  let min = 0;
  let max = 0;
  for (const kid of box.content.children) {
    const k = measureBox(kid);
    min = Math.max(min, k.min);
    max = Math.max(max, k.max);
  }
  return { min, max };
}

/** Map a sibling list, resolved against their shared containing width (in px)
 *  and with the collapsed gaps spent as spaceBefore. */
function mapSiblings(boxes: BoxNode[], widthPx: number, c: Ctx, containingHeight?: number): FlowElement[] {
  return runOperation('mapSiblings', undefined, (context) => mapSiblingsSteps(boxes, widthPx, c, context, containingHeight));
}

function* mapSiblingsSteps(
  boxes: BoxNode[], widthPx: number, c: Ctx, context: OperationContext, containingHeight?: number,
): OperationSteps<FlowElement[]> {
  if (boxes.length === 0) return [];
  const resolved = resolveBoxes(boxes, widthPx, (box) => {
    const display = box.style.display;
    return display === 'grid' || display === 'flex' || display === 'inline-flex'
      ? intrinsicWidth(box, widthPx, c) : measureBox(box);
  });
  const gaps = collapseMargins(resolved);
  const out: FlowElement[] = [];

  // A box may produce no element at all — a skipped table, an empty block.
  // Its gap must land on the NEXT box that does, or the space disappears.
  let carry = 0;
  let i = 0;
  let ordinal: number | undefined;
  let completedlower = 0;
  while (i < resolved.length) {
    operationUnit: {
    carry += gaps[i];
    let els: FlowElement[];
    if (resolved[i].box.kind === 'list-item') {
      ordinal ??= listStart(resolved[i].box);
      if (ordinaryListItem(resolved[i].box)) {
        const end = listRunEnd(resolved, i);
        els = mapList(resolved.slice(i, end), gaps.slice(i, end), pt(carry), c, ordinal);
        ordinal += end - i;
        i = end;
      } else {
        els = mapBox(resolved[i++], pt(carry), c, containingHeight, ordinal++);
      }
    } else {
      ordinal = undefined;
      els = mapBox(resolved[i], pt(carry), c, containingHeight);
      i += 1;
    }
    if (els.length === 0) break operationUnit;
    out.push(...els);
    carry = 0;

    }
    yield context.progress('lower', ++completedlower, undefined, undefined);
  }
  return out;
}

/** Lower a parsed HTML document to a flat list of Flow elements.
 *
 *  Named `lowerHtml` rather than `htmlFlowElements` because `htmlflow.ts`
 *  exports the PUBLIC `htmlElements`, which wraps this one with a Document and
 *  a real font resolver. Two names one word apart, over the same argument and
 *  return types, is a call the compiler cannot correct. */
export function lowerHtml(root: HtmlDocument, options: CssFlowOptions): CssFlowResult {
  return runOperation('lowerHtml', undefined, (context) => lowerHtmlSteps(root, options, context));
}

/** @internal Shared resumable algorithm; delegate within the parent context. */
export function* lowerHtmlSteps(root: HtmlDocument, options: CssFlowOptions, context: OperationContext): OperationSteps<CssFlowResult> {
  if (!Number.isFinite(options?.width) || options.width <= 0)
    throw new TypeError('width must be a positive finite number');
  if (typeof options.resolveFamily !== 'function')
    throw new TypeError('resolveFamily must be a function');

  // (ibzo.11) ONE depth check before every recursive stage — the cascade, the
  // box builder, the inline walk and the mapper below all recurse per element,
  // and a 200,000-deep tree overflowed the first of them. Checked once here
  // rather than in each, because a bound per walk is four chances to disagree.
  const limits = options.limits ?? LoadLimits.defaults;
  limits.enforce('maxNestingDepth', elementDepth(root), 'HTML element');
  const { boxes, unsupported, report } = buildBoxes(root, options.resolveFamily, limits,
    options.stylesheetFonts, options.interactiveForms);
  // The SAME array, so the flow phase appends to what the box phase produced
  // — one list rather than a merge step that could reorder or lose a record.
  // It is `report` in the two pure leaves and `skipped` here, because that is
  // the public field's name; this line is where the two meet.
  const containingWidthPx = options.width / PT_PER_PX;
  const c: Ctx = {
    skipped: report, unsupported, resolveImage: options.resolveImage,
    imageData: new WeakMap(),
    backgroundImages: new WeakMap(),
    nextFieldName: htmlFieldNames(),
    makeFloat: options.makeFloat, renderSvg: options.renderSvg,
    onNotRendered: options.onNotRendered, containingWidthPx,
  };
  const elements = yield* mapSiblingsSteps(boxes, containingWidthPx, c, context);
  return { elements, skipped: c.skipped, unsupported };
}
