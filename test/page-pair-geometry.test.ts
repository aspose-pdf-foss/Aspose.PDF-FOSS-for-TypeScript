import { describe, expect, it } from 'vitest';
import { Document } from '../src/document.js';
import { measurePairPage } from '../src/pagegaps.js';
import { streamOf } from '../src/pagecontent.js';
import { isDict, name } from '../src/types.js';
import { buildTextStatePdf } from './helpers/build-text-state-pdf.js';

const line = (y: number, x = 70) => `BT /F2 10 Tf ${x} ${y} Td (ABC) Tj ET`;
const pageWith = (ops: string) => Document.Open(buildTextStatePdf(ops));

describe('adjacent page text geometry', () => {
  it('measures rows in crop coordinates across scaled graphics saves and source streams', () => {
    const doc = pageWith(''), page = doc.Pages[0];
    page.CropBox = [20, 10, 620, 810];
    page.Dict.set('Contents', ['q 2 0 0 2 10 20 cm /F2 10 Tf 2 Ts', 'BT 30 180 Td (AB) Tj [(C)] TJ ET Q', line(300)]
      .map(s => doc.allocObject(streamOf(new TextEncoder().encode(s)))));
    const measured = measurePairPage(doc, page);
    expect(measured).toMatchObject({ body: [20, 90, 620, 730], rows: [[70, 384, 106, 404], [70, 300, 88, 310]] });
    if (typeof measured !== 'string')
      expect(measured.sources.map(s => s.ops.filter(op => op.operator === 'Tf').length)).toEqual([1, 0, 1]);
  });

  it('measures descenders below the advance box and records the content budget', () => {
    const ops = 'BT /F1 110 Tf 70 400 Td (gggggg) Tj ET';
    const doc = pageWith(ops), measured = measurePairPage(doc, doc.Pages[0]);
    if (typeof measured === 'string') throw new Error(measured);
    expect(measured.rows[0][1]).toBe(400);
    expect(measured.ink?.[1]).toBeLessThan(380);
    expect(measured.ink?.[3]).toBeLessThan(470);
    expect(measured.byteLengths).toEqual([ops.length]);
    expect(measured.tokens).toBe(10);
  });

  it('detects printed descenders crossing the body floor with their baseline still inside', () => {
    const doc = pageWith('BT /F1 30 Tf 70 82 Td (g) Tj ET');
    expect(measurePairPage(doc, doc.Pages[0])).toBe('page-chrome');
    expect(doc.Pages[0].AnalyzeGaps().skipped).toEqual([{ reason: 'ambiguous-spacing' }]);
  });

  it('refuses to estimate ink for a non-embedded custom face', () => {
    const doc = pageWith(line(500)), page = doc.Pages[0];
    const fonts = doc.resolve(page.Resources?.get('Font'));
    const font = isDict(fonts) && doc.resolve(fonts.get('F2'));
    if (!isDict(font)) throw new Error('fixture font missing');
    font.set('BaseFont', name('CustomMetrics'));
    expect(measurePairPage(doc, page)).toBe('complex-content');
  });

  it.each([
    ['page-chrome', line(750)],
    ['page-chrome', line(30)],
    ['page-chrome', line(500) + ' /Artifact BMC EMC'],
    ['complex-layout', line(500) + ' ' + line(500, 300)],
    ['complex-layout', 'q 0 1 -1 0 600 0 cm ' + line(400) + ' Q'],
    ['complex-content', 'BT /F2 10 Tf 70 500 Td (   ) Tj ET'],
    ['complex-content', '3 Tr ' + line(500)],
    ['complex-content', '0 Tz ' + line(500)],
    ['complex-content', '1 2 cm ' + line(500)],
    ['complex-content', '0 /Blue 0 rg ' + line(500)],
    ['complex-content', line(500) + ' 20 30 40 50 re f'],
    ['complex-content', 'BT 70 500 Td (uninitialized) Tj ET'],
    ['complex-content', 'q ' + line(500) + ' Q BT 70 450 Td (uninitialized) Tj ET'],
  ])('refuses %s for %s', (reason, ops) => {
    const doc = pageWith(ops);
    expect(measurePairPage(doc, doc.Pages[0])).toBe(reason);
  });

  it('refuses an array with a non-stream entry, even alongside readable rows', () => {
    const doc = pageWith(line(500)), page = doc.Pages[0];
    page.Dict.set('Contents', [page.Dict.get('Contents')!, 42]);
    expect(measurePairPage(doc, page)).toBe('complex-content');
  });

  it('refuses a second stream with unreadable compressed data', () => {
    const doc = pageWith(line(500)), page = doc.Pages[0], saved = page.Dict.get('Contents')!;
    const broken = streamOf(new Uint8Array([0x41]));
    broken.dict.set('Filter', name('FlateDecode'));
    page.Dict.set('Contents', [saved, doc.allocObject(broken)]);
    expect(measurePairPage(doc, page)).toBe('complex-content');
  });

  it.each(['unknown subtype', 'missing base font', 'missing Type0 descendant'])('refuses a font with %s', defect => {
    const doc = pageWith(line(500)), page = doc.Pages[0];
    const fonts = doc.resolve(page.Resources?.get('Font'));
    const font = isDict(fonts) && doc.resolve(fonts.get('F2'));
    if (!isDict(font)) throw new Error('fixture font missing');
    if (defect === 'missing base font') font.delete('BaseFont');
    else font.set('Subtype', name(defect === 'unknown subtype' ? 'Unknown' : 'Type0'));
    expect(measurePairPage(doc, page)).toBe('complex-content');
  });
});
