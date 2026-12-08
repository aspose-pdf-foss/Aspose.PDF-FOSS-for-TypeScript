import { expect, it } from 'vitest';
import { Document } from '../src/document.js';
import { isDict, name, type PdfDict, type PdfObject } from '../src/types.js';
import { buildTaggedPdf } from './helpers/build-tagged-pdf.js';

function dict(doc: Document, value: PdfObject | undefined): PdfDict {
  const resolved = doc.resolve(value);
  if (!isDict(resolved)) throw new Error('expected dictionary');
  return resolved;
}

it('binds tagged links, bookmarks and named destinations to the structure tree of each merged input', () => {
  const src = Document.Open(buildTaggedPdf());
  const tree = src.GetStructTree()!;
  const chapter = tree.Children[0];
  const heading = chapter.Children[0].Ref!;
  // An empty structure element is a valid logical point for navigation even
  // though the page ParentTree has no MCID pointing to it.
  const end = src.allocObject(new Map<string, PdfObject>([
    ['S', name('Sect')], ['P', chapter.Ref!], ['Pg', src.pageRef(1)],
  ]));
  const kids = src.resolve(chapter.Dict.get('K'));
  if (!Array.isArray(kids)) throw new Error('missing chapter children');
  kids.push(end);
  src.SetOutlines([{ Title: 'End', Dest: { name: 'chapter' } }]);
  const bookmark = dict(src, dict(src, src.catalog().get('Outlines')).get('First'));
  bookmark.set('SE', end);
  bookmark.set('Dest', [end, name('FitV'), 12]);
  src.Pages[0].Annotations[0].Dict.set('Dest', [heading, name('Fit')]);
  src.catalog().set('Dests', new Map<string, PdfObject>([
    ['chapter', new Map<string, PdfObject>([['D', [src.pageRef(1), name('Fit')]], ['SD', [heading, name('FitH'), 83]]])],
    ['end', [end, name('Fit')]],
  ]));
  const link = src.Pages[0].AddLink({ rect: [1, 2, 3, 4], action: { type: 'goto', page: 1 } });
  const action = dict(src, link.Dict.get('A'));
  action.set('SD', [heading, name('FitH'), 20]);
  src.Pages[0].Dict.set('AA', new Map([['O', new Map<string, PdfObject>([
    ['S', name('GoTo')], ['D', [src.pageRef(1), name('Fit')]], ['SD', name('end')],
  ])]]));

  const input = Document.Open(src.Save());
  const merged = Document.Open(Document.Merge(input, input).Save());
  const outlines = dict(merged, merged.catalog().get('Outlines'));
  const names = dict(merged, merged.catalog().get('Dests'));
  let node = outlines.get('First');
  for (const [i, page] of merged.Pages.entries()) {
    const children = merged.GetStructTree()!.Children[i].Children;
    const title = children[0].Ref!;
    const section = children.find(el => el.Type === 'Sect')?.Ref;
    const item = dict(merged, node);
    const suffix = i === 0 ? '' : '_2';
    const pair = merged.resolve(names.get('chapter' + suffix));
    expect.soft(section).toBeDefined();
    expect.soft(item.get('SE')).toEqual(section);
    expect.soft(item.get('Dest')).toEqual([section, name('FitV'), 12]);
    expect.soft(page.Annotations[0].Dict.get('Dest')).toEqual([title, name('Fit')]);
    expect.soft(dict(merged, page.Annotations.at(-1)!.Dict.get('A')).get('SD')).toEqual([title, name('FitH'), 20]);
    expect.soft(dict(merged, dict(merged, page.Dict.get('AA')).get('O')).get('SD')).toEqual(name('end' + suffix));
    expect.soft(isDict(pair) && pair.get('SD')).toEqual([title, name('FitH'), 83]);
    expect.soft(isDict(pair) && pair.get('D')).toEqual([merged.pageRef(i + 1), name('Fit')]);
    expect.soft(names.get('end' + suffix)).toEqual([section, name('Fit')]);
    node = item.get('Next');
  }
});
