import { describe, expect, it } from 'vitest';
import { Document, MarkupAnnotation, UnsupportedFeatureError, type Page } from '../src/index.js';
import { buildOcgRenderPdf } from './helpers/build-ocg-render-pdf.js';
import {
  buildFormTextPdf, buildSimpleTextPdf, buildSimpleTextPdfWithWidths, buildToUnicodePdf, buildType0Pdf,
} from './helpers/build-text-pdf.js';

const quad = (l: number, b: number, r: number, t: number) => [l, t, r, t, l, b, r, b];
const simple = (ops: string) => Document.Open(buildSimpleTextPdf(ops, { baseFont: 'Courier' })).Pages[0];
function reopen(page: Page) {
  return Document.Open(page.Document.Save({ compressed: true })).Pages[0];
}

describe('MarkupAnnotation.GetMarkedText', () => {
  it.each(['AddHighlight', 'AddUnderline', 'AddStrikeOut', 'AddSquiggly'] as const)(
    '%s reads selected glyphs once in page order and keeps the comment separate', method => {
      const page = simple('BT /F1 10 Tf 10 60 Td (low line) Tj 0 30 Td (one two one) Tj ET');
      page[method]({ quads: [...quad(10, 60, 28, 70), ...quad(64, 90, 76, 100),
        ...quad(58, 90, 70, 100), ...quad(10, 60, 28, 70)], contents: 'Check the second one' });
      const saved = reopen(page), mark = saved.Annotations[0] as MarkupAnnotation;
      const before = saved.Document.Save();
      expect(mark.GetMarkedText()).toBe('one\nlow');
      const report = mark.InspectMarkedText();
      expect(report.comment).toBe('Check the second one');
      expect(mark.Contents).toBe(report.comment);
      expect(report.text).toBe('one\nlow');
      expect(report.spans[0].bounds).toEqual([58, 90, 64, 100]);
      expect(report.spans.filter(s => s.source === 'inferred')).toMatchObject([{ start: 3, end: 4 }]);
      expect(report.invalidQuads).toEqual([]);
      expect(saved.Document.Save()).toEqual(before);
    });

  it('distinguishes repeated words and actual spaces from geometry-inferred spaces', () => {
    const page = simple('BT /F1 10 Tf 10 90 Td (go go) Tj 60 0 Td (go) Tj ET');
    const mark = page.AddHighlight({ quads: quad(10, 90, 82, 100) });
    const report = mark.InspectMarkedText();
    expect(report.text).toBe('go go go');
    expect(report.spans[2]).toMatchObject({ start: 2, end: 3, source: 'glyph', uncertain: false });
    expect(report.spans[5]).toMatchObject({ start: 5, end: 6, source: 'inferred' });
    mark.QuadPoints = [...quad(70, 90, 82, 100), ...quad(10, 90, 22, 100)];
    expect(mark.GetMarkedText()).toBe('go go');
    mark.QuadPoints = quad(25, 90, 40, 100);
    expect(mark.GetMarkedText()).toBe('go');
  });

  it('intersects rotated glyph cells with the actual polygon, excluding text inside just its bounds', () => {
    const page = simple('BT /F1 10 Tf 1 0 0 1 46 77 Tm (X) Tj 0.8 0.6 -0.6 0.8 40 50 Tm (ABCDEF) Tj ET');
    const point = (x: number, y: number) => [40 + 0.8 * x - 0.6 * y, 50 + 0.6 * x + 0.8 * y];
    const corners = [point(6, 0), point(36, 0), point(36, 10), point(6, 10)];
    const mark = page.AddHighlight({ quads: corners.flat() });
    expect(mark.GetMarkedText()).toBe('BCDEF');
    mark.QuadPoints = [corners[3], corners[2], corners[0], corners[1]].flat();
    expect(reopen(page).Annotations.map(a => (a as MarkupAnnotation).GetMarkedText())).toEqual(['BCDEF']);
  });

  it('handles a vertical baseline and distinct invocations of the same form', () => {
    const page = simple('BT /F1 10 Tf 0 1 -1 0 60 40 Tm (ABCD) Tj ET');
    expect(page.AddUnderline({ quads: quad(50, 46, 60, 58) }).GetMarkedText()).toBe('BC');
    const form = Document.Open(buildFormTextPdf(
      'q 1 0 0 1 10 90 cm /Fm0 Do Q q 2 0 0 2 30 20 cm /Fm0 Do Q',
      'BT /F1 10 Tf (Repeat) Tj ET',
    )).Pages[0];
    const selected = form.AddHighlight({ quads: quad(30, 20, 120, 40) });
    expect(selected.GetMarkedText()).toBe('Repeat');
    expect(selected.InspectMarkedText().spans[0].bounds?.[0]).toBe(30);
  });

  it('respects optional content visibility and lets callers include hidden text', () => {
    const page = Document.Open(buildOcgRenderPdf(
      '/OC /OCHid BDC BT /F1 10 Tf 20 80 Td (Hidden) Tj ET EMC',
    )).Pages[0];
    const mark = page.AddHighlight({ quads: quad(20, 80, 90, 90) });
    expect(mark.GetMarkedText()).toBe('');
    expect(mark.InspectMarkedText({ includeHidden: true }).text).toBe('Hidden');
  });

  it('retains a whole ligature and uses UTF-16 offsets for multi-unit glyphs', () => {
    const page = Document.Open(buildToUnicodePdf('BT /F1 10 Tf 20 80 Td <C8C9> Tj ET',
      '1 begincodespacerange <00> <FF> endcodespacerange\n2 beginbfchar <C8> <00660069> <C9> <D83DDE00> endbfchar')).Pages[0];
    const mark = page.AddHighlight({ quads: [...quad(20, 80, 31, 90), ...quad(20, 80, 21, 90)] });
    const report = mark.InspectMarkedText();
    expect(report.text).toBe('fi😀');
    expect(report.spans.map(s => [s.start, s.end, s.source])).toEqual([[0, 2, 'glyph'], [2, 4, 'glyph']]);
    mark.QuadPoints = quad(20, 80, 21, 90);
    expect(mark.GetMarkedText()).toBe('fi');
  });

  it('records unmapped codes without guessing text or silently inventing spaces', () => {
    const page = Document.Open(buildType0Pdf('BT /F1 10 Tf 20 80 Td <000100020003> Tj ET',
      '1 begincodespacerange <0000> <FFFF> endcodespacerange\n2 beginbfchar <0001> <0041> <0003> <0042> endbfchar')).Pages[0];
    const mark = page.AddSquiggly({ quads: quad(20, 80, 50, 90), contents: 'not selected' });
    const report = mark.InspectMarkedText();
    expect(report.text).toBe('AB');
    expect(report.spans[1]).toMatchObject({ source: 'unmapped', start: 1, end: 1, uncertain: true });
    mark.QuadPoints = quad(30, 80, 40, 90);
    expect(mark.GetMarkedText()).toBe('');
    expect(mark.InspectMarkedText().spans).toMatchObject([{ source: 'unmapped' }]);
  });

  it('does not return inferred whitespace for a selection containing only unmapped lines', () => {
    const page = Document.Open(buildType0Pdf('BT /F1 10 Tf 20 80 Td <0002> Tj 0 -20 Td <0002> Tj ET',
      '1 begincodespacerange <0000> <FFFF> endcodespacerange\n1 beginbfchar <0001> <0041> endbfchar')).Pages[0];
    const report = page.AddHighlight({ quads: quad(20, 60, 30, 90) }).InspectMarkedText();
    expect(report.text).toBe('');
    expect(report.spans.map(s => s.source)).toEqual(['unmapped', 'unmapped']);
  });

  it('labels base-encoding guesses and fragment fallback for a glyph with no advance', () => {
    const guessed = Document.Open(buildSimpleTextPdf('BT /F1 10 Tf 20 80 Td (AB) Tj ET',
      { differences: '65 /UnknownFooGlyph' })).Pages[0];
    const report = guessed.AddHighlight({ quads: quad(20, 80, 50, 90) }).InspectMarkedText();
    expect(report.text).toBe('AB');
    expect(report.spans.map(s => s.uncertain)).toEqual([true, false]);
    const page = Document.Open(buildSimpleTextPdfWithWidths('BT /F1 10 Tf 20 80 Td (ABC) Tj ET', 65, [600, 0, 600])).Pages[0];
    const mark = page.AddHighlight({ quads: quad(20, 80, 32, 90) });
    expect(mark.GetMarkedText()).toBe('ABC');
    expect(mark.InspectMarkedText().spans[1].bounds).toEqual([20, 80, 32, 90]);
    expect(mark.InspectMarkedText().spans.map(s => [s.source, s.uncertain]))
      .toEqual([['glyph', false], ['fragment', true], ['glyph', false]]);
    mark.QuadPoints = quad(20, 80, 23, 90);
    expect(mark.GetMarkedText()).toBe('A');
  });

  it('does not use a stale Rect or the comment for empty, absent or malformed quadrilaterals', () => {
    const page = simple('BT /F1 10 Tf 10 90 Td (abc) Tj ET');
    const mark = page.AddHighlight({ quads: quad(10, 90, 28, 100), contents: 'comment' });
    mark.QuadPoints = quad(12, 45, 28, 55);
    expect(mark.InspectMarkedText()).toEqual({ text: '', comment: 'comment', spans: [], invalidQuads: [] });
    mark.Dict.delete('QuadPoints');
    expect(mark.GetMarkedText()).toBe('');
    mark.Dict.set('QuadPoints', [10, 100, null, 100, 10, 90, 28, 90, ...quad(16, 90, 22, 100),
      ...quad(10, 90, 10, 90), 4, 5]);
    expect(mark.InspectMarkedText()).toMatchObject({ text: 'b', invalidQuads: [0, 2, 3] });
  });

  it('requires exactly one owning page even without a /P entry', () => {
    const page = simple('BT /F1 10 Tf 10 90 Td (abc) Tj ET');
    const mark = page.AddHighlight({ quads: quad(10, 90, 28, 100) });
    mark.Dict.delete('P');
    expect(mark.GetMarkedText()).toBe('abc');
    const other = page.Document.AddPage().page;
    other.Dict.set('Annots', page.Dict.get('Annots')!);
    expect(() => mark.GetMarkedText()).toThrow(UnsupportedFeatureError);
    other.Dict.delete('Annots');
    page.RemoveAnnotation(mark);
    expect(() => mark.GetMarkedText()).toThrow(UnsupportedFeatureError);
  });
});
