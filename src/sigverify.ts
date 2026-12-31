import { X509Certificate } from 'node:crypto';
import { parseSignedData, verifySignedData, SignerLocation, type CmsVerifyResult } from './cms.js';
import type { CmsRevocationMaterial } from './cmsrevocation.js';
import { verifyLegacyCms } from './legacycms.js';
import { verifyLegacyX509 } from './legacyx509.js';
import { verifyTimestampToken, type TimestampInfo } from './rfc3161.js';
import {
  checkRevocation, matchRevocationIssuer, mergeRevocationProof, type CertificateRevocation, type RevocationMaterial,
  type RevocationEvidence, type RevocationPolicy, type RevocationPolicyResult, type RevocationStatus,
} from './revocation.js';
import type { RevocationDiscoveryOptions } from './revocation-discovery.js';
import { verifyCertChain } from './chain.js';
import type { HostTrustStore } from './host-trust.js';
import { readXref } from './xref.js';
import { digestByteRange, byteRangeContent, signatureRevisionEnd } from './signature.js';
import type { SignatureField } from './signature.js';
import { rethrowLimit } from './errors.js';
import type { UnsignedContentSummary } from './unsignedcontent.js';
import type { ShadowAnalysis } from './shadowanalysis.js';
import type { SignatureStructureFinding } from './sigstructure.js';
import type { LoadLimits } from './loadlimits.js';

/** Given the target and its matched issuer (DER), return an OCSP response
 *  or CRL, or undefined when unavailable. A fetcher can read a local cache.
 *  By default it fills a missing method. Merged verification calls each
 *  permitted fetcher even when embedded evidence exists. */
export type RevocationFetcher =
  (cert: Uint8Array, issuer: Uint8Array) => Uint8Array | undefined | Promise<Uint8Array | undefined>;

/** Options for {@link Document.VerifySignatures}. */
export interface VerifyOptions {
  /** Opt in to sampled appearance comparisons for verified signatures with
   *  identifiable signed revisions. Pages pair by position in reading order. */
  shadowAnalysis?: boolean;
  /** Supply a DER OCSP response for the signer and any opted-in intermediates. */
  getOCSP?: RevocationFetcher;
  /** Supply a DER CRL for the signer and any opted-in intermediates. */
  getCRL?: RevocationFetcher;
  /** Evaluate intermediate rows on a trusted path. By default they stay
   *  unchecked. Use callbacks or merged inputs to supply their evidence.
   *  Endpoint discovery remains signer-only. */
  checkIntermediates?: boolean;
  /** Request a separate policy verdict. Complete coverage implies checkIntermediates. */
  revocationPolicy?: RevocationPolicy;
  /** Evaluate CMS, DSS, field-keyed material and supplied callbacks together for
   *  each checked pair. This alone leaves intermediate checks off. Authenticated
   *  revocation takes priority over good evidence, even across methods. */
  mergeRevocationEvidence?: boolean;
  /** OCSP or CRL bytes keyed by full signature field name. Even an empty
   *  map replaces the default /DSS revocation map unless merging is enabled.
   *  DSS certificates remain available for path building. */
  offline?: Map<string, RevocationMaterial>;
  /** Opt into bounded discovery after existing evidence is inconclusive.
   *  Requires valid integrity and signature, a matched issuer, an explicit
   *  transport and exact allowed origins. */
  revocationDiscovery?: RevocationDiscoveryOptions;
  /** Configured root/intermediate certificates (DER). Paths to these anchors
   *  take precedence over paths to host roots. Without anchors or a host
   *  provider the chain stays unchecked. */
  trustAnchors?: Uint8Array[];
  /** Load host roots and untrusted intermediates once when signed fields
   *  are present. Provider failures reject verification. Revocation endpoint
   *  discovery requires a separate opt-in. */
  hostTrust?: () => HostTrustStore | Promise<HostTrustStore>;
  /** Evaluation time for revocation evidence and for certificate validity when
   *  the signature has no verified timestamp. Defaults to the current time. */
  at?: Date;
}

