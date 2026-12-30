import { X509Certificate } from 'node:crypto';
import tls from 'node:tls';
import { UnsupportedFeatureError } from './errors.js';

/** DER certificates for one VerifySignatures call. Only roots are anchors.
 *  Intermediates help build paths and locate issuers. Host certificates
 *  do not count as validation evidence embedded in the PDF. */
export interface HostTrustStore {
  readonly roots: readonly Uint8Array[];
  readonly intermediates?: readonly Uint8Array[];
}

/** Read the system CAs exposed by Node. Never substitute bundled or extra
 * TLS roots, or change process-wide TLS settings. */
export function nodeSystemTrust(): HostTrustStore {
  // The package also supports Node releases predating this API.
  const { getCACertificates } = tls as typeof tls & { getCACertificates?: (type: 'system') => string[] };
  if (!getCACertificates)
    throw new UnsupportedFeatureError("nodeSystemTrust requires tls.getCACertificates('system') in Node 22.15+ or 23.10+");
  const roots: Uint8Array[] = [];
  for (const pem of getCACertificates('system')) {
    const cert = new X509Certificate(pem);
    if (cert.ca) roots.push(cert.raw);
  }
  return { roots };
}
