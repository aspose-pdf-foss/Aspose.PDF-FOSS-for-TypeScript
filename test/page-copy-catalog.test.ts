import { describe, expect, it } from 'vitest';
import { Document } from '../src/document.js';
import { isString, name, type PdfDict, type PdfObject } from '../src/types.js';
import { buildOcgNestedXObjectPdf } from './helpers/build-ocg-nested-xobject-pdf.js';
import { buildOcgRenderPdf } from './helpers/build-ocg-render-pdf.js';
import { decodePng } from './helpers/decode-png.js';

const ink = '/P << /MCID 0 >> BDC /OC /OCHid BDC 1 0 0 rg 10 10 50 50 re f EMC EMC\n';
const layered = (visible = false) => Document.Open(buildOcgRenderPdf(ink, {
  mcids: [0], baseState: visible ? 'OFF' : 'ON', on: visible ? [7] : [], off: visible ? [] : [7],
}));
const reopen = (doc: Document) => Document.Open(doc.Save());
const pixel = (doc: Document, i: number) => decodePng(doc.Pages[i].ToImage()).at(35, 165);
const labels = (doc: Document) => doc.Pages.map((_, i) => doc.PageLabelFor(i));
const white = [255, 255, 255, 255], red = [255, 0, 0, 255];

describe('page-copy catalog data', () => {
  it.each([true, false])('shares a repeated hidden layer with preserveStructure=%s', preserveStructure => {
    const source = layered();
    source.catalog().set('MarkInfo', new Map([['Marked', true]]));
    source.OptionalContent.AddLayer('Unused');
    const out = reopen(source.ExtractPages([1, 1], { preserveStructure }));
    expect(out.IsTagged).toBe(preserveStructure);
    expect(out.OptionalContent.Layers.map(l => l.Name)).toEqual(['Visible', 'Hidden']);
    expect(pixel(out, 0)).toEqual(white);
    expect(pixel(out, 1)).toEqual(white);
    out.OptionalContent.GetLayer('Hidden')!.Visible = true;
    expect(pixel(out, 0)).toEqual(red);
    expect(pixel(out, 1)).toEqual(red);
    expect(pixel(source, 0)).toEqual(white);
  });

  it('keeps identically named groups from different documents independent', () => {
    const out = reopen(Document.Merge(layered(), layered(true)));
    const groups = out.OptionalContent.Layers.filter(l => l.Name === 'Hidden');
    expect(groups.map(l => l.Visible)).toEqual([false, true]);
    expect(pixel(out, 0)).toEqual(white);
    expect(pixel(out, 1)).toEqual(red);
    groups[1].Visible = false;
    groups[0].Visible = true;
    expect(pixel(out, 0)).toEqual(red);
    expect(pixel(out, 1)).toEqual(white);
  });

  it('keeps a nested form layer and its print policy, dropping the omitted page layer', () => {
    const source = Document.Open(buildOcgNestedXObjectPdf());
    const unused = source.OptionalContent.GetLayer('Layer A')!;
    source.AddPage().page.Dict.set('Resources', new Map([['Properties', new Map([['OnlyHere', unused.Ref]])]]));
    const used = source.OptionalContent.GetLayer('Layer B')!;
    used.Visible = false;
    used.SetUsage({ print: true });
    const out = reopen(source.ExtractPages([1]));
    const oc = out.OptionalContent;
    expect(oc.Layers.map(l => l.Name)).toEqual(['Layer B']);
    expect(oc.Default.ResolveForEvent('Print').map(s => s.visible)).toEqual([true]);
    const mark = () => decodePng(out.Pages[0].ToImage()).at(25, 375);
    expect(mark()).toEqual(white);
    oc.Layers[0].Visible = true;
    expect(mark()).toEqual([0, 0, 255, 255]);
  });

  it('retains both groups reached only through an annotation visibility expression', () => {
    const source = Document.Open(buildOcgRenderPdf('', { annotOc: '12 0 R' }));
    source.Pages[0].Resources!.delete('Properties');
    const [a, b] = source.OptionalContent.Layers;
    const membership = source.getObject(12) as PdfDict;
    membership.delete('OCGs');
    membership.set('VE', [name('And'), a.Ref, b.Ref]);
    const out = reopen(source.ExtractPages([1]));
    expect(out.OptionalContent.Layers.map(l => l.Name)).toEqual(['Visible', 'Hidden']);
    const mark = () => decodePng(out.Pages[0].ToImage()).at(140, 170);
    expect(mark()).toEqual(white);
    out.OptionalContent.GetLayer('Hidden')!.Visible = true;
    expect(mark()).toEqual([0, 255, 255, 255]);
  });

  it('keeps an unscoped usage rule inert and existing unlisted controls out of the layer panel', () => {
    const source = layered();
    const oc = source.OptionalContent;
    oc.GetLayer('Hidden')!.SetUsage({ view: true });
    const config = oc.Default.Dict;
    const apps = config.get('AS') as PdfDict[];
    for (const app of apps) app.delete('OCGs');
    const states = (doc: Document) => doc.OptionalContent.Default.ResolveForEvent('View').map(s => s.visible);
    const before = states(source);
    expect(states(reopen(source.ExtractPages([1])))).toEqual(before);
    config.delete('Order');
    source.Append(layered());
    const out = reopen(source);
    expect(states(out).slice(0, 2)).toEqual(before);
    expect(out.OptionalContent.Default.Dict.get('Order')).toEqual(out.OptionalContent.Layers.slice(2).map(l => l.Ref));
  });

  it('retains layer and annotation identity for private Info references', () => {
    const source = Document.Open(buildOcgRenderPdf('', { annotOc: '7 0 R' }));
    const hidden = source.OptionalContent.GetLayer('Hidden')!;
    const info = source.ensureInfo();
    info.set('Layer', hidden.Ref);
    info.set('Note', (source.Pages[0].Dict.get('Annots') as PdfObject[])[0]);
    const extracted = source.ExtractPages([1, 1]);
    const sourceName = hidden.Dict.get('Name');
    if (isString(sourceName)) sourceName.bytes[0] = 65;
    const out = reopen(extracted);
    expect(out.ensureInfo().get('Layer')).toEqual(out.OptionalContent.GetLayer('Hidden')!.Ref);
    expect(out.ensureInfo().get('Note')).toEqual((out.Pages[0].Dict.get('Annots') as PdfObject[])[0]);
  });

  it('rebases numbering styles and preserves repeated explicit labels', () => {
    const source = Document.New();
    for (let i = 0; i < 4; i++) source.AddPage();
    source.SetPageLabels([{ startIndex: 0, style: 'none', prefix: 'Cover' },
      { startIndex: 1, style: 'Roman', prefix: 'A-', start: 3 }]);
    const out = reopen(source.ExtractPages([3, 4, 1, 1, 2]));
    expect(labels(out)).toEqual(['A-IV', 'A-V', 'Cover', 'Cover', 'A-III']);
    expect(out.GetPageLabels()[0]).toEqual({ startIndex: 0, style: 'Roman', prefix: 'A-', start: 4 });
    expect(labels(reopen(Document.Merge(source, source))).slice(4)).toEqual(labels(source));
  });

  it('numbers unlabeled pages at their output positions across save and insert', () => {
    const plain = Document.New();
    plain.AddPage();
    const cover = layered();
    cover.SetPageLabels([{ startIndex: 0, style: 'none', prefix: 'Cover' }]);
    const mixed = reopen(Document.Merge(plain, cover, plain));
    mixed.InsertPages(1, cover);
    expect(labels(reopen(mixed))).toEqual(['Cover', '2', 'Cover', '4']);
    expect(reopen(Document.Merge(plain, plain)).catalog().has('PageLabels')).toBe(false);
  });

  it('copies standard and indirect custom Info independently on extraction only', () => {
    const source = layered();
    source.SetMetadata({ title: 'Source' });
    const custom = { kind: 'string' as const, bytes: Uint8Array.of(65) };
    source.ensureInfo().set('Custom', source.allocObject(custom));
    source.ensureInfo().set('Private', new Map<string, PdfObject>([['Values', [source.allocObject(custom)]]]));
    const extracted = source.ExtractPages([1]);
    custom.bytes[0] = 66;
    const out = reopen(extracted);
    expect(out.GetMetadata().title).toBe('Source');
    const value = out.resolve((out.resolve(out.trailer.get('Info')) as PdfDict).get('Custom'));
    expect(isString(value) && Array.from(value.bytes)).toEqual([65]);
    const nested = (out.ensureInfo().get('Private') as PdfDict).get('Values') as PdfObject[];
    expect(out.resolve(nested[0])).toEqual(value);
    expect(out.catalog().has('Metadata')).toBe(false);
    const merged = Document.Merge(source, source);
    expect(reopen(merged).trailer.has('Info')).toBe(false);
    expect(reopen(merged.ExtractPages([1])).trailer.has('Info')).toBe(false);
    merged.SetMetadata({ title: 'Destination' });
    merged.InsertPages(1, source);
    merged.Append(source);
    expect(reopen(merged).GetMetadata().title).toBe('Destination');
  });
});
