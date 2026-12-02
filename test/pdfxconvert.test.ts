import { describe, it, expect } from 'vitest';
import { Document, PageFormat } from '../src/index.js';
import { isArray, isDict, isStream, isString, name } from '../src/types.js';
import { buildPdfxPdf } from './helpers/build-pdfx-pdf.js';
import type { PdfXLevel } from '../src/pdfxvalidate.js';
import type { PdfXConvertOptions } from '../src/pdfxconvert.js';

const convert = (bytes: Uint8Array, level: PdfXLevel = '4', opts?: PdfXConvertOptions) => {
  const doc = Document.Open(bytes);
  const report = doc.ConvertToPdfX(level, opts);
  return { doc, report, reopened: () => Document.Open(doc.Save()) };
};

describe('ConvertToPdfX — identification', () => {
  const targets = ['1a', '3', '4', '4p'] as const;

  it.each(targets)('assigns independent jobs distinct file IDs at %s', async (level) => {
    const input = buildPdfxPdf({ omitId: true }, level);
    const first = Document.Open(input);
    const second = Document.Open(input);
    first.ConvertToPdfX(level);
    await second.ConvertToPdfXAsync(level);
    const ids = [first, second].map(doc => Document.Open(doc.Save()).ID);
    for (const id of ids) {
      expect(id?.original).toMatch(/^[0-9A-F]{32}$/);
      expect(id?.modified).toBe(id?.original);
    }
    expect(ids[0]?.original).not.toBe(ids[1]?.original);
  });

  it.each(targets)('preserves both supplied file IDs across repeated %s conversion', (level) => {
    const input = buildPdfxPdf({}, level);
    const doc = Document.Open(input);
    const original = '00112233445566778899AABBCCDDEEFF';
    const modified = 'FFEEDDCCBBAA99887766554433221100';
    doc.trailer.set('ID', [original, modified].map(hex => ({ kind: 'string', bytes: Buffer.from(hex, 'hex') })));
    doc.ConvertToPdfX(level);
    const reopened = Document.Open(doc.Save());
    reopened.ConvertToPdfX(level);
    expect(Document.Open(reopened.Save()).ID).toEqual({ original, modified });
  });

  it('writes pdfxid and the /Info key, and the result validates', () => {
    const { report, reopened } = convert(
      buildPdfxPdf({ omitXmp: true, omitInfoVersion: true }, '3'), '3');
    expect(report.applied.map((a) => a.rule)).toContain('PdfxIdentification');
    expect(reopened().ValidatePdfX('3').Errors.map((e) => e.rule))
      .not.toContain('PdfxIdentification');
  });
});

