import { describe, expect, it } from 'vitest';
import { Document, LoadLimits, ResourceLimitError } from '../src/index.js';
import { name, type PdfDict, type PdfObject, type PdfStream } from '../src/types.js';
import { parseContentStream } from '../src/content.js';
import { visitContent } from '../src/text.js';
import { buildOcgRenderPdf } from './helpers/build-ocg-render-pdf.js';
import { buildOcgNestedXObjectPdf } from './helpers/build-ocg-nested-xobject-pdf.js';
import { buildOcgXObjectPdf } from './helpers/build-ocg-xobject-pdf.js';
import { decodePng } from './helpers/decode-png.js';
import { buildManyGlyphTtf } from './helpers/build-optimize-pdf.js';

function save(doc: Document, index = 1) {
  return Document.Open(doc.Pages[0].SaveLayer(doc.OptionalContent.Layers[index]));
}
const pixels = (doc: Document) => decodePng(doc.Pages[0].ToImage());
const white = [255, 255, 255, 255];

describe('Page.SaveLayer', () => {
  it('selects by identity across streams and nested groups, independent of visibility or duplicate names', () => {
    const doc = Document.Open(buildOcgRenderPdf(
      'BT /F1 12 Tf 10 180 Td (Outside) Tj ET\n' +
      '/OC /OCVis BDC BT /F1 12 Tf 10 150 Td (Outer) Tj ET /OC /OCHid BDC /Span BMC\n',
      { content2: 'BT /F1 12 Tf 10 120 Td (Inside) Tj ET EMC ' +
        '/OC /OCVis BDC BT /F1 12 Tf 10 90 Td (Child) Tj ET EMC ' +
        'BT /F1 12 Tf 10 60 Td (After) Tj ET EMC EMC ' +
        '/OC /Missing BDC BT /F1 12 Tf 10 30 Td (Unknown) Tj ET EMC\n' }));
    doc.OptionalContent.Layers[0].Name = 'Hidden';
    const src = Document.Open(doc.Save());
    const before = src.Save();
    const out = save(src);
    expect(out.Pages).toHaveLength(1);
    expect(out.Pages[0].GetText().trim().split(/\s+/)).toEqual(['Inside', 'Child', 'After']);
    expect(out.OptionalContent.Layers).toHaveLength(0);
    expect(out.Pages[0].Resources?.has('Properties')).toBe(false);
    expect(Buffer.from(out.Pages[0].Contents).toString()).not.toContain('/OC');
    expect(src.OptionalContent.Layers[1].Visible).toBe(false);
    expect(src.isModifiedInternal()).toBe(false);
    expect(Buffer.compare(src.Save(), before)).toBe(0);
  });

  it('keeps state, transforms and clipping from excluded paint and drops unrelated XObjects and annotations', () => {
    const doc = Document.Open(buildOcgRenderPdf(
      '1 0 0 rg 0 0 200 200 re f /Fm0 Do q 1 0 0 1 40 20 cm 0 0 1 rg 0 0 20 40 re W f ' +
      '/OC /OCHid BDC 0 10 40 20 re f EMC Q /Im0 Do\n',
      { annotOc: '6 0 R' }));
    const out = save(doc);
    const png = pixels(out);
    expect(png.at(50, 160)).toEqual([0, 0, 255, 255]);
    expect(png.at(70, 160)).toEqual(white);
    expect(png.at(50, 175)).toEqual(white);
    expect(png.at(15, 180)).toEqual(white);
    expect(out.Pages[0].Annotations).toHaveLength(0);
    expect(out.Pages[0].Resources?.has('XObject')).toBe(false);
    expect(Buffer.from(out.Save()).includes('FF00FF>')).toBe(false);
  });

  it('preserves the pen advance of omitted text without exporting its strings', () => {
    const doc = Document.Open(buildOcgRenderPdf(
      'BT /F1 10 Tf 10 100 Td 1 Tc [(AB) 100 (C)] TJ /OC /OCHid BDC (X) Tj EMC (D) Tj ET\n'));
    const out = save(doc);
    const page = out.Pages[0];
    const starts: number[] = [];
    visitContent(out, page, { glyph: g => starts.push(g.quad[0]) });
    expect(page.GetText()).toBe('X');
    expect(starts).toHaveLength(1);
    // Helvetica widths 667 + 667 + 722, plus three character spaces, minus one point.
    expect(starts[0]).toBeCloseTo(32.56);
    expect(Buffer.from(page.Contents).includes('AB')).toBe(false);
  });

  it('copies image and nested Form contributions and resolves each form’s own property names', () => {
    const doc = Document.Open(buildOcgRenderPdf('q 30 0 0 30 15 15 cm /Im0 Do Q /Fm0 Do\n',
      { imageOc: '12 0 R' })); // OCMD naming the hidden layer
    const out = save(doc);
    expect(pixels(out).at(25, 175)).toEqual([255, 0, 255, 255]);
    const xo = out.resolve(out.Pages[0].Resources!.get('XObject')) as PdfDict;
    expect(xo.size).toBe(1);
    const image = out.resolve([...xo.values()][0]) as PdfStream;
    expect(image.dict.has('OC')).toBe(false);
    expect(image.dict.get('Filter')).toEqual(name('ASCIIHexDecode'));
    for (const bytes of [buildOcgXObjectPdf(), buildOcgNestedXObjectPdf()]) {
      const selected = save(Document.Open(bytes));
      const png = pixels(selected);
      expect(png.at(35, 365)).toEqual([0, 0, 255, 255]);
      expect(png.at(5, 395)).toEqual(white);
    }
  });

  it('separates full and filtered uses of the same form and binds inherited resources locally', () => {
    const doc = Document.Open(buildOcgRenderPdf(
      '/Fm0 Do q 1 0 0 1 80 0 cm /OC /OCHid BDC /Fm0 Do 1 0 0 1 60 0 cm /Fm0 Do EMC Q\n'));
    const xo = doc.resolve(doc.Pages[0].Resources!.get('XObject')) as PdfDict;
    const raw = Buffer.from('BT /F1 10 Tf 1 20 Td (A) Tj /OC /OCHid BDC (B) Tj EMC ET');
    xo.set('Fm0', doc.allocObject({ kind: 'stream', raw, dict: new Map<string, PdfObject>([
      ['Subtype', name('Form')], ['BBox', [0, 0, 50, 50]],
    ]) }));
    const out = save(doc);
    const page = out.Pages[0];
    expect(page.GetText().replace(/\s/g, '')).toBe('BABAB');
    const forms = out.resolve(page.Resources!.get('XObject')) as PdfDict;
    expect(forms.size).toBe(2);
    for (const value of forms.values()) {
      const form = out.resolve(value) as PdfStream;
      const resources = out.resolve(form.dict.get('Resources')) as PdfDict;
      const fonts = out.resolve(resources.get('Font')) as PdfDict;
      expect((out.resolve(fonts.get('F1')) as PdfDict).get('BaseFont')).toEqual(name('Helvetica'));
      expect(resources.has('XObject')).toBe(false);
    }
  });

  it('shares repeated images and equivalent Form draws without retaining an unrelated saved graphics state', () => {
    const doc = Document.Open(buildOcgRenderPdf(
      'q BT /F1 14 Tf (Outside) Tj ET Q /Im0 Do /Fm0 Do q 1 0 0 1 90 0 cm /Im0 Do /Fm0 Do Q\n',
      { imageOc: '7 0 R', formOc: '7 0 R' }));
    const out = save(doc);
    const page = out.Pages[0];
    const xo = out.resolve(page.Resources?.get('XObject')) as PdfDict;
    expect(xo.size).toBe(2);
    expect(page.Resources?.has('Font')).toBe(false);
    const ops = parseContentStream(page.Contents).filter(op => op.operator === 'Do');
    expect(ops.map(op => op.operands[0])).toEqual(['Im0', 'Fm0', 'Im0', 'Fm0'].map(name));
  });

  it('retains the selected inline image and a named non-layer property list', () => {
    const doc = Document.Open(buildOcgRenderPdf(
      'BI /W 1 /H 1 /CS /RGB /BPC 8 ID ABC EI\n' +
      '/OC /OCHid BDC /Span /Label BDC BI /W 1 /H 1 /CS /RGB /BPC 8 ID XYZ EI EMC EMC\n'));
    const props = doc.resolve(doc.Pages[0].Resources?.get('Properties')) as PdfDict;
    props.set('Label', doc.allocObject(new Map([['MCID', 23]])));
    const out = save(doc);
    const page = out.Pages[0];
    const images = parseContentStream(page.Contents).filter(op => op.inlineImage);
    expect(images.map(op => Buffer.from(op.inlineImage!.data).toString())).toEqual(['XYZ']);
    const lists = out.resolve(page.Resources?.get('Properties')) as PdfDict;
    expect([...lists.keys()]).toEqual(['Label']);
    expect((out.resolve(lists.get('Label')) as PdfDict).get('MCID')).toBe(23);
  });

  it('exports just the requested page with its boxes and rotation, or a blank page for an unused layer', () => {
    const doc = Document.New();
    doc.AddPage();
    const { page } = doc.AddPage();
    page.MediaBox = [10, 20, 310, 420];
    page.CropBox = [20, 30, 290, 400];
    page.Rotate = 90;
    const group = doc.OptionalContent.AddLayer('Parent');
    const layer = doc.OptionalContent.AddLayer('Drawing', { parent: group, visible: false });
    page.Graphics().BeginLayer(layer).rect(40, 60, 10, 20).fill().EndLayer().apply();
    const out = Document.Open(page.SaveLayer(layer));
    expect(out.Pages).toHaveLength(1);
    expect(out.Pages[0].MediaBox).toEqual(page.MediaBox);
    expect(out.Pages[0].CropBox).toEqual(page.CropBox);
    expect(out.Pages[0].Rotate).toBe(90);
    expect(parseContentStream(out.Pages[0].Contents).some(op => op.operator === 'f')).toBe(true);
    const blank = Document.Open(page.SaveLayer(group));
    expect(blank.Pages).toHaveLength(1);
    expect(blank.Pages[0].Contents).toHaveLength(0);
    expect(blank.Pages[0].MediaBox).toEqual(page.MediaBox);
  });

  it('finalizes a newly authored font only in the export', () => {
    const doc = Document.Open(buildOcgRenderPdf('\n'));
    const page = doc.Pages[0];
    page.AddText('A', 20, 100, { font: doc.AddFont(buildManyGlyphTtf(5)), fontSize: 12 });
    const text = Buffer.from(page.Contents).toString('latin1');
    page.Dict.set('Contents', doc.allocObject({ kind: 'stream', dict: new Map(),
      raw: Buffer.from('/OC /OCHid BDC\n' + text + '\nEMC', 'latin1') }));
    const count = [...doc.objectEntries()].length;
    expect(save(doc).Pages[0].GetText()).toBe('A');
    expect([...doc.objectEntries()]).toHaveLength(count);
  });

  it('rejects foreign and removed layers, even with matching object numbers', () => {
    const bytes = buildOcgRenderPdf('/OC /OCHid BDC /Im0 Do EMC\n');
    const doc = Document.Open(bytes);
    const layer = doc.OptionalContent.Layers[1];
    const page = doc.Pages[0];
    expect(() => page.SaveLayer(Document.Open(bytes).OptionalContent.Layers[1])).toThrow(/belong/);
    doc.OptionalContent.RemoveLayer(layer);
    expect(() => page.SaveLayer(layer)).toThrow(/belong/);
  });

  it('charges nested Forms against the source content token budget', () => {
    const doc = Document.Open(buildOcgNestedXObjectPdf(), { limits: LoadLimits.defaults.with({ maxContentTokens: 10 }) });
    expect(() => save(doc)).toThrow(ResourceLimitError);
    expect(doc.isModifiedInternal()).toBe(false);
  });
});
