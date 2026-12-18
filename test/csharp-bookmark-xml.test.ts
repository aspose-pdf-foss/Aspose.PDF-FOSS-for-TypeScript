import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { Document, LoadLimits, PdfParseError, ResourceLimitError, type OutlineItem } from '../src/index.js';
import { name, type PdfDict, type PdfObject } from '../src/types.js';
import { buildOutlinePdf } from './helpers/build-outline-pdf.js';

const fixture = (file: string) => readFileSync(new URL('./fixtures/csharp-bookmarks/' + file, import.meta.url));
const cppFixture = (file: string) => readFileSync(new URL('./fixtures/cpp-bookmarks/' + file, import.meta.url));
function empty() {
  const doc = Document.New();
  for (let n = 0; n < 3; n++) doc.AddPage();
  return doc;
}

const tree: OutlineItem[] = [
  { Title: 'Café & <章> 📖', Open: false, Dest: { page: 3, view: { type: 'XYZ', left: -5.5, top: 720, zoom: 1.25 } },
    Children: [
      { Title: 'Repeat', Open: true, Children: [
        { Title: 'Repeat', Dest: { page: 2, view: { type: 'FitR', left: 1, bottom: 2, right: 300, top: 400 } } },
        { Title: '', Dest: { page: 1, view: { type: 'Fit' } } },
      ] },
      { Title: 'Across', Dest: { page: 2, view: { type: 'FitH', top: 333.25 } } },
      { Title: 'Down', Dest: { page: 1, view: { type: 'FitV', left: 40 } } },
    ] },
  { Title: 'Bounds', Dest: { page: 2, view: { type: 'FitB' } } },
  { Title: 'Top', Dest: { page: 1, view: { type: 'FitBH', top: 660 } } },
  { Title: 'Left', Dest: { page: 3, view: { type: 'FitBV', left: 55 } } },
  { Title: 'Heading' },
];

