import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { checkRevocation, Document, PdfParseError } from '../src/index.js';
import { der, parse } from '../src/asn1.js';
import { parseSignedData } from '../src/cms.js';
import { fillSignature } from '../src/sigplaceholder.js';
import { archive, signedArchive } from './helpers/build-cms-revocation.js';
import { issueCert } from './helpers/build-signer.js';
import { buildCrl, buildOcspResponse } from './helpers/build-revocation.js';

const at = new Date('2027-01-02T12:00:00Z');
const issuer = issueCert({ type: 'ec', commonName: 'Issuing CA', ca: true, crlSign: true });
const signer = issueCert({ type: 'ec', issuer, commonName: 'Signer', digitalSignature: true });
const crl = buildCrl({ issuer, thisUpdate: new Date('2027-01-01Z'), nextUpdate: new Date('2027-02-01Z') });
const responder = issueCert({ type: 'ec', commonName: 'OCSP issuer', ca: true, digitalSignature: true });
const leaf = issueCert({ type: 'ec', issuer: responder, commonName: 'OCSP leaf' });
const ocsp = buildOcspResponse({ responder, cert: leaf.certificate, issuer: responder.certificate,
  status: 'revoked', producedAt: new Date('2027-01-02T11:00:00Z') });
const crlGroup = der.explicit(0, der.sequence(crl));
const ocspGroup = der.explicit(1, der.sequence(ocsp));

