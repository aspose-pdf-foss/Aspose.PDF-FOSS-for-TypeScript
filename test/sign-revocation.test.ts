import { describe, it, expect, vi } from 'vitest';
import { X509Certificate } from 'node:crypto';
import { buildClassicPdf } from './helpers/build-pdf.js';
import { buildSigner, issueCert, TestSigner } from './helpers/build-signer.js';
import { buildOcspResponse, buildCrl } from './helpers/build-revocation.js';
import { Document } from '../src/document.js';
import { isArray, isDict, isStream, name } from '../src/types.js';

function signerOf(t: TestSigner): { certificate: Uint8Array; privateKey: any } {
  return { certificate: t.certificate, privateKey: t.privateKey };
}

/** Sign a fresh document with `s` and return the saved bytes. */
async function signWith(s: TestSigner): Promise<Uint8Array> {
  const doc = Document.Open(buildClassicPdf(1));
  doc.SetMetadata({ title: 'rev' });
  await doc.Sign(signerOf(s), {});
  return doc.Save();
}

describe('Revocation by issuer pair (lpfg.1)', () => {
  const at = new Date('2027-01-01T00:00:00Z');
  const root = issueCert({ type: 'ec', commonName: 'Root', ca: true, crlSign: true });
  const ca = issueCert({ type: 'ec', commonName: 'CA', ca: true, crlSign: true, issuer: root });
  const leaf = issueCert({ type: 'ec', commonName: 'Leaf', issuer: ca, digitalSignature: true });
  const good = buildCrl({ issuer: ca });
  const revoked = buildCrl({ issuer: root, revokedSerials: [BigInt('0x' + new X509Certificate(ca.certificate).serialNumber)] });
  const opts = { at, trustAnchors: [root.certificate], hostTrust: () => ({ roots: [], intermediates: [ca.certificate] }) };

  it('keeps a good signer separate from a revoked intermediate and never checks the anchor', async () => {
    const doc = Document.Open(await signWith(leaf));
    const calls: Uint8Array[][] = [];
    const [report] = await doc.VerifySignatures({
      ...opts, checkIntermediates: true,
      offline: new Map([[doc.Signatures[0].name, { crl: good }]]),
      getCRL(cert, issuer) {
        calls.push([cert.slice(), issuer.slice()]);
        cert.fill(0);
        issuer.fill(0);
        return revoked;
      },
    });
    expect(report).toMatchObject({ chain: 'trusted', revocation: 'good' });
    expect(report.certificatePath).toEqual([leaf.certificate, ca.certificate, root.certificate]);
    expect(calls).toEqual([[ca.certificate, root.certificate]]);
    expect(report.revocationChecks).toEqual([
      { certificate: leaf.certificate, issuer: ca.certificate, at, status: 'good',
        evidence: [{ method: 'crl', source: 'offline', status: 'good' }] },
      { certificate: ca.certificate, issuer: root.certificate, at, status: 'revoked',
        evidence: [{ method: 'crl', source: 'callback', status: 'revoked' }] },
    ]);
  });

  it('shows unchecked intermediates by default and preserves signer-only callback counts', async () => {
    const doc = Document.Open(await signWith(leaf));
    const [empty] = await doc.VerifySignatures(opts);
    expect(empty.revocationChecks?.map(c => c.status)).toEqual(['unchecked', 'unchecked']);
    let calls = 0;
    const [report] = await doc.VerifySignatures({ ...opts, getCRL() { calls++; return good; } });
    expect(calls).toBe(1);
    expect(report.revocationChecks?.map(c => c.status)).toEqual(['good', 'unchecked']);
  });

  it('uses the selected configured anchor even when a different certificate with the same key comes first', async () => {
    const alternate = issueCert({ commonName: 'CA', keyPair: ca, ca: true, issuer: root });
    const doc = Document.Open(await signWith(leaf));
    const [report] = await doc.VerifySignatures({
      at, trustAnchors: [ca.certificate], hostTrust: () => ({ roots: [alternate.certificate] }),
      getCRL(_, issuer) { return Buffer.from(issuer).equals(ca.certificate) ? good : undefined; },
    });
    expect(report.certificatePath).toEqual([leaf.certificate, ca.certificate]);
    expect(report.revocationChecks).toMatchObject([{ issuer: ca.certificate, at, status: 'good' }]);
  });

  it('leaves the missing issuer unresolved and never substitutes the target itself', async () => {
    const doc = Document.Open(await signWith(leaf));
    const [report] = await doc.VerifySignatures({
      at, trustAnchors: [root.certificate], offline: new Map([[doc.Signatures[0].name, { crl: good }]]),
      getOCSP() { throw new Error('missing issuer'); },
    });
    expect(report.chain).toBe('untrusted');
    expect(report.certificatePath).toEqual([leaf.certificate]);
    expect(report.revocationChecks).toEqual([{ certificate: leaf.certificate, at, status: 'unknown',
      evidence: [{ method: 'crl', source: 'offline', status: 'unknown' }] }]);
  });

  it('does not authorize callbacks solely because a non-CA certificate is a configured anchor', async () => {
    const signer = buildSigner({ type: 'ec' });
    const child = issueCert({ type: 'ec', issuer: signer, commonName: 'Child', digitalSignature: true });
    const [report] = await Document.Open(await signWith(child)).VerifySignatures({
      at, trustAnchors: [signer.certificate],
      getCRL() { throw new Error('ineligible revocation issuer'); },
    });
    expect(report.revocation).toBe('unchecked');
    expect(report.revocationChecks?.[0].status).toBe('unchecked');
  });

  it('uses the time of evaluation when a callback returns newly produced evidence', async () => {
    const s = buildSigner({ type: 'ec' });
    const doc = Document.Open(await signWith(s));
    vi.useFakeTimers({ toFake: ['Date'] });
    try {
      vi.setSystemTime(at.getTime() - 2000);
      const [report] = await doc.VerifySignatures({ getOCSP() {
        vi.setSystemTime(at);
        return buildOcspResponse({ responder: s, cert: s.certificate, issuer: s.certificate, status: 'good' });
      } });
      expect(report.revocation).toBe('good');
      expect(report.revocationChecks?.[0].at).toEqual(at);
    } finally { vi.useRealTimers(); }
  });

  it('keeps signer status for a directly trusted signer with no non-anchor certificates', async () => {
    const s = buildSigner({ type: 'ec' });
    const [report] = await Document.Open(await signWith(s)).VerifySignatures({
      at, trustAnchors: [s.certificate], getCRL: () => buildCrl({ issuer: s }),
    });
    expect(report.revocation).toBe('good');
    expect(report.revocationChecks).toEqual([]);
  });
});

