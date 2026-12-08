import { expect, it } from 'vitest';
import { Document } from '../src/document.js';
import { resolvePageDest } from '../src/outline.js';
import { isDict, name, type PdfObject } from '../src/types.js';
import { buildClassicPdf } from './helpers/build-pdf.js';

const reopen = (doc: Document) => Document.Open(doc.Save());

it('keeps both bookmark trees and resolves colliding named links to their own shifted pages', () => {
  const first = Document.Open(buildClassicPdf(2));
  first.SetNamedDestination('intro', { page: 2 });
  first.SetOutlines([{ Title: 'First', Dest: { name: 'intro' } }]);
  const second = Document.Open(buildClassicPdf(3));
  second.SetNamedDestination('intro', { page: 3, view: { type: 'FitH', top: 91 } });
  second.SetNamedDestination('intro_2', { page: 1 });
  second.SetOutlines([{ Title: 'Second', Open: false, Bold: true, Children: [
    { Title: 'Local', Dest: { name: 'intro' } }, { Title: 'Explicit', Dest: { page: 2 } }, { Title: 'Heading' },
  ] }]);
  for (const doc of [first, second]) {
    const link = doc.Pages[0].AddLink({ rect: [1, 2, 3, 4], action: { type: 'goto', page: 1 } });
    link.Dict.set('A', new Map<string, PdfObject>([['S', name('GoTo')], ['D', { kind: 'string', bytes: Buffer.from('intro') }]]));
  }
  const inputs = [reopen(first), reopen(second)];
  const bytes = inputs.map(doc => doc.Save());
  const merged = reopen(Document.Merge(...inputs));
  expect(merged.GetNamedDestinations()).toEqual([
    { name: 'intro', dest: { page: 2, view: { type: 'Fit' } } },
    { name: 'intro_2', dest: { page: 3, view: { type: 'Fit' } } },
    { name: 'intro_3', dest: { page: 5, view: { type: 'FitH', top: 91 } } },
  ]);
  expect(merged.GetOutlines()).toMatchObject([
    { Title: 'First', Dest: { name: 'intro' } },
    { Title: 'Second', Open: false, Bold: true, Children: [
      { Title: 'Local', Dest: { name: 'intro_3' } }, { Title: 'Explicit', Dest: { page: 4 } }, { Title: 'Heading' },
    ] },
  ]);
  for (const [page, expected] of [[0, 2], [2, 5]]) {
    expect(resolvePageDest(merged, merged.Pages[page].Annotations[0].Dict, p => merged.pageNumberOf(p))?.page).toBe(expected);
  }
  expect(inputs.map(doc => doc.Save())).toEqual(bytes);
});

it('preserves legacy name targets separately from exact string targets and remote action chains', () => {
  const src = Document.Open(buildClassicPdf(2));
  src.SetNamedDestination('key', { page: 1 });
  src.catalog().set('Dests', new Map([['key', new Map([['D', [src.pageRef(2), name('FitV'), 18]]])]]));
  src.SetOutlines([{ Title: 'Tree', Dest: { name: 'key' } }, { Title: 'Dictionary' }]);
  const root = src.resolve(src.catalog().get('Outlines'));
  const last = isDict(root) && src.resolve(root.get('Last'));
  if (!isDict(last)) throw new Error('missing bookmark');
  last.set('A', new Map<string, PdfObject>([['S', name('GoTo')], ['D', name('key')], ['Next',
    new Map<string, PdfObject>([['S', name('GoToR')], ['F', { kind: 'string', bytes: Buffer.from('other.pdf') }], ['D', name('key')]])]]));
  const input = reopen(src);
  const merged = reopen(Document.Merge(input, input));
  const out = merged.resolve(merged.catalog().get('Outlines'));
  if (!isDict(out)) throw new Error('missing merged outlines');
  const pages = [];
  let node = merged.resolve(out.get('First'));
  while (isDict(node)) {
    pages.push(resolvePageDest(merged, node, p => merged.pageNumberOf(p))?.page);
    const action = merged.resolve(node.get('A'));
    if (isDict(action)) {
      const next = merged.resolve(action.get('Next'));
      expect(isDict(next) && next.get('D')).toEqual(name('key'));
    }
    node = merged.resolve(node.get('Next'));
  }
  expect(pages).toEqual([1, 2, 3, 4]);
});

