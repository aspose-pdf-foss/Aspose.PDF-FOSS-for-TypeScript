import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { Document } from '../src/document.js';
import { LoadLimits } from '../src/loadlimits.js';
import { ResourceLimitError } from '../src/errors.js';
import type { PdfDict } from '../src/types.js';
import type { GlyphRecoveryDecision, GlyphRecoveryOptions } from '../src/index.js';
import { symbolicPdf } from './helpers/build-glyph-recovery.js';
import { buildInkTtf } from './helpers/build-sfnt.js';

const sans = readFileSync('fonts/LiberationSans-Regular.ttf');
const serif = readFileSync('fonts/LiberationSerif-Regular.ttf');
const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyzé0123456789 ';
const reference = (characters: string, bytes: Uint8Array = sans) => ({ bytes, characters });
function options(characters: string, extra: Partial<GlyphRecoveryOptions> = {}) {
  const decisions: GlyphRecoveryDecision[] = [];
  const glyphRecovery: GlyphRecoveryOptions = {
    references: [reference(characters)], onDecision: d => decisions.push(d), ...extra,
  };
  return { glyphRecovery, decisions };
}
function reopen(bytes: Uint8Array) {
  return Document.Open(Document.Open(bytes).Save()).Pages[0];
}

function show(doc: Document, operators: string) {
  const raw = new TextEncoder().encode('BT /F1 12 Tf 72 700 Td ' + operators + ' ET');
  doc.Pages[0].Dict.set('Contents', doc.allocObject({ kind: 'stream', dict: new Map(), raw }));
  return Document.Open(doc.Save()).Pages[0];
}

