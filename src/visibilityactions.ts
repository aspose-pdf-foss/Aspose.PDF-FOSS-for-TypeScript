import { wrapAnnotation, type Annotation } from './annotation.js';
import { isAnnotationDict } from './annotlinks.js';
import type { Document } from './document.js';
import { decodePdfText, encodePdfText } from './metadata.js';
import type { Layer } from './ocg.js';
import { visitDestinations } from './resizepages.js';
import { isArray, isDict, isName, isRef, isString, name, sameRef, type PdfDict, type PdfObject, type PdfRef } from './types.js';

/** Ask the viewer to hide (default) or show (`hide: false`) the targets.
 *  Mix fully qualified field names with indirect annotations attached to
 *  pages of this document. Field names refer to their widgets. */
export type HideAction = { type: 'hide'; targets: (string | Annotation)[]; hide?: boolean };

/** Ask the viewer to apply operations in order. Each step needs at least
 *  one layer from this document. Layers are identified by reference, so
 *  two layers with the same display name can be controlled independently.
 *  Repeated operands survive a save. Reading the action leaves visibility
 *  unchanged. */
export type SetOCGStateAction = {
  type: 'setOCGState';
  state: { operation: 'on' | 'off' | 'toggle'; layers: Layer[] }[];
  /** Respect radio-button groups when applying the operations. Defaults to true. */
  preserveRB?: boolean;
};

function annotationReferences(doc: Document): Map<PdfDict, PdfRef> {
  const refs = new Map<PdfDict, PdfRef>();
  for (const page of doc.Pages) {
    const annots = doc.resolve(page.Dict.get('Annots'));
    if (!isArray(annots)) continue;
    for (const entry of annots) {
      if (!isRef(entry)) continue;
      const dict = doc.resolve(entry);
      if (isAnnotationDict(doc, dict)) refs.set(dict, entry);
    }
  }
  return refs;
}

export function encodeHide(doc: Document, action: HideAction): PdfDict {
  if (!Array.isArray(action.targets)) throw new TypeError('hide targets must be an array');
  if (action.hide !== undefined && typeof action.hide !== 'boolean') throw new TypeError('hide must be boolean');
  let refs: Map<PdfDict, PdfRef> | undefined;
  const targets: PdfObject[] = [];
  for (const target of action.targets) {
    if (typeof target === 'string') {
      targets.push({ kind: 'string', bytes: encodePdfText(target) });
    } else {
      refs ??= annotationReferences(doc);
      const ref = refs.get(target?.Dict);
      if (!ref) throw new TypeError('hide target must be an indirect annotation on a page of this document');
      targets.push(ref);
    }
  }
  const dict: PdfDict = new Map<string, PdfObject>([['S', name('Hide')], ['T', targets.length === 1 ? targets[0] : targets]]);
  if (action.hide === false) dict.set('H', false);
  return dict;
}

export function readHide(doc: Document, dict: PdfDict): HideAction | undefined {
  const hide = doc.resolve(dict.get('H')) ?? true;
  const raw = dict.get('T');
  const value = doc.resolve(raw);
  if (typeof hide !== 'boolean' || !raw) return undefined;
  const targets: HideAction['targets'] = [];
  let refs: Map<PdfDict, PdfRef> | undefined;
  for (const entry of isArray(value) ? value : [raw]) {
    const target = doc.resolve(entry);
    if (isString(target)) targets.push(decodePdfText(target.bytes));
    else if (isRef(entry) && isAnnotationDict(doc, target)) {
      refs ??= annotationReferences(doc);
      if (!sameRef(refs.get(target), entry)) return undefined;
      targets.push(wrapAnnotation(doc, target));
    } else return undefined;
  }
  return { type: 'hide', targets, hide };
}

const operations = { on: 'ON', off: 'OFF', toggle: 'Toggle' } as const;
const operationNames = new Map<string, keyof typeof operations>(
  (Object.keys(operations) as (keyof typeof operations)[]).map(op => [operations[op], op]),
);

