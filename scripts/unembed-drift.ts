/** Compare monochrome text on white at identical scale and origin. Top half
 * contains one fixed-origin glyph per cell, bottom half one continuous run. */
interface Raster { width: number; height: number; data: Uint8Array | Uint8ClampedArray }
type Box = [number, number, number, number];

export function measureDrift(before: Raster, after: Raster, cells: number, scale: number) {
  const { width, height } = before;
  if (after.width !== width || after.height !== height || width % cells || height % 2 ||
    [before, after].some(r => r.data.length !== width * height * 4)) throw new Error('Invalid raster size');
  const bounds = (): Box[] => Array.from({ length: cells + 1 }, () => [width, height, -1, -1]);
  const a = bounds(), b = bounds();
  let union = 0, xor = 0;
  const mark = (boxes: Box[], x: number, y: number) => {
    const box = boxes[y >= height / 2 ? cells : Math.floor(x * cells / width)];
    box[0] = Math.min(box[0], x); box[1] = Math.min(box[1], y);
    box[2] = Math.max(box[2], x); box[3] = Math.max(box[3], y);
  };
  for (let y = 0, i = 0; y < height; y++) for (let x = 0; x < width; x++, i += 4) {
    const left = before.data[i] < 128, right = after.data[i] < 128;
    if (left) mark(a, x, y);
    if (right) mark(b, x, y);
    if (left || right) union++;
    if (left !== right) xor++;
  }
  if (a.some(box => box[2] < 0)) throw new Error('Missing ink in embedded baseline');
  let max = 0, blankCells = 0;
  for (let j = 0; j < cells; j++) {
    if (b[j][2] < 0) { blankCells++; continue; }
    for (let edge = 0; edge < 4; edge++) max = Math.max(max, Math.abs(b[j][edge] - a[j][edge]));
  }
  return {
    blankCells, glyphEdgePt: blankCells === cells ? null : max / scale,
    lineRightPt: b[cells][2] < 0 ? null : (b[cells][2] - a[cells][2]) / scale,
    inkXorPct: Math.round(10000 * xor / union) / 100,
  };
}
