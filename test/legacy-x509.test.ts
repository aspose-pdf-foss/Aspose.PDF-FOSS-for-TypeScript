import { constants, sign } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { der } from '../src/asn1.js';
import { verifyLegacyX509 } from '../src/legacyx509.js';
import type { SignatureField } from '../src/signature.js';
import { buildSigner, issueCert } from './helpers/build-signer.js';

const signer = buildSigner();
const signed = Buffer.from('left-right');
const bytes = Buffer.from('left[Contents]-right later revision');
const signature = sign('sha1', signed, signer.privateKey);
const contents = der.octetString(signature);
const field: SignatureField = {
  name: 'Archive', subFilter: 'adbe.x509.rsa_sha1', valueDict: new Map(),
  byteRange: [0, 4, 14, 6], contents, certificates: [signer.certificate],
  isSigned: true, isDocTimeStamp: false, coversWholeFile: false,
};
const failed = { digestMatches: false, signatureValid: false };

describe('adbe.x509.rsa_sha1', () => {
  it('verifies just the signed ranges with and without placeholder padding', () => {
    for (const encoded of [contents, Buffer.concat([contents, Buffer.alloc(20)])]) {
      expect(verifyLegacyX509(bytes, { ...field, contents: encoded })).toEqual({
        digestMatches: true, signatureValid: true,
        signerCertificate: signer.certificate, certificates: [signer.certificate],
      });
    }
  });

  it('keeps the signer available when the signed bytes or range fail verification', () => {
    const changed = Buffer.from(bytes);
    changed[15] ^= 1;
    expect(verifyLegacyX509(changed, field)).toMatchObject({ ...failed, signerCertificate: signer.certificate });
    // Uint8Array.subarray would truncate this out-of-bounds range to the genuine signed bytes.
    expect(verifyLegacyX509(bytes.subarray(0, 20), { ...field, byteRange: [0, 4, 14, 7] }))
      .toMatchObject({ ...failed, signerCertificate: signer.certificate });
  });

  it('requires a primitive DER OCTET STRING followed only by zero bytes', () => {
    const nonMinimalLength = Buffer.concat([Buffer.from([4, 0x83, 0, 1, 0]), signature]);
    for (const malformed of [
      signature, der.bitString(signature), nonMinimalLength, contents.subarray(0, -1),
      Buffer.concat([contents, Buffer.from([0, 1])]),
    ]) {
      expect(verifyLegacyX509(bytes, { ...field, contents: malformed })).toMatchObject(failed);
    }
  });

  it('uses the first certificate as signer even when another certificate matches', () => {
    const other = buildSigner().certificate;
    expect(verifyLegacyX509(bytes, { ...field, certificates: [other, signer.certificate] }))
      .toEqual({ ...failed, signerCertificate: other, certificates: [other, signer.certificate] });
  });

  it('requires a complete DER signer certificate', () => {
    for (const certificates of [[], [Uint8Array.of(0), signer.certificate], [Buffer.concat([signer.certificate, Buffer.alloc(1)])]]) {
      const result = verifyLegacyX509(bytes, { ...field, certificates });
      expect(result).toMatchObject(failed);
      expect(result.signerCertificate).toBeUndefined();
    }
  });

  it('omits a truncated intermediate while retaining complete issuer evidence after it', () => {
    const issuer = issueCert({ ca: true, type: 'ec' }).certificate;
    const certificates = [signer.certificate, issuer.subarray(0, -1), issuer];
    expect(verifyLegacyX509(bytes, { ...field, certificates })).toEqual({
      digestMatches: true, signatureValid: true, signerCertificate: signer.certificate,
      certificates: [signer.certificate, issuer],
    });
  });

  it('requires RSA PKCS#1 v1.5 with SHA-1', () => {
    const ec = buildSigner({ type: 'ec' });
    const candidates = [
      { signature: sign('sha1', signed, ec.privateKey), certificate: ec.certificate },
      { signature: sign('sha256', signed, signer.privateKey), certificate: signer.certificate },
      { signature: sign('sha1', signed, { key: signer.privateKey, padding: constants.RSA_PKCS1_PSS_PADDING }),
        certificate: signer.certificate },
    ];
    for (const candidate of candidates) {
      expect(verifyLegacyX509(bytes, {
        ...field, contents: der.octetString(candidate.signature), certificates: [candidate.certificate],
      })).toMatchObject(failed);
    }
  });
});
