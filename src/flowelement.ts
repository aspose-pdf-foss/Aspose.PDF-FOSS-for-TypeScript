/** The Flow element protocol, and the argument validators every element shares.
 *
 *  Its own module so that flowblock.ts can implement the protocol without
 *  importing flow.ts, which imports flowblock.ts back for the builders. This
 *  file imports nothing from either — the same split fieldstyle.ts and
 *  bordersides.ts already make. */

import type { Document } from './document.js';
import type { Page } from './page.js';
import type { StructElement } from './struct.js';
import type { ClearSide, FloatArea, InnerClearance } from './floatstack.js';
import type { NoteRef } from './flownotes.js';

/** What {@link FlowElement.measure} reports. */
export interface MeasureResult {
  usedHeight: number;
  fits: boolean;
  /** The measured slice places content while consuming zero height. @internal */
  hasZeroHeightContent?: true;
  /** The element requests a page break before it consumes any height. @internal */
  startsWithPageBreak?: boolean;
  /** The measured slice ends at a forced page break. @internal */
  breakAfter?: boolean;
  /** Note references in the content that would be kept. Absent means none. */
  notes?: readonly NoteRef[];
}

/** First and last text baselines down from an unfragmented element's top. */
export type BaselineOffsets = readonly [first: number, last: number];

/** Which side's floats an element must clear before it places. */
export type FlowClear = ClearSide;

/** @internal Page-anchored elements are painted outside the in-flow queue. */
export const pageOverlay = Symbol('pageOverlay');

/** @internal A boundary before an in-flow CSS box, including an empty box. */
export const forcedPageBreak = Object.freeze({
  place: () => ({ usedHeight: 0, remainder: null, drew: false }),
} satisfies FlowElement);

/** @internal A literal break authored on a block, with its source preserved. */
export const authoredPageBreak = Object.freeze({ ...forcedPageBreak });

/** @internal An authored break propagated ahead of its container's leading floats. */
export const leadingFloatPageBreak = Object.freeze({ ...forcedPageBreak });

/** @internal Each marker participates in the same forced-break layout. */
export function isForcedPageBreak(element: unknown): element is typeof forcedPageBreak {
  return element === forcedPageBreak || element === authoredPageBreak || element === leadingFloatPageBreak;
}

/** @internal CSS top spacing for forced page breaks and initial floats. */
export const htmlPageBreakMargins = new WeakMap<object, number>();

/** @internal The wrapper's top inset and its shared collapsed margin after a forced break. */
export const htmlLeadingFloatPlacement = new WeakMap<object, { topInset?: number; breakMargin?: number }>();

/** @internal Identifies the first HTML element in Flow and the original list
 *  in a caller-owned rectangle. A leading float can spend the collapsed
 *  margin on behalf of the first in-flow block. */
export const htmlStartMargins = new WeakMap<object, { margin: number; sharedWithFloats: boolean }>();

/** @internal Geometry of a usable print fragment. */
export interface FlowFragmentArea {
  x: number;
  top: number;
  width: number;
  height: number;
}

/** @internal The usable print area and the page's zero-based flow index. */
export interface FlowPageArea extends FlowFragmentArea {
  index: number;
  pageAt?(index: number): Page;
  /** Fragment immediately preceding an honored forced break. */
  previous?: FlowFragmentArea & { page: Page };
  /** Column count when Flow owns the physical pages. */
  columns?: number;
  /** Clip a grid line across pages or a flex item across a forced break. */
  clipText?: true | 'forced-break';
  /** Local float rectangle when the caller provides no automatic page routing. */
  local?: boolean;
}

