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

import { insetScale, type Compromise, type MeasureResult } from './flowelement.js';
import type { NoteRef } from './flownotes.js';
import type {
  FlowClear, FlowElement, MeasureContext, PlaceContext, PlaceResult, HeadingSlot,
} from './flowelement.js';
import { fillRect, paintDecoration } from './flowblock.js';
import { paintBox, type LayerSource } from './boxdraw.js';
import {
  resolveRadii, sliceRadii, hasRadius, type CornerSpec, type BgLayer,
} from './boxpaint.js';
import type { BuiltSvg } from './svgembed.js';
import { placeElements } from './flowplace.js';
import { paintWithTransform } from './csstransformpaint.js';
import type { Matrix } from './text.js';
import { enc } from './serialize.js';
import {
  num, ensureOwnResources, ensureOwnSubdict, freshKey, appendContent,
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
  /** (v9j3.4) Per-corner radii — top-left, top-right, bottom-right,
   *  bottom-left — in POINTS plus a fraction of the border box. */
  radii?: CornerSpec[];
  /** (v9j3.4) One background layer: an image or a gradient. */
  layer?: { source: LayerSource; layer: BgLayer };
}

/** Running total shared by every decorator of ONE box. @internal */
export interface BoxRun {
  used: number;
  /** (v9j3.4) The box's whole natural height at a given inner width — every
   *  slice measured unconstrained plus the gaps between them and the insets,
   *  and never less than `minHeight`. A background is laid out against the
   *  WHOLE box (`box-decoration-break: slice`), which a slice cannot know. */
  natural?: (innerWidth: number) => { height: number; extra: number };
}

/** One slice of a framed box: an inner element, this box's insets, and its
 *  ink. @internal */
