// LTV validation-data store (/DSS) for PAdES-B-LT (ISO 32000-2 §12.8.4.3 /
// ETSI EN 319 142). Embeds the certificates, OCSP responses, and CRLs needed to
// validate a document's signatures long after signing — so verification no
// longer depends on the issuing CA being reachable — and reads that data back
// for offline revocation checking. The actual OCSP/CRL bytes come from caller
// callbacks; this module only stores and indexes them. Built on the object model
// + flate.ts; zero runtime dependencies.

import { createHash } from 'node:crypto';
import type { Document } from './document.js';
import {
  PdfObject, PdfDict, PdfStream, PdfRef, isDict, isArray, isStream, name,
} from './types.js';
import { inflateStream } from './flate.js';
import { PdfParseError, rethrowLimit } from './errors.js';
import type { RevocationEvidence, RevocationMaterial } from './revocation.js';
import type { RevocationFetcher } from './sigverify.js';
import type { SignatureField } from './signature.js';

/** Options for {@link Document.AddValidationData}: callbacks that fetch the
 *  OCSP response / CRL for each signer, plus any extra certificates to embed
 *  (e.g. a trust-anchor root not carried in the CMS). */
export interface ValidationDataOptions {
  getOCSP?: RevocationFetcher;
  getCRL?: RevocationFetcher;
  extraCerts?: Uint8Array[];
}

/** De-duplicate DER blobs by content, preserving first-seen order. */
export function dedupBlobs(blobs: Uint8Array[]): Uint8Array[] {
  const seen = new Set<string>();
  const out: Uint8Array[] = [];
  for (const b of blobs) {
    const k = sha1Hex(b);
    if (!seen.has(k)) { seen.add(k); out.push(b); }
  }
  return out;
}

/** The `/VRI` key for a signature: the uppercase base-16 SHA-1 of its `/Contents`
 *  value (the whole signature byte string, padding included). */
export function vriKey(contents: Uint8Array): string {
  return createHash('sha1').update(contents).digest('hex').toUpperCase();
}

/** Per-signature validation data to embed under one `/VRI` entry. */
export interface DssEntry {
  vriKey: string;
  certs: Uint8Array[];
  ocsps: Uint8Array[];
  crls: Uint8Array[];
}

/** A bare stream carrying one DER validation object (cert / OCSP / CRL). */
function valStream(data: Uint8Array): PdfStream {
  return { kind: 'stream', dict: new Map<string, PdfObject>(), raw: data };
}

function sha1Hex(b: Uint8Array): string {
  return createHash('sha1').update(b).digest('hex');
}

/** Build the `/DSS` object graph in `doc` and return its dictionary reference.
 *  Identical blobs are interned into one shared stream; a `/VRI` entry per
 *  signature points at the subset relevant to it, and the top-level `/Certs`,
 *  `/OCSPs`, `/CRLs` arrays hold the union. */
export function buildDss(doc: Document, entries: DssEntry[]): PdfRef {
  const certs = new Map<string, PdfRef>();
  const ocsps = new Map<string, PdfRef>();
  const crls = new Map<string, PdfRef>();
  const intern = (pool: Map<string, PdfRef>, blob: Uint8Array): PdfRef => {
    const k = sha1Hex(blob);
    let ref = pool.get(k);
    if (!ref) { ref = doc.allocObject(valStream(blob)); pool.set(k, ref); }
    return ref;
  };

  const vri: PdfDict = new Map<string, PdfObject>();
  for (const e of entries) {
    const certRefs = e.certs.map((c) => intern(certs, c));
    const ocspRefs = e.ocsps.map((o) => intern(ocsps, o));
    const crlRefs = e.crls.map((c) => intern(crls, c));
    const entry: PdfDict = new Map<string, PdfObject>([['Type', name('VRI')]]);
    if (certRefs.length) entry.set('Cert', certRefs);
    if (ocspRefs.length) entry.set('OCSP', ocspRefs);
    if (crlRefs.length) entry.set('CRL', crlRefs);
    vri.set(e.vriKey, entry);
  }

  const dss: PdfDict = new Map<string, PdfObject>([['Type', name('DSS')]]);
  if (certs.size) dss.set('Certs', [...certs.values()]);
  if (ocsps.size) dss.set('OCSPs', [...ocsps.values()]);
  if (crls.size) dss.set('CRLs', [...crls.values()]);
  if (vri.size) dss.set('VRI', vri);
  return doc.allocObject(dss);
}

/** Decode validation streams on demand. Retain a marker for unreadable status
 *  evidence so it yields 'unknown'. Skip unreadable certificates. */
