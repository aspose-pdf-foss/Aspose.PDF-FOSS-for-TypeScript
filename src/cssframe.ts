/** One CSS box's frame: the insets it reserves and the ink it paints.
 *
 *  Invariant: a container never holds and paginates its children — CLAUDE.md's
 *  rule under flowblock.ts, and the reason this is a DECORATOR. A block box
 *  lowers to one BoxElement per element its subtree produced, each wrapping
 *  exactly ONE inner element and delegating place/measure to it. A box split
 *  across a column therefore needs no special case, and a nested box is this
 *  wrapping itself — the shape QuotedElement already has.
 *
 *  Invariant: it does NOT import flow.ts. The protocol comes from
 *  flowelement.ts, so flow.ts importing a builder back closes no cycle; the
 *  split flowblock.ts already makes.
 *
 *  Invariant: EVERY LENGTH HERE IS IN POINTS. cssflow.ts crosses the CSS
 *  px -> pt boundary (x 0.75) before building a BoxFrame, and it is the only
 *  place that conversion happens. A frame carrying px renders 33% too large,
 *  which reads as a style choice rather than as a fault.
 *
 *  Invariant: insetTop is reserved by the FIRST slice and insetBottom by the
 *  LAST, and the top and bottom borders follow the same flags; the side
 *  borders draw on every slice. Drop the flags and a box split across a
 *  column draws its top border twice and its bottom border never.
 *
 *  Invariant: the background and the borders are painted BEFORE the inner
 *  element draws, which is why place() measures first. CodeBlockElement takes
 *  the same route for the same reason: paint after, and the fill covers the
 *  text it is supposed to sit behind. measure() and place() run the identical
 *  layout, so the two agree by construction.
 *
 *  Invariant: minHeight is a MINIMUM. Content taller than a stated height
 *  makes the box taller; it never clips. zch2.3 reports the number and cannot
 *  test the rule — measured there, treating height as exact reddens nothing in
 *  that suite — so it lands here.
 *
 *  Invariant: the shortfall is computed against a holder SHARED by every
 *  decorator of one box, a continuation included. Per-element state pads each
 *  slice to the full minimum, so a three-child box 100pt tall comes out 300.
 *  Third instance of the pattern behind a list item's marker, a split table's
 *  TableTagger and QuoteStruct.
 *
 *  An unbounded measurement includes the minimum-height padding. A finite
 *  probe can measure just one continuation, so placement still derives that
 *  padding from the running total. */

import { forcedPageBreak, htmlLeadingFloatPlacement, htmlPageBreakMargins, insetScale, isForcedPageBreak, pageOverlay, wrapPlacementRemainder,
  type Compromise, type MeasureResult } from './flowelement.js';
import type { NoteRef } from './flownotes.js';
import type {
  FloatPaintContext, FlowClear, FlowElement, MeasureContext, PlaceContext, PlaceResult, HeadingSlot,
} from './flowelement.js';
import { fillRect, paintDecoration } from './flowblock.js';
import { floatsWithin, type InnerClearance } from './floatstack.js';
import { paintBox, reserveBoxBackground, type BoxPaintShape, type BoxPaintSpec, type LayerPaint, type LayerSource } from './boxdraw.js';
import {
  resolveRadii, sliceRadii, hasRadius, type CornerSpec, type BgLayer,
} from './boxpaint.js';
import type { BuiltSvg } from './svgembed.js';
import type { CssStackingContext } from './cssbox.js';
import { measureElements, measureElementBaselines, placeElements, type PlaceElementsResult } from './flowplace.js';
import type { BlockAtomic } from './stamp.js';
import { currentPaintTransform, paintClippedFragment, paintWithTransform } from './csstransformpaint.js';
import {
  captureCssPlacement, paintCssFlowBackground, paintCssFlowGroup, paintCssGridContinuation, paintCssLayer,
  paintCssPageSlice, paintCssStackingContext,
} from './csspaintorder.js';
import { IDENTITY, mul, translate, type Matrix } from './text.js';
import { enc } from './serialize.js';
import {
  num, ensureOwnResources, ensureOwnSubdict, freshKey, appendContent, reservePageDrawing,
} from './pagecontent.js';

/** One border edge, in points. */
export interface FrameEdge { width: number; color: [number, number, number] }

/** What one CSS box reserves and paints. Every length is in POINTS. */
export interface BoxFrame {
  marginLeft: number;
  marginRight: number;
  /** Border + padding, per side. */
  insetLeft: number;
  insetRight: number;
  insetTop: number;
  insetBottom: number;
  background?: [number, number, number];
  borderTop?: FrameEdge;
  borderRight?: FrameEdge;
  borderBottom?: FrameEdge;
  borderLeft?: FrameEdge;
  /** From `height`, a MINIMUM. 0 when `auto`. */
  minHeight: number;
  /** A float can carry the rest of its minimum height after its content ends. */
  fragmentMinHeight?: boolean;
  /** Avoid an unforced page break within this grid item or its descendants. */
  avoidPageBreak?: boolean;
  /** Draw the ending border and corners on the last fragment of a row. */
  sliceBottomOnContinuation?: boolean;
  /** The content box also constrains an in-flow sticky child. */
  stickyChildren?: boolean;
  /** Paint a sticky slice's own frame below the context's descendants. */
  stackingBackground?: boolean;
  /** (v9j3.4) Per-corner radii — top-left, top-right, bottom-right,
   *  bottom-left — in POINTS plus a fraction of the border box. */
  radii?: CornerSpec[];
  /** (v9j3.4) One background layer: an image or a gradient. */
  layer?: { source: LayerSource; layer: BgLayer };
}

/** Running total shared by every decorator of ONE box. @internal */
export interface BoxRun {
  used: number;
  preserveFloatWidth?: boolean;
  stickyTop?: number;
  fragmentPaint?: { height: number; pending: BoxFragmentPaint[] };
  gradient?: {
    page: PlaceContext['page']['Dict'];
    transform?: Matrix;
    area: LayerPaint['area'];
    shape: BoxPaintShape;
    extend: (shape: BoxPaintShape) => void;
  };
  /** (v9j3.4) The box's whole natural height at a given inner width — every
   *  slice measured unconstrained plus the gaps between them and the insets,
   *  and never less than `minHeight`. A background is laid out against the
   *  WHOLE box (`box-decoration-break: slice`), which a slice cannot know. */
  natural?: (innerWidth: number) => { height: number; extra: number };
}

interface BoxFragmentPaint {
  page: PlaceContext['page']['Dict'];
  transform?: Matrix;
  x: number;
  width: number;
  bottom: number;
  last: boolean;
  render: (height: number) => void;
}

interface BoxSlicePaint {
  advance: number;
  last: boolean;
  endsAtBreak: boolean;
  finishes: boolean;
}

/** One slice of a framed box: an inner element, this box's insets, and its
 *  ink. @internal */
class BoxElement implements FlowElement {
  readonly innerClearances: readonly InnerClearance[] | undefined;

  constructor(
    private readonly inner: FlowElement,
    private readonly frame: BoxFrame,
    private readonly first: boolean,
    private readonly last: boolean,
    readonly spaceBefore: number,
    readonly spaceAfter: number,
    readonly clear: FlowClear | undefined,
    private readonly run: BoxRun,
    /** (v9j3.4) The gap the engine leaves after this slice before the box's
     *  next one — this slice's spaceAfter plus the next one's spaceBefore. 0 on
     *  the last slice. */
    private readonly gapAfter: number = 0,
    private readonly startsAfterBreak = false,
    private readonly endsAtBreak = false,
    private readonly childStart?: { gap: number; clear?: FlowClear },
  ) {
    const side = childStart?.clear;
    const descendants = inner.innerClearances;
    if (side !== undefined || descendants !== undefined) {
      const offset = this.padTop;
      const edges: InnerClearance[] = side === undefined ? [] : [{ side, offset, frame: this }];
      for (const edge of descendants ?? []) edges.push({ ...edge, offset: offset + edge.offset });
      this.innerClearances = edges;
    }
  }

  get keepWithNextEligible(): boolean | undefined { return this.inner.keepWithNextEligible; }
  get keepWithNext(): boolean | undefined { return this.inner.keepWithNext; }
  get clearAfterSpacing(): boolean { return this.clear !== undefined; }
  get clearanceOnly(): boolean | undefined {
    return this.inner.clearanceOnly && this.padTop === 0 && this.padBottom === 0 && this.frame.minHeight === 0;
  }
  get floatIndependent(): boolean | undefined { return this.inner.floatIndependent; }
  get wrapThroughFloat(): boolean | undefined { return this.inner.wrapThroughFloat; }
  get usesFloatArea(): boolean | undefined { return this.inner.usesFloatArea; }
  get placeWhenEmpty(): boolean | undefined { return this.inner.placeWhenEmpty; }
  get mayForcePageBreak(): boolean | undefined { return this.inner.mayForcePageBreak; }

  private wrapRemainder(result: PlaceResult, first = false): PlaceResult {
    return wrapPlacementRemainder(result, tail => new BoxElement(tail, this.frame, first, this.last, 0,
      this.spaceAfter, undefined, this.run, this.gapAfter,
      this.frame.minHeight === 0 && result.breakAfter === true && !first, this.endsAtBreak,
      first ? this.childStart : undefined));
  }

  /** Forwarded to the element inside (`zch2.16`). The engine fires this on
   *  whatever it holds, which is always the OUTERMOST frame — so without the
   *  forwarding a compromise would be reported against the outermost box that
   *  wrapped the content, which for any document is `<html>`. Reading through
   *  is also what lets cssflow.ts's `attribute` see that an inner box has
   *  already claimed the element and leave it alone. */
  get onCompromise(): ((how: Compromise) => void) | undefined {
    return this.inner.onCompromise;
  }

  set onCompromise(fn: ((how: Compromise) => void) | undefined) {
    this.inner.onCompromise = fn;
  }

  /** Forwarded (`zch2.16`): frameBoxes wraps every non-float element, so
   *  without this the engine's last-resort shrink never reaches the image
   *  inside and an HTML picture overflows where it should scale. The insets
   *  belong to the frame, so the inner element is offered what is left. */
  shrinkToFit(width: number, availHeight: number): FlowElement | undefined {
    const w = this.innerWidth(width);
    const avail = availHeight - this.padTop - this.padBottom;
    if (w <= 0 || avail <= 0) return undefined;
    const shrunk = this.inner.shrinkToFit?.(w, avail);
    if (shrunk === undefined) return undefined;
    return new BoxElement(shrunk, this.frame, this.first, this.last,
      this.spaceBefore, this.spaceAfter, this.clear, this.run, this.gapAfter, this.startsAfterBreak, this.endsAtBreak, this.childStart);
  }

  /** Height the frame reserves when its child uses no space. */
  private ownHeight(padTop: number): number {
    if (this.first && this.last) {
      return Math.max(padTop, this.frame.insetTop + this.frame.minHeight) + this.padBottom;
    }
    return (this.childStart === undefined ? 0 : padTop) + (this.startsAfterBreak ? this.padBottom : 0);
  }

  private get padTop(): number { return this.first ? this.frame.insetTop + (this.childStart?.gap ?? 0) : 0; }
  private get padBottom(): number { return this.last ? this.frame.insetBottom : 0; }

  private usedTopInset(ctx: MeasureContext): number {
    return this.padTop + (ctx.clearanceGaps?.get(this) ?? 0);
  }

  private innerFragmentHeight(ctx: MeasureContext | PlaceContext): number | undefined {
    return ctx.fragmentHeight === undefined ? undefined
      : Math.max(0, ctx.fragmentHeight - this.padTop - this.padBottom);
  }

  private innerFloatLineStart(ctx: MeasureContext, padTop: number): number | undefined {
    return ctx.floatLineStartLimit === undefined ? undefined : ctx.floatLineStartLimit - padTop;
  }

  /** The factor every horizontal amount of this frame is scaled by, and the
   *  content width that leaves (`e1bp`).
   *
   *  A frame narrower than its own margins plus insets used to hand its child a
   *  non-positive width, which `place` and `measure` both read as "nothing to
   *  draw" — so nested `<blockquote>`s, which carry a 40px margin on BOTH
   *  sides, rendered a BLANK PAGE from depth 8 with nothing reported. Every
   *  amount scales by ONE factor so the left shift and the narrowing stay
   *  consistent and the content stays inside the column rather than sliding off
   *  its right edge. Placement-only: `cssresolve.ts` still computes CSS 2.1's
   *  used widths, which is what the headless-Chrome corpus compares, and this
   *  is 1 whenever there is room, so every document that fitted is unmoved. */
  private geo(width: number): { k: number; width: number } {
    const f = this.frame;
    const total = f.marginLeft + f.marginRight + f.insetLeft + f.insetRight;
    const k = insetScale(width, total);
    return { k, width: width - total * k };
  }

  /** The inner element's width, derived from the context rather than from the
   *  resolved contentWidth, so a caller that hands a different width degrades
   *  instead of overflowing. */
  private innerWidth(width: number): number {
    return this.geo(width).width;
  }

  /** A clearing line uses the remaining float channel. Its enclosing frames
   *  still use the full box widths before clipping the child content area. */
  private childGeometry(ctx: MeasureContext) {
    const insets = this.run.preserveFloatWidth || this.innerClearances !== undefined ? ctx.floatInsets : undefined;
    const frameWidth = ctx.width + (insets?.left ?? 0) + (insets?.right ?? 0);
    const { k, width } = this.geo(frameWidth);
    const f = this.frame;
    const offset = (f.marginLeft + f.insetLeft) * k;
    if (insets === undefined) return { k, width, offset, frameWidth, frameShift: 0, floatInsets: ctx.floatInsets };
    const left = Math.max(0, insets.left - offset);
    const right = Math.max(0, insets.right - (f.marginRight + f.insetRight) * k);
    return { k, width: width - left - right, offset: offset + left - insets.left,
      frameWidth, frameShift: insets.left, floatInsets: { left, right } };
  }

  noteRefs(): NoteRef[] { return this.inner.noteRefs?.() ?? []; }
  headingSlot(): HeadingSlot | undefined { return this.inner.headingSlot?.(); }

  baselines(width: number) {
    const offsets = this.inner.baselines?.(this.innerWidth(width));
    return offsets && [this.padTop + offsets[0], this.padTop + offsets[1]] as const;
  }

  singleLineHeight(ctx: MeasureContext): number | undefined {
    const f = this.frame;
    if (!this.first || !this.last || f.avoidPageBreak || this.padTop !== 0 || this.padBottom !== 0 || f.minHeight > 0
      || f.background !== undefined || f.layer !== undefined
      || f.borderTop !== undefined || f.borderBottom !== undefined || f.borderLeft !== undefined || f.borderRight !== undefined)
      return undefined;
    return this.inner.singleLineHeight?.({ ...ctx, width: this.innerWidth(ctx.width) });
  }

  private defersBreak(ctx: MeasureContext, width: number): boolean {
    return this.first && this.frame.avoidPageBreak === true
      && ctx.availHeight + LAYOUT_EPSILON < (ctx.fragmentHeight ?? ctx.availHeight)
      && (this.run.natural?.(width).height ?? 0) > ctx.availHeight + LAYOUT_EPSILON;
  }

  private clearanceFragmentHeight(ctx: MeasureContext): number {
    const height = ctx.availHeight;
    if (!ctx.clearanceGaps?.has(this) || !Number.isFinite(height) || height <= 0 || this.padTop > height) return 0;
    // Let placement retry in a wider channel if another float ends within
    // this fragment. Otherwise only the clearing child's content must move.
    if (ctx.besideFloat && (ctx.floatLineStartLimit === undefined || ctx.floatLineStartLimit < height - LAYOUT_EPSILON)) return 0;
    return height;
  }