class BoxElement implements FlowElement {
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
  ) {}

  get keepWithNextEligible(): boolean | undefined { return this.inner.keepWithNextEligible; }
  get keepWithNext(): boolean | undefined { return this.inner.keepWithNext; }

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
      this.spaceBefore, this.spaceAfter, this.clear, this.run, this.gapAfter);
  }

  /** (v9j3.4, Fixed) An EMPTY box that still paints — its content draws
   *  nothing (no element, or only undrawable text) but it has a background, a
   *  layer or a border, and a height of its own: minHeight plus its insets.
   *  0 otherwise. Single-slice only; an empty box has nothing to split.
   *  Narrow on purpose: an empty box with nothing to PAINT keeps occupying no
   *  space, so layout elsewhere does not move. */
  private ownHeight(): number {
    const f = this.frame;
    if (!this.first || !this.last) return 0;
    const paints = f.background !== undefined || f.layer !== undefined
      || [f.borderTop, f.borderRight, f.borderBottom, f.borderLeft].some((e) => e !== undefined && e.width > 0);
    return paints ? f.minHeight + f.insetTop + f.insetBottom : 0;
  }

  private get padTop(): number { return this.first ? this.frame.insetTop : 0; }
  private get padBottom(): number { return this.last ? this.frame.insetBottom : 0; }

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

  noteRefs(): NoteRef[] { return this.inner.noteRefs?.() ?? []; }
  headingSlot(): HeadingSlot | undefined { return this.inner.headingSlot?.(); }

  measure(ctx: MeasureContext): MeasureResult {
    const width = this.innerWidth(ctx.width);
    const avail = ctx.availHeight - this.padTop - this.padBottom;
    if (width <= 0 || avail <= 0) return { usedHeight: 0, fits: false };
    const m = this.inner.measure?.({ width, availHeight: avail, besideFloat: ctx.besideFloat })
      ?? { usedHeight: 0, fits: false };
    // A zero-height inner element with nothing left over is EMPTY, not unfitted:
    // pass its verdict through, so the discard survives a chain of nested boxes.
    if (m.usedHeight === 0) {
      const own = m.fits ? this.ownHeight() : 0;
      return own > 0 ? { usedHeight: own, fits: own <= ctx.availHeight } : { usedHeight: 0, fits: m.fits };
    }
    const extra = this.last && m.fits && this.frame.minHeight > 0 && ctx.availHeight === Infinity
      ? this.run.natural?.(width).extra ?? 0 : 0;
    const used = { usedHeight: this.padTop + m.usedHeight + this.padBottom + extra, fits: m.fits };
    return m.notes === undefined ? used : { ...used, notes: m.notes };
  }

  place(ctx: PlaceContext): PlaceResult {
    const f = this.frame;
    const { k, width } = this.geo(ctx.width);
    let avail = ctx.availHeight - this.padTop - this.padBottom;
    if (width <= 0 || avail <= 0) return { usedHeight: 0, remainder: this, drew: false };

    const measure = (h: number): { usedHeight: number; fits: boolean } =>
      this.inner.measure?.({ width, availHeight: h, besideFloat: ctx.besideFloat }) ?? { usedHeight: 0, fits: false };

    // Measure first so the fill and the borders can be painted at the right
    // height BEFORE the inner element draws over them.
    let probe = measure(avail);

    // A box that does NOT end here owes no bottom inset, so the room reserved
    // for it goes back to the content. Charge it on both this slice and the
    // continuation and a split box pays its bottom inset twice — which is
    // exactly what the first build did.
    if (!probe.fits && this.padBottom > 0) {
      const wider = measure(ctx.availHeight - this.padTop);
      // If the extra room makes it fit, the bottom inset has nowhere to go, so
      // the box must still split and the narrower probe is the right one.
      if (!wider.fits) { avail = ctx.availHeight - this.padTop; probe = wider; }
    }
    if (probe.usedHeight === 0 && probe.fits && this.ownHeight() > 0) {
      const own = this.ownHeight();
      if (own > ctx.availHeight) return { usedHeight: 0, remainder: this, drew: false };
      this.paint(ctx, own, width);
      this.run.used += own;
      return { usedHeight: own, remainder: null, drew: true };
    }
    if (probe.usedHeight === 0) {
      // Nothing drawn: either undrawable (discard) or it did not fit here.
      return { usedHeight: 0, remainder: probe.fits ? null : this, drew: false };
    }

    // (rfba) The frame could not afford its own margins and insets, so this
    // content lands narrower than the source asked for. Said HERE, once it is
    // known to draw, and never from `measure`, which the engine asks
    // speculatively. `onCompromise` reads through to the inner element, so
    // every squeezed level of a nest fires the same one-shot callback.
    if (k < 1) this.onCompromise?.('squeezed');
    const padBottom = probe.fits ? this.padBottom : 0;
    const pad = this.padFor(probe.usedHeight, probe.fits, avail);
    const used = this.padTop + probe.usedHeight + pad + padBottom;
    // (v9j3.4, Fixed) A non-last slice that fits paints on over the gap that
    // follows it — QuotedElement.paintBar's rule — or a box's background and
    // side borders leave a hole between every pair of children. Bounded by the
    // column bottom; nothing when this slice splits, since nothing of this box
    // follows it here. The RETURNED usedHeight stays `used`: the engine still
    // owns the gap.
    const gap = !this.last && probe.fits ? this.gapAfter + (ctx.paragraphSpacing ?? 0) : 0;
    const extend = Math.max(0, Math.min(gap, ctx.availHeight - used));
    this.paint(ctx, used + extend, width);

    const res = this.inner.place({
      ...ctx,
      x: ctx.x + (f.marginLeft + f.insetLeft) * k,
      width,
      top: ctx.top - this.padTop,
      availHeight: avail,
    });
    // (v9j3.8, Fixed) `run.used` is where the next slice starts in the
    // UNBROKEN box — the box `natural` measures, gaps in full — so it takes the
    // WHOLE gap, not the part painted here. At a column foot `extend` is cut to
    // the room left and the engine drops the rest at the next column top; that
    // part of the box is simply not shown (box-decoration-break: slice), and
    // counting only `extend` started every later slice too high, so a gradient
    // stopped short of its final colour.
    this.run.used += this.padTop + res.usedHeight + pad + padBottom + gap;

    return {
      usedHeight: used,
      drew: res.drew,
      remainder: res.remainder === null ? null
        : new BoxElement(res.remainder, f, false, this.last, 0, this.spaceAfter,
          undefined, this.run, this.gapAfter),
    };
  }

  /** The shortfall this slice owes the box's stated minimum. Only the LAST
   *  slice of a box that fully placed owes anything, and never more than the
   *  room actually left. */
  private padFor(innerUsed: number, fits: boolean, avail: number): number {
    if (!this.last || !fits || this.frame.minHeight <= 0) return 0;
    const total = this.run.used + this.padTop + innerUsed + this.padBottom;
    // (v9j3.4, Fixed) CSS `height` sizes the CONTENT box, so the border-box
    // target is minHeight plus the insets. Compared against minHeight alone, a
    // box with padding or borders came out short by exactly those.
    const target = this.frame.minHeight + this.frame.insetTop + this.frame.insetBottom;
    return Math.max(0, Math.min(target - total, avail - innerUsed));
  }

  /** Background first, then the four edges, all as artifacted decoration.
   *
   *  The border box is built from the SCALED margins (`e1bp`), so a squeezed
   *  frame paints around the content it actually handed its child rather than
   *  around the box it asked for. The edge WIDTHS are not scaled — a border is
   *  ink rather than reserved space — and `edge` already declines a
   *  non-positive one. */
  private paint(ctx: PlaceContext, used: number, innerWidth: number): void {
    const f = this.frame;
    const { k } = this.geo(ctx.width);
    const bx = ctx.x + f.marginLeft * k;
    const bw = ctx.width - (f.marginLeft + f.marginRight) * k;
    if (!(bw > 0) || !(used > 0)) return;

    // (v9j3.4) A radius or a layer goes through the one painter. Without
    // either, today's code below runs unchanged, which is what keeps a plain
    // box byte-identical.
    // The whole box's height is asked ONLY of a decorated box: `natural`
    // measures every child, and asked by every slice of every plain box it
    // made a <div> of N paragraphs cost N² layouts (v9j3.4 final review).
    const decorated = f.radii !== undefined || f.layer !== undefined;
    const H = !decorated || (this.first && this.last) ? used : (this.run.natural?.(innerWidth).height ?? used);
    paintFrame(ctx, f, bx, ctx.top, bw, used, this.first, this.last, this.run.used, H);
  }
}

