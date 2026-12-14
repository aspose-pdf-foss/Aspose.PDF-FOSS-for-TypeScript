import { describe, expect, it } from 'vitest';
import { measureDrift } from '../scripts/unembed-drift.js';

// Two glyph cells above one line, two pixels per point.
function raster(...ink: number[][]) {
  const data = new Uint8ClampedArray(16 * 8 * 4).fill(255);
  for (const [x, y] of ink) data.fill(0, (16 * y + x) * 4, (16 * y + x) * 4 + 3);
  return { data, width: 16, height: 8 };
}
const original = raster([1, 1], [2, 1], [10, 2], [1, 6], [12, 6]);

describe('unembedding comparison', () => {
  it('distinguishes per-glyph edge motion from line-end motion in points', () => {
    const shifted = raster([2, 1], [3, 1], [10, 2], [1, 6], [10, 6]);
    expect(measureDrift(original, shifted, 2, 2)).toEqual({
      blankCells: 0, glyphEdgePt: 0.5, lineRightPt: -1, inkXorPct: 57.14,
    });
  });
  it('reports lost ink separately and treats blank baselines as invalid', () => {
    const blank = raster();
    expect(measureDrift(original, blank, 2, 2)).toEqual({
      blankCells: 2, glyphEdgePt: null, lineRightPt: null, inkXorPct: 100,
    });
    expect(() => measureDrift(blank, original, 2, 2)).toThrow(/baseline/);
  });
  it('rejects mismatched raster sizes', () => {
    expect(() => measureDrift(original, { ...original, width: 14 }, 2, 2)).toThrow(/size/);
  });
});