export function encodeLayerAction(doc: Document, action: SetOCGStateAction): PdfDict {
  if (!Array.isArray(action.state)) throw new TypeError('action.state must be an array');
  if (action.preserveRB !== undefined && typeof action.preserveRB !== 'boolean')
    throw new TypeError('preserveRB must be boolean');
  const layers = new Map(doc.OptionalContent.Layers.map(layer => [layer.Dict, layer.Ref]));
  const state: PdfObject[] = [];
  for (const step of action.state) {
    if (!step || !Object.hasOwn(operations, step.operation) || !Array.isArray(step.layers) || !step.layers.length)
      throw new TypeError('each layer operation requires on, off or toggle and at least one layer');
    state.push(name(operations[step.operation]));
    for (const layer of step.layers) {
      const ref = layers.get(layer?.Dict);
      if (!ref) throw new TypeError('layer must belong to this document');
      state.push(ref);
    }
  }
  const dict = new Map<string, PdfObject>([['S', name('SetOCGState')], ['State', state]]);
  if (action.preserveRB === false) dict.set('PreserveRB', false);
  return dict;
}

export function readLayerAction(doc: Document, dict: PdfDict): SetOCGStateAction | undefined {
  const preserveRB = doc.resolve(dict.get('PreserveRB')) ?? true;
  const operands = doc.resolve(dict.get('State'));
  if (typeof preserveRB !== 'boolean' || !isArray(operands)) return undefined;
  const layers = new Map(doc.OptionalContent.Layers.map(layer => [layer.Ref.num, layer]));
  const state: SetOCGStateAction['state'] = [];
  let step: SetOCGStateAction['state'][number] | undefined;
  for (const operand of operands) {
    const value = doc.resolve(operand);
    if (isName(value)) {
      const operation = operationNames.get(value.name);
      if (!operation || step?.layers.length === 0) return undefined;
      step = { operation, layers: [] };
      state.push(step);
    } else {
      const layer = isRef(operand) && layers.get(operand.num);
      if (!step || !layer || !sameRef(operand, layer.Ref)) return undefined;
      const kind = doc.resolve(layer.Dict.get('Type'));
      if (!isName(kind) || kind.name !== 'OCG') return undefined;
      step.layers.push(layer);
    }
  }
  return step?.layers.length === 0 ? undefined : { type: 'setOCGState', state, preserveRB };
}

/** Keep surviving operands and /Next chains when an explicit target is deleted. */
export function unlinkVisibilityTargets(doc: Document, removed: ReadonlySet<PdfDict>, layer?: PdfRef): void {
  visitDestinations(doc, doc.Pages, undefined, action => {
    const kind = doc.resolve(action.get('S'));
    if (!isName(kind)) return;
    if (kind.name === 'Hide' && removed.size) {
      const raw = action.get('T');
      if (raw === undefined) return;
      const value = doc.resolve(raw);
      const targets = isArray(value) ? value : [raw];
      const kept = targets.filter(entry => {
        const target = doc.resolve(entry);
        return !isDict(target) || !removed.has(target);
      });
      if (kept.length !== targets.length) action.set('T', kept.length === 1 ? kept[0] : kept);
    } else if (kind.name === 'SetOCGState' && layer) {
      const state = doc.resolve(action.get('State'));
      if (!isArray(state) || !state.some(entry => sameRef(entry, layer))) return;
      const kept: PdfObject[] = [];
      // Remove the operator too if all of its operands were the deleted layer.
      for (let i = 0; i < state.length;) {
        const operator = state[i++];
        const op = doc.resolve(operator);
        if (!isName(op) || !operationNames.has(op.name)) return;
        const start = kept.length;
        kept.push(operator);
        while (i < state.length && !isName(doc.resolve(state[i]))) {
          const operand = state[i++];
          if (!sameRef(operand, layer)) kept.push(operand);
        }
        if (kept.length === start + 1) kept.pop();
      }
      action.set('State', kept);
    }
  });
}
