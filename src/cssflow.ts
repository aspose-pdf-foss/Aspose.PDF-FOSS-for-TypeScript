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
 *  Initial author margins collapse through the root box. The placement
 *  engines receive that gap through HTML margin metadata. */

import { LoadLimits } from './loadlimits.js';
import { elementDepth } from './htmldom.js';
import type { HtmlDocument, HtmlElement } from './htmldom.js';
import type { ComputedStyle, UnsupportedDeclaration } from './cssprop.js';
import type { BoxNode, CssStackingContext } from './cssbox.js';
import { buildBoxes, establishesStackingContext, groupsPositionedBlock, retainStackingSlots } from './cssbox.js';
import type { ResolvedBox } from './cssresolve.js';
import { marginPx, resolveBoxes, resolveInsets } from './cssresolve.js';
import { adjoiningChildTopMargin, breaksBefore, collapseMargins, outerMargins, type PrintStartMargins } from './cssmargin.js';
import { flexAxes, flexStaticAlignment, layoutFlex, type FlexItem, type FlexRect } from './cssflex.js';
import {
  gridOffset, inheritGridAxis as gridAxisSlice, placeGrid, sizeGridTracks,
  type GridContribution, type GridInheritedAxis as InheritedPlacementAxis,
} from './cssgrid.js';
import {
  cssExplicitLineMetrics, cssFallbackLineMetrics, cssGlyphInkBounds, cssLineHeight, cssNormalLineMetrics, imageFallbackRun,
  inlineLineExtents, inlineNormalLeading, inlineOffsets, unionLineExtents,
  type AtomicInline, type CssFragmentLinks, type CssTextRun, type FamilyResolver, type StyleFontResolver,
} from './cssinline.js';
import type { CssFontFace } from './cssfontface.js';
import { runLineMetrics, runOffsetX, type MeasuredTextRun, type OffsetTextRun, type TextRun } from './textdecor.js';
import type { LineFontMetrics } from './linebox.js';
import type { AuthoringFont, BlockAtomic, TextBlockOptions } from './stamp.js';
import { decodeDataUri } from './datauri.js';
import { fixedPx, resolveLengthPct, type LengthPct } from './cssvalue.js';
import { buildImageXObject, imageSize, type BuiltImage } from './imageembed.js';
import type { CornerSpec, BgLayer, Len } from './boxpaint.js';
import type { GradientSpec } from './boxdraw.js';
import { elementPolicy, type NotRendered } from './htmlreport.js';
import type { Undrawable } from './textcoverage.js';
import type { FloatContent } from './flowelement.js';
import type { BuiltSvg } from './svgembed.js';
import { serializeSvg } from './svgserialize.js';
import { svgFigure } from './cssframe.js';
import { floatElement } from './flowfloat.js';
import { textExtents } from './textextents.js';
import { MIN_CONTENT_WIDTH, authoredPageBreak, isForcedPageBreak, leadingFloatPageBreak,
  htmlLeadingFloatPlacement, htmlPageBreakMargins, htmlStartMargins, pageOverlay, type FlowClear, type FlowElement,
  type FlowPageArea, type MeasureContext, type PlaceContext } from './flowelement.js';
import type { Page } from './page.js';
import { placeRunGoTo, type DeferredLink } from './runlink.js';
import {
  htmlList, htmlText, image,
  type FlowListItem, type FlowParagraphOptions, type HtmlListItemLayout,
} from './flow.js';
import {
  firstPageOverlay, floatAvoidingBlock, frameBoxes, inlinePositionedBox, offsetBoxes, paintOrderedBoxes, positionedBoxes,
  withLeadingPageBreakMargin, withSpaceBefore,
  repeatedPageOverlay,
  type BoxFrame, type FloatBlockLayout, type FrameEdge, type PositionedBox,
} from './cssframe.js';
import { CssPaintOrder, paintCssFlowGroup, paintCssLayer, paintCssStackingContext } from './csspaintorder.js';
import { captureLinkGeometry, currentPaintTransform, paintedFragmentTarget, paintWithTransform } from './csstransformpaint.js';
import { buildTable } from './csstable.js';
import { cssTable } from './flowtable.js';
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
interface SourcePoint {
  page: Page;
  x: number;
  top: number;
  pageArea?: FlowPageArea;
  rectangle?: StaticRectangle;
}

/** Size and alignment of a static-position rectangle, in CSS pixels. */
interface StaticRectangle {
  width: number;
  height: number;
  alignX: number;
  alignY: number;
}

interface StaticPosition {
  x: number;
  y: number;
  rectangle?: StaticRectangle;
}

interface LayoutPosition extends StaticPosition {
  box: BoxNode;
}

function staticPositionOf(source: SourcePoint, x: number, top: number): StaticPosition {
  return { x: (source.x - x) / PT_PER_PX, y: (top - source.top) / PT_PER_PX, rectangle: source.rectangle };
}

interface InlineEdge extends SourcePoint { matrix?: Matrix }
interface InlineEdges { start?: InlineEdge; end?: InlineEdge }

interface FragmentTarget {
  point?: SourcePoint;
  incoming: ((point: SourcePoint) => void)[];
}

/** One import owns both ends of each fragment link, even when a caller
 * continues its remainder on a different page. */
class FragmentLinks implements CssFragmentLinks {
  private readonly targets = new WeakMap<HtmlElement, FragmentTarget>();
  private readonly sources = new WeakMap<HtmlElement, FragmentTarget>();
  private readonly links = new WeakMap<HtmlElement, DeferredLink | null>();

  constructor(styles: ReadonlyMap<HtmlElement, ComputedStyle>) {
    const ids = new Map<string, HtmlElement>();
    const names = new Map<string, HtmlElement>();
    const parents = new Set<HtmlElement>();
    const references: [HtmlElement, string][] = [];
    for (const [el, style] of styles) {
      if (style.display === 'none' || elementPolicy(el)?.content === 'suppress'
        || (el.parent?.kind === 'element' && !parents.has(el.parent))) continue;
      // Replaced SVG and select boxes have their own content model. Their
      // descendants are not individually placed by the HTML renderer.
      if (el.ns === 'html' && el.name !== 'select') parents.add(el);
      const id = el.attrs.get('id');
      if (id && !ids.has(id)) ids.set(id, el);
      if (el.ns !== 'html' || el.name !== 'a') continue;
      const name = el.attrs.get('name');
      if (name && !names.has(name)) names.set(name, el);
      const href = el.attrs.get('href');
      if (href?.startsWith('#')) references.push([el, href.slice(1)]);
    }
    for (const [el, fragment] of references) {
      const decoded = decodeFragment(fragment);
      const target = ids.get(fragment) ?? names.get(fragment) ?? ids.get(decoded) ?? names.get(decoded);
      if (target === undefined) continue;
      const entry = this.targets.get(target) ?? { incoming: [] };
      this.targets.set(target, entry);
      this.sources.set(el, entry);
    }
  }

  target(el: HtmlElement): boolean { return this.targets.has(el); }

  link(el: HtmlElement, href: string, report: NotRendered[]): DeferredLink | undefined {
    const known = this.links.get(el);
    if (known !== undefined) return known ?? undefined;
    const target = this.sources.get(el);
    if (target === undefined) {
      report.push({ el, kind: 'degraded', construct: 'link', detail: href });
      this.links.set(el, null);
      return undefined;
    }
    const link: DeferredLink = {
      deferred: true,
      onBox(page, rect, elem, quadPoints) {
        const geometry = captureLinkGeometry(page, quadPoints !== undefined);
        const annotate = (point: SourcePoint): void => { geometry(placeRunGoTo(page, rect, elem, point, quadPoints).Dict); };
        if (target.point === undefined) target.incoming.push(annotate);
        else annotate(target.point);
      },
    };
    this.links.set(el, link);
    return link;
  }

  place(el: HtmlElement, page: Page, x: number, top: number, area?: FlowPageArea): void {
    const target = this.targets.get(el);
    if (target === undefined || target.point !== undefined) return;
    target.point = paintedFragmentTarget(page, x, top, area);
    for (const annotate of target.incoming) annotate(target.point);
    target.incoming = [];
  }
}

function decodeFragment(fragment: string): string {
  try {
    return decodeURIComponent(fragment);
  } catch (caught) {
    rethrowLimit(caught);
    return fragment;
  }
}