describe('C# PdfBookmarkEditor XML', () => {
  it('reports the same four C++ losses for ISO8859-1 bytes and decoded text before appending', () => {
    const doc = Document.New();
    doc.AddPage();
    doc.SetNamedDestination('intro', { page: 1 });
    const bytes = cppFixture('actions.xml');
    const result = doc.ImportCSharpBookmarkXml(bytes);
    expect(result).toEqual({ imported: 0, losses: [
      { path: [1], title: 'Styled', reason: expect.stringMatching(/Style/) },
      { path: [1], title: 'Styled', reason: expect.stringMatching(/Named/) },
      { path: [2], title: 'Link', reason: expect.stringMatching(/attribute.*URI/) },
      { path: [2], title: 'Link', reason: expect.stringMatching(/action.*URI/) },
    ] });
    expect(doc.ImportCSharpBookmarkXml(bytes.toString('ascii'))).toEqual(result);
    expect(doc.GetOutlines()).toEqual([]);
    expect(doc.ImportCSharpBookmarkXml(bytes, { allowLoss: true })).toEqual({ ...result, imported: 2 });
    expect(doc.GetOutlines()).toEqual([{ Title: 'Styled' }, { Title: 'Link' }]);
  });

  it('decodes C++ numeric title references without inferring support for literal target attributes', () => {
    const doc = empty();
    expect(doc.ImportCSharpBookmarkXml(cppFixture('unicode.xml'))).toMatchObject({
      imported: 0, losses: [
        { path: [1], title: 'Café 章 📖', reason: expect.stringMatching(/Named/) },
        { path: [1, 1], title: 'Link', reason: expect.stringMatching(/attribute.*URI/) },
        { path: [1, 1], title: 'Link', reason: expect.stringMatching(/action.*URI/) },
      ],
    });
  });

  it('reads literal Latin-1 bytes under the alias and leaves decoded strings alone', () => {
    const doc = empty();
    const header = '<?xml version="1.0" encoding="iso8859-1"?>';
    doc.ImportCSharpBookmarkXml(Buffer.from(header + '<Bookmark><Title>Café</Title></Bookmark>', 'latin1'));
    doc.ImportCSharpBookmarkXml(header + '<Bookmark><Title>章</Title></Bookmark>');
    expect(doc.GetOutlines()).toEqual([{ Title: 'Café' }, { Title: '章' }]);
  });

  it('rejects other encodings and invalid character references even with loss approval', () => {
    const doc = empty();
    for (const [encoding, title] of [['ISO8859-2', 'Test'], ['ISO8859-1', '&#0;']]) {
      const bytes = Buffer.from(`<?xml version="1.0" encoding="${encoding}"?><Bookmark><Title>${title}</Title></Bookmark>`);
      expect(() => doc.ImportCSharpBookmarkXml(bytes, { allowLoss: true })).toThrow(PdfParseError);
    }
    expect(doc.GetOutlines()).toEqual([]);
  });

  it('appends a Latin-1 .NET export with direct title text, nested expansion states and all eight views', () => {
    const doc = empty();
    const existing = { Title: 'Existing' };
    doc.SetOutlines([existing]);
    expect(doc.ImportCSharpBookmarkXml(fixture('tree.xml'))).toEqual({ imported: 10, losses: [] });
    const saved = Document.Open(doc.Save());
    expect(saved.GetOutlines()).toEqual([existing, ...tree]);
    const root = saved.resolve(saved.catalog().get('Outlines')) as PdfDict;
    expect(root.get('Count')).toBe(6);
  });

  it('writes the C# tree from direct targets and a local GoTo action and reads back UTF-8', () => {
    const doc = empty();
    const input = structuredClone(tree);
    const child = input[0].Children![0].Children![0];
    if (!child.Dest || !('page' in child.Dest)) throw new Error('expected a local destination');
    child.Action = { type: 'goto', ...child.Dest };
    delete child.Dest;
    doc.SetOutlines(input);
    const { xml, losses } = doc.ExportCSharpBookmarkXml();
    expect(losses).toEqual([]);
    const normalize = (s: string) => s.slice(s.indexOf('<Bookmark>')).replace(/\r\n/g, '\n').trim();
    expect(normalize(xml!)).toBe(normalize(fixture('tree.xml').toString('latin1')));
    const out = empty();
    expect(out.ImportCSharpBookmarkXml(Buffer.from(xml!))).toEqual({ imported: 10, losses: [] });
    expect(Document.Open(out.Save()).GetOutlines()).toEqual(tree);
  });

  it('preserves significant title spaces while ignoring line indentation between nested elements', () => {
    const doc = empty();
    doc.SetOutlines([{ Title: '  A & B  ', Children: [{ Title: 'C\rD' }] }]);
    const out = empty();
    out.ImportCSharpBookmarkXml(doc.ExportCSharpBookmarkXml().xml!);
    expect(out.GetOutlines()).toEqual(doc.GetOutlines());
    out.ImportCSharpBookmarkXml('<Bookmark><Title>\n  Parent\n  <Title>Child</Title>\n</Title></Bookmark>');
    expect(out.GetOutlines()[1].Title).toBe('Parent');
  });

  it('reports destinations and actions in tree order and never treats a remote page as local', () => {
    const doc = empty();
    doc.SetOutlines([{ Title: 'First', Dest: { page: 1, view: { type: 'FitH' } } },
      { Title: 'Second', Action: { type: 'uri', uri: 'https://example.org/' } }]);
    expect(doc.ExportCSharpBookmarkXml().losses.map(l => l.path)).toEqual([[1], [2]]);
    const xml = '<Bookmark><Title Action="GoToR" Page="2 Fit">Remote</Title></Bookmark>';
    expect(doc.ImportCSharpBookmarkXml(xml, { allowLoss: true })).toMatchObject({
      imported: 1, losses: [{ path: [1], title: 'Remote' }],
    });
    expect(doc.GetOutlines()[2]).toEqual({ Title: 'Remote' });
  });

  it('reports the C# action label without fabricating a target and accepts a bare page number', () => {
    const doc = empty();
    const xml = fixture('actions.xml');
    const before = doc.Save();
    const result = doc.ImportCSharpBookmarkXml(xml);
    expect(result).toEqual({ imported: 0, losses: [{ path: [1], title: 'External', reason: expect.stringMatching(/URI/) }] });
    expect(doc.Save()).toEqual(before);
    expect(doc.ImportCSharpBookmarkXml(xml, { allowLoss: true })).toEqual({ imported: 4, losses: result.losses });
    expect(doc.GetOutlines()).toEqual([
      { Title: 'External' },
      { Title: 'Named', Dest: { page: 2, view: { type: 'XYZ', left: 0, top: 0, zoom: 0 } } },
      { Title: 'Default', Dest: { page: 1, view: { type: 'XYZ', left: 0, top: 0, zoom: 0 } } },
      { Title: 'Top', Dest: { page: 2, view: { type: 'FitH', top: 0 } } },
    ]);
  });

  it('matches C# action names and projections only after loss approval', () => {
    const doc = empty();
    doc.SetNamedDestination('intro', { page: 2 });
    doc.SetOutlines([
      { Title: 'External', Action: { type: 'uri', uri: 'https://example.org/' } },
      { Title: 'Named', Dest: { name: 'intro' } },
      { Title: 'Default', Dest: { page: 1, view: { type: 'XYZ' } } },
      { Title: 'Top', Dest: { page: 2, view: { type: 'FitH' } } },
    ]);
    const result = doc.ExportCSharpBookmarkXml();
    expect(result.xml).toBeUndefined();
    expect(result.losses.map(l => l.path)).toEqual([[1], [2], [3], [4]]);
    const allowed = doc.ExportCSharpBookmarkXml({ allowLoss: true });
    expect(allowed.losses).toEqual(result.losses);
    expect(allowed.xml!.slice(allowed.xml!.indexOf('<Bookmark>')).trim())
      .toBe(fixture('actions.xml').toString().split('\r\n').slice(1).join('\n').trim());
  });

  it('skips unknown subtrees only with approval and keeps sibling paths, CDATA and mixed text distinct', () => {
    const doc = empty();
    const xml = '<Bookmark><Title Open="False">A<![CDATA[ & B]]><Vendor><Title>Drop</Title></Vendor>' +
      '<Title Page="1 FitV ">Keep</Title>C<Title Open="maybe" Foo="bar">More</Title></Title></Bookmark>';
    const result = doc.ImportCSharpBookmarkXml(xml);
    expect(result.imported).toBe(0);
    expect(result.losses.map(l => l.path)).toEqual([[1, 1], [1, 3], [1, 3]]);
    expect(result.losses.map(l => l.reason).join(' ')).toMatch(/Vendor/);
    expect(doc.GetOutlines()).toEqual([]);
    expect(doc.ImportCSharpBookmarkXml(xml, { allowLoss: true }).imported).toBe(3);
    expect(doc.GetOutlines()).toEqual([{ Title: 'A & BC', Open: false, Children: [
      { Title: 'Keep', Dest: { page: 1, view: { type: 'FitV', left: null } } }, { Title: 'More' },
    ] }]);
  });

  it.each(['0', '4 Fit', '2 Vendor', '2 FitR 1 2 3', '2 FitH Infinity', '1 XYZ 0 NaN 0', '1 Fit 2'])(
    'reports an invalid Page "%s" before appending', page => {
      const doc = empty();
      const xml = '<Bookmark><Title Page="' + page + '">Test</Title></Bookmark>';
      expect(doc.ImportCSharpBookmarkXml(xml)).toMatchObject({ imported: 0, losses: [{ path: [1] }] });
      expect(doc.ImportCSharpBookmarkXml(xml, { allowLoss: true }).imported).toBe(1);
      expect(doc.GetOutlines()).toEqual([{ Title: 'Test' }]);
    });

  it('flags styling, chained actions, malformed targets and forbidden characters without altering the PDF', () => {
    const doc = empty();
    doc.SetOutlines([{ Title: 'A\0B', Bold: true }]);
    const root = doc.resolve(doc.catalog().get('Outlines')) as PdfDict;
    const item = doc.resolve(root.get('First')) as PdfDict;
    item.set('A', new Map<string, PdfObject>([['S', name('GoTo')], ['D', [doc.tryPageRef(1)!, name('Mystery')]], ['Next', []]]));
    const before = doc.Save();
    expect(doc.ExportCSharpBookmarkXml().xml).toBeUndefined();
    const { xml, losses } = doc.ExportCSharpBookmarkXml({ allowLoss: true });
    for (const reason of ['Mystery', 'Next', 'bold', 'XML']) expect(losses.some(l => l.reason.includes(reason))).toBe(true);
    expect(xml).toContain('A&#xFFFD;B');
    expect(doc.Save()).toEqual(before);
  });

  it('rejects malformed or wrong-dialect XML even in lossy mode, and enforces byte limits before decoding', () => {
    const doc = Document.Open(buildOutlinePdf(), { limits: LoadLimits.defaults.with({ maxDecodedStreamBytes: 64 }) });
    for (const xml of ['<Bookmarks/>', '<Bookmark><Title></Bookmark>', '<!DOCTYPE x><Bookmark/>', '<Bookmark/>extra']) {
      expect(() => doc.ImportCSharpBookmarkXml(xml, { allowLoss: true })).toThrow(PdfParseError);
    }
    expect(() => doc.ImportCSharpBookmarkXml(fixture('tree.xml'))).toThrow(ResourceLimitError);
    expect(doc.isModifiedInternal()).toBe(false);
  });
});