/** Inputs for a non-destructive {@link FlowElement.measure}. @internal */
export interface MeasureContext {
  width: number;
  availHeight: number;
  /** Height available at the start of a fresh column or rect, before any
   *  preceding content or floats. */
  fragmentHeight?: number;
  /** Flow can let an indivisible child overflow a fresh region while keeping
   *  its siblings in flow. A caller-owned rect continues to return remainders. */
  fragmentOverflow?: boolean;
  /** The current channel is narrowed by an active float. */
  besideFloat?: boolean;
  /** Floats are the only content preceding this element at the head of the fragment. */
  leadingFloats?: boolean;
  /** Points excluded at each edge of the current channel. */
  floatInsets?: { left: number; right: number };
  /** Distance from the top of the element to the end of the current float band. */
  floatLineStartLimit?: number;
  /** Space gained inside each HTML frame by clearing its child. */
  clearanceGaps?: ReadonlyMap<object, number>;
  /** The factor an enclosing paragraph indent was squeezed by (`insetScale`),
   *  which the text's first-line indent must scale by too — a hanging line
   *  reaches back by the left room actually GRANTED, not the room stated.
   *  Absent means 1. */
  indentScale?: number;
  /** (v9j3.1) Points the element's text box sits RIGHT of the tab origin — the
   *  sum of the left shifts of the decorators around it that model a
   *  PARAGRAPH indent (`IndentElement`, `ListItemElement`). Absent means 0. */
  tabOrigin?: number;
}

/** Where an element is being placed. `top` is the current column pen (PDF user
 *  space, decreasing downward); `availHeight = top - contentBottom`. @internal */
export interface PlaceContext {
  doc: Document;
  page: Page;
  x: number;
  top: number;
  width: number;
  availHeight: number;
  /** @internal Geometry before margins, floats and nested rects narrow a column. */
  pageArea?: FlowPageArea;
  /** @internal Content box constraining a sticky descendant. */
  containingBlock?: Omit<FlowPageArea, 'index' | 'pageAt'>;
  /** @internal Left edge of the current column or caller-owned rect. */
  fragmentX?: number;
  /** @internal Continue positioned ink in the next page or caller-owned rect. */
  deferOverlay?: (element: FlowElement) => void;
  /** @internal A later rect still has flow content or overlays to place. */
  hasFlowRemainder?: boolean;
  /** See {@link MeasureContext.fragmentHeight}. */
  fragmentHeight?: number;
  /** See {@link MeasureContext.fragmentOverflow}. */
  fragmentOverflow?: boolean;
  /** See {@link MeasureContext.besideFloat}. */
  besideFloat?: boolean;
  /** See {@link MeasureContext.leadingFloats}. */
  leadingFloats?: boolean;
  /** See {@link MeasureContext.floatInsets}. */
  floatInsets?: MeasureContext['floatInsets'];
  /** Active bands available to a nested ordinary block's line placement. */
  floatArea?: FloatArea;
  /** See {@link MeasureContext.floatLineStartLimit}. */
  floatLineStartLimit?: number;
  /** See {@link MeasureContext.clearanceGaps}. */
  clearanceGaps?: MeasureContext['clearanceGaps'];
  /** The gap the engine inserts between two consecutive elements, over and above
   *  their own `spaceAfter`/`spaceBefore`. A decorating element that must paint
   *  across that gap (a quote bar) cannot otherwise know it. Optional: a caller
   *  that inserts no such gap may omit it, and an element must read it as 0. */
  paragraphSpacing?: number;
  /** When the flow is tagged, the grouping element under which this element
   *  appends its `/Hn` or `/P` on first draw. Absent for an untagged flow. */
  structParent?: StructElement;
  /** See {@link MeasureContext.indentScale}. Absent means 1. */
  indentScale?: number;
  /** See {@link MeasureContext.tabOrigin}. Absent means 0. */
  tabOrigin?: number;
}

/** Outcome of {@link FlowElement.place}. @internal */
export interface PlaceResult {
  /** Vertical space consumed in this column. */
  usedHeight: number;
  /** Overflow to continue in the next column/page, or `null` if fully placed
   *  (or discarded). */
  remainder: FlowElement | null;
  /** The continuation starts on the next page, skipping unused columns. */
  breakAfter?: boolean;
  /** Whether anything was painted. */
  drew: boolean;
}

/** Preserve an explicit break's retained margin when decorating its continuation. @internal */
export function wrapPlacementRemainder(result: PlaceResult, wrap: (element: FlowElement) => FlowElement): PlaceResult {
  if (result.remainder === null) return result;
  const remainder = wrap(result.remainder);
  if (result.breakAfter) {
    const margin = htmlPageBreakMargins.get(result.remainder);
    if (margin !== undefined) htmlPageBreakMargins.set(remainder, margin);
  }
  return { ...result, remainder };
}

