// Verification of the encapsulated id-data used by adbe.pkcs7.sha1. The PDF
// digest is always SHA-1; the CMS SignerInfo declares its own digest algorithm.
import { constants, createHash, verify, X509Certificate } from 'node:crypto';
import { der, OID, parseBoundedDer, type Asn1Node } from './asn1.js';
import { matchSignerCertificate, type CmsVerifyResult } from './cms.js';
import { readCmsRevocation, type CmsRevocationMaterial } from './cmsrevocation.js';
import { rethrowLimit } from './errors.js';

const DATA = der.oid(OID.data);
const SIGNED_DATA = der.oid(OID.signedData);
const CONTENT_TYPE = der.oid(OID.contentType);
const MESSAGE_DIGEST = der.oid(OID.messageDigest);
const RSA = der.oid(OID.rsaEncryption);
const DIGESTS = [
  { name: 'sha1', oid: der.oid('1.3.14.3.2.26'), rsa: der.oid('1.2.840.113549.1.1.5') },
  { name: 'sha256', oid: der.oid(OID.sha256), rsa: der.oid('1.2.840.113549.1.1.11') },
  { name: 'sha384', oid: der.oid(OID.sha384), rsa: der.oid('1.2.840.113549.1.1.12') },
  { name: 'sha512', oid: der.oid(OID.sha512), rsa: der.oid('1.2.840.113549.1.1.13') },
];

function invalid(): never { throw new Error('invalid legacy CMS'); }

function fields(node: Asn1Node, tag: number, min: number, max = min): Asn1Node[] {
  if (node.raw[0] !== tag || node.children.length < min || node.children.length > max) invalid();
  return node.children;
}

function equal(left: Uint8Array, right: Uint8Array): boolean {
  return Buffer.compare(left, right) === 0;
}

// Digest and RSA PKCS#1 AlgorithmIdentifiers accept absent or NULL parameters.
function algorithm(node: Asn1Node): Uint8Array {
  const [id, params] = fields(node, 0x30, 1, 2);
  if (id.raw[0] !== 0x06 || (params && (params.raw[0] !== 0x05 || params.length !== 0))) invalid();
  return id.raw;
}

function signedAttributeInput(attrs: Asn1Node, digest: Uint8Array): Uint8Array {
  let hasContentType = false, hasDigest = false;
  for (const [index, attr] of attrs.children.entries()) {
    // SignedAttributes is a DER SET OF, even though its on-wire tag is [0].
    if (index && Buffer.compare(attrs.children[index - 1].raw, attr.raw) > 0) invalid();
    const [oid, values] = fields(attr, 0x30, 2);
    if (oid.raw[0] !== 0x06 || values.raw[0] !== 0x31 || !values.children.length) invalid();
    if (equal(oid.raw, CONTENT_TYPE)) {
      if (hasContentType || values.children.length !== 1 || !equal(values.children[0].raw, DATA)) invalid();
      hasContentType = true;
    } else if (equal(oid.raw, MESSAGE_DIGEST)) {
      const [value] = fields(values, 0x31, 1);
      if (hasDigest || value.raw[0] !== 0x04 || !equal(value.content, digest)) invalid();
      hasDigest = true;
    }
  }
  if (!hasContentType || !hasDigest) invalid();
  const input = Uint8Array.from(attrs.raw);
  input[0] = 0x31;
  return input;
}

type LegacyCmsResult = CmsVerifyResult & { certificates: Uint8Array[]; cmsRevocation?: CmsRevocationMaterial[] };

export function verifyLegacyCms(
  cms: Uint8Array, rangeDigest: Uint8Array | undefined,
): LegacyCmsResult {
  const result: LegacyCmsResult =
    { signatureValid: false, digestMatches: false, certificates: [] };
  try {
    const [type, wrapper] = fields(parseBoundedDer(cms, cms.length), 0x30, 2);
    if (!equal(type.raw, SIGNED_DATA)) return result;
    const [sd] = fields(wrapper, 0xa0, 1);
    const [version, digestSet, encap, certs, ...rest] = fields(sd, 0x30, 5, 6);
    const [contentType, explicitContent] = fields(encap, 0x30, 2);
    const [content] = fields(explicitContent, 0xa0, 1);
    if (!equal(contentType.raw, DATA) || content.raw[0] !== 0x04 || content.length !== 20) return result;
    result.digestMatches = rangeDigest !== undefined && equal(rangeDigest, content.content);

    if (rest.length === 2 && rest[0].raw[0] !== 0xa1) return result; // optional CRLs
    result.certificates = fields(certs, 0xa0, 1, Infinity).filter(c => c.raw[0] === 0x30).map(c => c.raw);
    const [info] = fields(rest[rest.length - 1], 0x31, 1);
    const [signerVersion, sid, digestId, ...body] = fields(info, 0x30, 5, 7);
    const expectedVersion = sid.raw[0] === 0x80 ? 3 : 1;
    if (!equal(signerVersion.raw, der.integer(expectedVersion)) || !equal(version.raw, signerVersion.raw)) return result;
    result.signerCertificate = matchSignerCertificate(result.certificates, sid);
    if (!result.signerCertificate) return result;

    const signerDigest = algorithm(digestId);
    const digest = DIGESTS.find(entry => equal(entry.oid, signerDigest));
    if (!digest || !fields(digestSet, 0x31, 1, Infinity).some(id => equal(algorithm(id), signerDigest))) return result;
    const attrs = body[0].raw[0] === 0xa0 ? body.shift() : undefined;
    result.cmsRevocation = readCmsRevocation(sd);
    const [signatureId, signature, unsigned] = body;
    if (body.length > 3 || (unsigned && unsigned.raw[0] !== 0xa1) || signature.raw[0] !== 0x04) return result;
    const signatureOid = algorithm(signatureId);
    if (!equal(signatureOid, RSA) && !equal(signatureOid, digest.rsa)) return result;
    const key = new X509Certificate(result.signerCertificate).publicKey;
    if (key.asymmetricKeyType !== 'rsa') return result;
    const input = attrs
      ? signedAttributeInput(attrs, createHash(digest.name).update(content.content).digest())
      : content.content;
    result.signatureValid = verify(digest.name, input, { key, padding: constants.RSA_PKCS1_PADDING }, signature.content);
  } catch (caught) {
    rethrowLimit(caught);
  }
  return result;
}
