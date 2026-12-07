import { describe, expect, it } from 'vitest';
import { Document } from '../src/document.js';
import { PdfParseError, ResourceLimitError } from '../src/errors.js';
import { LoadLimits } from '../src/loadlimits.js';
import { type PdfDict, name, ref } from '../src/types.js';
import { buildOutlinePdf } from './helpers/build-outline-pdf.js';
import { buildRawPdf } from './helpers/build-page-tree-pdf.js';

const open = () => Document.Open(buildOutlinePdf());
const nested = `<Bookmarks>
  <Bookmark><Title> A &amp; B </Title><PageNumber>2</PageNumber>
    <Children><Bookmark><Title> A &amp; B </Title><PageNumber>0</PageNumber></Bookmark></Children>
  </Bookmark><Bookmark><Title>末</Title><PageNumber>1</PageNumber>
    <Action>org.aspose.pdf.GoToAction@2f92e0f4</Action></Bookmark></Bookmarks>`;
const local = (page: number) => ({ page, view: { type: 'XYZ', left: null, top: null, zoom: 0 } });

describe('ImportJavaBookmarkXml', () => {
  it('reports an inline target page and keeps its bookmark as a heading on opt-in', () => {
    const doc = Document.Open(buildRawPdf([
      '<< /Type /Catalog /Pages 2 0 R >>',
      '<< /Type /Pages /Kids [<< /Type /Page /Parent 2 0 R >>] /Count 1 /MediaBox [0 0 10 10] >>',
    ]));
    const xml = '<Bookmarks><Bookmark><Title>Inline</Title><PageNumber>1</PageNumber></Bookmark></Bookmarks>';
    expect(doc.Pages).toHaveLength(1);
    const rejected = doc.ImportJavaBookmarkXml(xml);
    expect(rejected).toEqual({ imported: 0, losses: [{ path: [1], title: 'Inline',
      reason: expect.stringMatching(/indirect/i),
    }] });
    expect(doc.isModifiedInternal()).toBe(false);
    expect(doc.ImportJavaBookmarkXml(xml, { allowLoss: true })).toEqual({ imported: 1, losses: rejected.losses });
    expect(Document.Open(doc.Save()).GetOutlines()).toEqual([{ Title: 'Inline' }]);
  });

  it('reports the later occurrence when a PDF destination can address only the shared page object', () => {
    const doc = Document.Open(buildRawPdf([
      '<< /Type /Catalog /Pages 2 0 R >>',
      '<< /Type /Pages /Kids [3 0 R 3 0 R] /Count 2 /MediaBox [0 0 10 10] >>',
      '<< /Type /Page /Parent 2 0 R >>',
    ]));
    const xml = `<Bookmarks><Bookmark><Title>First</Title><PageNumber>1</PageNumber></Bookmark>
      <Bookmark><Title>Second</Title><PageNumber>2</PageNumber></Bookmark></Bookmarks>`;
    const rejected = doc.ImportJavaBookmarkXml(xml);
    expect(rejected).toEqual({ imported: 0, losses: [{ path: [2], title: 'Second',
      reason: expect.stringMatching(/2.*1/),
    }] });
    expect(doc.GetOutlines()).toEqual([]);
    expect(doc.isModifiedInternal()).toBe(false);
    expect(doc.ImportJavaBookmarkXml(xml, { allowLoss: true })).toEqual({ imported: 2, losses: rejected.losses });
    expect(Document.Open(doc.Save()).GetOutlines().map(item => item.Dest)).toEqual([local(1), local(1)]);
  });

  it.each([false, true])('appends in order and preserves native bookmark dictionaries (incremental %s)', incremental => {
    const doc = open();
    const rootRef = doc.catalog().get('Outlines');
    const root = doc.resolve(rootRef) as PdfDict;
    const lastRef = root.get('Last');
    const last = doc.resolve(lastRef) as PdfDict;
    last.set('ProducerKey', name('Private'));
    // The catalog can point at an item independently of the outline links.
    doc.catalog().set('OriginalLast', lastRef!);
    expect(doc.ImportJavaBookmarkXml(new TextEncoder().encode(nested))).toEqual({ imported: 3, losses: [] });
    expect(doc.catalog().get('Outlines')).toBe(rootRef);
    expect(doc.resolve(rootRef)).toBe(root);
    expect(doc.resolve(lastRef)).toBe(last);
    expect(root.get('Count')).toBe(7);
    const next = doc.resolve(last.get('Next')) as PdfDict;
    expect(next.get('Prev')).toEqual(lastRef);
    expect(next.get('Parent')).toEqual(rootRef);
    const appended = doc.GetOutlines().slice(3);
    expect(appended).toEqual([
      { Title: ' A & B ', Dest: local(2), Open: true, Children: [{ Title: ' A & B ' }] },
      { Title: '末', Dest: local(1) },
    ]);
    const reopened = Document.Open(doc.Save({ incremental }));
    expect(reopened.GetOutlines().slice(3)).toEqual(appended);
    const old = reopened.resolve(reopened.catalog().get('OriginalLast')) as PdfDict;
    expect(old.get('ProducerKey')).toEqual(name('Private'));
    expect((reopened.resolve(old.get('Next')) as PdfDict).get('Prev')).toEqual(reopened.catalog().get('OriginalLast'));
  });

  it('reports every lost target before mutation and imports the available pages on opt-in', () => {
    const doc = open();
    const xml = `<Bookmarks><Bookmark><Title>group</Title><Children>
      <Bookmark><Title>again</Title><PageNumber>2</PageNumber><Action>org.aspose.pdf.GoToURIAction@123</Action></Bookmark>
      <Bookmark><Title>again</Title><PageNumber>4</PageNumber></Bookmark>
      <Bookmark><Title>again</Title><PageNumber>1.5</PageNumber></Bookmark>
      <Bookmark><Title>again</Title><PageNumber>0</PageNumber><Action>org.aspose.pdf.GoToAction@123</Action></Bookmark>
    </Children></Bookmark></Bookmarks>`;
    const before = doc.Save({ incremental: true });
    const rejected = doc.ImportJavaBookmarkXml(xml);
    expect(rejected.imported).toBe(0);
    expect(rejected.losses.map(e => [e.path, e.title])).toEqual([1, 2, 3, 4].map(i => [[1, i], 'again']));
    expect(rejected.losses[0].reason).toContain('GoToURIAction');
    expect(doc.Save({ incremental: true })).toEqual(before);
    const { imported, losses } = doc.ImportJavaBookmarkXml(xml, { allowLoss: true });
    expect(imported).toBe(5);
    expect(losses).toEqual(rejected.losses);
    expect(doc.GetOutlines().at(-1)?.Children?.map(i => i.Dest)).toEqual([local(2), undefined, undefined, undefined]);
  });

  it('does not create an outline for an empty import and creates one for new items', () => {
    const doc = open();
    doc.SetOutlines([]);
    expect(doc.ImportJavaBookmarkXml('<Bookmarks/>')).toEqual({ imported: 0, losses: [] });
    expect(doc.catalog().has('Outlines')).toBe(false);
    expect(doc.ImportJavaBookmarkXml(nested).imported).toBe(3);
    const root = doc.resolve(doc.catalog().get('Outlines')) as PdfDict;
    expect(root.get('Count')).toBe(3);
    expect(Document.Open(doc.Save()).GetOutlines()).toHaveLength(2);
  });

  it.each(['<Bookmarks/><extra/>', '<!DOCTYPE Bookmarks><Bookmarks/>', '<Bookmarks><Bookmark></Bookmarks>', '<Other/>',
    '<Bookmarks><Bookmark><Zoom>2</Zoom></Bookmark></Bookmarks>',
    '<Bookmarks><Bookmark><Action URL="example"/></Bookmark></Bookmarks>',
    '<Bookmarks><Bookmark><PageNumber>1</PageNumber><PageNumber>2</PageNumber></Bookmark></Bookmarks>'])(
    'rejects malformed or foreign documents atomically', xml => {
      const doc = open();
      expect(() => doc.ImportJavaBookmarkXml(xml, { allowLoss: true })).toThrow(PdfParseError);
      expect(doc.isModifiedInternal()).toBe(false);
    });

  it('uses the receiving document XML byte limit before appending', () => {
    const doc = Document.Open(buildOutlinePdf(), { limits: LoadLimits.defaults.with({ maxDecodedStreamBytes: 64 }) });
    expect(() => doc.ImportJavaBookmarkXml(nested)).toThrow(ResourceLimitError);
    expect(doc.isModifiedInternal()).toBe(false);
  });

  it('checks a catalog that would exceed its item limit before installing the first outline', () => {
    const doc = Document.Open(buildOutlinePdf(), { limits: LoadLimits.defaults.with({ maxContainerItems: 16 }) });
    const catalog = doc.catalog();
    catalog.delete('Outlines');
    while (catalog.size < 16) catalog.set('Private' + catalog.size, true);
    const before = [...doc.objectEntries()].length;
    expect(() => doc.ImportJavaBookmarkXml('<Bookmarks><Bookmark/></Bookmarks>')).toThrow(ResourceLimitError);
    expect(catalog.has('Outlines')).toBe(false);
    expect([...doc.objectEntries()]).toHaveLength(before);
  });

  it('does not detach existing entries when the last sibling pointer is inconsistent', () => {
    const doc = open();
    const root = doc.resolve(doc.catalog().get('Outlines')) as PdfDict;
    root.set('Last', ref(7)); // the first item still has a successor
    const before = [...doc.objectEntries()].length;
    expect(() => doc.ImportJavaBookmarkXml(nested)).toThrow(PdfParseError);
    expect([...doc.objectEntries()]).toHaveLength(before);
    expect(doc.GetOutlines().map(i => i.Title)).toEqual(['Chapter 1', 'Chapter 2', 'Chapter 3']);
  });
});