  private placeUnfittedChild(ctx: PlaceContext, width: number): PlaceResult {
    const usedHeight = this.clearanceFragmentHeight(ctx);
    if (usedHeight === 0) return { usedHeight: 0, remainder: this, drew: false };
    this.paint(ctx, usedHeight, width, { advance: usedHeight, last: false, endsAtBreak: false, finishes: false });
    this.run.used += usedHeight;
    return this.wrapRemainder({ usedHeight, remainder: this.inner, drew: true });
  }

  measure(ctx: MeasureContext): MeasureResult {
    const { width, floatInsets } = this.childGeometry(ctx);
    const padTop = this.usedTopInset(ctx);
    const avail = ctx.availHeight - padTop - this.padBottom;
    if (width <= 0 || this.defersBreak(ctx, width)) return { usedHeight: 0, fits: false };
    if (avail < 0) return { usedHeight: this.clearanceFragmentHeight(ctx), fits: false };
    const m = this.inner.measure?.({
      width, availHeight: avail, fragmentHeight: this.innerFragmentHeight(ctx), besideFloat: ctx.besideFloat,
      fragmentOverflow: ctx.fragmentOverflow, floatInsets, clearanceGaps: ctx.clearanceGaps,
      leadingFloats: ctx.leadingFloats && padTop === 0, floatLineStartLimit: this.innerFloatLineStart(ctx, padTop),
    })
      ?? { usedHeight: 0, fits: false };
    if (m.startsWithPageBreak) return m;
    // An empty inner element leaves its frame to measure the insets.
    if (m.usedHeight === 0 && !m.hasZeroHeightContent) {
      if (!m.fits) return { usedHeight: this.clearanceFragmentHeight(ctx), fits: false, breakAfter: m.breakAfter };
      const own = this.ownHeight(padTop);
      return own > 0 ? { usedHeight: own, fits: own <= ctx.availHeight } : { usedHeight: 0, fits: m.fits, breakAfter: m.breakAfter };
    }
    const extra = this.last && m.fits && this.frame.minHeight > 0 && ctx.availHeight === Infinity
      ? this.run.natural?.(width).extra ?? 0 : 0;
    return { ...m, usedHeight: padTop + m.usedHeight + (m.breakAfter ? 0 : this.padBottom) + extra };
  }

  place(ctx: PlaceContext): PlaceResult {
    const f = this.frame;
    const { k, width, offset, frameWidth, frameShift, floatInsets } = this.childGeometry(ctx);
    const frameCtx = frameWidth === ctx.width ? ctx : { ...ctx, x: ctx.x - frameShift, width: frameWidth };
    const x = ctx.x + offset;
    const padTop = this.usedTopInset(ctx);
    let avail = ctx.availHeight - padTop - this.padBottom;
    if (width <= 0 || this.defersBreak(ctx, width)) return { usedHeight: 0, remainder: this, drew: false };
    if (avail < 0) return this.placeUnfittedChild(frameCtx, width);

    const fragmentHeight = this.innerFragmentHeight(ctx);
    const leadingFloats = ctx.leadingFloats && padTop === 0;
    const floatLineStartLimit = this.innerFloatLineStart(ctx, padTop);
    const measure = (h: number): MeasureResult => this.inner.measure?.({
      width, availHeight: h, fragmentHeight, besideFloat: ctx.besideFloat, floatInsets,
      fragmentOverflow: ctx.fragmentOverflow, leadingFloats, floatLineStartLimit, clearanceGaps: ctx.clearanceGaps,
    }) ?? { usedHeight: 0, fits: false };

    // Measure first so the fill and the borders can be painted at the right
    // height BEFORE the inner element draws over them.
    let probe = measure(avail);
    if (probe.startsWithPageBreak) {
      return this.wrapRemainder(this.inner.place({
        ...ctx, x, width, top: ctx.top - padTop, availHeight: avail, fragmentHeight, leadingFloats, floatLineStartLimit, floatInsets,
      }), this.first);
    }

    // A box that does NOT end here owes no bottom inset, so the room reserved
    // for it goes back to the content. Charge it on both this slice and the
    // continuation and a split box pays its bottom inset twice — which is
    // exactly what the first build did.
    if (!probe.fits && this.padBottom > 0) {
      const wider = measure(ctx.availHeight - padTop);
      // If the extra room makes it fit, the bottom inset has nowhere to go, so
      // the box must still split and the narrower probe is the right one.
      if (!wider.fits) { avail = ctx.availHeight - padTop; probe = wider; }
    }
    if (probe.usedHeight === 0 && !probe.hasZeroHeightContent) {
      if (!probe.fits) return this.placeUnfittedChild(frameCtx, width);
      const own = this.ownHeight(padTop);
      if (own > ctx.availHeight) return { usedHeight: 0, remainder: this, drew: false };
      if (own > 0 || this.endsAtBreak || (this.last && this.run.fragmentPaint !== undefined))
        this.paint(frameCtx, own, width, { advance: own, last: this.last, endsAtBreak: this.endsAtBreak, finishes: this.last });
      this.run.used += own;
      if (this.inner.placeWhenEmpty) this.inner.place({
        ...ctx, x, top: ctx.top - padTop, width, availHeight: avail, fragmentHeight, leadingFloats, floatLineStartLimit, floatInsets,
      });
      return { usedHeight: own, remainder: null, drew: own > 0 };
    }

    // (rfba) The frame could not afford its own margins and insets, so this
    // content lands narrower than the source asked for. Said HERE, once it is
    // known to draw, and never from `measure`, which the engine asks
    // speculatively. `onCompromise` reads through to the inner element, so
    // every squeezed level of a nest fires the same one-shot callback.
    if (k < 1) this.onCompromise?.('squeezed');
    const needed = this.requiredPadding(padTop + probe.usedHeight, probe.fits);
    const available = Math.max(0, avail - probe.usedHeight);
    const carriesMinimum = f.fragmentMinHeight === true && needed > available + LAYOUT_EPSILON;
    const padBottom = probe.fits && !carriesMinimum ? this.padBottom : 0;
    const pad = carriesMinimum ? ctx.availHeight - padTop - probe.usedHeight : Math.min(available, needed);
    const used = padTop + probe.usedHeight + pad + padBottom;
    const remaining = carriesMinimum ? needed + this.padBottom - pad : 0;
    if (carriesMinimum) checkBoxExtent({ ...ctx, fragmentHeight: ctx.pageArea?.height ?? ctx.fragmentHeight },
      used + remaining, ctx.pageArea?.pageAt !== undefined, 'HTML float frame pages');
    // (v9j3.4, Fixed) A non-last slice that fits paints on over the gap that
    // follows it — QuotedElement.paintBar's rule — or a box's background and
    // side borders leave a hole between every pair of children. Bounded by the
    // column bottom; nothing when this slice splits, since nothing of this box
    // follows it here. The RETURNED usedHeight stays `used`: the engine still
    // owns the gap.
    const gap = !this.last && probe.fits ? this.gapAfter + (ctx.paragraphSpacing ?? 0) : 0;
    const extend = Math.max(0, Math.min(gap, ctx.availHeight - used));
    const endsAtBreak = (this.endsAtBreak && probe.fits) || (f.minHeight === 0 && probe.breakAfter === true);
    const finishes = this.last && probe.fits && !carriesMinimum && !endsAtBreak;
    const last = this.last && !carriesMinimum && !endsAtBreak && (probe.fits || !f.sliceBottomOnContinuation);
    this.paint(frameCtx, used + extend, width, { advance: used + gap, last, endsAtBreak, finishes });

    const pageOffset = (ctx.pageArea?.height ?? 0) * (ctx.pageArea?.index ?? 0);
    const stickyTop = f.stickyChildren ? this.run.stickyTop ?? ctx.top - this.padTop - pageOffset : undefined;
    const containingBlock = stickyTop === undefined ? ctx.containingBlock : {
      x, top: stickyTop + pageOffset, width,
      height: Math.max(0, (this.run.natural?.(width).height ?? used) - f.insetTop - f.insetBottom),
    };
    const res = this.inner.place({
      ...ctx,
      x,
      width,
      top: ctx.top - padTop,
      availHeight: avail,
      fragmentHeight, containingBlock, leadingFloats, floatLineStartLimit, floatInsets,
    });
    if (res.drew && stickyTop !== undefined) this.run.stickyTop = stickyTop;
    // (v9j3.8, Fixed) `run.used` is where the next slice starts in the
    // UNBROKEN box — the box `natural` measures, gaps in full — so it takes the
    // WHOLE gap, not the part painted here. At a column foot `extend` is cut to
    // the room left and the engine drops the rest at the next column top; that
    // part of the box is simply not shown (box-decoration-break: slice), and
    // counting only `extend` started every later slice too high, so a gradient
    // stopped short of its final colour.
    this.run.used += padTop + res.usedHeight + pad + padBottom + gap;

    if (carriesMinimum && res.remainder === null) {
      // The remaining geometry includes the ending inset. Its own spacer
      // fragments to the page edge and paints the bottom border when it ends.
      const frame = { ...f, minHeight: 0, insetBottom: 0, fragmentMinHeight: false };
      return { usedHeight: used, drew: true,
        remainder: new BoxElement(emptyBoxContent(remaining), frame, false, true, 0,
          this.spaceAfter, undefined, this.run) };
    }
    return this.wrapRemainder({ ...res, usedHeight: used });
  }

  /** The shortfall this slice owes after placing the box's last child. */
  private requiredPadding(usedBeforeBottom: number, fits: boolean): number {
    if (!this.last || !fits || this.frame.minHeight <= 0) return 0;
    const total = this.run.used + usedBeforeBottom + this.padBottom;
    // (v9j3.4, Fixed) CSS `height` sizes the CONTENT box, so the border-box
    // target is minHeight plus the insets. Compared against minHeight alone, a
    // box with padding or borders came out short by exactly those.
    const target = this.frame.minHeight + this.frame.insetTop + this.frame.insetBottom;
    return Math.max(0, target - total);
  }

  /** Background first, then the four edges, all as artifacted decoration.
   *
   *  The border box is built from the SCALED margins (`e1bp`), so a squeezed
   *  frame paints around the content it actually handed its child rather than
   *  around the box it asked for. The edge WIDTHS are not scaled — a border is
   *  ink rather than reserved space — and `edge` already declines a
   *  non-positive one. */
  private paint(ctx: PlaceContext, used: number, innerWidth: number,
    { advance, last, endsAtBreak, finishes }: BoxSlicePaint): void {
    const f = this.frame;
    const { k } = this.geo(ctx.width);
    const bx = ctx.x + f.marginLeft * k;
    const bw = ctx.width - (f.marginLeft + f.marginRight) * k;
    if (!(bw > 0)) return;
    const leading = this.startsAfterBreak ? Math.max(0, (ctx.pageArea?.top ?? ctx.top) - ctx.top) : 0;
    const top = ctx.top + leading;
    const height = leading + (endsAtBreak ? Math.max(used, printRoom(ctx, ctx.top)) : used);

    // (v9j3.4) A radius or a layer goes through the one painter. Without
    // either, today's code below runs unchanged, which is what keeps a plain
    // box byte-identical.
    // The whole box's height is asked ONLY of a decorated box: `natural`
    // measures every child, and asked by every slice of every plain box it
    // made a <div> of N paragraphs cost N² layouts (v9j3.4 final review).
    const decorated = f.radii !== undefined || f.layer !== undefined;
    const joinGradient = f.layer?.source.kind === 'gradient' && (!this.first || !last);
    const draw = () => {
      if (this.run.fragmentPaint !== undefined) {
        this.paintThroughBreaks(ctx, bx, top, bw, height, last, endsAtBreak ? height : leading + advance, finishes, innerWidth);
      } else if (height > 0) {
        const extent = !decorated || (this.first && last) ? height : (this.run.natural?.(innerWidth).height ?? height);
        paintFrame(ctx, f, bx, top, bw, height, this.first, last, this.run.used, extent,
          joinGradient ? spec => this.paintGradientSlice(ctx, spec) : undefined);
      }
    };
    if (f.stackingBackground) paintCssLayer(ctx, -Infinity, draw);
    else paintCssFlowBackground(ctx, draw);
  }

  /** Reserve the background's paint order, then resolve the layer against the
   *  full painted extent. Touching slices on one page share one clip. */
  private paintThroughBreaks(ctx: PlaceContext, x: number, top: number, width: number, height: number,
    last: boolean, advance: number, finishes: boolean, innerWidth: number): void {
    const state = this.run.fragmentPaint!;
    const before = state.height;
    state.height += advance;
    if (height > 0) {
      const page = ctx.page.Dict;
      const transform = currentPaintTransform(ctx.page);
      const previous = state.pending.at(-1);
      const bottom = top - height;
      let fragment: BoxFragmentPaint;
      if (previous?.page === page && previous.transform === transform && previous.x === x && previous.width === width
        && Math.abs(previous.bottom - top) <= LAYOUT_EPSILON) {
        previous.bottom = bottom;
        previous.last = last;
        fragment = previous;
      } else {
        const write = reservePageDrawing(ctx.doc, ctx.page);
        fragment = { page, transform, x, width, bottom, last,
          render: extent => write(() => paintFrame(ctx, this.frame, x, top, width, top - fragment.bottom,
            this.first, fragment.last, before, extent)),
        };
        state.pending.push(fragment);
      }
      if (!finishes && ctx.pageArea?.pageAt === undefined) {
        const natural = this.run.natural?.(innerWidth).height ?? state.height;
        fragment.render(Math.max(natural, state.height));
      }
    }
    if (finishes) {
      for (const fragment of state.pending.splice(0)) fragment.render(state.height);
    }
  }

  private paintGradientSlice(ctx: PlaceContext, s: BoxPaintSpec): void {
    const artifact = ctx.structParent !== undefined;
    const layer = s.layer!;
    const { area } = layer;
    const previous = this.run.gradient;
    const page = ctx.page.Dict;
    const transform = currentPaintTransform(ctx.page);
    // Two touching clips give fractional coverage to the same pixel. Joining
    // the clips keeps the seam inside one paint without moving either box edge.
    if (previous?.page === page && previous.transform === transform
      && previous.shape.x === s.x && previous.shape.w === s.w
      && Math.abs(previous.shape.y - (s.y + s.h)) <= LAYOUT_EPSILON
      && previous.area.h === area.h && Math.abs(previous.area.top - area.top) <= LAYOUT_EPSILON) {
      const { y, h, radii } = previous.shape;
      previous.shape = { x: s.x, y: s.y, w: s.w, h: y + h - s.y,
        radii: [radii[0], radii[1], s.radii[2], s.radii[3]] };
      previous.extend(previous.shape);
    } else {
      this.run.gradient = {
        page, transform, area, shape: s,
        extend: reserveBoxBackground(ctx.doc, ctx.page, s, layer, artifact),
      };
    }
    if (Object.values(s.edges).some(edge => edge !== undefined)) {
      paintBox(ctx.doc, ctx.page, { ...s, color: undefined, layer: undefined }, artifact);
    }
  }
}

/** Paint a resolved border box. Flex items and sliced block frames share the
 *  same decoration and artifact tagging. @internal */
