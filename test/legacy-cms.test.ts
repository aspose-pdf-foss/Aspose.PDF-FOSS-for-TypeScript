import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { OID, der, parse } from '../src/asn1.js';
import { buildSignedData } from '../src/cms.js';
import { verifyLegacyCms } from '../src/legacycms.js';
import { buildRsaSigner } from './helpers/build-signer.js';

const signer = buildRsaSigner();
const pdfDigest = createHash('sha1').update('PDF byte ranges').digest();
const contentDigest = createHash('sha256').update(pdfDigest).digest();

describe('adbe.pkcs7.sha1 encapsulated content', () => {
  it('distinguishes the SHA-1 of the PDF from the CMS signer digest', async () => {
    const cms = await buildSignedData(contentDigest, signer, { eContent: pdfDigest });
    const result = verifyLegacyCms(cms, pdfDigest);
    expect(result).toMatchObject({ digestMatches: true, signatureValid: true });
    expect(result.signerCertificate).toEqual(signer.certificate);
    expect(result.certificates).toEqual([signer.certificate]);
    expect(verifyLegacyCms(cms, undefined)).toMatchObject({ digestMatches: false, signatureValid: true });
  });

  it('requires the signed messageDigest to bind the encapsulated content', async () => {
    const cms = await buildSignedData(pdfDigest, signer, { eContent: pdfDigest });
    expect(verifyLegacyCms(cms, pdfDigest)).toMatchObject({ digestMatches: true, signatureValid: false });
  });

  it('requires the signed contentType to match id-data', async () => {
    const cms = await buildSignedData(contentDigest, signer, { eContent: pdfDigest, eContentType: OID.signedData });
    const encap = parse(cms).children[1].children[0].children[2];
    encap.children[0].raw.set(der.oid(OID.data));
    expect(verifyLegacyCms(cms, pdfDigest)).toMatchObject({ digestMatches: true, signatureValid: false });
  });

  it('rejects detached CMS and encapsulated values of the wrong length', async () => {
    for (const eContent of [undefined, contentDigest]) {
      const cms = await buildSignedData(contentDigest, signer, { eContent });
      expect(verifyLegacyCms(cms, pdfDigest)).toMatchObject({ digestMatches: false, signatureValid: false });
    }
  });

  it('rejects a signature algorithm inconsistent with the CMS digest', async () => {
    const cms = await buildSignedData(contentDigest, signer, { eContent: pdfDigest });
    const signerInfo = parse(cms).children[1].children[0].children.at(-1)!.children[0];
    const signatureAlgorithm = signerInfo.children[4].children[0];
    signatureAlgorithm.raw.set(der.oid('1.2.840.113549.1.1.5')); // sha1WithRSAEncryption
    expect(verifyLegacyCms(cms, pdfDigest)).toMatchObject({ digestMatches: true, signatureValid: false });
  });
});
