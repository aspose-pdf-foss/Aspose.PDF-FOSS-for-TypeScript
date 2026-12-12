/** Margin collapsing, CSS 2.1 §8.3.1.
 *
 *  Invariant: a PURE LEAF over cssbox.js and cssresolve.js — types and
 *  arithmetic. No Document, no PDF object module, no `node:` import. Its own
 *  module rather than a section of cssresolve.ts because this is the geometry
 *  that is silently wrong when reversed, and it should be testable from
 *  numbers rather than from a built file — floatstack.ts's split.
 *
 *  Invariant: the combining rule is NOT `max`. Adjoining margins combine as
 *  the largest POSITIVE plus the most NEGATIVE, so 40px against -10px is 30px.
 *  A document with no negative margins cannot tell the two readings apart,
 *  which is why the fixture for it uses one.
 *
 *  Invariant: floats and cleared boxes do not collapse. Neither does the root.
 *  A non-collapsing box contributes its OWN top margin as its gap and
 *  combines with nothing on either side.
 *
 *  Sibling gaps treat `clear` as a break in margin collapse. At the print
 *  start, also collect the hypothetical margin with `clear: none`. The
 *  HTML lowerer uses the leading float sides to choose the starting margin,
 *  and Flow resolves clearance from the placed floats' bottom edges.
 *
 *  Note for zch2.4, and it is the whole point of returning GAPS: flow.ts adds
 *  `spaceAfter + paragraphSpacing + spaceBefore` between consecutive elements
 *  rather than collapsing. Set `paragraphSpacing: 0`, put the entire gap in
 *  the following element's `spaceBefore`, and zero every `spaceAfter` — and
 *  Flow's additive rule then reproduces the collapsed result exactly, with no
 *  change to Flow. */

import type { BoxNode } from './cssbox.js';
import type { ResolvedBox } from './cssresolve.js';
import { resolveBoxes } from './cssresolve.js';

/** Combine two adjoining margins. The largest positive plus the most
 *  negative — `Math.max` is wrong the moment a negative margin appears. */
export function combineMargins(a: number, b: number): number {
  return Math.max(a, b, 0) + Math.min(a, b, 0);
}

/** Does a box's own top edge let a child's margin through? */
function openTop(r: ResolvedBox): boolean {
  return r.insetTop === 0;
}

/** Does its bottom edge? A stated height gives the box a bottom edge of its
 *  own for the margin to stop at. */
function openBottom(r: ResolvedBox): boolean {
  return r.insetBottom === 0 && r.minHeight === 0;
}

/** Does this box participate in collapsing at all? */
function collapses(r: ResolvedBox): boolean {
  return r.box.float === 'none' && r.box.clear === 'none';
}

function independentDisplay(display: BoxNode['style']['display']): boolean {
  return display === 'flex' || display === 'inline-flex'
    || display === 'grid' || display === 'inline-grid';
}

/** A box's in-flow block children, resolved against its own content width —
 *  which is exactly what a child's containing block is. */
function childrenOf(r: ResolvedBox): ResolvedBox[] {
  if (r.box.kind === 'table' || independentDisplay(r.box.style.display)) return [];
  const c = r.box.content;
  if (c.kind !== 'blocks') return [];
  return resolveBoxes(c.children, r.contentWidth);
}

/** Is the box wholly empty — no content, no insets, no height — so that rule
 *  4 collapses its own two margins together?
 *
 *  Exported because such a box occupies NO vertical space, so a consumer
 *  comparing positions has to know that its own gap is not where the space
 *  went — see test/cssbox-suite.test.ts. */
export function isEmptyBlock(r: ResolvedBox): boolean {
  return isEmpty(r);
}

function isEmpty(r: ResolvedBox): boolean {
  if (r.insetTop !== 0 || r.insetBottom !== 0 || r.minHeight !== 0) return false;
  if (r.box.kind === 'table') return false;
  const { display, gridTemplateRows, gridTemplateAreas, minHeight } = r.box.style;
  if ((display === 'grid' || display === 'inline-grid')
    && (gridTemplateRows.tracks.length > 0 || gridTemplateAreas.rows > 0 || minHeight !== 'auto')) return false;
  const c = r.box.content;
  if (c.kind === 'inline') return c.runs.length === 0 && c.atomics.every(a => a.kind === 'fragment-anchor');
  return c.children.length === 0;
}

