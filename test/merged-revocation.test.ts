import { createHash, X509Certificate } from 'node:crypto';
import { describe, expect, it, vi } from 'vitest';
import { Document, PdfParseError } from '../src/index.js';
import { der } from '../src/asn1.js';
import { isArray, isDict } from '../src/types.js';
import { archive, signedArchive } from './helpers/build-cms-revocation.js';
import { issueCert } from './helpers/build-signer.js';
import { buildCrl, buildOcspResponse } from './helpers/build-revocation.js';

const at = new Date('2027-01-02T12:00:00Z');
const root = issueCert({ type: 'ec', commonName: 'Root', ca: true, crlSign: true });
const issuer = issueCert({ type: 'ec', commonName: 'CA', issuer: root, ca: true, crlSign: true, digitalSignature: true });
const leaf = issueCert({ type: 'ec', commonName: 'Leaf', issuer, digitalSignature: true });
const good = buildCrl({ issuer });
const serial = (cert: Uint8Array) => BigInt('0x' + new X509Certificate(cert).serialNumber);
const revoked = buildCrl({ issuer, revokedSerials: [serial(leaf.certificate)] });
const stale = buildCrl({ issuer, nextUpdate: new Date('2026-12-01T00:00:00Z') });
const ocsp = buildOcspResponse({ responder: issuer, issuer: issuer.certificate, cert: leaf.certificate,
  status: 'good', producedAt: at });
const sha = (bytes: Uint8Array) => createHash('sha256').update(bytes).digest('hex');
const opts = { at, trustAnchors: [issuer.certificate], mergeRevocationEvidence: true };
const crls = (...items: Uint8Array[]) => [der.explicit(1, ...items)];
const adobe = (response: Uint8Array) => [archive(der.explicit(1, der.sequence(response)))];

async function withDss(bytes: Uint8Array, crl: Uint8Array) {
  const doc = Document.Open(bytes);
  await doc.AddValidationData({ getCRL: () => crl, extraCerts: [issuer.certificate] });
  return Document.Open(doc.Save());
}

