import { describe, expect, it } from 'vitest';
import { Document } from '../src/document.js';
import { name, ref, type PdfDict, type PdfObject } from '../src/types.js';

const dict = (...entries: [string, PdfObject][]): PdfDict => new Map(entries);
const str = (s: string) => ({ kind: 'string' as const, bytes: new TextEncoder().encode(s) });
const pageDoc = () => { const doc = Document.New(); doc.AddPage(); return doc; };
const reopen = (doc: Document) => Document.Open(doc.Save());
const link = (dest: PdfObject) => dict(['Subtype', name('Link')], ['Dest', dest]);
const findings = (doc: Document) => doc.ValidateNavigation().Issues.map(i => [i.rule, i.path]);

describe('dedicated local navigation audit', () => {
  it('reports stable paths for names, detached pages and malformed view operands', () => {
    const doc = pageDoc();
    const detached = doc.allocObject(dict(['Type', name('Page')]));
    doc.Pages[0].Dict.set('Annots', [
      link(name('Missing')), link([detached, name('Fit')]), link([doc.pageRef(1), name('FitR'), 1, 2]),
    ]);
    const input = reopen(doc);
    const before = input.Save();
    expect(findings(input)).toEqual([
      ['NavigationMissingName', 'Pages[1]/Annots[0]/Dest'],
      ['NavigationDeadPage', 'Pages[1]/Annots[1]/Dest[0]'],
      ['NavigationInvalidView', 'Pages[1]/Annots[2]/Dest'],
    ]);
    expect(input.Validate().Passed).toBe(true);
    expect(input.isModifiedInternal()).toBe(false);
    expect(input.Save()).toEqual(before);
  });

  it('checks legacy and name-tree definitions, even when nobody links to them', () => {
    const doc = pageDoc();
    doc.catalog().set('Dests', dict(['Chapter/1', [42, name('Fit')]]));
    doc.SetNamedDestination('Good', {page: 1});
    const names = doc.resolve(doc.catalog().get('Names')) as PdfDict;
    const node = doc.resolve(names.get('Dests')) as PdfDict;
    (doc.resolve(node.get('Names')) as PdfObject[]).push(str('Unused'), dict(['D', [doc.pageRef(1), name('Unknown')]]));
    doc.Pages[0].Dict.set('Annots', [link(str('Good'))]);
    expect(findings(reopen(doc))).toEqual([
      ['NavigationDeadPage', 'Catalog/Dests/Chapter#2f1[0]'],
      ['NavigationInvalidView', 'Catalog/Names/Dests[<556e75736564>]/D'],
    ]);
  });

  it('accepts every supported view and diagnoses malformed variants through the public API', () => {
    const doc = pageDoc(), page = doc.pageRef(1);
    const valid: PdfObject[][] = [
      [name('XYZ'), null, -3, 0], [name('Fit')], [name('FitH'), null], [name('FitV'), 4],
      [name('FitR'), 0, 0, 40, 50], [name('FitB')], [name('FitBH'), 42], [name('FitBV'), null],
    ];
    doc.Pages[0].Dict.set('Annots', valid.map(view => link([page, ...view])));
    expect(reopen(doc).ValidateNavigation().Passed).toBe(true);
    const invalid: PdfObject[][] = [
      [name('XYZ'), null, true, 0], [name('Fit'), 1], [name('FitH')], [name('FitR'), null, 0, 4, 5],
      [name('XYZ'), 1, 2, -1], [name('Other')], [0],
    ];
    doc.Pages[0].Dict.set('Annots', invalid.map(view => link([page, ...view])));
    expect(findings(reopen(doc)).map(i => i[0])).toEqual(invalid.map(() => 'NavigationInvalidView'));
  });

  it('uses exact string keys before legacy fallback and locates a broken definition and its use', () => {
    const doc = pageDoc();
    const key = { kind: 'string' as const, bytes: Uint8Array.of(0xfe, 0xff, 0, 65) };
    const good = [doc.pageRef(1), name('Fit')];
    doc.catalog().set('Dests', dict(['A', good]));
    doc.catalog().set('Names', dict(['Dests', dict(['Names', [str('A'), good, key, [ref(999), name('Fit')]]])]));
    doc.Pages[0].Dict.set('Annots', [link(name('A')), link(str('A')), link(key)]);
    expect(findings(doc)).toEqual([
      ['NavigationDeadPage', 'Catalog/Names/Dests[<feff0041>][0]'],
      ['NavigationDeadPage', 'Pages[1]/Annots[2]/Dest'],
    ]);
  });

  it('checks bookmarks, document, page and field actions, and ignores remote destinations', () => {
    const doc = pageDoc();
    const missing = dict(['S', name('GoTo')], ['D', name('Gone')]);
    const remote = dict(['S', name('GoToR')], ['F', str('elsewhere.pdf')], ['D', [8, name('Fit')]]);
    doc.catalog().set('OpenAction', remote);
    doc.catalog().set('Outlines', dict(['First', dict(['Title', str('Chapter')], ['Dest', name('Gone')])]));
    doc.catalog().set('AA', dict(['WC', missing]));
    doc.Pages[0].Dict.set('AA', dict(['O', missing]));
    doc.catalog().set('AcroForm', dict(['Fields', [dict(['AA', dict(['K', missing])])]]));
    const paths = findings(reopen(doc)).map(i => i[1]).sort();
    expect(paths).toEqual(['Catalog/AA/WC/D', 'Catalog/AcroForm/Fields[0]/AA/K/D',
      'Catalog/Outlines[0]/Dest', 'Pages[1]/AA/O/D']);
  });

  it('follows local Next edges on external actions and distinguishes cycles from shared actions', () => {
    const doc = pageDoc();
    const uri = dict(['S', name('URI')], ['URI', str('https://example.invalid/chapter')]);
    const start = doc.allocObject(uri);
    const shared = doc.allocObject(dict(['S', name('GoTo')], ['D', [doc.pageRef(1), name('Fit')]]));
    const back = doc.allocObject(dict(['S', name('GoTo')], ['D', name('Missing')], ['Next', start]));
    uri.set('Next', [shared, shared, back]);
    doc.catalog().set('OpenAction', start);
    expect(findings(reopen(doc))).toEqual([
      ['NavigationMissingName', 'Catalog/OpenAction/Next[2]/D'],
      ['NavigationActionCycle', 'Catalog/OpenAction/Next[2]/Next'],
    ]);
  });

  it('checks page membership against the live page tree', () => {
    const doc = pageDoc();
    doc.AddPage();
    const target = doc.pageRef(2);
    const root = doc.resolve(doc.catalog().get('Pages')) as PdfDict;
    root.set('Kids', [doc.pageRef(1)]);
    doc.Pages[0].Dict.set('Annots', [link([target, name('Fit')]), link([ref(9999), name('Fit')]),
      link([ref(doc.pageRef(1).num, 1), name('Fit')])]);
    expect(findings(doc).map(i => i[0])).toEqual(Array(3).fill('NavigationDeadPage'));
  });

  it('requires an explicit catalog open destination while allowing names in a GoTo action', () => {
    const doc = pageDoc();
    doc.SetNamedDestination('Intro', {page: 1});
    doc.catalog().set('OpenAction', str('Intro'));
    expect(findings(reopen(doc))).toEqual([['NavigationInvalidView', 'Catalog/OpenAction']]);
    doc.catalog().set('OpenAction', dict(['S', name('GoTo')], ['D', str('Intro')]));
    expect(reopen(doc).ValidateNavigation().Passed).toBe(true);
  });

  it('reads a flat name tree in a bounded number of passes for distinct named links', () => {
    const doc = pageDoc();
    const entries: PdfObject[] = [], links: PdfDict[] = [];
    for (let i = 0; i < 100; i++) {
      const key = str('Chapter' + i.toString().padStart(3, '0'));
      entries.push(key, [doc.pageRef(1), name('Fit')]);
      links.push(link(key));
    }
    doc.catalog().set('Names', dict(['Dests', dict(['Names', entries])]));
    doc.Pages[0].Dict.set('Annots', links);
    const resolve = doc.resolve.bind(doc);
    let reads = 0;
    doc.resolve = obj => {
      if (obj === entries) reads++;
      return resolve(obj);
    };
    expect(doc.ValidateNavigation().Passed).toBe(true);
    expect(reads).toBeLessThanOrEqual(2);
  });

  it('has identical asynchronous findings and honors cancellation', async () => {
    const doc = pageDoc();
    doc.Pages[0].Dict.set('Annots', [link(str('Missing'))]);
    const control = new AbortController();
    expect((await doc.ValidateNavigationAsync()).Issues).toEqual(doc.ValidateNavigation().Issues);
    const reason = new Error('cancel audit');
    await expect(doc.ValidateNavigationAsync({signal: control.signal, onProgress: () => control.abort(reason)}))
      .rejects.toBe(reason);
  });
});
