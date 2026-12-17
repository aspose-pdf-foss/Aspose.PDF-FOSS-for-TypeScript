import { sign } from 'node:crypto';
import { der, parse } from '../../src/asn1.js';
import { fillSignature } from '../../src/sigplaceholder.js';
import { Document } from '../../src/document.js';
import { buildClassicPdf } from './build-pdf.js';
import type { TestSigner } from './build-signer.js';

/** Adobe's signed attribute, with the OID kept independent of the parser. */
export function archive(...groups: Uint8Array[]): Uint8Array {
  return der.sequence(der.oid('1.2.840.113583.1.1.8'), der.set(der.sequence(...groups)));
}

/** Insert complete DER fields in a detached PDF signature. Re-sign the
 *  attributes as a sorted SET, keeping the original PDF digest intact. */
export async function signedArchive(signer: Pick<TestSigner, 'privateKey' | 'certificate'>, options: {
  crls?: readonly Uint8Array[];
  signed?: readonly Uint8Array[];
  unsigned?: readonly Uint8Array[];
}) {
  const doc = Document.Open(buildClassicPdf(1));
  await doc.Sign(signer, { fieldName: 'Approval' });
  const bytes = doc.Save();
  const field = Document.Open(bytes).Signatures[0];
  const [type, wrapper] = parse(field.contents!).children;
  const [version, digests, content, certs, infos] = wrapper.children[0].children;
  const [v, sid, digest, attrs, algorithm] = infos.children[0].children;
  const elements = [...attrs.children.map(a => a.raw), ...(options.signed ?? [])].sort(Buffer.compare);
  const signature = sign('sha256', der.set(...elements), signer.privateKey);
  const info = der.sequence(v.raw, sid.raw, digest.raw, der.explicit(0, ...elements),
    algorithm.raw, der.octetString(signature), ...(options.unsigned ? [der.explicit(1, ...options.unsigned)] : []));
  const sd = der.sequence(version.raw, digests.raw, content.raw, certs.raw, ...(options.crls ?? []), der.set(info));
  const cms = der.sequence(type.raw, der.explicit(0, sd));
  const [, start, end] = field.byteRange!;
  fillSignature(bytes, { contentsOffset: start, contentsLength: end - start }, cms);
  return { cms, bytes };
}
