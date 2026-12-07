import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { Document } from '../src/document.js';
import { signatureStructureCheck } from '../src/sigstructure.js';

const original = readFileSync(new URL('./fixtures/legacy-adobe-signatures/rsa-cert-array.pdf', import.meta.url));
const root = readFileSync(new URL('./fixtures/legacy-adobe-signatures/root.der', import.meta.url));

describe('legacy signature evidence after an incremental metadata update', () => {
  const updated = Document.Open(original);
  updated.SetMetadata({ title: 'Archived approval' });
  const bytes = updated.Save({ incremental: true });

  it('returns the signer field read at the confirmed historical revision', async () => {
    const current = Document.Open(bytes);
    const originalField = Document.Open(original).Signatures[0];
    const check = signatureStructureCheck(bytes, current.Revisions, async (end, name) => {
      expect(end).toBe(original.length);
      expect(name).toBe(originalField.name);
      return originalField;
    });
    const result = await check(current.Signatures[0]);
    expect(result.signedField).toBe(originalField);
    expect(result.findings).toEqual([]);
  });

  it('reports the original signer and the scope of its signature in the current file', async () => {
    const [report] = await Document.Open(bytes).VerifySignatures({
      trustAnchors: [root], at: new Date('2027-01-01T00:00:00Z'),
    });
    expect(report).toMatchObject({
      signerCert: { subject: 'CN=Legacy fixture signer' }, integrity: 'valid', signature: 'valid',
      chain: 'trusted', coversWholeFile: false, structureFindings: [],
    });
    expect(report.modifications.length).toBeGreaterThan(0);
  });

  it('leaves signer evidence unavailable when the historical field cannot be read', async () => {
    const current = Document.Open(bytes);
    const check = signatureStructureCheck(bytes, current.Revisions, async () => undefined);
    const result = await check(current.Signatures[0]);
    expect(result.signedField).toBeUndefined();
    expect(result.findings).toEqual([{ kind: 'signature-dictionary-unbound' }]);
  });
});
