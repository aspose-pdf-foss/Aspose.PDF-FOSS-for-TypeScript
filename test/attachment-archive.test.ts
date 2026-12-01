import { describe, expect, it } from 'vitest';
import { Document, LoadLimits, PdfParseError, ResourceLimitError, type AttachmentArchiveManifest } from '../src/index.js';
import { encodePdfByteString } from '../src/metadata.js';
import { isArray, isDict, isStream, name, type PdfObject } from '../src/types.js';
import { writeZip } from '../src/zip.js';
import { openZip } from '../src/zipread.js';
import { buildEmbeddedFileTarget } from './helpers/build-attachment-pdf.js';

const bytes = (text: string) => new TextEncoder().encode(text);
const string = (text: string): PdfObject => ({ kind: 'string', bytes: encodePdfByteString(text) });
const getManifest = (archive: Uint8Array): AttachmentArchiveManifest =>
  JSON.parse(new TextDecoder().decode(openZip(archive).read('manifest.json')));

function documentNames(doc: Document): PdfObject[] {
  const names = doc.resolve(doc.catalog().get('Names'));
  const branch = isDict(names) ? doc.resolve(names.get('EmbeddedFiles')) : undefined;
  const pairs = isDict(branch) ? doc.resolve(branch.get('Names')) : undefined;
  if (!isArray(pairs)) throw new Error('expected flat attachment name tree');
  return pairs;
}

function attachmentValues(doc: Document) {
  return doc.GetAttachments().map(a => ({
    name: a.Name, mime: a.MimeType, description: a.Description,
    creationDate: a.CreationDate, modDate: a.ModDate, relationship: a.Relationship, bytes: a.GetBytes(),
  }));
}

function fixtureArchive() {
  const source = Document.New();
  source.AddAttachment('a.txt', bytes('imported a'), { relationship: 'Data' });
  source.AddAttachment('z.txt', bytes('imported z'), { relationship: 'Source' });
  return source.ExportAttachmentArchive();
}

function target(): Document {
  const doc = Document.New();
  doc.AddAttachment('z.txt', bytes('original z'), { relationship: 'Supplement' });
  return Document.Open(doc.Save());
}