/** Chain-validation inputs threaded into {@link verifySignature}. */
export interface ChainCheckOptions {
  trustAnchors?: Uint8Array[];
  hostRoots?: Uint8Array[];
  at?: Date;
  /** Extra intermediate certificates (e.g. read back from `/DSS`). */
  extraCerts?: Uint8Array[];
}

/** Summary of the signer's X.509 certificate. */
export interface CertInfo {
  subject: string;
  issuer: string;
  serialNumber: string;
  notBefore: Date;
  notAfter: Date;
}

/** One object that changed in a revision added after a signature. */
export interface Change {
  /** Object number that was added or replaced after the signature. */
  object: number;
  change: 'added' | 'modified';
}

export interface SignatureReport {
  /** Signature field name (`/T`). */
  name: string;
  /** PDF signature format from /SubFilter. */
  subFilter?: string;
  /** Digest algorithm for the signed PDF byte ranges, when identified.
   *  Both historical Adobe formats report `'sha1'` here, independently
   *  of the algorithm used inside a PKCS#7 signer record. */
  digestAlgorithm?: string;
  /** Whether the digest of the signed PDF ranges matches the signature evidence. */
  integrity: 'valid' | 'tampered';
  /** Whether the signer's public key verifies the signature for its format.
   *  With `adbe.pkcs7.sha1`, the embedded digest can have a valid signature
   *  even when the PDF bytes have changed. Check `integrity` and `chain` separately. */
  signature: 'valid' | 'invalid';
  /** Whether `/ByteRange` spans the current file apart from the signature
   *  slot. A later approval can leave both integrity and signature valid
   *  while this becomes false. Check docMDP separately for permissions. */
  coversWholeFile: boolean;
  /** Object numbers with current offset entries written after the signed
   *  revision, sorted by number. Can span several appends. This excludes
   *  free entries and does not describe the sequence of edits. */
  modifications: Change[];
  /** Dictionary, byte-range, revision and trailing-data checks. Review these
   *  even when both `integrity` and `signature` are valid. */
  structureFindings: SignatureStructureFinding[];
  /** Object changes attributed to current content. If the latest usable
   *  signed range fails either check, earlier reports get no summary either. */
  unsignedContent?: UnsignedContentSummary;
  /** Absent when disabled or unavailable. A verified signature on the
   *  current revision yields two empty arrays without rendering the pages. */
  shadowAnalysis?: ShadowAnalysis;
  /** Certificate-chain trust against configured anchors or opt-in host roots. */
  chain: 'trusted' | 'untrusted' | 'unchecked';
  /** The source of a successful path's anchor. Configured anchors take priority. */
  trustSource?: 'configured' | 'host';
  /** Selected DER path, signer first. When untrusted this can be a partial
   *  path. Absent when path validation was not performed. */
  certificatePath?: Uint8Array[];
  /** Results in path order, excluding the trust anchor. A directly trusted
   *  signer has an empty list. Without path validation only the signer has
   *  a row. Absent when the signer could not be identified. */
  revocationChecks?: CertificateRevocation[];
  /** Present only when requested. A good signer alone cannot establish complete path coverage. */
  revocationPolicy?: RevocationPolicyResult;
  /** Unverified CRLs and OCSP responses extracted from CMS, when present.
   *  Use `mergeRevocationEvidence` to include them in verification or pass
   *  each to checkRevocation with a certificate, issuer and evaluation time. */
  cmsRevocation?: CmsRevocationMaterial[];
  /** Signer status only. A good signer can coexist with a revoked intermediate.
   *  See `revocationPolicy.satisfied` for a requested coverage verdict. */
  revocation: RevocationStatus;
  /** `/DocMDP` permitted-changes verdict for a certification signature or an
   *  approval signature with a document lock level. `ok` means the subsequent
   *  changes stay within the level, `violated` means one exceeds it, and `n/a`
   *  means no level was evaluated. */
  docMDP: 'ok' | 'violated' | 'n/a';
  /** Field-lock (`/FieldMDP`) verdict for a signature whose field carried a
   *  `/Lock`: `violated` when a field the lock freezes was changed or removed in
   *  a revision appended after this signature, `ok` when none was, `n/a` when
   *  the signature carries no FieldMDP transform. Filling an UNSIGNED signature
   *  field is exempt, so a lock does not forbid the signatures that follow it. */
  fieldMDP: 'ok' | 'violated' | 'n/a';
  /** The full names of the locked fields that changed, when `fieldMDP` was
   *  evaluated. */
  lockedFieldsChanged?: string[];
  /** RFC 3161 signature-timestamp verdict (time + imprint/TSA-signature checks),
   *  present only when the signature carries an `id-aa-timeStampToken`. */
  timestamp?: TimestampInfo;
  /** Signer from the CMS SignerIdentifier or the first Adobe /Cert entry. */
  signerCert?: CertInfo;
  /** Signer's CAdES commitment, as a recognized name or a dotted OID.
   *  This describes the assertion independently of the verification verdict. */
  commitmentType?: string;
  /** Structured location asserted by the signer. The PDF /Location string
   *  does not populate this field. */
  signerLocation?: SignerLocation;
  /** Structural PAdES classification. Recognized DSS material yields B-LT,
   *  or B-LTA with a valid document timestamp. Otherwise a valid signature
   *  or document timestamp yields B-T, and the baseline is B-B. Omitted on
   *  legacy Adobe reports. A document timestamp can predate the signature
   *  or DSS update. Evaluate trust and revision coverage separately. */
  padesLevel?: 'B-B' | 'B-T' | 'B-LT' | 'B-LTA';
}