interface Ctx {
  ignorePageBreaks?: boolean;
  preservePageBreakMarkers?: true | 'leading';
  gridItem?: boolean;
  resolveStyleFont: StyleFontResolver;
  skipped: NotRendered[];
  unsupported: UnsupportedDeclaration[];
  stackingOrder?: ReadonlyMap<HtmlElement, number>;
  stackingContexts: ReadonlyMap<HtmlElement, CssStackingContext>;
  stacking: CssPaintOrder;
  resolveImage?: (src: string, alt: string) => Uint8Array | undefined;
  imageData: WeakMap<HtmlElement, Uint8Array | undefined>;
  backgroundImages: WeakMap<HtmlElement, BuiltImage | undefined>;
  nextFieldName: ReturnType<typeof htmlFieldNames>;
  staticPositions: WeakMap<BoxNode, SourcePoint>;
  gridAreas: WeakMap<BoxNode, SourcePoint>;
  inlineEdges: WeakMap<HtmlElement, InlineEdges>;
  placedInline: WeakSet<BoxNode>;
  fragments: FragmentLinks;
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
  printStartMargins?: PrintStartMargins;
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
  content: { runs: TextRun[]; atomics: AtomicInline[] }, width: number, c: Ctx, height?: number,
): BlockAtomic[] {
  const out: BlockAtomic[] = [];
  for (const a of content.atomics) {
    if (a.kind === 'fragment-anchor') {
      out.push(fragmentMark(a.el, a.beforeRun, a.offsets, width, c, height));
      continue;
    }
    if (a.kind === 'static-position') {
      const [dx, dy] = inlineTranslation(a.offsets, width, height);
      out.push({
        beforeRun: a.beforeRun, width: 0, height: 0, align: 'top',
        mark(page, x, top, lineLeft, lineBottom, pageArea) {
          c.staticPositions.set(a.box, { page, x: (a.block ? lineLeft : x) + pt(dx),
            top: (a.block ? lineBottom : top) - pt(dy), pageArea });
        },
      });
      continue;
    }
    if (a.kind === 'containing-edge') {
      const [dx, dy] = inlineTranslation(a.offsets, width, height);
      out.push({
        beforeRun: a.beforeRun, width: 0, height: 0, align: 'top', atStart: a.edge === 'start',
        mark(page, x, top, _lineLeft, bottom, pageArea) {
          let edges = c.inlineEdges.get(a.el);
          if (edges === undefined) c.inlineEdges.set(a.el, edges = {});
          edges[a.edge] = { page, x: x + pt(dx), top: (a.edge === 'start' ? top : bottom) - pt(dy),
            pageArea, matrix: currentPaintTransform(page) };
        },
      });
      continue;
    }
    if (a.kind === 'box') {
      out.push(inlineBox(a, width, c));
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
      align: ALIGN_OF[a.style.verticalAlign] ?? 'baseline', softWrap: a.softWrap,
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
  const boxes = content.atomics.filter(a => a.kind !== 'fragment-anchor');
  if (boxes.length !== 1 || boxes[0].kind === 'static-position' || boxes[0].kind === 'containing-edge') return null;
  return content.runs.every((r) => r.text.trim() === '') ? boxes[0] : null;
}

function fragmentMark(
  el: HtmlElement, beforeRun: number, offsets: AtomicInline['offsets'],
  width: number, c: Ctx, height?: number,
): Extract<BlockAtomic, { mark: unknown }> {
  const [dx, dy] = inlineTranslation(offsets, width, height);
  return {
    beforeRun, width: 0, height: 0, align: 'top', atStart: true,
    mark(page, x, top, _left, _bottom, area) { c.fragments.place(el, page, x + pt(dx), top - pt(dy), area); },
  };
}

function markFigure(
  elements: FlowElement[], atomics: AtomicInline[], figure: AtomicInline, width: number, c: Ctx,
): FlowElement[] {
  const marks: { place: Extract<BlockAtomic, { mark: unknown }>['mark']; after: boolean }[] = [];
  let after = false;
  for (const atomic of atomics) {
    if (atomic.kind !== 'fragment-anchor') after = true;
    else marks.push({ place: fragmentMark(atomic.el, 0, atomic.offsets, width, c).mark, after });
  }
  if (marks.length === 0) return elements;
  const figureWidth = figure.kind === 'svg' ? svgBox(figure, width).width : pt(width);
  return paintOrderedBoxes(elements, ({ page, x, top }, paint) => {
    const result = paint();
    if (result.drew) {
      for (const m of marks)
        m.place(page, x + (m.after ? figureWidth : 0), top, x, top - result.usedHeight);
    }
    return result;
  }, false);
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
  const floated = r.box.float !== 'none' && c.makeFloat !== undefined;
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
    fragmentMinHeight: floated,
    avoidPageBreak: c.gridItem && !c.ignorePageBreaks && (s.breakInside === 'avoid' || s.breakInside === 'avoid-page'),
    sliceBottomOnContinuation: floated || s.display === 'grid' || (s.display === 'flex' && flexAxes(s).row),
    stickyChildren: r.box.kind !== 'table' && r.box.content.kind === 'blocks'
      && r.box.content.children.some(box => box.style.position === 'sticky'),
    stackingBackground: s.position === 'sticky',
  };
}

/** CSS `start`/`end` are writing-mode relative; this stack is LTR only. */
function alignOf(a: ComputedStyle['textAlign']): FlowParagraphOptions['align'] {
  if (a === 'start') return 'left';
  if (a === 'end') return 'right';
  return a;
}

/** Every run's fontSize crosses the px -> pt boundary here. cssinline.ts
 *  emits px because it reads ComputedStyle.fontSize directly. */
function scaleRuns(runs: TextRun[], width?: number, height?: number): TextRun[] {
  return runs.map((run): OffsetTextRun => {
    const r = run as CssTextRun;
    const offsets = r[inlineOffsets];
    const scaled = r.fontSize === undefined ? r : { ...r, fontSize: pt(r.fontSize) };
    if (offsets === undefined || width === undefined) return scaled;
    const [dx, dy] = inlineTranslation(offsets, width, height);
    return { ...scaled, [runOffsetX]: pt(dx), rise: (scaled.rise ?? 0) - pt(dy) };
  });
}

function lineMetricsInPoints(metrics: LineFontMetrics): LineFontMetrics {
  return {
    ascent: pt(metrics.ascent),
    descent: pt(metrics.descent),
    inkDescent: metrics.inkDescent === undefined ? undefined : pt(metrics.inkDescent),
  };
}

/** Keep CSS font metrics with the runs so measurement, painting and
 *  continuations use the same paragraph or table cell strut. */
function scaleTextRuns(runs: TextRun[], style: ComputedStyle, c: Ctx, width?: number, height?: number): TextRun[] {
  const scaled = scaleRuns(runs, width, height);
  if (runs.length === 0) return scaled;
  const blockSize = style.fontSize > 0 ? style.fontSize : 16;
  const blockFont = c.resolveStyleFont(style);
  const heightPx = cssLineHeight(style);
  const strut = heightPx === undefined ? cssNormalLineMetrics(blockFont, style.fontSize)
    : cssExplicitLineMetrics(blockFont, blockSize, heightPx);
  const spans = runs.map((run: CssTextRun) => {
    const size = run[inlineNormalLeading];
    return { normal: size === undefined ? undefined : cssNormalLineMetrics(run.font, size), inline: run[inlineLineExtents] };
  });
  if (strut === undefined && spans.every(span => span.normal === undefined && span.inline === undefined)) return scaled;
  const base = lineMetricsInPoints(strut ?? cssFallbackLineMetrics(blockSize));
  return scaled.map((run, i): MeasuredTextRun => {
    const { font } = run;
    const nominal = (runs[i] as CssTextRun)[inlineNormalLeading];
    const { normal, inline } = spans[i];
    const own = normal ?? cssFallbackLineMetrics(runs[i].fontSize ?? blockSize);
    const span = inline === undefined ? own : nominal === undefined ? inline
      : { ...unionLineExtents(own, inline), inkDescent: own.inkDescent };
    return {
      ...run,
      [runLineMetrics]: {
        strut: base,
        span: lineMetricsInPoints(span),
        // Keep the conservative bounds used for fitting at the page edges.
        inkBounds: normal !== undefined && typeof font === 'object'
          ? (text, size) => cssGlyphInkBounds(font, text, Math.max(size, pt(nominal ?? blockSize))) : undefined,
      },
    };
  });
}

function inlineTranslation(offsets: readonly ComputedStyle[] | undefined, width: number, height?: number): [number, number] {
  let dx = 0, dy = 0;
  for (const style of offsets ?? []) {
    const [x, y] = relativeOffset(style, width, height);
    dx += x;
    dy += y;
  }
  return [dx, dy];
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

function gridLineKeep(style: ComputedStyle, c: Ctx): TextBlockOptions['lineKeep'] {
  return c.gridItem && !c.ignorePageBreaks && (style.orphans > 1 || style.widows > 1)
    ? { orphans: style.orphans, widows: style.widows, lookahead: style.widows > 2 ? new WeakMap() : undefined }
    : undefined;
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
  atomics: BlockAtomic[] | undefined, c: Ctx, widthPx: number,
): FlowElement[] {
  // Blame is at BLOCK granularity: the builder sees the <p>, not a <span>
  // inside it. That is the accepted cost of one detection site, and `detail`
  // carries the actionable half — which characters were lost.
  const onUndrawable = (u: Undrawable): void => {
    c.skipped.push({
      el, kind: u.all ? 'dropped' : 'degraded', construct: 'text', detail: u.lost,
    });
  };
  const leading = cssLineHeight(style);
  const opts: FlowParagraphOptions = {
    align: alignOf(style.textAlign),
    fontSize: style.fontSize > 0 ? pt(style.fontSize) : undefined,
    // The CSS strut carries zero advance through the runs. The fallback
    // leading is only used by text without CSS extents.
    leading: leading === undefined || leading === 0 ? undefined : pt(leading),
    onUndrawable,
  };
  const level = headingLevel(el);
  const firstLineIndent = pt(resolveLengthPct(style.textIndent, widthPx));
  return htmlText(level, runs, level === 0 ? opts : {
    ...opts,
    font: runs[0]?.font,
    fontSize: opts.fontSize ?? runs[0]?.fontSize,
  }, atomics?.length ? atomics : undefined, Number.isFinite(firstLineIndent) ? firstLineIndent : undefined, gridLineKeep(style, c));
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
  const { display } = box.style;
  if (box.float === 'none' && box.kind !== 'table' && box.content.kind === 'blocks'
    && (display === 'flex' || (display === 'grid' && c.lastFloat !== undefined))) {
    return mapFloatAvoidingLayout(r, spaceBefore, c, containingHeight, ordinal);
  }
  const side = box.float;
  const mapped = mapBoxElements(r, spaceBefore, side === 'none' ? c : { ...c, ignorePageBreaks: true }, containingHeight, ordinal);
  const els = side === 'none' ? mapped : mapped.filter(el => !isForcedPageBreak(el));
  if (side === 'none' || els.length === 0 || c.makeFloat === undefined)
    return attribute(els, box.el, c);
  // The frame takes its margins out of this rectangle. That same outer
  // width defines the exclusion band, including the margin on each side.
  const floatWidth = r.marginLeft + r.insetLeft + r.contentWidth + r.insetRight + r.marginRight;
  // CSS puts two same-side floats side by side when there is room; Flow stacks
  // them, because ActiveFloat.band is one width from the column edge and
  // insetsAt takes the MAX per side — side-by-side needs a SUM, a change to the
  // band model that AddFloatBox shares. Widths resolve at BUILD time, so the
  // divergence is knowable right here.
  const prev = c.lastFloat?.[side];
  if (prev !== undefined && prev + floatWidth <= c.containingWidthPx) {
    c.skipped.push({ el: box.el, kind: 'degraded', construct: 'float', detail: side });
  }
  (c.lastFloat ??= {})[side] = floatWidth;
  const content = c.makeFloat(els, Math.max(pt(floatWidth), 1e-8), 0,
    once(c, { el: box.el, kind: 'degraded', construct: 'float', detail: side }));
  const floating = floatElement(els, side, content, spaceBefore, 0);
  return attribute(paintOrderedBoxes([floating], paintCssFlowGroup), box.el, c);
}

function mapBoxElements(
  r: ResolvedBox, spaceBefore: number, c: Ctx, containingHeight?: number, ordinal?: number,
  offsetWidth = r.containingWidth ?? r.contentWidth,
): FlowElement[] {
  const box = r.box;
  const grouped = groupsPositionedBlock(box);
  const rootOverlay = !grouped && box.el?.parent?.kind === 'document' && box.style.position === 'static'
    ? box.positioned : undefined;
  let els = grouped ? mapPositionedBlock(r, spaceBefore, c, containingHeight, ordinal)
    : ordinal !== undefined ? mapList([r], [0], spaceBefore, c, ordinal) : mapBoxInner(r, spaceBefore, c);
  if (!grouped && box.el !== null && c.fragments.target(box.el)) {
    const el = box.el;
    let first = els.findIndex(element => !isForcedPageBreak(element) && element[pageOverlay] === undefined);
    if (first < 0) {
      first = els.length;
      els.push({ spaceBefore, placeWhenEmpty: true, place: () => ({ usedHeight: 0, drew: false, remainder: null }),
        measure: () => ({ usedHeight: 0, fits: true }) });
    }
    [els[first]] = paintOrderedBoxes([els[first]], (where, paint) => {
      const result = paint();
      if (result.drew || result.remainder === null)
        c.fragments.place(el, where.page, where.x + pt(r.marginLeft), where.top, where.pageArea);
      return result;
    }, false);
  }
  if (!grouped && box.el !== null && box.style.position === 'relative') {
    const [dx, dy] = relativeOffset(box.style, offsetWidth, containingHeight);
    els = offsetBoxes(els, pt(dx), -pt(dy));
    const order = c.stackingOrder?.get(box.el);
    els = paintOrderedBoxes(els, (ctx, paint) => paintCssLayer(ctx, 0, paint, order));
  }
  if (box.el !== null && box.style.position === 'sticky') {
    els = stickyBlock(els, r, offsetWidth, c, !grouped);
  }
  if (rootOverlay?.length) {
    const rootPositioned = rootOverlay.filter(child => child.inlineContaining === undefined);
    let firstPage: Page | undefined;
    if (rootPositioned.length) els.unshift(firstPageOverlay((width, height, page, x, top) => {
      firstPage ??= page;
      const boxes: PositionedBox[] = [];
      let pending = false;
      for (const child of rootPositioned) {
        const source = c.staticPositions.get(child);
        const target = child.style.top === 'auto' && child.style.bottom === 'auto'
          ? source?.page ?? firstPage : firstPage;
        if (target !== page) {
          if (target.Number > page.Number) pending = true;
          continue;
        }
        boxes.push(absoluteItem(child, width / PT_PER_PX, height / PT_PER_PX, 0, 0, c,
          source && staticPositionOf(source, x, top)));
      }
      return { boxes, pending };
    }));
  }
  return els;
}

/** Clamp ink in the sticky view rectangle while flow keeps the original box. */
function stickyAxis(
  position: number, size: number, extent: number, start: number | undefined, end: number | undefined,
  containingStart: number, containingSize: number,
): number {
  const low = start ?? -Infinity;
  const high = end === undefined ? Infinity : Math.max(low, extent - end - size);
  const wanted = Math.max(low, Math.min(high, position));
  const containingEnd = containingStart + containingSize - size;
  return Math.max(Math.min(position, containingStart), Math.min(wanted, Math.max(position, containingEnd)));
}

function stickyDisplacement(
  ctx: PlaceContext, style: ComputedStyle, left: number, top: number, width: number, height: number,
): readonly [number, number] {
  const area = ctx.pageArea;
  if (area === undefined || area.height <= 0) return [0, 0];
  const pageOffset = area.index * area.height;
  const containing = ctx.containingBlock ?? { x: ctx.x, top: area.top, width: ctx.width, height: Infinity };
  const x = left - area.x;
  const y = area.top - top + pageOffset;
  const atInset = (value: ComputedStyle['top'], extent: number): number | undefined => {
    const offset = insetOffset(value, extent / PT_PER_PX);
    return offset === undefined ? undefined : pt(offset);
  };
  return [
    stickyAxis(x, width, area.width, atInset(style.left, area.width), atInset(style.right, area.width),
      containing.x - area.x, containing.width) - x,
    stickyAxis(y, height, area.height, atInset(style.top, area.height), atInset(style.bottom, area.height),
      area.top - containing.top + pageOffset, containing.height) - y,
  ];
}

function stickyBlock(elements: FlowElement[], r: ResolvedBox, containingWidth: number, c: Ctx, ungrouped: boolean): FlowElement[] {
  const { top, right, bottom, left } = r.box.style;
  const order = r.box.el === null ? undefined : c.stackingOrder?.get(r.box.el);
  const scope = r.box.el === null ? undefined : c.stackingContexts.get(r.box.el);
  const paintContext = <T>(ctx: PlaceContext, paint: () => T) =>
    paintCssLayer(ctx, 0, () => paintCssStackingContext(ctx, paint, scope), order);
  if (top === 'auto' && right === 'auto' && bottom === 'auto' && left === 'auto')
    return ungrouped ? paintOrderedBoxes(elements, (ctx, paint) => paintContext(ctx, paint)) : elements;
  const width = pt(r.contentWidth + r.insetLeft + r.insetRight);
  const height = measureElements(elements, pt(containingWidth));
  const margin = pt(r.marginLeft);
  let displacement: readonly [number, number] | undefined;

  return paintOrderedBoxes(elements, (ctx, paint) => {
    const area = ctx.pageArea;
    if (area === undefined || area.height <= 0) return paint();
    const [dx, dy] = displacement ?? stickyDisplacement(ctx, r.box.style, ctx.x + margin, ctx.top, width, height);
    // A bottom constraint can move ink back to a page already laid out.
    // A large top inset must never allocate blank pages to reach that offset.
    const target = area.index + Math.floor((area.top - ctx.top + dy) / area.height);
    const visualIndex = area.pageAt === undefined ? area.index : Math.max(0, Math.min(area.index, target));
    const visual = { ...ctx, x: ctx.x + dx, top: ctx.top - dy + (visualIndex - area.index) * area.height };
    if (visualIndex !== area.index && area.pageAt !== undefined) {
      visual.page = area.pageAt(visualIndex);
      visual.pageArea = { ...area, index: visualIndex };
    }
    const draw = () => ungrouped ? paintContext(visual, () => paint(visual)) : paint(visual);
    const result = visual.page !== ctx.page ? c.stacking.paint(visual, draw) : draw();
    if (result.drew) displacement = [dx, dy];
    return result;
  }, false);
}

/** Use the containing block for percentages and the float channel for the
 *  space remaining after its edges. A fixed width (or a container minimum)
 *  can require the next, wider channel. */
function boxInFloatChannel(r: ResolvedBox, width: number, left: number, right: number): ResolvedBox | undefined {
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

function mapFloatAvoidingLayout(
  r: ResolvedBox, spaceBefore: number, c: Ctx, containingHeight?: number, ordinal?: number,
): FlowElement[] {
  const el = r.box.el;
  const reportStart = c.skipped.length;
  const lastFloat = c.lastFloat && { ...c.lastFloat };
  const normal = attribute(mapBoxElements(r, spaceBefore, c, containingHeight, ordinal), el, c);
  if (normal.length === 0) return [];
  const firstInFlow = (elements: FlowElement[]) => elements.findIndex(element => element[pageOverlay] === undefined);
  const style = r.box.style;
  const flex = style.display === 'flex' ? flexAxes(style) : undefined;
  const canSkipFirstLineBreak = flex?.row === true && c.preservePageBreakMarkers === undefined && style.breakBefore !== 'page';
  // Keep the existing boundaries when no preceding HTML float can change
  // them, or when an enclosing layout consumes literal markers.
  if ((!lastFloat || c.preservePageBreakMarkers === true) && normal.some(isForcedPageBreak)) return normal;
  const leadsWithBreak = isForcedPageBreak(normal[firstInFlow(normal)]);
  if (leadsWithBreak && !canSkipFirstLineBreak
    && (!flex?.wrap || c.preservePageBreakMarkers === 'leading' || style.breakBefore === 'page')) return normal;
  if (spaceBefore !== 0 && leadsWithBreak) {
    // The sibling mapper retains the margin of the enclosing box if this
    // break survives channel selection. Keep the line's own spacing here.
    const index = normal.findIndex(element => !isForcedPageBreak(element) && element[pageOverlay] === undefined);
    if (index >= 0) {
      const element = normal[index];
      normal[index] = withSpaceBefore(element, (element.spaceBefore ?? 0) - spaceBefore);
    }
  }
  const reported = c.skipped.slice(reportStart);
  let last: { width: number; left: number; right: number; layout: FloatBlockLayout } | undefined;
  const block = floatAvoidingBlock(({ width, besideFloat, floatInsets, leadingFloats }) => {
    const select = (layout: FloatBlockLayout): FloatBlockLayout => {
      if (!leadingFloats || !canSkipFirstLineBreak) return layout;
      const { elements } = layout;
      const first = firstInFlow(elements);
      if (!isForcedPageBreak(elements[first])) return layout;
      return { ...layout, elements: [...elements.slice(0, first), ...elements.slice(first + 1)] };
    };
    if (!besideFloat || floatInsets === undefined) return select({ elements: normal, width });
    const { left, right } = floatInsets;
    if (flex?.wrap === false && leadsWithBreak && !leadingFloats) return { elements: normal, width: width + left + right };
    if (last?.width === width && last.left === left && last.right === right) return select(last.layout);
    const narrowed = boxInFloatChannel(r, width / PT_PER_PX, left / PT_PER_PX, right / PT_PER_PX);
    if (narrowed === undefined) return undefined;
    const next = { ...c, skipped: [] as NotRendered[], lastFloat: lastFloat && { ...lastFloat } };
    const elements = attribute(mapBoxElements(narrowed, 0, next, containingHeight, ordinal, r.containingWidth), el, next);
    const continuationOffset = (context: MeasureContext) => {
      const insets = context.floatInsets;
      const channel = insets !== undefined && context.besideFloat
        ? boxInFloatChannel(r, context.width / PT_PER_PX, insets.left / PT_PER_PX, insets.right / PT_PER_PX) : r;
      return channel === undefined ? 0 : pt(channel.marginLeft - narrowed.marginLeft);
    };
    const layout: FloatBlockLayout = { elements, width, continuationOffset, onPlaced: () => {
      for (const record of next.skipped) {
        if (reported.some((r) => r.el === record.el && r.kind === record.kind
          && r.construct === record.construct && r.detail === record.detail)) continue;
        reported.push(record);
        c.onNotRendered?.(record);
      }
    } };
    last = { width, left, right, layout };
    return select(layout);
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
    if (isForcedPageBreak(el) || el.onCompromise !== undefined) continue;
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
  r: ResolvedBox, spaceBefore: number, c: Ctx, unframed = false, allocatedHeight?: number, inherited?: GridInheritance,
  keepFirstBreakMargin = false,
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
    const spacing = box.style.borderCollapse === 'collapse' ? 0 : Math.max(0, box.style.borderSpacing);
    const built = buildTable(box, {
      toPt: pt, scaleRuns: (runs, style) => scaleTextRuns(runs, style, c), skipped: c.skipped,
      fragmentMark: (el, beforeRun) => el !== null && c.fragments.target(el)
        ? fragmentMark(el, beforeRun, undefined, r.contentWidth, c) : undefined,
      inlineBox: {
        intrinsic: (inline, width) => inlineBoxIntrinsicWidths(inline, width, c),
        place: (atomic, width) => inlineBox(atomic, width / PT_PER_PX, c),
        imageFallback: atomic => tableImageFallback(atomic, c),
      },
    }, r.contentWidth, spacing);
    // A table with no rows builds nothing, and the caller carries its gap
    // forward exactly as it does for any other box that produced no element.
    if (built !== null) {
      els.push(...cssTable(built, {
        // A cell never passes through the shared flow builders, so the table
        // walks them itself — one site, shared with Markdown and a hand-built
        // Flow, rather than a copy of the walk in each mapper.
        onUndrawable: (u) => {
          c.skipped.push({
            el: box.el, kind: u.all ? 'dropped' : 'degraded',
            construct: 'text', detail: u.lost,
          });
        },
        width: r.contentWidth > 0 ? pt(r.contentWidth) : undefined,
        spaceBefore: els.length === 0 ? spaceBefore : 0,
        clear: clearOf(box.clear),
      }, pt(spacing)));
    }
    return els;
  }

  const style = box.style;
  const spacing = { spaceBefore, clear: clearOf(box.clear) };
  const wrap = (elements: FlowElement[], framed = r): FlowElement[] => {
    if (unframed) return elements;
    const frame = frameOf(framed, c);
    const statedHeight = framed === r && box.kind === 'block' && style.display === 'block' && box.float === 'none'
      ? layoutLength(style.height) : undefined;
    if (statedHeight !== undefined && r.contentWidth > 0 && elements.length > 0
      && !elements.some(element => element.mayForcePageBreak || element.float !== undefined)) {
      const firstBreak = elements.findIndex(isForcedPageBreak);
      const firstContent = firstBreak < 0 ? 0
        : elements.findIndex(element => !isForcedPageBreak(element) && element[pageOverlay] === undefined);
      const handlesBreak = firstBreak >= 0 && firstContent >= 0;
      const contentWidth = pt(r.contentWidth);
      const unbrokenHeight = firstBreak < 0 ? measureElements(elements, contentWidth) : 0;
      if (handlesBreak || unbrokenHeight > pt(statedHeight) + 1e-8) {
        if (handlesBreak && c.lastFloat !== undefined
          && (frame.background || frame.layer || frame.borderTop || frame.borderRight || frame.borderBottom || frame.borderLeft))
          c.stacking.separateFlowBackgrounds = true;
        const startsWithBreak = handlesBreak && firstBreak < firstContent;
        const firstChild = startsWithBreak && box.content.kind === 'blocks'
          ? box.content.children.find(child => child.float === 'none') : undefined;
        // A preceding empty child can leave an inner break at the head of
        // the lowered elements while still establishing a break opportunity.
        const detachLeadingBreak = elements[firstBreak] === authoredPageBreak
          && firstChild !== undefined && !breaksBefore(firstChild);
        // A propagated leading break moves the frame. Later breaks move only
        // the contents through the existing fixed-box continuation path.
        const leading = startsWithBreak && !detachLeadingBreak
          ? elements.slice(0, firstContent).filter(isForcedPageBreak) : [];
        const contents = leading.length > 0
          ? elements.filter((element, index) => index >= firstContent || !isForcedPageBreak(element)) : elements;
        const contentHeight = handlesBreak ? measureElements(contents, contentWidth) : unbrokenHeight;
        const width = contentWidth + frame.insetLeft + frame.insetRight;
        const height = pt(statedHeight) + frame.insetTop + frame.insetBottom;
        const block: PositionedBox = { x: pt(r.marginLeft), y: 0, width, height, frame, elements: contents,
          contentWidth, contentHeight, fixedBlockSize: true, detachLeadingBreak, wrapAroundFloats: handlesBreak };
        const bands = positionedBoxes([block], pt(r.containingWidth ?? r.contentWidth), height, [], {
          ...spacing, fragmentRows: 'positioned', paginateOverflow: true,
        });
        return [...leading, ...bands];
      }
    }
    return frameBoxes(elements, frame, spacing);
  };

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
  if ((style.display === 'grid' || style.display === 'inline-grid') && box.content.kind === 'blocks') {
    return wrap(mapGrid(r, box.content.children, c, allocatedHeight, inherited), { ...r, minHeight: 0 });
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
      if (els !== null)
        return wrap(markFigure(els, box.content.atomics, lone, r.contentWidth, c));
      c.skipped.push({ el: lone.el, kind: 'dropped', construct: 'svg' });
      return [];
    }
    if (lone?.kind === 'image') {
      const els = imageElement(lone, r.contentWidth, spaceBefore, c);
      if (els !== null)
        return wrap(markFigure(els, box.content.atomics, lone, r.contentWidth, c));
      // It did not resolve. Report it HERE and fall through to the text with
      // NO atomics: atomicsOf would ask the resolver for the same src a
      // second time, and a caller that counts its calls (or fetches) would
      // see the work done twice.
      c.skipped.push({
        el: lone.el, kind: 'dropped', construct: 'image',
        detail: lone.el.attrs.get('src') ?? '',
      });
      const loneRuns = scaleTextRuns(box.content.runs, style, c, r.contentWidth, allocatedHeight ?? layoutLength(style.height));
      if (loneRuns.length === 0) return [];
      return wrap(textElement(loneRuns, box.el, style, undefined, c, r.contentWidth));
    }
    // Not a lone image: each atomic that resolves rides the paragraph as an
    // inline box (zch2.11), and only the ones we cannot resolve are reported.
    const height = allocatedHeight ?? layoutLength(style.height);
    const atomics = atomicsOf(box.content, r.contentWidth, c, height);
    const runs = scaleTextRuns(box.content.runs, style, c, r.contentWidth, height);
    // (v9j3.4) Through frameBoxes, which keeps an empty box that still paints.
    if (runs.length === 0 && atomics.length === 0) return wrap([]);
    return wrap(textElement(runs, box.el, style, atomics, c, r.contentWidth));
  }

  // A block container: its children flatten, each wrapped in THIS box's frame.
  const childContext: Ctx = !c.ignorePageBreaks && c.preservePageBreakMarkers === undefined && style.breakBefore === 'page'
    ? { ...c, preservePageBreakMarkers: 'leading' } : c;
  const kids = mapSiblings(box.content.children, r.contentWidth, childContext, allocatedHeight ?? layoutLength(style.height),
    box.content.staticChildren, keepFirstBreakMargin, unframed && r.insetBottom > 0, !unframed && r.insetTop > 0);
  if (childContext !== c) c.lastFloat = childContext.lastFloat;
  return wrap(kids);
}

function layoutLength(
  value: LengthPct | 'auto' | 'none' | 'normal' | 'content' | '0%', basis?: number,
): number | undefined {
  if (value === '0%') return basis === undefined ? undefined : 0;
  if (typeof value === 'string') return undefined;
  const n = basis === undefined ? fixedPx(value) : resolveLengthPct(value, basis);
  return n !== undefined && Number.isFinite(n) ? Math.max(0, n) : undefined;
}

/** Intrinsic CSS-pixel widths used by flex items and grid tracks. */
function intrinsicWidth(box: BoxNode, width: number, c: Ctx, inherited?: GridInheritance): { min: number; max: number } {
  if (box.kind === 'table') return { min: 0, max: width };
  if (box.content.kind === 'inline') {
    const runs = box.content.runs;
    const atomics = box.content.atomics.flatMap((atomic) => {
      if (atomic.kind === 'fragment-anchor' || atomic.kind === 'static-position' || atomic.kind === 'containing-edge') return [];
      const { beforeRun, softWrap } = atomic;
      if (atomic.kind === 'box') return [{ beforeRun, softWrap, width: inlineBoxWidth(atomic.box, width, c).outerWidth }];
      const stated = layoutLength(atomic.style.width, width);
      if (stated !== undefined) return [{ beforeRun, softWrap, width: stated }];
      if (atomic.kind === 'svg') return [{ beforeRun, softWrap, width: svgBox(atomic, width).width }];
      const bytes = imageDataOf(atomic.el, c);
      const measured = bytes === undefined ? undefined : atomicBox(atomic, bytes);
      return measured === undefined ? [] : [{ beforeRun, softWrap, width: measured.width / PT_PER_PX }];
    });
    const { longestWord, longestLine } = textExtents(runs, runs[0]?.font ?? 'Helvetica', box.style.fontSize, atomics);
    return { min: longestWord, max: longestLine };
  }
  if (box.style.display === 'grid' || box.style.display === 'inline-grid') {
    // Independent columns can still pack their items into inherited rows.
    const height = inherited?.rows ? inherited.rows.sizing?.used : layoutLength(box.style.height);
    const grid = gridPlacement(box.content.children, box.style, undefined, height, inherited);
    if (grid.columns.length === 0) return { min: 0, max: 0 };
    const contributions = grid.areas.flatMap((area) => gridColumnContributions(grid, area, width, c));
    const min = sizeGridTracks(grid.columns, contributions, 0, grid.columnGap, 'start');
    const max = sizeGridTracks(grid.columns, contributions, undefined, grid.columnGap, 'start');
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

function boundInlineWidth(s: ComputedStyle, natural: number, basis?: number): number {
  return Math.max(layoutLength(s.minWidth, basis) ?? 0,
    Math.min(layoutLength(s.maxWidth, basis) ?? Infinity, layoutLength(s.width, basis) ?? natural));
}

/** Intrinsic contributions precede the cell width that resolves percentages. */
function inlineBoxIntrinsicWidths(box: BoxNode, tableWidth: number, c: Ctx) {
  const s = box.style;
  const insets = resolveInsets(s, 0);
  const extra = insets.insetLeft + insets.insetRight
    + (marginPx(s.marginLeft, 0) ?? 0) + (marginPx(s.marginRight, 0) ?? 0);
  const { min, max } = intrinsicWidth(box, tableWidth, c);
  return {
    width: pt(Math.max(0, boundInlineWidth(s, max) + extra)),
    minWidth: pt(Math.max(0, boundInlineWidth(s, min) + extra)),
  };
}

function inlineBoxWidth(box: BoxNode, width: number, c: Ctx) {
  const s = box.style;
  const insets = resolveInsets(s, width);
  const left = marginPx(s.marginLeft, width) ?? 0;
  const right = marginPx(s.marginRight, width) ?? 0;
  const horizontal = insets.insetLeft + insets.insetRight;
  const available = Math.max(0, width - left - right - horizontal);
  const intrinsic = intrinsicWidth(box, width, c);
  const natural = Math.max(intrinsic.min, Math.min(available, intrinsic.max));
  const contentWidth = boundInlineWidth(s, natural, width);
  return { insets, left, contentWidth, outerWidth: Math.max(0, left + contentWidth + horizontal + right) };
}

function tableImageFallback(a: AtomicInline, c: Ctx): Extract<AtomicInline, { kind: 'box' }> | undefined {
  const alt = a.el.attrs.get('alt')?.trim();
  if (!alt) return undefined;
  const bytes = imageDataOf(a.el, c);
  if (bytes !== undefined && imageSize(bytes) !== undefined) return undefined;
  const visible = a.style.fontSize > 0;
  c.skipped.push({ el: a.el, kind: visible ? 'degraded' : 'dropped', construct: 'image', detail: a.el.attrs.get('src') ?? '' });
  // Chrome's broken-image icon reserves 16 CSS px before the alt text and
  // gives the fallback a minimum height, even when the text line is shorter.
  const icon = { px: 16, pct: 0 };
  const style: ComputedStyle = { ...a.style, width: 'auto', height: 'auto',
    maxWidth: 'none', maxHeight: 'none', minHeight: icon, paddingLeft: icon };
  const runs = visible ? [imageFallbackRun(alt, a.el, style, c.resolveStyleFont(a.style) ?? 'Times-Roman', c.unsupported)] : [];
  return { ...a, kind: 'box', style, box: {
    kind: 'block', el: a.el, style, float: 'none', clear: 'none',
    content: { kind: 'inline', runs, atomics: [] },
  } };
}

function inlineBox(a: Extract<AtomicInline, { kind: 'box' }>, width: number, c: Ctx): BlockAtomic {
  const { style, box } = a;
  const { insets, left, contentWidth, outerWidth } = inlineBoxWidth(box, width, c);
  const top = marginPx(style.marginTop, width) ?? 0;
  const bottom = marginPx(style.marginBottom, width) ?? 0;
  const place = (ctx: Ctx) => {
    const value = layoutItem(box, insets, ctx);
    const height = Math.max(layoutLength(style.minHeight) ?? 0,
      Math.min(layoutLength(style.maxHeight) ?? Infinity, layoutLength(style.height) ?? value.prepare(contentWidth).height));
    return positionedItem({
      value, x: left, y: top,
      width: contentWidth + insets.insetLeft + insets.insetRight,
      height: height + insets.insetTop + insets.insetBottom,
    }, width, undefined, ctx);
  };
  const placed = place(c);
  const offsets = measureElementBaselines(placed.elements, placed.contentWidth);
  const baseline = placed.y + (offsets ? placed.frame.insetTop + offsets[0] : placed.height);
  const overflow = once(c, { el: a.el, kind: 'degraded', construct: 'overflow' });
  const paint = inlinePositionedBox(placed, overflow);
  let painted = false;
  return {
    beforeRun: a.beforeRun, width: pt(outerWidth), height: Math.max(0, placed.y + placed.height + pt(bottom)),
    align: ALIGN_OF[style.verticalAlign] ?? 'baseline', baseline, softWrap: a.softWrap,
    paint: (doc, page, rect, parent) => {
      // Repeated table headers need fresh Flow elements to own their tags.
      // Reuse the measured geometry and report any layout damage only once.
      const draw = painted && parent !== undefined
        ? inlinePositionedBox(place({ ...c, skipped: [] }), overflow) : paint;
      painted = true;
      draw(doc, page, rect, parent);
    },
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
  prepare(width: number, height?: number, inherited?: GridInheritance): PreparedLayoutContent;
  frame: BoxFrame;
}

function layoutItem(
  box: BoxNode, insets: ReturnType<typeof resolveInsets>, c: Ctx, start?: number, inFlow?: 'block' | 'item',
): PreparedLayoutItem {
  const s = box.style;
  const control = box.kind !== 'table' && box.control !== undefined;
  const lone = box.kind !== 'table' && box.content.kind === 'inline' ? loneAtomic(box.content) : null;
  const raster = lone?.kind === 'image' && lone.el === box.el ? lone : undefined;
  const item = { box, ...insets, marginLeft: 0, marginRight: 0, marginTop: 0, marginBottom: 0, minHeight: 0 };
  const preparations = new Map<number, { inherited?: GridInheritance; content: PreparedLayoutContent }>();
  const prepare = (w: number, h?: number, inherited?: GridInheritance) => {
    w = Math.max(0, w);
    if (control && w === 0) return { elements: [], width: 0, height: 0, skipped: [] };
    const cached = preparations.get(w);
    const known = cached?.inherited?.columns === inherited?.columns && cached?.inherited?.rows === inherited?.rows
      ? cached?.content : undefined;
    const sizesChildren = s.display === 'flex' || s.display === 'inline-flex'
      || s.display === 'grid' || s.display === 'inline-grid';
    const needsHeight = (raster !== undefined || control || sizesChildren) && h !== undefined
      && (known === undefined || Math.abs(h - known.height) > 1e-8);
    if (known !== undefined && !needsHeight) return known;
    const next: Ctx = { ...c, ignorePageBreaks: inFlow === undefined || c.ignorePageBreaks,
      preservePageBreakMarkers: true, skipped: [] as NotRendered[] };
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
    const keepFirstBreakMargin = inFlow === 'item' || insets.insetTop > 0;
    const mapped = start !== undefined && s.listStyleType !== 'none'
      ? mapList([resolved], [0], 0, next, start)
      : mapBoxInner(resolved, 0, next, true, h, inherited, keepFirstBreakMargin);
    const elements = attribute(mapped, box.el, next);
    const prepared = {
      elements, width: pt(contentWidth), height: measureElements(elements, pt(contentWidth)) / PT_PER_PX,
      skipped: next.skipped,
    };
    if (h === undefined) preparations.set(w, { inherited, content: prepared });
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
    const item = layoutItem(box, insets, c, start, 'item');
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
  const axes = flexAxes(r.box.style);
  const height = allocatedHeight ?? layoutLength(r.box.style.height);
  const rects = layout.rects.map(rect => {
    const style = rect.value.box.style;
    const align = style.alignSelf === 'auto' ? r.box.style.alignItems : style.alignSelf;
    const stretches = height !== undefined && axes.row && !axes.wrap && (align === 'normal' || align === 'stretch')
      && marginPx(style.marginTop, r.contentWidth) !== undefined && marginPx(style.marginBottom, r.contentWidth) !== undefined;
    return { ...rect, fixedBlockSize: layoutLength(style.height, height) !== undefined || stretches };
  });
  const positions = (r.box.layoutPositioned ?? []).filter(box => box.hasStaticPosition).map((box): LayoutPosition => {
    const [alignX, alignY] = flexStaticAlignment(r.box.style, box.style);
    return { box, x: 0, y: 0, rectangle: { width: r.contentWidth, height: layout.height, alignX, alignY } };
  });
  return positionLayoutItems(rects, r.contentWidth, layout.height, c, undefined, axes.row,
    markLayoutPositions(positions, c.staticPositions), layoutLength(r.box.style.height, allocatedHeight) !== undefined);
}

function markLayoutPositions(
  positions: LayoutPosition[], points: WeakMap<BoxNode, SourcePoint>,
): ((ctx: PlaceContext) => void) | undefined {
  if (positions.length === 0) return undefined;
  return ctx => {
    for (const { box, x, y, rectangle } of positions) {
      if (!points.has(box)) points.set(box, {
        page: ctx.page, x: ctx.x + pt(x), top: ctx.top - pt(y), pageArea: ctx.pageArea, rectangle,
      });
    }
  };
}

interface LayoutRect {
  value: PreparedLayoutItem;
  x: number;
  y: number;
  width: number;
  height: number;
  fixedBlockSize?: boolean;
  containingWidth?: number;
  row?: { top: number; height: number; column?: number };
  continuedRow?: FlexRect<PreparedLayoutItem>['continuedRow'];
  baselineGroup?: 0 | 1;
}

function positionLayoutItems(
  rects: LayoutRect[], width: number, height: number, c: Ctx, rows?: { top: number; height: number; fixed: boolean }[],
  fragmentRows: boolean | 'grid' = false, markStart?: (ctx: PlaceContext) => void, fixedContainer?: boolean,
): FlowElement[] {
  const items = rects.map((rect) => {
    const cw = rect.containingWidth ?? width;
    const ch = rect.row?.height ?? height;
    const box = positionedItem(rect, cw, ch, c, true);
    const style = rect.value.box.style;
    if (!c.ignorePageBreaks && (style.breakBefore === 'page'
      || isForcedPageBreak(box.elements.find(element => element[pageOverlay] === undefined))))
      box.breakBefore = rect.row === undefined ? pt(marginPx(style.marginTop, width) ?? 0) : 0;
    const { continuedRow } = rect;
    if (!c.ignorePageBreaks && continuedRow !== undefined) {
      const { growth, marginBottom, y, height } = continuedRow;
      box.flexContinuation = {
        growth: pt(growth), marginBottom: pt(marginBottom),
        resume: () => {
          const skipped: NotRendered[] = [];
          const resumed = positionedItem({ ...rect, y, height }, cw, ch + growth, { ...c, skipped }, true);
          for (const miss of skipped) {
            if (!c.skipped.some(s => s.el === miss.el && s.kind === miss.kind
              && s.construct === miss.construct && s.detail === miss.detail)) c.skipped.push(miss);
          }
          return { ...resumed, stacking: box.stacking };
        },
      };
    }
    return box;
  });
  if (fragmentRows === 'grid' && items.some(({ frame, contentHeight, height }) =>
    frame.insetTop + contentHeight + frame.insetBottom > height + 1e-8))
    c.stacking.separateFlowBackgrounds = true;
  // Flex and grid items already arrive in order-modified document order.
  const orderedLayers = items.flatMap(({ stacking }) => stacking?.order === undefined ? [] : [stacking]);
  const positions = orderedLayers.map(layer => layer.order!).sort((a, b) => a - b);
  for (const [index, layer] of orderedLayers.entries()) {
    layer.order = positions[index];
    if (layer.scope !== undefined) layer.scope.order = layer.order;
  }
  return positionedBoxes(items, pt(width), pt(height),
    rows?.map(({ top, height, fixed }) => ({ top: pt(top), height: pt(height), fixed })), { fragmentRows, markStart, fixedContainer });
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

  const ox = pt(resolveLengthPct(style.transformOrigin[0], width));
  return (left, top, fragmentHeight) => {
    const h = fragmentHeight === undefined ? height : fragmentHeight / PT_PER_PX;
    let css = IDENTITY;
    for (const step of style.transform) {
      const m = 'matrix' in step ? step.matrix
        : translate(resolveLengthPct(step.translation[0], width), resolveLengthPct(step.translation[1], h));
      css = mul(m, css);
    }
    const [a, b, d, e, x, y] = css;
    if (!css.every(Number.isFinite) || a * e - b * d === 0) return null;
    // CSS's downward Y axis reverses the off-diagonal terms and Y translation.
    const pdf: Matrix = [a, -b, -d, e, pt(x), -pt(y)];
    const oy = pt(resolveLengthPct(style.transformOrigin[1], h));
    const px = left + ox, py = top - oy;
    const matrix = mul(mul(translate(-px, -py), pdf), translate(px + pt(dx), py - pt(dy)));
    return matrix.every(Number.isFinite) ? matrix : null;
  };
}

function positionedItem(rect: LayoutRect, cw: number, ch: number | undefined, c: Ctx, layoutItem = false): PositionedBox {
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
  const zIndex = style.position !== 'static' || layoutItem ? style.zIndex : 'auto';
  const context = establishesStackingContext(style, layoutItem);
  const scope = box.el === null ? undefined : c.stackingContexts.get(box.el);
  let sticky: Matrix | undefined;
  const pendingPositioned: NonNullable<PositionedBox['pendingPositioned']> = [];
  const resolveFragmentInsets: NonNullable<PositionedBox['resolveFragmentInsets']> = [];
  const positioned: PositionedBox[] = [];
  const mayFragment = !rect.fixedBlockSize
    && content.elements.some(element => isForcedPageBreak(element) || element.mayForcePageBreak);
  for (const child of box.positioned ?? []) {
    const gridContaining = child.style.position === 'absolute' && (style.display === 'grid' || style.display === 'inline-grid');
    const { top, bottom } = child.style;
    if (mayFragment && child.style.position === 'absolute' && !gridContaining && child.inlineContaining === undefined
      && (top !== 'auto' || bottom !== 'auto')) {
      if (scope !== undefined) retainStackingSlots(scope);
      resolveFragmentInsets.push((height, fragments) => {
        const source = c.staticPositions.get(child);
        const anchor = source && (fragments.find(({ ctx }) => ctx.page === source.page && ctx.pageArea === source.pageArea)
          ?? fragments.find(({ ctx }) => ctx.page === source.page));
        const staticX = anchor === undefined || source === undefined
          ? frame.insetLeft / PT_PER_PX - borderLeft : (source.x - anchor.x) / PT_PER_PX - borderLeft;
        const blockSize = Math.max(0, height / PT_PER_PX - borderTop - borderBottom);
        return absoluteItem(child, paddingWidth, blockSize, borderLeft, borderTop, c,
          { x: staticX, y: 0, rectangle: source?.rectangle });
      });
      continue;
    }
    if (!gridContaining && !child.hasStaticPosition && child.inlineContaining === undefined) {
      positioned.push(absoluteItem(child, paddingWidth, paddingHeight, borderLeft, borderTop, c));
      continue;
    }
    pendingPositioned.push((page, x, top, done) => {
      const source = c.staticPositions.get(child);
      if (child.inlineContaining !== undefined) {
        const { start, end } = c.inlineEdges.get(child.inlineContaining) ?? {};
        if (start?.page === page && end?.page === page
          && (start.pageArea === end.pageArea || start.pageArea?.pageAt !== undefined)) {
          c.placedInline.add(child);
          return absoluteItem(child, Math.max(0, end.x - start.x) / PT_PER_PX,
            Math.max(0, start.top - end.top) / PT_PER_PX, (start.x - x) / PT_PER_PX, (top - start.top) / PT_PER_PX,
            c, source && staticPositionOf(source, start.x, start.top));
        }
        if (start !== undefined || end !== undefined || !done) return undefined;
      }
      if (source !== undefined && source.page !== page) return undefined;
      if (source === undefined && child.hasStaticPosition && content.height > 0 && !done) return undefined;
      if (child.inlineContaining !== undefined) c.placedInline.add(child);
      const gridArea = gridContaining ? c.gridAreas.get(child) : undefined;
      if (gridArea?.rectangle !== undefined) {
        const areaTop = gridArea.top + (page.Number - gridArea.page.Number) * (gridArea.pageArea?.height ?? 0);
        const { width, height } = gridArea.rectangle;
        const position = staticPositionOf({ ...gridArea, top: areaTop }, x, top);
        const anchor = source && staticPositionOf(source, gridArea.x, areaTop);
        return absoluteItem(child, width, height, position.x, position.y, c, anchor);
      }
      const staticPosition = source === undefined
        ? { x: frame.insetLeft / PT_PER_PX - borderLeft, y: frame.insetTop / PT_PER_PX - borderTop }
        : staticPositionOf(source, x + pt(borderLeft), top - pt(borderTop));
      return absoluteItem(child, paddingWidth, paddingHeight, borderLeft, borderTop, c, staticPosition);
    });
  }
  return {
    x: pt(rect.x), y: pt(rect.y), width: pt(rect.width), height: pt(rect.height),
    row: rect.row && { top: pt(rect.row.top), height: pt(rect.row.height), column: rect.row.column },
    baselineGroup: rect.baselineGroup,
    frame, elements: content.elements, contentWidth: content.width, contentHeight: pt(content.height),
    fixedBlockSize: rect.fixedBlockSize,
    transform: transformFor(box, rect.width, rect.height, cw, ch),
    markAnchor: box.el !== null && c.fragments.target(box.el)
      ? (page, x, top, area) => c.fragments.place(box.el!, page, x, top, area) : undefined,
    sticky: layoutItem && style.position === 'sticky' ? (ctx, x, top) => {
      if (sticky !== undefined) return sticky;
      const [dx, dy] = stickyDisplacement(ctx, style, x, top, pt(rect.width), pt(rect.height));
      return sticky = translate(dx, -dy);
    } : undefined,
    stacking: context || style.position !== 'static' ? {
      rank: zIndex === 'auto' ? 0 : zIndex, context,
      order: box.el === null ? undefined : c.stackingOrder?.get(box.el),
      scope,
      destination: box.detachedContext,
    } : undefined,
    positioned: positioned.length > 0 ? positioned : undefined,
    pendingPositioned: pendingPositioned.length > 0 ? pendingPositioned : undefined,
    resolveFragmentInsets: resolveFragmentInsets.length > 0 ? resolveFragmentInsets : undefined,
  };
}

/** Resolve the two inline edges before painting, even when the box starts on
 *  a page that was already laid out when the second edge became available. */
function inlineContainingOverlay(children: BoxNode[], c: Ctx): FlowElement {
  type Job = { region: number; elements: FlowElement[]; start?: InlineEdge; end?: InlineEdge };
  const pending = new Map<BoxNode, Job | undefined>(children.map(child => [child, undefined]));
  const positioned = new Map(children.map(child => [child.el, child]));
  const hasPendingAncestor = (child: BoxNode) => {
    for (let parent = child.el?.parent; parent?.kind === 'element'; parent = parent.parent) {
      const owner = positioned.get(parent);
      if (owner !== undefined && pending.has(owner)) return true;
    }
    return false;
  };
  const regions: { ctx: PlaceContext; offset: number }[] = [];
  const byPage = new Map<number, number>();
  const byArea = new WeakMap<FlowPageArea, number>();
  let offset = 0;
  const regionOf = (point: SourcePoint) => {
    const area = point.pageArea === undefined ? undefined : byArea.get(point.pageArea);
    return area ?? byPage.get(point.page.Number);
  };
  const areaOf = (point: SourcePoint, fallback: PlaceContext) => point.pageArea ?? fallback.pageArea ?? {
    x: fallback.x, top: fallback.top, height: fallback.availHeight,
  };
  const distance = (from: SourcePoint, to: SourcePoint, ctx: PlaceContext): number => {
    const start = areaOf(from, ctx), end = areaOf(to, ctx);
    const a = regionOf(from), b = regionOf(to);
    const span = a === undefined || b === undefined ? (to.page.Number - from.page.Number) * start.height
      : regions[b].offset - regions[a].offset;
    return span + (end.top - to.top) - (start.top - from.top);
  };
  const overlay: FlowElement = {
    [pageOverlay]: 'after',
    place(ctx) {
      const current = regions.length;
      regions.push({ ctx, offset });
      offset += ctx.availHeight;
      byPage.set(ctx.page.Number, current);
      if (ctx.pageArea !== undefined) byArea.set(ctx.pageArea, current);
      for (const [child, job] of pending) {
        if (c.placedInline.has(child)) { pending.delete(child); continue; }
        let next = job;
        if (next === undefined) {
          const { start, end } = c.inlineEdges.get(child.inlineContaining!) ?? {};
          const source = c.staticPositions.get(child);
          if (start !== undefined && end !== undefined) {
            const region = regionOf(start);
            if (region === undefined) continue;
            const at = regions[region].ctx;
            const startArea = areaOf(start, at), endArea = areaOf(end, at);
            const x = start.x - startArea.x, y = startArea.top - start.top;
            const width = Math.max(0, end.x - endArea.x - x);
            const height = Math.max(0, distance(start, end, at));
            const staticPosition = source && {
              x: (source.x - areaOf(source, at).x - x) / PT_PER_PX,
              y: distance(start, source, at) / PT_PER_PX, rectangle: source.rectangle,
            };
            const box = absoluteItem(child, width / PT_PER_PX, height / PT_PER_PX, x / PT_PER_PX, y / PT_PER_PX,
              c, staticPosition);
            next = { region, elements: [firstPageOverlay(() => [box])], start, end };
          } else {
            if (ctx.hasFlowRemainder || hasPendingAncestor(child)) continue;
            const region = source !== undefined && child.style.top === 'auto' && child.style.bottom === 'auto' ? regionOf(source) : 0;
            if (region === undefined) continue;
            const at = regions[region].ctx;
            const box = absoluteItem(child, at.width / PT_PER_PX, at.availHeight / PT_PER_PX, 0, 0, c,
              source && staticPositionOf(source, at.x, at.top));
            next = { region, elements: [firstPageOverlay(() => [box])] };
          }
        }
        // A caller-owned rect can discover the end after an earlier call.
        // Replay the positioned fragments in those rects using their original geometry.
        const endRegion = next.end && regionOf(next.end);
        for (; next.region <= current && next.elements.length > 0; next.region++) {
          const where = regions[next.region].ctx;
          const batch = next.elements;
          const elements: FlowElement[] = [];
          const actual = { ...where, deferOverlay: (element: FlowElement) => { elements.push(element); } };
          const matrix = next.region === endRegion ? next.end?.matrix : next.start?.matrix;
          const paint = () => {
            for (const element of batch) {
              const { remainder } = element.place(actual);
              if (remainder !== null) elements.push(remainder);
            }
          };
          const draw = () => matrix === undefined ? paint() : paintWithTransform(actual, matrix, paint);
          if (where.page !== ctx.page) c.stacking.paint(actual, draw);
          else draw();
          next.elements = elements;
        }
        if (next.elements.length === 0) pending.delete(child);
        else pending.set(child, next);
      }
      if (pending.size === 0) { regions.length = 0; byPage.clear(); }
      return { usedHeight: 0, drew: false, remainder: pending.size === 0 ? null : overlay };
    },
  };
  return overlay;
}

function absoluteItem(
  box: BoxNode, cw: number, ch: number, x: number, y: number, c: Ctx,
  staticPosition: StaticPosition = { x: 0, y: 0 },
): PositionedBox {
  const s = box.style;
  const insets = resolveInsets(s, cw);
  const horizontal = insets.insetLeft + insets.insetRight;
  const vertical = insets.insetTop + insets.insetBottom;
  const left = insetOffset(s.left, cw), right = insetOffset(s.right, cw);
  const top = insetOffset(s.top, ch), bottom = insetOffset(s.bottom, ch);
  const ml = marginPx(s.marginLeft, cw) ?? 0, mr = marginPx(s.marginRight, cw) ?? 0;
  const mt = marginPx(s.marginTop, cw) ?? 0, mb = marginPx(s.marginBottom, cw) ?? 0;
  const { rectangle } = staticPosition;
  const alignX = rectangle?.alignX ?? 0, alignY = rectangle?.alignY ?? 0;
  const anchorX = staticPosition.x + (rectangle?.width ?? 0) * alignX;
  const staticWidth = alignX === 0 ? cw - anchorX : alignX === 1 ? anchorX : 2 * Math.min(anchorX, cw - anchorX);
  const available = (left === undefined && right === undefined ? staticWidth : cw - (left ?? 0) - (right ?? 0))
    - horizontal - ml - mr;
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
    x: x + (left ?? (right === undefined ? anchorX - alignX * (w + ml + mr) : cw - right - w - ml - mr)) + ml,
    y: y + (top ?? (bottom === undefined
      ? staticPosition.y + alignY * ((rectangle?.height ?? 0) - h - mt - mb)
      : ch - bottom - h - mt - mb)) + mt,
    width: w, height: h,
  }, cw, ch, c);
}

function mapPositionedBlock(
  r: ResolvedBox, spaceBefore: number, c: Ctx, containingHeight?: number, ordinal?: number,
): FlowElement[] {
  const value = layoutItem(r.box, r, c, ordinal, 'block');
  const { frame } = value;
  const width = r.contentWidth + (frame.insetLeft + frame.insetRight) / PT_PER_PX;
  const statedHeight = layoutLength(r.box.style.height, containingHeight);
  const contentHeight = statedHeight ?? value.prepare(r.contentWidth).height;
  const height = contentHeight + (frame.insetTop + frame.insetBottom) / PT_PER_PX;
  const containingWidth = r.containingWidth ?? width;
  const positioned = positionedItem({ value, x: r.marginLeft, y: 0, width, height, fixedBlockSize: statedHeight !== undefined },
    containingWidth, containingHeight, c);
  const expectedWidth = r.box.float === 'none' ? containingWidth : width + r.marginLeft + r.marginRight;
  const fixedFlowBlock = r.box.float === 'none' && statedHeight !== undefined && r.box.style.display === 'block';
  return positionedBoxes([positioned], pt(expectedWidth), pt(height), [], {
    spaceBefore, clear: clearOf(r.box.clear),
    fragmentRows: r.box.float === 'none' || statedHeight !== undefined ? 'positioned' : undefined,
    paginateOverflow: r.box.style.transform.length > 0 || fixedFlowBlock,
  });
}

function columnContribution(
  area: { value: BoxNode; column: number; columns: number }, width: number, c: Ctx, inherited?: GridInheritance,
): GridContribution {
  const box = area.value;
  const s = box.style;
  const natural = intrinsicWidth(box, width, c, inherited);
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

type GridTrackSizing = ReturnType<typeof sizeGridTracks>;
type GridPlacement = ReturnType<typeof gridPlacement>;
type GridArea = GridPlacement['areas'][number];

interface GridInheritedAxis extends InheritedPlacementAxis {
  gap: number;
  sizing?: GridTrackSizing;
}

interface GridInheritance {
  columns?: GridInheritedAxis;
  rows?: GridInheritedAxis;
}

function gridGap(value: ComputedStyle['rowGap'], basis?: number, inherited?: GridInheritedAxis): number {
  return value === 'normal' ? inherited?.gap ?? 0 : layoutLength(value, basis) ?? 0;
}

function gridPlacement(
  children: BoxNode[], style: ComputedStyle, width?: number, height?: number, inherited?: GridInheritance,
) {
  const columnGap = gridGap(style.columnGap, width, inherited?.columns);
  const rowGap = gridGap(style.rowGap, height, inherited?.rows);
  const grid = placeGrid(children, style, (box) => box.style, {
    columns: { available: width, minimum: layoutLength(style.minWidth), maximum: layoutLength(style.maxWidth),
      gap: columnGap, inherited: inherited?.columns },
    rows: { available: height, minimum: layoutLength(style.minHeight), maximum: layoutLength(style.maxHeight),
      gap: rowGap, inherited: inherited?.rows },
  });
  return { ...grid, columnGap, rowGap };
}

function subgridOf(area: GridArea, grid: GridPlacement): (GridInheritance & { children: BoxNode[] }) | undefined {
  const box = area.value;
  const s = box.style;
  if (box.kind === 'table' || box.content.kind !== 'blocks'
    || (s.display !== 'grid' && s.display !== 'inline-grid')) return undefined;
  const columns = s.gridTemplateColumns.subgrid ? { ...gridAxisSlice(
    grid.columns, grid.columnLines, grid.columnNamedAreas, area.column, area.columns), gap: grid.columnGap } : undefined;
  const rows = s.gridTemplateRows.subgrid ? { ...gridAxisSlice(
    grid.rows, grid.rowLines, grid.rowNamedAreas, area.row, area.rows), gap: grid.rowGap } : undefined;
  return columns || rows ? { columns, rows, children: box.content.children } : undefined;
}

/** Use the parent track intervals. The subgrid edges reduce the first and
 *  last tracks, and a change of gap is centered on each interior line. */
function alignSubgridAxis(
  axis: GridInheritedAxis | undefined, parent: GridTrackSizing, origin: number,
  before: number, after: number, gapValue: ComputedStyle['rowGap'],
): GridInheritedAxis | undefined {
  if (axis === undefined) return undefined;
  const tracks = axis.tracks.length;
  const [offset, size] = parent.interval(origin, tracks);
  const used = Math.max(0, size - before - after);
  const difference = (gridGap(gapValue, used, axis) - axis.gap) / 2;
  return { ...axis, sizing: {
    used,
    interval(start, span) {
      const [position, length] = parent.interval(origin + start, span);
      const leading = start === 0 ? before : difference;
      const trailing = start + span === tracks ? after : difference;
      return [position - offset - before + leading, Math.max(0, length - leading - trailing)];
    },
  } };
}

/** Project the descendants' sizing contributions to the parent tracks. */
function subgridContributions(
  children: GridContribution[], start: number, span: number, before: number, after: number, gapChange: number,
): GridContribution[] {
  const transfer = (item: GridContribution, from: number, length: number, extra: number): GridContribution => ({
    start: start + from, span: length, min: item.min + extra, max: item.max + extra,
    constrainedMin: (item.constrainedMin ?? 0) + extra,
  });
  if (children.length === 0) {
    const edges = before + after;
    return edges === 0 ? [] : [{ start, span, min: edges, max: edges, constrainedMin: edges }];
  }
  const half = gapChange / 2;
  let first = span, last = 0;
  const result = children.map((item) => {
    const end = item.start + item.span;
    first = Math.min(first, item.start);
    last = Math.max(last, end);
    return transfer(item, item.start, item.span, (item.start === 0 ? before : half) + (end === span ? after : half));
  });
  // An edge with empty tracks still affects sizing. Extend contributions
  // from the closest occupied track over those empty tracks to the edge.
  for (const item of children) {
    const end = item.start + item.span;
    if (before !== 0 && first > 0 && item.start === first) {
      result.push(transfer(item, 0, end, before + (end === span ? after : half)));
    }
    if (after !== 0 && last < span && end === last) {
      result.push(transfer(item, item.start, span - item.start, (item.start === 0 ? before : half) + after));
    }
  }
  return result;
}

function gridColumnContributions(
  grid: GridPlacement, area: GridArea, width: number, c: Ctx, subgrid = subgridOf(area, grid),
): GridContribution[] {
  if (!subgrid?.columns) return [columnContribution(area, width, c, subgrid)];
  const s = area.value.style;
  const nested = gridPlacement(subgrid.children, s, undefined, layoutLength(s.height), subgrid);
  const sizes = nested.areas.flatMap((item) => gridColumnContributions(nested, item, width, c));
  const insets = resolveInsets(s, 0);
  return subgridContributions(sizes, area.column, area.columns,
    insets.insetLeft + (marginPx(s.marginLeft, 0) ?? 0), insets.insetRight + (marginPx(s.marginRight, 0) ?? 0),
    nested.columnGap - grid.columnGap);
}

type GridAlignment = Exclude<ComputedStyle['justifySelf'] | ComputedStyle['alignSelf'], 'auto'>;

/** Place a grid item's border box inside one axis of its assigned area. */
function gridItemAxis(
  area: number, inset: number, margins: [number | undefined, number | undefined],
  align: GridAlignment, replaced: boolean,
  sizes: { stated?: number; min?: number; max?: number; natural: number }, subgridded = false,
): { offset: number; borderSize: number; contentSize: number; stretches?: boolean } {
  const [before, after] = margins;
  const available = area - inset - (before ?? 0) - (after ?? 0);
  if (subgridded) {
    const contentSize = Math.max(0, available);
    return { offset: before ?? 0, borderSize: inset + contentSize, contentSize };
  }
  const automatic = Number(before === undefined) + Number(after === undefined);
  const stretch = automatic === 0 && (align === 'stretch' || (align === 'normal' && !replaced));
  const contentSize = Math.max(sizes.min ?? 0, Math.min(sizes.max ?? Infinity,
    sizes.stated ?? (stretch ? available : sizes.natural)));
  const borderSize = contentSize + inset;
  const free = area - borderSize - (before ?? 0) - (after ?? 0);
  const offset = (before ?? 0) + (automatic === 0
    ? gridOffset(align === 'baseline' ? 'start' : align === 'last baseline' ? 'end' : align, free)
    : before === undefined ? Math.max(0, free) / automatic : 0);
  return { offset, borderSize, contentSize, stretches: stretch };
}

/** Grid columns settle before a row contribution can measure wrapping. A
 *  row subgrid reaches this step with its inherited placement established
 *  but no row intervals yet. It contributes the measured rows recursively. */
function measureGrid(
  style: ComputedStyle, children: BoxNode[], width: number, c: Ctx, allocatedHeight?: number,
  inherited?: GridInheritance,
) {
  const minHeight = layoutLength(style.minHeight) ?? 0;
  const maxHeight = layoutLength(style.maxHeight) ?? Infinity;
  const statedHeight = layoutLength(style.height);
  const height = inherited?.rows ? inherited.rows.sizing?.used
    : allocatedHeight ?? (statedHeight === undefined ? undefined : Math.max(minHeight, Math.min(statedHeight, maxHeight)));
  const grid = gridPlacement(children, style, width, height, inherited);
  const regions = grid.areas.map((area) => {
    const subgrid = subgridOf(area, grid);
    return { area, subgrid, intrinsic: subgrid?.columns ? undefined : columnContribution(area, width, c, subgrid) };
  });
  const columns = inherited?.columns?.sizing ?? sizeGridTracks(grid.columns,
    regions.flatMap(({ area, subgrid, intrinsic }) => intrinsic ? [intrinsic]
      : gridColumnContributions(grid, area, width, c, subgrid)), width, grid.columnGap, style.justifyContent);
  const ordinal = new Map<BoxNode, number>();
  for (const box of children) if (box.kind === 'list-item') ordinal.set(box, listStart(box) + ordinal.size);

  const itemContext = { ...c, gridItem: true };
  const items = regions.map(({ area, subgrid, intrinsic }) => {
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
    const inlineRoom = areaWidth - horizontal - (leftMargin ?? 0) - (rightMargin ?? 0);
    const intrinsicEdges = resolveInsets(s, 0);
    const intrinsicExtra = intrinsicEdges.insetLeft + intrinsicEdges.insetRight
      + (marginPx(s.marginLeft, 0) ?? 0) + (marginPx(s.marginRight, 0) ?? 0);
    const inline = gridItemAxis(areaWidth, horizontal, [leftMargin, rightMargin], justify, replaced, {
      stated: layoutLength(s.width, areaWidth),
      min: layoutLength(s.minWidth, areaWidth),
      max: layoutLength(s.maxWidth, areaWidth),
      natural: intrinsic ? Math.max(intrinsic.min - intrinsicExtra, Math.min(inlineRoom, intrinsic.max - intrinsicExtra)) : 0,
    }, subgrid?.columns !== undefined);
    const inheritedColumns = alignSubgridAxis(subgrid?.columns, columns, area.column,
      insets.insetLeft + (leftMargin ?? 0), insets.insetRight + (rightMargin ?? 0), s.columnGap);
    const value = layoutItem(box, insets, itemContext, ordinal.get(box), 'item');
    const natural = subgrid?.rows ? 0 : value.prepare(inline.contentSize, undefined,
      inheritedColumns ? { columns: inheritedColumns } : undefined).height;
    const fixedHeight = layoutLength(s.height);
    const intrinsicHeight = Math.max(layoutLength(s.minHeight) ?? 0,
      Math.min(layoutLength(s.maxHeight) ?? Infinity, fixedHeight ?? natural));
    return { area, value, x: left + inline.offset, width: inline.borderSize, contentWidth: inline.contentSize,
      areaWidth, insets, vertical, replaced, topMargin, bottomMargin, align, natural, intrinsicHeight,
      subgrid, inheritedColumns };
  });
  const rowContributions: GridContribution[] = inherited?.rows?.sizing ? [] : items.flatMap((item) => {
    const { area, vertical, topMargin, bottomMargin, intrinsicHeight, subgrid } = item;
    const s = area.value.style;
    if (subgrid?.rows) {
      const nested = measureGrid(s, subgrid.children, item.contentWidth, c, undefined,
        { columns: item.inheritedColumns, rows: subgrid.rows });
      return subgridContributions(nested.rowContributions, area.row, area.rows,
        item.insets.insetTop + (topMargin ?? 0), item.insets.insetBottom + (bottomMargin ?? 0),
        nested.grid.rowGap - grid.rowGap);
    }
    const edges = vertical + (topMargin ?? 0) + (bottomMargin ?? 0);
    const size = intrinsicHeight + edges;
    const constrainedMin = Math.max(layoutLength(s.minHeight) ?? 0,
      Math.min(layoutLength(s.maxHeight) ?? Infinity, layoutLength(s.height) ?? 0)) + edges;
    return [{ start: area.row, span: area.rows, min: size, max: size, constrainedMin }];
  });
  return { grid, minHeight, maxHeight, height, columns, items, rowContributions };
}

function gridAbsoluteInterval(
  lines: readonly [number | undefined, number | undefined], count: number,
  sizing: GridTrackSizing, paddingStart: number, paddingEnd: number,
): [number, number] {
  const [first, last] = lines;
  const edge = (line: number, start: boolean) => {
    if (line === 0) return sizing.interval(0, 1)[0];
    if (start && line < count) return sizing.interval(line, 1)[0];
    const [offset, size] = sizing.interval(line - 1, 1);
    return offset + size;
  };
  const start = first === undefined || count === 0 ? paddingStart : edge(first, true);
  const end = last === undefined || count === 0 ? paddingEnd : edge(last, false);
  return [start, Math.max(0, end - start)];
}

function gridPositionMarker(
  r: ResolvedBox, grid: GridPlacement, columns: GridTrackSizing, rows: GridTrackSizing, c: Ctx,
): ((ctx: PlaceContext) => void) | undefined {
  const children = r.box.layoutPositioned;
  const positioned = r.box.positioned;
  if (!children?.length && !positioned?.length) return undefined;
  const style = r.box.style;
  const border = (width: number, style: ComputedStyle['borderLeftStyle']) =>
    style === 'none' || style === 'hidden' ? 0 : width;
  const areas = new Map<BoxNode, LayoutPosition>();
  for (const box of positioned ?? []) {
    if (box.style.position !== 'absolute') continue;
    const lines = grid.absoluteArea(box.style);
    const [x, width] = gridAbsoluteInterval(lines.columns, grid.columns.length, columns,
      border(style.borderLeftWidth, style.borderLeftStyle) - r.insetLeft,
      r.contentWidth + r.insetRight - border(style.borderRightWidth, style.borderRightStyle));
    const [y, height] = gridAbsoluteInterval(lines.rows, grid.rows.length, rows,
      border(style.borderTopWidth, style.borderTopStyle) - r.insetTop,
      rows.used + r.insetBottom - border(style.borderBottomWidth, style.borderBottomStyle));
    areas.set(box, { box, x, y, rectangle: { width, height, alignX: 0, alignY: 0 } });
  }
  const positions = (children ?? []).filter(box => box.hasStaticPosition).map((box): LayoutPosition => {
    const area = areas.get(box);
    const align = box.style.alignSelf === 'auto' ? style.alignItems : box.style.alignSelf;
    const justify = box.style.justifySelf === 'auto' ? style.justifyItems : box.style.justifySelf;
    return {
      box, x: area?.x ?? 0, y: area?.y ?? 0,
      rectangle: {
        width: area?.rectangle?.width ?? r.contentWidth,
        height: area?.rectangle?.height ?? rows.used,
        alignX: gridOffset(justify, 1),
        alignY: gridOffset(align === 'baseline' ? 'start' : align === 'last baseline' ? 'end' : align, 1),
      },
    };
  });
  const markAreas = markLayoutPositions([...areas.values()], c.gridAreas);
  const markStatic = markLayoutPositions(positions, c.staticPositions);
  if (markAreas === undefined) return markStatic;
  if (markStatic === undefined) return markAreas;
  return ctx => { markAreas(ctx); markStatic(ctx); };
}

function mapGrid(
  r: ResolvedBox, children: BoxNode[], c: Ctx, allocatedHeight?: number, inherited?: GridInheritance,
): FlowElement[] {
  const style = r.box.style;
  const width = r.contentWidth;
  const { grid, minHeight, maxHeight, height, columns, items, rowContributions } =
    measureGrid(style, children, width, c, allocatedHeight, inherited);
  let rowGap = grid.rowGap;
  let rows = inherited?.rows?.sizing ?? sizeGridTracks(grid.rows, rowContributions, height, rowGap, style.alignContent);
  if (height === undefined) {
    const bounded = Math.max(minHeight, Math.min(maxHeight, rows.used));
    // Cyclic percentages contribute as auto tracks and zero gaps during
    // intrinsic sizing. Resolve them against that height for placement.
    const finalGap = gridGap(style.rowGap, bounded, inherited?.rows);
    const relativeTracks = grid.rows.some(({ min, max }) => [min, max].some(
      (value) => typeof value === 'object' && !('fr' in value) && fixedPx(value) === undefined));
    if (bounded !== rows.used || relativeTracks || finalGap !== rowGap) {
      rows = sizeGridTracks(grid.rows, rowContributions, bounded, finalGap, style.alignContent);
      rowGap = finalGap;
    }
  }
  const fixedRows = grid.rows.map(({ min, max }) => {
    if (typeof min === 'string' || typeof max === 'string' || 'fr' in max) return false;
    const minimum = layoutLength(min, height);
    return minimum !== undefined && minimum === layoutLength(max, height);
  });
  const rects = items.map(({ area, value, x, width, areaWidth, insets, vertical, replaced, topMargin, bottomMargin,
    align, natural, subgrid, inheritedColumns }) => {
    const s = area.value.style;
    const [top, areaHeight] = rows.interval(area.row, area.rows);
    const statedHeight = layoutLength(s.height, areaHeight);
    const block = gridItemAxis(areaHeight, vertical, [topMargin, bottomMargin], align, replaced, {
      stated: statedHeight, min: layoutLength(s.minHeight, areaHeight),
      max: layoutLength(s.maxHeight, areaHeight), natural,
    }, subgrid?.rows !== undefined);
    const fixedBlockSize = statedHeight !== undefined
      || block.stretches && fixedRows.slice(area.row, area.row + area.rows).every(fixed => fixed);
    const inheritedRows = subgrid?.rows && alignSubgridAxis({ ...subgrid.rows, gap: rowGap }, rows, area.row,
      insets.insetTop + (topMargin ?? 0), insets.insetBottom + (bottomMargin ?? 0), s.rowGap);
    const positioned = subgrid ? { ...value, prepare: (w: number, h?: number) => value.prepare(w, h,
      { columns: inheritedColumns, rows: inheritedRows }) } : value;
    return { value: positioned, x, y: top + block.offset, width, height: block.borderSize, containingWidth: areaWidth,
      fixedBlockSize, row: { top, height: areaHeight, column: area.column } };
  });
  const rowBounds = fixedRows.map((fixed, i) => {
    const [top, height] = rows.interval(i, 1);
    return { top, height, fixed };
  });
  return positionLayoutItems(rects, width, rows.used, c, rowBounds, 'grid', gridPositionMarker(r, grid, columns, rows, c),
    layoutLength(style.height, allocatedHeight) !== undefined);
}

/** CSS list-style-type values that NUMBER rather than bullet. */
const ORDERED_TYPES = new Set([
  'decimal', 'decimal-leading-zero', 'lower-alpha', 'upper-alpha',
  'lower-roman', 'upper-roman', 'lower-latin', 'upper-latin',
]);

/** The end of the run of consecutive list-item boxes starting at `i`. */
function listRunEnd(resolved: ResolvedBox[], i: number, fragments: FragmentLinks): number {
  let j = i;
  while (j < resolved.length && ordinaryListItem(resolved[j].box, fragments)) j += 1;
  return j;
}

function ordinaryListItem(box: BoxNode, fragments: FragmentLinks): boolean {
  return box.kind === 'list-item' && box.style.transform.length === 0
    && box.style.position === 'static' && !box.positioned?.length && box.style.breakBefore !== 'page'
    && (box.el === null || !fragments.target(box.el));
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
  const layout = new Map<FlowListItem, HtmlListItemLayout>();
  const items: FlowListItem[] = run.map((r, i) => {
    // gaps[0] belongs to the whole list; the later ones space the items.
    const item: FlowListItem = { spaceBefore: i === 0 ? 0 : pt(gaps[i]) };
    const box = r.box;
    // A table cannot carry display:list-item, so this run holds BlockBoxes
    // only; the guard narrows the type rather than claiming anything.
    if (box.kind === 'table') { item.text = ''; return item; }
    if (box.content.kind === 'inline') {
      const lineKeep = gridLineKeep(box.style, c);
      const height = layoutLength(box.style.height);
      const leading = cssLineHeight(box.style);
      if (leading !== undefined && leading > 0) item.leading = pt(leading);
      const runs = scaleTextRuns(box.content.runs, box.style, c, r.contentWidth, height);
      if (box.content.atomics.some(a => a.kind === 'box' || a.kind === 'static-position' || a.kind === 'containing-edge'
        || a.kind === 'fragment-anchor')) {
        layout.set(item, {
          atomics: atomicsOf(box.content, r.contentWidth, c, height), lineKeep,
        });
        item.text = runs;
        return item;
      }
      for (const a of box.content.atomics) {
        c.skipped.push({
          el: a.el, kind: 'dropped', construct: 'image',
          detail: a.el.attrs.get('src') ?? '',
        });
      }
      // An item must carry `text` or `blocks`; '' is the empty-item spelling.
      item.text = runs.length > 0 ? runs : '';
      if (lineKeep !== undefined) layout.set(item, { lineKeep });
      return item;
    }
    // `blocks` ALONE — setting `text: ''` beside it emits an extra empty text
    // element which then owns the marker, so an item opening with a nested
    // list would draw its marker on a blank line.
    const itemContext: Ctx = { ...c, preservePageBreakMarkers: true };
    const blocks = mapSiblings(box.content.children, r.contentWidth, itemContext, undefined, box.content.staticChildren);
    c.lastFloat = itemContext.lastFloat;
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
  }, layout);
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
function mapSiblings(
  boxes: BoxNode[], widthPx: number, c: Ctx, containingHeight?: number, staticChildren?: Map<number, BoxNode[]>,
  keepFirstBreakMargin = false, keepLastBreakMargin = false, keepFirstClearanceMargin = false,
): FlowElement[] {
  return runOperation('mapSiblings', undefined, (context) =>
    mapSiblingsSteps(boxes, widthPx, c, context, containingHeight, staticChildren,
      keepFirstBreakMargin, keepLastBreakMargin, keepFirstClearanceMargin));
}

function* mapSiblingsSteps(
  boxes: BoxNode[], widthPx: number, c: Ctx, context: OperationContext, containingHeight?: number,
  staticChildren?: Map<number, BoxNode[]>, keepFirstBreakMargin = false, keepLastBreakMargin = false,
  keepFirstClearanceMargin = false,
): OperationSteps<FlowElement[]> {
  if (boxes.length === 0) return [];
  const resolved = resolveBoxes(boxes, widthPx, (box) => {
    const display = box.style.display;
    return display === 'grid' || display === 'inline-grid' || display === 'flex' || display === 'inline-flex'
      ? intrinsicWidth(box, widthPx, c) : measureBox(box);
  });
  const capturePrintStart = boxes[0].el?.parent?.kind === 'document'
    ? (margins: PrintStartMargins) => { c.printStartMargins = margins; } : undefined;
  const gaps = collapseMargins(resolved, c.ignorePageBreaks, keepLastBreakMargin, capturePrintStart);
  const out: FlowElement[] = [];

  // A box may produce no element at all — a skipped table, an empty block.
  // Its gap must land on the NEXT box that does, or the space disappears.
  let carry = 0;
  let i = 0;
  let ordinal: number | undefined;
  let completedlower = 0;
  const observe = (elements: FlowElement[], boxes: BoxNode[], after: boolean, offset: number): void => {
    let i = after ? elements.length - 1 : 0;
    while (isForcedPageBreak(elements[i])) i += after ? -1 : 1;
    if (elements[i] === undefined) return;
    [elements[i]] = paintOrderedBoxes([elements[i]], (where, paint) => {
      const result = paint();
      if (result.remainder === null || (!after && result.drew)) {
        const top = where.top - (after ? result.usedHeight : 0) - offset;
        for (const box of boxes) {
          if (after || !c.staticPositions.has(box))
            c.staticPositions.set(box, { page: where.page, x: where.x, top, pageArea: where.pageArea });
        }
      }
      return result;
    });
  };
  while (i < resolved.length) {
    operationUnit: {
    const boxIndex = i;
    const r = resolved[i];
    const box = r.box;
    const startsNewPage = !c.ignorePageBreaks && breaksBefore(box);
    if (startsNewPage) carry = 0;
    // The first float's independent margin stays on the float even though
    // the sibling gap starts at zero.
    const gap = i === 0 && box.float !== 'none' && c.makeFloat !== undefined ? resolved[i].marginTop : gaps[i];
    carry += i === 0 && keepFirstBreakMargin && startsNewPage ? outerMargins(resolved[i]).top : gap;
    const childContext: Ctx = c.preservePageBreakMarkers === 'leading'
      && out.some(element => !isForcedPageBreak(element) && element[pageOverlay] === undefined)
      ? { ...c, preservePageBreakMarkers: undefined } : c;
    let els: FlowElement[];
    if (resolved[i].box.kind === 'list-item') {
      ordinal ??= listStart(resolved[i].box);
      if (ordinaryListItem(resolved[i].box, c.fragments) && staticChildren === undefined) {
        const end = listRunEnd(resolved, i, c.fragments);
        els = mapList(resolved.slice(i, end), gaps.slice(i, end), pt(carry), childContext, ordinal);
        ordinal += end - i;
        i = end;
      } else {
        els = mapBox(resolved[i++], pt(carry), childContext, containingHeight, ordinal++);
      }
    } else {
      ordinal = undefined;
      els = mapBox(resolved[i], pt(carry), childContext, containingHeight);
      i += 1;
    }
    if (childContext !== c) c.lastFloat = childContext.lastFloat;
    const firstInFlow = els.findIndex(el => el[pageOverlay] === undefined);
    // The first in-flow child's authored break belongs at the start of the
    // containing block, before any leading floats belonging to that block.
    const first = els[firstInFlow];
    let childMargin: number | undefined;
    if (startsNewPage && box.style.breakBefore !== 'page' && first?.float !== undefined && breaksBefore(box, true)) {
      const boundary = els.findIndex(element => element.float === undefined && element[pageOverlay] === undefined);
      if (els[boundary] === authoredPageBreak) {
        els.splice(boundary, 1);
        els.splice(firstInFlow, 0, leadingFloatPageBreak);
        if (r.insetTop === 0) childMargin = adjoiningChildTopMargin(r);
      }
    }
    if (startsNewPage && els[firstInFlow] === leadingFloatPageBreak && r.insetTop === 0) {
      const float = els.find((el, index) => index > firstInFlow && el[pageOverlay] === undefined);
      const placement = float && htmlLeadingFloatPlacement.get(float);
      if (float?.float !== undefined && (childMargin !== undefined || placement?.breakMargin !== undefined)) {
        // The wrapper and its first block share one adjoining margin. The
        // float advances the pen by that amount and keeps its own paint offset.
        htmlLeadingFloatPlacement.set(float, { ...placement, breakMargin: pt(outerMargins(r).top) });
        const sharedGap = carry + (childMargin ?? 0);
        const index = els.findIndex((el, index) => index > firstInFlow && el.float === undefined && el[pageOverlay] === undefined);
        if (index >= 0 && sharedGap !== 0) {
          const element = els[index];
          els[index] = withSpaceBefore(element, (element.spaceBefore ?? 0) - pt(sharedGap));
        }
      }
    }
    const startsWithBreak = isForcedPageBreak(els[firstInFlow]);
    // At a closed top edge the first clearing child's margin belongs inside
    // the parent's frame. The sibling gap walk normally drops the first gap.
    if (boxIndex === 0 && keepFirstClearanceMargin && first?.float === undefined
      && (first?.clear !== undefined || first?.innerClearances !== undefined)) {
      const top = outerMargins(resolved[boxIndex]).top;
      if (top !== 0) els[firstInFlow] = withSpaceBefore(first, (first.spaceBefore ?? 0) + pt(top));
    }
    if (!c.ignorePageBreaks && box.el !== null && box.style.breakBefore === 'page' && box.float === 'none'
      && !startsWithBreak) {
      out.push(authoredPageBreak);
    }
    // A flex line or grid track can propagate a break discovered only after
    // layout. If it starts the box, keep only the margin on the new page.
    if (startsWithBreak && !startsNewPage && boxIndex > 0) {
      const top = outerMargins(resolved[boxIndex]).top;
      const first = els.findIndex(el => !isForcedPageBreak(el) && el[pageOverlay] === undefined);
      if (first >= 0 && top !== carry) {
        const element = els[first];
        els[first] = withSpaceBefore(element, (element.spaceBefore ?? 0) + pt(top - carry));
      }
    } else if (!startsNewPage && boxIndex > 0 && els[firstInFlow]?.floatIndependent) {
      const top = outerMargins(resolved[boxIndex]).top;
      if (top !== 0) els[firstInFlow] = withLeadingPageBreakMargin(els[firstInFlow], pt(top));
    }
    if (els.length === 0) break operationUnit;
    const leading = staticChildren?.get(boxIndex);
    if (leading !== undefined && !out.some(element => !isForcedPageBreak(element)))
      observe(els, leading, false, 0);
    const following = staticChildren?.get(i);
    if (following !== undefined) observe(els, following, true, pt(outerMargins(resolved[i - 1]).bottom));
    out.push(...els);
    carry = 0;

    }
    yield context.progress('lower', ++completedlower, undefined, undefined);
  }
  if (keepLastBreakMargin && isForcedPageBreak(out.at(-1))) {
    // The final positioned slice uses this spacing before its ending inset.
    // The empty block can also be the static-position anchor of a child.
    const margin = out.length === 1 && !keepFirstBreakMargin ? carry : gaps[resolved.length];
    const trailing: FlowElement[] = [{
      spaceBefore: pt(margin), placeWhenEmpty: true,
      place: () => ({ usedHeight: 0, drew: false, remainder: null }),
    }];
    const following = staticChildren?.get(resolved.length);
    if (following !== undefined) observe(trailing, following, true, 0);
    out.push(...trailing);
  }
  return out;
}

/** Resolve the first in-flow block's adjoining margin with leading floats. */
function sharedLeadingFloatMargin(
  margins: PrintStartMargins | undefined, elements: FlowElement[], first: number, width: number,
): number | undefined {
  const shared = margins?.withLeadingFloats;
  if (shared === undefined) return undefined;
  const { clearance } = shared;
  if (clearance === undefined && !shared.needsFloatChannel) return shared.margin;

  const floatInsets = { left: 0, right: 0 };
  let clearanceMargin: number | undefined;
  for (let i = first; i < elements.length; i++) {
    const element = elements[i];
    if (isForcedPageBreak(element)) {
      if (clearance !== undefined) return undefined;
      continue;
    }
    if (element[pageOverlay] !== undefined) continue;
    const fl = element.float;
    if (fl !== undefined) {
      floatInsets[fl.side] = Math.max(floatInsets[fl.side], fl.content.width + fl.content.spacing);
      if (clearance !== undefined && (clearance.side === 'both' || clearance.side === fl.side))
        clearanceMargin = clearance.margin;
      continue;
    }
    // Clearance separates the adjoining margins. The placers use the
    // margin above the clearing box and put its border edge at the float bottom.
    if (clearanceMargin !== undefined) return clearanceMargin;
    if (!shared.needsFloatChannel) return shared.margin;
    // An independent block starts after any floats that leave too little room.
    const available = width - floatInsets.left - floatInsets.right;
    const fits = available > 0 && element.floatIndependent === true && element.measure?.({
      width: available, availHeight: Infinity, besideFloat: true, floatInsets, leadingFloats: true,
    })?.fits === true;
    return fits ? shared.margin : undefined;
  }
  return undefined;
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
  let fragments!: FragmentLinks;
  const { boxes, fixed, inlinePositioned, unsupported, report, resolveStyleFont, stackingOrder, stackingContexts } = buildBoxes(root, options.resolveFamily, limits,
    options.stylesheetFonts, options.interactiveForms, styles => fragments = new FragmentLinks(styles));
  // The SAME array, so the flow phase appends to what the box phase produced
  // — one list rather than a merge step that could reorder or lose a record.
  // It is `report` in the two pure leaves and `skipped` here, because that is
  // the public field's name; this line is where the two meet.
  const containingWidthPx = options.width / PT_PER_PX;
  const stacking = new CssPaintOrder();
  const c: Ctx = {
    resolveStyleFont, skipped: report, unsupported, stackingOrder, stackingContexts, stacking, resolveImage: options.resolveImage,
    imageData: new WeakMap(),
    backgroundImages: new WeakMap(),
    staticPositions: new WeakMap(),
    gridAreas: new WeakMap(),
    inlineEdges: new WeakMap(),
    placedInline: new WeakSet(),
    fragments,
    nextFieldName: htmlFieldNames(),
    makeFloat: options.makeFloat, renderSvg: options.renderSvg,
    onNotRendered: options.onNotRendered, containingWidthPx,
  };
  const elements = yield* mapSiblingsSteps(boxes, containingWidthPx, c, context);
  if (inlinePositioned.length > 0) elements.unshift(inlineContainingOverlay(inlinePositioned, c));
  for (const box of fixed) {
    elements.push(repeatedPageOverlay(ctx => {
      const source = c.staticPositions.get(box);
      const autoBlock = box.style.top === 'auto' && box.style.bottom === 'auto';
      if (autoBlock && source !== undefined && source.page.Number > ctx.page.Number) return undefined;
      const sourceArea = source?.pageArea ?? ctx.pageArea;
      const staticPosition = source && staticPositionOf(source, sourceArea?.x ?? ctx.x, sourceArea?.top ?? ctx.top);
      return absoluteItem(box, ctx.width / PT_PER_PX, ctx.availHeight / PT_PER_PX, 0, 0, c, staticPosition);
    }));
  }
  const lowered = stackingOrder === undefined && !stacking.separateFlowBackgrounds ? elements
    : paintOrderedBoxes(elements, (ctx, paint) => stacking.paint(ctx, paint));
  for (const element of lowered) {
    if (element.spaceBefore) htmlPageBreakMargins.set(element, element.spaceBefore);
  }
  const firstIndex = lowered.findIndex(element => !isForcedPageBreak(element) && element[pageOverlay] === undefined);
  const first = lowered[firstIndex];
  const shared = first?.float === undefined ? undefined
    : sharedLeadingFloatMargin(c.printStartMargins, lowered, firstIndex, options.width);
  const sharedWithFloats = shared !== undefined;
  const margin = pt(shared ?? c.printStartMargins?.margin ?? 0);
  if (first !== undefined && (margin !== 0 || sharedWithFloats || (first.float !== undefined && first.spaceBefore))) {
    const start = { margin, sharedWithFloats };
    htmlStartMargins.set(first, start);
    htmlStartMargins.set(lowered, start);
  }
  return { elements: lowered, skipped: c.skipped, unsupported };
}