/** The last in-flow child, without the copy `[...kids].reverse()` makes. */
function lastCollapsing(kids: ResolvedBox[]): ResolvedBox | undefined {
  for (let i = kids.length - 1; i >= 0; i -= 1) {
    if (collapses(kids[i])) return kids[i];
  }
  return undefined;
}

/** The margin escaping a box's TOP edge, after rules 2 and 4 have run down
 *  its first-child chain.
 *
 *  Its own function rather than half of `outerMargins` because the two edges
 *  descend SEPARATE chains — rule 2 reaches only first children and rule 3
 *  only last ones — and computing both at every level costs 2^depth.
 *  Measured before `bjov` split them: a 20-deep chain of divs took 2.6 s to
 *  build and a 25-deep one 39 s, on ordinary generated markup. Each half now
 *  walks one chain, so a box's escaped margins cost O(depth) rather than
 *  O(2^depth) — and in a SINGLE-CHILD chain, where the first and last child
 *  are the same box, the old code made two calls per level for one answer. */
function escapedTop(r: ResolvedBox): number {
  if (!collapses(r)) return r.marginTop;
  // Rule 4: a wholly empty block's own margins collapse together, and the
  // result escapes both edges as one margin.
  if (isEmpty(r)) return combineMargins(r.marginTop, r.marginBottom);
  // A closed top edge stops the child's margin, so its subtree is never
  // resolved — which is what makes the guard cheaper here than at the join.
  if (!openTop(r)) return r.marginTop;
  // Rule 2: the first in-flow child's top margin joins ours.
  return combineMargins(r.marginTop, adjoiningChildTopMargin(r));
}

/** The margin contributed by the first in-flow child at an open top edge. */
export function adjoiningChildTopMargin(r: ResolvedBox): number {
  const first = childrenOf(r).find(collapses);
  return first === undefined ? 0 : escapedTop(first);
}

/** The margin escaping a box's BOTTOM edge, after rules 3 and 4 have run down
 *  its last-child chain. The mirror of `escapedTop`; see its note. */
function escapedBottom(r: ResolvedBox): number {
  if (!collapses(r)) return r.marginBottom;
  if (isEmpty(r)) return combineMargins(r.marginTop, r.marginBottom);
  // A stated height gives the box a bottom edge of its own to stop at.
  if (!openBottom(r)) return r.marginBottom;
  // Rule 3: the last in-flow child's bottom margin joins ours.
  const last = lastCollapsing(childrenOf(r));
  return last === undefined ? r.marginBottom : combineMargins(r.marginBottom, escapedBottom(last));
}

/** The margins that escape a box's top and bottom edges, after rules 2, 3 and
 *  4 have run over its own subtree. */
export function outerMargins(r: ResolvedBox): { top: number; bottom: number } {
  return { top: escapedTop(r), bottom: escapedBottom(r) };
}

export interface PrintStartMargins {
  margin: number;
  /** Shared start assuming the first in-flow block needs no clearance. */
  withLeadingFloats?: {
    margin: number;
    needsFloatChannel: boolean;
    clearance?: { side: Exclude<BoxNode['clear'], 'none'>; margin: number };
  };
}

/** Collect the margins that collapse to the top of the initial print area.
 *  A nonzero author margin makes the collapsed result relevant to placement. */