interface SignerEvidence {
  signerCertificate?: Uint8Array;
  certificates: Uint8Array[];
  cmsRevocation?: CmsRevocationMaterial[];
}

export function isLegacyAdobeSignature(subFilter: string | undefined): boolean {
  return subFilter === 'adbe.x509.rsa_sha1' || subFilter === 'adbe.pkcs7.sha1';
}

function verifyContents(bytes: Uint8Array, sig: SignatureField, report: SignatureReport):
    (CmsVerifyResult & SignerEvidence) | undefined {
  const { byteRange, contents, cmsLength } = sig;
  if (!contents) return undefined;
  if (sig.subFilter === 'adbe.x509.rsa_sha1') return verifyLegacyX509(bytes, sig);
  const digest = (algorithm: string) => byteRange && signatureRevisionEnd(byteRange, bytes.length) !== undefined
    ? digestByteRange(bytes, byteRange, algorithm) : undefined;
  const cms = contents.subarray(0, cmsLength);
  if (sig.subFilter === 'adbe.pkcs7.sha1') {
    if (cmsLength === undefined || contents.subarray(cmsLength).some(byte => byte !== 0)) return undefined;
    return verifyLegacyCms(cms, digest('sha1'));
  }
  const parsed = parseSignedData(cms);
  report.digestAlgorithm = parsed.digestAlgorithm;
  // An incomplete detached field still supplies certificates for revocation,
  // but cannot receive a successful signature or certificate-path verdict.
  if (!byteRange) return {
    digestMatches: false, signatureValid: false,
    signerCertificate: parsed.signerCertificate, certificates: parsed.certificates, cmsRevocation: parsed.cmsRevocation,
  };
  report.commitmentType = parsed.commitmentType;
  report.signerLocation = parsed.signerLocation;
  if (parsed.timestampToken) {
    try { report.timestamp = verifyTimestampToken(parsed.timestampToken, parsed.signature); }
    catch (caught) { rethrowLimit(caught); /* malformed token: omit the timestamp verdict */ }
  }
  return { ...verifySignedData(parsed, digest(parsed.digestAlgorithm)), certificates: parsed.certificates,
    cmsRevocation: parsed.cmsRevocation };
}