export function paintFrame(
  ctx: PlaceContext, f: BoxFrame, bx: number, top: number, bw: number, used: number,
  first = true, last = true, before = 0, H = used,
  paintDecorated?: (spec: BoxPaintSpec) => void,
): void {
  if (!(bw > 0) || !(used > 0)) return;
  const bottom = top - used;
  const boundedEdge = (edge: FrameEdge | undefined) => edge && edge.width > used ? { ...edge, width: used } : edge;
  const topEdge = first ? boundedEdge(f.borderTop) : undefined;
  const bottomEdge = last ? boundedEdge(f.borderBottom) : undefined;
  const decorated = f.radii !== undefined || f.layer !== undefined;
  const whole = decorated ? resolveRadii(f.radii ?? [], bw, H) : undefined;
  if (whole !== undefined && (hasRadius(whole) || f.layer !== undefined)) {
    const bl = f.borderLeft?.width ?? 0, br = f.borderRight?.width ?? 0;
    const bt = f.borderTop?.width ?? 0, bb = f.borderBottom?.width ?? 0;
    const spec: BoxPaintSpec = {
      x: bx, y: bottom, w: bw, h: used,
      radii: sliceRadii(whole, first, last),
      ...(f.background !== undefined ? { color: f.background } : {}),
      edges: {
        left: f.borderLeft, right: f.borderRight,
        top: topEdge, bottom: bottomEdge,
      },
      ...(f.layer !== undefined ? { layer: {
        ...f.layer,
        area: { x: bx + bl, top: top + before - bt, w: bw - bl - br, h: H - bt - bb },
      } } : {}),
    };
    if (paintDecorated === undefined) paintBox(ctx.doc, ctx.page, spec, ctx.structParent !== undefined);
    else paintDecorated(spec);
    return;
  }

  if (f.background !== undefined)
    paintDecoration(ctx, fillRect(bx, bottom, bw, used, f.background));

  const edge = (
    e: FrameEdge | undefined, x: number, y: number, w: number, h: number,
  ): void => {
    if (e === undefined || !(e.width > 0) || !(w > 0) || !(h > 0)) return;
    paintDecoration(ctx, fillRect(x, y, w, h, e.color));
  };
  edge(f.borderLeft, bx, bottom, f.borderLeft?.width ?? 0, used);
  edge(f.borderRight, bx + bw - (f.borderRight?.width ?? 0), bottom,
    f.borderRight?.width ?? 0, used);
  edge(topEdge, bx, top - (topEdge?.width ?? 0), bw, topEdge?.width ?? 0);
  edge(bottomEdge, bx, bottom, bw, bottomEdge?.width ?? 0);
}

function emptyFrameHeight(frame: BoxFrame): number {
  return frame.minHeight + frame.insetTop + frame.insetBottom;
}

/** Empty content leaves the frame to place its own insets and decoration. */
const NOTHING: FlowElement = {
  place: () => ({ usedHeight: 0, remainder: null, drew: false }),
  measure: () => ({ usedHeight: 0, fits: true }),
};

/** An empty spacer can reserve space across several fragments. */
function emptyBoxContent(height: number, deferInsets = false): FlowElement {
  const fragmentUse = ({ availHeight, fragmentHeight, besideFloat }: MeasureContext): number => {
    // Insets that overflow the current fragment start in the next fresh one.
    if (deferInsets && height > availHeight
      && (fragmentHeight === undefined || availHeight + LAYOUT_EPSILON < fragmentHeight || besideFloat)) return 0;
    return Math.min(height, availHeight);
  };
  return {
    measure(ctx) {
      const usedHeight = fragmentUse(ctx);
      return { usedHeight, fits: usedHeight === height };
    },
    place(ctx) {
      checkBoxExtent(ctx, height, ctx.fragmentOverflow, 'empty HTML box pages');
      const usedHeight = fragmentUse(ctx);
      return { usedHeight, drew: usedHeight > 0, remainder: usedHeight < height ? emptyBoxContent(height - usedHeight) : null };
    },
  };
}

/** Give each in-flow child its own frame slice. The first carries the
 *  container's collapsed gap and clear, and the last owns the bottom inset
 *  and minimum-height padding. The frame adds its spacing to the child's
 *  existing spacing so nested boxes preserve their interior gaps. */
export function frameBoxes(
  inner: FlowElement[],
  frame: BoxFrame,
  spacing: { spaceBefore?: number; clear?: FlowClear } = {},
): FlowElement[] {
  const paints = frame.background !== undefined || frame.layer !== undefined
    || [frame.borderTop, frame.borderRight, frame.borderBottom, frame.borderLeft].some(edge => edge !== undefined && edge.width > 0);
  // A forced boundary already divides this frame into separate fragments.
  if (frame.avoidPageBreak && inner.some(isForcedPageBreak)) frame = { ...frame, avoidPageBreak: false };
  // An empty subtree still needs a slice for a stated height, vertical
  // insets, decoration, or clearance that moves the following content.
  if (inner.every(isForcedPageBreak)) {
    const height = emptyFrameHeight(frame);
    if (height === 0 && !paints && spacing.clear === undefined) return inner;
    if (frame.minHeight > 0) {
      inner = [...inner, emptyBoxContent(frame.minHeight)];
      frame = { ...frame, sliceBottomOnContinuation: true };
    } else if (height > 0) {
      // Let the spacer carry the vertical insets and leave the frame to paint them.
      inner = [...inner, emptyBoxContent(height, true)];
      frame = { ...frame, insetTop: 0, insetBottom: 0, sliceBottomOnContinuation: true };
    } else {
      inner = [...inner, paints ? NOTHING : { ...NOTHING, clearanceOnly: true }];
    }
  }
  const fragmentable = frame.minHeight === 0 && paints;
  const breaks = fragmentable && inner.some(isForcedPageBreak) ? new Set<number>() : undefined;
  if (breaks !== undefined) {
    const expanded: FlowElement[] = [];
    let slice = 0;
    let emptyFragment = false;
    for (const element of inner) {
      if (isForcedPageBreak(element) && slice > 0) {
        if (emptyFragment) {
          expanded.push({ ...NOTHING, placeWhenEmpty: true });
          slice++;
        }
        breaks.add(slice);
        emptyFragment = true;
      } else if (!isForcedPageBreak(element) && element.float === undefined) {
        slice++;
        emptyFragment = false;
      }
      expanded.push(element);
    }
    if (emptyFragment) expanded.push({ ...NOTHING, placeWhenEmpty: true });
    inner = expanded;
  }
  if (frame.insetTop > 0) {
    // Leading floats share the wrapper's content edge. Later floats already
    // follow a flow slice that spent the inset.
    for (const element of inner) {
      if (isForcedPageBreak(element) || element[pageOverlay] !== undefined) continue;
      if (element.float === undefined) break;
      const placement = htmlLeadingFloatPlacement.get(element);
      htmlLeadingFloatPlacement.set(element, { ...placement, topInset: (placement?.topInset ?? 0) + frame.insetTop });
    }
  }
  // A FLOAT passes through UNWRAPPED (zch2.10). A float is out of flow, so the
  // container's per-child frame slicing does not apply to it: its own frame is
  // already on the elements inside its marker, and wrapping it here would both
  // give it the CONTAINER's border and swallow the marker, which is how the
  // first build came to lay every float out in flow while reporting nothing.
  // Excluding it from the run also keeps the first/last flags — and so the
  // container's top and bottom insets — on the elements that are actually in
  // flow. The forced page break also passes through without taking a slice.
  const flow = inner.filter((el) => el.float === undefined && !isForcedPageBreak(el));
  const firstChild = flow[0];
  const firstClears = firstChild?.clear !== undefined || firstChild?.innerClearances !== undefined;
  // Every slice of an enclosing frame keeps the same width, including slices
  // that precede a clearing descendant. The descendant still uses the float channel.
  const preserveFloatWidth = (frame.insetTop !== 0 || paints)
    && flow.some(el => el.clear !== undefined || el.innerClearances !== undefined);
  // A closed top edge keeps the child's own leading margin inside the frame.
  const childGap = firstClears && frame.insetTop !== 0 ? firstChild.spaceBefore ?? 0 : 0;
  const run: BoxRun = { used: 0, preserveFloatWidth };
  if (fragmentable && (frame.radii !== undefined || frame.layer !== undefined)
    && ((breaks?.size ?? 0) > 0 || flow.some(element => element.mayForcePageBreak))) {
    run.fragmentPaint = { height: 0, pending: [] };
  }
  // Memoized per inner width: one decorated box asks it once per slice, and
  // the answer depends on nothing else, so N slices must not cost N² layouts.
  const naturalAt = new Map<number, { height: number; extra: number }>();
  run.natural = (innerWidth: number) => {
    const known = naturalAt.get(innerWidth);
    if (known !== undefined) return known;
    let h = frame.insetTop + frame.insetBottom + childGap;
    flow.forEach((el, i) => {
      h += el.measure?.({ width: innerWidth, availHeight: Infinity }).usedHeight ?? 0;
      if (i < flow.length - 1) h += (el.spaceAfter ?? 0) + (flow[i + 1].spaceBefore ?? 0);
    });
    const extra = Math.max(0, frame.minHeight + frame.insetTop + frame.insetBottom - h);
    const result = { height: h + extra, extra };
    naturalAt.set(innerWidth, result);
    return result;
  };
  let n = 0;
  return inner.map((el) => {
    if (el.float !== undefined || isForcedPageBreak(el)) return el;
    const i = n++;
    const frameClear = i === 0 ? spacing.clear : undefined;
    const childClear = preserveFloatWidth ? el.clear : undefined;
    const gap = i === 0 ? childGap : 0;
    const childStart = childClear !== undefined || gap !== 0 ? { gap, clear: childClear } : undefined;
    const blockClear = childClear === undefined ? el.clear : undefined;
    const clear = frameClear && blockClear && frameClear !== blockClear ? 'both' : frameClear ?? blockClear;
    return new BoxElement(
      el, frame, i === 0, i === flow.length - 1,
      (i === 0 ? (spacing.spaceBefore ?? 0) - gap : 0) + (el.spaceBefore ?? 0),
      el.spaceAfter ?? 0,
      clear,
      run,
      i < flow.length - 1 ? (el.spaceAfter ?? 0) + (flow[i + 1].spaceBefore ?? 0) : 0,
      breaks?.has(i),
      breaks?.has(i + 1),
      childStart,
    );
  });
}

/** A CSS box whose border box and content were measured in points. */
export interface PositionedBox {
  markAnchor?(page: PlaceContext['page'], x: number, top: number, area?: PlaceContext['pageArea']): void;
  x: number;
  y: number;
  width: number;
  height: number;
  row?: { top: number; height: number; column?: number };
  /** Retained top margin when this item forces its row onto a new page. */
  breakBefore?: number;
  /** Resolved cross-axis geometry for a later flex row resuming after a break. */
  flexContinuation?: { growth: number; marginBottom: number; resume(): PositionedBox };
  /** Border-box slice at an explicit page break. */
  fragment?: { first: boolean; last: boolean; before: number; height: number; decoration?: FragmentedFramePaint };
  /** The item's height is independent of its contents. */
  fixedBlockSize?: boolean;
  /** An empty preceding child made a break at the head of the elements internal. */
  detachLeadingBreak?: boolean;
  /** An ordinary frame keeps its width while its lines wrap around enclosing floats. */
  wrapAroundFloats?: boolean;
  /** Content detached at a forced break inside a fixed-height box. */
  forcedContinuation?: FlowElement[];
  /** A nonfinal forced fragment paints through the remaining print area. */
  fillToBreak?: boolean;
  baselineGroup?: 0 | 1;
  frame: BoxFrame;
  elements: FlowElement[];
  contentWidth: number;
  contentHeight: number;
  positioned?: PositionedBox[];
  pendingPositioned?: ((
    page: PlaceContext['page'], parentX: number, parentTop: number, done?: boolean,
  ) => PositionedBox | undefined)[];
  /** Resolve definite block-axis insets once all the containing fragments are known. */
  resolveFragmentInsets?: ((height: number, fragments: readonly PositionedInsetFragment[]) => PositionedBox)[];
  /** Direct page-break slices share the same list of placed fragments. */
  insetFragments?: PositionedInsetFragment[];
  stacking?: { rank: number; context: boolean; order?: number; scope?: CssStackingContext; destination?: CssStackingContext };
  /** null hides a box with a singular visual transform. */
  transform?(x: number, top: number, fragmentHeight?: number): Matrix | null;
  /** A sticky layout item's translation in the surrounding print area. */
  sticky?(ctx: PlaceContext, x: number, top: number): Matrix | undefined;
}

interface FragmentedFramePaint {
  height: number;
  pending: ((extent: number) => void)[];
}

function fragmentedFramePaint(frame: BoxFrame): FragmentedFramePaint | undefined {
  if (frame.radii !== undefined || frame.layer !== undefined) return { height: 0, pending: [] };
  return undefined;
}

interface PositionedInsetFragment {
  ctx: PlaceContext;
  x: number;
  top: number;
  placement: ReturnType<typeof captureCssPlacement>;
}

function boxHasZeroHeightContent(box: PositionedBox): boolean {
  return box.contentWidth > 0 && box.elements.some(element =>
    element.measure?.({ width: box.contentWidth, availHeight: Infinity })?.hasZeroHeightContent);
}

function printRoom(ctx: PlaceContext, top: number): number {
  const area = ctx.pageArea;
  return top - (area?.top ?? ctx.top) + (area?.height ?? ctx.availHeight);
}

function paintPositionedFrame(
  ctx: PlaceContext, box: PositionedBox, x: number, top: number, height: number,
  first = true, last = true, before = 0, decoration: FragmentedFramePaint | null | undefined = box.fragment?.decoration,
): void {
  const { frame, fragment, width } = box;
  height = Math.max(0, height);
  first &&= fragment?.first ?? true;
  last &&= fragment?.last ?? true;
  const draw = (start: number, extent: number) => {
    const paint = () => paintFrame(ctx, frame, x, top, width, height, first, last, start, extent);
    if (box.wrapAroundFloats) paintCssFlowBackground(ctx, paint);
    else paint();
  };
  if (decoration == null) {
    draw(before + (fragment?.before ?? 0), fragment?.height ?? box.height);
    return;
  }
  const elapsed = decoration.height;
  decoration.height += height;
  if (!last) {
    const write = reservePageDrawing(ctx.doc, ctx.page);
    // A caller-owned rect can be displayed before the following rect exists.
    // Size its preview from the geometry available so far.
    if (ctx.pageArea?.pageAt === undefined) write(() => draw(elapsed, Math.max(box.height, decoration.height)));
    decoration.pending.push(extent => write(() => draw(elapsed, extent)));
    return;
  }
  const extent = decoration.height;
  decoration.height = 0;
  for (const paint of decoration.pending.splice(0)) paint(extent);
  draw(elapsed, extent);
}

function flexBreakArea(ctx: PlaceContext, top: number, flexBreak: boolean | undefined): PlaceContext['pageArea'] {
  const area = ctx.pageArea;
  if (flexBreak && area !== undefined && !area.local && top > area.top + LAYOUT_EPSILON)
    return { ...area, clipText: 'forced-break' };
  return undefined;
}

/** Keep the frame geometry continuous while the text painter shares tags and
 *  links across the cut. Only the current slice participates in normal flow. */
function paintFlexBreakSlices(
  ctx: PlaceContext, area: PlaceContext['pageArea'], paint: () => void, paintBefore: (at: PlaceContext) => void,
): void {
  if (area === undefined) { paint(); return; }
  const matrix = currentPaintTransform(ctx.page) ?? IDENTITY;
  const previous = area.previous;
  if (previous !== undefined) {
    const before = { ...ctx, page: previous.page };
    const at = mul(matrix, translate(previous.x - area.x, previous.top - previous.height - area.top));
    paintCssPageSlice(ctx.page, previous.page, () => paintClippedFragment(before, previous, at,
      () => paintBefore(before)), 'forced-break');
  }
  paintClippedFragment(ctx, area, matrix, paint);
}

