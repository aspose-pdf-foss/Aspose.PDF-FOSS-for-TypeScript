import type { Rect } from './text.js';
import { paragraphLevel } from './bidi.js';

export interface ColumnRun {
  bounds: Rect;
  ink: Rect;
  text: string;
}

export interface ColumnBand {
  /** Source advance boxes in visual reading order, with show indices in paint order. */
  lines: { runs: number[]; bounds: Rect }[];
  dx: number;
  dy: number;
}

function envelope(a: Rect, b: Rect): Rect {
  return [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[2], b[2]), Math.max(a[3], b[3])];
}

function valid(box: Rect): boolean {
  return box[0] < box[2] && box[1] < box[3] &&
    Number.isFinite(box[2] - box[0]) && Number.isFinite(box[3] - box[1]);
}

// A band must have a continuous gutter for its full height, including ink
// overhangs. Sweeping the horizontal projections visits each run just once.
function splitBands(boxes: Rect[], gutter: number): number[][] {
  const indices = boxes.map((_, i) => i).sort((a, b) => boxes[a][0] - boxes[b][0]);
  const groups: number[][] = [];
  let right = -Infinity;
  for (const i of indices) {
    if (boxes[i][0] - right >= gutter) groups.push([]);
    groups[groups.length - 1].push(i);
    right = Math.max(right, boxes[i][2]);
  }
  return groups;
}

function readLines(runs: readonly ColumnRun[], indices: number[], height: number): ColumnBand['lines'] | undefined {
  const lines: ColumnBand['lines'] = [];
  indices.sort((a, b) => runs[b].bounds[1] - runs[a].bounds[1]);
  const tolerance = Math.min(0.5, height * 0.05);
  for (const i of indices) {
    const box = runs[i].bounds, line = lines.at(-1);
    if (line && runs[line.runs[0]].bounds[1] - box[1] <= tolerance) {
      line.runs.push(i);
      line.bounds = envelope(line.bounds, box);
    } else {
      lines.push({ bounds: [...box], runs: [i] });
    }
  }
  if (lines.length < 2) return;

  // The left edge must recur. A second cluster of indents, detached cells,
  // or overlapping baselines leaves multiple plausible reading orders.
  const left = lines.reduce((x, line) => Math.min(x, line.bounds[0]), Infinity);
  let aligned = 0;
  for (const [j, line] of lines.entries()) {
    if (j && line.bounds[3] > lines[j - 1].bounds[1] + tolerance) return;
    if (line.bounds[0] - left > height) return;
    if (line.bounds[0] - left <= height * 0.2) aligned++;
    line.runs.sort((a, b) => a - b);
    const text = line.runs.map(i => runs[i].text).join('');
    if (paragraphLevel(Array.from(text, c => c.codePointAt(0)!), 'auto') === 1) return;
    for (let k = 1; k < line.runs.length; k++) {
      const gap = runs[line.runs[k]].bounds[0] - runs[line.runs[k - 1]].bounds[2];
      if (gap < -tolerance || gap >= height * 1.5) return;
    }
  }
  return aligned >= 2 ? lines : undefined;
}

// A unique recurring pitch lets the join continue the page's ordinary line
// spacing even when a paragraph break introduces a larger gap.
function recurringPitch(bands: ColumnBand[], height: number): number | undefined {
  const pitches: number[] = [];
  for (const { lines } of bands) for (let j = 1; j < lines.length; j++)
    pitches.push(lines[j - 1].bounds[1] - lines[j].bounds[1]);
  pitches.sort((a, b) => a - b);
  const tolerance = height * 0.1;
  let start = 0, bestCount = 1, pitch: number | undefined;
  for (let end = 0; end < pitches.length; end++) {
    while (pitches[end] - pitches[start] > tolerance) start++;
    const count = end - start + 1;
    if (count > bestCount) {
      bestCount = count;
      pitch = pitches[Math.floor((start + end) / 2)];
    } else if (count === bestCount && pitch !== undefined && pitches[start] - pitch > tolerance) {
      pitch = undefined;
    }
  }
  return pitch;
}

