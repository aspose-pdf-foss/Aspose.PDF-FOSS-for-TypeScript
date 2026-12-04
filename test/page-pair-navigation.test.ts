import { expect, it } from 'vitest';
import { Document } from '../src/document.js';
import { planPairNavigation } from '../src/pagepairnavigation.js';
import { streamOf } from '../src/pagecontent.js';
import { name, type PdfArray, type PdfDict, type PdfObject } from '../src/types.js';

function pair() {
  const doc = Document.New();
  const first = doc.AddPage().page, second = doc.AddPage().page;
  const plan = () => planPairNavigation(doc, first, second, -100, [0, 80, 600, 720], 600);
  return { doc, first, second, plan };
}

it('stages note ownership, link hotspots and one translation of a shared named local target', () => {
  const { doc, first, second, plan } = pair();
  const fixed = first.AddTextNote({ rect: [70, 650, 90, 670] });
  const note = second.AddTextNote({ rect: [90, 595, 105, 605], contents: 'Moved' });
  const link = second.AddLink({ rect: [70, 630, 110, 648], action: { type: 'uri', uri: 'https://example.org/' } });
  link.Dict.set('QuadPoints', [70, 648, 110, 648, 70, 630, 110, 630]);
  const target: PdfArray = [doc.pageRef(2), name('XYZ'), 70, 630, null];
  const shared = doc.allocObject(target);
  const moved = second.AddLink({ rect: [70, 610, 100, 625], action: { type: 'goto', page: 2 } });
  moved.Dict.delete('A');
  moved.Dict.set('Dest', name('chapter'));
  doc.catalog().set('Dests', new Map([['chapter', new Map([['D', shared]])]]));
  doc.catalog().set('OpenAction', shared);
  const outline: PdfArray = [doc.pageRef(2), name('FitH'), 633];
  doc.catalog().set('Outlines', new Map([['First', new Map([['Dest', outline]])]]));
  const before = doc.Save();
  const apply = plan();
  expect(typeof apply).toBe('function');
  expect(doc.Save()).toEqual(before);
  if (typeof apply !== 'function') throw Error('expected eligible navigation');
  apply();
  expect(target).toEqual([doc.pageRef(1), name('XYZ'), 70, 530, null]);
  expect(outline).toEqual([doc.pageRef(1), name('FitH'), 533]);
  expect(fixed.Rect).toEqual([70, 650, 90, 670]);
  expect(note.Dict.get('P')).toEqual(doc.pageRef(1));
  expect(note.Rect).toEqual([90, 495, 105, 505]);
  expect(link.Dict.get('QuadPoints')).toEqual([70, 548, 110, 548, 70, 530, 110, 530]);
  doc.RemovePage(2);
  const reopened = Document.Open(doc.Save());
  expect(reopened.Pages[0].Annotations.map(a => a.Rect)).toEqual([
    [70, 650, 90, 670], [90, 495, 105, 505], [70, 530, 110, 548], [70, 510, 100, 525],
  ]);
  expect(reopened.ValidateNavigation().Issues).toEqual([]);
});

it.each(['footer', 'above prior text', 'receiver obstruction', 'popup', 'shared', 'wrong owner', 'unknown action', 'outside quad'] as const)(
  'skips %s without changing annotations', problem => {
    const { doc, first, second, plan } = pair();
    const link = second.AddLink({ rect: [90, 600, 130, 616], action: { type: 'goto', page: 2 } });
    switch (problem) {
      case 'footer': link.Dict.set('Rect', [90, 120, 130, 136]); break;
      case 'above prior text': link.Dict.set('Rect', [90, 694, 130, 710]); break;
      case 'receiver obstruction': first.AddTextNote({ rect: [90, 505, 120, 518] }); break;
      case 'popup': link.Dict.set('Popup', new Map()); break;
      case 'shared': doc.AddPage().page.Dict.set('Annots', second.Dict.get('Annots')!); break;
      case 'wrong owner': link.Dict.set('P', doc.pageRef(1)); break;
      case 'unknown action': (link.Dict.get('A') as PdfDict).set('S', name('JavaScript')); break;
      case 'outside quad': link.Dict.set('QuadPoints', [90, 616, 600, 616, 90, 600, 600, 600]); break;
    }
    const before = doc.Save();
    expect(plan()).toBe('annotations');
    expect(doc.Save()).toEqual(before);
  });

it.each<PdfObject[]>([[name('Unrecognised')], [name('XYZ'), 70, name('bad'), null], [name('FitR'), 0, 450, 250]])(
  'rejects unsupported incoming views without any partial geometry edit', (...view) => {
    const { doc, second, plan } = pair();
    second.AddTextNote({ rect: [80, 600, 100, 620] });
    doc.catalog().set('OpenAction', [doc.pageRef(2), ...view]);
    const before = doc.Save();
    expect(plan()).toBe('destination');
    expect(doc.Save()).toEqual(before);
  });

it.each(['dead page', 'unknown view', 'outside destination page', 'inverted rectangle'] as const)(
  'skips an unusable local link target: %s', invalid => {
    const { doc, second, plan } = pair();
    const link = second.AddLink({ rect: [90, 600, 130, 616], action: { type: 'goto', page: 1 } });
    const target: PdfArray = invalid === 'dead page' ? [10, name('Fit')]
      : invalid === 'unknown view' ? [doc.pageRef(1), name('Unknown')]
      : invalid === 'outside destination page' ? [doc.pageRef(2), name('XYZ'), 90, 50, null]
      : [doc.pageRef(2), name('FitR'), 10, 600, 90, 450];
    (link.Dict.get('A') as PdfDict).set('D', target);
    const before = doc.Save();
    expect(plan()).toBe('destination');
    expect(doc.Save()).toEqual(before);
  });

it('skips a moved appearance that can inherit resources from its original page', () => {
  const { doc, second, plan } = pair();
  const note = second.AddTextNote({ rect: [80, 600, 100, 620] });
  const ap = streamOf(Buffer.from('BT /F1 8 Tf (Note) Tj ET'));
  ap.dict.set('BBox', [0, 0, 20, 20]);
  note.Dict.set('AP', new Map([['N', doc.allocObject(ap)]]));
  const before = doc.Save();
  expect(plan()).toBe('annotations');
  expect(doc.Save()).toEqual(before);
});

it.each(['open', 'third page', 'outline chain', 'script tree', 'embedded target'] as const)(
  'skips opaque page navigation in a %s action', source => {
    const { doc, plan } = pair();
    const js: PdfDict = new Map<string, PdfObject>([['S', name('JavaScript')], ['JS', { kind: 'string', bytes: Buffer.from('this.pageNum=1') }]]);
    if (source === 'open') doc.catalog().set('OpenAction', js);
    if (source === 'third page') doc.AddPage().page.Dict.set('AA', new Map([['O', js]]));
    if (source === 'outline chain') {
      const action: PdfDict = new Map<string, PdfObject>([['S', name('GoTo')], ['D', [doc.pageRef(2), name('Fit')]], ['Next', js]]);
      doc.catalog().set('Outlines', new Map([['First', new Map([['A', action]])]]));
    }
    if (source === 'script tree') doc.catalog().set('Names', new Map([['JavaScript', new Map([['Names', [{ kind: 'string', bytes: Buffer.from('boot') }, js]]])]]));
    if (source === 'embedded target') doc.catalog().set('OpenAction', new Map([['S', name('GoToE')]]));
    const before = doc.Save();
    expect(plan()).toBe('destination');
    expect(doc.Save()).toEqual(before);
  });
