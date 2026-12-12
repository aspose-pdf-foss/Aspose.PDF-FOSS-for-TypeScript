import { runOperation, type OperationContext, type OperationSteps } from './operation.js';
/** Place a list of {@link FlowElement}s into ONE rectangle on ONE page and hand
 *  back what did not fit.
 *
 *  This is `Flow.Render`'s loop with columns, floats, keep-with-next and page
 *  creation removed. It is a separate module rather than a mode of `Render`
 *  precisely so it cannot grow those back: a caller who wants columns wants a
 *  Flow. What it shares with the engine is the element protocol and the spacing
 *  rule, which is the part that must not drift. */

import type { Document } from './document.js';
import type { Page } from './page.js';
import type { StructElement } from './struct.js';
import { forcedPageBreak, htmlLeadingFloatPlacement, htmlPageBreakMargins, htmlStartMargins, isForcedPageBreak, leadingFloatPageBreak, pageOverlay,
  type BaselineOffsets, type FlowElement, type FlowPageArea } from './flowelement.js';
import { UnsupportedFeatureError } from './errors.js';
import {
  clearTo, insetsAt, nextBoundary, pruneFloats, resolveFloatTop, resolveInnerClearance, type ActiveFloat,
} from './floatstack.js';

// Reusing the returned array lets a caller supply the next rectangle before
// text and frames are clipped at their shared forced break.
const fragmentsBeforeBreak = new WeakMap<FlowElement[], NonNullable<FlowPageArea['previous']>>();

/** Options for {@link placeElements}. */
export interface PlaceElementsOptions {
  /** Gap inserted between consecutive elements, on top of their own
   *  `spaceAfter`/`spaceBefore`. Dropped above the first element. >= 0.
   *  Default 0. */
  paragraphSpacing?: number;
  /** Grouping element the placed content tags under. Omit for untagged output. */
  structParent?: StructElement;
  /** Fresh column height. Use null to paint a box as a single piece. @internal */
  fragmentHeight?: number | null;
  /** Inherit the enclosing Flow's fresh-column fallback. @internal */
  fragmentOverflow?: boolean;
  /** Whether an element at this slice's top may use the rect's shrink fallback. @internal */
  canShrink?: (element: FlowElement, width: number) => boolean;
  /** Print geometry inherited by a rect nested in another placement. @internal */
  pageArea?: FlowPageArea;
  /** Left edge of the enclosing column or caller-owned rect. @internal */
  fragmentX?: number;
  /** Route a positioned continuation through the enclosing placement. @internal */
  deferOverlay?: (element: FlowElement) => void;
  /** Return even a leading forced boundary to the enclosing placement. @internal */
  stopAtLeadingPageBreak?: boolean;
  /** Enclosing floats projected onto the rect's content width. @internal */
  floats?: readonly ActiveFloat[];
}

/** Result of {@link placeElements}. */
export interface PlaceElementsResult {
  /** Vertical space consumed, measured from the rect's top edge. */
  usedHeight: number;
  /** Elements that did not fit, in order, ready to pass to another
   *  `placeElements` call. `[]` when everything was placed. A split element
   *  appears here as its continuation, not as the original. */
  remainder: FlowElement[];
}

/** Lay `elements` top-down into `rect` = `[x, y, w, h]`, where `y` is the
 *  BOTTOM edge (the convention `flowTextBlock` and `Page.AddTextBlock` use).
 *  Draws onto `page` and never creates one. */
export function placeElements(doc: Document, page: Page, elements: FlowElement[], rect: [number, number, number, number], options: PlaceElementsOptions = {}): PlaceElementsResult {
  return runOperation('placeElements', undefined, (context) => placeElementsSteps(doc, page, elements, rect, options, context));
}