/** A heading awaiting its number (v9j3.6): its level, and the one way to
 *  give it a label, which `Flow.Render` calls once, before anything is
 *  measured. @internal */
export interface HeadingSlot {
  readonly level: number;
  label(text: string): void;
}

/** A unit of flow content. */
export interface FlowElement {
  /** @internal Placement may register zero-height marks even when measure
   * finds no ink. Wrappers forward this to let the marks reach the page. */
  readonly placeWhenEmpty?: boolean;
  place(ctx: PlaceContext): PlaceResult;
  /** @internal Repeat on every page, follow a remainder, or wait for other continued ink. */
  readonly [pageOverlay]?: 'repeat' | 'continue' | 'after';
  /** @internal Placement can discover a forced page break within this element. */
  readonly mayForcePageBreak?: boolean;
  /** Non-destructive dry-run of {@link place}: predict the vertical space the
   *  element would consume and whether it fully fits, without drawing.
   *
   *  `fits` means NOTHING IS LEFT OVER, and deliberately not "and something
   *  was drawn". An element with nothing to draw — text whose every character
   *  the resolved face cannot encode is the everyday case — reports
   *  `{ usedHeight: 0, fits: true }`, which the engine reads as "discard".
   *  Conflating that with "did not fit here" makes it ask for another column,
   *  and at a column start there is none, so the whole render throws
   *  (zch2.13). A measured slice with `hasZeroHeightContent` can paint or
   *  consume lines at zero height, so placement must still reach it.
   *
   *  `notes` (v9j3.3) lists the note references in the content that would be
   *  KEPT at this budget — what `Flow.Render` reserves column-foot room for
   *  before it places. Absent means none. */
  measure?(ctx: MeasureContext): MeasureResult;
  baselines?(width: number): BaselineOffsets | undefined;
  /** @internal Height of a single text line that can be painted across a page edge. */
  singleLineHeight?(ctx: MeasureContext): number | undefined;
  /** Every note reference this element — and anything it wraps — carries, in
   *  reading order, whatever the budget (v9j3.3). Containers forward their
   *  child's; only text elements originate one. Absent means none. */
  noteRefs?(): NoteRef[];
  /** The heading this element is, or wraps, for a flow's heading numbering
   *  (v9j3.6). Containers forward their child's, as {@link noteRefs} does;
   *  only a heading's text element originates one. Absent means not a heading,
   *  or one built with `numbered: false`. */
  headingSlot?(): HeadingSlot | undefined;
  /** True only for headings — the elements eligible for keep-with-next. */
  readonly keepWithNextEligible?: boolean;
  /** Per-element override of the flow keep-with-next policy; `undefined` inherits
   *  the flow default. Meaningful only when {@link keepWithNextEligible}. */
  readonly keepWithNext?: boolean;
  /** Points to reserve above this element; treated as 0 when absent. */
  readonly spaceBefore?: number;
  /** Points to reserve below this element; treated as 0 when absent. */
  readonly spaceAfter?: number;
  /** Side(s) whose floats this element clears before placing; treated as none
   *  when absent. Continuations never carry it. */
  readonly clear?: FlowClear;
  /** CSS clearance constrains the border edge after resolving the leading gap. */
  readonly clearAfterSpacing?: boolean;
  /** Descendant clearance to resolve inside the element's outer frame. */
  readonly innerClearances?: readonly InnerClearance[];
  /** An empty CSS slice that contributes clearance and spacing. */
  readonly clearanceOnly?: boolean;
  /** Uses one channel width for the whole block, even past the float's end. */
  readonly floatIndependent?: boolean;
  /** CSS inline formatting uses the float channel for lines that start in it. */
  readonly wrapThroughFloat?: boolean;
  /** Receives the full rectangle and uses the active float bands for its contents. */
  readonly usesFloatArea?: boolean;
  /** Float this element instead of placing it in flow. The engine paints
   *  `content` and narrows the channel; `place()` is then reached ONLY on the
   *  degrade path, when the float cannot fit an empty column. */
  readonly float?: { side: 'left' | 'right'; content: FloatContent };
  /** Last resort before the engine gives up: return a replacement that fits
   *  `availHeight` at `width`, or `undefined` when this element cannot be
   *  scaled (`zch2.16`).
   *
   *  Asked ONLY where the alternative is refusing the document — at a column
   *  start, or at the top of an otherwise-empty rect. It must NOT be consulted
   *  during ordinary placement: a tall image near a column FOOT has to move to
   *  the next column, not shrink to the gap it happens to find, or a picture's
   *  size depends on what precedes it. */
  shrinkToFit?(width: number, availHeight: number): FlowElement | undefined;
  /** The engine had to compromise to place this element at all (`zch2.16`):
   *  `'scaled'` when it was shrunk to fit, `'overflow'` when it was drawn past
   *  the column bottom, `'squeezed'` when a decorator around it could not
   *  afford its own indents and scaled them down (`rfba`).
   *
   *  `'squeezed'` is fired by the DECORATOR, from `place()` and never from
   *  `measure()` — the engine measures speculatively, many times per element.
   *  A decorator forwards `onCompromise` to what it wraps, so every level of a
   *  deep nest fires the same callback and the consumer's one-shot turns them
   *  into one record.
   *
   *  NOT readonly, and that is deliberate: `cssflow.ts` assigns it after
   *  construction, because the builders are shared with Markdown and
   *  hand-built flows and must not grow an HTML-shaped option. The engine
   *  fires it on the ORIGINAL element before swapping in a replacement, so a
   *  replacement need not carry it. */
  onCompromise?: (how: Compromise) => void;
}