/** Verify a field's byte-range integrity and signature using its subfilter.
 * Return the matched signer and certificate pool for revocation checks.
 * {@link Document.VerifySignatures} evaluates DocMDP across the document. */
export function verifySignature(
  bytes: Uint8Array, sig: SignatureField, chain: ChainCheckOptions = {}, limits?: LoadLimits,
): { report: SignatureReport; evidence: SignerEvidence } {
  const base: SignatureReport = {
    name: sig.name,
    subFilter: sig.subFilter,
    integrity: 'tampered',
    signature: 'invalid',
    coversWholeFile: sig.coversWholeFile,
    modifications: [],
    structureFindings: [],
    chain: 'unchecked',
    revocation: 'unchecked',
    docMDP: 'n/a',
    fieldMDP: 'n/a',
  };
  if (isLegacyAdobeSignature(sig.subFilter)) base.digestAlgorithm = 'sha1';
  let evidence: SignerEvidence = { certificates: [] };
  try {
    const result = verifyContents(bytes, sig, base);
    if (result) {
      evidence = result;
      if (result.cmsRevocation?.length) base.cmsRevocation = result.cmsRevocation;
      base.integrity = result.digestMatches ? 'valid' : 'tampered';
      base.signature = result.signatureValid ? 'valid' : 'invalid';
    }
    const signer = evidence.signerCertificate;
    if (signer && (sig.byteRange || isLegacyAdobeSignature(sig.subFilter))) {
      base.signerCert = certInfo(signer);
      if (chain.trustAnchors?.length || chain.hostRoots) {
        const at = base.timestamp?.valid ? base.timestamp.time : chain.at;
        const pool = [...evidence.certificates, ...(chain.extraCerts ?? [])];
        base.chain = 'untrusted';
        for (const [source, trustAnchors] of [['configured', chain.trustAnchors], ['host', chain.hostRoots]] as const) {
          if (!trustAnchors) continue;
          const result = verifyCertChain(signer, pool, { trustAnchors, at });
          if (!base.certificatePath || result.status === 'trusted')
            base.certificatePath = result.path.map(cert => new Uint8Array(cert));
          if (result.status === 'trusted') {
            base.chain = 'trusted';
            base.trustSource = source;
            break;
          }
        }
      }
    }
  } catch (caught) { rethrowLimit(caught);
    // Keep the independent verdicts established before the malformed evidence.
  }

  const signedEnd = signatureRevisionEnd(sig.byteRange, bytes.length);
  if (signedEnd !== undefined && signedEnd < bytes.length)
    base.modifications = revisionChanges(bytes, signedEnd, limits);
  return { report: base, evidence };
}

/** Evidence for one standalone document timestamp. An earlier token can
 *  remain valid after another revision. Check coversWholeFile, modifications
 *  and structureFindings separately. The certificate summary alone does
 *  not establish trust in the timestamp authority. */
export interface DocumentTimestampReport {
  /** Timestamp field name (`/T`). */
  name: string;
  /** RFC 3161 verdict: `time`, `imprintMatches`, `tokenSignatureValid`, `valid`. */
  timestamp: TimestampInfo;
  /** Whether the `/ByteRange` spans the whole file (no later revision). */
  coversWholeFile: boolean;
  /** Objects added/modified in revisions appended after this timestamp. */
  modifications: Change[];
  /** Structural findings for this timestamp and its claimed coverage. */
  structureFindings: SignatureStructureFinding[];
  /** The TSA's certificate summary, when the token could be parsed. */
  signerCert?: CertInfo;
}

/** Verify one signed `/DocTimeStamp` field against the full file `bytes`:
 *  recompute the `/ByteRange` content, check the token's message-imprint binding
 *  and the TSA's CMS signature, and diff what changed after the timestamp.
 *  Assumes `sig.isDocTimeStamp` and that `byteRange`/`contents` are present. */