describe('ConvertToPdfX — historical editions', () => {
  it.each([
    ['1a:2001', 'PDF/X-1:2001', 'PDF/X-1a:2001'],
    ['3:2002', 'PDF/X-3:2002', undefined],
  ] as const)('saves and reopens %s with its PDF 1.3 header and Info declarations', async (level, version, conformance) => {
    const doc = Document.New(PageFormat.A4);
    doc.catalog().set('Version', name('1.7'));
    const report = await doc.ConvertToPdfXAsync(level);
    const bytes = doc.Save();
    expect(Buffer.from(bytes.subarray(0, 8)).toString()).toBe('%PDF-1.3');
    const reopened = Document.Open(bytes);
    expect(reopened.catalog().has('Version')).toBe(false);
    expect(reopened.GetXmpRaw()).toBeUndefined();
    const info = reopened.GetMetadata();
    expect(info.custom.GTS_PDFXVersion).toBe(version);
    expect(info.custom.GTS_PDFXConformance).toBe(conformance);
    expect(info.title?.length).toBeGreaterThan(0);
    expect(info.creationDate).toBeInstanceOf(Date);
    expect(info.modDate).toBeInstanceOf(Date);
    expect(reopened.ensureInfo().get('Trapped')).toEqual(name('False'));
    expect(reopened.ID?.original).toMatch(/^[0-9A-F]{32}$/);
    expect(report.unresolved).toEqual([]);
    expect(reopened.ValidatePdfX(level).Errors).toEqual([]);
    expect(reopened.ConvertToPdfX(level).applied).toEqual([]);
    expect(reopened.Save()).toEqual(bytes);
  });

  it('preserves the title, dates, XMP, file ID and registered condition across edition changes', () => {
    const doc = Document.Open(buildPdfxPdf({ registeredNameOnly: true, conditionName: 'FOGRA39' }, '3'));
    doc.SetMetadata({ title: 'Print proof', creationDate: 'D:20010102123456Z', modDate: 'D:20020601112233Z' });
    const id = doc.ID;
    for (const level of ['1a:2001', '3:2002'] as const) {
      doc.ConvertToPdfX(level);
      const reopened = Document.Open(doc.Save());
      const info = reopened.GetMetadata();
      expect(info.title).toBe('Print proof');
      expect(info.creationDate).toEqual(new Date('2001-01-02T12:34:56Z'));
      expect(info.modDate).toEqual(new Date('2002-06-01T11:22:33Z'));
      expect(reopened.GetXmp().title).toBe('Print proof');
      expect(reopened.GetXmp().pdfxVersion).toBe(level === '1a:2001' ? 'PDF/X-1a:2001' : 'PDF/X-3:2002');
      expect(reopened.ID).toEqual(id);
      expect(Buffer.from(doc.Save()).toString('latin1')).toContain('FOGRA39');
    }
    expect(doc.GetMetadata().custom.GTS_PDFXConformance).toBeUndefined();
  });

  it.each([
    ['1a:2001', '4'], ['1a:2001', '4p'], ['3:2002', '4'], ['3:2002', '4p'],
  ] as const)('removes obsolete Info declarations when retargeting %s to %s', (source, target) => {
    const doc = Document.New(PageFormat.A4);
    doc.SetMetadata({ title: 'Proof', custom: { PressJob: '4321' } });
    expect(doc.ConvertToPdfX(source).passed).toBe(true);
    const historic = Document.Open(doc.Save());
    expect(historic.ConvertToPdfX(target, { outputProfileRef: 'https://example.com/press.icc' }).passed).toBe(true);
    const reopened = Document.Open(historic.Save());
    expect(reopened.GetXmp().pdfxVersion).toBe('PDF/X-4');
    expect(reopened.GetMetadata().custom).toEqual({ PressJob: '4321' });
    expect(reopened.GetMetadata().title).toBe('Proof');
    expect(reopened.ValidatePdfX(target).Errors).toEqual([]);
  });

  it('embeds a supplied profile in place of a registered condition', () => {
    const doc = Document.Open(buildPdfxPdf({ registeredNameOnly: true }));
    const iccProfile = { n: 4 as const, bytes: Uint8Array.of(1, 2, 3, 4), identifier: 'Press CMYK' };
    doc.ConvertToPdfX('3:2002', { iccProfile });
    const reopened = Document.Open(doc.Save());
    const intents = reopened.resolve(reopened.catalog().get('OutputIntents'));
    const intent = isArray(intents) ? reopened.resolve(intents[0]) : null;
    const profile = isDict(intent) ? reopened.resolve(intent.get('DestOutputProfile')) : null;
    expect(isStream(profile) && Array.from(profile.raw)).toEqual([1, 2, 3, 4]);
    const description = isDict(intent) ? reopened.resolve(intent.get('Info')) : null;
    expect(isString(description) && description.bytes.length).toBeGreaterThan(0);
    expect(reopened.ConvertToPdfX('3:2002', { iccProfile }).applied).toEqual([]);
  });

  it('creates distinct file identifiers and replaces a malformed pair', () => {
    const make = () => {
      const doc = Document.New(PageFormat.A4);
      doc.trailer.set('ID', [4, 8]);
      doc.ConvertToPdfX('1a:2001');
      return Document.Open(doc.Save()).ID?.original;
    };
    const first = make();
    expect(first).toMatch(/^[0-9A-F]{32}$/);
    expect(make()).not.toBe(first);
  });

  it('repairs a registered condition identifier and registry URL in place', () => {
    const doc = Document.Open(buildPdfxPdf({ registeredNameOnly: true, conditionName: ' FOGRA39 ' }));
    const intents = doc.resolve(doc.catalog().get('OutputIntents'));
    const oi = isArray(intents) ? doc.resolve(intents[0]) : null;
    if (!isDict(oi)) throw new Error('fixture lacks an output intent');
    oi.set('RegistryName', { kind: 'string', bytes: Buffer.from('http://wrong.invalid') });
    expect(doc.ConvertToPdfX('1a:2001').unresolved).toEqual([]);
    const saved = Buffer.from(doc.Save()).toString('latin1');
    expect(saved).toContain('/OutputConditionIdentifier (FOGRA39)');
    expect(saved).toContain('/RegistryName (http://www.color.org)');
  });
});