/** The enclosing page geometry and continuation queue for float ink. @internal */
export type FloatPaintContext = Pick<PlaceContext, 'pageArea' | 'deferOverlay'>;

/** What the flow engine needs of a floated thing: how wide a band it excludes,
 *  how tall it is, and how to paint it.
 *
 *  Invariant: FOUR REQUIRED members, and `FloatingBox` satisfies every one of
 *  them UNEDITED — that is what lets a CSS float join the existing float branch
 *  instead of adding a second one. A required edit to `FloatingBox` means this
 *  seam is wrong. `splitPaint` is the one OPTIONAL member: `FloatingBox`
 *  declines it and keeps its documented refusal to split. */
export interface FloatContent {
  /** Width of the placement rectangle. The excluded band is `width + spacing`. */
  readonly width: number;
  /** Gap between the box and the text beside it. */
  readonly spacing: number;
  /** Height at `width`, non-destructively. */
  measure(): number;
  /** Draw at `x` with its TOP edge at `topY`; returns the height drawn. */
  paintAt(page: Page, x: number, topY: number, structParent?: StructElement, context?: FloatPaintContext): number;
  /** Lay out in flow rather than throwing when it cannot fit an EMPTY column.
   *  Only a CSS float sets it: this epic's rule is degrade-and-report, while
   *  `FloatingBox`'s documented contract is to throw. */
  readonly degradeOnOverflow?: boolean;
  /** Paint into a height budget and hand back what did not fit (`zch2.15`).
   *
   *  Only `elementFloat` implements it. `FloatingBox` declines it and never
   *  splits: its border and background have no defined way to continue across
   *  a column, so a split box reads as a fault.
   *
   *  `height` is what was ACTUALLY painted, which after a split differs from
   *  `measure()` — the engine takes the excluded band from it for that reason.
   *  A `height` of 0 means nothing was painted and the call had no effect,
   *  which is what lets the engine fall through to the degrade path. `tail` is
   *  a `FlowElement` already carrying the float marker, ready to enqueue. */
  splitPaint?(
    page: Page, x: number, topY: number, maxHeight: number,
    side: 'left' | 'right', structParent?: StructElement, context?: FloatPaintContext,
  ): { height: number; tail?: FlowElement };
  /** Called when the engine gives up on floating this and places it in flow
   *  instead (`zch2.16`). Only a degradable float can reach a degrade, and only
   *  a CSS float is degradable, so it never fires for a hand-built flow. */
  readonly onDegraded?: () => void;
}

/** Validate an optional non-negative finite number, defaulting when absent.
 *  @internal */
