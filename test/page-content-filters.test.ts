import { deflateSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { Document, LoadLimits } from '../src/index.js';
import { isStream, name, type PdfDict, type PdfObject } from '../src/types.js';
import { contentPdf } from './helpers/build-hostile-pdf.js';
import { buildTextStatePdf } from './helpers/build-text-state-pdf.js';

const text = 'BT /F1 12 Tf 72 700 Td (Test) Tj ET';
const bytes = (s: string) => new TextEncoder().encode(s);

describe('indirect page content filters (y9p7)', () => {
  it.each([false, true])('reads and edits a Flate stream after reopening (indirect=%s)', indirect => {
    const doc = Document.Open(buildTextStatePdf(''));
    const filter = name('FlateDecode');
    const dict: PdfDict = new Map([['Filter', indirect ? doc.allocObject(filter) : filter]]);
    doc.Pages[0].Dict.set('Contents', doc.allocObject({
      kind: 'stream', dict, raw: new Uint8Array(deflateSync(text)),
    }));
    const saved = Document.Open(doc.Save());
    const page = saved.Pages[0];
    expect(page.Contents).toEqual(bytes(text));
    expect(page.GetText()).toBe('Test');
    expect(page.GetTextFragments().map(f => f.text)).toEqual(['Test']);
    expect(page.Search('Test')).toHaveLength(1);
    expect(page.ReplaceText('Test', 'Done')).toBe(1);
    expect(Document.Open(saved.Save()).Pages[0].GetText()).toBe('Done');
  });

  it('resolves an indirect filter array, its entries and aligned predictor parameters', () => {
    const doc = Document.Open(buildTextStatePdf(''));
    const params = new Map<string, PdfObject>([
      ['Predictor', doc.allocObject(12)], ['Columns', doc.allocObject(text.length)],
    ]);
    const dict = new Map<string, PdfObject>([
      ['Filter', doc.allocObject([name('ASCIIHexDecode'), doc.allocObject(name('FlateDecode'))])],
      ['DecodeParms', doc.allocObject([null, doc.allocObject(params)])],
    ]);
    const raw = bytes(deflateSync(Buffer.from([0, ...bytes(text)])).toString('hex') + '>');
    doc.Pages[0].Dict.set('Contents', doc.allocObject({ kind: 'stream', dict, raw }));
    const pdf = doc.Save({ compressed: true });
    const page = Document.Open(pdf).Pages[0];
    expect(page.GetText()).toBe('Test');
    expect(page.Contents).toEqual(bytes(text));
    const limited = Document.Open(pdf, { limits: LoadLimits.defaults.with({ maxFilterChain: 1 }) });
    expect(() => limited.Pages[0].GetText()).toThrowError(expect.objectContaining({ limit: 'maxFilterChain' }));
  });

  it('uses the same decoded Form for rendering, extraction and editing', () => {
    const body = '0 0 20 20 re f\n' + text;
    const doc = Document.Open(buildTextStatePdf('/Fm0 Do', body));
    const forms = doc.resolve(doc.Pages[0].Resources?.get('XObject')) as PdfDict;
    const form = doc.resolve(forms.get('Fm0'));
    if (!isStream(form)) throw new Error('Missing fixture Form');
    form.dict.set('Filter', doc.allocObject(name('FlateDecode')));
    forms.set('Fm0', doc.allocObject({ ...form, raw: new Uint8Array(deflateSync(body)) }));
    const saved = Document.Open(doc.Save());
    const page = saved.Pages[0];
    const { data, width, height } = page.ToPixels({ scale: 1 });
    const offset = ((height - 10) * width + 10) * 4;
    expect([...data.subarray(offset, offset + 4)]).toEqual([0, 0, 0, 255]);
    expect(page.GetPaths()).toHaveLength(1);
    expect(page.GetText()).toBe('Test');
    expect(page.Search('Test')).toHaveLength(1);
    page.GetTextFragments()[0].ReplaceText('Done');
    expect(Document.Open(saved.Save()).Pages[0].GetText()).toBe('Done');
  });

  it('charges the combined decoded size across streams without charging the joining newline', () => {
    const part = 'n\n'.repeat(100);
    const encoded = deflateSync(part).toString('hex') + '>';
    const pdf = contentPdf([encoded, encoded], {
      filter: '6 0 R', extraObjects: ['[/ASCIIHexDecode 7 0 R]', '/FlateDecode'],
    });
    const open = (maxContentBytes: number) =>
      Document.Open(pdf, { limits: LoadLimits.defaults.with({ maxContentBytes }) }).Pages[0];
    const limit = expect.objectContaining({ limit: 'maxContentBytes', allowed: 399 });
    expect(() => open(399).Contents).toThrowError(limit);
    expect(() => open(399).GetText()).toThrowError(limit);
    expect(open(400).Contents).toEqual(bytes(part + '\n' + part));
    expect(open(400).GetText()).toBe('');
  });
});