describe('ConvertToPdfX — output intent', () => {
  it('adds a registered-name intent when no profile is supplied', () => {
    const { report, reopened } = convert(buildPdfxPdf({ omitOutputIntent: true }));
    expect(report.applied.map((a) => a.rule)).toContain('OutputIntent');
    expect(reopened().ValidatePdfX('4').Errors.map((e) => e.rule)).not.toContain('OutputIntent');
  });

  it('embeds a supplied profile', () => {
    const bytes = new Uint8Array([1, 2, 3, 4]);
    const { reopened } = convert(buildPdfxPdf({ omitOutputIntent: true }), '4',
      { iccProfile: { bytes, n: 4, identifier: 'Custom CMYK' } });
    expect(reopened().ValidatePdfX('4').Errors.map((e) => e.rule)).not.toContain('OutputIntent');
  });

  it('leaves an existing conformant intent alone', () => {
    const { report } = convert(buildPdfxPdf({}));
    expect(report.applied.map((a) => a.rule)).not.toContain('OutputIntent');
  });

  it('writes the external reference form at 4p', () => {
    const { reopened } = convert(buildPdfxPdf({ omitOutputIntent: true }, '4p'), '4p',
      { outputProfileRef: 'http://example.com/fogra39.icc' });
    expect(reopened().ValidatePdfX('4p').Errors.map((e) => e.rule)).not.toContain('OutputIntent');
  });
});

describe('ConvertToPdfX — structure', () => {
  it('writes /Trapped when absent', () => {
    const { report, reopened } = convert(buildPdfxPdf({ omitTrapped: true }));
    expect(report.applied.map((a) => a.rule)).toContain('Trapped');
    expect(reopened().ValidatePdfX('4').Errors.map((e) => e.rule)).not.toContain('Trapped');
  });

  it('honours opts.trapped', () => {
    const { reopened } = convert(buildPdfxPdf({ omitTrapped: true }), '4', { trapped: 'True' });
    expect(reopened().ValidatePdfX('4').Errors.map((e) => e.rule)).not.toContain('Trapped');
  });

  it('adds a /TrimBox from the /MediaBox when absent', () => {
    const { report, reopened } = convert(buildPdfxPdf({ omitTrimBox: true }));
    expect(report.applied.map((a) => a.rule)).toContain('PageGeometry');
    expect(reopened().ValidatePdfX('4').Errors.map((e) => e.rule)).not.toContain('PageGeometry');
  });

  it('drops /ArtBox when the page also carries /TrimBox', () => {
    const { reopened } = convert(buildPdfxPdf({ bothTrimAndArt: true }));
    expect(reopened().ValidatePdfX('4').Errors.map((e) => e.rule)).not.toContain('PageGeometry');
  });

  it('removes prohibited annotations and actions', () => {
    const { report, reopened } = convert(buildPdfxPdf({ movieAnnot: true, jsAction: true }));
    const applied = report.applied.map((a) => a.rule);
    expect(applied).toContain('Annotations');
    expect(applied).toContain('Actions');
    const errors = reopened().ValidatePdfX('4').Errors.map((e) => e.rule);
    expect(errors).not.toContain('Annotations');
    expect(errors).not.toContain('Actions');
  });

  it('strips transfer functions', () => {
    const { reopened } = convert(buildPdfxPdf({ transferFunction: true }));
    expect(reopened().ValidatePdfX('4').Errors.map((e) => e.rule)).not.toContain('TransferHalftone');
  });

  it('removes layers and embedded files at 3 but not at 4', () => {
    const at3 = convert(buildPdfxPdf({ optionalContent: true, embeddedFile: true }, '3'), '3');
    const applied = at3.report.applied.map((a) => a.rule);
    expect(applied).toContain('OptionalContent');
    expect(applied).toContain('EmbeddedFiles');

    const at4 = convert(buildPdfxPdf({ optionalContent: true, embeddedFile: true }, '4'), '4');
    expect(at4.report.applied.map((a) => a.rule)).not.toContain('OptionalContent');
  });

  it('converts a defect-ridden fixture to a passing X-4 document', () => {
    const { report } = convert(buildPdfxPdf({
      omitXmp: true, omitOutputIntent: true, omitTrapped: true, omitTrimBox: true,
      omitId: true, jsAction: true, movieAnnot: true, transferFunction: true,
    }));
    expect(report.unresolved).toEqual([]);
    expect(report.passed).toBe(true);
  });
});