describe('CMS revocation material (lpfg.2)', () => {
  it('exposes an implicit SignedData CRL as a candidate, independent of trust and freshness', async () => {
    const { cms, bytes } = await signedArchive(signer, { crls: [der.explicit(1, crl)] });
    const expected = [{ source: 'signedData', crl }];
    expect(parseSignedData(cms).cmsRevocation).toEqual(expected);
    const doc = Document.Open(bytes);
    const [report] = await doc.VerifySignatures({ at, trustAnchors: [issuer.certificate] });
    expect(report).toMatchObject({ integrity: 'valid', signature: 'valid', chain: 'trusted', revocation: 'unchecked' });
    expect(report.cmsRevocation).toEqual(expected);
    const input = report.cmsRevocation![0];
    expect(checkRevocation(signer.certificate, issuer.certificate, input, at).status).toBe('good');
    expect(checkRevocation(signer.certificate, issuer.certificate, input, new Date('2027-03-01Z')).status).toBe('unknown');
    input.crl!.fill(0);
    expect((await doc.VerifySignatures())[0].cmsRevocation).toEqual(expected);
  });

  it('reads the full OCSPResponse from the signed Adobe attribute without inferring a verdict', async () => {
    const { bytes } = await signedArchive(leaf, { signed: [archive(ocspGroup)] });
    const [report] = await Document.Open(bytes).VerifySignatures({ at });
    expect(report).toMatchObject({ integrity: 'valid', signature: 'valid', chain: 'unchecked', revocation: 'unchecked' });
    expect(report.cmsRevocation).toEqual([{ source: 'adobe', ocsp }]);
    const input = report.cmsRevocation![0];
    expect(checkRevocation(leaf.certificate, responder.certificate, input, at).status).toBe('revoked');
    expect(checkRevocation(leaf.certificate, issuer.certificate, input, at).status).toBe('unknown');
  });

  it('distinguishes both Adobe groups and skips unsupported choices without searching their contents', async () => {
    const other = der.explicit(1, der.oid('1.2.3'), crl);
    const otherGroup = der.explicit(2, der.sequence(der.sequence(der.oid('1.2.3'), der.octetString(crl))));
    const { cms } = await signedArchive(signer, {
      crls: [der.explicit(1, other)], signed: [archive(crlGroup, ocspGroup, otherGroup)],
    });
    expect(parseSignedData(cms).cmsRevocation).toEqual([{ source: 'adobe', crl }, { source: 'adobe', ocsp }]);
  });

  it('keeps distinct inputs from both locations, including a structurally valid but forged CRL', async () => {
    const forged = crl.slice();
    forged[forged.length - 1] ^= 1;
    const { cms } = await signedArchive(signer, { crls: [der.explicit(1, forged)], signed: [archive(crlGroup)] });
    const inputs = parseSignedData(cms).cmsRevocation;
    expect(inputs).toEqual([{ source: 'signedData', crl: forged }, { source: 'adobe', crl }]);
    expect(checkRevocation(signer.certificate, issuer.certificate, inputs[0], at).status).toBe('unknown');
  });

  it('bounds the collection before accepting a prefix of a large set', async () => {
    const choices = Array.from({ length: 64 }, (_, i) => der.explicit(1, der.oid('1.2.3'), der.integer(i)));
    const allowed = await signedArchive(signer, { crls: [der.explicit(1, crl, ...choices.slice(1))] });
    expect(parseSignedData(allowed.cms).cmsRevocation).toEqual([{ source: 'signedData', crl }]);
    const { cms } = await signedArchive(signer, { crls: [der.explicit(1, crl, ...choices)] });
    expect(parseSignedData(cms).cmsRevocation).toEqual([]);
  });

  it('charges unsupported choice bytes against the combined evidence limit', async () => {
    const { cms } = await signedArchive(signer, { signed: [archive(crlGroup)] });
    const [oid, wrapper] = parse(cms).children;
    const fields = wrapper.children[0].children.map(c => c.raw);
    const large = der.explicit(1, der.oid('1.2.3'), der.octetString(new Uint8Array(8 * 1024 * 1024 - 64)));
    fields.splice(4, 0, der.explicit(1, large));
    const oversized = der.sequence(oid.raw, der.explicit(0, der.sequence(...fields)));
    expect(parseSignedData(oversized).cmsRevocation).toEqual([]);
  });

  it('does not attribute an archive to ambiguous signed attribute sets', async () => {
    const { cms } = await signedArchive(signer, { signed: [archive(crlGroup)] });
    const [oid, wrapper] = parse(cms).children;
    const fields = wrapper.children[0].children;
    const info = fields[4].children[0].children.map(c => c.raw);
    info.splice(4, 0, info[3]);
    const sd = der.sequence(...fields.slice(0, 4).map(c => c.raw), der.set(der.sequence(...info)));
    expect(parseSignedData(der.sequence(oid.raw, der.explicit(0, sd))).cmsRevocation).toEqual([]);
  });

  it.each([
    ['unsigned archive', { unsigned: [archive(crlGroup)] }],
    ['duplicate archive', { signed: [archive(crlGroup), archive(crlGroup)] }],
    ['duplicate attribute values', { signed: [der.sequence(der.oid('1.2.840.113583.1.1.8'),
      der.set(der.sequence(crlGroup), der.sequence(crlGroup)))] }],
    ['duplicate group', { signed: [archive(crlGroup, crlGroup)] }],
    ['duplicate CRL field', { crls: [der.explicit(1, crl), der.explicit(1, crl)] }],
    ['duplicate CRL', { crls: [der.explicit(1, crl, crl)] }],
    ['wrong explicit wrapper', { signed: [archive(der.explicit(0, crl))] }],
    ['OCSP in CRL slot', { crls: [der.explicit(1, ocsp)] }],
    ['CRL in OCSP slot', { signed: [archive(der.explicit(1, der.sequence(crl)))] }],
    ['noncanonical OID alias', { signed: [der.sequence(der.octetString(der.oid('1.2.840.113583.1.1.8').slice(2)),
      der.set(der.sequence(crlGroup)))] }],
  ] as const)('ignores ambiguous or unsupported evidence (%s)', async (_, fields) => {
    const { cms, bytes } = await signedArchive(signer, fields);
    expect(parseSignedData(cms).cmsRevocation).toEqual([]);
    const [report] = await Document.Open(bytes).VerifySignatures({ at });
    expect(report.revocation).toBe('unchecked');
    expect(report.cmsRevocation).toBeUndefined();
  });

  it('rejects non-minimal and overlong nested lengths before a CMS verdict', async () => {
    for (const bad of [Uint8Array.of(0xa1, 0x81, 2, 0x30, 0), Uint8Array.of(0xa1, 2, 0x30, 10)]) {
      const { cms, bytes } = await signedArchive(signer, { crls: [bad] });
      expect(() => parseSignedData(cms)).toThrow(PdfParseError);
      expect(await Document.Open(bytes).VerifySignatures()).toMatchObject([
        { signature: 'invalid', chain: 'unchecked', revocation: 'unchecked' },
      ]);
    }
  });

  it('bounds nesting before visiting unsupported choices', async () => {
    let deep = der.null_();
    for (let i = 0; i < 40; i++) deep = der.sequence(deep);
    const { cms } = await signedArchive(signer, { crls: [der.explicit(1, deep)] });
    expect(() => parseSignedData(cms)).toThrow(PdfParseError);
  });

  it('also exposes an unrelated CRL on an encapsulated Adobe SHA-1 signature without trusting it', async () => {
    const bytes = readFileSync(new URL('./fixtures/legacy-adobe-signatures/cms-attributes.pdf', import.meta.url));
    const field = Document.Open(bytes).Signatures[0];
    const [type, wrapper] = parse(field.contents!).children;
    const parts = wrapper.children[0].children.map(c => c.raw);
    parts.splice(4, 0, der.explicit(1, crl));
    const start = bytes.indexOf('/Contents <') + '/Contents <'.length;
    fillSignature(bytes, { contentsOffset: start, contentsLength: field.contents!.length * 2 },
      der.sequence(type.raw, der.explicit(0, der.sequence(...parts))));
    const [report] = await Document.Open(bytes).VerifySignatures({ at });
    expect(report).toMatchObject({ signature: 'valid', integrity: 'valid', revocation: 'unchecked' });
    expect(report.cmsRevocation).toEqual([{ source: 'signedData', crl }]);
  });
});
