import { describe, expect, it } from 'vitest';
import { readColumnContent } from '../src/columncontent.js';
import { Document } from '../src/document.js';
import { streamOf } from '../src/pagecontent.js';
import { visitPageBytes, type GlyphEvent } from '../src/text.js';
import { buildTextStatePdf } from './helpers/build-text-state-pdf.js';

describe('column text replay', () => {
  it('reorders original shows with their inherited graphics state, spaces, and text positions', () => {
    const doc = Document.Open(buildTextStatePdf('')), page = doc.Pages[0];
    const streams = [
      'q 2 0 0 1 4 5 cm 1 0 0 rg /F2 10 Tf 2 Ts BT 1 Tc 50 Tz 20 500 Td',
      '[100 <2041> -100 (B )] TJ (C) Tj ET Q BT /F1 14 Tf 300 500 Td (right) Tj ET',
      'BT /F2 10 Tf 50 480 Td 18 TL (left) Tj 2 1 (next) " ET',
    ].map(s => new TextEncoder().encode(s));
    page.Dict.set('Contents', streams.map(b => doc.allocObject(streamOf(b))));
    const content = readColumnContent(doc, page);
    if (typeof content === 'string') throw new Error(content);
    expect(content.runs).toHaveLength(5);
    expect(content.runs.map(r => r.text)).toEqual([' AB ', 'C', 'right', 'left', 'next']);
    expect(content.runs[0].ink[0]).toBeGreaterThan(content.runs[0].bounds[0]);
    const band = (runs: number[], dx: number, dy: number) => ({
      lines: runs.map(i => ({ runs: [i], bounds: content.runs[i].bounds })), dx, dy,
    });
    const stacked = content.stack([band([0, 1, 3, 4], 0, 0), band([2], -250, -90)]);
    expect(Buffer.from(stacked).toString('latin1')).toContain('[100 <2041> -100 (B )] TJ');
    const read = (bytes: Uint8Array[]) => {
      const shows = new Map<string, GlyphEvent[]>();
      visitPageBytes(doc, page, { glyph: g => {
        const key = g.addr.streamIndex + '/' + g.addr.opIndex;
        if (!shows.has(key)) shows.set(key, []);
        shows.get(key)!.push(g);
      } }, {}, bytes);
      return [...shows.values()];
    };
    const before = read(streams), after = read([stacked]);
    expect(after.map(show => show.map(g => g.text).join(''))).toEqual([' AB ', 'C', 'left', 'next', 'right']);
    for (const [i, source] of [0, 1, 3, 4, 2].entries()) for (const [j, g] of before[source].entries()) {
      const result = after[i][j];
      expect([result.tfKey, result.tfSize, result.color, result.code]).toEqual([g.tfKey, g.tfSize, g.color, g.code]);
      for (const k of [0, 1, 2, 3]) expect(result.quad[k]).toBeCloseTo(g.quad[k] + (source === 2 ? [-250, -90][k % 2] : 0), 8);
    }
  });

  it.each([
    ['complex-content', 'q 1 2 cm BT /F1 12 Tf 100 500 Td (a) Tj ET Q'],
    ['complex-content', 'BT /F1 12 Tf 100 500 Td (a) Tj ( ) Tj ET'],
    ['complex-content', 'BT /F1 12 Tf 100 500 Td (a) Tj ET /Span BMC EMC'],
    ['complex-content', 'BT q /F1 12 Tf 100 500 Td (a) Tj ET Q'],
    ['complex-content', '100 400 Td BT /F1 12 Tf 100 500 Td (a) Tj ET'],
    ['complex-content', 'BT /F1 12 Tf 100 500 Td ] (a) Tj ET'],
    ['complex-layout', 'BT /F1 12 Tf 100 500 Td [(A) -10000 (B)] TJ ET'],
    ['page-chrome', 'BT /F1 12 Tf 100 20 Td (a) Tj ET'],
  ])('refuses %s for %s', (reason, operators) => {
    const doc = Document.Open(buildTextStatePdf(operators));
    expect(readColumnContent(doc, doc.Pages[0])).toBe(reason);
  });
});
