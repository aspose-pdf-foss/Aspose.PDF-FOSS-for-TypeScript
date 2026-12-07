import { describe, expect, it } from 'vitest';
import { Document } from '../src/document.js';
import { lookupNumberTree } from '../src/numbertree.js';
import { isArray, isDict } from '../src/types.js';
import { buildComposeSource, buildComposeTargetWithContent } from './helpers/build-compose-pdf.js';
import { decodePng } from './helpers/decode-png.js';

function fixture(withText: boolean) {
  const doc = Document.Open(buildComposeTargetWithContent());
  const page = doc.Pages[0];
  page.Graphics().setFillColor([0, 0, 1]).rect(5, 25, 100, 20).fill().apply();
  page.StampWith(Document.Open(buildComposeSource()).Pages[0], {
    stampId: 7, mode: 'underlay', rect: [90, 90, 240, 165],
  });
  if (withText) page.AddText('DRAFT', 20, 32, { stampId: 'draft/草稿', fontSize: 24 });
  return doc;
}

describe('persistent page content stamps', () => {
  it.each([{ compressed: true }, { incremental: true }])('preserves every surviving pixel through %j', save => {
    const doc = Document.Open(fixture(true).Save());
    const page = doc.Pages[0];
    expect(page.GetContentStamps()).toEqual([{ id: 7, kind: 'page' }, { id: 'draft/草稿', kind: 'text' }]);
    const pixels = (d: Document) => Buffer.from(decodePng(d.Pages[0].ToImage()).data);
    const controlDoc = Document.Open(fixture(false).Save());
    const control = pixels(controlDoc);
    expect(decodePng(controlDoc.Pages[0].ToImage()).at(10, 260)).toEqual([0, 0, 255, 255]);
    controlDoc.Pages[0].RemoveContentStamps(7);
    expect(pixels(controlDoc).equals(control)).toBe(false);
    expect(pixels(doc).equals(control)).toBe(false);
    expect(page.RemoveContentStamps('draft/草稿')).toBe(1);
    const saved = Document.Open(doc.Save(save));
    expect(saved.Pages[0].GetContentStamps()).toEqual([{ id: 7, kind: 'page' }]);
    expect(pixels(saved).equals(control)).toBe(true);
  });

  it('removes all matching placements on one page, including images and underlays', () => {
    const doc = fixture(false);
    const page = doc.Pages[0];
    page.AddImage(page.ToImage(), [1, 2, 20, 30], { stampId: '7' });
    page.AddText('front', 4, 5, { stampId: 7 });
    page.AddText('back', 4, 5, { stampId: '7', behind: true });
    page.AddText('anonymous', 4, 5);
    const other = doc.AddPage().page;
    other.Dict.set('Contents', doc.allocObject(page.Dict.get('Contents')!));
    page.Dict.set('Contents', other.Dict.get('Contents')!);
    const saved = Document.Open(doc.Save({ compressed: true }));
    const [first, second] = saved.Pages;
    const placements = first.GetContentStamps();
    expect(placements.map(s => s.kind)).toEqual(['text', 'page', 'image', 'text']);
    expect(first.RemoveContentStamps(7)).toBe(2);
    expect(first.RemoveContentStamps(7)).toBe(0);
    expect(first.GetContentStamps()).toEqual(placements.filter(s => s.id === '7'));
    expect(second.GetContentStamps()).toEqual(placements);
  });

  it('releases only the removed tagged placements from a multi-page structure element', () => {
    const doc = Document.Open(buildComposeTargetWithContent());
    const a = doc.Pages[0], b = doc.AddPage().page;
    const tag = doc.CreateStructTree().Append('P');
    a.AddText('first', 10, 10, { tag, stampId: 1 });
    a.AddText('second', 10, 30, { tag, stampId: 2 });
    b.AddImage(a.ToImage(), [1, 2, 20, 30], { tag, stampId: 1 });
    const reopened = Document.Open(doc.Save());
    expect(reopened.Pages[1].RemoveContentStamps(1)).toBe(1);
    expect(reopened.Pages[0].RemoveContentStamps(1)).toBe(1);
    const saved = Document.Open(reopened.Save({ incremental: true }));
    const root = saved.GetStructTree()!;
    const [element] = root.Children;
    expect(element.ContentItems).toEqual([{ kind: 'mcid', page: saved.Pages[0], mcid: 1 }]);
    expect(element.GetText()).toBe('second');
    const tree = saved.resolve(root.Dict.get('ParentTree'));
    if (!isDict(tree)) throw new Error('expected a parent tree');
    const slots = saved.Pages.map(page => {
      const key = page.Dict.get('StructParents');
      if (typeof key !== 'number') throw new Error('expected a page structure key');
      const array = saved.resolve(lookupNumberTree(saved, tree, key));
      if (!isArray(array)) throw new Error('expected a parent array');
      return array;
    });
    expect(slots).toEqual([[null, element.Ref], [null]]);
  });

  it('validates identifiers before drawing and ignores empty text and missing IDs', () => {
    const doc = Document.Open(buildComposeTargetWithContent());
    const page = doc.Pages[0], contents = page.Dict.get('Contents'), resources = page.Dict.get('Resources');
    expect(() => page.AddText('bad', 0, 0, { stampId: '' })).toThrow(/stampId/);
    expect(() => page.AddImage(new Uint8Array(), [0, 0, 1, 1], { stampId: 1.5 })).toThrow(/stampId/);
    expect(() => page.StampWith(page, { stampId: Infinity })).toThrow(/stampId/);
    page.AddText('', 0, 0, { stampId: 0 });
    expect(page.GetContentStamps()).toEqual([]);
    expect(page.RemoveContentStamps(0)).toBe(0);
    expect(page.Dict.get('Contents')).toBe(contents);
    expect(page.Dict.get('Resources')).toBe(resources);
  });
});
