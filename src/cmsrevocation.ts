import { der, type Asn1Node } from './asn1.js';
import { parseCrl, parseOcspResponse } from './revocation.js';
import { rethrowLimit } from './errors.js';

/** A copied, unverified DER input. `signedData` identifies a CRL in the
 *  SignedData revocation set. `adobe` identifies a CRL or full OCSP response
 *  in the signed RevocationInfoArchival attribute. Use checkRevocation for
 *  one issuer pair or enable `mergeRevocationEvidence` during verification. */
export type CmsRevocationMaterial =
  | { source: 'signedData' | 'adobe'; crl: Uint8Array; ocsp?: never }
  | { source: 'adobe'; ocsp: Uint8Array; crl?: never };

const ARCHIVE_OID = der.oid('1.2.840.113583.1.1.8');
const MAX_ITEMS = 64;
const MAX_BYTES = 8 * 1024 * 1024;

/** ISO 32000-1 §12.8.3.3.2. Only a single signed attribute with a single
 *  value is eligible. Each optional group is an EXPLICIT SEQUENCE OF. */
function adobeGroups(info: Asn1Node | undefined): Asn1Node[] {
  if (info?.raw[0] !== 0x30) return [];
  const attrs = info.children[3];
  if (attrs?.raw[0] !== 0xa0 || info.children.some((c, i) => i !== 3 && c.raw[0] === 0xa0)) return [];
  const matches = attrs.children.filter(attr => attr.children[0]
    && Buffer.compare(attr.children[0].raw, ARCHIVE_OID) === 0);
  if (matches.length !== 1) return [];
  const [attr] = matches;
  const values = attr.children[1];
  if (attr.raw[0] !== 0x30 || attr.children.length !== 2 || values.raw[0] !== 0x31
    || values.children.length !== 1 || values.children[0].raw[0] !== 0x30) return [];
  const groups = values.children[0].children;
  let previous = -1;
  for (const group of groups) {
    if (group.tagClass !== 2 || !group.constructed || group.tag <= previous || group.tag > 2
      || group.children.length !== 1 || group.children[0].raw[0] !== 0x30) return [];
    previous = group.tag;
  }
  return groups;
}

/** Read only direct fields of a bounded SignedData tree. Never descend into
 *  OtherRevocationInfoFormat, unsigned attributes or a nested timestamp. */
export function readCmsRevocation(sd: Asn1Node): CmsRevocationMaterial[] {
  // RFC 5652 §§5.1, 10.2.1: [1] replaces the SET tag in SignedData.
  const fields = sd.children;
  const pos = fields[3]?.raw[0] === 0xa0 ? 4 : 3;
  const choices = fields[pos]?.raw[0] === 0xa1 ? fields[pos] : undefined;
  const crls = choices?.children ?? [];
  const i = choices ? pos + 1 : pos;
  if (i !== fields.length - 1 || fields[i].raw[0] !== 0x31) return [];

  // Both verification paths report the first SignerInfo.
  const groups = adobeGroups(fields[i].children[0]);
  // Charge even unsupported choices before parsing nested OCSP bodies or
  // making copies. A limit breach must never leave a partial collection.
  const count = crls.length + groups.reduce((n, g) => n + g.children[0].children.length, 0);
  const bytes = crls.reduce((n, c) => n + c.raw.length, 0) + groups.reduce((n, g) => n + g.raw.length, 0);
  if (count > MAX_ITEMS || bytes > MAX_BYTES) return [];

  const inputs: CmsRevocationMaterial[] = [];
  function collect(items: Asn1Node[], source: CmsRevocationMaterial['source'], ocsp: boolean): void {
    const start = inputs.length;
    for (const [index, item] of items.entries()) {
      if (item.raw[0] !== 0x30) continue;
      if (items.slice(0, index).some(other => Buffer.compare(other.raw, item.raw) === 0)) {
        inputs.length = start;
        return;
      }
      try {
        // These parsers enforce the individual byte caps and supported
        // formats. Authentication and time checks belong to checkRevocation.
        if (ocsp) {
          if (parseOcspResponse(item.raw).responseStatus === 0)
            inputs.push({ source: 'adobe', ocsp: new Uint8Array(item.raw) });
        } else {
          parseCrl(item.raw);
          inputs.push({ source, crl: new Uint8Array(item.raw) });
        }
      } catch (caught) {
        rethrowLimit(caught);
        // A malformed item supplies no evidence for any certificate.
      }
    }
  }
  collect(crls, 'signedData', false);
  for (const group of groups) {
    if (group.tag < 2) collect(group.children[0].children, 'adobe', group.tag === 1);
  }
  return inputs;
}