export function paintPositionedBox(
  ctx: PlaceContext, box: PositionedBox, x: number, top: number, overflow: () => void, paginateOverflow = false,
  flexBreak = false,
): void {
  const { frame, contentHeight, contentWidth } = box;
  const area = ctx.pageArea;
  const clipArea = flexBreakArea(ctx, top, flexBreak);
  const room = printRoom(ctx, top);
  const wrapsFloats = box.wrapAroundFloats && ctx.floatArea !== undefined;
  const split = paginateOverflow && area?.local !== true && ctx.deferOverlay !== undefined
    && contentWidth > 0 && contentHeight > 0
    && contentHeight + frame.insetTop > room + LAYOUT_EPSILON;
  withPositionedTransform(ctx, box, x, top, () => {
    if (split) checkBoxExtent(ctx, contentHeight + frame.insetTop + (area?.top ?? ctx.top) - top,
      area?.pageAt !== undefined || ctx.fragmentOverflow);
    // Reserve the box's place in reading order before normal flow tags its sibling.
    const continues = split || wrapsFloats || box.forcedContinuation !== undefined;
    const bodyCtx = continues && ctx.structParent !== undefined ? { ...ctx, structParent: ctx.structParent.Append('Div') } : ctx;
    const innerCtx = positionedFragmentContext({ ...bodyCtx, pageArea: clipArea ?? area }, box, x, 0,
      area ? room : box.height, continues);
    box.markAnchor?.(ctx.page, x, top, ctx.pageArea);
    const fragment = box.fragment;
    const frameHeight = box.fillToBreak ? room : box.height;
    const paint = () => paintPositionedContents(ctx, box, () => {
      const bodyX = x + frame.insetLeft, bodyTop = top - frame.insetTop;
      let tail: FlowElement[] = [];
      if (split || wrapsFloats) {
        const item = { box, elements: box.elements, offset: ctx.top - top, topInset: frame.insetTop, bottomInset: 0 };
        const budget = wrapsFloats ? Math.min(room, top - ctx.top + ctx.availHeight) : room;
        ({ remainder: tail } = placeFragmentContents(item, innerCtx, bodyX, bodyTop, budget - frame.insetTop, overflow));
      } else if (contentWidth > 0 && (contentHeight > 0 || box.elements.some(element => element.placeWhenEmpty)
        || boxHasZeroHeightContent(box))) {
        const budget = contentHeight + LAYOUT_EPSILON;
        const { remainder } = placeElements(ctx.doc, ctx.page, box.elements,
          [bodyX, bodyTop - budget, contentWidth, budget],
          { structParent: bodyCtx.structParent, deferOverlay: innerCtx.deferOverlay, fragmentHeight: null,
            fragmentX: ctx.fragmentX, pageArea: innerCtx.pageArea });
        if (remainder.length > 0) overflow();
      }
      if (box.forcedContinuation !== undefined) tail = [...tail, ...box.forcedContinuation];
      for (const child of box.positioned ?? [])
        paintPositionedChild(innerCtx, child, x, top, overflow);
      const pending = paintPendingPositioned(innerCtx, box.pendingPositioned, x, top,
        tail.length === 0 && (fragment?.last ?? true), overflow);
      if (box.resolveFragmentInsets !== undefined) {
        placeFragmentInsets(box, box.insetFragments ?? [], innerCtx, x, top, box.height,
          tail.length === 0 && (fragment?.last ?? true), overflow);
      }
      if (tail.length > 0) deferPositionedOverflow(innerCtx, box, x, room, tail, pending, overflow);
    }, () => paintPositionedFrame(ctx, box, x, top, frameHeight));
    paintFlexBreakSlices(ctx, clipArea, paint,
      before => paintPositionedFrame(before, box, x, top, frameHeight, true, true, 0, null));
  }, box.fragment === undefined ? undefined : box.height);
}

/** Only the contents carry past the box's ending edge. Flow places the next
 *  sibling at that edge, while the page queue paints the remaining contents. */
function deferPositionedOverflow(
  ctx: PlaceContext, box: PositionedBox, x: number, elapsed: number, elements: FlowElement[],
  pending: NonNullable<PositionedBox['pendingPositioned']>, overflow: () => void, clippedLine = false,
): void {
  const { deferOverlay } = ctx;
  if (deferOverlay === undefined) { overflow(); return; }
  const left = x - (ctx.pageArea?.x ?? ctx.fragmentX ?? ctx.x);
  const { structParent } = ctx;
  const carry = (
    elements: FlowElement[], pending: NonNullable<PositionedBox['pendingPositioned']>, elapsed: number,
  ): FlowElement => ({
    [pageOverlay]: 'continue',
    place: next => (clippedLine ? paintCssGridContinuation : paintCssFlowGroup)(next, () => {
      const at = { ...next, structParent };
      const x = next.x + left;
      const item = { box, elements, offset: 0, topInset: 0, bottomInset: 0 };
      const { remainder: tail } = placeFragmentContents(item, at, x + box.frame.insetLeft, next.top, next.availHeight, overflow);
      const rest = paintPendingPositioned(at, pending, x, next.top + elapsed, tail.length === 0, overflow);
      return {
        usedHeight: 0, drew: false,
        remainder: tail.length === 0 ? null : carry(tail, rest, elapsed + next.availHeight),
      };
    }),
  });
  deferOverlay(carry(elements, pending, elapsed));
}

function paintPositionedContents(ctx: PlaceContext, box: PositionedBox, paint: () => void, frame?: () => void): void {
  const scope = box.stacking?.scope;
  const captureFrame = box.stacking?.context === true && scope?.receivesRoutedInk === true;
  if (!captureFrame) frame?.();
  if (box.stacking?.context) paintCssStackingContext(ctx, () => {
    // Keep every slice of the owner frame below its descendants, including
    // ink that routes back after another column has been placed.
    if (captureFrame && frame !== undefined) paintCssLayer(ctx, -Infinity, frame);
    paint();
  }, scope);
  else paintCssFlowGroup(ctx, paint);
}

function withPositionedTransform(
  ctx: PlaceContext, box: PositionedBox, x: number, top: number, paint: () => void, fragmentHeight?: number,
): void {
  const transform = box.transform?.(x, top, fragmentHeight);
  if (transform === null) return;
  const sticky = box.sticky?.(ctx, x, top);
  const matrix = transform && sticky ? mul(transform, sticky) : transform ?? sticky;
  const draw = () => {
    if (matrix === undefined || matrix.every((n, i) => n === (i === 0 || i === 3 ? 1 : 0))) paint();
    else paintWithTransform(ctx, matrix, paint);
  };
  if (box.stacking === undefined) draw();
  else paintCssLayer(ctx, box.stacking.rank, draw, box.stacking.order, box.stacking.destination);
}

/** A descendant that extends past this page keeps its transform or paint layer. */
function positionedFragmentContext(
  ctx: PlaceContext, box: PositionedBox, x: number, before: number, used: number,
  fragmentTransform: boolean | undefined, retainLayer = false,
): PlaceContext {
  const { deferOverlay } = ctx;
  const carriesInk = box.transform !== undefined || box.stacking?.context || (retainLayer && box.stacking !== undefined);
  if (deferOverlay === undefined || !carriesInk) return ctx;
  const left = x - (ctx.pageArea?.x ?? ctx.fragmentX ?? ctx.x);
  const carry = (inner: FlowElement, elapsed: number): FlowElement => ({
    [pageOverlay]: 'continue',
    place(next) {
      const height = Math.min(next.availHeight, Math.max(0, box.height - elapsed));
      const top = fragmentTransform ? next.top : next.top + elapsed;
      const nextElapsed = elapsed + next.availHeight;
      let result: PlaceResult = { usedHeight: 0, drew: false, remainder: null };
      withPositionedTransform(next, box, next.x + left, top, () => {
        paintPositionedContents(next, box, () => { result = inner.place(carryContext(next, nextElapsed)); });
      }, fragmentTransform ? height : undefined);
      return result.remainder === null ? result : {
        ...result, remainder: carry(result.remainder, nextElapsed),
      };
    },
  });
  function carryContext(where: PlaceContext, elapsed: number): PlaceContext {
    const defer = where.deferOverlay;
    return defer === undefined ? where : { ...where, deferOverlay: (overlay) => defer(carry(overlay, elapsed)) };
  }
  return carryContext(ctx, before + used);
}

export function inlinePositionedBox(
  box: PositionedBox, overflow: () => void,
): Extract<BlockAtomic, { paint: unknown }>['paint'] {
  return (doc, page, [x, y, width, height], structParent) => {
    const top = y + height;
    paintPositionedBox({ doc, page, x, top, width, availHeight: height, structParent },
      box, x + box.x, top - box.y, overflow);
  };
}

const LAYOUT_EPSILON = 1e-8;

/** Unfinished border-box geometry and ordinary Flow content of one row item.
 *  Geometry may keep going after its content ends, such as a stated height. */
interface RowItemFragment {
  box: PositionedBox;
  offset: number;
  flexBreak?: boolean;
  /** Visible overflow can outlive the item's border box. */
  visibleOverflow?: boolean;
  structParent?: PlaceContext['structParent'];
  /** Resolve the transform against this page's border-box fragment. */
  fragmentTransform?: boolean;
  pendingPositioned?: PositionedBox['pendingPositioned'];
  forcedContinuation?: FlowElement[];
  /** An auto-height positioned group carries its children's forced breaks in flow. */
  promotePageBreak?: boolean;
  decoration?: FragmentedFramePaint;
  insetFragments?: PositionedInsetFragment[];
  /** Start of an unplaced grid item's track, including its alignment space. */
  rowOffset?: number;
  /** Later slices of an auto-height item that breaks inside a fixed track. */
  gridSlices?: PositionedBox[];
  before: number;
  remaining: number;
  topInset: number;
  bottomInset: number;
  elements: FlowElement[];
  contentHeight: number;
}

function firstItemFragment(box: PositionedBox, offset: number, fragmentTransform?: boolean): RowItemFragment {
  return {
    box, offset, before: 0, remaining: box.height, fragmentTransform, pendingPositioned: box.pendingPositioned,
    forcedContinuation: box.forcedContinuation,
    insetFragments: box.resolveFragmentInsets === undefined ? undefined : box.insetFragments ?? [],
    topInset: box.frame.insetTop, bottomInset: box.frame.insetBottom,
    elements: box.elements, contentHeight: box.contentHeight,
  };
}

function itemFragmentHeight(item: RowItemFragment): number {
  return Math.max(item.remaining, item.topInset + item.contentHeight + item.bottomInset);
}

function itemFlowExtent(item: RowItemFragment): number {
  if (item.gridSlices !== undefined && item.box.fragment?.first === false) return 0;
  return item.offset + (item.visibleOverflow ? item.remaining : itemFragmentHeight(item));
}

function boxContentExtent(box: PositionedBox): number {
  return box.frame.insetTop + box.contentHeight + box.frame.insetBottom;
}

/** Each automatically generated page needs at least one PDF object. Check
 *  that lower bound before walking a long CSS offset or stated height. */
function checkBoxExtent(
  ctx: PlaceContext, height: number, paginates = ctx.fragmentOverflow, subject = 'positioned HTML pages',
): void {
  const fragment = ctx.fragmentHeight ?? ctx.availHeight;
  if (!paginates || fragment <= 0) return;
  const pages = Math.ceil(Math.max(0, height) / fragment);
  ctx.doc.loadLimits.enforce('maxObjects', pages, subject);
  if (!Number.isSafeInteger(pages)) throw new RangeError('HTML box exceeds the representable page range');
}

function fragmentCanPlace(probe: MeasureResult | undefined, budget: number): boolean {
  return probe !== undefined && probe.usedHeight <= budget + LAYOUT_EPSILON
    && (probe.fits || probe.usedHeight > 0 || probe.hasZeroHeightContent === true);
}

interface GridFragmentTrack { top: number; bottom: number; breakBefore?: boolean; fixed?: boolean }

/** A flex row or a continuous group of grid tracks can span fragmentainers.
 *  Each item maintains its own remainder and its horizontal position. */
class FragmentedRow implements FlowElement {
  onCompromise?: (how: Compromise) => void;
  private readonly height: number;
  private readonly flowHeight: number;

  constructor(
    private readonly items: RowItemFragment[],
    private readonly width: number,
    private readonly remaining: number,
    private readonly tracks?: GridFragmentTrack[],
  ) {
    this.height = items.reduce((height, item) =>
      Math.max(height, item.offset + itemFragmentHeight(item)), remaining);
    // Let an ink-only continuation reach placement through its outer frame.
    this.flowHeight = items.reduce((height, item) => Math.max(height, itemFlowExtent(item)),
      Math.max(remaining, Math.min(this.height, LAYOUT_EPSILON)));
  }

  get mayForcePageBreak(): boolean {
    return this.items.some(item => item.promotePageBreak || item.gridSlices?.length)
      || this.tracks?.some(track => track.breakBefore) === true;
  }

  get usesFloatArea(): boolean {
    return this.items.length === 1 && this.items[0].box.wrapAroundFloats === true;
  }

  measure(ctx: MeasureContext): MeasureResult {
    return this.slice(ctx);
  }

  private slice(ctx: MeasureContext): MeasureResult & {
    paintHeight?: number; deferredRow?: number; forcedTrack?: GridFragmentTrack; childBreak?: boolean;
    clippedLines?: Map<RowItemFragment, number>;
  } {
    if (!this.usesFloatArea && ctx.besideFloat && ctx.width + LAYOUT_EPSILON < this.width)
      return { usedHeight: 0, fits: false };
    const group = this.items[0];
    if (group?.promotePageBreak && ctx.fragmentHeight !== undefined) {
      // The grid may fit unbroken while a track still forces the enclosing
      // section to split. Probe the full page slice before sizing its frame.
      const { offset, topInset, box, elements } = group;
      const probe = measureFlowFragment(elements, {
        width: box.contentWidth, availHeight: ctx.availHeight - offset - topInset,
        fragmentHeight: itemContentFragmentHeight(group, ctx), fragmentOverflow: ctx.fragmentOverflow,
      });
      if (probe.breakAfter) return {
        usedHeight: offset + topInset + probe.usedHeight, fits: false,
        breakAfter: true, childBreak: true, paintHeight: ctx.availHeight,
      };
    }
    const tracks = this.tracks;
    const marked = ctx.fragmentHeight === undefined ? undefined : tracks?.find(track => track.breakBefore);
    const forcedTrack = tracks !== undefined && marked !== undefined
      && (marked.top <= ctx.availHeight + LAYOUT_EPSILON || marked.top === gridGapEnd(tracks, ctx.availHeight)) ? marked : undefined;
    const hasGridBreak = (before: number) => ctx.fragmentHeight !== undefined && Number.isFinite(ctx.availHeight)
      && this.items.some(item => item.gridSlices?.length && item.offset < ctx.availHeight - LAYOUT_EPSILON
        && (item.rowOffset ?? item.offset) < before
        && item.offset + itemFragmentHeight(item) <= ctx.availHeight + LAYOUT_EPSILON);
    if (forcedTrack === undefined && this.height <= ctx.availHeight + LAYOUT_EPSILON && !hasGridBreak(Infinity))
      return { usedHeight: this.flowHeight, paintHeight: this.height, fits: true };
    const framesFit = this.flowHeight <= ctx.availHeight + LAYOUT_EPSILON;
    const clippedLines = framesFit ? this.clippableLines(ctx, ctx.availHeight) : undefined;
    const deferShortTrack = framesFit && tracks?.length === 1 && tracks[0].fixed === true && clippedLines === undefined;
    const deferredRow = this.gridRowToDefer(ctx, deferShortTrack);
    if (tracks !== undefined && forcedTrack !== undefined && (deferredRow === undefined || forcedTrack.top <= deferredRow)) {
      // Items that started in earlier tracks can fill the page, including a
      // span that crosses the break. Defer only items starting at or after it.
      const trackEnd = tracks.reduce((end, track) =>
        track.top < forcedTrack.top ? Math.max(end, track.bottom) : end, LAYOUT_EPSILON);
      const height = this.items.reduce((end, item) => item.rowOffset === undefined || item.rowOffset < forcedTrack.top
        ? Math.max(end, itemFlowExtent(item)) : end, trackEnd);
      return { usedHeight: Math.min(height, ctx.availHeight), paintHeight: ctx.availHeight,
        fits: false, breakAfter: true, deferredRow: forcedTrack.top, forcedTrack };
    }
    if (deferredRow !== undefined && deferredRow <= LAYOUT_EPSILON && this.items.every((item) => item.before === 0))
      return { usedHeight: 0, fits: false };
    if (ctx.availHeight > LAYOUT_EPSILON
      && (this.items.length === 0 || this.items.some((item) => this.canProgress(item, ctx)))) {
      const breakAfter = hasGridBreak(deferredRow ?? Infinity);
      return { usedHeight: Math.min(this.flowHeight, ctx.availHeight), paintHeight: ctx.availHeight,
        fits: framesFit && deferredRow === undefined && !breakAfter, breakAfter, deferredRow,
        clippedLines: deferredRow === undefined ? clippedLines : undefined };
    }
    // Let Flow's ordinary empty-column fallback handle a genuinely
    // unsplittable child, or let a rect return it to its caller.
    return { usedHeight: 0, fits: false };
  }

