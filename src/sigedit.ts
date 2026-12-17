import type { Document } from './document.js';
import type { Field } from './formfield.js';
import type { PdfRevision } from './xref.js';
import type { SignatureReport, DocumentTimestampReport } from './sigverify.js';
import { signatureRevisionEnd } from './signature.js';
import { findSignedRevision } from './shadowanalysis.js';
import { isLocked, readFieldLock } from './siglock.js';
import { isArray, isDict, isName, type PdfObject } from './types.js';
import { UnsupportedFeatureError } from './errors.js';
import { applyUsageRights, planUsageRights, type UsageRight } from './usagerights.js';

/** Select a signed approval by its exact full field name. */
export interface SignatureEditOptions {
  /** Exact full field name, including any parent names. */
  fieldName: string;
  /** Keep a blank field and its widget, or remove the whole field and its widgets. */
  keepField: boolean;
}

/** Projected effects from default verification on a private copy.
 *  Reopen saved output to apply caller-specific trust and revocation options. */
interface SignatureImpact {
  /** Whether the edit passed preflight. Check any separate approval requirement. */
  allowed: boolean;
  /** Explanation when preflight refused the edit. */
  reason?: string;
  /** Original revision boundaries, oldest first. */
  revisions: PdfRevision[];
  /** Signatures examined before simulation. Empty if no checks ran. */
  before: SignatureReport[];
  /** Reports from reopening the simulated update, absent on early refusal. */
  after?: SignatureReport[];
  /** Document timestamps examined before simulation. */
  timestampsBefore: DocumentTimestampReport[];
  /** Document timestamps after simulation, absent on early refusal. */
  timestampsAfter?: DocumentTimestampReport[];
  /** Lost or invalidated signatures and timestamps, excluding an approval
   *  selected for clearing. A change in whole-file coverage alone is allowed. */
  invalidatedSignatures: string[];
}

/** Preview or result of clearing one approval in the current revision. */
export interface SignatureEditReport extends SignatureEditOptions, SignatureImpact {
  /** Zero-based index of the revision signed by the selected field, when known. */
  signedRevision?: number;
  /** The original signed bytes remain recoverable in the incremental output. */
  historyRetained: true;
}

/** Result of previewing or applying a selective permissions edit. */
export interface UsageRightsReport extends SignatureImpact {
  /** Present entries in removal order, without the leading slash. */
  keys: UsageRight[];
  /** True only when this call changed the catalog. */
  removed: boolean;
  /** When true, application requires `allowSignedChanges: true`.
   *  Consent cannot override a refusal. */
  requiresApproval: boolean;
}

/** Check the lock as written, including every transform and the field's own
 * /Lock. A later replacement of an indirect parameter cannot lift a lock. */
function lockReason(doc: Document, field: Field, target?: string): string | undefined {
  const resolve = (o: PdfObject | undefined) => doc.resolve(o);
  const value = field.signatureValue();
  if (!isDict(value)) return 'Cannot resolve the signed value';
  const locks = [];
  if (field.Dict.has('Lock')) locks.push(field.Dict.get('Lock'));
  if (value.has('Reference')) {
    const refs = resolve(value.get('Reference'));
    if (!isArray(refs)) return 'Malformed signature references';
    for (const raw of refs) {
      const ref = resolve(raw);
      if (!isDict(ref)) return 'Malformed signature reference';
      const method = resolve(ref.get('TransformMethod'));
      if (!isName(method)) return 'Malformed signature transform';
      if (method.name === 'DocMDP') return 'DocMDP certification prevents signature edits';
      if (method.name === 'FieldMDP') locks.push(ref.get('TransformParams'));
    }
  }
  for (const raw of locks) {
    const dict = resolve(raw);
    const lock = readFieldLock(resolve, raw);
    if (!isDict(dict) || !lock) return 'Cannot interpret the signature lock';
    if (dict.has('P')) return `Document lock on '${field.FullName}' prevents signature edits`;
    if (target === undefined) continue; // A catalog edit leaves all fields intact.
    if (isLocked(lock, target)) return `Field '${target}' is locked by '${field.FullName}'`;
    if (field.FullName === target) return 'Clearing this signature would release its field lock';
  }
  return undefined;
}

/** Mutate only after the same operation has passed on an isolated copy. */
export function detachSignature(doc: Document, options: SignatureEditOptions): void {
  const form = doc.Form;
  const field = form.Get(options.fieldName)!;
  if (!options.keepField) {
    if (!form.RemoveField(field)) throw new UnsupportedFeatureError('Cannot detach the signature field');
    return;
  }
  for (const dict of new Set([field.Dict, ...field.Widgets])) {
    for (const key of ['V', 'DV', 'AP', 'AS']) dict.delete(key);
  }
  doc.markModified();
}

