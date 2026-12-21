import { describe, expect, it, vi } from 'vitest';
import { Document, type Page } from '../src/index.js';
import type { PdfArray } from '../src/types.js';
import { buildBlankPage } from './helpers/build-annot-target.js';

const rect: [number, number, number, number] = [10, 10, 34, 34];
const blank = () => Document.Open(buildBlankPage());
function note(page: Page, name?: string, author = 'Zoë') {
  const annotation = page.AddTextNote({ rect, contents: 'Review', author });
  annotation.Name = name;
  return annotation;
}
function entries(doc: Document): PdfArray {
  return doc.resolve(doc.Pages[0].Dict.get('Annots')) as PdfArray;
}

describe('Document.PreviewAnnotationImport', () => {
  it('distinguishes overlapping object numbers and names across reviews', () => {
    const target = blank(), first = blank(), second = blank();
    for (const doc of [first, second]) note(doc.Pages[0], 'review');
    expect(entries(first)[0]).toEqual(entries(second)[0]);
    const sources = [{ document: first }, { document: second }];
    const plan = target.PreviewAnnotationImport(sources);
    const item = { sourceIndex: 0, sourcePage: 1, targetPage: 1, annotationIndex: 0,
      subtype: 'Text', author: 'Zoë', name: 'review' };
    expect(plan).toEqual({
      items: [{ ...item, targetName: 'review' }],
      skipped: [{ ...item, sourceIndex: 1, reason: 'duplicateName' }],
    });
    const renamed = target.PreviewAnnotationImport(sources, { onNameCollision: 'rename' });
    expect(renamed.items).toEqual([...plan.items, { ...item, sourceIndex: 1, targetName: 'review-2' }]);
    expect(renamed.skipped).toEqual([]);
    expect(target.PreviewAnnotationImport(sources, { onNameCollision: 'rename' })).toEqual(renamed);
  });

  it('maps only listed pages in source order and reports unavailable pages once per mapping', () => {
    const target = blank(), document = blank();
    note(document.Pages[0], 'first');
    note(document.AddPage().page, 'second');
    note(document.AddPage().page, 'third');
    const pageMap = new Map([[4, 1], [3, 1], [1, 2]]);
    const plan = target.PreviewAnnotationImport([{ document, pageMap }]);
    expect(plan.items).toMatchObject([{ sourcePage: 3, targetPage: 1, name: 'third' }]);
    expect(plan.skipped).toEqual([
      { sourceIndex: 0, sourcePage: 1, targetPage: 2, reason: 'missingTargetPage' },
      { sourceIndex: 0, sourcePage: 4, targetPage: 1, reason: 'missingSourcePage' },
    ]);
    expect(target.PreviewAnnotationImport([{ document, pageMap: new Map([...pageMap].reverse()) }])).toEqual(plan);
    expect(target.PreviewAnnotationImport([{ document, pageMap: new Map() }])).toEqual({ items: [], skipped: [] });
  });

  it('reserves names per destination page across many-to-one maps and existing suffixes', () => {
    const target = blank(), document = blank();
    note(target.Pages[0], 'n');
    note(target.Pages[0], 'n-2');
    target.AddPage();
    note(document.Pages[0], 'n');
    note(document.AddPage().page, 'n');
    note(document.AddPage().page, 'n');
    const pageMap = new Map([[2, 1], [1, 1], [3, 2]]);
    const sources = [{ document, pageMap }];
    expect(target.PreviewAnnotationImport(sources).skipped.map(s => s.reason)).toEqual(['duplicateName', 'duplicateName']);
    const plan = target.PreviewAnnotationImport(sources, { onNameCollision: 'rename' });
    expect(plan.items.map(i => [i.sourcePage, i.targetName])).toEqual([[1, 'n-3'], [2, 'n-4'], [3, 'n']]);
  });

  it('filters before claiming names, rejects widgets and records raw array positions', () => {
    const target = blank(), document = blank(), page = document.Pages[0];
    note(page, 'n', 'zoë');
    page.AddSquare({ rect });
    page.AddTextField({ name: 'field', rect });
    const annots = entries(document);
    annots.push(null, annots[0]);
    note(page, 'n');
    const plan = target.PreviewAnnotationImport([{ document }], { subtypes: ['Text', 'Widget'], authors: ['Zoë'] });
    expect(plan.items).toMatchObject([{ annotationIndex: 5, targetName: 'n' }]);
    expect(plan.skipped.map(s => s.reason)).toEqual(['author', 'subtype', 'widget', 'invalidAnnotation', 'duplicateReference']);
    expect(target.PreviewAnnotationImport([{ document }], { subtypes: [] }).items).toEqual([]);
    expect(target.PreviewAnnotationImport([{ document }], { authors: [] }).items).toEqual([]);
  });

  it('leaves unnamed annotations, reply links and both PDFs intact without reading page content', () => {
    const target = blank(), document = blank();
    for (const doc of [document, target]) doc.Pages[0].AddText('Original page', 10, 120);
    const parent = note(document.Pages[0]);
    parent.AddReply({ contents: 'Agreed' });
    document.Pages[0].AddPopup({ parent });
    note(target.Pages[0], 'existing');
    const docs = [document, target];
    const before = docs.map(d => d.Save());
    const reads = docs.map(d => vi.spyOn(d.Pages[0].Dict, 'get'));
    const plan = target.PreviewAnnotationImport([{ document }]);
    expect(plan.items.map(i => i.subtype)).toEqual(['Text', 'Text', 'Popup']);
    expect(plan.items[0].targetName).toBeUndefined();
    expect(JSON.parse(JSON.stringify(plan))).toEqual(plan);
    for (const read of reads) {
      expect(read).not.toHaveBeenCalledWith('Contents');
      expect(read).not.toHaveBeenCalledWith('Resources');
      read.mockRestore();
    }
    expect(parent.Name).toBeUndefined();
    expect(docs.map(d => d.Save())).toEqual(before);
  });

  it('distinguishes malformed lists from blank pages and resolves indirect metadata', () => {
    const target = blank(), document = blank();
    const item = note(document.Pages[0], 'review');
    for (const key of ['NM', 'Subtype', 'T']) item.Dict.set(key, document.allocObject(item.Dict.get(key)!));
    const annots = entries(document);
    annots.unshift(new Map());
    document.Pages[0].Dict.set('Annots', document.allocObject(annots));
    document.AddPage().page.Dict.set('Annots', 42);
    document.AddPage();
    target.AddPage();
    target.AddPage();
    const plan = target.PreviewAnnotationImport([{ document }], { subtypes: ['Text'], authors: ['Zoë'] });
    expect(plan.items).toMatchObject([{ sourcePage: 1, annotationIndex: 1, targetName: 'review' }]);
    expect(plan.skipped).toEqual([
      { sourceIndex: 0, sourcePage: 1, targetPage: 1, annotationIndex: 0, reason: 'invalidAnnotation' },
      { sourceIndex: 0, sourcePage: 2, targetPage: 2, reason: 'invalidAnnotations' },
    ]);
  });

  it('rejects invalid page numbers, filters and policies even for an empty selection', () => {
    const target = blank(), document = blank();
    for (const [from, to] of [[0, 1], [1, -1], [2.4, 1], [1, Infinity]]) {
      expect(() => target.PreviewAnnotationImport([{ document, pageMap: new Map([[from, to]]) }])).toThrow(RangeError);
    }
    expect(() => target.PreviewAnnotationImport([], { subtypes: 'Text' as any })).toThrow(TypeError);
    expect(() => target.PreviewAnnotationImport([], { onNameCollision: 'overwrite' as any })).toThrow(TypeError);
  });
});
