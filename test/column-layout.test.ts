import { describe, expect, it } from 'vitest';
import { planColumnLayout, type ColumnRun } from '../src/columnlayout.js';
import type { Rect } from '../src/text.js';

const body: Rect = [20, 20, 350, 230];

function run(x: number, y: number, width: number): ColumnRun {
  const bounds: Rect = [x, y, x + width, y + 10];
  return { bounds, ink: [...bounds], text: 'Sample text' };
}

describe('same-page column layout', () => {
  it('reads down each column, gathering split shows even when another column painted between them', () => {
    const runs = [run(30, 200, 21), run(170, 200, 51), run(54, 200, 30),
      run(170, 184, 67), run(30, 184, 65), run(30, 152, 49), run(30, 136, 37)];
    expect(planColumnLayout(runs, body)).toEqual([
      { lines: [
        { runs: [0, 2], bounds: [30, 200, 84, 210] },
        { runs: [4], bounds: [30, 184, 95, 194] },
        { runs: [5], bounds: [30, 152, 79, 162] },
        { runs: [6], bounds: [30, 136, 67, 146] },
      ], dx: 0, dy: 0 },
      { lines: [
        { runs: [1], bounds: [170, 200, 221, 210] },
        { runs: [3], bounds: [170, 184, 237, 194] },
      ], dx: -140, dy: -80 },
    ]);
  });

  it('stacks three intact columns in geometric order, accumulating each translation', () => {
    const runs = [run(125, 199, 61), run(125, 183, 41), run(125, 167, 47),
      run(270, 200, 59), run(270, 184, 44), run(30, 200, 64), run(30, 184, 45)];
    const result = planColumnLayout(runs, body);
    expect(Array.isArray(result) && result.map(b => [b.lines.map(l => l.runs[0]), b.dx, b.dy]))
      .toEqual([[[5, 6], 0, 0], [[0, 1, 2], -95, -31], [[3, 4], -240, -80]]);
  });

  const two = [run(30, 200, 61), run(30, 184, 64), run(155, 200, 58), run(155, 184, 66)];
  it('leaves room for measured ink that extends beyond the nominal line boxes', () => {
    const runs = two.map(r => ({ ...r, ink: [...r.ink] as Rect }));
    runs[1].ink[1] = 179;
    runs[2].ink[3] = 218;
    const result = planColumnLayout(runs, body);
    expect(Array.isArray(result) && result[1].dy).toBeLessThanOrEqual(-39);
  });

  it('requires both the translated advances and the painted outlines to fit', () => {
    expect(planColumnLayout(two, [20, 153, 350, 230])).toBe('insufficient-space');
    const runs = two.map(r => ({ ...r, ink: [...r.ink] as Rect }));
    runs[3].ink[0] = 143;
    expect(planColumnLayout(runs, body)).toBe('insufficient-space');
  });

  it('refuses equally common conflicting pitches, and arithmetic outside finite PDF coordinates', () => {
    expect(planColumnLayout([...two.slice(0, 3), run(155, 175, 66)], body)).toBe('ambiguous-columns');
    const enormous: Rect = [-Number.MAX_VALUE, -Number.MAX_VALUE, Number.MAX_VALUE, Number.MAX_VALUE];
    expect(planColumnLayout(two, enormous)).toBe('ambiguous-columns');
  });

  it.each([
    ['one band', two.slice(0, 2)],
    ['an isolated marginal label', two.slice(0, 3)],
    ['a heading bridging the gutter', [...two, run(30, 216, 186)]],
    ['a detached section below both columns', [...two, run(30, 110, 53)]],
    ['text with right-to-left reading direction', two.map(r => ({ ...r, text: 'שלום' }))],
    ['one band only above the other', [...two.slice(0, 2), run(155, 152, 58), run(155, 136, 64)]],
    ['overprinted lines', [...two, run(30, 193, 53)]],
    ['runs reversed within a line', [run(65, 200, 28), ...two.map((r, i) => i === 0 ? run(30, 200, 32) : r)]],
    ['a wide split bridged by the next row', [run(30, 200, 24), run(93, 200, 18), run(30, 184, 88), ...two.slice(2)]],
    ['two irregularly indented lines', [run(30, 200, 64), run(55, 184, 45), ...two.slice(2)]],
    ['three columns with a heading spanning just two', [...two, run(270, 200, 61), run(270, 184, 51), run(30, 216, 155)]],
    ['four aligned fields per row', [...two, run(245, 200, 32), run(245, 184, 21), run(310, 200, 18), run(310, 184, 15)]],
  ] as const)('skips %s', (_description, runs) => {
    expect(planColumnLayout(runs, body)).toBe('ambiguous-columns');
  });
});