function checkTarget(draft: Document, report: SignatureEditReport): void {
  const { fieldName, keepField } = report;
  const refuse = (reason: string) => { report.reason = reason; };
  const fields = draft.Form.Fields;
  const matches = fields.filter(f => f.FullName === fieldName);
  if (matches.length !== 1 || matches[0].Type !== 'signature') return refuse('Expected one signature field with this full name');
  const field = matches[0];
  if (field.ReadOnly) return refuse('Cannot clear a read-only signature field');
  const selected = draft.Signatures.find(s => s.name === fieldName);
  if (!selected?.isSigned) return refuse('Expected a signed approval field, excluding document timestamps');
  if (!field.Dict.has('V')) return refuse('Cannot detach an inherited signature value');
  const widgets = field.Widgets;
  if (keepField && (widgets.length !== 1 || draft.annotationPageIndex(widgets[0]) === undefined))
    return refuse('A reusable signature field needs exactly one widget on a page');
  if (fields.some(f => f !== field && (f.signatureValue() === selected.valueDict || f.Widgets.some(w => widgets.includes(w)))))
    return refuse('Cannot edit a shared signature value or widget');
}

/** Operate on a fresh view of the exact source bytes. Never edit a value
 * dictionary, appearance stream or other object that might be shared. */
export async function previewSignatureEdit(
  draft: Document, bytes: Uint8Array, report: SignatureEditReport | UsageRightsReport,
  reopen: (data: Uint8Array) => Document | Promise<Document>,
): Promise<void> {
  const refuse = (reason: string) => { report.reason = reason; };
  const target = 'fieldName' in report ? report : undefined;
  if (target) checkTarget(draft, target);
  if (report.reason) return;
  const fields = draft.Form.Fields;
  report.before = await draft.VerifySignatures();
  report.timestampsBefore = await draft.VerifyDocumentTimestamps();
  const permissions = draft.resolve(draft.catalog().get('Perms'));
  if (isDict(permissions) && permissions.has('DocMDP')) return refuse('DocMDP certification prevents signature edits');
  const signatures = draft.Signatures;
  for (const sig of report.before) {
    const current = fields.filter(f => f.FullName === sig.name);
    if (current.length !== 1 || sig.structureFindings.length)
      return refuse('Cannot establish the signed revision and its locks');
    const end = signatureRevisionEnd(signatures.find(s => s.name === sig.name)?.byteRange, bytes.length);
    const revision = end === undefined ? undefined : findSignedRevision(draft.Revisions, bytes, end);
    if (!revision || end === undefined) return refuse('Cannot identify the signed revision');
    if (target && sig.name === target.fieldName) target.signedRevision = draft.Revisions.indexOf(revision);
    const prior = end === bytes.length ? draft : await reopen(bytes.subarray(0, end));
    for (const doc of new Set([prior, draft])) {
      if (doc !== draft) {
        const perms = doc.resolve(doc.catalog().get('Perms'));
        if (isDict(perms) && perms.has('DocMDP')) return refuse('DocMDP certification prevents signature edits');
      }
      const signed = doc.Form.Get(sig.name);
      if (!signed || signed.Type !== 'signature') return refuse('Cannot establish the original signature field');
      const reason = lockReason(doc, signed, target?.fieldName);
      if (reason) return refuse(reason);
    }
  }
  if (target) {
    if (target.signedRevision === undefined) return refuse('Cannot identify the selected signature revision');
    detachSignature(draft, target);
  } else applyUsageRights(draft);
  const output = await draft.SaveAsync({ incremental: true });
  const saved = await reopen(output);
  if (target) {
    const retained = saved.Form.Get(target.fieldName);
    if (target.keepField ? !retained || retained.signatureValue() != null : retained !== undefined)
      return refuse('The requested field state could not be preserved');
  } else if (planUsageRights(saved).keys.length) return refuse('Usage rights would remain after saving');
  const after = report.after = await saved.VerifySignatures();
  const stamps = report.timestampsAfter = await saved.VerifyDocumentTimestamps();
  for (const old of report.before) {
    if (old.name === target?.fieldName) continue;
    const next = after.find(s => s.name === old.name);
    if (!next || (old.integrity === 'valid' && next.integrity !== 'valid')
      || (old.signature === 'valid' && next.signature !== 'valid')
      || (old.fieldMDP !== 'violated' && next.fieldMDP === 'violated')
      || (old.docMDP !== 'violated' && next.docMDP === 'violated')
      || next.structureFindings.length) report.invalidatedSignatures.push(old.name);
  }
  for (const old of report.timestampsBefore) {
    const next = stamps.find(t => t.name === old.name);
    if (!next || (old.timestamp.valid && !next.timestamp.valid)) report.invalidatedSignatures.push(old.name);
  }
  if (report.invalidatedSignatures.length) return refuse('The edit would invalidate another signature or timestamp');
  report.allowed = true;
}
