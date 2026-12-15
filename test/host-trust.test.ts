import { X509Certificate } from 'node:crypto';
import { readFileSync } from 'node:fs';
import tls from 'node:tls';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Document, nodeSystemTrust } from '../src/index.js';
import { issueCert } from './helpers/build-signer.js';
import { buildClassicPdf } from './helpers/build-pdf.js';

// OpenSSL signed this file independently of the TypeScript implementation.
// The PDF carries the signer and intermediate. Only the test supplies the root.
const dir = new URL('./fixtures/legacy-adobe-signatures/', import.meta.url);
const signed = readFileSync(new URL('cms-attributes.pdf', dir));
const root = readFileSync(new URL('root.der', dir));
const at = new Date('2027-01-01T00:00:00Z');

afterEach(() => vi.restoreAllMocks());

describe('opt-in host trust (9w91.3)', () => {
  it('distinguishes no check, missing root, host trust and configured trust on identical signed bytes', async () => {
    const doc = Document.Open(signed);
    const roots: Uint8Array[] = [];
    const hostTrust = vi.fn(async () => ({ roots }));
    const [offline] = await doc.VerifySignatures({ at });
    expect(offline).toMatchObject({ integrity: 'valid', signature: 'valid', chain: 'unchecked', revocation: 'unchecked' });
    expect(offline.trustSource).toBeUndefined();
    const [missing] = await doc.VerifySignatures({ hostTrust, at });
    expect(missing).toMatchObject({ integrity: 'valid', signature: 'valid', chain: 'untrusted' });
    expect(missing.trustSource).toBeUndefined();
    roots.push(root);
    const [host] = await doc.VerifySignatures({ hostTrust, at });
    expect(host).toMatchObject({ chain: 'trusted', trustSource: 'host', revocation: 'unchecked' });
    expect(hostTrust).toHaveBeenCalledTimes(2);
    for (const opts of [{}, { hostTrust }]) {
      const [configured] = await doc.VerifySignatures({ ...opts, trustAnchors: [root], at });
      expect(configured).toMatchObject({ chain: 'trusted', trustSource: 'configured' });
    }
    expect((await doc.VerifySignatures({ at }))[0].chain).toBe('unchecked');
  });

  it('asks only for system CAs and never changes the TLS defaults', async () => {
    // Node 22.15 added getCACertificates after the Node 20 type definitions.
    const runtime = tls as typeof tls & { getCACertificates?: (type: string) => string[] };
    const previous = runtime.getCACertificates;
    const get = vi.fn(() => [new X509Certificate(root).toString()]);
    try {
      runtime.getCACertificates = get;
      const doc = Document.Open(signed);
      await doc.VerifySignatures({ at, trustAnchors: [root] });
      expect(get).not.toHaveBeenCalled();
      const [report] = await doc.VerifySignatures({ hostTrust: nodeSystemTrust, at });
      expect(get.mock.calls).toEqual([['system']]);
      expect(report).toMatchObject({ chain: 'trusted', trustSource: 'host' });
      delete runtime.getCACertificates;
      expect(() => nodeSystemTrust()).toThrow(/getCACertificates/);
    } finally {
      if (previous) runtime.getCACertificates = previous;
      else delete runtime.getCACertificates;
    }
  });

  it('does not reclassify a host root added to the caller array during verification', async () => {
    const trustAnchors: Uint8Array[] = [];
    const [report] = await Document.Open(signed).VerifySignatures({
      at, trustAnchors, hostTrust: () => {
        trustAnchors.push(root);
        return { roots: [root] };
      },
    });
    expect(report).toMatchObject({ chain: 'trusted', trustSource: 'host' });
  });

  it('uses host intermediates for chain building and issuer matching without trusting or embedding them', async () => {
    const ca = issueCert({ type: 'ec', ca: true, commonName: 'Test Root' });
    const inter = issueCert({ type: 'ec', ca: true, issuer: ca, commonName: 'Issuer' });
    const leaf = issueCert({ type: 'ec', issuer: inter, digitalSignature: true, commonName: 'Signer' });
    const draft = Document.Open(buildClassicPdf(1));
    await draft.Sign(leaf, { fieldName: 'First' });
    const doc = Document.Open(draft.Save());
    const hostTrust = () => ({ roots: [], intermediates: [inter.certificate] });
    expect((await doc.VerifySignatures({ hostTrust }))[0].chain).toBe('untrusted');
    expect((await doc.VerifySignatures({ trustAnchors: [ca.certificate] }))[0].chain).toBe('untrusted');
    const getOCSP = vi.fn(() => undefined);
    const [report] = await doc.VerifySignatures({ trustAnchors: [ca.certificate], hostTrust, getOCSP });
    expect(report).toMatchObject({ chain: 'trusted', trustSource: 'configured', padesLevel: 'B-B' });
    expect(getOCSP).toHaveBeenCalledWith(leaf.certificate, inter.certificate);
  });

  it('loads one snapshot for multiple signatures and propagates provider errors', async () => {
    const signer = issueCert({ type: 'ec', digitalSignature: true });
    const draft = Document.Open(buildClassicPdf(1));
    await draft.Sign(signer, { fieldName: 'First' });
    const second = Document.Open(draft.Save());
    await second.Sign(signer, { fieldName: 'Second' });
    const doc = Document.Open(second.Save());
    const hostTrust = vi.fn(() => ({ roots: [] }));
    expect(await doc.VerifySignatures({ hostTrust })).toHaveLength(2);
    expect(hostTrust).toHaveBeenCalledOnce();
    await expect(doc.VerifySignatures({ hostTrust: () => { throw new Error('store unavailable'); } }))
      .rejects.toThrow('store unavailable');
  });
});
