import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { Document } from '../src/index.js';
import { name, type PdfDict, type PdfObject, type PdfStream } from '../src/types.js';
import { buildPdfxPdf, type PdfxOptions } from './helpers/build-pdfx-pdf.js';

type Edition = '1a:2001' | '3:2002';
const pdfString = (s: string) => ({ kind: 'string' as const, bytes: new TextEncoder().encode(s) });
const real = (file: string) => Document.Open(readFileSync(new URL(`./fixtures/pdfx/${file}.pdf`, import.meta.url)));

function historic(level: Edition, opts: PdfxOptions = {}): Document {
  const doc = Document.Open(buildPdfxPdf({
    headerVersion: '1.3', omitXmp: true, registeredNameOnly: true, ...opts,
  }, level === '1a:2001' ? '1a' : '3'));
  const info = doc.ensureInfo();
  info.set('GTS_PDFXVersion', pdfString(level === '1a:2001' ? 'PDF/X-1:2001' : 'PDF/X-3:2002'));
  if (level === '1a:2001') info.set('GTS_PDFXConformance', pdfString('PDF/X-1a:2001'));
  info.set('CreationDate', pdfString('D:20021201'));
  info.set('ModDate', pdfString('D:20021201'));
  return doc;
}

const errors = (doc: Document, level: Edition) => doc.ValidatePdfX(level).Errors.map((e) => e.rule);
const intent = (doc: Document) => doc.resolve((doc.resolve(doc.catalog().get('OutputIntents')) as PdfDict[])[0]) as PdfDict;
function setContent(doc: Document, content: string): void {
  const raw = new TextEncoder().encode(content);
  doc.Pages[0].Dict.set('Contents', doc.allocObject({ kind: 'stream', dict: new Map(), raw }));
}

