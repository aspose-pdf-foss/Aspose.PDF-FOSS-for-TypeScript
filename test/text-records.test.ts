import { describe, expect, it } from 'vitest';
import { Document, PageFormat } from '../src/index.js';
import { buildMultiPageTextPdf, buildSimpleTextPdf, buildToUnicodePdf } from './helpers/build-text-pdf.js';

const line = (text: string) => `BT /F1 12 Tf 20 250 Td (${text}) Tj ET`;

/** Paint one glyph and give it the specified Unicode replacement. */
function semanticPage(text: string): Document {
  let hex = 'FEFF';
  for (let i = 0; i < text.length; i++) hex += text.charCodeAt(i).toString(16).padStart(4, '0');
  return Document.Open(buildSimpleTextPdf(`BT /F1 12 Tf 20 250 Td /Span << /ActualText <${hex}> >> BDC (X) Tj EMC ET`));
}

describe('contextual text records', () => {
  it('distinguishes repeated matches by offset and location on one-based source pages', () => {
    const doc = Document.Open(buildMultiPageTextPdf([line('hit'), line('hit then hit'), line('hit')]));
    const result = doc.ExportTextRecords({ find: 'hit', pages: [3, 2, 2], contextChars: 4 });
    expect(result.version).toBe(1);
    expect(result.pages).toEqual([{ page: 2, text: 'hit then hit' }, { page: 3, text: 'hit' }]);
    expect(result.records).toMatchObject([
      { kind: 'match', page: 2, start: 0, end: 3, text: 'hit', before: '', after: ' the' },
      { kind: 'match', page: 2, start: 9, end: 12, text: 'hit', before: 'hen ', after: '' },
      { kind: 'match', page: 3, start: 0, end: 3, text: 'hit', before: '', after: '' },
    ]);
    expect(result.records[0].quads[0].slice(0, 2)).toEqual([20, 250]);
    expect(result.records[1].quads[0][0]).toBeGreaterThan(result.records[0].quads[0][2]);
    for (const record of result.records) {
      const source = result.pages.find(p => p.page === record.page)!;
      expect(source.text.slice(record.start, record.end)).toBe(record.text);
    }
  });

  it('exports Unicode words and keeps supplementary characters whole at context boundaries', () => {
    const doc = semanticPage('😀cafe\u0301 café');
    const result = doc.ExportTextRecords({ actualText: true, contextChars: 1 });
    expect(result.pages).toEqual([{ page: 1, text: '😀cafe\u0301 café' }]);
    expect(result.records).toMatchObject([
      { kind: 'word', start: 2, end: 7, text: 'cafe\u0301', before: '😀', after: ' ' },
      { kind: 'word', start: 8, end: 12, text: 'café', before: ' ', after: '' },
    ]);
    expect(result.records[0].quads[0].slice(0, 2)).toEqual([20, 250]);
    expect(JSON.parse(JSON.stringify(result))).toEqual(result);
  });

  it('quotes CSV fields with commas, double quotes, newlines and Unicode', () => {
    const text = 'café, "hi"\n😀';
    const doc = semanticPage('Avant ' + text + ' fin');
    const csv = doc.ExportTextRecordsCsv({ find: text, actualText: true, contextChars: 2 });
    expect(csv).toMatch(/^page,kind,start,end,text,before,after,quads\r\n/);
    expect(csv).toContain('1,"match",6,19,"café, ""hi""\n😀","t "," f",');
    expect(csv.endsWith('\r\n')).toBe(true);
    const [record] = doc.ExportTextRecords({ find: text, actualText: true, contextChars: 2 }).records;
    expect(csv).toContain(`,"${JSON.stringify(record.quads)}"\r\n`);
  });

  it('reports source bounds for rotated text on a rotated and cropped page', () => {
    const doc = Document.New(PageFormat.custom(300, 300));
    const page = doc.Pages[0];
    page.AddText('Turn', 130, 100, { rotate: 90, fontSize: 12 });
    page.Dict.set('CropBox', [10, 20, 280, 290]);
    page.Rotate = 270;
    const [record] = doc.ExportTextRecords({ find: 'Turn', contextChars: 0 }).records;
    expect(record).toMatchObject({ page: 1, start: 0, end: 4, before: '', after: '' });
    const [box] = record.quads;
    expect(box[0]).toBeCloseTo(118);
    expect(box[1]).toBeCloseTo(100);
    expect(box[2]).toBeCloseTo(130);
    expect(box[3]).toBeGreaterThan(120);
    const region: typeof box = [box[0], box[1], box[2] - 1, box[3]];
    expect(doc.ExportTextRecords({ find: 'Turn', region }).records).toMatchObject([{ text: 'Turn' }]);
  });

  it('advances zero-width Unicode matches and never exports half of a surrogate pair', () => {
    const doc = semanticPage('😀');
    expect(doc.ExportTextRecords({ find: /./g, actualText: true }).records).toEqual([]);
    expect(doc.ExportTextRecords({ find: /./gu, actualText: true }).records).toMatchObject([
      { start: 0, end: 2, text: '😀' },
    ]);
    expect(doc.ExportTextRecords({ find: /(?=.)|$/u, actualText: true }).records).toMatchObject([
      { start: 0, end: 0, text: '', quads: [] },
      { start: 2, end: 2, text: '', quads: [] },
    ]);
  });

  it('still finds the next valid match after rejecting a split surrogate', () => {
    const doc = semanticPage('😀a');
    expect(doc.ExportTextRecords({ find: /.[a-z]|./g, actualText: true }).records).toMatchObject([
      { start: 2, end: 3, text: 'a' },
    ]);
  });

  it('lets a legacy regex backtrack to an alternative that matches the whole character', () => {
    const doc = semanticPage('😀');
    expect(doc.ExportTextRecords({ find: /\uD83D|\uD83D\uDE00/g, actualText: true }).records).toMatchObject([
      { start: 0, end: 2, text: '😀' },
    ]);
  });

  it('uses one physical rectangle when a single glyph maps to text with a newline', () => {
    const cmap = '1 begincodespacerange <00> <FF> endcodespacerange\n'
      + '1 beginbfchar <41> <0061000A0062> endbfchar';
    const doc = Document.Open(buildToUnicodePdf('BT /F1 12 Tf 20 250 Td <41> Tj ET', cmap));
    const [phrase] = doc.ExportTextRecords({ find: 'a\nb' }).records;
    const [newline] = doc.ExportTextRecords({ find: '\n' }).records;
    expect(phrase.quads).toHaveLength(1);
    expect(newline.quads).toEqual(phrase.quads);
  });

  it('uses the same search flags and region as Page.Search', () => {
    const doc = Document.Open(buildMultiPageTextPdf([line('KEY KEYhole key')]));
    const opts = { ignoreCase: true, wholeWord: true, region: [0, 240, 98, 270] } as const;
    const records = doc.ExportTextRecords({ ...opts, region: [...opts.region], find: 'key' }).records;
    expect(records.map(r => [r.text, r.start, r.end])).toEqual([['KEY', 0, 3]]);
  });

  it('keeps empty selections and validates context length', () => {
    const doc = Document.Open(buildMultiPageTextPdf([line('word')]));
    expect(doc.ExportTextRecords({ pages: [] })).toEqual({ version: 1, pages: [], records: [] });
    expect(doc.ExportTextRecordsCsv({ pages: [] })).toBe('page,kind,start,end,text,before,after,quads\r\n');
    for (const value of [-1, 1.5, Infinity])
      expect(() => doc.ExportTextRecords({ contextChars: value })).toThrow(RangeError);
  });
});
