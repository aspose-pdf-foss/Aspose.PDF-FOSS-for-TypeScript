import { X509Certificate } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { Document } from '../src/index.js';
import { issueCert } from './helpers/build-signer.js';

const fixture = (file: string) => readFileSync(new URL(`./fixtures/legacy-adobe-signatures/${file}`, import.meta.url));
const root = fixture('root.der');
const stranger = issueCert({ type: 'ec', ca: true, commonName: 'Unrelated root' }).certificate;
const at = new Date('2027-01-01T00:00:00Z');

describe.each([
  ['rsa-cert-string', 'adbe.x509.rsa_sha1', 'CN=Legacy fixture direct signer', 'invalid'],
  ['rsa-cert-array', 'adbe.x509.rsa_sha1', 'CN=Legacy fixture signer', 'invalid'],
  ['cms-attributes', 'adbe.pkcs7.sha1', 'CN=Legacy fixture signer', 'valid'],
  ['cms-no-attributes', 'adbe.pkcs7.sha1', 'CN=Legacy fixture signer', 'valid'],
])('%s', (file, subFilter, subject, signatureAfterEdit) => {
  it('identifies the historical signature and validates its certificate path', async () => {
    const doc = Document.Open(fixture(`${file}.pdf`));
    const reports = await doc.VerifySignatures({ trustAnchors: [root], at });
    expect(reports).toMatchObject([{
      name: 'Archive approval', subFilter, digestAlgorithm: 'sha1', coversWholeFile: true,
      integrity: 'valid', signature: 'valid', chain: 'trusted', signerCert: { subject },
    }]);
    expect(reports[0].padesLevel).toBeUndefined();
  });

  it('keeps certificate trust separate from integrity and signature validity', async () => {
    const doc = Document.Open(fixture(`${file}.pdf`));
    expect(await doc.VerifySignatures({ at })).toMatchObject([{
      integrity: 'valid', signature: 'valid', chain: 'unchecked',
    }]);
    expect(await doc.VerifySignatures({ trustAnchors: [stranger], at })).toMatchObject([{
      integrity: 'valid', signature: 'valid', chain: 'untrusted',
    }]);
  });

  it('passes the signer and its issuing CA to the revocation callback', async () => {
    const calls: { signer: string; issuer: string; issued: boolean }[] = [];
    const doc = Document.Open(fixture(`${file}.pdf`));
    const reports = await doc.VerifySignatures({
      at, trustAnchors: [root],
      getOCSP: (target, issuer) => {
        const signer = new X509Certificate(target);
        const ca = new X509Certificate(issuer);
        calls.push({ signer: signer.subject, issuer: ca.subject, issued: signer.verify(ca.publicKey) });
        return undefined;
      },
    });
    const issuer = file === 'rsa-cert-string' ? 'CN=Legacy fixture root' : 'CN=Legacy fixture intermediate';
    expect(calls).toEqual([{ signer: subject, issuer, issued: true }]);
    expect(reports).toMatchObject([{
      integrity: 'valid', signature: 'valid', chain: 'trusted', revocation: 'unchecked',
    }]);
  });

  it('reports the metadata added after the verified signed revision', async () => {
    const doc = Document.Open(fixture(`${file}.pdf`));
    doc.SetMetadata({ custom: { ArchiveStatus: 'Reviewed' } });
    const reopened = Document.Open(doc.Save({ incremental: true }));
    expect(reopened.GetMetadata().custom.ArchiveStatus).toBe('Reviewed');
    // The originals contain objects 1 through 7 and have no /Info dictionary.
    expect(await reopened.VerifySignatures({ at, trustAnchors: [root] })).toMatchObject([{
      integrity: 'valid', signature: 'valid', chain: 'trusted', coversWholeFile: false,
      modifications: [{ object: 8, change: 'added' }],
    }]);
  });

  it('detects an edit to visible page text in the signed bytes', async () => {
    const bytes = fixture(`${file}.pdf`);
    const offset = bytes.indexOf('(Archive fixture page)');
    expect(offset).toBeGreaterThan(0);
    bytes.write('Revised', offset + 1, 'ascii');
    expect(await Document.Open(bytes).VerifySignatures({ at })).toMatchObject([{
      integrity: 'tampered', signature: signatureAfterEdit,
    }]);
  });

  it('rejects a damaged RSA signature value', async () => {
    const bytes = fixture(`${file}.pdf`);
    const marker = '/Contents <';
    const offset = bytes.indexOf(marker);
    expect(offset).toBeGreaterThan(0);
    const start = offset + marker.length;
    // In all four fixtures the outer DER uses a two-byte length. Its last
    // byte belongs to the RSA signature, before any PDF placeholder padding.
    const length = parseInt(bytes.toString('ascii', start + 4, start + 8), 16);
    const lastNibble = start + (4 + length) * 2 - 1;
    bytes[lastNibble] = bytes[lastNibble] === 0x30 ? 0x31 : 0x30;
    expect(await Document.Open(bytes).VerifySignatures({ at })).toMatchObject([{
      integrity: subFilter === 'adbe.pkcs7.sha1' ? 'valid' : 'tampered', signature: 'invalid',
    }]);
  });
});