/** Paint a resolved border box. Flex items and sliced block frames share the
 *  same decoration and artifact tagging. @internal */
export function paintFrame(
  ctx: PlaceContext, f: BoxFrame, bx: number, top: number, bw: number, used: number,
  first = true, last = true, before = 0, H = used,
): void {
  if (!(bw > 0) || !(used > 0)) return;
  const bottom = top - used;
  const decorated = f.radii !== undefined || f.layer !== undefined;
  const whole = decorated ? resolveRadii(f.radii ?? [], bw, H) : undefined;
  if (whole !== undefined && (hasRadius(whole) || f.layer !== undefined)) {
    const bl = f.borderLeft?.width ?? 0, br = f.borderRight?.width ?? 0;
    const bt = f.borderTop?.width ?? 0, bb = f.borderBottom?.width ?? 0;
    paintBox(ctx.doc, ctx.page, {
      x: bx, y: bottom, w: bw, h: used,
      radii: sliceRadii(whole, first, last),
      ...(f.background !== undefined ? { color: f.background } : {}),
      edges: {
        left: f.borderLeft, right: f.borderRight,
        top: first ? f.borderTop : undefined,
        bottom: last ? f.borderBottom : undefined,
      },
      ...(f.layer !== undefined ? { layer: {
        ...f.layer,
        area: { x: bx + bl, top: top + before - bt, w: bw - bl - br, h: H - bt - bb },
      } } : {}),
    }, ctx.structParent !== undefined);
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
  if (first)
    edge(f.borderTop, bx, top - (f.borderTop?.width ?? 0), bw, f.borderTop?.width ?? 0);
  if (last)
    edge(f.borderBottom, bx, bottom, bw, f.borderBottom?.width ?? 0);
}

/** Wrap each element a box's subtree produced in that box's frame. One
 *  BoxElement per inner element, all sharing one {@link BoxRun}; the first
 *  carries this box's collapsed gap and its `clear`, the last owns the bottom
 *  inset and the minimum-height padding.
 *
 *  **Invariant:** a wrapper ADDS this box's gap to the inner element's own
 *  spacing rather than REPLACING it — `quote()`'s rule, and load-bearing in
 *  both directions here. The gaps between a container's children are computed
 *  on those children and carried on their own decorators, so a wrapper that
 *  reported only its own would report 0 for every one of them and collapse a
 *  whole document's vertical rhythm; and `list()` expresses item spacing the
 *  same way, so swallowing it flattens every list. */
/** An element that draws nothing and fits anywhere: the content of an empty
 *  box that still paints its own decoration (v9j3.4). */
const NOTHING: FlowElement = {
  place: () => ({ usedHeight: 0, remainder: null, drew: false }),
  measure: () => ({ usedHeight: 0, fits: true }),
};

export function frameBoxes(
  inner: FlowElement[],
  frame: BoxFrame,
  spacing: { spaceBefore?: number; clear?: FlowClear } = {},
): FlowElement[] {
  // (v9j3.4, Fixed) A box whose subtree produced NOTHING still gets one
  // slice, around an element that draws nothing, when it has decoration of
  // its own to paint — see BoxElement.ownHeight. Without one, a sized empty
  // <div> with a background rendered nothing.
  if (inner.length === 0) {
    const paints = frame.background !== undefined || frame.layer !== undefined
      || [frame.borderTop, frame.borderRight, frame.borderBottom, frame.borderLeft].some((e) => e !== undefined && e.width > 0);
    if (!paints) return [];
    inner = [NOTHING];
  }
  // A FLOAT passes through UNWRAPPED (zch2.10). A float is out of flow, so the
  // container's per-child frame slicing does not apply to it: its own frame is
  // already on the elements inside its marker, and wrapping it here would both
  // give it the CONTAINER's border and swallow the marker, which is how the
  // first build came to lay every float out in flow while reporting nothing.
  // Excluding it from the run also keeps the first/last flags — and so the
  // container's top and bottom insets — on the elements that are actually in
  // flow.
  const flow = inner.filter((el) => el.float === undefined);
  const run: BoxRun = { used: 0 };
  // Memoized per inner width: one decorated box asks it once per slice, and
  // the answer depends on nothing else, so N slices must not cost N² layouts.
  const naturalAt = new Map<number, { height: number; extra: number }>();
  run.natural = (innerWidth: number) => {
    const known = naturalAt.get(innerWidth);
    if (known !== undefined) return known;
    let h = frame.insetTop + frame.insetBottom;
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
    if (el.float !== undefined) return el;
    const i = n++;
    return new BoxElement(
      el, frame, i === 0, i === flow.length - 1,
      (i === 0 ? (spacing.spaceBefore ?? 0) : 0) + (el.spaceBefore ?? 0),
      el.spaceAfter ?? 0,
      i === 0 ? spacing.clear : undefined,
      run,
      i < flow.length - 1 ? (el.spaceAfter ?? 0) + (flow[i + 1].spaceBefore ?? 0) : 0,
    );
  });
}

