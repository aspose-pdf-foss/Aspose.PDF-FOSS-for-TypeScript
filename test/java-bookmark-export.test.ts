import { describe, expect, it } from 'vitest';
import { Document } from '../src/document.js';
import { isArray, name, type PdfDict, type PdfObject } from '../src/types.js';
import { buildOutlinePdf } from './helpers/build-outline-pdf.js';

const open = () => Document.Open(buildOutlinePdf());
const first = (doc: Document) => {
  const root = doc.resolve(doc.catalog().get('Outlines')) as PdfDict;
  return doc.resolve(root.get('First')) as PdfDict;
};

describe('Java bookmark XML export', () => {
  it('exports headings and the Java default local view without requiring an override', () => {
    const doc = open();
    doc.SetOutlines([{ Title: '母 & <x>\r', Children: [{ Title: 'Nested', Dest: {
      page: 2, view: { type: 'XYZ', left: null, top: null, zoom: 0 },
    } }] }]);
    const { xml, losses } = doc.ExportJavaBookmarkXml();
    expect(losses).toEqual([]);
    expect(xml).toContain('母 &amp; &lt;x&gt;&#xD;');
    expect(xml).toMatch(/<PageNumber>0<\/PageNumber>[\s\S]*<Children>[\s\S]*<PageNumber>2<\/PageNumber>/);
  });

  it('identifies same-title bookmarks by their path and reports views, styling and actions before emitting XML', () => {
    const doc = open();
    doc.SetOutlines([{ Title: 'same', Children: [
      { Title: 'same', Dest: { page: 1, view: { type: 'XYZ', left: 18, zoom: 2 } } },
      { Title: 'same', Bold: true, Action: { type: 'uri', uri: 'https://example.org/' } },
    ], Open: false }]);
    const before = doc.Save();
    const result = doc.ExportJavaBookmarkXml();
    expect(result.xml).toBeUndefined();
    const reasons = (path: number[]) => result.losses.filter(l => String(l.path) === String(path)).map(l => l.reason).join(' ');
    expect(reasons([1])).toMatch(/collapsed/i);
    expect(reasons([1, 1])).toMatch(/XYZ/);
    expect(reasons([1, 2])).toMatch(/URI/);
    expect(reasons([1, 2])).toMatch(/bold/i);
    const allowed = doc.ExportJavaBookmarkXml({ allowLoss: true });
    expect(allowed.losses).toEqual(result.losses);
    expect(allowed.xml).toContain('<PageNumber>1</PageNumber>');
    expect(allowed.xml).not.toContain('example.org');
    expect(doc.Save()).toEqual(before);
  });

  it('resolves named local destinations and reports opaque, chained and unresolved targets', () => {
    const doc = open();
    doc.SetOutlines([{ Title: 'named', Dest: { name: 'chap3' } }, { Title: 'unknown' }]);
    const item = first(doc);
    item.delete('Dest');
    item.set('A', new Map<string, PdfObject>([['S', name('GoTo')], ['D', name('chap3')], ['Next', []]]));
    const second = doc.resolve(item.get('Next')) as PdfDict;
    second.set('A', new Map([['S', name('VendorAction')]]));
    const { xml, losses } = doc.ExportJavaBookmarkXml({ allowLoss: true });
    expect(xml).toMatch(/<Title>named<\/Title>\s*<PageNumber>2<\/PageNumber>/);
    expect(losses.map(l => l.reason).join(' ')).toMatch(/named destination/i);
    expect(losses.map(l => l.reason).join(' ')).toContain('Next');
    expect(losses.map(l => l.reason).join(' ')).toContain('VendorAction');
    item.delete('A');
    item.set('Dest', name('missing'));
    expect(doc.ExportJavaBookmarkXml().losses.some(l => /unresolved/i.test(l.reason))).toBe(true);
  });

  it('reports an XML-forbidden title character before replacing it', () => {
    const doc = open();
    doc.SetOutlines([{ Title: 'A\0B' }]);
    expect(doc.ExportJavaBookmarkXml().xml).toBeUndefined();
    expect(doc.ExportJavaBookmarkXml({ allowLoss: true }).xml).toContain('A\uFFFDB');
  });

  it('exports a heading with explicit PDF null entries without reporting a lost target', () => {
    const doc = open();
    doc.SetOutlines([{ Title: 'Heading' }]);
    first(doc).set('Dest', null).set('A', null).set('SE', null);
    const result = doc.ExportJavaBookmarkXml();
    expect(result.losses).toEqual([]);
    expect(result.xml).toContain('<PageNumber>0</PageNumber>');
  });

  it('distinguishes default black from a bookmark color Java cannot retain', () => {
    const doc = open();
    doc.SetOutlines([{ Title: 'Black', Color: [0, 0, 0] }, { Title: 'Red', Color: [1, 0, 0] }]);
    const { losses } = doc.ExportJavaBookmarkXml();
    expect(losses.map(l => l.title)).toEqual(['Red']);
  });

  it('exports the same first occurrence of a shared leaf as GetOutlines', () => {
    const doc = open();
    doc.SetOutlines([{ Title: 'Shared', Dest: { page: 2, view: { type: 'XYZ', zoom: 0 } } }]);
    const tree = doc.resolve(doc.catalog().get('Pages')) as PdfDict;
    const kids = tree.get('Kids');
    if (!isArray(kids)) throw Error('missing page tree kids');
    kids.push(kids[1]);
    tree.set('Count', 4);
    const saved = Document.Open(doc.Save());
    expect(saved.GetOutlines()[0].Dest).toMatchObject({ page: 2 });
    expect(saved.ExportJavaBookmarkXml().xml).toContain('<PageNumber>2</PageNumber>');
  });
});
