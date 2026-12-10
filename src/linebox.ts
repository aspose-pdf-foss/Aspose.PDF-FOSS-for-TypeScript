/** Where a line's baseline sits and how tall its band is.
 *
 *  Invariant: it imports NOTHING and knows no font. Every rule here is
 *  testable from plain numbers with no PDF built — the split floatstack.ts,
 *  booklet.ts, tablespan.ts and docinfer.ts each already make, and for the
 *  same reason: this is geometry that is silently wrong when reversed.
 *
 *  Invariant: it never throws.
 *
 *  Invariant: callers without CSS font extents retain the original arithmetic.
 *  With no atomics, ascent is the largest font size and height is
 *  `max(leading, ascent * leading / blockFontSize)`. The byte-identity tests
 *  depend on this remaining exact. */

/** One thing occupying a line: a text piece, or a box.
 *
 *  `ascent` is the ABOVE-BASELINE extent. For a text piece it is the font
 *  size — the conservative convention layout.ts already used, which includes
 *  descender room. For a baseline-aligned box it is the whole height, because
 *  its bottom edge sits on the baseline. For a top- or bottom-aligned box it
 *  is 0: those align to the BAND and do not move the baseline. */
export interface LineItem {
  ascent: number;
  height: number;
  align: 'baseline' | 'top' | 'bottom';
  cssBox?: boolean;
  inkAscent?: number;
  inkDescent?: number;
  /** Baseline offset from the middle of a text run's explicit CSS line height. */
  baselineOffset?: number;
}

/** A CSS font's normal line extents and its unrounded descent. */
export interface LineFontMetrics {
  ascent: number;
  descent: number;
  inkDescent?: number;
}

interface LineGeometry { ascent: number; height: number; inkAscent?: number }

function fontLineBox(items: LineItem[], strut: LineFontMetrics): LineGeometry {
  let ascent = strut.ascent;
  let descent = strut.descent;
  let inkAscent = 0;
  let inkDescent = strut.inkDescent ?? descent;
  let banded = 0;
  for (const item of items) {
    if (item.align === 'baseline') {
      const depth = item.height - item.ascent;
      ascent = Math.max(ascent, item.ascent);
      descent = Math.max(descent, depth);
      inkAscent = Math.max(inkAscent, item.inkAscent ?? item.ascent);
      inkDescent = Math.max(inkDescent, item.inkDescent ?? depth);
    } else {
      banded = Math.max(banded, item.height);
    }
  }
  const height = Math.max(ascent + descent, banded, inkDescent);
  return { ascent: Math.min(ascent, height - inkDescent), height, inkAscent };
}

export function lineBox(
  items: LineItem[], leading: number, blockFontSize: number, strut?: LineFontMetrics | number,
): LineGeometry {
  if (typeof strut === 'object') return fontLineBox(items, strut);
  let ascent = 0;
  let boxAscent = 0;
  let boxDescent = 0;
  let banded = 0;          // tallest item that aligns to the band, not the baseline
  for (const it of items) {
    if (it.align === 'baseline' && it.cssBox) {
      boxAscent = Math.max(boxAscent, it.ascent);
      boxDescent = Math.max(boxDescent, it.height - it.ascent);
    } else if (it.align === 'baseline') ascent = Math.max(ascent, it.ascent);
    else banded = Math.max(banded, it.height);
  }
  // A line with no baseline-aligned item keeps ordinary leading rather than
  // collapsing: a blank line is still a line.
  if (ascent === 0) ascent = blockFontSize;
  // `blockFontSize` is validated positive by every entry point, so the ratio
  // is finite; a caller who asked for `leading: 0` still gets 0.
  const normal = Math.max(leading, (ascent * leading) / blockFontSize);
  const aligned = Math.max(ascent, boxAscent);
  const height = boxAscent === 0 && boxDescent === 0 ? Math.max(normal, banded)
    : Math.max(normal + aligned - ascent, aligned + boxDescent, banded);
  return { ascent: strut === undefined ? aligned : explicitBaseline(items, leading, blockFontSize, strut, height), height };
}

/** Use half-leading for text and leave room for baseline-aligned boxes in
 *  the existing band. Tight text line heights can place ink outside it. */
function explicitBaseline(items: LineItem[], leading: number, blockFontSize: number, offset: number, height: number): number {
  let baseline = leading / 2 + offset;
  let min = -Infinity, max = Infinity;
  for (const item of items) {
    if (item.align !== 'baseline') continue;
    if (item.baselineOffset !== undefined) {
      baseline = Math.max(baseline, (item.ascent * leading) / (2 * blockFontSize) + item.baselineOffset);
    } else {
      min = Math.max(min, item.ascent);
      max = Math.min(max, height - (item.height - item.ascent));
    }
  }
  return Math.max(min, Math.min(max, baseline));
}