  /** Move a newly starting track when an item cannot start its content.
   *  A track at the top of a fresh fragment must instead make progress
   *  through the same item continuation used by flex. */
  private gridRowToDefer(ctx: MeasureContext, deferShortTrack: boolean): number | undefined {
    if (this.tracks === undefined) return undefined;
    let first = ctx.availHeight - LAYOUT_EPSILON;
    const fresh = ctx.fragmentHeight ?? ctx.availHeight;
    for (const item of this.items) {
      const { rowOffset } = item;
      if (rowOffset === undefined || rowOffset < -LAYOUT_EPSILON || rowOffset >= first
        || (rowOffset <= LAYOUT_EPSILON && ctx.availHeight >= fresh - LAYOUT_EPSILON)) continue;
      const room = ctx.availHeight - item.offset;
      const avoidsBreak = item.box.frame.avoidPageBreak && itemFragmentHeight(item) > room + LAYOUT_EPSILON;
      const insetFits = item.topInset <= LAYOUT_EPSILON || item.topInset <= room + LAYOUT_EPSILON;
      const boxFits = item.visibleOverflow && item.remaining <= room + LAYOUT_EPSILON;
      if (avoidsBreak || !insetFits || ((!boxFits || deferShortTrack) && item.elements.length > 0
        && (room <= LAYOUT_EPSILON || !this.firstContentFits(item, ctx, itemSlice(item, room).budget))))
        first = rowOffset;
    }
    return first < ctx.availHeight - LAYOUT_EPSILON ? first : undefined;
  }

  private firstContentFits(item: RowItemFragment, ctx: MeasureContext, budget: number): boolean {
    const fragmentHeight = itemContentFragmentHeight(item, ctx);
    const probe = item.elements[0]?.measure?.({
      width: item.box.contentWidth, availHeight: budget === 0 ? LAYOUT_EPSILON : budget,
      fragmentHeight, fragmentOverflow: ctx.fragmentOverflow,
    });
    return budget === 0 ? probe?.hasZeroHeightContent === true : fragmentCanPlace(probe, budget);
  }

  private canProgress(item: RowItemFragment, ctx: MeasureContext): boolean {
    const height = ctx.availHeight - item.offset;
    // A short transformed box can start here if it can place its first
    // child. Otherwise it can keep that child and the frame together on a
    // fresh page.
    if (item.fragmentTransform && item.visibleOverflow && item.before === 0
      && item.elements.length > 0 && this.flowHeight > ctx.availHeight + LAYOUT_EPSILON
      && this.flowHeight <= (ctx.fragmentHeight ?? ctx.availHeight) + LAYOUT_EPSILON)
      return this.firstContentFits(item, ctx, itemSlice(item, height).budget);
    if (height <= LAYOUT_EPSILON || item.offset > LAYOUT_EPSILON
      || item.topInset > LAYOUT_EPSILON || item.elements.length === 0
      || (item.visibleOverflow && item.remaining <= height + LAYOUT_EPSILON)) return true;
    const { budget } = itemSlice(item, height);
    const head = item.elements[0];
    const width = item.box.contentWidth;
    if (this.firstContentFits(item, ctx, budget)) return true;
    if (!oversizedAtFreshStart(item, ctx, head, width)) return false;
    return head.shrinkToFit?.(width, budget)?.measure?.({ width, availHeight: budget })?.fits === true
      || (ctx.fragmentOverflow === true && overflowHeight(head, width, budget) > 0);
  }

  /** A row can start at the edge if its blocked children can all be clipped
   *  as single lines. This content test is shared by measurement and placement. */
  private clippableLines(ctx: MeasureContext, height: number): Map<RowItemFragment, number> | undefined {
    if (this.tracks?.length !== 1 || !this.items.some(item => item.visibleOverflow))
      return undefined;
    const clipped = new Map<RowItemFragment, number>();
    for (const item of this.items) {
      const first = item.elements[0];
      if (first === undefined) continue;
      const room = height - item.offset;
      const { budget } = itemSlice(item, room);
      if (this.firstContentFits(item, ctx, budget)) continue;
      if (!item.visibleOverflow || item.before !== 0 || item.rowOffset === undefined || !item.box.fixedBlockSize
        || item.box.frame.avoidPageBreak || item.box.transform !== undefined || item.box.sticky !== undefined
        || item.remaining > room + LAYOUT_EPSILON || budget <= LAYOUT_EPSILON) return undefined;
      const line = first.singleLineHeight?.({ width: item.box.contentWidth, availHeight: budget, fragmentHeight: ctx.fragmentHeight });
      if (line === undefined || line <= budget + LAYOUT_EPSILON) return undefined;
      clipped.set(item, line);
    }
    return clipped;
  }

  place(ctx: PlaceContext): PlaceResult {
    const transformed = this.items.find(item => item.fragmentTransform);
    if (transformed !== undefined || this.items.some(item => item.visibleOverflow)) {
      const paginates = ctx.fragmentOverflow || (transformed?.visibleOverflow === true
        && ctx.pageArea?.local !== true && ctx.pageArea?.pageAt !== undefined);
      checkBoxExtent(ctx, this.height, paginates);
    }
    const { usedHeight, fits, deferredRow, forcedTrack, paintHeight, childBreak, clippedLines } = this.slice(ctx);
    if (paintHeight === undefined) return { usedHeight: 0, drew: false, remainder: this };
    if (ctx.width + LAYOUT_EPSILON < this.width) this.onCompromise?.('squeezed');
    const tracks = this.tracks;
    const area = ctx.pageArea;
    const atPhysicalPageEdge = area?.pageAt !== undefined && !area.local && area.columns === 1 && !ctx.besideFloat
      && Math.abs(ctx.top - paintHeight - area.top + area.height) <= LAYOUT_EPSILON;
    const clipped = clippedLines !== undefined && atPhysicalPageEdge && currentPaintTransform(ctx.page) === undefined
      ? clippedLines : undefined;
    const gapEnd = !fits && deferredRow === undefined && tracks !== undefined
      ? gridGapEnd(tracks, paintHeight) : undefined;
    const items: RowItemFragment[] = [];
    let childBreakHeight: number | undefined;
    let gridBreak = false;
    const overflow = () => this.onCompromise?.('overflow');
    for (const item of this.items) {
      const { rowOffset } = item;
      if (rowOffset !== undefined && deferredRow !== undefined && rowOffset >= deferredRow) {
        items.push({ ...item, rowOffset: rowOffset - deferredRow, offset: item.offset - deferredRow });
        continue;
      }
      if (gapEnd !== undefined && rowOffset === gapEnd) {
        const { box } = item;
        const fillsTrack = box.row !== undefined && box.y === box.row.top && box.height === box.row.height;
        const extra = fillsTrack ? gapEnd - paintHeight : 0;
        items.push({
          ...item, rowOffset: 0, offset: item.offset - gapEnd, remaining: item.remaining + extra,
          box: extra > 0 ? { ...box, height: box.height + extra } : box,
        });
        continue;
      }
      const clippedHeight = clipped?.get(item);
      const { remainder: placed, breakHeight, gridBreak: breaks } = placeFragmentedItem(
        item, ctx, paintHeight, overflow, clippedHeight, childBreak);
      if (breakHeight !== undefined) childBreakHeight = item.offset + breakHeight;
      gridBreak ||= breaks === true;
      if (placed === undefined) continue;
      // Only ink is left once normal flow can reach the next band or box.
      if (fits && placed.visibleOverflow && placed.remaining <= LAYOUT_EPSILON && ctx.deferOverlay !== undefined) {
        const { box, before, structParent, forcedContinuation } = placed;
        const x = ctx.x + box.x;
        const area = positionedFragmentContext({ ...ctx, structParent }, box, x, before, 0,
          placed.fragmentTransform || forcedContinuation !== undefined, clippedHeight !== undefined);
        const tail = forcedContinuation === undefined ? placed.elements : [...placed.elements, ...forcedContinuation];
        deferPositionedOverflow(area, box, x, before, tail, placed.pendingPositioned ?? [], overflow, clippedHeight !== undefined);
        continue;
      }
      items.push(placed);
    }

    const nextTracks = tracks?.flatMap((track) => {
      const { top, bottom } = track;
      const shift = deferredRow !== undefined && top >= deferredRow ? deferredRow : paintHeight;
      const breakBefore = track.breakBefore && track !== forcedTrack;
      return bottom - shift > LAYOUT_EPSILON || breakBefore
        ? [{ top: top === gapEnd ? 0 : top - shift, bottom: bottom - shift, breakBefore }] : [];
    });
    const remaining = fits || childBreakHeight !== undefined ? 0
      : Math.max(this.remaining - (forcedTrack?.top ?? paintHeight), nextTracks?.at(-1)?.bottom ?? 0);
    const remainder = items.length > 0 || remaining > LAYOUT_EPSILON || nextTracks?.some(track => track.breakBefore)
      ? new FragmentedRow(items, this.width, Math.max(0, remaining), nextTracks) : null;
    if (remainder !== null) remainder.onCompromise = this.onCompromise;
    return { usedHeight: childBreakHeight ?? usedHeight, drew: true, remainder,
      breakAfter: forcedTrack !== undefined || childBreakHeight !== undefined || gridBreak };
  }
}

/** A gap drops where it meets a fragment boundary. The first track on the
 *  continuation starts at the boundary, with its far edge fixed. */
function gridGapEnd(tracks: GridFragmentTrack[], height: number): number | undefined {
  for (const [index, { top, bottom }] of tracks.entries()) {
    // Space before the first track comes from alignment within the grid.
    if (top >= height) return index > 0 && top > height + LAYOUT_EPSILON ? top : undefined;
    if (bottom > height + LAYOUT_EPSILON) return undefined;
  }
  return undefined;
}

function itemContentFragmentHeight(
  item: Pick<RowItemFragment, 'topInset' | 'bottomInset' | 'offset' | 'rowOffset'>, ctx: MeasureContext,
): number | undefined {
  const { fragmentHeight } = ctx;
  if (fragmentHeight === undefined) return undefined;
  // Alignment space in a track that starts on a fresh page reduces its
  // content budget even when there is no earlier content on the page.
  const leading = item.rowOffset !== undefined && item.rowOffset <= LAYOUT_EPSILON
    && ctx.availHeight + LAYOUT_EPSILON >= fragmentHeight ? Math.max(0, item.offset) : 0;
  return Math.max(0, fragmentHeight - leading - item.topInset - item.bottomInset);
}

function oversizedAtFreshStart(
  item: Pick<RowItemFragment, 'offset'>, ctx: MeasureContext, element: FlowElement, width: number,
): boolean {
  const fresh = ctx.fragmentHeight ?? ctx.availHeight;
  if (ctx.fragmentOverflow === false || ctx.besideFloat || item.offset > LAYOUT_EPSILON
    || ctx.availHeight + LAYOUT_EPSILON < fresh) return false;
  // The next region may have more room for this child once the item's top
  // inset has been consumed. Moving it keeps the original size when it fits.
  return element.measure?.({ width, availHeight: fresh })?.fits !== true;
}

function overflowHeight(head: FlowElement, width: number, budget: number): number {
  if (budget <= 0) return 0;
  const m = head.measure?.({ width, availHeight: Infinity });
  return m !== undefined && Number.isFinite(m.usedHeight) && m.usedHeight > budget + LAYOUT_EPSILON
    ? m.usedHeight : 0;
}

function itemSlice(item: RowItemFragment, room: number) {
  const whole = itemFragmentHeight(item);
  const used = Math.min(room, whole);
  const last = whole <= room + LAYOUT_EPSILON;
  const topInset = Math.min(used, item.topInset);
  const { bottomInset } = item;
  // When the content reaches the last edge of the box, keep room for its
  // bottom inset with the final child. A stated extra height can continue
  // after its content has already ended.
  const bottomFollowsContent = item.remaining <= item.topInset + item.contentHeight + bottomInset + LAYOUT_EPSILON
    && item.contentHeight <= used - topInset + LAYOUT_EPSILON;
  const afterBottom = Math.max(0, used - topInset - bottomInset);
  const reserveBottom = !item.visibleOverflow && (last || (bottomInset > 0 && bottomFollowsContent
    && afterBottom > LAYOUT_EPSILON
    && fragmentCanPlace(item.elements[0]?.measure?.({ width: item.box.contentWidth, availHeight: afterBottom }), afterBottom)));
  const budget = reserveBottom ? afterBottom : used - topInset;
  return { whole, used, last, topInset, budget };
}

function placeFragmentContents(
  item: Pick<RowItemFragment, 'box' | 'elements' | 'offset' | 'topInset' | 'bottomInset' | 'rowOffset'>,
  ctx: PlaceContext, x: number, top: number, budget: number, overflow: () => void,
): PlaceElementsResult {
  const { contentWidth: width } = item.box;
  const height = budget + LAYOUT_EPSILON;
  if (budget < 0 || width <= 0 || (budget === 0
    && !measureFlowFragment(item.elements, { ...ctx, width, availHeight: height }).hasZeroHeightContent))
    return { usedHeight: 0, remainder: item.elements };
  const options = {
    structParent: ctx.structParent, deferOverlay: ctx.deferOverlay, fragmentX: ctx.fragmentX, pageArea: ctx.pageArea,
    floats: item.box.wrapAroundFloats ? floatsWithin(ctx.floatArea, x, width) : undefined,
  };
  const placed = placeElements(ctx.doc, ctx.page, item.elements, [x, top - height, width, height], {
    ...options,
    fragmentHeight: itemContentFragmentHeight(item, ctx),
    fragmentOverflow: ctx.fragmentOverflow,
    canShrink: (el, available) => oversizedAtFreshStart(item, ctx, el, available),
  });
  const { remainder } = placed;
  const head = remainder[0];
  // The rect path already tried to shrink the child. If it still blocks a
  // fresh Flow fragment, overflow only that child and resume its siblings.
  if (head === undefined || head !== item.elements[0] || placed.usedHeight !== 0
    || !ctx.fragmentOverflow || !oversizedAtFreshStart(item, ctx, head, width)) return placed;
  const natural = overflowHeight(head, width, budget);
  if (natural <= 0) return placed;
  if (head.onCompromise !== undefined) head.onCompromise('overflow');
  else overflow();
  const tall = natural + LAYOUT_EPSILON;
  const oversize = placeElements(ctx.doc, ctx.page, [head], [x, top - tall, width, tall], options);
  const tail = remainder.slice(1);
  return { usedHeight: oversize.usedHeight, remainder: oversize.remainder[0] === head ? tail : [...oversize.remainder, ...tail] };
}

