import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { parseContentStream } from '../src/content.js';
import { Document } from '../src/document.js';
import { PageFormat } from '../src/pageformat.js';

type Rect = [number, number, number, number];
const oracle = JSON.parse(readFileSync(new URL('./fixtures/css-grid-placement/goldens.json', import.meta.url), 'utf8')) as {
  chrome: string;
  cases: { id: string; container: string; items: string[]; rects: Rect[] }[];
};
const colors = ['red', 'lime', 'blue', 'magenta'];
const rgb = ['1,0,0', '0,1,0', '0,0,1', '1,0,1'];
const px = 0.75;

describe('print grid placement and automatic repetitions measured by Chrome', () => {
  expect(oracle.chrome).toMatch(/^Chrome\//);
  for (const fx of oracle.cases) {
    it(fx.id, () => {
      const doc = Document.New();
      const items = fx.items.map((style, i) => `<span style="background-color:${colors[i]};${style}"></span>`).join('');
      const report = doc.AddHtml('<!doctype html><style>html,body{margin:0}</style>'
        + `<div style="display:grid;${fx.container}">${items}</div>`, {
        format: PageFormat.custom(320 * px, 260 * px),
        marginLeft: 0, marginRight: 0, marginTop: 0, marginBottom: 0,
      });
      expect(report.skipped).toEqual([]);
      expect(doc.Pages).toHaveLength(1);
      const actual = new Map<number, Rect>();
      const ops = parseContentStream(doc.Pages[0].Contents);
      for (let i = 1; i < ops.length; i++) {
        if (ops[i - 1].operator !== 'rg' || ops[i].operator !== 're') continue;
        const color = rgb.indexOf(ops[i - 1].operands.join(','));
        if (color < 0) continue;
        expect(actual.has(color), colors[color]).toBe(false);
        const [x, y, w, h] = ops[i].operands as number[];
        actual.set(color, [x / px, 260 - (y + h) / px, w / px, h / px]);
      }
      expect(actual.size).toBe(fx.rects.length);
      for (const [i, expected] of fx.rects.entries()) {
        expect(actual.has(i), colors[i]).toBe(true);
        for (const [coordinate, value] of expected.entries()) {
          expect(Math.abs(actual.get(i)![coordinate] - value), `${colors[i]} coordinate ${coordinate}`).toBeLessThan(0.025);
        }
      }
      const invalid = fx.id.startsWith('does not let invalid declarations');
      expect(report.unsupported.map(({ property, reason }) => [property, reason]).sort()).toEqual(invalid ? [
        ['grid-template', 'unparsable-value'],
        ['grid-template-areas', 'unparsable-value'],
        ['grid-template-columns', 'unparsable-value'],
      ] : []);
    });
  }
});
