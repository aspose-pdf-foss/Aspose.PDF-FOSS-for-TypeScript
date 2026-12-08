import { describe, expect, it } from 'vitest';
import { Document } from '../src/document.js';
import { nameTreeEntries } from '../src/nametree.js';
import { type PdfDict, type PdfObject } from '../src/types.js';
import { buildEmbeddedFileTarget } from './helpers/build-attachment-pdf.js';
import { buildClassicPdf } from './helpers/build-pdf.js';

function entries(doc: Document) {
  const names = doc.resolve(doc.catalog().get('Names')) as PdfDict | null;
  return [...nameTreeEntries(doc, names?.get('EmbeddedFiles'))];
}

describe('Document.Merge attachments', () => {
  it('keeps name-tree collisions, sibling keys, and the same filespec for the catalog and page attachment', () => {
    const first = Document.Open(buildEmbeddedFileTarget());
    const second = Document.Open(buildClassicPdf(1));
    second.Pages[0].AddFileAttachment({
      rect: [1, 2, 20, 21], name: 'readme.txt', bytes: Uint8Array.of(42), addToCatalog: true,
      relationship: 'Data', description: 'second file', mimeType: 'text/plain', compress: false,
    });
    second.AddAttachment('readme.txt_2', Uint8Array.of(9));
    const before = [first.Save(), second.Save()];
    const live = Document.Merge(first, second);
    const merged = Document.Open(live.Save());
    const byKey = new Map(entries(merged).map(([k, v]) => [Buffer.from(k.bytes).toString('latin1'), v]));
    expect([...byKey.keys()]).toEqual(['readme.txt', 'readme.txt_2', 'readme.txt_3']);
    const files = merged.GetAttachments();
    expect(files.map(f => [f.Name, Buffer.from(f.GetBytes()).toString('hex')])).toEqual([
      ['readme.txt', '68656c6c6f206174746163686d656e74'], ['readme.txt', '2a'], ['readme.txt_2', '09'],
    ]);
    const file = files[1];
    expect([file.Description, file.Relationship, file.MimeType]).toEqual(['second file', 'Data', 'text/plain']);
    expect(file.Dict).toBe(merged.resolve(byKey.get('readme.txt_3')));
    expect(file.Dict).toBe(merged.resolve(merged.Pages[1].Annotations[0].Dict.get('FS')));
    expect(merged.GetAssociatedFiles().map(f => f.Dict)).toEqual([file.Dict, files[2].Dict]);
    expect(merged.GetAssociatedFiles()[0].Dict).toBe(file.Dict);
    for (const f of live.GetAttachments().filter(f => f.Name === 'readme.txt')) f.GetBytes()[0] = 0;
    expect(first.GetAttachments()[0].GetBytes()[0]).toBe(0x68);
    expect(second.GetAttachments()[0].GetBytes()[0]).toBe(42);
    expect([first.Save(), second.Save()]).toEqual(before);
  });

  it('keeps AF-only files from a zero-page input outside the embedded-files name tree', () => {
    const source = Document.Open(buildClassicPdf(0));
    source.AddAttachment('data.bin', Uint8Array.of(3), { relationship: 'Source' });
    source.catalog().delete('Names');
    const merged = Document.Open(Document.Merge(source).Save());
    expect(merged.GetAssociatedFiles().map(f => [f.Name, f.Relationship, ...f.GetBytes()])).toEqual([['data.bin', 'Source', 3]]);
    expect(merged.GetAttachments()).toEqual([]);
  });

  it('retains the UTF-16 spelling of a renamed byte-string key', () => {
    const source = Document.Open(buildEmbeddedFileTarget());
    const filespec = entries(source)[0][1];
    const key = { kind: 'string' as const, bytes: Uint8Array.of(0xfe, 0xff, 0x00, 0x61) };
    const names = source.resolve(source.catalog().get('Names')) as PdfDict;
    names.set('EmbeddedFiles', new Map<string, PdfObject>([['Names', [key, filespec]]]));
    const merged = Document.Open(Document.Merge(source, source).Save());
    expect(entries(merged).map(([k]) => Buffer.from(k.bytes).toString('hex'))).toEqual(['feff0061', 'feff0061005f0032']);
  });
});
