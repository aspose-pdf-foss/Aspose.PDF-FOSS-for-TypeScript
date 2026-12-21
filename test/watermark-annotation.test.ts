import { describe, expect, it } from 'vitest';
import {
  Document, PageFormat, StampAnnotation, UnsupportedFeatureError, WatermarkAnnotation,
  type Rect, type WatermarkAnnotationOptions,
} from '../src/index.js';
import { name, type PdfDict, type PdfStream } from '../src/types.js';
import { buildRawPdf } from './helpers/build-page-tree-pdf.js';
import { decodePng } from './helpers/decode-png.js';
import { solidPng } from './helpers/solid-png.js';

const rect: Rect = [40, 30, 160, 90];
const fresh = () => Document.New(PageFormat.custom(200, 150));
const image = solidPng(8, 8, [255, 0, 0], [0, 0, 255]);

function imported(appearance: boolean) {
  const ops = '0 1 0 rg 0 0 12 6 re f';
  return Document.Open(buildRawPdf([
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 200 150] /Annots [4 0 R] >>',
    '<< /Type /Annot /Subtype /Watermark /Rect [40 30 160 90] /Contents (Imported) ' +
    '/FixedPrint 5 0 R /Vendor << /Mode /Custom >> ' + (appearance ? '/AP << /N 6 0 R >>' : '') + ' >>',
    '<< /Type /FixedPrint /H 0.25 /V 0.75 >>',
    `<< /Type /XObject /Subtype /Form /BBox [0 0 12 6] /Resources << >> /Length ${ops.length} >>\nstream\n${ops}\nendstream`,
  ]));
}