function placeFragmentedItem(
  item: RowItemFragment, ctx: PlaceContext, bandHeight: number, overflow: () => void, clippedHeight?: number,
  expectsBreak = false,
): { remainder?: RowItemFragment; breakHeight?: number; gridBreak?: boolean } {
  const room = bandHeight - item.offset;
  if (room <= LAYOUT_EPSILON) return { remainder: {
    ...item, offset: item.offset - bandHeight,
    rowOffset: item.rowOffset === undefined ? undefined : item.rowOffset - bandHeight,
  } };

  const { box, before } = item;
  const { frame, contentWidth } = box;
  const x = ctx.x + box.x, top = ctx.top - item.offset;
  const { whole, used, last, topInset, budget } = itemSlice(item, room);
  const first = before === 0;
  const frameExtent = item.visibleOverflow ? item.remaining : whole;
  const frameEnds = !expectsBreak && frameExtent <= room + LAYOUT_EPSILON;
  const frameUsed = expectsBreak ? room : Math.min(used, frameExtent);
  // Keep the bottom border's area clear until the ending fragment paints it.
  const endingBorder = box.fragment?.last === false ? 0 : frame.borderBottom?.width ?? 0;
  const frameHeight = frameEnds || expectsBreak ? frameUsed : Math.min(frameUsed, Math.max(0, frameExtent - endingBorder));
  let elements: FlowElement[] = [];
  let pendingPositioned: PositionedBox['pendingPositioned'];
  let { forcedContinuation } = item;
  let breakHeight: number | undefined;

  const transformTop = item.fragmentTransform ? top : top + before;
  const continues = expectsBreak || forcedContinuation !== undefined || !!item.gridSlices?.length
    || (item.visibleOverflow && !last);
  const structParent = item.structParent ?? (continues ? ctx.structParent?.Append('Div') : ctx.structParent);
  const clipArea = flexBreakArea(ctx, top, first && item.flexBreak);
  const fragmentCtx = positionedFragmentContext({ ...ctx, structParent, pageArea: clipArea ?? ctx.pageArea }, box, x, before, used,
    item.fragmentTransform || forcedContinuation !== undefined);
  withPositionedTransform(ctx, box, x, transformTop, () => {
    if (before === 0) box.markAnchor?.(ctx.page, x, transformTop, ctx.pageArea);
    const height = box.fillToBreak || (item.promotePageBreak && expectsBreak) ? printRoom(ctx, top) : frameHeight;
    const drawFrame = () => paintPositionedFrame(ctx, box, x, top, height, first, frameEnds, before, item.decoration);
    const paint = () => paintPositionedContents(ctx, box, () => {
      const bodyX = x + frame.insetLeft, bodyTop = top - topInset;
      if (clippedHeight !== undefined && fragmentCtx.pageArea !== undefined) {
        const [head, ...tail] = item.elements;
        const placed = head.place({
          ...fragmentCtx, x: bodyX, top: bodyTop, width: contentWidth,
          availHeight: clippedHeight + LAYOUT_EPSILON, pageArea: { ...fragmentCtx.pageArea, clipText: true },
        });
        elements = placed.remainder === null ? tail : [placed.remainder, ...tail];
      } else {
        const wrapsFloats = box.wrapAroundFloats && ctx.floatArea !== undefined;
        const placed = placeFragmentContents(item, fragmentCtx, bodyX, bodyTop,
          expectsBreak || wrapsFloats ? room - topInset : budget, overflow);
        elements = placed.remainder;
        if (item.promotePageBreak && isForcedPageBreak(elements[0])) {
          breakHeight = topInset + placed.usedHeight;
          elements = elements.slice(1);
        }
      }
      if (first) {
        for (const child of box.positioned ?? []) paintPositionedChild(fragmentCtx, child, x, top, overflow);
      }
      pendingPositioned = paintPendingPositioned(fragmentCtx, item.pendingPositioned,
        x, top + before, breakHeight === undefined && elements.length === 0 && forcedContinuation === undefined
          && (box.fragment?.last ?? true), overflow);
      if (item.insetFragments !== undefined) {
        const last = frameEnds && elements.length === 0 && breakHeight === undefined && forcedContinuation === undefined
          && (box.fragment?.last ?? true);
        placeFragmentInsets(box, item.insetFragments, fragmentCtx, x, top, frameUsed, last, overflow);
      }
      if (elements.length === 0 && forcedContinuation !== undefined) {
        deferPositionedOverflow(fragmentCtx, box, x, before + used, forcedContinuation, pendingPositioned ?? [], overflow);
        pendingPositioned = undefined;
        forcedContinuation = undefined;
      }
    }, drawFrame);
    paintFlexBreakSlices(ctx, clipArea, paint,
      at => paintPositionedFrame(at, box, x, top, height, first, frameEnds, before, null));
  }, item.fragmentTransform ? frameUsed : undefined);

  const childBreak = breakHeight !== undefined;
  // A pre-break auto-height frame ends when its remaining contents move to
  // the page queue. The band's remaining height still accounts for layout.
  const filledToBreak = box.fillToBreak && item.forcedContinuation !== undefined;
  if ((frameEnds || filledToBreak) && elements.length === 0 && !childBreak) {
    const [next, ...gridSlices] = item.gridSlices ?? [];
    if (next === undefined) return {};
    return { gridBreak: true, remainder: {
      ...firstItemFragment(next, 0, item.fragmentTransform), gridSlices, structParent, pendingPositioned,
    } };
  }
  // A fragment can consist entirely of padding. Consume that geometry even
  // when there is no Flow child whose remainder can mark progress.
  const bottomUsed = item.visibleOverflow && frameEnds ? item.bottomInset
    : elements.length === 0 ? Math.max(0, used - (whole - item.bottomInset)) : 0;
  const contentHeight = elements === item.elements ? item.contentHeight : measureElements(elements, contentWidth);
  // The grid has rebased its tracks and may have dropped a gap. Size the
  // new auto-height fragment from that remainder and its ending inset.
  const nextTopInset = childBreak ? htmlPageBreakMargins.get(elements[0]) ?? 0 : item.topInset - topInset;
  const nextBottomInset = childBreak ? item.bottomInset : item.bottomInset - bottomUsed;
  return {
    breakHeight,
    remainder: {
      ...item, offset: 0, rowOffset: undefined, before: before + (breakHeight ?? used),
      remaining: childBreak ? nextTopInset + contentHeight + nextBottomInset : Math.max(0, item.remaining - used),
      structParent, pendingPositioned, forcedContinuation,
      topInset: nextTopInset, bottomInset: nextBottomInset, elements, contentHeight,
    },
  };
}

/** An absolute box occupies the page's space independently of its owner. */
function placeAbsoluteItems(items: RowItemFragment[], ctx: PlaceContext, overflow: () => void): PlaceResult {
  const rest: RowItemFragment[] = [];
  for (const item of items) {
    const { box, offset, before } = item;
    checkBoxExtent(ctx, offset + itemFragmentHeight(item));
    const room = ctx.availHeight - offset;
    if (before === 0 && room > 0 && itemFragmentHeight(item) <= room + LAYOUT_EPSILON) {
      paintPositionedBox(ctx, box, ctx.x + box.x, ctx.top - offset, overflow);
    } else {
      const { remainder: placed } = placeFragmentedItem(item, ctx, ctx.availHeight, overflow);
      if (placed !== undefined) rest.push(placed);
    }
  }
  const remainder: FlowElement | null = rest.length === 0 ? null : {
    [pageOverlay]: 'continue',
    place: (next) => placeAbsoluteItems(rest, { ...next, structParent: ctx.structParent }, overflow),
  };
  return { usedHeight: 0, drew: false, remainder };
}

function paintPositionedChild(
  ctx: PlaceContext, child: PositionedBox, x: number, top: number, overflow: () => void,
): void {
  if (ctx.deferOverlay === undefined) {
    paintPositionedBox(ctx, child, x + child.x, top - child.y, overflow);
    return;
  }
  const area = ctx.pageArea ?? { x: ctx.fragmentX ?? ctx.x, top: ctx.top, height: ctx.availHeight };
  const item = firstItemFragment({ ...child, x: x + child.x - area.x }, area.top - top + child.y, true);
  const { remainder } = placeAbsoluteItems([item], {
    ...ctx, x: area.x, top: area.top, availHeight: area.height, fragmentHeight: area.height,
  }, overflow);
  if (remainder !== null) ctx.deferOverlay(remainder);
}

/** Unroll the print regions from the first border edge to the last. A forced
 *  break counts the empty space before the next region in the inset basis. */
function placeFragmentInsets(
  box: PositionedBox, fragments: PositionedInsetFragment[], ctx: PlaceContext,
  x: number, top: number, height: number, last: boolean, overflow: () => void,
): void {
  if (box.resolveFragmentInsets === undefined) return;
  fragments.push({ ctx, x, top, placement: captureCssPlacement(ctx) });
  if (!last) return;
  const placed = fragments.splice(0);
  let length = 0;
  const offsets = placed.map(({ ctx, top }, i) => {
    const offset = length;
    const area = ctx.pageArea;
    length += i === placed.length - 1 ? height
      : Math.max(0, top - (area === undefined ? ctx.top - ctx.availHeight : area.top - area.height));
    return offset;
  });
  for (const resolve of box.resolveFragmentInsets) {
    const child = resolve(length, placed);
    let start = offsets.length - 1;
    while (start > 0 && child.y < offsets[start] - LAYOUT_EPSILON) start--;
    const rebased = { ...child, y: child.y - offsets[start] };
    if (start === placed.length - 1) {
      paintPositionedChild(ctx, rebased, x, top, overflow);
      continue;
    }
    const fragment = placed[start];
    let queued: FlowElement[] = [];
    fragment.placement.paint(() => {
      const { stacking } = child;
      const insetChild = {
        ...rebased,
        stacking: stacking && { ...stacking, destination: stacking.destination ?? fragment.placement.scope },
      };
      paintPositionedChild({ ...fragment.ctx, deferOverlay: element => queued.push(element) },
        insetChild, fragment.x, fragment.top, overflow);
    });
    // Ink that spans an already-placed region must be replayed there before
    // any remainder can return to the ordinary forward overlay queue.
    for (let i = start + 1; i < placed.length && queued.length > 0; i++) {
      const { ctx, placement } = placed[i];
      const { pageArea: area } = ctx;
      const batch = queued;
      queued = [];
      const next = {
        ...ctx, x: area?.x ?? ctx.x, top: area?.top ?? ctx.top,
        width: area?.width ?? ctx.width, availHeight: area?.height ?? ctx.availHeight,
        deferOverlay: (element: FlowElement) => { queued.push(element); },
      };
      placement.paint(() => {
        for (const element of batch) {
          const { remainder } = element.place(next);
          if (remainder !== null) queued.push(remainder);
        }
      });
    }
    for (const element of queued) {
      if (ctx.deferOverlay === undefined) overflow();
      else ctx.deferOverlay(element);
    }
  }
}

function paintPendingPositioned(
  ctx: PlaceContext, pending: PositionedBox['pendingPositioned'], x: number, top: number,
  done: boolean, overflow: () => void,
): NonNullable<PositionedBox['pendingPositioned']> {
  const rest: NonNullable<PositionedBox['pendingPositioned']> = [];
  for (const resolve of pending ?? []) {
    const child = resolve(ctx.page, x, top, done);
    if (child === undefined) rest.push(resolve);
    else paintPositionedChild(ctx, child, x, top, overflow);
  }
  return rest;
}

type PaintPlacement = (ctx: PlaceContext, paint: (at?: PlaceContext) => PlaceResult) => PlaceResult;

class OffsetElement implements FlowElement {
  constructor(private readonly inner: FlowElement, private readonly dx: number, private readonly dy: number,
    private readonly paintPlacement?: PaintPlacement, private readonly carryPaint = true,
    private readonly spaceBeforeOverride?: number, private readonly leadingPageBreakMargin = 0) {
    const placement = htmlLeadingFloatPlacement.get(inner);
    if (placement !== undefined) htmlLeadingFloatPlacement.set(this, placement);
  }

  get spaceBefore() { return this.spaceBeforeOverride ?? this.inner.spaceBefore; }
  get spaceAfter() { return this.inner.spaceAfter; }
  get clear() { return this.inner.clear; }
  get clearAfterSpacing() { return this.inner.clearAfterSpacing; }
  get innerClearances() { return this.inner.innerClearances; }
  get clearanceOnly() { return this.inner.clearanceOnly; }
  get floatIndependent() { return this.inner.floatIndependent; }
  get wrapThroughFloat() { return this.inner.wrapThroughFloat; }
  get usesFloatArea() { return this.inner.usesFloatArea; }
  get placeWhenEmpty() { return this.inner.placeWhenEmpty; }
  get mayForcePageBreak() { return this.inner.mayForcePageBreak; }
  get keepWithNext() { return this.inner.keepWithNext; }
  get keepWithNextEligible() { return this.inner.keepWithNextEligible; }
  get [pageOverlay]() { return this.inner[pageOverlay]; }
  get onCompromise() { return this.inner.onCompromise; }
  set onCompromise(fn) { this.inner.onCompromise = fn; }

  private carryOverlays(ctx: PlaceContext): PlaceContext {
    const { deferOverlay } = ctx;
    const { paintPlacement } = this;
    if (deferOverlay === undefined || paintPlacement === undefined || !this.carryPaint) return ctx;
    return { ...ctx, deferOverlay: element => deferOverlay(new OffsetElement(element, 0, 0, paintPlacement)) };
  }

  get float(): FlowElement['float'] {
    const marker = this.inner.float;
    if (marker === undefined) return undefined;
    const f = marker.content;
    const paint = (page: PlaceContext['page'], x: number, top: number, height: number,
      structParent: PlaceContext['structParent'], context: FloatPaintContext | undefined,
      draw: (ctx: PlaceContext) => PlaceResult) => {
      const ctx: PlaceContext = {
        doc: page.Document, page, x: x + this.dx, top: top + this.dy, width: f.width,
        availHeight: height, structParent, pageArea: context?.pageArea, deferOverlay: context?.deferOverlay,
      };
      const paintAt = (at = ctx) => draw(this.carryOverlays(at));
      return this.paintPlacement ? this.paintPlacement(ctx, paintAt) : paintAt();
    };
    return { side: marker.side, content: {
      width: f.width, spacing: f.spacing, degradeOnOverflow: f.degradeOnOverflow,
      onDegraded: f.onDegraded,
      measure: () => f.measure(),
      paintAt: (page, x, top, parent, context) => paint(page, x, top, Infinity, parent, context, (at) => {
        const usedHeight = f.paintAt(at.page, at.x, at.top, at.structParent, at);
        return { usedHeight, drew: usedHeight > 0, remainder: null };
      }).usedHeight,
      splitPaint: f.splitPaint === undefined ? undefined : (page, x, top, max, side, parent, context) => {
        const { usedHeight, remainder } = paint(page, x, top, max, parent, context, (at) => {
          const { height, tail } = f.splitPaint!(at.page, at.x, at.top, at.availHeight, side, at.structParent, at);
          return { usedHeight: height, drew: height > 0, remainder: tail ?? null };
        });
        return { height: usedHeight, tail: remainder === null ? undefined
          : new OffsetElement(remainder, this.dx, this.dy, this.paintPlacement, this.carryPaint) };
      },
    } };
  }

  measure(ctx: MeasureContext) { return this.inner.measure?.(ctx) ?? { usedHeight: 0, fits: false }; }
  noteRefs() { return this.inner.noteRefs?.() ?? []; }
  headingSlot() { return this.inner.headingSlot?.(); }
  baselines(width: number) { return this.inner.baselines?.(width); }

  shrinkToFit(width: number, height: number) {
    const item = this.inner.shrinkToFit?.(width, height);
    return item && new OffsetElement(item, this.dx, this.dy, this.paintPlacement, this.carryPaint,
      this.spaceBeforeOverride, this.leadingPageBreakMargin);
  }

  place(ctx: PlaceContext): PlaceResult {
    const { paintPlacement } = this;
    const paint = (at = ctx) => {
      const next = { ...at, x: at.x + this.dx, top: at.top + this.dy };
      return this.inner.place(this.carryOverlays(next));
    };
    const result = paintPlacement ? paintPlacement(ctx, paint) : paint();
    if (result.breakAfter && !result.drew && result.remainder !== null && this.leadingPageBreakMargin !== 0) {
      const retained = htmlPageBreakMargins.get(result.remainder) ?? 0;
      htmlPageBreakMargins.set(result.remainder, retained + this.leadingPageBreakMargin);
    }
    return wrapPlacementRemainder(result, tail => new OffsetElement(tail, this.dx, this.dy, paintPlacement, this.carryPaint));
  }
}