describe('ConvertToPdfX — what it refuses to fix', () => {
  it('reports live transparency at 1a as unresolved rather than flattening', () => {
    const { report } = convert(buildPdfxPdf({ lowAlpha: true }, '1a'), '1a');
    expect(report.unresolved.map((e) => e.rule)).toContain('Transparency');
    expect(report.passed).toBe(false);
  });

  it('leaves an annotation inside the trim area in place', () => {
    const { report } = convert(buildPdfxPdf({ annotInsideTrim: true }));
    expect(report.unresolved.map((e) => e.rule)).toContain('Annotations');
  });

  it('reports RGB content at 1a as unresolved when convertColor is off', () => {
    const { report } = convert(buildPdfxPdf({ contentColor: 'rg' }, '1a'), '1a');
    expect(report.unresolved.map((e) => e.rule)).toContain('ProhibitedColor');
  });

  it('reports a non-embeddable font as unresolved', () => {
    const { report } = convert(buildPdfxPdf({ fontEmbedded: false }));
    expect(report.unresolved.map((e) => e.rule)).toContain('FontEmbedded');
  });
});

describe('ConvertToPdfX — opt-in color conversion', () => {
  it('leaves RGB content alone by default', () => {
    const { report } = convert(buildPdfxPdf({ contentColor: 'rg' }, '1a'), '1a');
    expect(report.applied.map((a) => a.rule)).not.toContain('ProhibitedColor');
    expect(report.unresolved.map((e) => e.rule)).toContain('ProhibitedColor');
  });

  it('rewrites rg to k when convertColor is set', () => {
    const { report, reopened } = convert(buildPdfxPdf({ contentColor: 'rg' }, '1a'), '1a',
      { convertColor: true, iccProfile: { bytes: new Uint8Array([1, 2, 3, 4]), n: 4, identifier: 'CMYK' } });
    expect(report.applied.map((a) => a.rule)).toContain('ProhibitedColor');
    expect(reopened().ValidatePdfX('1a').Errors.map((e) => e.rule)).not.toContain('ProhibitedColor');
  });

  it('maps pure red to 0 1 1 0 k', () => {
    const doc = Document.Open(buildPdfxPdf({ contentColor: 'rg' }, '1a'));
    doc.ConvertToPdfX('1a', { convertColor: true });
    const text = new TextDecoder().decode(Document.Open(doc.Save()).Pages[0].Contents);
    expect(text).toContain('0 1 1 0 k');
    expect(text).not.toContain('rg');
  });

  it('leaves a document with no RGB content untouched', () => {
    const { report } = convert(buildPdfxPdf({ contentColor: 'k' }, '1a'), '1a', { convertColor: true });
    expect(report.applied.map((a) => a.rule)).not.toContain('ProhibitedColor');
  });
});