describe('Document.VerifySignatures — revocation (V3)', () => {
  it('reports good from an OCSP callback', async () => {
    const s = buildSigner({ type: 'rsa' });
    const bytes = await signWith(s);
    const ocsp = buildOcspResponse({ responder: s, cert: s.certificate, issuer: s.certificate, status: 'good' });

    const reports = await Document.Open(bytes).VerifySignatures({ getOCSP: () => ocsp });
    expect(reports[0].signature).toBe('valid');
    expect(reports[0].revocation).toBe('good');
  });

  it('reports revoked from an OCSP callback', async () => {
    const s = buildSigner();
    const bytes = await signWith(s);
    const ocsp = buildOcspResponse({ responder: s, cert: s.certificate, issuer: s.certificate, status: 'revoked' });
    const reports = await Document.Open(bytes).VerifySignatures({ getOCSP: () => ocsp });
    expect(reports[0].revocation).toBe('revoked');
  });

  it('reports revoked from a CRL callback', async () => {
    const s = buildSigner();
    const bytes = await signWith(s);
    const crl = buildCrl({ issuer: s, revokedSerials: [0x0123456789n] });
    const reports = await Document.Open(bytes).VerifySignatures({ getCRL: () => crl });
    expect(reports[0].revocation).toBe('revoked');
  });

  it('leaves revocation unchecked when no source is supplied', async () => {
    const s = buildSigner();
    const reports = await Document.Open(await signWith(s)).VerifySignatures();
    expect(reports[0].revocation).toBe('unchecked');
  });

  it('reports good from offline material keyed by field name', async () => {
    const s = buildSigner();
    const bytes = await signWith(s);
    const name = Document.Open(bytes).Signatures[0].name;
    const ocsp = buildOcspResponse({ responder: s, cert: s.certificate, issuer: s.certificate, status: 'good' });

    const reports = await Document.Open(bytes).VerifySignatures({ offline: new Map([[name, { ocsp }]]) });
    expect(reports[0].revocation).toBe('good');
  });

  it.each(['anchors', 'DSS'])('uses a verified issuer from %s when CMS omits it', async (source) => {
    const issuer = issueCert({ type: 'ec', ca: true, commonName: 'Test CA' });
    const s = issueCert({ type: 'ec', issuer, commonName: 'Test signer', digitalSignature: true });
    let doc = Document.Open(await signWith(s));
    if (source === 'DSS') {
      await doc.AddValidationData({ extraCerts: [issuer.certificate] });
      doc = Document.Open(doc.Save());
    }
    const reports = await doc.VerifySignatures({
      trustAnchors: source === 'anchors' ? [issuer.certificate] : undefined,
      getOCSP: (target, foundIssuer) => {
        expect(target).toEqual(s.certificate);
        expect(foundIssuer).toEqual(issuer.certificate);
        return undefined;
      },
    });
    expect(reports[0]).toMatchObject({ integrity: 'valid', signature: 'valid',
      chain: source === 'anchors' ? 'trusted' : 'unchecked', revocation: 'unchecked' });
  });

  it('keeps stale callback, offline, and DSS evidence inconclusive without changing other verdicts', async () => {
    const s = buildSigner({ type: 'ec' });
    const doc = Document.Open(await signWith(s));
    const { name } = doc.Signatures[0];
    const at = new Date(Date.now() + 48 * 60 * 60 * 1000);
    const ocsp = buildOcspResponse({ responder: s, cert: s.certificate, issuer: s.certificate, status: 'good' });
    const opts = { at, trustAnchors: [s.certificate] };
    const verdict = { integrity: 'valid', signature: 'valid', chain: 'trusted', revocation: 'unknown' };

    expect((await doc.VerifySignatures({ ...opts, getOCSP: () => ocsp }))[0]).toMatchObject(verdict);
    expect((await doc.VerifySignatures({ ...opts, offline: new Map([[name, { ocsp }]]) }))[0]).toMatchObject(verdict);
    await doc.AddValidationData({ getOCSP: () => ocsp });
    expect((await Document.Open(doc.Save()).VerifySignatures(opts))[0]).toMatchObject(verdict);
  });

  it('keeps a damaged DSS evidence stream inconclusive without changing other verdicts', async () => {
    const s = buildSigner({ type: 'ec' });
    const doc = Document.Open(await signWith(s));
    const ocsp = buildOcspResponse({ responder: s, cert: s.certificate, issuer: s.certificate, status: 'good' });
    await doc.AddValidationData({ getOCSP: () => ocsp });
    const ltv = Document.Open(doc.Save());
    const dss = ltv.resolve(ltv.catalog().get('DSS'));
    if (!isDict(dss)) throw new Error('missing DSS fixture');
    const refs = ltv.resolve(dss.get('OCSPs'));
    if (!isArray(refs)) throw new Error('missing OCSP fixture');
    const response = ltv.resolve(refs[0]);
    if (!isStream(response)) throw new Error('missing OCSP stream');
    response.dict.set('Filter', name('FlateDecode'));

    const reopened = Document.Open(ltv.Save({ incremental: true }));
    expect((await reopened.VerifySignatures({ trustAnchors: [s.certificate] }))[0]).toMatchObject({
      integrity: 'valid', signature: 'valid', chain: 'trusted', revocation: 'unknown',
    });
  });
});