export function withSpaceBefore(element: FlowElement, spaceBefore: number): FlowElement {
  return new OffsetElement(element, 0, 0, undefined, true, spaceBefore);
}

export function withLeadingPageBreakMargin(element: FlowElement, margin: number): FlowElement {
  return new OffsetElement(element, 0, 0, undefined, true, undefined, margin);
}

/** Relative offsets change painted coordinates and retain ordinary pagination. */
export function offsetBoxes(boxes: FlowElement[], dx: number, dy: number): FlowElement[] {
  return dx || dy ? boxes.map((box) => isForcedPageBreak(box) ? box : new OffsetElement(box, dx, dy)) : boxes;
}

/** Apply one HTML drawing scope to an ordinary Flow element and its remainders. */
export function paintOrderedBoxes(boxes: FlowElement[], paint: PaintPlacement, carryPaint = true): FlowElement[] {
  return boxes.map(box => isForcedPageBreak(box) ? box : new OffsetElement(box, 0, 0, paint, carryPaint));
}

/** Fixed boxes use each page's print area as their containing block. */
export function repeatedPageOverlay(build: (ctx: PlaceContext) => PositionedBox | undefined): FlowElement {
  return {
    [pageOverlay]: 'repeat',
    place(ctx) {
      const box = build(ctx);
      if (box !== undefined) {
        // A fixed box repeats on pages established by the rest of the flow.
        const pageArea = ctx.pageArea && { ...ctx.pageArea, pageAt: undefined };
        paintPositionedBox({ ...ctx, pageArea, deferOverlay: undefined }, box, ctx.x + box.x, ctx.top - box.y, () => {});
      }
      return { usedHeight: 0, drew: false, remainder: null };
    },
  };
}

/** Absolute boxes at the page origin consume no flow height. A deferred
 * static-position anchor can select a later page. */
export function firstPageOverlay(
  build: (width: number, height: number, page: PlaceContext['page'], x: number, top: number) =>
    PositionedBox[] | { boxes: PositionedBox[]; pending: boolean },
): FlowElement {
  const overlay: FlowElement = {
    [pageOverlay]: 'continue',
    measure: () => ({ usedHeight: 0, fits: true }),
    place(ctx) {
      const built = build(ctx.width, ctx.availHeight, ctx.page, ctx.x, ctx.top);
      const boxes = Array.isArray(built) ? built : built.boxes;
      const pending = !Array.isArray(built) && built.pending;
      const result = placeAbsoluteItems(boxes.map((box) => firstItemFragment(box, box.y, true)),
        ctx, () => overlay.onCompromise?.('overflow'));
      if (pending && result.remainder !== null && ctx.deferOverlay !== undefined)
        ctx.deferOverlay(result.remainder);
      return pending ? { ...result, remainder: overlay } : result;
    },
  };
  return overlay;
}

export interface FloatBlockLayout {
  elements: FlowElement[];
  width: number;
  /** Rebase the chosen layout when a forced break changes the float insets. */
  continuationOffset?: (context: MeasureContext) => number;
  onPlaced?: () => void;
}

/** Probe an in-flow stack up to its first break, using the rect placer's gaps. */
function measureFlowFragment(elements: FlowElement[], ctx: MeasureContext): MeasureResult {
  let usedHeight = 0;
  let spaceAfter = 0;
  let started = false;
  const zeroHeightSlice = () => started && usedHeight === 0 ? { hasZeroHeightContent: true as const } : {};
  for (const element of elements) {
    if (isForcedPageBreak(element)) {
      if (Number.isFinite(ctx.availHeight)) return { usedHeight, fits: false, breakAfter: true,
        startsWithPageBreak: !started, ...zeroHeightSlice() };
      continue;
    }
    if (element[pageOverlay] !== undefined) continue;
    const gap = started ? spaceAfter + (element.spaceBefore ?? 0) : 0;
    const availHeight = ctx.availHeight - usedHeight - gap;
    if (availHeight <= 0) return { usedHeight, fits: false, ...zeroHeightSlice() };
    const measured = element.measure?.({
      width: ctx.width, availHeight, fragmentHeight: ctx.fragmentHeight,
      fragmentOverflow: ctx.fragmentOverflow && !started,
    });
    if (measured === undefined || measured.usedHeight > availHeight + LAYOUT_EPSILON)
      return { usedHeight, fits: false, ...zeroHeightSlice() };
    if (measured.usedHeight > 0 || measured.hasZeroHeightContent) {
      usedHeight += gap + measured.usedHeight;
      spaceAfter = element.spaceAfter ?? 0;
      started = true;
    }
    if (!measured.fits) return { usedHeight, fits: false, breakAfter: measured.breakAfter,
      startsWithPageBreak: !started && measured.startsWithPageBreak, ...zeroHeightSlice() };
  }
  return { usedHeight, fits: true, ...zeroHeightSlice() };
}

/** An independent formatting context chooses its channel before any band
 *  draws, then continues with those same bands in the next fragmentainer. */
export function floatAvoidingBlock(
  resolve: (context: MeasureContext) => FloatBlockLayout | undefined,
  spacing: { spaceBefore?: number; clear?: FlowClear } = {},
  offset?: FloatBlockLayout['continuationOffset'],
): FlowElement {
  const block: FlowElement = {
    ...spacing,
    floatIndependent: true,
    baselines(width) {
      const layout = resolve({ width, availHeight: Infinity });
      return layout && measureElementBaselines(layout.elements, layout.width);
    },
    measure(ctx) {
      const layout = resolve(ctx);
      if (layout === undefined) return { usedHeight: 0, fits: false };
      return measureFlowFragment(layout.elements, { ...ctx, width: layout.width });
    },
    place(ctx) {
      const layout = resolve(ctx);
      if (layout === undefined || ctx.availHeight <= 0) return { usedHeight: 0, drew: false, remainder: block };
      const { width, elements } = layout;
      const x = ctx.x + (offset?.(ctx) ?? 0);
      const placed = placeElements(ctx.doc, ctx.page, elements, [x, ctx.top - ctx.availHeight, width, ctx.availHeight], {
        structParent: ctx.structParent, fragmentHeight: ctx.fragmentHeight, fragmentOverflow: ctx.fragmentOverflow,
        deferOverlay: ctx.deferOverlay, fragmentX: ctx.fragmentX, pageArea: ctx.pageArea,
        stopAtLeadingPageBreak: true,
      });
      const { remainder, usedHeight } = placed;
      const breakAfter = isForcedPageBreak(remainder[0]);
      const drew = usedHeight > 0 || measureFlowFragment(elements, { ...ctx, width }).hasZeroHeightContent === true;
      if (!drew && !breakAfter) return { usedHeight, drew, remainder: remainder.length === 0 ? null : block };
      if (drew) layout.onPlaced?.();
      if (remainder.length === 0) return { usedHeight, drew, remainder: null };
      const rest = breakAfter ? remainder.slice(1) : remainder;
      const tail = floatAvoidingBlock((next) => next.besideFloat && next.width + 1e-8 < width ? undefined
        : { ...layout, elements: rest, onPlaced: drew ? undefined : layout.onPlaced },
      {}, offset ?? (breakAfter ? layout.continuationOffset : undefined));
      tail.onCompromise = block.onCompromise;
      if (breakAfter) {
        const first = rest.find(element => element[pageOverlay] === undefined);
        const margin = first && (htmlPageBreakMargins.get(first) ?? first.spaceBefore);
        if (margin !== undefined) htmlPageBreakMargins.set(tail, margin);
      }
      return { usedHeight, drew, remainder: tail, breakAfter };
    },
  };
  return block;
}

/** Use the original box's painting scope and continuous border geometry
 *  across the content sections on either side of a forced page break. */
function positionedPageSlices(box: PositionedBox): { leadingBreak: boolean; slices: PositionedBox[] } {
  const sections: FlowElement[][] = [[]];
  for (const element of box.elements) {
    if (isForcedPageBreak(element)) sections.push([]);
    else sections.at(-1)!.push(element);
  }
  if (sections.length === 1) return { leadingBreak: false, slices: [box] };
  const leadingBreak = sections[0].length === 0;
  if (leadingBreak) sections.shift();
  const { frame } = box;
  const extra = Math.max(0, box.height - box.contentHeight - frame.insetTop - frame.insetBottom);
  const insetFragments = box.resolveFragmentInsets === undefined ? undefined : [];
  const decoration = sections.length > 1 ? fragmentedFramePaint(frame) : undefined;
  let before = 0;
  const slices = sections.map((elements, index): PositionedBox => {
    const first = index === 0, last = index === sections.length - 1;
    const margin = !first || leadingBreak ? elements[0]?.spaceBefore ?? 0 : 0;
    const insetTop = (first ? frame.insetTop : 0) + margin;
    const insetBottom = last ? frame.insetBottom : 0;
    const contentHeight = measureElements(elements, box.contentWidth);
    const height = Math.max(0, insetTop + contentHeight + insetBottom + (last ? extra : 0));
    const fragment = { first, last, before, height: box.height, decoration };
    before += height;
    return {
      ...box, elements, contentHeight, height, fragment,
      fillToBreak: !last,
      y: first ? box.y : 0, row: undefined,
      frame: { ...frame, insetTop, insetBottom },
      markAnchor: first ? box.markAnchor : undefined, positioned: first ? box.positioned : undefined, insetFragments,
    };
  });
  return { leadingBreak, slices };
}

/** A forced break moves the contents while a definite height stays in normal flow. */
function detachFixedBoxBreak(box: PositionedBox, fixedContainer: boolean | undefined): PositionedBox {
  if (!box.fixedBlockSize && !fixedContainer) return box;
  const index = box.elements.findIndex(isForcedPageBreak);
  if (index < 0) return box;
  const elements = box.elements.slice(0, index);
  if (!box.detachLeadingBreak && elements.every(element => element[pageOverlay] !== undefined)) return box;
  if (!box.fixedBlockSize) {
    // The container's fixed size remains in flow. The item's own auto-height
    // frame still fragments with its content.
    const { slices: [first, ...later] } = positionedPageSlices({ ...box, height: boxContentExtent(box) });
    const forcedContinuation = later.flatMap(slice => [
      forcedPageBreak,
      ...positionedBoxes([{
        ...slice, x: -box.frame.insetLeft, row: undefined, transform: undefined, sticky: undefined,
        stacking: undefined, pendingPositioned: undefined,
      }], box.contentWidth, slice.height, [], { fragmentRows: true }),
    ]);
    return { ...box, elements: first.elements, contentHeight: first.contentHeight, positioned: first.positioned,
      fragment: first.fragment, insetFragments: first.insetFragments, forcedContinuation, fillToBreak: true };
  }
  const forcedContinuation = box.elements.slice(index);
  for (const [i, element] of forcedContinuation.entries()) {
    if (isForcedPageBreak(forcedContinuation[i - 1]) && element.spaceBefore) {
      htmlPageBreakMargins.set(element, element.spaceBefore);
    }
  }
  return { ...box, elements, contentHeight: measureElements(elements, box.contentWidth), forcedContinuation };
}

/** An inner forced break consumes the fixed track through the page boundary.
 *  Keep painting the item's slices while the remaining track sizes the flow. */
function fixedGridTrackSlices(parts: FlowElement[], height: number): FlowElement {
  function resume(index: number, part: FlowElement | null, remaining: number): FlowElement {
    const hasNext = index + 1 < parts.length;
    // Let an ink-only continuation place through its outer frame, even when
    // the track has no space left to reserve.
    const flowHeight = (room: number, ink: number, breakAfter: boolean) => breakAfter ? room
      : Math.max(Math.min(remaining, room), index === 0 ? ink : Math.min(ink, LAYOUT_EPSILON));
    const fragment: FlowElement = {
      spaceBefore: part?.spaceBefore,
      clear: part?.clear,
      baselines: part?.baselines,
      mayForcePageBreak: hasNext,
      measure(ctx) {
        if (ctx.availHeight === Infinity) {
          const ink = parts.slice(index + 1).reduce((sum, next) => sum + (next.measure?.(ctx).usedHeight ?? 0),
            part?.measure?.(ctx).usedHeight ?? 0);
          return { usedHeight: Math.max(remaining, ink), fits: true };
        }
        const probe = part?.measure?.(ctx) ?? { usedHeight: 0, fits: true };
        if (!probe.fits && (probe.usedHeight <= 0 || probe.usedHeight > ctx.availHeight)) return probe;
        const breakAfter = probe.fits && hasNext;
        return { usedHeight: flowHeight(ctx.availHeight, probe.usedHeight, breakAfter),
          fits: probe.fits && !breakAfter && remaining <= ctx.availHeight + LAYOUT_EPSILON, breakAfter };
      },
      place(ctx) {
        checkBoxExtent(ctx, remaining);
        if (part !== null) part.onCompromise = fragment.onCompromise;
        const placed = part?.place(ctx) ?? { usedHeight: 0, drew: false, remainder: null };
        if (!placed.drew && placed.remainder !== null) return { ...placed, remainder: fragment };
        const breakAfter = placed.remainder === null && hasNext;
        const usedHeight = flowHeight(ctx.availHeight, placed.usedHeight, breakAfter);
        const left = Math.max(0, remaining - ctx.availHeight);
        let tail: FlowElement | null = null;
        if (breakAfter) tail = resume(index + 1, parts[index + 1], left);
        else if (placed.remainder !== null || left > LAYOUT_EPSILON) tail = resume(index, placed.remainder, left);
        if (tail !== null) tail.onCompromise = fragment.onCompromise;
        return { usedHeight, drew: placed.drew || usedHeight > 0, remainder: tail, breakAfter };
      },
    };
    return fragment;
  }
  return resume(0, parts[0], height);
}

/** Split at independent horizontal bands. The Flow engine can move a band as
 *  a unit. Contents use the ordinary rect placer, sharing its tag parent. */
