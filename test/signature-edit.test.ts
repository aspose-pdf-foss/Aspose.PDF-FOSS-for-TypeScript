import { describe, expect, it } from 'vitest';
import { Document, UnsupportedFeatureError, type FieldLock, type SignatureEditOptions, type SignatureReport } from '../src/index.js';
import { buildTimeStampToken } from '../src/rfc3161.js';
import { isArray, name, type PdfDict } from '../src/types.js';
import { buildClassicPdf } from './helpers/build-pdf.js';
import { buildSigner } from './helpers/build-signer.js';

const signer = buildSigner({ type: 'ec' });
const rect: [number, number, number, number] = [20, 40, 200, 80];
const edit: SignatureEditOptions = { fieldName: 'Order.Approval', keepField: true };

// Each independent verification samples the current time for revocation.
function impact(reports: SignatureReport[]) {
  return reports.map(({ revocationChecks, ...rest }) => ({
    ...rest, revocationChecks: revocationChecks?.map(({ at, ...check }) => check),
  }));
}

async function two(lock?: FieldLock, certify = false) {
  const form = Document.Open(buildClassicPdf(1));
  form.Form.AddSignatureField({ page: 1, name: edit.fieldName, rect });
  form.Form.AddSignatureField({ page: 1, name: 'Review', rect: [20, 100, 200, 140], lock });
  const first = Document.Open(form.Save());
  const options = { fieldName: edit.fieldName, appearance: { page: 0, rect, text: 'Old approval' } };
  if (certify) await first.Certify(signer, { ...options, permissions: 'form-fill' });
  else await first.Sign(signer, options);
  const second = Document.Open(first.Save());
  await second.Sign(signer, { fieldName: 'Review' });
  return second.Save();
}