/** @internal Shared resumable algorithm; delegate within the parent context. */
export function* placeElementsSteps(doc: Document, page: Page, elements: FlowElement[], rect: [number, number, number, number], options: PlaceElementsOptions, context: OperationContext): OperationSteps<PlaceElementsResult> {
  if (!Array.isArray(elements)) throw new TypeError('elements must be an array');
  if (!Array.isArray(rect) || rect.length !== 4 || !rect.every((n) => Number.isFinite(n)))
    throw new TypeError('rect must be [x, y, width, height] of finite numbers');
  const [x, y, w, h] = rect;
  if (!(w > 0)) throw new TypeError('rect width must be positive');
  if (!(h >= 0)) throw new TypeError('rect height must be non-negative');
  const ps = options.paragraphSpacing ?? 0;
  const startMargin = htmlStartMargins.get(elements);
  if (!Number.isFinite(ps) || ps < 0)
    throw new TypeError('paragraphSpacing must be a non-negative finite number');
  // A single rect has no column foot and no next column: a footnote placed
  // here would have nowhere honest to go (v9j3.3). Refuse rather than drop it.
  // A restart marker (v9j3.3.2) numbers nothing here and draws nothing. Tested
  // by shape: flownotes.ts value-imports this module, so importing its
  // isNoteRestart back would close a cycle.
  const isMarker = (e: FlowElement): boolean => (e as { noteRestart?: unknown }).noteRestart !== undefined;
  if (elements.some(isMarker)) elements = elements.filter((e) => !isMarker(e));
  if (elements.some((e) => (e.noteRefs?.().length ?? 0) > 0))
    throw new UnsupportedFeatureError(
      'footnotes and endnotes are supported only by Flow.Render, not by a single-rect placement');
  const rectTop = y + h;
  const pageArea = options.pageArea ?? {
    x, top: rectTop, width: w, height: h, index: 0, previous: fragmentsBeforeBreak.get(elements),
  };
  const fragmentX = options.fragmentX ?? x;
  const overlays = elements.filter(el => el[pageOverlay] !== undefined);
  const orderedOverlays = [...overlays.filter(el => el[pageOverlay] !== 'after'), ...overlays.filter(el => el[pageOverlay] === 'after')];
  if (overlays.length > 0) elements = elements.filter(el => el[pageOverlay] === undefined);
  const continuation: FlowElement[] = [];
  const deferOverlay = options.deferOverlay ?? ((el: FlowElement) => { continuation.push(el); });
  let top = rectTop;
  let started = false;
  let inFlowStarted = false;
  let startedAtBreak = false;
  let sharedFloatStart = false;
  let skipFloatRetryGap = false;
  let innerClearanceRetry: { top: number; limit: number } | undefined;
  let pendingAfter = 0;
  // Floats in force. The same bookkeeping Render does, over ONE rect: no next
  // column to carry to, so a float that does not fit is simply not floated.
  let floats: ActiveFloat[] = [...(options.floats ?? [])];
  const stop = (remainder: FlowElement[]): PlaceElementsResult => {
    for (const overlay of orderedOverlays) {
      const { remainder: tail } = overlay.place({
        doc, page, x, top: rectTop, width: w, availHeight: h, fragmentHeight: h, fragmentX, pageArea,
        structParent: options.structParent, deferOverlay, hasFlowRemainder: remainder.length + continuation.length > 0,
      });
      if (tail !== null) deferOverlay(tail);
    }
    if (remainder.length > 0 || continuation.length > 0)
      continuation.push(...overlays.filter(el => el[pageOverlay] === 'repeat'));
    const tail = [...remainder, ...continuation];
    if (options.pageArea === undefined && isForcedPageBreak(tail[0])) {
      fragmentsBeforeBreak.set(tail, { page, x, top: rectTop, width: w, height: h });
    }
    return { usedHeight: rectTop - top, remainder: tail };
  };

  let completedlayout = 0;
  for (let i = 0; i < elements.length; i++) {
    let stopped: PlaceElementsResult | undefined;
    operationUnit: {
    const el = elements[i];
    if (isForcedPageBreak(el)) {
      // Keep the boundary in the remainder so a trailing empty break still
      // asks for a fresh rect and consecutive breaks can leave a blank one.
      if (started || startedAtBreak || options.stopAtLeadingPageBreak) {
        const remainder = elements.slice(i);
        remainder[0] = forcedPageBreak;
        stopped = stop(remainder);
      } else if (el === leadingFloatPageBreak) break operationUnit;
      startedAtBreak = true;
      break operationUnit;
    }
    floats = pruneFloats(floats, top);
    const clearTop = el.clear === undefined ? undefined : clearTo(floats, el.clear);
    if (clearTop !== undefined && !el.clearAfterSpacing) {
      top = clearTop;
      floats = pruneFloats(floats, top);
    }
    // A retry in a wider float channel has already applied the leading gap.
    const leadingFloat = htmlLeadingFloatPlacement.get(el);
    const sharedBreakMargin = startedAtBreak && !started ? leadingFloat?.breakMargin : undefined;
    const forcedMargin = startedAtBreak && !inFlowStarted ? sharedBreakMargin ?? htmlPageBreakMargins.get(el) : undefined;
    const fl = el.float;
    const spaceBefore = sharedFloatStart && !inFlowStarted && fl === undefined ? 0 : el.spaceBefore ?? 0;
    const gap: number = skipFloatRetryGap ? 0 : forcedMargin ?? (started ? pendingAfter + ps + spaceBefore : startMargin?.margin ?? 0);
    skipFloatRetryGap = false;
    const retry = innerClearanceRetry;
    innerClearanceRetry = undefined;
    const naturalTop = retry?.top ?? top - gap;
    const elTop = clearTop !== undefined && el.clearAfterSpacing ? Math.min(naturalTop, clearTop) : naturalTop;
    if (elTop < naturalTop) {
      top = elTop;
      floats = pruneFloats(floats, top);
    }

    // A float: paint it at the channel edge and record its band. It never
    // advances the pen past itself, exactly as in Render.
    if (fl !== undefined) {
      const fh = fl.content.measure();
      const floatTop = elTop - (leadingFloat?.topInset ?? 0);
      const fTop = resolveFloatTop(
        floats, fl.side, fl.content.width, fl.content.spacing, floatTop, w);
      const floatMargin = sharedBreakMargin !== undefined || (!started && !startedAtBreak && startMargin !== undefined)
        ? el.spaceBefore ?? 0 : 0;
      const paintTop = fTop - floatMargin;
      if (paintTop - fh >= y - 1e-9) {
        const fx = fl.side === 'left' ? x : x + w - fl.content.width;
        fl.content.paintAt(page, fx, paintTop, options.structParent, { pageArea, deferOverlay });
        floats.push({
          side: fl.side, band: fl.content.width + fl.content.spacing, bottom: paintTop - fh,
        });
        if (fTop === floatTop) top = elTop;
        if (!started && !startedAtBreak && startMargin?.sharedWithFloats) sharedFloatStart = true;
        started = true;
        pendingAfter = 0;
        break operationUnit;
      }
      // Will not fit this rect: fall through and place it in flow. The marker
      // rides on a FlowElement, so that costs nothing.
      fl.content.onDegraded?.();
    }

    // Narrow the region by the floats in force. Like Render, CSS text can
    // cross the float bottom while its full line still fits in the rect.
    const inside = el.innerClearances && resolveInnerClearance(floats, el.innerClearances, elTop, retry?.limit);
    const usesFloatArea = el.usesFloatArea === true;
    const channelTop = inside?.top ?? (usesFloatArea || el.floatIndependent || el.wrapThroughFloat || el.clearAfterSpacing ? elTop : top);
    const insets = insetsAt(floats, channelTop);
    const { left: insetL, right: insetR } = insets;
    const besideFloat = insetL > 0 || insetR > 0;
    const floatInsets = usesFloatArea ? undefined : insets;
    const reflowAtBoundary = besideFloat && !el.floatIndependent && !usesFloatArea;
    const boundary = besideFloat ? nextBoundary(floats, channelTop)! : 0;
    const floatLineStartLimit = reflowAtBoundary && el.wrapThroughFloat ? elTop - boundary : undefined;
    const elemX = x + (floatInsets?.left ?? 0);
    const elemWidth = w - (floatInsets?.left ?? 0) - (floatInsets?.right ?? 0);
    const availHeight = reflowAtBoundary && floatLineStartLimit === undefined ? elTop - boundary : elTop - y;
    // A left and a right band can swallow the rect between them: drop the pen
    // to where it reopens. Render skips to the next column here; a rect has
    // none, so the pen simply moves down.
    if (elemWidth <= 0) {
      if (boundary <= y) { stopped = stop(elements.slice(i)); break operationUnit; }
      if (inside !== undefined) innerClearanceRetry = { top: elTop, limit: boundary };
      else {
        top = boundary;
        skipFloatRetryGap = el.floatIndependent === true || el.wrapThroughFloat === true;
      }
      i--;
      break operationUnit;
    }
    if (availHeight <= 0) {
      // Beside a float with no room left in the band: resume below it.
      if (besideFloat && !usesFloatArea && boundary > y) { top = boundary; i--; break operationUnit; }
      stopped = stop(elements.slice(i)); break operationUnit;
    }

    const res = el.place({
      doc, page, x: elemX, top: elTop, width: elemWidth, availHeight,
      pageArea, fragmentX, deferOverlay,
      fragmentHeight: options.fragmentHeight === null ? undefined : options.fragmentHeight ?? h,
      fragmentOverflow: options.fragmentOverflow && !started && !besideFloat,
      paragraphSpacing: ps, structParent: options.structParent, besideFloat, floatInsets, floatLineStartLimit,
      floatArea: usesFloatArea && floats.length > 0 ? { x, width: w, floats } : undefined,
      clearanceGaps: inside?.gaps,
      leadingFloats: started && !inFlowStarted && !startedAtBreak,
    });

    if (res.drew) {
      top = elTop - res.usedHeight;
      started = true;
      inFlowStarted = true;
    }
    if (res.breakAfter && res.remainder !== null) {
      if (started || startedAtBreak || options.stopAtLeadingPageBreak) {
        stopped = stop([forcedPageBreak, res.remainder, ...elements.slice(i + 1)]);
      } else {
        elements = [...elements.slice(0, i), res.remainder, ...elements.slice(i + 1)];
        startedAtBreak = true;
        i--;
      }
      break operationUnit;
    }
    if (res.drew) {
      if (res.remainder) {
        // Beside a float, the remainder resumes at full width below the band
        // rather than ending the rect.
        if (reflowAtBoundary && boundary > y) {
          elements = [...elements.slice(0, i), res.remainder, ...elements.slice(i + 1)];
          top = floatLineStartLimit === undefined ? boundary : Math.min(top, boundary);
          skipFloatRetryGap = el.wrapThroughFloat === true;
          i--;
          break operationUnit;
        }
        stopped = stop([res.remainder, ...elements.slice(i + 1)]); break operationUnit;
      }
      pendingAfter = el.spaceAfter ?? 0;
      break operationUnit;
    }
    // Nothing painted: a null remainder means the element was empty (discard);
    // anything else means it did not fit what is left, and the rect is done.
    if (res.remainder === null) {
      if (el.clearanceOnly) {
        if (elTop < naturalTop) pendingAfter = 0;
        else pendingAfter += el.spaceBefore ?? 0;
      }
      break operationUnit;
    }
    if (besideFloat && !usesFloatArea && boundary > y) {
      if (inside !== undefined) innerClearanceRetry = { top: elTop, limit: boundary };
      else {
        top = boundary;
        skipFloatRetryGap = el.floatIndependent === true || el.wrapThroughFloat === true;
      }
      i--;
      break operationUnit;
    }
    // Nothing has been placed into this rect yet, so this element cannot be
    // deferred to anywhere: it is the rect-level twin of Render's empty column
    // (zch2.16). Offer the shrink, accepting it only when the replacement
    // actually fits, which is what makes this terminate.
    if (!started && el.shrinkToFit !== undefined && options.canShrink?.(el, elemWidth) !== false) {
      const shrunk = el.shrinkToFit(elemWidth, availHeight);
      if (shrunk !== undefined
        && shrunk.measure?.({ width: elemWidth, availHeight })?.fits === true) {
        el.onCompromise?.('scaled');
        elements = [...elements.slice(0, i), shrunk, ...elements.slice(i + 1)];
        i--;
        break operationUnit;
      }
    }
    // It cannot be scaled, and unlike Render this caller gave us a RECT and
    // meant it — `remainder` is a real answer, so nothing is drawn outside it.
    stopped = stop(elements.slice(i));

    }
    yield context.progress('layout', ++completedlayout, undefined, page.Number);
    if (stopped !== undefined) return stopped;
  }
  return stop([]);
}