/** Repeated values beside aligned labels suggest rows of a table. Stacking
 * would separate the values from the labels that give them meaning. */
function hasValueColumn(bands: ColumnBand[], runs: readonly ColumnRun[], tolerance: number): boolean {
  return bands.some((band, index) => {
    const adjacent = bands[index === 0 ? 1 : index - 1].lines;
    let row = 0, matched = 0;
    for (const line of band.lines) {
      const y = line.bounds[1];
      while (row < adjacent.length && adjacent[row].bounds[1] > y + tolerance) row++;
      if (row === adjacent.length) break;
      if (Math.abs(adjacent[row].bounds[1] - y) > tolerance) continue;
      const text = line.runs.map(i => runs[i].text).join('').trim();
      if (/\p{Nd}/u.test(text) && /^[\p{Nd}\p{Sc}\s.,:%/+()−–-]+$/u.test(text)) matched++;
    }
    return matched >= 2 && matched * 2 > band.lines.length;
  });
}

/** Plan rigid translations in unrotated PDF coordinates. Sorting by position
 * costs O(n log n); membership, spacing and fit checks use linear scans. */
export function planColumnLayout(runs: readonly ColumnRun[], body: Rect):
ColumnBand[] | 'ambiguous-columns' | 'insufficient-space' {
  if (runs.length < 4 || !valid(body) || runs.some(r => !valid(r.bounds) || !valid(r.ink)))
    return 'ambiguous-columns';
  const heights = runs.map(r => r.bounds[3] - r.bounds[1]).sort((a, b) => a - b);
  const height = heights[Math.floor(heights.length / 2)];
  const boxes = runs.map(r => envelope(r.bounds, r.ink));
  const groups = splitBands(boxes, height * 1.5);
  if (groups.length < 2 || groups.length > 3) return 'ambiguous-columns';
  const bands: ColumnBand[] = [], extents: Rect[] = [], lefts: number[] = [];
  for (const group of groups) {
    const lines = readLines(runs, group, height);
    if (!lines) return 'ambiguous-columns';
    bands.push({ lines, dx: 0, dy: 0 });
    extents.push(group.reduce((box, i) => envelope(box, boxes[i]), boxes[group[0]]));
    lefts.push(lines.reduce((x, line) => Math.min(x, line.bounds[0]), Infinity));
  }
  const tops = bands.map(b => b.lines[0].bounds[1]);
  if (Math.max(...tops) - Math.min(...tops) > height) return 'ambiguous-columns';
  if (hasValueColumn(bands, runs, height * 0.1)) return 'ambiguous-columns';
  const pitch = recurringPitch(bands, height);
  if (pitch === undefined) return 'ambiguous-columns';
  // A new block below the common column area may be a page-wide section
  // even when its opening line happens to fit inside the first column.
  for (const band of bands) {
    const otherBottom = Math.min(...bands.filter(b => b !== band).map(b => b.lines.at(-1)!.bounds[1]));
    if (band.lines.some((line, i) => i > 0 && line.bounds[1] < otherBottom - pitch
      && band.lines[i - 1].bounds[1] - line.bounds[1] > 2 * pitch)) return 'ambiguous-columns';
  }
  for (const [j, band] of bands.entries()) {
    const box = extents[j];
    if (j) {
      const previous = bands[j - 1];
      band.dx = lefts[0] - lefts[j];
      band.dy = previous.dy + Math.min(previous.lines.at(-1)!.bounds[1] - pitch - tops[j],
        extents[j - 1][1] - box[3]);
    }
    if (!(box[0] + band.dx >= body[0] && box[2] + band.dx <= body[2] &&
        box[1] + band.dy >= body[1] && box[3] + band.dy <= body[3])) return 'insufficient-space';
  }
  return bands;
}