export function nonNegative(v: number | undefined, dflt: number, name: string): number {
  const n = v ?? dflt;
  if (!Number.isFinite(n) || n < 0)
    throw new TypeError(`${name} must be a non-negative finite number`);
  return n;
}

/** Validate an optional `clear` option. @internal */
export function normalizeClear(v: FlowClear | undefined): FlowClear | undefined {
  if (v === undefined) return undefined;
  if (v !== 'left' && v !== 'right' && v !== 'both')
    throw new TypeError("clear must be 'left', 'right', or 'both'");
  return v;
}

/** Validate the two spacing options every block-level element accepts. @internal */
export function normalizeSpacing(
  o: { spaceBefore?: number; spaceAfter?: number },
): { spaceBefore: number; spaceAfter: number } {
  return {
    spaceBefore: nonNegative(o.spaceBefore, 0, 'spaceBefore'),
    spaceAfter: nonNegative(o.spaceAfter, 0, 'spaceAfter'),
  };
}

/** How the engine compromised to place an element — see
 *  {@link FlowElement.onCompromise}. */
export type Compromise = 'scaled' | 'overflow' | 'squeezed';

/** The narrowest content column a decorator may leave behind (points).
 *
 *  About one em of body text at the 11pt default: narrower than this and a
 *  column cannot carry a glyph, so there is nothing to be gained by indenting
 *  further. See {@link insetScale}. */
export const MIN_CONTENT_WIDTH = 12;

/** How much of a `total` horizontal inset a `width` can afford, as a factor to
 *  scale every horizontal component by: 1 when there is room, 0 when there is
 *  none (`e1bp`).
 *
 *  **Invariant, and it is the whole of the fix:** a decorator NEVER narrows a
 *  positive width to less than {@link MIN_CONTENT_WIDTH}, and never shifts its
 *  content right without narrowing it by the same amount. Every indent in the
 *  flow layer — a quote, a list item, a list item's further blocks, a code
 *  block's padding, a CSS box's margins and insets — used to subtract with no
 *  floor, and deep nesting then drove the width to zero. That failed TWO ways
 *  from one cause: Markdown threw `rect width and height must be positive`
 *  from inside `stamp.ts` (quote depth 26, list depth 49 on a default A4
 *  flow), and HTML, whose `BoxElement` reads a non-positive width as "nothing
 *  to draw", rendered a BLANK PAGE from depth 8 and said nothing.
 *
 *  **Invariant:** every horizontal component scales by the SAME factor, which
 *  is why this answers with a factor rather than a width. Clamp the width
 *  alone and the content keeps sliding right — off the column, and for a CSS
 *  box off the page — which is the browser's answer (a content box clamps at
 *  zero and its text overflows) and the wrong one here, where ink outside the
 *  region is ink nobody sees. `zch2.16` settled the same question in the
 *  vertical direction: content that cannot fit renders rather than refusing
 *  the document.
 *
 *  Note the scope of that, since the obvious reading overstates it: what stays
 *  inside the column is the BOX. A word wider than the floor still draws past
 *  its right edge, exactly as an over-wide word does in any column — a floored
 *  box only makes it likelier.
 *
 *  Note what the caller is owed: with `width > 0` the result leaves
 *  `width - total * k >= min(width, MIN_CONTENT_WIDTH) > 0`, so a chain of
 *  decorators converges on a narrow column instead of reaching zero. At or
 *  below the floor the factor is 0 — an already-narrow box is never made
 *  narrower, which is what makes that bound hold at every depth rather than
 *  only at the first.
 *
 *  Note, measured, and it covers NOTHING: the first line is a REDUNDANT
 *  DEFENCE and provably cannot be otherwise. `room` is non-negative, so any
 *  `total <= 0` — a zero inset, or the negative margin CSS allows — already
 *  satisfies `total <= room` and takes the same branch, and the division is
 *  never reached with a zero divisor. It stays as the honest spelling of "no
 *  inset, no scaling"; do not cite the suite as covering it. @internal */
export function insetScale(width: number, total: number): number {
  if (!(total > 0)) return 1;
  const room = Math.max(0, width - MIN_CONTENT_WIDTH);
  return total <= room ? 1 : room / total;
}