/** Height `elements` would occupy at `width` with unlimited room, including the
 *  gaps between them. Shares the gap arithmetic with {@link placeElements} —
 *  `spaceAfter + paragraphSpacing + spaceBefore`, dropped above the first — so
 *  the two cannot disagree about the same list. Draws nothing.
 *
 *  An empty element is skipped so an unencodable paragraph leaves no gap.
 *  A zero-height slice with content participates in the spacing rule. */
export function measureElements(
  elements: FlowElement[], width: number, paragraphSpacing = 0,
  onMeasure?: (element: FlowElement, top: number) => void,
): number {
  let total = 0;
  let started = false;
  let pendingAfter = 0;
  for (const el of elements) {
    const m = el.measure?.({ width, availHeight: Infinity });
    if (m === undefined || (m.usedHeight <= 0 && !m.hasZeroHeightContent)) continue;
    const gap = started ? pendingAfter + paragraphSpacing + (el.spaceBefore ?? 0) : 0;
    onMeasure?.(el, total + gap);
    total += gap + m.usedHeight;
    started = true;
    pendingAfter = el.spaceAfter ?? 0;
  }
  return total;
}

/** Baselines of the first and last participating elements, from the stack top. */
export function measureElementBaselines(elements: FlowElement[], width: number): BaselineOffsets | undefined {
  let first: number | undefined, last: number | undefined;
  measureElements(elements, width, 0, (el, top) => {
    const offsets = el.baselines?.(width);
    if (offsets === undefined) return;
    first ??= top + offsets[0];
    last = top + offsets[1];
  });
  return first === undefined || last === undefined ? undefined : [first, last];
}
