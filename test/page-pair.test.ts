import { describe, expect, it } from 'vitest';
import { Document } from '../src/document.js';
import { buildTextStatePdf } from './helpers/build-text-state-pdf.js';
import { isDict, name } from '../src/types.js';
import { LoadLimits } from '../src/loadlimits.js';
import { ResourceLimitError } from '../src/errors.js';

const line = (y: number, label: string, font = 'F1', x = 70) =>
  `BT /${font} 12 Tf ${x} ${y} Td (${label}) Tj ET`;
const single = (ops: string) => Document.Open(buildTextStatePdf(ops));
const pair = (first: string, second: string) => Document.Merge(single(first), single(second));

describe('adjacent page compaction', () => {
  it('previews, then folds an entire page with a conflicting font name and a live link into its predecessor', () => {
    const doc = pair(line(650, 'First'), line(550, 'Second'));
    const fonts = doc.resolve(doc.Pages[1].Resources!.get('Font'));
    if (!isDict(fonts)) throw new Error('fixture fonts');
    fonts.set('F1', fonts.get('F2')!);
    doc.SetNamedDestination('second', { page: 2, view: { type: 'XYZ', left: 70, top: 562, zoom: null } });
    doc.Pages[1].AddLink({ rect: [70, 550, 108, 562], action: { type: 'uri', uri: 'https://example.org/' } });
    const before = doc.Save();
    const preview = doc.AnalyzePagePair(1);
    expect(preview).toMatchObject({ firstPage: 1, secondPage: 2, shiftY: 82 });
    expect(doc.Save()).toEqual(before);
    expect(doc.CompactPagePair(1)).toEqual(preview);
    const reopened = Document.Open(doc.Save());
    expect(reopened.Pages).toHaveLength(1);
    const [page] = reopened.Pages;
    expect(page.GetTextFragments().map(f => f.text)).toEqual(['First', 'Second']);
    expect(page.Annotations[0].Rect).toEqual([70, 632, 108, 644]);
    expect(page.Annotations[0]).toMatchObject({ Action: { type: 'uri', uri: 'https://example.org/' } });
    expect(reopened.GetNamedDestinations()[0].dest).toMatchObject({ page: 1, view: { type: 'XYZ', top: 644 } });
    const reference = single(line(650, 'First') + '\n' + line(632, 'Second', 'F2'));
    expect(Buffer.compare(page.ToImage(), reference.Pages[0].ToImage())).toBe(0);
  });

  it('leaves both pages byte-identical when only a prefix fits', () => {
    const doc = pair(line(160, 'First'), line(650, 'Second') + '\n' + line(450, 'Third'));
    const before = doc.Save();
    expect(doc.CompactPagePair(1).skipped).toBe('insufficient-space');
    expect(doc.Save()).toEqual(before);
  });

  it('clears the ink below a large descender when positioning the donor', () => {
    const doc = pair('BT /F1 110 Tf 70 400 Td (gggggg) Tj ET', line(550, 'AAAA'));
    const report = doc.CompactPagePair(1);
    expect(report.shiftY).toBeLessThan(-185);
    const reopened = Document.Open(doc.Save());
    expect(reopened.Pages).toHaveLength(1);
    expect(reopened.Pages[0].GetTextFragments()[1].quad[1]).toBeCloseTo(550 + report.shiftY!);
  });

  it('can compact a later pair again, keeping earlier content and incoming links usable', () => {
    const doc = Document.Merge(...['Cover', 'Alpha', 'Bravo', 'Charlie'].map(label => single(line(650, label))));
    doc.Pages[0].AddLink({ rect: [70, 650, 104, 662], action: { type: 'goto', page: 4 } });
    const cover = doc.Pages[0].ToImage();
    expect(doc.CompactPagePair(2).skipped).toBeUndefined();
    expect(doc.CompactPagePair(2).skipped).toBeUndefined();
    const result = Document.Open(doc.Save());
    expect(result.Pages).toHaveLength(2);
    expect(result.Pages[1].GetTextFragments().map(f => f.text)).toEqual(['Alpha', 'Bravo', 'Charlie']);
    expect(result.Pages[0].Annotations[0]).toMatchObject({ Action: { type: 'goto', page: 2 } });
    expect(Buffer.compare(cover, result.Pages[0].ToImage())).toBe(0);
    expect(result.ValidateNavigation().Issues).toEqual([]);
  });

  it('rechecks live tagging after a successful preview', () => {
    const doc = pair(line(650, 'First'), line(620, 'Second'));
    expect(doc.AnalyzePagePair(1).skipped).toBeUndefined();
    doc.catalog().set('StructTreeRoot', new Map([['Type', name('StructTreeRoot')]]));
    const before = doc.Save();
    expect(doc.CompactPagePair(1).skipped).toBe('tagged-geometry');
    expect(doc.Save()).toEqual(before);
  });

  it('rejects invalid pair numbers before editing', () => {
    const doc = pair(line(650, 'First'), line(620, 'Second'));
    for (const n of [0, 1.5, 2, NaN]) expect(() => doc.CompactPagePair(n)).toThrow(RangeError);
  });

  it('keeps content inside the physical page when the declared crop extends below it', () => {
    const doc = pair(line(405, 'First'), line(550, 'Second'));
    for (const p of doc.Pages) {
      p.MediaBox = [0, 400, 612, 792];
      p.CropBox = [0, 0, 612, 792];
    }
    const before = doc.Save();
    expect(doc.CompactPagePair(1).skipped).toBe('complex-layout');
    expect(doc.Save()).toEqual(before);
  });

  it('preserves a viewer print range that refers to the second page by number', () => {
    const doc = pair(line(650, 'First'), line(550, 'Second'));
    doc.SetViewerPreferences({ printPageRange: [[2, 2]] });
    const before = doc.Save();
    expect(doc.CompactPagePair(1).skipped).toBe('page-features');
    expect(doc.Save()).toEqual(before);
  });

  it('respects distinct print boundaries and presentation navigation on other pages', () => {
    const doc = pair(line(405, 'First'), line(550, 'Second'));
    for (const p of doc.Pages) p.TrimBox = [0, 400, 612, 792];
    expect(doc.CompactPagePair(1).skipped).toBe('page-features');
    for (const p of doc.Pages) p.Dict.delete('TrimBox');
    expect(doc.AnalyzePagePair(1).skipped).toBeUndefined();
    doc.AddPage().page.Dict.set('PresSteps', new Map());
    const before = doc.Save();
    expect(doc.CompactPagePair(1).skipped).toBe('page-features');
    expect(doc.Save()).toEqual(before);
  });

  it.each([{ maxContentBytes: 64 }, { maxContentTokens: 20 }])('preflights the combined content limit %o', limits => {
    const bytes = pair(line(650, 'First'), line(550, 'Second')).Save();
    const doc = Document.Open(bytes, { limits: LoadLimits.defaults.with(limits) });
    const before = doc.Save();
    for (const page of doc.Pages) expect(page.GetText()).toBeTruthy();
    expect(() => doc.AnalyzePagePair(1)).toThrow(ResourceLimitError);
    expect(() => doc.CompactPagePair(1)).toThrow(ResourceLimitError);
    expect(doc.Save()).toEqual(before);
  });
});
