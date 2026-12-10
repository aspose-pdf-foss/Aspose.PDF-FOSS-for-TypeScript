/** Max-content and min-content widths of a piece of text (zch2.10).
 *
 *  Invariant: a pure leaf. Extracted from tableauthor.ts because a CSS float's
 *  shrink-to-fit asks the same question a table column's auto-fit does, and two
 *  copies is two answers to "how wide does this content want to be".
 *
 *  Invariant: LINES rather than the whole string. A hard break means measuring
 *  across one would demand a box wide enough for every line at once.
 *
 *  Invariant: words are found on the CONCATENATED run text, because a word may
 *  span a run boundary (`**bold**text` is one word), while each piece is measured
 *  at its own run's font. HTML measures its minimum with layoutRuns so a cell's
 *  intrinsic width follows the same soft break policy as its painted text.
 *
 *  Shaping settings and non-recording drivers come from textshape.ts, shared
 *  with table row measurement and rich-text painting. */

import type { AuthoringFont } from './stamp.js';
import { isTextRunList, runSoftWrap, type TextRun, type WrappingTextRun } from './textdecor.js';
import { minimumContentWidth, weaveByBeforeRun, type FontDriver, type LayoutRun,
  type SoftWrapPolicy, type TextLayoutRun } from './layout.js';
import { shapeOptionsFor, textDriver } from './textshape.js';

/** A driver that measures like the real font but records no glyph usage —
 *  `encode` returns empty bytes, which measurement ignores. Keeps measuring
 *  side-effect-free for embedded fonts. */
function measuringDriverFor(font: AuthoringFont, run: TextRun = { text: '' }): FontDriver {
  return textDriver(font, shapeOptionsFor(font, run), true);
}

/** Width of the concatenated pieces' [from, to) slice, measured piece by piece
 *  so each keeps its own font. Summing per piece agrees exactly with measuring
 *  the whole string for the WinAnsi and Identity-H drivers — a string's width
 *  is the sum of its glyph advances — which is the rule layoutRuns uses. */
function sliceWidth(pieces: TextLayoutRun[], from: number, to: number): number {
  let w = 0;
  let at = 0;
  for (const p of pieces) {
    const s = Math.max(from, at);
    const e = Math.min(to, at + p.text.length);
    if (e > s) w += p.driver.measure(p.text.slice(s - at, e - at), p.fontSize);
    at += p.text.length;
  }
  return w;
}

interface IntrinsicAtomic {
  beforeRun: number;
  width: number;
  minWidth?: number;
  softWrap?: SoftWrapPolicy;
}

/**
 * The widest single LINE (max-content) and widest single WORD (min-content) of
 * `text`, in points. A run's own `font`/`fontSize` win over the block's.
 *
 * `atomics` are inline boxes such as images or flex containers. Max-content
 * adds every atomic's width, which is exact when everything fits on one line.
 * HTML min-content places the atomic's minimum width in reading order and
 * includes it with any text that shares its unbreakable segment.
 */
export function textExtents(
  text: string | TextRun[], font: AuthoringFont, fontSize: number,
  atomics?: readonly IntrinsicAtomic[],
): { longestLine: number; longestWord: number } {
  const pieces: TextLayoutRun[] = isTextRunList(text)
    ? text.map((r) => ({
      text: r.text,
      driver: measuringDriverFor(r.font ?? font, r),
      fontSize: r.fontSize ?? fontSize,
      softWrap: (r as WrappingTextRun)[runSoftWrap],
    }))
    : [{ text, driver: measuringDriverFor(font), fontSize }];
  const all = pieces.map((p) => p.text).join('');
  const cssWrap = pieces.some(p => p.softWrap !== undefined) || atomics?.some(a => a.softWrap !== undefined);
  let longestLine = 0;
  let longestWord = 0;
  let lineStart = 0;
  let wordStart = 0;
  for (let i = 0; i <= all.length; i++) {
    const ch = i < all.length ? all[i] : '\n';
    if (ch !== '\n' && (cssWrap || ch !== ' ')) continue;
    if (!cssWrap && i > wordStart) longestWord = Math.max(longestWord, sliceWidth(pieces, wordStart, i));
    wordStart = i + 1;
    if (ch === '\n') {
      longestLine = Math.max(longestLine, sliceWidth(pieces, lineStart, i));
      lineStart = i + 1;
    }
  }
  if (cssWrap) {
    // The baseline keeps each box at its supplied intrinsic width.
    const runs = weaveByBeforeRun<LayoutRun, IntrinsicAtomic>(pieces, atomics, a => ({
      softWrap: a.softWrap,
      atomic: { width: a.minWidth ?? a.width, height: 0, baseline: 0, align: 'baseline' },
    }));
    longestWord = minimumContentWidth(runs, fontSize);
  }
  if (atomics !== undefined && atomics.length > 0) {
    for (const a of atomics) {
      longestLine += a.width;
      if (!cssWrap) longestWord = Math.max(longestWord, a.minWidth ?? a.width);
    }
  }
  return { longestLine, longestWord };
}
