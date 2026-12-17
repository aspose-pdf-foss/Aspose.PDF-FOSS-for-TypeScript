import { describe, expect, it } from 'vitest';
import { Document, UnsupportedFeatureError, type UsageRightsReport } from '../src/index.js';
import { buildTimeStampToken } from '../src/rfc3161.js';
import { name, type PdfDict, type PdfObject } from '../src/types.js';
import { buildClassicPdf } from './helpers/build-pdf.js';
import { buildSigner } from './helpers/build-signer.js';

const signer = buildSigner({ type: 'ec' });
const plain = () => Document.Open(buildClassicPdf(1, { info: { Title: 'Keep me' } }));
const perms = (doc: Document, key = 'Perms') => doc.resolve(doc.catalog().get(key)) as PdfDict;

function withRights() {
  const doc = plain();
  doc.catalog().set('Perms', new Map<string, PdfObject>([['UR3', name('Rights')], ['Private', 7]]));
  return doc;
}

describe('Selective reader usage rights removal (lpfg.6)', () => {
  it.each(['UR', 'UR3'])('removes %s alone and drops the emptied dictionary without migrating', async key => {
    const doc = plain();
    const info = doc.trailer.get('Info');
    const version = doc.Version;
    doc.catalog().set('Perms', new Map([[key, name('Reader')]]));
    const plan: UsageRightsReport = await doc.PreviewUsageRightsRemoval();
    expect(plan).toMatchObject({ allowed: true, requiresApproval: false, removed: false, keys: [key] });
    expect(perms(doc).has(key)).toBe(true);
    expect(await doc.RemoveUsageRights()).toMatchObject({ removed: true, keys: [key] });
    expect(doc.catalog().has('Perms')).toBe(false);
    expect(doc.trailer.get('Info')).toBe(info);
    expect(doc.catalog().has('Metadata')).toBe(false);
    const saved = Document.Open(doc.Save());
    expect(saved.Version).toBe(version);
    expect(saved.catalog().has('Perms')).toBe(false);
    expect(await saved.RemoveUsageRights()).toMatchObject({ allowed: true, removed: false, keys: [] });
    expect(saved.isModifiedInternal()).toBe(false);
  });

  it('keeps DocMDP and private entries and isolates a shared indirect dictionary', async () => {
    const doc = withRights();
    const mdp = doc.allocObject(new Map([['Private', true]]));
    const original = perms(doc).set('UR', name('Legacy')).set('DocMDP', mdp);
    const shared = doc.allocObject(original);
    doc.catalog().set('Perms', shared).set('Alias', shared);
    expect(await doc.RemoveUsageRights()).toMatchObject({ keys: ['UR', 'UR3'], removed: true });
    expect(perms(doc).get('DocMDP')).toBe(mdp);
    expect(perms(doc, 'Alias')).toBe(original);
    expect(original.size).toBe(4);
    const saved = Document.Open(doc.Save());
    // A standalone save can renumber the referenced objects.
    const savedMdp = perms(saved, 'Alias').get('DocMDP')!;
    expect(saved.resolve(savedMdp)).toEqual(new Map([['Private', true]]));
    expect(perms(saved)).toEqual(new Map<string, PdfObject>([['Private', 7], ['DocMDP', savedMdp]]));
    expect(perms(saved, 'Alias')).toEqual(new Map(original).set('DocMDP', savedMdp));
    expect((await saved.RemoveUsageRights()).removed).toBe(false);
    expect(saved.isModifiedInternal()).toBe(false);
  });

  it('uses the same isolated permission edit during migration', () => {
    const doc = withRights();
    const shared = doc.allocObject(perms(doc));
    doc.catalog().set('Perms', shared).set('Alias', shared);
    expect(doc.ConvertToPdf20().changes).toContainEqual({ kind: 'remove', key: 'UR3', path: '/Root/Perms/UR3' });
    expect(perms(doc)).toEqual(new Map([['Private', 7]]));
    expect(perms(doc, 'Alias').has('UR3')).toBe(true);
  });

  it('requires explicit approval and verifies the incremental result before applying', async () => {
    const initial = withRights();
    await initial.Sign(signer, { fieldName: 'Approval' });
    const bytes = initial.Save();
    await expect(initial.RemoveUsageRights({ allowSignedChanges: true })).rejects.toThrow(/reopen/);
    const doc = Document.Open(bytes);
    const plan = await doc.PreviewUsageRightsRemoval();
    expect(plan).toMatchObject({ allowed: true, requiresApproval: true, removed: false, keys: ['UR3'],
      before: [{ name: 'Approval', coversWholeFile: true }], invalidatedSignatures: [],
      after: [{ name: 'Approval', coversWholeFile: false, integrity: 'valid', signature: 'valid' }] });
    await expect(doc.RemoveUsageRights()).rejects.toThrow(UnsupportedFeatureError);
    expect(doc.Save()).toEqual(bytes);
    expect((await doc.RemoveUsageRights({ allowSignedChanges: true })).removed).toBe(true);
    expect((await doc.RemoveUsageRights()).removed).toBe(false);
    const output = doc.Save();
    expect(output.subarray(0, bytes.length)).toEqual(bytes);
    const saved = Document.Open(output);
    expect(perms(saved)).toEqual(new Map([['Private', 7]]));
    expect(await saved.VerifySignatures()).toMatchObject([{ integrity: 'valid', signature: 'valid' }]);
  });

  it('preflights standalone document timestamps and rechecks changes after preview', async () => {
    const initial = Document.Open(withRights().Save());
    await initial.AddDocumentTimestamp(req => buildTimeStampToken(req, signer));
    const doc = Document.Open(initial.Save());
    expect(await doc.PreviewUsageRightsRemoval()).toMatchObject({ requiresApproval: true,
      timestampsBefore: [{ coversWholeFile: true }], timestampsAfter: [{ coversWholeFile: false, timestamp: { valid: true } }] });
    await expect(doc.RemoveUsageRights()).rejects.toThrow(/allowSignedChanges/);
    perms(doc).set('Private', 8);
    await expect(doc.RemoveUsageRights({ allowSignedChanges: true })).rejects.toThrow(/unsaved/);
    expect(perms(doc).has('UR3')).toBe(true);
  });

  it('refuses certified changes even with approval', async () => {
    const initial = plain();
    await initial.Certify(signer, { fieldName: 'Certified', permissions: 'form-fill' });
    const update = Document.Open(initial.Save());
    perms(update).set('UR', name('Legacy'));
    update.markModified();
    const bytes = update.Save({ incremental: true });
    const doc = Document.Open(bytes);
    expect(await doc.PreviewUsageRightsRemoval()).toMatchObject({ allowed: false, reason: expect.stringMatching(/DocMDP/) });
    await expect(doc.RemoveUsageRights({ allowSignedChanges: true })).rejects.toThrow(/DocMDP/);
    expect(doc.Save()).toEqual(bytes);
  });

  it('respects a document lock even when no form field is edited', async () => {
    const initial = withRights();
    initial.Form.AddSignatureField({ page: 1, name: 'Locked', rect: [20, 40, 200, 80],
      lock: { action: 'include', fields: ['Other'], permissions: 'no-changes' } });
    const sign = Document.Open(initial.Save());
    await sign.Sign(signer, { fieldName: 'Locked' });
    const doc = Document.Open(sign.Save());
    await expect(doc.RemoveUsageRights({ allowSignedChanges: true })).rejects.toThrow(/lock/i);
    expect(perms(doc).has('UR3')).toBe(true);
  });

  it('protects a certification value even without its original field', async () => {
    const doc = withRights();
    perms(doc).set('DocMDP', new Map([['ByteRange', [0, 1, 2, 3]]]));
    await expect(doc.RemoveUsageRights({ allowSignedChanges: true })).rejects.toThrow(/DocMDP/);
    expect(perms(doc).has('UR3')).toBe(true);
  });
});
