import { describe, expect, expectTypeOf, it } from 'vitest';
import { Document, type FontShaper, type FontShapingGlyph, type FontShapingRequest } from '../src/index.js';
import { rethrowLimit } from '../src/errors.js';
import { buildOtFontFor } from './helpers/build-sfnt.js';
import { buildStampTarget } from './helpers/build-stamp-target.js';

const bytes = buildOtFontFor({ cmap: [[0x41, 3], [0x42, 4]] });
const glyph = (gid: number, cluster: number, xAdvance = 500): FontShapingGlyph =>
  ({ gid, cluster, xAdvance, xOffset: -1.5, yOffset: 2 });

describe('caller-supplied shaping', () => {
  it('enables shaping by default while keeping registration and call opt-outs', () => {
    const doc = Document.Open(buildStampTarget());
    const page = doc.Pages[0];
    const shaper: FontShaper = () => [glyph(25, 0, 873)];
    const font = doc.AddFont(bytes, { shaper });
    expect(page.MeasureText('AB', 10, font)).toBeCloseTo(8.73);
    expect(font.usedGids.size).toBe(0);
    expect(font.toUnicode.size).toBe(0);
    expect(page.MeasureText('AB', 10, font, { shape: false })).toBe(7);
    page.AddText('AB', 20, 100, { font });
    expect(font.usedGids).toEqual(new Set([25]));
    const optOut = doc.AddFont(bytes, { shape: false, shaper });
    expect(page.MeasureText('AB', 10, optOut)).toBe(7);
    expect(page.MeasureText('AB', 10, optOut, { shape: true })).toBeCloseTo(8.73);
  });

  it('scopes shapers to explicit byte and file registration', () => {
    type Registration<M extends keyof Document> = Document[M] extends (...args: infer P) => unknown
      ? NonNullable<P[1]> : never;
    expectTypeOf<Registration<'AddFontFile'>['shaper']>().toEqualTypeOf<FontShaper | undefined>();
    expectTypeOf<Registration<'LoadFontByName'>>().not.toHaveProperty('shaper');
    expectTypeOf<Registration<'ResolveFontByName'>>().not.toHaveProperty('shaper');
    expectTypeOf<Registration<'LoadFontFamily'>>().not.toHaveProperty('shaper');
    const doc = Document.Open(buildStampTarget());
    expect(() => doc.AddFont(bytes, { shaper: 42 as never })).toThrow(TypeError);
  });

  it('passes logical script runs, rebases code-point clusters, and preserves RTL visual order', () => {
    const doc = Document.Open(buildStampTarget());
    const requests: FontShapingRequest[] = [];
    const rtlGlyphs = Object.freeze([Object.freeze(glyph(2, 1)), Object.freeze(glyph(1, 0))]);
    const font = doc.AddFont(bytes, { shaper: (req) => {
      requests.push(req);
      if (req.script === 'hebr') return rtlGlyphs;
      return req.script === 'latn' ? undefined : [glyph(9, 0)];
    } });
    const runs = font.shapeText('A😀אבदខ', { features: { liga: false } });
    expect(requests.map(r => [r.text, r.dir, r.script])).toEqual([
      ['A😀', 'ltr', 'latn'], ['אב', 'rtl', 'hebr'], ['द', 'ltr', 'deva'], ['ខ', 'ltr', 'khmr'],
    ]);
    expect(requests[0]).toMatchObject({ unitsPerEm: 1000, language: 'dflt', features: { liga: false } });
    expect(runs.map(r => r.glyphs.map(g => [g.gid, g.cluster]))).toEqual([
      [[3, 0]], [[2, 3], [1, 2]], [[9, 4]], [[9, 5]],
    ]);
    expect(runs.map(r => r.handled)).toEqual([undefined, { start: 2, end: 4 }, { start: 4, end: 5 }, { start: 5, end: 6 }]);
    expect(runs[1].glyphs[0]).not.toBe(rtlGlyphs[0]);
    expect(font.usedGids.size).toBe(0);
    font.shapeText('AB', { script: 'zzzz', language: 'TRK ' }, 1);
    expect(requests.at(-1)).toMatchObject({ text: 'AB', dir: 'rtl', script: 'zzzz', language: 'TRK ' });
  });

  it('ends the last handled cluster at its run boundary even if the next run is dropped', () => {
    const doc = Document.Open(buildStampTarget());
    const font = doc.AddFont(bytes, { shaper: r => r.script === 'latn' ? [glyph(5, 0)] : undefined });
    font.shapeRuns('ABא');
    expect(font.toUnicode.get(5)).toBe('AB');
  });

  it('reorders whole runs in an RTL paragraph while keeping each callback result intact', () => {
    const doc = Document.Open(buildStampTarget());
    const font = doc.AddFont(bytes, { shaper: ({ dir }) => dir === 'rtl'
      ? [glyph(6, 1), glyph(5, 0)] : [glyph(3, 0), glyph(4, 1)] });
    expect(font.shapeText('אבAB').map(run => run.glyphs.map(g => g.gid))).toEqual([[3, 4], [6, 5]]);
  });

  it('places a handled cluster by its visible text when its first character is a bidi control', () => {
    const doc = Document.Open(buildStampTarget());
    const font = doc.AddFont(bytes, { shaper: ({ text }) => [glyph(text === '\u00ad.' ? 7 : 3, 0)] });
    expect(font.shapeText('\u00ad.A').map(run => run.glyphs[0].gid)).toEqual([7, 3]);
  });

  it('refuses a rejected async callback synchronously and consumes its rejection', async () => {
    const doc = Document.Open(buildStampTarget());
    const reason = new Error('async shaping failed');
    const shaper = async () => { throw reason; };
    const font = doc.AddFont(bytes, { shaper: shaper as never });
    const unhandled: unknown[] = [];
    const observe = (error: unknown) => { if (error === reason) unhandled.push(error); };
    process.on('unhandledRejection', observe);
    try {
      expect(() => font.measureShaped('A', 12)).toThrow(TypeError);
      await new Promise<void>(resolve => setImmediate(resolve));
      expect(unhandled).toEqual([]);
    } finally {
      process.off('unhandledRejection', observe);
    }
  });

  it.each([
    [null, /array/i], [[], /empty|at least one/i], [Promise.resolve([]), /array|synchronous/i],
    [new Array(1), /glyph|sparse/i], [[null], /glyph/i], [[{}], /gid/i],
    [[glyph(100, 0)], /gid/i], [[glyph(-1, 0)], /gid/i], [[glyph(1.5, 0)], /gid/i],
    [[glyph(0, 2)], /cluster/i], [[glyph(0, -1)], /cluster/i], [[glyph(0, 0.5)], /cluster/i],
    [[glyph(0, 1)], /cluster/i], [[glyph(0, 0, NaN)], /xAdvance/i],
    [[{ ...glyph(1, 0), xOffset: '0' }], /xOffset/i], [[{ ...glyph(1, 0), yOffset: Infinity }], /yOffset/i],
  ] as const)('rejects malformed output %# before recording glyphs', (result, message) => {
    const doc = Document.Open(buildStampTarget());
    const font = doc.AddFont(bytes, { shaper: () => result as never });
    expect(() => doc.Pages[0].AddText('AB', 20, 100, { font })).toThrow(message);
    expect(font.usedGids.size).toBe(0);
  });

  it('preserves caller exceptions through recovery boundaries', () => {
    const doc = Document.Open(buildStampTarget());
    const error = new Error('shaping failed');
    const font = doc.AddFont(bytes, { shaper: () => { throw error; } });
    let observed: unknown;
    try { doc.Pages[0].MeasureText('A', 12, font); } catch (e) { observed = e; }
    expect(observed).toBe(error);
    expect(() => rethrowLimit(observed)).toThrow(error);
  });
});