/** A CSS box whose border box and content were measured in points. */
export interface PositionedBox {
  x: number;
  y: number;
  width: number;
  height: number;
  row?: { top: number; height: number };
  frame: BoxFrame;
  elements: FlowElement[];
  contentWidth: number;
  contentHeight: number;
  positioned?: PositionedBox[];
  /** null hides a box with a singular visual transform. */
  transform?(x: number, top: number): Matrix | null;
}

function paintPositionedBox(
  ctx: PlaceContext, box: PositionedBox, x: number, top: number, overflow: () => void,
): void {
  const matrix = box.transform?.(x, top);
  if (matrix === null) return;
  const paint = () => {
    const { frame } = box;
    paintFrame(ctx, frame, x, top, box.width, box.height);
    if (box.contentHeight > 0 && box.contentWidth > 0) {
      // The untransformed rect keeps the child's line breaks. Its visible
      // overflow can extend beyond the box's stated height.
      const budget = box.contentHeight + 1e-8;
      const { remainder } = placeElements(ctx.doc, ctx.page, box.elements,
        [x + frame.insetLeft, top - frame.insetTop - budget, box.contentWidth, budget],
        { structParent: ctx.structParent });
      if (remainder.length > 0) overflow();
    }
    for (const child of box.positioned ?? [])
      paintPositionedBox(ctx, child, x + child.x, top - child.y, overflow);
  };
  if (matrix === undefined || matrix.every((n, i) => n === (i === 0 || i === 3 ? 1 : 0))) paint();
  else paintWithTransform(ctx, matrix, paint);
}

class OffsetElement implements FlowElement {
  constructor(private readonly inner: FlowElement, private readonly dx: number, private readonly dy: number) {}

  get spaceBefore() { return this.inner.spaceBefore; }
  get spaceAfter() { return this.inner.spaceAfter; }
  get clear() { return this.inner.clear; }
  get keepWithNext() { return this.inner.keepWithNext; }
  get keepWithNextEligible() { return this.inner.keepWithNextEligible; }
  get onCompromise() { return this.inner.onCompromise; }
  set onCompromise(fn) { this.inner.onCompromise = fn; }

  get float(): FlowElement['float'] {
    const marker = this.inner.float;
    if (marker === undefined) return undefined;
    const f = marker.content;
    return { side: marker.side, content: {
      width: f.width, spacing: f.spacing, degradeOnOverflow: f.degradeOnOverflow,
      onDegraded: f.onDegraded,
      measure: () => f.measure(),
      paintAt: (page, x, top, parent) => f.paintAt(page, x + this.dx, top + this.dy, parent),
      splitPaint: f.splitPaint === undefined ? undefined : (page, x, top, max, side, parent) => {
        const { height, tail } = f.splitPaint!(page, x + this.dx, top + this.dy, max, side, parent);
        return { height, tail: tail && new OffsetElement(tail, this.dx, this.dy) };
      },
    } };
  }

