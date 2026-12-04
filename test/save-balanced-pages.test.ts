import { mkdtempSync, rmSync, rmdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { Document, UnsupportedFeatureError, verifyLinearization } from '../src/index.js';
import { isArray, isDict, ref } from '../src/types.js';
import { buildClassicPdf } from './helpers/build-pdf.js';
import { buildRawPdf } from './helpers/build-page-tree-pdf.js';
import { buildSigner } from './helpers/build-signer.js';

const pageCount = 130;
const openFlat = () => Document.Open(buildClassicPdf(pageCount, { rotate: 90 }));
const balanced = { balancePageTree: true } as const;

function rootWidth(doc: Document): number {
  const root = doc.resolve(doc.catalog().get('Pages'));
  const kids = isDict(root) ? doc.resolve(root.get('Kids')) : undefined;
  if (!isArray(kids)) throw new Error('expected root page-tree children');
  return kids.length;
}

describe('opting into balanced page-tree output', () => {
  it.each([
    ['classic', {}], ['compressed', { compressed: true }], ['linearized', { linearized: true }],
    ['encrypted', { encrypt: { userPassword: 'pages' }, compressed: true }],
  ] as const)('balances %s output while preserving subsequent saves and live pages', (mode, options) => {
    const doc = openFlat();
    const last = doc.Pages[pageCount - 1];
    const bytes = doc.Save({ ...balanced, ...options });
    const result = Document.Open(bytes, mode === 'encrypted' ? { password: 'pages' } : {});
    expect(rootWidth(result)).toBeLessThan(pageCount);
    expect(result.Pages).toHaveLength(pageCount);
    expect(result.Pages[pageCount - 1].GetText()).toBe('Page 130');
    expect(result.Pages[0].Rotate).toBe(90);
    if (mode === 'linearized') expect(verifyLinearization(bytes)).toEqual({ linearized: true, errors: [] });
    expect(doc.Pages[pageCount - 1]).toBe(last);
    expect(rootWidth(doc)).toBe(pageCount);
    expect(rootWidth(Document.Open(doc.Save()))).toBe(pageCount);
  });

  it('uses the same layout through SaveAsync and WriteTo', async () => {
    const doc = openFlat();
    const expected = rootWidth(Document.Open(await doc.SaveAsync(balanced)));
    expect(expected).toBeLessThan(pageCount);
    const dir = mkdtempSync(join(tmpdir(), 'balanced-pages-'));
    const file = join(dir, 'balanced.pdf');
    try {
      doc.WriteTo(file, balanced);
      expect(rootWidth(Document.OpenFile(file))).toBe(expected);
    } finally {
      rmSync(file, { force: true });
      rmdirSync(dir);
    }
  });

  it.each([false, true])('keeps a missing object null after assigning new object numbers (linearized %s)', linearized => {
    const doc = openFlat();
    // The source ends at object 262. Adding tree nodes extends the output past 263.
    doc.catalog().set('MissingTarget', ref(263));
    const out = Document.Open(doc.Save({ ...balanced, linearized }));
    expect(out.resolve(out.catalog().get('MissingTarget'))).toBeNull();
  });

  it.each([false, true])('carries inherited boxes and resources onto linearized leaves past null attributes (balanced %s)', balancePageTree => {
    const doc = Document.Open(buildRawPdf([
      '<< /Type /Catalog /Pages 2 0 R >>',
      '<< /Type /Pages /Kids [3 0 R] /Count 1 /MediaBox [0 0 200 300] /Rotate 90 /Resources << /Marker 5 >> >>',
      '<< /Type /Pages /Parent 2 0 R /Kids [4 0 R] /Count 1 /MediaBox null /Rotate 99 0 R /Resources null >>',
      '<< /Type /Page /Parent 3 0 R /Rotate null /Resources 99 0 R >>',
    ]));
    const bytes = doc.Save({ linearized: true, balancePageTree });
    const page = Document.Open(bytes).Pages[0];
    expect(page.MediaBox).toEqual([0, 0, 200, 300]);
    expect(page.Rotate).toBe(90);
    expect(page.Resources?.get('Marker')).toBe(5);
  });

  it('rejects balancing an incremental revision and permits an explicit false', () => {
    const bytes = buildClassicPdf(2);
    const doc = Document.Open(bytes);
    expect(() => doc.Save({ ...balanced, incremental: true })).toThrow(/balancePageTree/);
    expect(doc.Save({ balancePageTree: false, incremental: true })).toEqual(doc.Save({ incremental: true }));
  });

  it('can cancel while building the output tree and retry on the same document', async () => {
    const doc = openFlat();
    const controller = new AbortController();
    const reason = new Error('stop tree rebuild');
    await expect(doc.SaveAsync({
      ...balanced, signal: controller.signal,
      onProgress: p => { if (p.phase?.startsWith('balance')) controller.abort(reason); },
    })).rejects.toBe(reason);
    expect(rootWidth(doc)).toBe(pageCount);
    expect(rootWidth(Document.Open(doc.Save(balanced)))).toBeLessThan(pageCount);
  });

  it('rejects changes to sealed signature bytes and to an implicit incremental save', async () => {
    const doc = Document.Open(buildClassicPdf(1));
    await doc.Sign(buildSigner({ type: 'ec' }));
    const signed = doc.Save();
    expect(() => doc.Save(balanced)).toThrow(UnsupportedFeatureError);
    await expect(doc.SaveAsync(balanced)).rejects.toThrow(/balancePageTree/);
    expect(doc.Save()).toEqual(signed);
    expect(() => Document.Open(signed).Save(balanced)).toThrow(/incremental: false/);
  });
});
