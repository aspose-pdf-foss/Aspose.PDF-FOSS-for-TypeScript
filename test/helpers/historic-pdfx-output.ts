import { readFileSync } from 'node:fs';
import { Document } from '../../src/document.js';
import { decodeStream } from '../../src/filters.js';
import { isArray, isDict, isStream, name, type PdfDict } from '../../src/types.js';

export type HistoricTarget = '1a:2001' | '3:2002';
export type HistoricSource = 'ghostscript' | 'authored';

/** Recreate the exact bytes submitted to independent preflight. The external
 * producer's input contains subset fonts, CMYK vector art and a gray wedge. */
export function historicOutput(target: HistoricTarget, source: HistoricSource): Uint8Array {
  const file = target === '1a:2001' ? 'ghostscript-x1a.pdf' : 'ghostscript-x3.pdf';
  const original = Document.Open(readFileSync(new URL('../fixtures/pdfx/' + file, import.meta.url)));
  if (source === 'ghostscript') {
    const report = original.ConvertToPdfX(target);
    if (!report.passed) throw new Error(JSON.stringify(report.unresolved));
    return original.Save();
  }

  const intents = original.resolve(original.catalog().get('OutputIntents'));
  const intent = isArray(intents) ? original.resolve(intents[0]) : undefined;
  const profile = isDict(intent) ? original.resolve(intent.get('DestOutputProfile')) : undefined;
  if (!isStream(profile)) throw new Error('Expected the embedded Ghostscript CMYK profile');

  const doc = Document.New();
  // Fix the job's identity and dates so CI can reproduce the preflighted bytes.
  const identifier = { kind: 'string' as const, bytes: Buffer.from('historic-press01') };
  doc.trailer.set('ID', [identifier, identifier]);
  const date = 'D:20260102030405Z';
  doc.SetMetadata({ title: 'Two-page press proof', creationDate: date, modDate: date });
  for (const width of [72, 144]) {
    const { page } = doc.AddPage();
    if (target === '1a:2001') {
      page.Graphics().setFillColor([0.75, 0.25, 0.5]).rect(36, 36, width, 18).fill().apply();
    } else {
      // X-3 permits calibrated Lab process color alongside the CMYK print condition.
      const lab: PdfDict = new Map([['WhitePoint', [0.9642, 1, 0.8249]]]);
      page.Dict.set('Resources', new Map([['ColorSpace', new Map([['Swatch', [name('Lab'), lab]]])]]));
      const raw = Buffer.from(`/Swatch cs 50 10 5 sc 36 36 ${width} 18 re f\n`);
      page.Dict.set('Contents', doc.allocObject({ kind: 'stream', dict: new Map(), raw }));
    }
  }
  const report = doc.ConvertToPdfX(target, {
    iccProfile: { bytes: decodeStream(profile), n: 4, identifier: 'Custom CMYK' },
    convertColor: target === '1a:2001',
  });
  if (!report.passed) throw new Error(JSON.stringify(report.unresolved));
  return doc.Save();
}