it('keeps form targets in a bookmark action chain bound to the fields from its own input', () => {
  const src = Document.Open(buildClassicPdf(1));
  src.Form.AddTextField({ name: 'target', page: 1, rect: [1, 2, 3, 4] });
  src.SetOutlines([{ Title: 'Reset', Action: { type: 'reset', fields: ['target'] } }]);
  const root = src.resolve(src.catalog().get('Outlines'));
  const item = isDict(root) && src.resolve(root.get('First'));
  const action = isDict(item) && src.resolve(item.get('A'));
  if (!isDict(action)) throw new Error('missing bookmark action');
  action.set('Next', new Map<string, PdfObject>([['S', name('Hide')], ['T', { kind: 'string', bytes: Buffer.from('target') }]]));
  const input = reopen(src);
  const saved = reopen(Document.Merge(input, input));
  expect(saved.GetOutlines().map(item => item.Action)).toEqual([
    { type: 'reset', fields: ['target'] }, { type: 'reset', fields: ['target_2'] },
  ]);
  const out = saved.resolve(saved.catalog().get('Outlines'));
  const last = isDict(out) && saved.resolve(out.get('Last'));
  const reset = isDict(last) && saved.resolve(last.get('A'));
  const hide = isDict(reset) && saved.resolve(reset.get('Next'));
  expect(isDict(hide) && hide.get('T')).toEqual({ kind: 'string', bytes: Uint8Array.from(Buffer.from('target_2')) });
});

it('retains the exact byte spelling when two name-tree keys decode to the same text', () => {
  const src = Document.Open(buildClassicPdf(2));
  const narrow = { kind: 'string' as const, bytes: Buffer.from('X') };
  const wide = { kind: 'string' as const, bytes: Buffer.from([0xfe, 0xff, 0, 88]) };
  src.catalog().set('Names', new Map([['Dests', new Map([['Names', [
    narrow, [src.pageRef(1), name('Fit')], wide, [src.pageRef(2), name('Fit')],
  ]]])]]));
  for (const key of [narrow, wide]) {
    const link = src.Pages[0].AddLink({ rect: [1, 2, 3, 4], action: { type: 'goto', page: 1 } });
    link.Dict.delete('A');
    link.Dict.set('Dest', key);
  }
  const input = reopen(src);
  const saved = reopen(Document.Merge(input, input));
  const pages = saved.Pages.flatMap(p => p.Annotations.map(link =>
    resolvePageDest(saved, link.Dict, target => saved.pageNumberOf(target))?.page));
  expect(pages).toEqual([1, 2, 3, 4]);
  expect(saved.Pages[2].Annotations.map(link => saved.resolve(link.Dict.get('Dest')))).toEqual([
    { kind: 'string', bytes: Uint8Array.from([88, 95, 50]) },
    { kind: 'string', bytes: Uint8Array.from([254, 255, 0, 88, 0, 95, 0, 50]) },
  ]);
});

it('keeps a bookmark and a link action aimed at the same annotation on a later page', () => {
  const src = Document.Open(buildClassicPdf(2));
  src.Pages[1].AddTextNote({ rect: [1, 2, 3, 4], contents: 'Target' });
  const annots = src.resolve(src.Pages[1].Dict.get('Annots'));
  if (!Array.isArray(annots)) throw new Error('missing annotation');
  const hide = src.allocObject(new Map<string, PdfObject>([['S', name('Hide')], ['T', annots[0]]]));
  src.Pages[0].AddLink({ rect: [5, 6, 8, 9], action: { type: 'goto', page: 2 } }).Dict.set('A', hide);
  src.SetOutlines([{ Title: 'Hide note' }]);
  const root = src.resolve(src.catalog().get('Outlines'));
  const item = isDict(root) && src.resolve(root.get('First'));
  if (!isDict(item)) throw new Error('missing bookmark');
  item.set('A', hide);
  const saved = reopen(Document.Merge(reopen(src)));
  const outline = saved.resolve(saved.catalog().get('Outlines'));
  const first = isDict(outline) && saved.resolve(outline.get('First'));
  if (!isDict(first)) throw new Error('missing merged bookmark');
  for (const owner of [first, saved.Pages[0].Annotations[0].Dict]) {
    const action = saved.resolve(owner.get('A'));
    expect(isDict(action) && saved.resolve(action.get('T'))).toBe(saved.Pages[1].Annotations[0].Dict);
  }
});