export function verifyDocumentTimestamp(bytes: Uint8Array, sig: SignatureField, limits?: LoadLimits): DocumentTimestampReport {
  const failed: TimestampInfo = {
    time: new Date(0), imprintMatches: false, tokenSignatureValid: false,
    valid: false, policy: '', serialNumber: '',
  };
  const report: DocumentTimestampReport = {
    name: sig.name, timestamp: failed, coversWholeFile: sig.coversWholeFile,
    modifications: [], structureFindings: [],
  };
  if (!sig.byteRange || !sig.contents) return report;
  const signedEnd = signatureRevisionEnd(sig.byteRange, bytes.length);

  const token = sig.cmsLength !== undefined ? sig.contents.subarray(0, sig.cmsLength) : sig.contents;
  try {
    const signedBytes = signedEnd === undefined ? undefined : byteRangeContent(bytes, sig.byteRange);
    report.timestamp = verifyTimestampToken(token, signedBytes);
  } catch (caught) { rethrowLimit(caught);
    // malformed token: keep the failed verdict
  }
  try {
    const signer = parseSignedData(token).signerCertificate;
    if (signer) report.signerCert = certInfo(signer);
  } catch (caught) { rethrowLimit(caught);
    // no signer cert available
  }

  if (signedEnd !== undefined && signedEnd < bytes.length)
    report.modifications = revisionChanges(bytes, signedEnd, limits);
  return report;
}

/** Objects whose newest definition lies beyond `signedEnd` — i.e. written in a
 *  revision appended after the signature — tagged `added` or `modified`. */
function revisionChanges(bytes: Uint8Array, signedEnd: number, limits: LoadLimits | undefined): Change[] {
  let full: ReturnType<typeof readXref>['entries'];
  try {
    full = readXref(bytes, limits).entries;
  } catch (caught) { rethrowLimit(caught);
    return [];
  }
  let revivable: typeof full;
  try {
    revivable = readXref(bytes.subarray(0, signedEnd), limits).entries;
  } catch (caught) { rethrowLimit(caught);
    return [];
  }
  const changes: Change[] = [];
  for (const [num, entry] of full) {
    if (entry.type !== 'offset') continue;
    if (entry.offset >= signedEnd)
      changes.push({ object: num, change: revivable.has(num) ? 'modified' : 'added' });
  }
  changes.sort((a, b) => a.object - b.object);
  return changes;
}

/** Capture method and coverage before consulting any caller-supplied providers. */
export function resolveRevocationPolicy(policy?: RevocationPolicy): Required<RevocationPolicy> | undefined {
  if (policy === undefined) return undefined;
  const { coverage, method = 'either' } = policy;
  if (coverage !== 'signer' && coverage !== 'complete') throw new TypeError('Invalid revocation policy coverage');
  if (method !== 'either' && method !== 'ocsp' && method !== 'crl') throw new TypeError('Invalid revocation policy method');
  return { coverage, method };
}

/** Apply only after signer discovery has finalized the pair results. */
export function evaluateRevocationPolicy(
  report: SignatureReport, policy: Required<RevocationPolicy>,
): RevocationPolicyResult {
  let status = report.revocation;
  if (policy.coverage === 'complete') {
    const checks = report.revocationChecks ?? [];
    if (status === 'revoked' || checks.some(c => c.status === 'revoked')) status = 'revoked';
    else if (report.chain !== 'trusted' || !checks.length || checks.length + 1 !== report.certificatePath?.length) {
      // Neither a partial path nor a directly trusted signer proves coverage.
      if (status === 'good') status = 'unknown';
    } else if (checks.some(c => c.status === 'unknown')) status = 'unknown';
    else if (checks.some(c => c.status === 'unchecked')) status = 'unchecked';
    else status = checks.every(c => c.issuer && c.status === 'good') ? 'good' : 'unknown';
  }
  return { ...policy, status, satisfied: status === 'good' };
}

type RevocationInput = RevocationMaterial & { source: RevocationEvidence['source'] };