describe('Combined revocation evidence (lpfg.4)', () => {
  it('authenticates CMS-only CRLs locally, without changing defaults or claiming DSS presence', async () => {
    const { bytes } = await signedArchive(leaf, { crls: crls(good) });
    const doc = Document.Open(bytes);
    const [normal] = await doc.VerifySignatures({ at, trustAnchors: opts.trustAnchors });
    expect(normal.revocation).toBe('unchecked');
    const transport = vi.fn(() => { throw new Error('unexpected network request'); });
    const [report] = await doc.VerifySignatures({ ...opts, revocationDiscovery: { allowedOrigins: ['https://example.test'], transport } });
    expect(transport).not.toHaveBeenCalled();
    expect(report).toMatchObject({ integrity: 'valid', signature: 'valid', chain: 'trusted', revocation: 'good', padesLevel: 'B-B' });
    expect(report.revocationChecks?.[0].evidence).toEqual([
      { source: 'signedData', method: 'crl', status: 'good', sha256: sha(good), accepted: true },
    ]);
  });

  it('uses the caller date for Adobe OCSP, rejecting future and expired responses', async () => {
    const { bytes } = await signedArchive(leaf, { signed: adobe(ocsp) });
    const doc = Document.Open(bytes);
    const [valid] = await doc.VerifySignatures(opts);
    expect(valid.revocationChecks?.[0].evidence).toEqual([
      { source: 'adobe', method: 'ocsp', status: 'good', sha256: sha(ocsp), accepted: true },
    ]);
    for (const delta of [-1000, 25 * 3600000]) {
      const date = new Date(at.getTime() + delta);
      const [report] = await doc.VerifySignatures({ ...opts, at: date });
      expect(report.revocationChecks?.[0]).toMatchObject({ at: date, status: 'unknown' });
      expect(report.revocationChecks?.[0].evidence[0].accepted).toBeUndefined();
    }
  });

  it('retains the original offline override by default and folds identical proofs into one evaluation per pair', async () => {
    const signed = [archive(der.explicit(0, der.sequence(good)))];
    const { bytes } = await signedArchive(leaf, { crls: crls(good), signed });
    const doc = await withDss(bytes, good.slice());
    const offline = new Map([['Approval', { crl: good.slice() }]]);
    expect((await doc.VerifySignatures({ at, offline: new Map() }))[0].revocation).toBe('unchecked');
    const [report] = await doc.VerifySignatures({ ...opts, offline, getCRL: () => good.slice() });
    expect(report.revocationChecks?.[0].evidence).toEqual([{
      method: 'crl', source: 'offline', status: 'good', sha256: sha(good), accepted: true,
      alsoFrom: ['dss', 'signedData', 'adobe', 'callback'],
    }]);
  });

  it('checks a DSS-only proof even with an empty caller map', async () => {
    const { bytes } = await signedArchive(leaf, {});
    const [report] = await (await withDss(bytes, good)).VerifySignatures({ ...opts, offline: new Map() });
    expect(report.revocationChecks?.[0].evidence).toEqual([
      { source: 'dss', method: 'crl', status: 'good', sha256: sha(good), accepted: true },
    ]);
  });

  it('prefers authenticated revocation over a good OCSP or CRL, respecting method restrictions', async () => {
    const { bytes } = await signedArchive(leaf, { signed: adobe(ocsp), crls: crls(good) });
    const doc = await withDss(bytes, revoked);
    const [report] = await doc.VerifySignatures({ ...opts, offline: new Map([['Approval', { crl: stale }]]) });
    const proofs = report.revocationChecks![0].evidence;
    expect(report.revocation).toBe('revoked');
    expect(proofs).toHaveLength(4);
    expect(proofs.filter(e => e.accepted)).toEqual([
      { source: 'dss', method: 'crl', status: 'revoked', sha256: sha(revoked), accepted: true },
    ]);
    const [restricted] = await doc.VerifySignatures({ ...opts, revocationPolicy: { coverage: 'complete', method: 'ocsp' },
      getCRL() { throw new Error('excluded method'); } });
    expect(restricted.revocationPolicy?.satisfied).toBe(true);
    expect(restricted.revocationChecks?.[0].evidence).toHaveLength(1);
  });

  it('rejects forged revocation, then accepts the matching callback proof', async () => {
    const forged = revoked.slice();
    forged[forged.length - 1] ^= 1;
    const { bytes } = await signedArchive(leaf, { crls: crls(stale, forged) });
    const [report] = await Document.Open(bytes).VerifySignatures({ ...opts, getCRL: () => good });
    expect(report.revocationChecks?.[0].evidence).toMatchObject([
      { status: 'unknown' }, { status: 'unknown' }, { source: 'callback', accepted: true, status: 'good' },
    ]);
  });

  it('authenticates each proof separately for the signer and intermediate before applying coverage', async () => {
    const badCa = buildCrl({ issuer: root, revokedSerials: [serial(issuer.certificate)] });
    const { bytes } = await signedArchive(leaf, { crls: crls(badCa) });
    const [report] = await (await withDss(bytes, good)).VerifySignatures({
      ...opts, trustAnchors: [root.certificate], revocationPolicy: { coverage: 'complete' },
    });
    expect(report.revocation).toBe('good');
    expect(report.revocationPolicy).toMatchObject({ status: 'revoked', satisfied: false });
    expect(report.revocationChecks?.map(c => c.evidence.find(e => e.accepted)?.sha256)).toEqual([sha(good), sha(badCa)]);
  });

  it('checks additional top-level DSS streams and refuses oversized collections without accepting a prefix', async () => {
    const { bytes } = await signedArchive(leaf, {});
    const doc = await withDss(bytes, good);
    const dss = doc.resolve(doc.catalog().get('DSS'));
    if (!isDict(dss)) throw new Error('missing DSS');
    const list = doc.resolve(dss.get('CRLs'));
    if (!isArray(list)) throw new Error('missing CRLs');
    list.push(doc.allocObject({ kind: 'stream', dict: new Map(), raw: revoked }));
    const [report] = await Document.Open(doc.Save({ incremental: true })).VerifySignatures(opts);
    expect(report.revocation).toBe('revoked');
    expect(report.revocationChecks?.[0].evidence).toHaveLength(2);
    for (let i = 0; i < 64; i++) list.push(doc.allocObject({ kind: 'stream', dict: new Map(), raw: good }));
    await expect(Document.Open(doc.Save({ incremental: true })).VerifySignatures(opts)).rejects.toThrow(PdfParseError);
  });
});