describe('opt-in glyph outline recovery', () => {
  it.each([
    ['Café 29', alphabet],
    ['שלם27', 'אבגדהוזחטיךכלםמןנסעףפץצקרשת0123456789'],
    ['Привет', 'АБВГДЕЁЖЗИЙКЛМНОПРСТУФХЦЧШЩЪЫЬЭЮЯабвгдеёжзийклмнопрстуфхцчшщъыьэюя'],
  ])('reads and finds %s in a reopened symbolic subset', (text, chars) => {
    const page = reopen(symbolicPdf(sans, text));
    const opts = options(chars);
    expect(page.GetText()).toBe('');
    expect(page.GetText(opts)).toBe(text);
    expect(opts.decisions.every(d => d.status === 'inferred')).toBe(true);
    const [match] = page.Search(text, opts);
    expect(match.text).toBe(text);
    expect(match.hits.map(g => g.code)).toEqual([...text].map((_, i) => i + 1));
    expect(match.hits.every(g => g.inferred)).toBe(true);
    expect(page.GetText()).toBe('');
    expect(page.Search(text)).toEqual([]);
  });

  it('uses the Macintosh byte cmap and matches across multiple reference faces', () => {
    const page = reopen(symbolicPdf(serif, 'W9', { mac: true }));
    const opts = options(alphabet, { references: [reference(alphabet), reference(alphabet, serif)] });
    expect(page.GetText({ ...opts, mode: 'raw' })).toBe('W9');
    expect(page.GetText({ ...opts, mode: 'grid' }).trim()).toBe('W9');
  });

  it('recognizes a contour starting at another corner with a different side bearing', () => {
    const shifted = buildInkTtf([950, 0, 950, 700, 150, 700, 150, 0]);
    const page = reopen(symbolicPdf(shifted, 'A'));
    expect(page.GetText(options('A', { references: [reference('A', buildInkTtf())] }))).toBe('A');
  });

  it('declines conflicting Windows and Macintosh glyph selections', () => {
    const page = reopen(symbolicPdf(sans, 'ZQ', { conflictingMac: true }));
    expect(page.GetText(options('ZQ'))).toBe('');
  });

  it('leaves a malformed embedded program unread and propagates callback errors', () => {
    const damaged = reopen(symbolicPdf(sans, 'Z', { trueTypeProgram: new Uint8Array(20) }));
    expect(damaged.GetText(options('Z'))).toBe('');
    const page = reopen(symbolicPdf(sans, 'Z'));
    const error = new Error('stop reporting');
    expect(() => page.GetText(options('Z', { onDecision: () => { throw error; } }))).toThrow(error);
  });

  it('reports both candidates for a Latin/Cyrillic lookalike and makes no guess', () => {
    const page = reopen(symbolicPdf(sans, 'A'));
    const opts = options('AА');
    expect(page.GetText(opts)).toBe('');
    expect(opts.decisions).toMatchObject([{ code: 1, status: 'ambiguous', candidates: ['A', 'А'] }]);
    expect(page.GetText(options('A'))).toBe('A');
  });

  it('caches repeated glyphs per font and refuses a partial set of comparisons', () => {
    const page = reopen(symbolicPdf(sans, 'ZZZY'));
    const opts = options('ZY', { maxComparisons: 3 });
    expect(page.GetText(opts)).toBe('ZZZ');
    expect(opts.decisions).toMatchObject([
      { code: 1, status: 'inferred', candidates: ['Z'] },
      { code: 2, status: 'limit', candidates: [] },
    ]);
    expect(page.GetText(options('ZY', { maxComparisons: 4 }))).toBe('ZZZY');
  });

  it('reports an unknown shape without borrowing a character from another read', () => {
    const page = reopen(symbolicPdf(sans, 'Z'));
    expect(page.GetText(options('Z'))).toBe('Z');
    const opts = options('MP');
    expect(page.GetText(opts)).toBe('');
    expect(opts.decisions).toMatchObject([{ code: 1, status: 'unmatched', candidates: [] }]);
  });

  it('uses one comparison for two codes sharing an outline, even across separate shows', () => {
    const doc = Document.Open(symbolicPdf(sans, 'Z', { alias: 65 }));
    const page = show(doc, '(A) Tj [<01> 0 (A)] TJ');
    const opts = options('Z', { maxComparisons: 1 });
    expect(page.GetText()).toBe('A A');
    expect(page.GetText(opts)).toBe('ZZZ');
    expect(opts.decisions.map(d => d.code)).toEqual([65, 1]);
  });

  it('separates same-name fonts and shares the comparison budget across the page', () => {
    const doc = Document.Open(symbolicPdf(sans, 'Z'));
    const other = doc.AddPage(Document.Open(symbolicPdf(sans, 'W')).Pages[0]).page;
    const fonts = (page: typeof other) => doc.resolve(page.Resources!.get('Font')) as PdfDict;
    fonts(doc.Pages[0]).set('F2', fonts(other).get('F1')!);
    const page = show(doc, '<01> Tj /F2 12 Tf <01> Tj');
    expect(page.GetText(options('WZ'))).toBe('ZW');
    const opts = options('WZ', { maxComparisons: 2 });
    expect(page.GetText(opts)).toBe('Z');
    expect(opts.decisions.map(d => d.status)).toEqual(['inferred', 'limit']);
  });

  it('honors ActualText before inference and retains only the original positions', () => {
    const page = show(Document.Open(symbolicPdf(sans, 'ZQ')),
      '/Span << /ActualText (X) >> BDC <01> Tj EMC <02> Tj');
    const opts = { ...options('ZQ'), actualText: true };
    expect(page.GetText(opts)).toBe('XQ');
    expect(opts.decisions.map(d => d.code)).toEqual([2]);
    expect(page.Search('XQ', opts)[0].hits.map(g => g.inferred)).toEqual([undefined, true]);
    expect(page.GetText({ ...opts, rectangle: [79, 690, 100, 720] })).toBe('Q');
    expect(page.Search('X', { ...opts, region: [79, 690, 100, 720] })).toEqual([]);
  });

  it('keeps partial ToUnicode mappings authoritative and does not infer the gaps', () => {
    const page = reopen(symbolicPdf(sans, 'ZQ', { noToUnicode: false, toUnicodeFor: { 1: 0x58 } }));
    const opts = options('ZQ');
    expect(page.GetText(opts)).toBe('X');
    expect(page.Search('X', opts)[0].hits[0].inferred).toBeUndefined();
    expect(opts.decisions).toEqual([]);
  });

  it('does not swallow document limits while resolving the embedded program', () => {
    const page = Document.Open(symbolicPdf(sans, 'é'), {
      limits: LoadLimits.defaults.with({ maxGlyphOperations: 1 }),
    }).Pages[0];
    expect(() => page.GetText(options('Z'))).toThrow(ResourceLimitError);
  });

  it('validates reference and budget constraints and fails closed at zero comparisons', () => {
    const page = reopen(symbolicPdf(sans, 'Z'));
    expect(() => page.GetText(options('Z', { references: [] }))).toThrow(RangeError);
    expect(() => page.GetText(options('Z', { maxComparisons: -1 }))).toThrow(RangeError);
    expect(() => page.GetText(options('Z'.repeat(4097)))).toThrow(RangeError);
    expect(() => page.GetText(options('Z', { references: [{ ...reference('Z'), faceIndex: -1 }] }))).toThrow(RangeError);
    const opts = options('Z', { maxComparisons: 0 });
    expect(page.GetText(opts)).toBe('');
    expect(opts.decisions[0].status).toBe('limit');
  });

  it.each([
    [{ symbolic: false }, ''],
    [{ unicode: true }, ''],
    [{ named: true }, ''],
    [{ encoding: 'WinAnsiEncoding' }, ''],
    [{ differences: { 1: 'Q' } }, 'Q'],
    [{ noToUnicode: false, toUnicodeFor: { 1: 0x51 } }, 'Q'],
    [{ first: 65 }, 'A'],
  ] as const)('leaves protected mappings and ineligible fonts alone (%j)', (spec, text) => {
    const page = reopen(symbolicPdf(sans, 'Z', spec));
    const opts = options(alphabet);
    expect(page.GetText(opts)).toBe(text);
    expect(opts.decisions).toEqual([]);
  });
});