function* streamsOf(doc: Document, arr: PdfObject | undefined, unreadable?: Uint8Array): Generator<Uint8Array, void> {
  const a = doc.resolve(arr);
  if (!isArray(a)) return;
  for (const r of a) {
    const s = doc.resolve(r);
    if (!isStream(s)) continue;
    try { yield inflateStream(s); }
    catch (caught) { rethrowLimit(caught); if (unreadable) yield unreadable; }
  }
}

const UNREADABLE_EVIDENCE = new Uint8Array();

/** Collect all allowed VRI and document-wide status streams in merged mode.
 * Decode each shared stream once. Keep structural presence independent of
 * the caller's method selection and any externally supplied data. @internal */
export function readDssEvidence(
  doc: Document, fields: readonly SignatureField[], methods: readonly RevocationEvidence['method'][],
): { inputs: RevocationMaterial[]; present: boolean }[] {
  const dss = doc.resolve(doc.catalog().get('DSS'));
  if (!isDict(dss)) return fields.map(() => ({ inputs: [], present: false }));
  const vri = doc.resolve(dss.get('VRI'));
  const decoded = new Map<PdfStream, Uint8Array>();
  return fields.map(field => {
    const inputs: RevocationMaterial[] = [];
    if (!field.isSigned || !field.contents) return { inputs, present: false };
    const entry = isDict(vri) ? doc.resolve(vri.get(vriKey(field.contents))) : undefined;
    let total = 0, present = false;
    for (const method of ['ocsp', 'crl'] as const) {
      const key = method === 'ocsp' ? 'OCSP' : 'CRL';
      const seen = new Set<PdfStream>();
      const local = isDict(entry) ? entry.get(key) : undefined;
      for (const [index, value] of [local, dss.get(key + 's')].entries()) {
        const list = doc.resolve(value);
        if (!isArray(list)) continue;
        for (const ref of list) {
          const stream = doc.resolve(ref);
          if (!isStream(stream) || seen.has(stream)) continue;
          if (index === 0 || !isDict(entry)) present = true;
          if (!methods.includes(method)) break;
          if (inputs.length >= 64) throw new PdfParseError('Too many DSS revocation streams');
          seen.add(stream);
          let bytes = decoded.get(stream);
          if (!bytes) {
            try { bytes = inflateStream(stream); }
            catch (caught) { rethrowLimit(caught); bytes = UNREADABLE_EVIDENCE; }
            decoded.set(stream, bytes);
          }
          total += bytes.length;
          if (total > 8 * 1024 * 1024) throw new PdfParseError('DSS revocation evidence exceeds 8 MiB');
          inputs.push({ [method]: bytes });
        }
      }
    }
    return { inputs, present };
  });
}

function firstEvidence(doc: Document, arr: PdfObject | undefined): Uint8Array | undefined {
  const first = streamsOf(doc, arr, UNREADABLE_EVIDENCE).next();
  return first.done ? undefined : first.value;
}

/** All certificates embedded in the document's `/DSS` (top-level `/Certs`), DER. */
export function readDssCerts(doc: Document): Uint8Array[] {
  const dss = doc.resolve(doc.catalog().get('DSS'));
  return isDict(dss) ? [...streamsOf(doc, dss.get('Certs'))] : [];
}

/** Read the default `/DSS` map by full signature field name. Take the first
 *  stream of each method from the signature's `/VRI` entry, using top-level
 *  arrays only when that entry is absent. For all eligible streams pass
 *  `mergeRevocationEvidence: true` to {@link Document.VerifySignatures}. */
export function readDssMaterial(doc: Document): Map<string, RevocationMaterial> {
  const out = new Map<string, RevocationMaterial>();
  const dss = doc.resolve(doc.catalog().get('DSS'));
  if (!isDict(dss)) return out;
  const vri = doc.resolve(dss.get('VRI'));
  const topOcsp = firstEvidence(doc, dss.get('OCSPs'));
  const topCrl = firstEvidence(doc, dss.get('CRLs'));

  for (const sig of doc.Signatures) {
    if (!sig.isSigned || !sig.contents) continue;
    let ocsp = topOcsp, crl = topCrl;
    if (isDict(vri)) {
      const entry = doc.resolve((vri as PdfDict).get(vriKey(sig.contents)));
      if (isDict(entry)) {
        ocsp = firstEvidence(doc, entry.get('OCSP'));
        crl = firstEvidence(doc, entry.get('CRL'));
      }
    }
    const m: RevocationMaterial = {};
    if (ocsp) m.ocsp = ocsp;
    if (crl) m.crl = crl;
    if (m.ocsp || m.crl) out.set(sig.name, m);
  }
  return out;
}
