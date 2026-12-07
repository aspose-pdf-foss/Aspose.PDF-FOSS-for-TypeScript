import { constants, createVerify, X509Certificate } from 'node:crypto';
import { parse, Tag } from './asn1.js';
import { rethrowLimit } from './errors.js';
import { derTotalLength, signatureRevisionEnd, type SignatureField } from './signature.js';

interface LegacyX509Result {
  digestMatches: boolean;
  signatureValid: boolean;
  signerCertificate?: Uint8Array;
  certificates: Uint8Array[];
}

function completeCertificate(bytes: Uint8Array): X509Certificate | undefined {
  try {
    const cert = new X509Certificate(bytes);
    if (cert.raw.equals(bytes)) return cert;
  } catch (caught) {
    rethrowLimit(caught);
  }
}

/** Verify the historical Adobe RSA signature directly over the signed ranges. */
export function verifyLegacyX509(bytes: Uint8Array, sig: SignatureField): LegacyX509Result {
  const result: LegacyX509Result = { digestMatches: false, signatureValid: false, certificates: [] };
  const certificates = sig.certificates ?? [];
  const signer = certificates[0];
  if (!signer) return result;
  const certificate = completeCertificate(signer);
  if (!certificate) return result;
  result.signerCertificate = signer;
  result.certificates.push(signer);
  for (let i = 1; i < certificates.length; i++) {
    const issuer = certificates[i];
    if (completeCertificate(issuer)) result.certificates.push(issuer);
  }

  try {
    const { byteRange, contents } = sig;
    const end = signatureRevisionEnd(byteRange, bytes.length);
    if (!byteRange || end === undefined || !contents) return result;
    const key = certificate.publicKey;
    if (key.asymmetricKeyType !== 'rsa') return result;

    // The string's DER length distinguishes an RSA signature ending in zero
    // from the zero bytes padding the PDF placeholder.
    const encodedLength = derTotalLength(contents, Tag.OCTET_STRING);
    if (encodedLength === undefined || contents.subarray(encodedLength).some(octet => octet !== 0)) return result;
    const signature = parse(contents).content;

    const verifier = createVerify('sha1');
    verifier.update(bytes.subarray(0, byteRange[1]));
    verifier.update(bytes.subarray(byteRange[2], end));
    const valid = verifier.verify({ key, padding: constants.RSA_PKCS1_PADDING }, signature);
    result.digestMatches = valid;
    result.signatureValid = valid;
  } catch (caught) {
    rethrowLimit(caught);
  }
  return result;
}