describe('attachment manifest archives', () => {
  it('round-trips aliases, metadata, payloads, and catalog association order after reopening the PDF', () => {
    const source = Document.Open(buildEmbeddedFileTarget());
    const regular = source.AddAttachment('résumé-資料.txt', bytes('portable payload'), {
      mimeType: 'text/plain', relationship: 'Supplement', description: 'Révision intégrale',
      creationDate: new Date('2024-01-02T03:04:05Z'), modDate: new Date('2025-02-03T04:05:06Z'),
    });
    const afOnly = source.AddAttachment('associated.xml', bytes('<payload/>'), { mimeType: 'application/xml' });
    afOnly.Dict.set('AFRelationship', name('VendorExtension'));
    const ef = source.resolve(regular.Dict.get('EF'));
    const stream = isDict(ef) ? source.resolve(ef.get('F')) : undefined;
    const params = isStream(stream) ? source.resolve(stream.dict.get('Params')) : undefined;
    if (!isDict(params)) throw new Error('expected embedded file parameters');
    params.set('CreationDate', string("D:20240102053405+02'30'"));
    const pairs = documentNames(source);
    const regularRef = pairs.find(value => source.resolve(value) === regular.Dict)!;
    const afOnlyIndex = pairs.findIndex(value => source.resolve(value) === afOnly.Dict);
    const afOnlyRef = pairs[afOnlyIndex];
    pairs.splice(afOnlyIndex - 1, 2);
    pairs.push(string('alternate key'), regularRef);
    source.catalog().set('AF', [afOnlyRef, regularRef]);
    const original = Document.Open(source.Save());

    const archive = original.ExportAttachmentArchive();
    const manifest = getManifest(archive);
    expect(manifest).toMatchObject({ kind: 'attachments', version: 1 });
    expect(manifest.files).toHaveLength(3);
    expect(manifest.files).toEqual(expect.arrayContaining([
      expect.objectContaining({ name: 'résumé-資料.txt', keys: ['alternate key', 'résumé-資料.txt'],
        creationDate: "D:20240102053405+02'30'" }),
      expect.objectContaining({ name: 'associated.xml', keys: [], relationship: 'VendorExtension' }),
    ]));
    const restored = Document.New();
    expect(restored.ImportAttachmentArchive(archive)).toEqual({ imported: 3, skipped: 0, replaced: 0 });
    const reopened = Document.Open(restored.Save());
    expect(attachmentValues(reopened)).toEqual(attachmentValues(original));
    expect(reopened.GetAssociatedFiles().map(a => [a.Name, a.Relationship, a.GetBytes()]))
      .toEqual(original.GetAssociatedFiles().map(a => [a.Name, a.Relationship, a.GetBytes()]));
    expect(reopened.GetAttachments().find(a => a.Name === 'readme.txt')?.CreationDate).toBeUndefined();
    expect(reopened.ExportAttachmentArchive()).toEqual(archive);
  });

  it('rejects a late destination collision without publishing the earlier file', () => {
    const doc = target();
    const original = doc.Save();
    expect(() => doc.ImportAttachmentArchive(fixtureArchive())).toThrow(/conflict.*z\.txt/i);
    expect(doc.GetAttachments().map(a => a.Name)).toEqual(['z.txt']);
    expect(doc.isModifiedInternal()).toBe(false);
    expect(doc.Save()).toEqual(original);
  });

  it('keeps individual name-tree fallbacks for a filespec without a stored display name', () => {
    const source = Document.New();
    const attachment = source.AddAttachment('a.txt', bytes('aliased'));
    attachment.Dict.delete('F');
    attachment.Dict.delete('UF');
    const pairs = documentNames(source);
    pairs.push(string('z.txt'), pairs[1]);
    const original = Document.Open(source.Save());
    const archive = original.ExportAttachmentArchive();
    const doc = Document.New();
    doc.ImportAttachmentArchive(archive);
    const reopened = Document.Open(doc.Save());
    expect(attachmentValues(reopened)).toEqual(attachmentValues(original));
    expect(reopened.GetAssociatedFiles()[0].Name).toBe('');

    const existing = Document.New();
    existing.AddAttachment('a.txt', bytes('destination'));
    documentNames(existing)[0] = string('different key');
    expect(() => existing.ImportAttachmentArchive(archive)).toThrow(/conflict.*a\.txt/i);
  });

  it.each(['skip', 'replace'] as const)('applies the %s policy to the filespec as a unit', onConflict => {
    const doc = target();
    const result = doc.ImportAttachmentArchive(fixtureArchive(), { onConflict });
    expect(result).toEqual(onConflict === 'skip'
      ? { imported: 1, skipped: 1, replaced: 0 } : { imported: 2, skipped: 0, replaced: 1 });
    const reopened = Document.Open(doc.Save());
    const attachments = reopened.GetAttachments();
    expect(attachments.map(a => a.Name)).toEqual(['a.txt', 'z.txt']);
    expect(attachments[1].GetBytes()).toEqual(bytes(onConflict === 'skip' ? 'original z' : 'imported z'));
    expect(reopened.GetAssociatedFiles().filter(a => a.Name === 'z.txt')).toHaveLength(1);
  });

  it('replaces every registration of the destination filespec when an alias collides', () => {
    const doc = Document.New();
    const attachment = doc.AddAttachment('original.txt', bytes('original'), { relationship: 'Supplement' });
    const pairs = documentNames(doc);
    pairs.push(string('z.txt'), pairs.find(value => doc.resolve(value) === attachment.Dict)!);
    const reopened = Document.Open(doc.Save());
    expect(() => reopened.ImportAttachmentArchive(fixtureArchive())).toThrow(/conflict.*z\.txt/i);
    expect(reopened.ImportAttachmentArchive(fixtureArchive(), { onConflict: 'replace' }))
      .toEqual({ imported: 2, skipped: 0, replaced: 1 });
    const restored = Document.Open(reopened.Save());
    expect(restored.GetAttachments().map(a => a.Name)).toEqual(['a.txt', 'z.txt']);
    expect(restored.GetAssociatedFiles().map(a => a.Name)).toEqual(['a.txt', 'z.txt']);
  });

  it('rejects aggregate ZIP decode limits before mutation even with skip policy', () => {
    const archive = fixtureArchive();
    const total = openZip(archive).entries.reduce((sum, entry) => sum + entry.size, 0);
    const doc = target();
    const limits = LoadLimits.defaults.with({ maxTotalDecodedBytes: total - 1 });
    expect(() => doc.ImportAttachmentArchive(archive, { limits, onConflict: 'skip' }))
      .toThrow(ResourceLimitError);
    expect(doc.GetAttachments().map(a => a.Name)).toEqual(['z.txt']);
    expect(doc.isModifiedInternal()).toBe(false);
  });

  it.each([1, 2])('discards %d staged attachments if the destination cannot hold the full batch', count => {
    const source = Document.New();
    for (let i = 0; i < count; i++) source.AddAttachment(`data-${i}.bin`, bytes('payload'));
    const empty = Document.New().Save();
    const doc = Document.Open(empty, { limits: LoadLimits.defaults.with({ maxObjects: 5 }) });
    expect(() => doc.ImportAttachmentArchive(source.ExportAttachmentArchive())).toThrow(ResourceLimitError);
    expect(doc.GetAttachments()).toEqual([]);
    expect(doc.GetAssociatedFiles()).toEqual([]);
    expect(doc.isModifiedInternal()).toBe(false);
    expect(doc.Save()).toEqual(empty);
  });

  it.each([3, 5])('checks newly generated PDF containers against maxContainerItems %d', maxContainerItems => {
    const source = Document.New();
    source.AddAttachment('data.bin', bytes('payload'), { relationship: 'Data', description: 'Data payload' });
    const empty = Document.New().Save();
    const doc = Document.Open(empty, { limits: LoadLimits.defaults.with({ maxContainerItems }) });
    expect(() => doc.ImportAttachmentArchive(source.ExportAttachmentArchive())).toThrow(ResourceLimitError);
    expect(doc.GetAttachments()).toEqual([]);
    expect(doc.GetAssociatedFiles()).toEqual([]);
    expect(doc.isModifiedInternal()).toBe(false);
    expect(doc.Save()).toEqual(empty);
  });

  it('owns imported bytes when the caller provides a Buffer', () => {
    const archive = Buffer.from(fixtureArchive());
    const doc = Document.New();
    doc.ImportAttachmentArchive(archive);
    archive.fill(0);
    const reopened = Document.Open(doc.Save());
    expect(reopened.GetAttachments()[0].GetBytes()).toEqual(bytes('imported a'));
  });

  it.each(['duplicate key', 'checksum mismatch', 'unlisted entry'] as const)('rejects %s before mutation', defect => {
    const archive = fixtureArchive();
    const manifest = getManifest(archive);
    const zip = openZip(archive);
    const payloads = zip.entries.filter(e => e.path !== 'manifest.json')
      .map(e => ({ path: e.path, bytes: zip.read(e.path) }));
    switch (defect) {
      case 'duplicate key': manifest.files[1].keys = manifest.files[0].keys; break;
      case 'checksum mismatch': manifest.files[1].sha256 = '0'.repeat(64); break;
      case 'unlisted entry': payloads.push({ path: 'unlisted.bin', bytes: Uint8Array.of(0) }); break;
    }
    const invalid = writeZip([{ path: 'manifest.json', bytes: bytes(JSON.stringify(manifest)) }, ...payloads]);
    const doc = Document.New();
    expect(() => doc.ImportAttachmentArchive(invalid)).toThrow(PdfParseError);
    expect(doc.GetAttachments()).toEqual([]);
    expect(doc.isModifiedInternal()).toBe(false);
  });
});