function printStartMargins(root: ResolvedBox): PrintStartMargins {
  let positive = 0, negative = 0, authored = false;
  let beforeFloats: number | undefined;
  let shared: PrintStartMargins['withLeadingFloats'];
  const value = () => authored ? positive + negative : 0;
  const add = (value: number, fromAuthor: boolean | undefined): void => {
    positive = Math.max(positive, value);
    negative = Math.min(negative, value);
    if (value !== 0 && fromAuthor) authored = true;
  };
  const collect = (box: ResolvedBox): boolean => {
    const followsFloat = beforeFloats !== undefined;
    const { style, clear } = box.box;
    const adjoiningMargin = value();
    add(box.marginTop, style.marginTopAuthored);
    if (collapses(box)) {
      if (isEmpty(box)) {
        add(box.marginBottom, style.marginBottomAuthored);
        return true;
      }
      if (openTop(box)) {
        const children = childrenOf(box);
        let onlyFloats = children.length > 0;
        for (const child of children) {
          if (child.box.float !== 'none') {
            beforeFloats ??= value();
            continue;
          }
          onlyFloats = false;
          if ((beforeFloats === undefined && child.box.clear !== 'none') || !collect(child)) break;
        }
        // Floats leave an ordinary wrapper with no in-flow height.
        if (onlyFloats && openBottom(box)) {
          add(box.marginBottom, style.marginBottomAuthored);
          return true;
        }
      }
    }
    if (followsFloat) {
      shared ??= {
        margin: value(),
        needsFloatChannel: box.box.kind === 'table' || independentDisplay(style.display),
        clearance: clear === 'none' ? undefined : { side: clear, margin: adjoiningMargin },
      };
    }
    return false;
  };
  collect(root);
  return {
    margin: beforeFloats ?? value(),
    withLeadingFloats: authored ? shared : undefined,
  };
}

/** A first in-flow child's page break can start the enclosing block. */
export function breaksBefore(box: BoxNode, stopAtClear = false): boolean {
  if (box.float !== 'none' || (stopAtClear && box.clear !== 'none')) return false;
  if (box.el !== null && box.style.breakBefore === 'page') return true;
  if (box.kind === 'table' || box.content.kind !== 'blocks') return false;
  const { display } = box.style;
  if (display === 'flex' || display === 'inline-flex' || display === 'grid' || display === 'inline-grid')
    return false;
  const first = box.content.children.find(child => child.float === 'none');
  return first !== undefined && breaksBefore(first, stopAtClear);
}

/** The gap BEFORE each box in a sibling list, after collapsing. The first
 *  entry is always 0: a first child's top margin escapes its parent under
 *  rule 2 and is not a gap between siblings, so counting it here would double
 *  the space above it. A caller with a closed bottom edge can also retain
 *  the final collapsed margin as the last entry. */
export function collapseMargins(
  resolved: ResolvedBox[], ignorePageBreaks = false, retainTrailing = false,
  onPrintStart?: (margins: PrintStartMargins) => void,
): number[] {
  const out: number[] = [];
  /** The run of adjoining margins accumulated so far and not yet emitted, or
   *  null when the previous box ended one (or there was no previous box). */
  let pending: number | null = null;

  for (const r of resolved) {
    // At the print root the first gap is passed separately. Reuse its
    // leading-edge walk since the first sibling gap does not use it.
    const printStart = out.length === 0 && onPrintStart !== undefined ? printStartMargins(r) : undefined;
    const top = printStart?.margin ?? escapedTop(r);
    const bottom = escapedBottom(r);
    if (printStart !== undefined) onPrintStart?.(printStart);
    // At a forced break, only the margins on the new page survive.
    if (!ignorePageBreaks && breaksBefore(r.box)) pending = null;

    if (!collapses(r)) {
      // A box that does not collapse contributes its OWN top margin and
      // combines with nothing: a float is out of flow, so the preceding
      // sibling's bottom margin and the float's top margin are independent.
      out.push(out.length === 0 ? 0 : top);
      pending = null;
      continue;
    }

    const before = out.length === 0
      ? 0
      : pending === null ? top : combineMargins(pending, top);

    // An EMPTY block occupies NO vertical space, so its top and bottom
    // margins are still adjoining each other AND everything on either side:
    // the run continues THROUGH it rather than restarting after it. Emitting
    // `before` here and again after would spend one collapsed margin twice —
    // measured against Chrome, 60px where 30px is right.
    if (isEmpty(r)) {
      out.push(0);
      pending = combineMargins(before, bottom);
      continue;
    }

    out.push(before);
    pending = bottom;
  }
  if (retainTrailing) out.push(pending ?? 0);
  return out;
}
