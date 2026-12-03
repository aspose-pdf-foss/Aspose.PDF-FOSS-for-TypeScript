import { describe, expect, it } from 'vitest';
import { Document, LoadLimits, ResourceLimitError } from '../src/index.js';
import { encodeStream } from '../src/filters.js';
import type { PdfArray, PdfDict } from '../src/types.js';
import { buildXfaPdf } from './helpers/build-xfa-pdf.js';

const datasets = '<datasets><data><part>abc</part></data></datasets>';
const fixture = () => buildXfaPdf({ template: '', datasets });

describe('XFA dataset write limits', () => {
  it('refuses an edited stream whose dictionary and payload together exceed the object limit', () => {
    const doc = Document.Open(fixture(), { limits: LoadLimits.defaults.with({ maxObjectBytes: 220 }) });
    const before = doc.Save();
    // The resulting 212-byte XML fits, but its stream header and dictionary do not.
    expect(() => doc.SetXfaDatasetValue('part[0]', 'x'.repeat(165))).toThrow(ResourceLimitError);
    expect(doc.Save()).toEqual(before);
  });

  it('keeps the edited value readable after decoding the original packet used up its budget', () => {
    const form = Document.Open(fixture());
    const acro = form.resolve(form.catalog().get('AcroForm')) as PdfDict;
    const packets = form.resolve(acro.get('XFA')) as PdfArray;
    packets[1] = form.allocObject(encodeStream(Buffer.from(datasets), 'FlateDecode'));
    const limits = LoadLimits.defaults.with({ maxTotalDecodedBytes: datasets.length });
    const doc = Document.Open(form.Save(), { limits });
    expect(doc.GetXfaDatasetFields()[0].value).toBe('abc');
    doc.SetXfaDatasetValue('part[0]', 'xyz');
    expect(doc.GetXfaDatasetFields()[0].value).toBe('xyz');
    expect(Document.Open(doc.Save({ incremental: true }), { limits }).GetXfaDatasetFields()[0].value).toBe('xyz');
  });

  it('refuses a shared stream that needs a new object when the source has used every xref row', () => {
    const form = Document.Open(fixture());
    const acro = form.resolve(form.catalog().get('AcroForm')) as PdfDict;
    const packets = form.resolve(acro.get('XFA')) as PdfArray;
    form.catalog().set('OriginalPacket', packets[1]);
    const doc = Document.Open(form.Save(), { limits: LoadLimits.defaults.with({ maxObjects: 7 }) });
    const before = doc.Save();
    expect(() => doc.SetXfaDatasetValue('part[0]', 'xyz')).toThrow(ResourceLimitError);
    expect(doc.Save()).toEqual(before);
  });
});
