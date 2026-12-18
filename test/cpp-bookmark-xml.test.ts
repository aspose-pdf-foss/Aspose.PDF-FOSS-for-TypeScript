import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { Document, LoadLimits, PdfParseError, ResourceLimitError, type OutlineItem } from '../src/index.js';
import { name, type PdfDict, type PdfObject } from '../src/types.js';
import { buildOutlinePdf } from './helpers/build-outline-pdf.js';

const fixture = (file: string) => readFileSync(new URL('./fixtures/cpp-bookmarks/' + file, import.meta.url));
function target() {
  const doc = Document.New();
  doc.AddPage();
  doc.SetNamedDestination('intro', { page: 1 });
  return doc;
}

describe('C++ PdfBookmarkEditor XML', () => {
  it('round-trips both targets and both style flags from the C++ export after saving', () => {
    const doc = target();
    const bytes = fixture('actions.xml');
    expect(doc.ImportCppBookmarkXml(bytes)).toEqual({ imported: 2, losses: [] });
    const saved = Document.Open(doc.Save());
    const [styled, link] = saved.GetOutlines();
    expect(styled).toEqual({ Title: 'Styled', Italic: true, Bold: true, Dest: { name: 'intro' } });
    expect(link.Action).toEqual({ type: 'uri', uri: 'https://example.org/' });
    expect(saved.ExportCppBookmarkXml()).toEqual({ xml: bytes.toString('ascii'), losses: [] });
    expect(saved.ExportCSharpBookmarkXml().xml).toBeUndefined();
    expect(saved.ExportJavaBookmarkXml().xml).toBeUndefined();
  });

  it('reads numeric titles and literal UTF-8 attributes from C++ and writes unambiguous ASCII XML', () => {
    const doc = target();
    doc.SetNamedDestination('café', { page: 1 });
    doc.SetOutlines([{ Title: 'Existing' }]);
    expect(doc.ImportCppBookmarkXml(fixture('unicode.xml'))).toEqual({ imported: 2, losses: [] });
    const { xml, losses } = Document.Open(doc.Save()).ExportCppBookmarkXml();
    expect(losses).toEqual([]);
    expect(xml).toContain('Named="caf&#233;"');
    expect(xml).toContain('URI="https://example.org/caf&#233;"');
    expect(xml).toContain('Caf&#233; &#31456; &#128214;');
    const copy = target();
    copy.SetNamedDestination('café', { page: 1 });
    expect(copy.ImportCppBookmarkXml(xml!)).toEqual({ imported: 3, losses: [] });
    expect(Document.Open(copy.Save()).GetOutlines()).toMatchObject([
      { Title: 'Existing' },
      { Title: 'Café 章 📖', Open: true, Dest: { name: 'café' }, Children: [
        { Title: 'Link', Action: { type: 'uri', uri: 'https://example.org/café' } },
      ] },
    ]);
  });

  it('keeps collapsed groups, escaped attributes, individual styles and all eight page views', () => {
    const doc = target();
    const views = [
      { type: 'Fit' }, { type: 'FitH', top: -1 }, { type: 'FitV', left: 34.5 },
      { type: 'FitR', left: 2, bottom: 3, right: 4, top: 5 }, { type: 'FitB' },
      { type: 'FitBH', top: 7 }, { type: 'FitBV', left: 8 }, { type: 'XYZ', left: 3, top: 4, zoom: 1.25 },
    ] as const;
    const pages = views.map(view => ({ Title: view.type, Dest: { page: 1, view } }));
    const uri = 'https://example.org/?a="A"&b=<B>';
    const tree: OutlineItem[] = [{ Title: 'A & <B>', Italic: true, Open: false, Children: [
      ...pages, { Title: 'Last', Bold: true, Action: { type: 'uri', uri } },
    ] }];
    doc.SetOutlines(tree);
    const { xml, losses } = doc.ExportCppBookmarkXml();
    expect(losses).toEqual([]);
    expect(xml).toContain('Style="italic" Open="False"');
    expect(xml).toContain('Page="1 FitR 2 3 4 5" Action="GoTo"');
    expect(xml).toContain('Style="bold" URI="https://example.org/?a=&quot;A&quot;&amp;b=&lt;B&gt;"');
    const copy = target();
    expect(copy.ImportCppBookmarkXml(Buffer.from(xml!))).toEqual({ imported: 10, losses: [] });
    expect(Document.Open(copy.Save()).GetOutlines()).toMatchObject(tree);
  });

  it.each([
    ['Named="absent" Action="GoTo"', /absent/],
    ['Page="1 Fit" Named="intro"', /conflict/i],
    ['URI="https://example.org/" Action="GoTo"', /conflict/i],
    ['URI="x" Action="URI" Named="intro"', /conflict/i],
    ['Action="URI"', /URI/], ['Action="Launch" Page="1"', /Launch/],
    ['Page="2 Fit"', /Page/], ['Page="1 FitR 1 2"', /Page/],
    ['Style="unbold"', /Style/], ['Open="sometimes"', /Open/], ['Vendor="x"', /Vendor/],
  ] as const)('reports %s at the child and never guesses a target', (attrs, reason) => {
    const doc = target();
    doc.SetOutlines([{ Title: 'Existing' }]);
    const before = doc.Save();
    const xml = `<Bookmark><Title>Parent<Title ${attrs}>Child</Title></Title></Bookmark>`;
    const strict = doc.ImportCppBookmarkXml(xml);
    expect(strict).toEqual({ imported: 0, losses: [{ title: 'Child', path: [1, 1], reason: expect.stringMatching(reason) }] });
    expect(doc.Save()).toEqual(before);
    expect(doc.ImportCppBookmarkXml(xml, { allowLoss: true })).toEqual({ ...strict, imported: 2 });
    expect(doc.GetOutlines()[1].Children).toEqual([{ Title: 'Child' }]);
  });

  it('withholds XML on unresolved names, chained actions, color and conflicting PDF targets', () => {
    const doc = target();
    doc.SetOutlines([{ Title: 'Missing', Dest: { name: 'gone' }, Color: [1, 0, 0] },
      { Title: 'Chain', Action: { type: 'uri', uri: 'https://example.org/' } },
      { Title: 'Both', Dest: { name: 'intro' } }]);
    const root = doc.resolve(doc.catalog().get('Outlines')) as PdfDict;
    const first = doc.resolve(root.get('First')) as PdfDict;
    const second = doc.resolve(first.get('Next')) as PdfDict;
    (doc.resolve(second.get('A')) as PdfDict).set('Next', []);
    (doc.resolve(root.get('Last')) as PdfDict).set('A', new Map<string, PdfObject>([['S', name('URI')]]));
    const before = doc.Save();
    const strict = doc.ExportCppBookmarkXml();
    expect(strict.xml).toBeUndefined();
    expect(strict.losses.map(l => l.path)).toEqual([[1], [1], [2], [3]]);
    expect(strict.losses[2].reason).toContain('Next');
    const allowed = doc.ExportCppBookmarkXml({ allowLoss: true });
    expect(allowed.losses).toEqual(strict.losses);
    expect(allowed.xml).toContain('<Title>Missing</Title>');
    expect(allowed.xml).toContain('<Title>Both</Title>');
    expect(doc.Save()).toEqual(before);
  });

  it('keeps named GoTo actions indirect and reads literal Latin-1 when the bytes are invalid UTF-8', () => {
    const doc = target();
    const xml = '<?xml version="1.0" encoding="ISO8859-1"?><Bookmark><Title Page="1">Café</Title></Bookmark>';
    expect(doc.ImportCppBookmarkXml(Buffer.from(xml, 'latin1'))).toEqual({ imported: 1, losses: [] });
    expect(doc.GetOutlines()).toEqual([{ Title: 'Café', Dest: { page: 1, view: { type: 'Fit' } } }]);
    const root = doc.resolve(doc.catalog().get('Outlines')) as PdfDict;
    const first = doc.resolve(root.get('First')) as PdfDict;
    first.delete('Dest');
    first.set('A', new Map<string, PdfObject>([['S', name('GoTo')], ['D', name('intro')]]));
    const result = doc.ExportCppBookmarkXml();
    expect(result.losses).toEqual([]);
    expect(result.xml).toContain('<Title Named="intro" Action="GoTo">Caf&#233;</Title>');
  });

  it('flags title trimming, missing interior coordinates and unusable URI payloads on export', () => {
    const doc = target();
    doc.SetOutlines([{ Title: ' Trim ' }, { Title: 'View', Dest: { page: 1, view: { type: 'XYZ', top: 72 } } },
      { Title: 'Blank', Action: { type: 'uri', uri: '  ' } }, { Title: 'Invalid', Action: { type: 'uri', uri: 'x\0y' } }]);
    const strict = doc.ExportCppBookmarkXml();
    expect(strict.xml).toBeUndefined();
    expect(strict.losses.map(l => l.path)).toEqual([[1], [2], [3], [4]]);
    const { xml } = doc.ExportCppBookmarkXml({ allowLoss: true });
    expect(xml).toContain('<Title>Trim</Title>');
    expect(xml).toContain('Page="1 XYZ 0 72"');
    expect(xml).not.toContain('URI');
    expect(target().ImportCppBookmarkXml(xml!)).toEqual({ imported: 4, losses: [] });
  });

  it('rejects broken XML and enforces load limits even with loss approval', () => {
    const doc = Document.Open(buildOutlinePdf(), { limits: LoadLimits.defaults.with({ maxDecodedStreamBytes: 96 }) });
    for (const xml of ['<Bookmarks/>', '<Bookmark><Title>First</Title><Title></Bookmark>', '<!DOCTYPE x><Bookmark/>',
      '<Bookmark><Title>&#0;</Title></Bookmark>', '<?xml version="1.0" encoding="other"?><Bookmark/>']) {
      expect(() => doc.ImportCppBookmarkXml(Buffer.from(xml), { allowLoss: true })).toThrow(PdfParseError);
    }
    expect(() => doc.ImportCppBookmarkXml(fixture('actions.xml'))).toThrow(ResourceLimitError);
    expect(doc.isModifiedInternal()).toBe(false);
  });
});