describe('Signature edit preview and current-state clearing (lpfg.5)', () => {
  it('previews the actual incremental result, preserves the other signature and reuses the visible field', async () => {
    const bytes = await two();
    const doc = Document.Open(bytes);
    const count = doc.Revisions.length;
    const widget = doc.Form.Get(edit.fieldName)!.Widgets[0];
    expect(widget.has('AP')).toBe(true);
    const plan = await doc.PreviewSignatureEdit(edit);
    expect(plan).toMatchObject({ ...edit, allowed: true, historyRetained: true,
      invalidatedSignatures: [], signedRevision: count - 2 });
    expect(plan.revisions).toEqual(doc.Revisions);
    expect(plan.before.map(s => s.name)).toEqual([edit.fieldName, 'Review']);
    expect(plan.before[1].coversWholeFile).toBe(true);
    expect(plan.after).toMatchObject([{ name: 'Review', signature: 'valid', integrity: 'valid', coversWholeFile: false }]);
    expect(doc.Save()).toEqual(bytes);
    expect(widget.has('AP')).toBe(true);
    const result = await doc.ClearSignature(edit);
    expect(impact(result.after!)).toEqual(impact(plan.after!));
    expect(doc.Signatures[0].isSigned).toBe(false);
    const output = doc.Save();
    expect(output.length).toBeGreaterThan(bytes.length);
    expect(Buffer.from(output.subarray(0, bytes.length)).equals(bytes)).toBe(true);
    const reopened = Document.Open(output);
    expect(reopened.Revisions).toHaveLength(count + 1);
    const field = reopened.Form.Get(edit.fieldName)!;
    expect(field.Dict.has('V')).toBe(false);
    expect(field.Widgets[0].has('AP')).toBe(false);
    expect(field.Widgets[0].get('Rect')).toEqual(rect);
    expect(impact(await reopened.VerifySignatures())).toEqual(impact(plan.after!));
    expect(Document.Open(output.subarray(0, bytes.length)).Signatures[0].isSigned).toBe(true);
    await reopened.Sign(signer, { fieldName: edit.fieldName, appearance: { page: 0, rect, text: 'New approval' } });
    const again = Document.Open(reopened.Save());
    expect(again.Signatures.map(s => s.name)).toEqual([edit.fieldName, 'Review']);
    expect((await again.VerifySignatures()).every(s => s.signature === 'valid' && s.integrity === 'valid')).toBe(true);
  });

  it('removes only the requested field and widget when retention is explicitly disabled', async () => {
    const doc = Document.Open(await two());
    const count = doc.Pages[0].Annotations.length;
    await doc.ClearSignature({ ...edit, keepField: false });
    const current = Document.Open(doc.Save({ incremental: true }));
    expect(current.Form.Get(edit.fieldName)).toBeUndefined();
    expect(current.Pages[0].Annotations).toHaveLength(count - 1);
    expect(await current.VerifySignatures()).toMatchObject([{ name: 'Review', integrity: 'valid', signature: 'valid' }]);
  });

  it.each([
    ['certification', undefined, true, /DocMDP/],
    ['ancestor lock', { action: 'include', fields: ['Order'] }, false, /lock/i],
    ['document lock', { action: 'include', fields: ['Other'], permissions: 'no-changes' }, false, /lock/i],
  ] as const)('refuses %s without modifying bytes or handles', async (_, lock, certify, reason) => {
    const bytes = await two(lock as FieldLock | undefined, certify);
    const doc = Document.Open(bytes);
    const field = doc.Form.Get(edit.fieldName)!;
    const value = field.Dict.get('V');
    const preview = await doc.PreviewSignatureEdit(edit);
    expect(preview.allowed).toBe(false);
    expect(preview.reason).toMatch(reason);
    await expect(doc.ClearSignature(edit)).rejects.toThrow(UnsupportedFeatureError);
    expect(field.Dict.get('V')).toBe(value);
    expect(doc.Save()).toEqual(bytes);
  });

  it('allows an unrelated lock and checks again after preview', async () => {
    const doc = Document.Open(await two({ action: 'exclude', fields: ['Order'] }));
    expect((await doc.PreviewSignatureEdit(edit)).allowed).toBe(true);
    doc.Form.Get(edit.fieldName)!.Dict.set('Ff', 1);
    await expect(doc.ClearSignature(edit)).rejects.toThrow(/unsaved|read.only/i);
    expect(doc.Signatures[0].isSigned).toBe(true);
  });

  it('refuses to remove an approval carrying its own active lock', async () => {
    const bytes = await two({ action: 'include', fields: ['Order'] });
    const doc = Document.Open(bytes);
    await expect(doc.ClearSignature({ fieldName: 'Review', keepField: false })).rejects.toThrow(/lock/i);
    expect(doc.Save()).toEqual(bytes);
  });

  it('refuses edits made while verification is pending, including untracked dictionary writes', async () => {
    const doc = Document.Open(await two());
    const pending = doc.ClearSignature(edit);
    doc.Form.Get('Review')!.Dict.set('Ff', 1);
    await expect(pending).rejects.toThrow(UnsupportedFeatureError);
    expect(doc.Signatures.every(s => s.isSigned)).toBe(true);
    expect(doc.Form.Get('Review')!.ReadOnly).toBe(true);
  });

  it('preserves encryption and a later timestamp without accepting that timestamp as an edit target', async () => {
    const encrypted = Document.Open(buildClassicPdf(1)).Save({ encrypt: { userPassword: 'test' } });
    const open = (bytes: Uint8Array) => Document.Open(bytes, { password: 'test' });
    const approval = open(encrypted);
    await approval.Sign(signer, { fieldName: 'Single' });
    const stamped = open(approval.Save());
    await stamped.AddDocumentTimestamp(req => buildTimeStampToken(req, signer));
    const bytes = stamped.Save();
    const doc = open(bytes);
    const timestamp = doc.DocumentTimestamps[0].name;
    await expect(doc.ClearSignature({ fieldName: timestamp, keepField: false })).rejects.toThrow(/timestamp/i);
    expect(doc.Save()).toEqual(bytes);
    const report = await doc.ClearSignature({ fieldName: 'Single', keepField: true });
    expect(report.timestampsBefore).toMatchObject([{ timestamp: { valid: true }, coversWholeFile: true }]);
    expect(report.timestampsAfter).toMatchObject([{ timestamp: { valid: true }, coversWholeFile: false }]);
    const out = doc.Save();
    expect(Buffer.from(out.subarray(0, bytes.length)).equals(bytes)).toBe(true);
    expect(open(out).Signatures[0].isSigned).toBe(false);
    expect((await open(out).VerifyDocumentTimestamps())[0].timestamp.valid).toBe(true);
  });

  it('requires explicit retention and refuses missing, unsigned and non-signature targets', async () => {
    const doc = Document.Open(await two());
    await expect(doc.ClearSignature({ fieldName: 'Review' } as SignatureEditOptions)).rejects.toThrow(TypeError);
    expect((await doc.PreviewSignatureEdit({ ...edit, fieldName: 'Approval' })).allowed).toBe(false);
    const form = Document.Open(buildClassicPdf(1));
    form.Form.AddTextField({ name: 'Text', page: 1, rect });
    form.Form.AddSignatureField({ name: 'Blank', page: 1, rect });
    const opened = Document.Open(form.Save());
    for (const fieldName of ['Blank', 'Text']) {
      await expect(opened.ClearSignature({ fieldName, keepField: true })).rejects.toThrow(UnsupportedFeatureError);
    }
  });

  it('clears only the selected merged field and strips all appearance states and stale defaults', async () => {
    const doc = Document.Open(buildClassicPdf(1));
    await doc.Sign(signer, { fieldName: 'Single', appearance: { page: 0, rect, text: 'Signed' } });
    const decorated = Document.Open(doc.Save());
    const dict = decorated.Form.Get('Single')!.Dict;
    dict.set('DV', dict.get('V')!);
    dict.set('AS', { kind: 'name', name: 'On' });
    const opened = Document.Open(decorated.Save());
    await opened.ClearSignature({ fieldName: 'Single', keepField: true });
    const field = Document.Open(opened.Save()).Form.Get('Single')!;
    for (const key of ['V', 'DV', 'AP', 'AS']) expect(field.Dict.has(key)).toBe(false);
    expect(field.Dict.get('Rect')).toEqual(rect);
  });

  it('clears a separate widget without losing its page, rectangle or parent', async () => {
    const form = Document.Open(buildClassicPdf(1));
    const field = form.Form.AddSignatureField({ name: 'Split', page: 1, rect });
    const annots = form.resolve(form.Pages[0].Dict.get('Annots'));
    if (!isArray(annots)) throw new Error('Missing fixture widget');
    const widget: PdfDict = new Map([['Parent', annots[0]]]);
    for (const key of ['Type', 'Subtype', 'Rect', 'P', 'F', 'AP', 'MK']) {
      if (field.Dict.has(key)) widget.set(key, field.Dict.get(key)!);
      field.Dict.delete(key);
    }
    widget.set('AS', name('Old'));
    const ref = form.allocObject(widget);
    field.Dict.set('Kids', [ref]);
    annots[0] = ref;
    const prepared = Document.Open(form.Save());
    await prepared.Sign(signer, { fieldName: 'Split', appearance: { page: 0, rect } });
    const doc = Document.Open(prepared.Save());
    expect(doc.Form.Get('Split')!.Widgets[0].has('AP')).toBe(true);
    await doc.ClearSignature({ fieldName: 'Split', keepField: true });
    const saved = Document.Open(doc.Save());
    const blank = saved.Form.Get('Split')!;
    const [child] = blank.Widgets;
    expect(saved.resolve(child.get('Parent'))).toBe(blank.Dict);
    expect(child.get('Rect')).toEqual(rect);
    expect(child.has('AP') || child.has('AS') || blank.Dict.has('V')).toBe(false);
    expect(saved.Pages[0].Annotations[0].Dict).toBe(child);
  });

  it.each(['duplicate', 'read-only', 'shared'] as const)('rejects a %s target on reopened bytes', async mode => {
    const source = Document.Open(await two());
    const field = source.Form.Get(edit.fieldName)!;
    const other = source.Form.Get('Review')!;
    if (mode === 'read-only') field.ReadOnly = true;
    if (mode === 'duplicate') other.Dict.set('T', { kind: 'string', bytes: new TextEncoder().encode(edit.fieldName) });
    if (mode === 'shared') other.Dict.set('V', field.Dict.get('V')!);
    const bytes = source.Save();
    const doc = Document.Open(bytes);
    expect((await doc.PreviewSignatureEdit(edit)).allowed).toBe(false);
    await expect(doc.ClearSignature(edit)).rejects.toThrow(UnsupportedFeatureError);
    expect(doc.Save()).toEqual(bytes);
  });
});
