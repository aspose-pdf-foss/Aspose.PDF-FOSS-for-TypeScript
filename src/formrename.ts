import type { Document } from './document.js';
import { type Field, recordFieldName } from './formfield.js';
import { nameParts, resolvePath } from './formcreate.js';
import { locateField } from './formremove.js';
import { rebindFieldScript } from './formcopyactions.js';
import { inherited as inheritedKeys } from './formcopy.js';
import { parseStandaloneAction } from './actions.js';
import { visitDestinations } from './resizepages.js';
import { nameTreeEntries } from './nametree.js';
import { decodePdfText, encodePdfText } from './metadata.js';
import { UnsupportedFeatureError } from './errors.js';
import { isArray, isDict, isName, isString, type PdfDict, type PdfObject } from './types.js';

const text = (value: string): PdfObject => ({ kind: 'string', bytes: encodePdfText(value) });

/** Plan replacements on their owners. Arrays and strings may be shared
 *  with unrelated values. Object references already point to the right field. */
function references(doc: Document, fields: Field[], oldName: string, newName: string) {
  const writes: (() => void)[] = [];
  let opaqueScripts = 0;
  function replace(entry: PdfObject): PdfObject {
    const value = doc.resolve(entry);
    return isString(value) && decodePdfText(value.bytes) === oldName ? text(newName) : entry;
  }
  function change(owner: PdfDict, key: string): void {
    const raw = owner.get(key);
    if (!raw) return;
    const value = doc.resolve(raw);
    if (isArray(value)) {
      const updated = value.map(replace);
      if (updated.some((v, i) => v !== value[i])) writes.push(() => owner.set(key, updated));
    } else {
      const updated = replace(raw);
      if (updated !== raw) writes.push(() => owner.set(key, updated));
    }
  }

  for (const field of fields) {
    if (field.Dict.has('PMD')) change(field.Dict, 'JSONBarcode');
    if (field.Type === 'signature' && !field.signatureValue()) {
      const lock = doc.resolve(field.Dict.get('Lock'));
      if (isDict(lock)) change(lock, 'Fields');
    }
  }
  const names = doc.resolve(doc.catalog().get('Names'));
  const scripts: PdfObject[] = [];
  if (isDict(names)) {
    for (const [, action] of nameTreeEntries(doc, names.get('JavaScript'))) scripts.push(action);
  }
  visitDestinations(doc, doc.Pages, undefined, action => {
    const kind = doc.resolve(action.get('S'));
    if (!isName(kind)) return;
    if (kind.name === 'ResetForm' || kind.name === 'SubmitForm') change(action, 'Fields');
    if (kind.name === 'Hide') change(action, 'T');
    if (kind.name !== 'JavaScript') return;
    const parsed = parseStandaloneAction(doc, action);
    const script = parsed?.type === 'javascript' ? parsed.script : undefined;
    const rebound = script === undefined ? undefined
      : rebindFieldScript(script, n => [n === oldName ? newName : n]);
    if (rebound === undefined) opaqueScripts++;
    else if (rebound !== script) {
      const value = text(rebound);
      writes.push(() => action.set('JS', value));
    }
  }, scripts);
  return { writes, opaqueScripts };
}

export function checkedFieldName(full: string): string[] {
  const parts = nameParts(full);
  if (parts.some(p => /[\x00-\x1f]/.test(p) || decodePdfText(encodePdfText(p)) !== p))
    throw new TypeError('field name must contain valid text without control characters');
  return parts;
}

/** Catch flattened names containing literal dots as well as tree paths. */
export function checkFieldCollision(fields: Field[], full: string): void {
  if (fields.some(f => f.FullName === full || f.FullName.startsWith(full + '.') ||
    full.startsWith(f.FullName + '.'))) throw new RangeError('field name conflicts with an existing field or group');
}

/** Rename a terminal in place. Its indirect object owns the widget links,
 *  calculation-order slot and any references from annotation actions. */
export function renameField(doc: Document, fields: Field[], target: Field | string, full: string): number {
  const parts = checkedFieldName(full);
  const field = fields.find(f => typeof target === 'string' ? f.FullName === target : f.Dict === target.Dict);
  if (!field) throw new RangeError('terminal field is not in this document');
  const old = field.FullName;
  if (!old || fields.some(f => f !== field && f.FullName === old))
    throw new RangeError('a unique source field name is required');
  if (old === full) return 0;
  if (field.Type === 'signature' && field.signatureValue())
    throw new UnsupportedFeatureError('cannot rename a signed signature field');
  checkFieldCollision(fields, full);

  const acro = doc.resolve(doc.catalog().get('AcroForm')) as PdfDict;
  const roots = doc.resolve(acro.get('Fields')) as PdfObject[];
  const path = locateField(doc, roots, field.Dict);
  if (!path) throw new RangeError('field is not in this document');
  const slot = path[path.length - 1];
  const entry = slot.container[slot.index];
  doc.loadLimits.enforce('maxNestingDepth', parts.length, 'form field tree');
  const ancestors: PdfDict[] = [];
  resolvePath(doc, acro, full, false, ancestors);
  const partial = parts[parts.length - 1];
  const encoded = text(partial);
  const inherited: PdfDict = new Map();
  for (const { node } of path.slice(0, -1)) {
    for (const key of inheritedKeys) {
      if (node.has(key) && !field.Dict.has(key)) inherited.set(key, node.get(key)!);
    }
  }

  // An absent entry can also be significant. Keep the old defaults when
  // the new group supplies a setting the field previously lacked.
  for (const group of ancestors) {
    for (const key of inheritedKeys) {
      if (!group.has(key) || field.Dict.has(key) || inherited.has(key)) continue;
      if (key === 'Ff' || key === 'MaxLen') inherited.set(key, 0);
      else if (key === 'Q') inherited.set(key, acro.get('Q') ?? 0);
      else if (key === 'DA') inherited.set(key, acro.get('DA') ?? text('/Helv 0 Tf 0 g'));
      else if (key === 'Opt') inherited.set(key, []);
      else if (key === 'V' && field.Type === 'text') inherited.set(key, text(''));
      else throw new UnsupportedFeatureError(`cannot preserve the field under a group with /${key}`);
    }
  }
  const { writes, opaqueScripts } = references(doc, fields, old, full);

  // Every operation which can reject the edit has completed. Create only
  // the missing suffix and prune the old branch up to its first live child.
  const dest = resolvePath(doc, acro, full, true);
  if (slot.container !== dest.container) {
    for (const [k, v] of inherited) field.Dict.set(k, v);
    dest.container.push(entry);
    for (let i = path.length - 1; i >= 0; i--) {
      const step = path[i];
      if (i !== path.length - 1) {
        const kids = doc.resolve(step.node.get('Kids'));
        if (!isArray(kids) || kids.length) break;
      }
      step.container.splice(step.index, 1);
    }
    if (dest.parent) field.Dict.set('Parent', dest.parent);
    else field.Dict.delete('Parent');
  }
  field.Dict.set('T', encoded);
  for (const write of writes) write();
  recordFieldName(field.Dict, partial, full);
  doc.markModified();
  return opaqueScripts;
}