describe('Watermark annotations', () => {
  it('creates a typed, printable text appearance independently from the comment', () => {
    const doc = fresh(), page = doc.Pages[0];
    const mark = page.AddWatermarkAnnotation({ rect, text: 'DRAFT', contents: 'Review', color: [0, 0, 1] });
    expect(mark).toBeInstanceOf(WatermarkAnnotation);
    expect(mark).not.toBeInstanceOf(StampAnnotation);
    expect(mark).toMatchObject({ Subtype: 'Watermark', Rect: rect, Contents: 'Review', Print: true });
    expect(page.GetText()).toBe('');
    const saved = Document.Open(doc.Save({ compressed: true }));
    const item = saved.Pages[0].Annotations[0];
    expect(item).toBeInstanceOf(WatermarkAnnotation);
    const ap = saved.resolve(item.Dict.get('AP')) as PdfDict;
    const form = saved.resolve(ap.get('N')) as PdfStream;
    expect(form.dict.get('Subtype')).toEqual(name('Form'));
    expect(form.dict.get('BBox')).toEqual([0, 0, 120, 60]);
    expect(item.Contents).toBe('Review');
    expect(item.Color).toEqual([0, 0, 1]);
    expect(saved.Pages[0].FlattenAnnotations()).toBe(1);
    expect(Document.Open(saved.Save()).Pages[0].GetText()).toBe('DRAFT');
  });

  it('places an image and flattens it without changing stamps or page-content watermarks', () => {
    const doc = fresh(), page = doc.Pages[0];
    doc.AddWatermark({ text: 'BACKGROUND', artifact: true });
    page.AddStamp({ rect: [10, 110, 110, 140], name: 'Approved' });
    page.AddWatermarkAnnotation({ rect, image });
    const copy = Document.Open(doc.Save()), p = copy.Pages[0];
    const [stamp, mark] = p.Annotations;
    expect(stamp).toBeInstanceOf(StampAnnotation);
    expect(mark).toBeInstanceOf(WatermarkAnnotation);
    const before = p.ToImage();
    const pixels = decodePng(before);
    expect(pixels.at(50, 70)).toEqual([255, 0, 0, 255]);
    expect(pixels.at(150, 110)).toEqual([0, 0, 255, 255]);
    expect(mark.Flatten()).toBe(true);
    const flat = Document.Open(copy.Save()).Pages[0];
    expect(flat.ToImage()).toEqual(before);
    expect(flat.Annotations).toMatchObject([{ Subtype: 'Stamp', StampName: 'Approved' }]);
    expect(flat.Artifacts.map(a => a.subtype)).toEqual(['Watermark']);
    expect(page.RemoveArtifacts({ subtype: 'Watermark' })).toBe(1);
    expect(page.Annotations.map(a => a.Subtype)).toEqual(['Stamp', 'Watermark']);
  });

  it('preserves imported artwork, FixedPrint and unknown keys across live edits', () => {
    const doc = imported(true);
    const item = doc.Pages[0].Annotations[0];
    expect(item).toBeInstanceOf(WatermarkAnnotation);
    expect(doc.isModifiedInternal()).toBe(false);
    item.Contents = 'Revised';
    item.Rect = [10, 10, 30, 30];
    const copy = Document.Open(doc.Save());
    const mark = copy.Pages[0].Annotations[0];
    expect(mark).toMatchObject({ Contents: 'Revised', Rect: [10, 10, 30, 30] });
    expect((copy.resolve(mark.Dict.get('FixedPrint')) as PdfDict).get('H')).toBe(0.25);
    expect((mark.Dict.get('Vendor') as PdfDict).get('Mode')).toEqual(name('Custom'));
    expect(mark.Flatten()).toBe(true);
    const pixels = decodePng(copy.Pages[0].ToImage());
    expect(pixels.at(20, 130)).toEqual([0, 255, 0, 255]);
    expect(pixels.at(100, 90)).toEqual([255, 255, 255, 255]);
  });

  it('keeps an imported carrier without an appearance addressable and removable', () => {
    const doc = imported(false);
    const page = Document.Open(doc.Save()).Pages[0];
    const [mark] = page.Annotations;
    expect(mark).toBeInstanceOf(WatermarkAnnotation);
    expect(mark.Contents).toBe('Imported');
    expect(mark.Flatten()).toBe(false);
    expect(mark.Dict.has('AP')).toBe(false);
    page.RemoveAnnotation(mark);
    expect(page.Annotations).toHaveLength(0);
  });

  it('raises an older document to PDF 1.6 even on an incremental save', () => {
    const bytes = fresh().Save();
    bytes.set(Buffer.from('%PDF-1.4'));
    const doc = Document.Open(bytes);
    expect(doc.Version).toBe('1.4');
    doc.Pages[0].AddWatermarkAnnotation({ rect, text: 'COPY' });
    const copy = Document.Open(doc.Save({ incremental: true }));
    expect(copy.Version).toBe('1.6');
    expect(copy.Pages[0].Annotations[0]).toBeInstanceOf(WatermarkAnnotation);
  });

  it('validates geometry and exactly one usable appearance before attaching anything', () => {
    const doc = Document.Open(fresh().Save()), page = doc.Pages[0];
    const count = [...doc.objectEntries()].length;
    const add = (opts: Record<string, unknown>) =>
      page.AddWatermarkAnnotation({ rect, ...opts } as WatermarkAnnotationOptions);
    expect(() => add({})).toThrow(/exactly one/);
    expect(() => add({ text: 'X', image })).toThrow(/exactly one/);
    expect(() => add({ text: '  ' })).toThrow(/text/);
    expect(() => add({ text: 'DRAFT😀' })).toThrow(/WinAnsi/);
    expect(() => add({ text: 'X', rect: [1, 0, 1, 4] })).toThrow(/rect/);
    expect(() => add({ text: 'X', color: [0, 2, 0] })).toThrow(/color/);
    expect(() => add({ image: Uint8Array.of(42) })).toThrow(UnsupportedFeatureError);
    expect([...doc.objectEntries()]).toHaveLength(count);
    expect(page.Annotations).toHaveLength(0);
    expect(doc.isModifiedInternal()).toBe(false);
  });
});