  measure(ctx: MeasureContext) { return this.inner.measure?.(ctx) ?? { usedHeight: 0, fits: false }; }
  noteRefs() { return this.inner.noteRefs?.() ?? []; }
  headingSlot() { return this.inner.headingSlot?.(); }

  shrinkToFit(width: number, height: number) {
    const item = this.inner.shrinkToFit?.(width, height);
    return item && new OffsetElement(item, this.dx, this.dy);
  }

  place(ctx: PlaceContext): PlaceResult {
    const result = this.inner.place({ ...ctx, x: ctx.x + this.dx, top: ctx.top + this.dy });
    return { ...result, remainder: result.remainder && new OffsetElement(result.remainder, this.dx, this.dy) };
  }
}

/** Relative offsets change painted coordinates and retain ordinary pagination. */
export function offsetBoxes(boxes: FlowElement[], dx: number, dy: number): FlowElement[] {
  return dx || dy ? boxes.map((box) => new OffsetElement(box, dx, dy)) : boxes;
}

/** An overlay at the first page's content origin consumes no flow height. */
export function firstPageOverlay(build: (width: number, height: number) => PositionedBox[]): FlowElement {
  return {
    measure: () => ({ usedHeight: 0, fits: true }),
    place(ctx) {
      for (const box of build(ctx.width, ctx.availHeight))
        paintPositionedBox(ctx, box, ctx.x + box.x, ctx.top - box.y, () => {});
      return { usedHeight: 0, drew: false, remainder: null };
    },
  };
}

/** Split at independent horizontal bands. The Flow engine can move a band as
 *  a unit. Contents use the ordinary rect placer, sharing its tag parent. */
export function positionedBoxes(
  boxes: PositionedBox[], width: number, height: number,
  rows: { top: number; height: number }[] = [],
  spacing: { spaceBefore?: number; clear?: FlowClear } = {},
): FlowElement[] {
  type Item = { box: PositionedBox; index: number };
  type Interval = { top: number; bottom: number; items: Item[] };
  const intervals: Interval[] = boxes.map((box, index) => ({
    items: [{ box, index }],
    top: Math.min(box.y, box.row?.top ?? box.y),
    bottom: Math.max(box.y + box.height, box.row ? box.row.top + box.row.height : box.y + box.height),
  }));
  // An unoccupied grid row still takes up space and supplies a break point.
  for (const row of rows) intervals.push({ top: row.top, bottom: row.top + row.height, items: [] });
  intervals.sort((a, b) => a.top - b.top);
  const bands: Interval[] = [];
  for (const interval of intervals) {
    const last = bands.at(-1);
    if (last !== undefined && (interval.top < last.bottom - 1e-8 || interval.top === last.top)) {
      last.bottom = Math.max(last.bottom, interval.bottom);
      last.items.push(...interval.items);
    } else bands.push(interval);
  }
  if (bands.length === 0) bands.push({ top: 0, bottom: height, items: [] });
  bands[0].top = 0;
  const last = bands[bands.length - 1];
  last.bottom = Math.max(last.bottom, height);
  return bands.map((band, i) => {
    const items = band.items.sort((a, b) => a.index - b.index);
    // A zero-height item can still have visible overflow. A positive measure
    // lets the surrounding block frame reach the item’s placement method.
    const minimum = items.some(({ box }) => box.contentHeight > 0 || box.positioned?.length) ? 1e-8 : 0;
    const used = Math.max(minimum, band.bottom - band.top);
    const blockedByFloat = (ctx: MeasureContext) => ctx.besideFloat && ctx.width + 1e-8 < width;
    const el: FlowElement = {
      spaceBefore: i === 0 ? spacing.spaceBefore ?? 0 : band.top - bands[i - 1].bottom,
      clear: i === 0 ? spacing.clear : undefined,
      measure: (ctx) => blockedByFloat(ctx)
        ? { usedHeight: 0, fits: false } : { usedHeight: used, fits: used <= ctx.availHeight + 1e-8 },
      place(ctx) {
        if (blockedByFloat(ctx) || used > ctx.availHeight + 1e-8)
          return { usedHeight: 0, drew: false, remainder: el };
        if (ctx.width + 1e-8 < width) el.onCompromise?.('squeezed');
        for (const { box } of items) {
          const x = ctx.x + box.x;
          const top = ctx.top - (box.y - band.top);
          paintPositionedBox(ctx, box, x, top, () => el.onCompromise?.('overflow'));
        }
        return { usedHeight: used, drew: used > 0, remainder: null };
      },
    };
    return el;
  });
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