async function checkPair(
  check: CertificateRevocation, opts: VerifyOptions, supplied: RevocationMaterial, source: 'offline' | 'dss',
  at: Date | undefined, methods: readonly RevocationEvidence['method'][],
  merged?: readonly RevocationInput[],
): Promise<void> {
  const { certificate, issuer } = check;
  const material: RevocationMaterial = merged ? {} : { ...supplied };
  // Merged mode includes all configured callbacks. Otherwise fetch only missing inputs.
  // Never hand a callback the retained path bytes.
  if (issuer) for (const method of methods) {
    if (material[method]) continue;
    const fetch = method === 'ocsp' ? opts.getOCSP : opts.getCRL;
    if (fetch) material[method] = await fetch.call(opts, new Uint8Array(certificate), new Uint8Array(issuer));
  }
  if (!at) check.at = new Date();
  for (const method of methods) {
    if (merged) {
      for (const input of merged) {
        const bytes = input[method];
        if (bytes) mergeRevocationProof(check, method, input.source, bytes);
      }
      const fetched = material[method];
      if (fetched) mergeRevocationProof(check, method, 'callback', fetched);
      continue;
    }
    if (!material[method]) continue;
    const status = issuer ? checkRevocation(certificate, issuer, { [method]: material[method] }, check.at).status : 'unknown';
    check.evidence.push({ method, source: supplied[method] ? source : 'callback', status });
    check.status = status;
    if (status === 'good' || status === 'revoked') break;
  }
}

/** Retain the selected path even without evidence. The signer verdict is
 *  independent of intermediates and still applies to a directly trusted signer. */
export async function checkSignatureRevocation(
  report: SignatureReport, evidence: SignerEvidence, opts: VerifyOptions, extraCerts: readonly Uint8Array[],
  at: Date | undefined, source: 'offline' | 'dss', methods: readonly RevocationEvidence['method'][],
  dss?: readonly RevocationMaterial[],
): Promise<CertificateRevocation | undefined> {
  const signer = evidence.signerCertificate;
  if (!signer) return undefined;
  const path = report.certificatePath ?? [new Uint8Array(signer)];
  const checks = path.map((certificate, i): CertificateRevocation => {
    const issuer = path[i + 1];
    // Path validation permits explicitly trusted anchors that are ineligible
    // for revocation requests. Never substitute another issuer or self here.
    const matched = issuer && matchRevocationIssuer(certificate, [issuer]) === issuer;
    return { certificate, issuer: matched ? issuer : undefined, at: at ? new Date(at) : new Date(),
      status: 'unchecked', evidence: [] };
  });
  const leaf = checks[0];
  report.revocationChecks = report.chain === 'trusted' ? checks.slice(0, -1) : checks;
  if (path.length === 1) {
    const issuer = matchRevocationIssuer(signer, [...evidence.certificates, ...extraCerts, ...(opts.trustAnchors ?? [])]);
    if (issuer) leaf.issuer = new Uint8Array(issuer);
  }
  const checkIntermediates = report.chain === 'trusted' && opts.checkIntermediates === true;
  const supplied = opts.offline?.get(report.name);
  const merged: RevocationInput[] | undefined = dss && [
    { ...supplied, source: 'offline' },
    ...dss.map(input => ({ ...input, source: 'dss' as const })),
    ...(evidence.cmsRevocation ?? []),
  ];
  await checkPair(leaf, opts, supplied ?? {}, source, at, methods, merged);
  report.revocation = leaf.status;
  if (checkIntermediates) {
    for (const check of report.revocationChecks.slice(1)) await checkPair(check, opts, {}, source, at, methods, merged);
  }
  return leaf;
}

function certInfo(der: Uint8Array): CertInfo {
  const c = new X509Certificate(Buffer.from(der));
  return {
    subject: c.subject,
    issuer: c.issuer,
    serialNumber: c.serialNumber,
    notBefore: new Date(c.validFrom),
    notAfter: new Date(c.validTo),
  };
}