export function positionedBoxes(
  boxes: PositionedBox[], width: number, height: number,
  rows: { top: number; height: number; fixed?: boolean }[] = [],
  spacing: {
    spaceBefore?: number; clear?: FlowClear; fragmentRows?: boolean | 'grid' | 'positioned'; paginateOverflow?: boolean;
    markStart?: (ctx: PlaceContext) => void; fixedContainer?: boolean;
  } = {},
): FlowElement[] {
  type Item = { box: PositionedBox; index: number; gridSlices?: PositionedBox[] };
  type Interval = GridFragmentTrack & { items: Item[]; tracks: GridFragmentTrack[]; flexBreak?: boolean };
  const grid = spacing.fragmentRows === 'grid';
  let items: Item[] = boxes.map((box, index) => ({ box: detachFixedBoxBreak(box, spacing.fixedContainer), index }));
  if (grid && rows.length > 1 && !spacing.fixedContainer) {
    const fixedRows = new Map(rows.filter(row => row.fixed).map(row => [row.top, row.height]));
    const split = items.map((item): Item => {
      const { box } = item;
      const { row } = box;
      const at = box.elements.findIndex(isForcedPageBreak);
      const trackHeight = row && fixedRows.get(row.top);
      if (row === undefined || trackHeight === undefined || Math.abs(trackHeight - row.height) > LAYOUT_EPSILON
        || at <= 0 || box.elements.slice(0, at).every(element => element[pageOverlay] !== undefined)) return item;
      const { slices: [first, ...gridSlices] } = positionedPageSlices(box);
      return { ...item, box: { ...first, row }, gridSlices };
    });
    // Breaks inside auto tracks still use the ordinary in-flow split.
    if (split.some(item => item.gridSlices !== undefined)
      && !split.some(({ box }) => box.elements.some((element, index) => index > 0 && isForcedPageBreak(element)))) items = split;
  }
  const forcedFlexRows = new Set<number>();
  if (spacing.fragmentRows === true) {
    for (const { box } of items) {
      if (box.breakBefore !== undefined && box.row !== undefined) forcedFlexRows.add(box.row.top);
    }
  }
  const overhangingRows = new Set<number>();
  for (const { box } of items) {
    if (box.row !== undefined && forcedFlexRows.has(box.row.top) && box.y < box.row.top - LAYOUT_EPSILON)
      overhangingRows.add(box.row.top);
  }
  const intervals: Interval[] = items.map(item => {
    const { box } = item;
    const row = box.row;
    const flexBreak = row !== undefined && overhangingRows.has(row.top);
    return {
      items: [item],
      tracks: [],
      // A broken flex row starts at its layout edge even when a negative
      // margin puts part of its ink on the preceding page.
      top: flexBreak ? row.top : Math.min(box.y, row?.top ?? box.y),
      bottom: Math.max(box.y + box.height, row ? row.top + row.height : box.y + box.height),
      flexBreak,
    };
  });
  // An unoccupied grid row still takes up space and supplies a break point.
  for (const row of rows) {
    const track = { top: row.top, bottom: row.top + row.height, fixed: row.fixed };
    intervals.push({ ...track, items: [], tracks: grid ? [track] : [] });
  }
  intervals.sort((a, b) => a.top - b.top);
  const bands: Interval[] = [];
  for (const interval of intervals) {
    const last = bands.at(-1);
    if (last !== undefined && (interval.top === last.top
      || (!interval.flexBreak && interval.top < last.bottom - LAYOUT_EPSILON))) {
      last.bottom = Math.max(last.bottom, interval.bottom);
      last.items.push(...interval.items);
      last.tracks.push(...interval.tracks);
      last.flexBreak ||= interval.flexBreak;
    } else bands.push(interval);
  }
  if (bands.length === 0) bands.push({ top: 0, bottom: height, items: [], tracks: [] });
  bands[0].top = 0;
  const last = bands[bands.length - 1];
  last.bottom = Math.max(last.bottom, height);
  const firstSplit = bands.findIndex(band => band.items.some(item => item.gridSlices !== undefined));
  if (firstSplit >= 0) {
    // Keep progressing through the laid-out tracks while the breaking item
    // carries its own slices into the next page.
    const rest = bands.splice(firstSplit);
    bands.push({ top: rest[0].top, bottom: last.bottom, items: rest.flatMap(band => band.items),
      tracks: rest.flatMap(band => band.tracks) });
  }
  const elements = bands.flatMap<FlowElement>((band, i) => {
    const gap = i === 0 ? spacing.spaceBefore ?? 0 : band.top - bands[i - 1].bottom;
    const items = band.items.sort((a, b) => a.index - b.index);
    const trackStart = items.reduce((top, { box }) => Math.min(top, box.row?.top ?? box.y), band.tracks[0]?.top ?? Infinity);
    const forced = items.find(({ box }) => box.breakBefore !== undefined
      && (box.row === undefined || box.row.top <= trackStart + LAYOUT_EPSILON));
    const breakMargin = forced?.box.breakBefore;
    const markStart = i === 0 ? spacing.markStart : undefined;
    const clear = i === 0 ? spacing.clear : undefined;
    if (breakMargin !== undefined && i > 0 && !spacing.fixedContainer) {
      const growth = items.reduce((extra, { box }) => Math.max(extra, box.flexContinuation?.growth ?? 0), 0);
      if (growth > LAYOUT_EPSILON) {
        const resumed = items.map(({ box, index }) => {
          const next = box.flexContinuation?.resume() ?? box;
          if (!isForcedPageBreak(next.elements[0])) return { box: next, index };
          const { slices } = positionedPageSlices(next);
          return { box: slices.length === 1 ? slices[0] : next, index };
        });
        if (resumed.every(({ box }) => !box.elements.some(isForcedPageBreak))) {
          // A stretched first item can extend past its row. Later rows
          // advance by the new line size, and the final one contains its
          // items' bottom edges before normal flow resumes.
          let bottom = band.bottom + growth;
          if (i === bands.length - 1) {
            bottom = resumed.reduce((end, { box }, index) =>
              Math.max(end, box.y + box.height + (items[index].box.flexContinuation?.marginBottom ?? 0)), bottom);
          }
          return [forcedPageBreak, renderBand({ ...band, items: resumed, bottom }, breakMargin, markStart, clear)];
        }
      }
    }
    const parallelBreaks = items.some(item => item.gridSlices !== undefined);
    const forcedTracks = grid ? new Set(items.flatMap(({ box }) => box.breakBefore !== undefined && box.row !== undefined
      && box.row.top > trackStart + LAYOUT_EPSILON ? [box.row.top] : [])) : undefined;
    const adjusted = parallelBreaks || forcedTracks?.size ? items.map(item => {
      const { box } = item;
      if (box.row === undefined || !(forcedTracks?.has(box.row.top) || (parallelBreaks && box.breakBefore !== undefined))
        || !box.elements.some(isForcedPageBreak)) return item;
      const { leadingBreak, slices } = positionedPageSlices(box);
      return leadingBreak && slices.length === 1 ? { ...item, box: { ...slices[0], row: box.row } } : item;
    }) : items;
    if (!adjusted.some(({ box }) => box.elements.some(isForcedPageBreak))) {
      for (const track of band.tracks) {
        if (forcedTracks?.has(track.top)) track.breakBefore = true;
      }
      const el = renderBand({ ...band, items: adjusted }, breakMargin !== undefined && i > 0 ? breakMargin : gap, markStart, clear);
      return breakMargin === undefined ? [el] : [forcedPageBreak, el];
    }

    const slices = items.map(({ box, index }) => ({ ...positionedPageSlices(box), index }));
    const occupiedBottom = items.reduce((bottom, { box }) => Math.max(bottom, box.y + box.height), band.top);
    const trailing = band.bottom - occupiedBottom;
    const leadingBreak = breakMargin !== undefined || slices.some(slice => slice.leadingBreak);
    const fragments: FlowElement[] = [];
    const count = slices.reduce((max, slice) => Math.max(max, slice.slices.length), 0);
    const track = band.tracks[0];
    const fixedTrack = rows.length === 1 && track?.fixed && !spacing.fixedContainer && count > 1 ? track : undefined;
    for (let part = 0; part < count; part++) {
      const first = part === 0;
      const top = first ? band.top : 0;
      const items = slices.flatMap(({ slices, index }) => {
        const box = slices[part];
        if (box === undefined) return [];
        return [{ box, index }];
      });
      const bottom = items.reduce((max, { box }) => Math.max(max, box.y + box.height), top)
        + (fixedTrack === undefined && part === count - 1 ? trailing : 0);
      if (fixedTrack === undefined && (!first || leadingBreak)) fragments.push(forcedPageBreak);
      // An empty final fragment can still carry the group's ending border.
      if (fixedTrack !== undefined || bottom > top || items.some(({ box }) => box.elements.length > 0 || box.pendingPositioned?.length
        || box.positioned?.length || box.resolveFragmentInsets?.length || box.fillToBreak || box.fragment?.decoration)
        || (first && markStart !== undefined)) {
        fragments.push(renderBand({ top, bottom, items, tracks: [] }, first ? (i > 0 ? breakMargin ?? gap : gap) : 0,
          first ? markStart : undefined, first ? clear : undefined));
      }
    }
    if (fixedTrack === undefined) return fragments;
    const trackFlow = fixedGridTrackSlices(fragments, fixedTrack.bottom - band.top);
    return leadingBreak ? [forcedPageBreak, trackFlow] : [trackFlow];
  });

  // The bands retain their laid-out geometry for painting. A definite
  // container advances normal flow by its own height while overflow
  // continues through the print area.
  if (spacing.fixedContainer && last.bottom > height + LAYOUT_EPSILON
    && !elements.some(element => isForcedPageBreak(element) || element.mayForcePageBreak)) {
    const frame: BoxFrame = { marginLeft: 0, marginRight: 0, insetLeft: 0, insetRight: 0, insetTop: 0, insetBottom: 0,
      minHeight: 0 };
    const container: PositionedBox = { x: 0, y: 0, width, height, frame, elements,
      contentWidth: Math.max(width, LAYOUT_EPSILON), contentHeight: last.bottom, fixedBlockSize: true };
    return positionedBoxes([container], width, height, [], {
      spaceBefore: spacing.spaceBefore, clear: spacing.clear, fragmentRows: 'positioned', paginateOverflow: true,
    });
  }
  return elements;

  function renderBand(
    band: Interval, gap: number, markStart: ((ctx: PlaceContext) => void) | undefined, clear: FlowClear | undefined,
  ): FlowElement {
    const { items } = band;
    const wrapsFloats = items.length === 1 && items[0].box.wrapAroundFloats === true;
    // A zero-height item can still have visible overflow. A positive measure
    // lets the surrounding block frame reach the item’s placement method.
    const minimum = markStart !== undefined || items.some(({ box }) => box.contentHeight > 0 || box.positioned?.length
      || box.pendingPositioned?.length || box.resolveFragmentInsets?.length || box.fillToBreak
      || box.fragment?.decoration) ? LAYOUT_EPSILON : 0;
    const used = Math.max(minimum, band.bottom - band.top);
    const hasZeroHeightContent = used === 0 && items.some(({ box }) => boxHasZeroHeightContent(box));
    const hasFixedBreak = items.some(({ box }) => box.forcedContinuation !== undefined);
    const separatesOverflow = grid || spacing.paginateOverflow === true || hasFixedBreak;
    const needed = separatesOverflow ? items.reduce((height, { box }) =>
      Math.max(height, box.y - band.top + boxContentExtent(box)), used) : used;
    const hasTracks = band.tracks.length > 0;
    const hasTrackBreak = band.tracks.some(track => track.breakBefore);
    const parallelBreaks = items.some(item => item.gridSlices !== undefined);
    const promotesChildBreak = spacing.fragmentRows === 'positioned' && items.length === 1
      && !items[0].box.fixedBlockSize && items[0].box.elements.some(element => element.mayForcePageBreak);
    const overflowingBlock = spacing.paginateOverflow && needed > used + LAYOUT_EPSILON;
    const blockedByFloat = (ctx: MeasureContext) => !wrapsFloats && ctx.besideFloat && ctx.width + 1e-8 < width;
    // Grid tracks split when their visible content needs more room. A
    // transformed block whose frame fits uses the one-shot frame painter.
    const canSplit = (ctx: MeasureContext) => {
      if (ctx.fragmentHeight === undefined) return false;
      if (promotesChildBreak || parallelBreaks) return true;
      const fragments = hasFixedBreak || (spacing.fragmentRows
        && (used > ctx.fragmentHeight + LAYOUT_EPSILON || hasTracks || overflowingBlock)
        && (hasTracks || used > ctx.availHeight + LAYOUT_EPSILON));
      return fragments && (hasTrackBreak || needed > ctx.availHeight + LAYOUT_EPSILON);
    };
    const fragment = (ctx: MeasureContext) => new FragmentedRow(items.map(({ box, gridSlices }) => ({
      ...firstItemFragment(box, box.y - band.top, spacing.fragmentRows === 'positioned' || gridSlices !== undefined),
      flexBreak: band.flexBreak,
      gridSlices,
      promotePageBreak: promotesChildBreak,
      decoration: box.fragment?.decoration ?? (promotesChildBreak ? fragmentedFramePaint(box.frame) : undefined),
      visibleOverflow: separatesOverflow && ((wrapsFloats && ctx.besideFloat) || boxContentExtent(box) > box.height + LAYOUT_EPSILON),
      rowOffset: grid && box.row !== undefined ? box.row.top - band.top : undefined,
    })), width, used, grid
      ? band.tracks.map(({ top, bottom, ...track }) => ({ ...track, top: top - band.top, bottom: bottom - band.top }))
      : undefined);
    const el: FlowElement = {
      spaceBefore: gap,
      clear,
      usesFloatArea: wrapsFloats,
      mayForcePageBreak: hasTrackBreak || promotesChildBreak || parallelBreaks,
      baselines() {
        if (items.length === 0) return undefined;
        const baselineItem = (end: 0 | 1) => {
          if (!grid) {
            return (items.find(({ box }) => box.baselineGroup === end) ?? (end === 0 ? items[0] : items.at(-1)!)).box;
          }
          // Use the first or last occupied grid row, then the column in
          // that row. Painting still follows order-modified document order.
          const row = (box: PositionedBox) => (box.row?.top ?? box.y) + (end === 1 ? box.row?.height ?? box.height : 0);
          let selected = items[0].box;
          for (const { box } of items) {
            const order = row(box) - row(selected)
              || (box.row?.column ?? box.x) - (selected.row?.column ?? selected.x);
            if (end === 0 ? order < 0 : order >= 0) selected = box;
          }
          return selected;
        };
        const offset = (box: PositionedBox, end: 0 | 1) => {
          const baselines = measureElementBaselines(box.elements, box.contentWidth);
          return box.y - band.top + (baselines ? box.frame.insetTop + baselines[end] : box.height);
        };
        return [offset(baselineItem(0), 0), offset(baselineItem(1), 1)];
      },
      measure(ctx) {
        if (blockedByFloat(ctx)) return { usedHeight: 0, fits: false };
        if (canSplit(ctx)) return fragment(ctx).measure(ctx);
        const fits = used <= ctx.availHeight + LAYOUT_EPSILON;
        const wholeRowMoves = spacing.fragmentRows && ctx.fragmentHeight !== undefined && !fits;
        return { usedHeight: wholeRowMoves ? 0 : used, fits,
          ...(fits && hasZeroHeightContent ? { hasZeroHeightContent: true } : {}) };
      },
      place(ctx) {
        if (canSplit(ctx)) {
          const row = fragment(ctx);
          row.onCompromise = el.onCompromise;
          const result = row.place(ctx);
          if (result.drew) markStart?.(ctx);
          return result;
        }
        if (blockedByFloat(ctx) || used > ctx.availHeight + 1e-8)
          return { usedHeight: 0, drew: false, remainder: el };
        if (ctx.width + 1e-8 < width) el.onCompromise?.('squeezed');
        for (const { box } of items) {
          const x = ctx.x + box.x;
          const top = ctx.top - (box.y - band.top);
          paintPositionedBox(ctx, box, x, top, () => el.onCompromise?.('overflow'), spacing.paginateOverflow, band.flexBreak);
        }
        markStart?.(ctx);
        return { usedHeight: used, drew: used > 0 || hasZeroHeightContent, remainder: null };
      },
    };
    return el;
  }
}

/** A built SVG form, drawn into the element's own box.
 *
 *  The import already happened at BUILD time (zch2.12) — which is what lets the
 *  importer's report reach the one AddHtml hands back — so this only PLACES
 *  what exists. It lives here rather than in the pure leaf because it paints,
 *  the same split this module already makes for BoxElement.
 *
 *  A figure never SPLITS: it is one graphic, so too tall for the column means
 *  the next column, which is what returning itself as the remainder does. */
export function svgFigure(built: BuiltSvg, size: [number, number]): FlowElement {
  const [w, h] = size;
  const el: FlowElement = {
    place(ctx: PlaceContext): PlaceResult {
      if (ctx.availHeight < h) return { usedHeight: 0, remainder: el, drew: false };
      const res = ensureOwnResources(ctx.doc, ctx.page);
      const xobjs = ensureOwnSubdict(ctx.doc, res, 'XObject');
      const key = freshKey(xobjs, 'Fm');
      xobjs.set(key, built.ref);
      const rect: [number, number, number, number] = [ctx.x, ctx.top - h, w, h];
      const m = built.matrixFor(rect);
      appendContent(ctx.doc, ctx.page, enc(
        `q\n${num(rect[0])} ${num(rect[1])} ${num(w)} ${num(h)} re\nW n\n`
        + `${m.map(num).join(' ')} cm\n/${key} Do\nQ`));
      return { usedHeight: h, remainder: null, drew: true };
    },
    measure(ctx: MeasureContext): { usedHeight: number; fits: boolean } {
      return { usedHeight: h, fits: ctx.availHeight >= h };
    },
  };
  return el;
}
