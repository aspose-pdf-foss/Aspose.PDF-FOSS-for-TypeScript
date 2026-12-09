import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { Document } from '../src/document.js';
import { PageFormat } from '../src/pageformat.js';
import { parseContentStream } from '../src/content.js';

type Rect = [number, number, number, number];
const oracle = JSON.parse(readFileSync(new URL('./fixtures/css-subgrid/goldens.json', import.meta.url), 'utf8')) as {
  chrome: string;
  inlineCases: { id: string; html: string; items: string[]; rects: Rect[] }[];
};
const colors = new Map([['1,0,0', 'red'], ['0,1,0', 'lime'], ['0,0,1', 'blue'], ['1,0,1', 'magenta']]);
const px = 0.75;
const height = 260;

describe('print subgrid geometry measured by Chrome', () => {
  expect(oracle.chrome).toMatch(/^Chrome\//);
  for (const fx of oracle.inlineCases) {
    it(fx.id, () => {
      expect(fx.rects).toHaveLength(fx.items.length);
      const doc = Document.New();
      const report = doc.AddHtml('<!doctype html><style>html,body{margin:0}</style>' + fx.html, {
        format: PageFormat.custom(320 * px, height * px),
        marginLeft: 0, marginRight: 0, marginTop: 0, marginBottom: 0,
      });
      expect(report.unsupported.map(({ property, reason }) => [property, reason])).toEqual([]);
      expect(report.skipped).toEqual([]);
      expect(doc.Pages).toHaveLength(1);
      const actual = new Map<string, Rect>();
      const ops = parseContentStream(doc.Pages[0].Contents);
      for (let i = 1; i < ops.length; i++) {
        if (ops[i - 1].operator !== 'rg' || ops[i].operator !== 're') continue;
        const color = colors.get(ops[i - 1].operands.join(','));
        if (color === undefined) continue;
        expect(actual.has(color), color).toBe(false);
        const [x, y, w, h] = ops[i].operands as number[];
        actual.set(color, [x / px, height - (y + h) / px, w / px, h / px]);
      }
      expect([...actual.keys()].sort()).toEqual([...fx.items].sort());
      for (const [i, expected] of fx.rects.entries()) {
        const color = fx.items[i];
        for (const [coordinate, value] of expected.entries()) {
          expect(Math.abs(actual.get(color)![coordinate] - value), `${color} coordinate ${coordinate}`).toBeLessThan(0.025);
        }
      }
    });
  }
});