describe('edition-specific PDF/X validation', () => {
  it.each(['1a:2001', '3:2002'] as const)('accepts a correctly identified %s with no XMP', (level) => {
    const doc = historic(level);
    expect(doc.ValidatePdfX(level).Issues).toEqual([]);
    expect(doc.ValidatePdfX(level === '1a:2001' ? '1a' : '3').Errors).toEqual([]);
  });

  it.each(['1a:2001', '3:2002'] as const)('requires the requested edition for %s', (level) => {
    const doc = historic(level);
    doc.ensureInfo().set('GTS_PDFXVersion', pdfString(level === '1a:2001' ? 'PDF/X-1a:2003' : 'PDF/X-3:2003'));
    expect(errors(doc, level)).toContain('PdfxIdentification');
  });

  it.each([undefined, 'PDF/X-1:2001'])('rejects X-1 conformance %s when X-1a was requested', (conformance) => {
    const doc = historic('1a:2001');
    if (conformance) doc.ensureInfo().set('GTS_PDFXConformance', pdfString(conformance));
    else doc.ensureInfo().delete('GTS_PDFXConformance');
    const finding = doc.ValidatePdfX('1a:2001').Errors.find((e) => e.rule === 'PdfxIdentification');
    expect(finding?.message).toContain('GTS_PDFXConformance');
    expect(doc.ValidatePdfX('1a').Passed).toBe(false);
  });

  it('distinguishes the registered CMYK condition from an unknown spelling on real X-3 files', () => {
    expect(real('ghostscript-x3').ValidatePdfX('3:2002').Issues).toEqual([]);
    expect(real('ghostscript-x3-registered').ValidatePdfX('3:2002').Issues).toEqual([]);
    expect(errors(real('ghostscript-x3-noicc'), '3:2002')).toEqual(['OutputIntent']);
  });

  it('reports both identification keys on Ghostscript’s historical single-key spelling', () => {
    const doc = real('ghostscript-x1a');
    expect(doc.ValidatePdfX('1a').Errors).toEqual([]);
    const issues = doc.ValidatePdfX('1a:2001').Errors;
    expect(issues).toHaveLength(2);
    expect(issues.map((e) => e.message)).toEqual([
      expect.stringContaining('GTS_PDFXVersion'), expect.stringContaining('GTS_PDFXConformance'),
    ]);
  });

  it.each(['1a:2001', '3:2002'] as const)('checks the actual features independent of the version numbers for %s', (level) => {
    const doc = historic(level, { headerVersion: '1.7' });
    doc.catalog().set('Version', name('1.7'));
    expect(doc.ValidatePdfX(level).Issues).toEqual([]);
    const image: PdfStream = { kind: 'stream', raw: Uint8Array.of(0), dict: new Map([['Filter', name('JBIG2Decode')]]) };
    doc.allocObject(image);
    expect(errors(doc, level)).toContain('Filters');
    expect(errors(historic(level, { transparencyGroup: true, lowAlpha: true }), level)).toContain('Transparency');
  });

  it.each(['1a:2001', '3:2002'] as const)('requires title and PDF dates in %s Info', (level) => {
    const doc = historic(level);
    const info = doc.ensureInfo();
    info.set('Title', pdfString('  '));
    info.set('CreationDate', pdfString('D:20020231'));
    info.delete('ModDate');
    const issues = doc.ValidatePdfX(level).Errors.filter((e) => e.rule === 'DocumentInfo');
    for (const key of ['Title', 'CreationDate', 'ModDate']) {
      expect(issues.some((e) => e.message.includes('/' + key))).toBe(true);
    }
  });

  it('requires a pair of byte strings in the trailer ID', () => {
    const doc = historic('3:2002');
    doc.trailer.set('ID', [4, 8]);
    expect(errors(doc, '3:2002')).toContain('FileID');
    doc.trailer.set('ID', [pdfString(''), pdfString('abc')]);
    expect(errors(doc, '3:2002')).toContain('FileID');
  });

  it.each(['1a:2001', '3:2002'] as const)('rejects a stream-only cross-reference table, repaired on full save for %s', (level) => {
    const compressed = Document.Open(historic(level).Save({ compressed: true }));
    expect(errors(compressed, level)).toContain('Version');
    expect(compressed.ConvertToPdfX(level).unresolved.map(e => e.rule)).toEqual([]);
    expect(errors(Document.Open(compressed.Save()), level)).toEqual([]);
  });

  it.each([
    [1, 'rg'], [1, 'k'], [3, 'g'],
  ] as const)('rejects device colors incompatible with a %i-component output profile (%s)', (iccN, contentColor) => {
    const doc = historic('3:2002', { registeredNameOnly: false, iccN, contentColor });
    expect(errors(doc, '3:2002')).toContain('ColorWithoutIntent');
  });

  it('enforces the X-1a color and CMYK output restrictions', () => {
    const doc = historic('1a:2001', { contentColor: 'rg', registeredNameOnly: false, iccN: 1 });
    expect(errors(doc, '1a:2001')).toContain('ProhibitedColor');
    expect(errors(doc, '1a:2001')).toContain('OutputIntentColor');
  });

  it.each(['1a:2001', '3:2002'] as const)('requires a valid registered condition or embedded output profile at %s', (level) => {
    const doc = historic(level);
    intent(doc).delete('RegistryName');
    expect(errors(doc, level)).toContain('OutputIntent');
    expect(errors(historic(level, { conditionName: 'IFRA30' }), level)).toContain('OutputIntent');
    expect(errors(historic(level, { registeredNameOnly: false }), level)).toContain('OutputIntent'); // truncated ICC
    expect(errors(historic(level, { externalProfileRef: true }), level)).toContain('OutputIntent');
  });

  it('requires an embedded output profile for color-managed X-3 data and rejects unmanaged RGB for a CMYK condition', () => {
    expect(errors(historic('3:2002', { iccBasedSpace: true }), '3:2002')).toContain('OutputIntent');
    expect(errors(historic('3:2002', { contentColor: 'rg' }), '3:2002')).toContain('ColorWithoutIntent');
  });

  it('requires a description for a custom condition even when its output profile is embedded', () => {
    const doc = real('ghostscript-x3');
    const oi = intent(doc);
    oi.delete('Info');
    expect(doc.ValidatePdfX('3:2002').Errors.map(e => e.message)).toEqual([expect.stringContaining('/Info')]);
    oi.set('OutputConditionIdentifier', pdfString('CGATS TR 001'));
    expect(doc.ValidatePdfX('3:2002').Errors).toEqual([]);
  });

  it('resolves the selected image color space, including Indexed bases and spot alternates', () => {
    const doc = historic('1a:2001');
    const resources = doc.resolve(doc.Pages[0].Resources) as PdfDict;
    const colors: PdfDict = new Map([['C', [name('Indexed'), [name('Separation'), name('Ink'), [name('Lab'), new Map()], new Map()], 0, pdfString('x')]]]);
    resources.set('ColorSpace', colors);
    const dict: PdfDict = new Map([['Subtype', name('Image')], ['ColorSpace', name('C')]]);
    resources.set('XObject', new Map([['Photo', doc.allocObject({ kind: 'stream', dict, raw: Uint8Array.of(0) })]]));
    setContent(doc, '/Photo Do');
    expect(errors(doc, '1a:2001')).toContain('ProhibitedColor');
    expect(errors(doc, '3:2002')).toContain('OutputIntent');
    colors.set('C', [name('Indexed'), name('DeviceCMYK'), 0, pdfString('xxxx')]);
    expect(doc.ValidatePdfX('1a:2001').Errors).toEqual([]);
  });

  it('allows DeviceRGB mapped by a colorimetric DefaultRGB at X-3 with an embedded CMYK profile', () => {
    const doc = real('ghostscript-x3');
    const resources = doc.resolve(doc.Pages[0].Resources) as PdfDict;
    resources.set('ColorSpace', new Map<string, PdfObject>([['DefaultRGB', [name('CalRGB'), new Map()]]]));
    setContent(doc, '1 0 0 rg 0 0 10 10 re f');
    expect(doc.ValidatePdfX('3:2002').Errors).toEqual([]);
    resources.delete('ColorSpace');
    expect(errors(doc, '3:2002')).toContain('ColorWithoutIntent');
  });

  it('resolves /G in the resource dictionary except when it abbreviates DeviceGray in an inline image', () => {
    const doc = historic('1a:2001');
    const resources = doc.resolve(doc.Pages[0].Resources) as PdfDict;
    resources.set('ColorSpace', new Map<string, PdfObject>([['G', [name('Lab'), new Map()]]]));
    const dict: PdfDict = new Map([['Subtype', name('Image')], ['ColorSpace', name('G')]]);
    resources.set('XObject', new Map([['Photo', doc.allocObject({ kind: 'stream', dict, raw: Uint8Array.of(0) })]]));
    for (const content of ['/G cs 50 0 0 sc 0 0 1 1 re f', '/Photo Do']) {
      setContent(doc, content);
      expect(errors(doc, '1a:2001'), content).toContain('ProhibitedColor');
    }
    setContent(doc, 'BI /W 1 /H 1 /BPC 8 /CS /G ID x EI');
    expect(errors(doc, '1a:2001')).toEqual([]);
  });

  it('detects an image soft mask and inline JBIG2 independently of the declared PDF version', () => {
    const doc = historic('3:2002');
    const mask = doc.allocObject({ kind: 'stream', dict: new Map(), raw: Uint8Array.of(128) });
    const dict = new Map<string, PdfObject>([['Subtype', name('Image')], ['SMask', mask]]);
    doc.allocObject({ kind: 'stream', dict, raw: Uint8Array.of(0) });
    setContent(doc, 'BI /W 1 /H 1 /BPC 1 /CS /G /F /JBIG2Decode ID x EI');
    expect(errors(doc, '3:2002')).toEqual(expect.arrayContaining(['Filters', 'Transparency']));
  });
});
