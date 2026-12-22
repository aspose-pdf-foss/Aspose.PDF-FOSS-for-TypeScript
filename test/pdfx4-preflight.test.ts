import { describe, expect, it } from 'vitest';
import { Document, FileAttachmentAnnotation, LoadLimits, ResourceLimitError } from '../src/index.js';
import { name, type PdfDict, type PdfObject } from '../src/types.js';
import { pdfx4Probe } from './helpers/pdfx4-probes.js';
import { jp2box_rgb } from './helpers/jpx-fixtures.js';
import { buildPdfxPdf } from './helpers/build-pdfx-pdf.js';

describe('PDF/X-4 embedded files (ISO 15930-7:2010 §6.7 and §6.17)', () => {
  it.each(['control', 'catalog', 'annotation'] as const)('preserves %s through conversion', kind => {
    const doc = Document.Open(pdfx4Probe(kind).Save());
    expect(doc.ValidatePdfX('4').Errors).toEqual([]);
    expect(doc.ConvertToPdfX('4').unresolved).toEqual([]);
    const saved = Document.Open(doc.Save());
    expect(saved.GetAttachments().map(a => [...a.GetBytes()])).toEqual(kind === 'catalog' ? [[64]] : []);
    const notes = saved.Pages[0].Annotations;
    expect(notes).toHaveLength(kind === 'annotation' ? 1 : 0);
    if (kind === 'annotation') {
      expect(notes[0]).toBeInstanceOf(FileAttachmentAnnotation);
      expect([...(notes[0] as FileAttachmentAnnotation).GetBytes()]).toEqual([64]);
      notes[0].Rect = [10, 10, 30, 30];
      expect(saved.ValidatePdfX('4').Errors.map(e => e.rule)).toEqual(['Annotations']);
    }
  });

  it('leaves a missing /EF unresolved instead of deleting the file specification', () => {
    const doc = Document.Open(pdfx4Probe('external').Save());
    expect(doc.ValidatePdfX('4').Errors.map(e => e.rule)).toEqual(['EmbeddedFiles']);
    expect(doc.ConvertToPdfX('4').unresolved.map(e => e.rule)).toEqual(['EmbeddedFiles']);
    expect(Document.Open(doc.Save()).GetAttachments()).toHaveLength(1);
  });

  it.each(['4', '4p'] as const)('checks shared and annotation-only file specifications once at %s', level => {
    const doc = Document.Open(buildPdfxPdf({}, level));
    const note = doc.Pages[0].AddFileAttachment({ rect: [0, 0, 5, 5], name: 'a', bytes: new Uint8Array([64]),
      addToCatalog: level === '4' });
    expect(doc.ValidatePdfX(level).Errors).toEqual([]);
    const spec = doc.resolve(note.Dict.get('FS')) as PdfDict;
    spec.delete('Type');
    spec.set('EF', new Map());
    expect(doc.ValidatePdfX(level).Errors.map(e => e.rule)).toEqual(['EmbeddedFiles']);
  });

  it('checks a typed file specification outside the name tree', () => {
    const doc = pdfx4Probe('external');
    const file = doc.GetAttachments()[0].Dict;
    doc.catalog().delete('Names');
    expect(doc.ValidatePdfX('4').Errors).toEqual([]);
    doc.catalog().set('AF', [file]);
    expect(doc.ValidatePdfX('4').Errors.map(e => e.rule)).toEqual(['EmbeddedFiles']);
  });
});

describe('PDF/X-4 JPEG 2000 (ISO 15930-7:2010 §6.8 and §6.27)', () => {
  function withPayload(raw: Uint8Array, filter: PdfObject = name('JPXDecode')) {
    const doc = pdfx4Probe('jp2');
    const resources = doc.resolve(doc.Pages[0].Dict.get('Resources')) as PdfDict;
    const images = resources.get('XObject') as PdfDict;
    const dict = new Map(doc.Pages[0].Images[0].Dict);
    dict.set('Filter', filter);
    images.set('Ramp', doc.allocObject({ kind: 'stream', dict, raw }));
    return Document.Open(doc.Save());
  }

  it('distinguishes identical image samples in a JP2 file and a bare codestream', () => {
    for (const kind of ['jp2', 'bare'] as const) {
      const doc = Document.Open(pdfx4Probe(kind).Save());
      expect(doc.Pages[0].Images[0].Decode()).toEqual(jp2box_rgb.data);
      const expected = kind === 'jp2' ? [] : ['JPEG2000'];
      expect(doc.ValidatePdfX('4').Errors.map(e => e.rule)).toEqual(expected);
      expect(doc.ConvertToPdfX('4').unresolved.map(e => e.rule)).toEqual(expected);
    }
  });

  it('checks enumerated CIEJab behind a leading ASCIIHex filter', () => {
    const raw = pdfx4Probe('jp2').Pages[0].Images[0].Stream.raw;
    raw[76] = 19; // last byte of the enumerated colour space in colr
    const saved = withPayload(Buffer.from(Buffer.from(raw).toString('hex') + '>'), [name('ASCIIHexDecode'), name('JPXDecode')]);
    expect(saved.ValidatePdfX('4').Errors).toMatchObject([{ rule: 'JPEG2000', message: expect.stringContaining('CIEJab') }]);
  });

  it('rejects a second colour space and two colour channels', () => {
    const raw = pdfx4Probe('jp2').Pages[0].Images[0].Stream.raw;
    const extra = raw.slice(62, 77);
    extra[14] = 16;
    const two = Buffer.concat([raw.subarray(0, 77), extra, raw.subarray(77)]);
    two[35] += extra.length; // jp2h length
    expect(withPayload(two).ValidatePdfX('4').Errors.map(e => e.rule)).toEqual(['JPEG2000']);
    raw[57] = 2; // ihdr component count, no palette or opacity
    expect(withPayload(raw).ValidatePdfX('4').Errors.map(e => e.rule)).toEqual(['JPEG2000']);
  });

  it('requires a JPEG 2000 signature even when the remaining boxes parse', () => {
    const raw = pdfx4Probe('jp2').Pages[0].Images[0].Stream.raw;
    expect(withPayload(raw.subarray(12)).ValidatePdfX('4').Errors.map(e => e.rule)).toEqual(['JPEG2000']);
  });

  it('flags Crypt in the filter chain before trying to decode the image', () => {
    const doc = pdfx4Probe('jp2');
    doc.Pages[0].Images[0].Dict.set('Filter', [name('Crypt'), name('JPXDecode')]);
    expect(doc.ValidatePdfX('4').Errors.map(e => e.rule)).toEqual(['Filters']);
  });

  it('reports malformed boxes as findings and propagates limits', () => {
    const doc = pdfx4Probe('jp2');
    doc.Pages[0].Images[0].Stream.raw[32] = 127; // oversized jp2h
    expect(doc.ValidatePdfX('4').Errors.map(e => e.rule)).toEqual(['JPEG2000']);
    const limited = Document.Open(doc.Save(), { limits: LoadLimits.defaults.with({ maxImagePixels: 255 }) });
    expect(() => limited.ValidatePdfX('4')).toThrow(ResourceLimitError);
  });
});
