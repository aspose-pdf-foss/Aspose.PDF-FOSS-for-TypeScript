import type { Document } from './document.js';
import { type Field, wrapField } from './formfield.js';
import { ensureAcroForm, resolvePath } from './formcreate.js';
import { checkedFieldName, checkFieldCollision } from './formrename.js';
import { buildWidgetDict, checkWidgetOwners, fillAppearances, pageOf, placementRect,
  planWidgets, type WidgetPlacement } from './formwidgets.js';
import { fieldTriggers, inherited } from './formcopy.js';
import { CopiedFieldNames, copyTriggers } from './formcopyactions.js';
import { bindAppearanceResources, copyDefaultAppearance, copyFormResources } from './formcopyresources.js';
import { SelectedNavigation } from './selectednavigation.js';
import { ownAnnots } from './annotation.js';
import { widgetGeom } from './appearance.js';
import { copyDetachedValue } from './extractor.js';
import { decodePdfText, encodePdfText } from './metadata.js';
import { UnsupportedFeatureError } from './errors.js';
import { isArray, isDict, isName, isString, type PdfDict, type PdfObject, type PdfRef } from './types.js';

export interface CloneFieldInit extends WidgetPlacement {
  /** New full name. All ancestors must be groups. */
  name: string;
  /** A live source widget. Defaults to the first in field order. */
  widget?: PdfDict;
}

// Reserve before descending. Fonts and appearance resources may share
// objects or form cycles, and file-backed bytes must outlive the source.
function detachedGraph(source: Document, draft: Document) {
  const refs = new Map<number, PdfRef>();
  const queue: [PdfRef, PdfObject][] = [];
  function remap(ref: PdfRef): PdfRef {
    const known = refs.get(ref.num);
    if (known) return known;
    const value = source.resolve(ref);
    if (isDict(value)) {
      const type = source.resolve(value.get('Type'));
      if (isName(type) && ['Page', 'Pages', 'Catalog', 'Sig'].includes(type.name))
        throw new UnsupportedFeatureError('field resource references /' + type.name);
    }
    const result = draft.allocObject(null);
    refs.set(ref.num, result);
    queue.push([result, value]);
    return result;
  }
  function finish() {
    for (const [ref, value] of queue) draft.replaceObject(ref.num, copyDetachedValue(value, remap));
  }
  return { remap, finish };
}

function bindingsFor(source: Document, target: Document, fields: Field[], field: Field,
  path: { node: PdfDict }[], fullName: string): CopiedFieldNames {
  const names = new CopiedFieldNames();
  let prefix = '';
  const ancestors = path.map(({ node }) => {
    const t = source.resolve(node.get('T'));
    if (isString(t)) prefix = [prefix, decodePdfText(t.bytes)].filter(Boolean).join('.');
    return { dict: node, path: prefix };
  });
  names.add(ancestors, fullName);
  if (source === target) for (const f of fields) {
    if (f !== field) names.add([{ dict: f.Dict, path: f.FullName }], f.FullName);
  }
  return names;
}

/** Import only the terminal and one annotation. All source-dependent reads,
 *  stream copies and appearance generation finish before any live edits. */
export function cloneField(target: Document, handle: Field, init: CloneFieldInit): void {
  const source = handle.Document;
  const fields = source.Form.Fields;
  const field = fields.find(f => f.Dict === handle.Dict);
  if (!field) throw new RangeError('source field is no longer in its document');
  checkWidgetOwners(field, fields);
  const { acro, path, widgets, merged, places, exports } = planWidgets(source, field);
  if (!field.FullName || fields.some(f => f !== field && f.FullName === field.FullName))
    throw new RangeError('a unique source field name is required');
  const original = init.widget === undefined ? widgets[0] : init.widget;
  const location = places.get(original);
  if (!location) throw new RangeError('expected a widget of the source field');
  const page = pageOf(target, init.page);
  const rect = placementRect(page, init);
  const annots = target.resolve(page.Dict.get('Annots'));
  if (annots !== null && !isArray(annots)) throw new UnsupportedFeatureError('invalid page annotations');
  const parts = checkedFieldName(init.name);
  target.loadLimits.enforce('maxNestingDepth', parts.length, 'form field tree');
  const form = target.Form;
  const existing = form.Dict;
  const ancestors: PdfDict[] = [];
  if (existing) {
    checkFieldCollision(form.Fields, init.name);
    const slot = resolvePath(target, existing, init.name, false, ancestors);
    if (annots === slot.container) throw new UnsupportedFeatureError('aliased field and annotation arrays');
  }
  const names = bindingsFor(source, target, fields, field, path, init.name);
  const defaults: PdfDict = new Map<string, PdfObject>([
    ['DA', acro.get('DA') ?? { kind: 'string', bytes: Buffer.from('/Helv 0 Tf 0 g') }],
    ['Q', acro.get('Q') ?? 0], ['Ff', 0],
  ]);
  for (const { node } of path) {
    for (const key of inherited) if (node.has(key)) defaults.set(key, node.get(key)!);
  }
  if (exports) defaults.set('Opt', [exports[widgets.indexOf(original)]]);
  for (const group of ancestors) {
    for (const key of inherited) {
      if (!group.has(key) || defaults.has(key)) continue;
      if (key === 'MaxLen') defaults.set(key, 0);
      else throw new UnsupportedFeatureError('cannot preserve field under group with /' + key);
    }
  }

  const { data, fieldRef, widgetRef, resources, ordered } = target.prepareWidgetObjects(draft => {
    const allocate = (value: PdfObject) => draft.allocObject(value);
    const { remap, finish } = detachedGraph(source, draft);
    const to: PdfDict = new Map(existing);
    const aliases = copyFormResources(source, target, acro, to, remap);
    const copy = (value: PdfObject) => copyDetachedValue(value, remap);
    const da = (value: PdfObject) => copy(copyDefaultAppearance(source, value, aliases));
    const data: PdfDict = new Map();
    for (const [key, value] of defaults) data.set(key, key === 'DA' ? da(value) : copy(value));
    for (const key of ['TU', 'DS', 'RV', 'I', 'TI', 'PMD']) {
      if (field.Dict.has(key)) data.set(key, copy(field.Dict.get(key)!));
    }
    const barcode = source.resolve(field.Dict.get('JSONBarcode'));
    if (isArray(barcode)) data.set('JSONBarcode', names.list(source, barcode));
    data.set('T', { kind: 'string', bytes: encodePdfText(parts[parts.length - 1]) });
    const fieldRef = allocate(data);
    const widget = buildWidgetDict(target, page, rect);
    for (const key of ['Contents', 'F', 'AP', 'AS', 'Border', 'C', 'H', 'MK', 'BS', 'Lang']) {
      if (original.has(key)) widget.set(key, copy(original.get(key)!));
    }
    if (!merged && original.has('DA')) widget.set('DA', da(original.get('DA')!));
    widget.set('Parent', fieldRef);
    const widgetRef = allocate(widget);
    data.set('Kids', [widgetRef]);

    const current = { source: source.resolve(location.page) as PdfDict, output: target.pageRef(page.Number) };
    const pages = source === target
      ? source.Pages.map(p => ({ source: p.Dict, output: target.pageRef(p.Number) })) : [current];
    const navigation = new SelectedNavigation(source, pages, allocate);
    const project = (a: PdfDict) => names.widgetAction(source, a, original, widgetRef, source === target);
    const action = (raw: PdfObject) => navigation.fieldAction(raw, project, remap, current);
    copyTriggers(source, field.Dict, data, key => !merged || fieldTriggers.has(key), action);
    copyTriggers(source, original, widget, key => !merged || !fieldTriggers.has(key), action);
    const activation = original.get('A') ?? field.Dict.get('A');
    const mapped = activation && action(activation);
    if (mapped) widget.set('A', mapped);
    const order = source.resolve(acro.get('CO'));
    const ordered = isArray(order) && order.some(v => source.resolve(v) === field.Dict);

    finish();
    bindAppearanceResources(draft, to, aliases, [widget], allocate);
    const geometry = widgetGeom(draft, widget);
    if (!geometry) throw new RangeError('widget is too small');
    const old = widgetGeom(source, original);
    const flags = draft.resolve(data.get('Ff'));
    const ff = typeof flags === 'number' ? flags : 0;
    const handle = wrapField(draft, to, data, parts[parts.length - 1], init.name, field.Type, ff, null);
    fillAppearances(draft, to, data, handle, ff, [widget], old?.w !== geometry.w || old?.h !== geometry.h);
    return { data, fieldRef, widgetRef, resources: to.get('DR'), ordered };
  });

  const dest = ensureAcroForm(target);
  const slot = resolvePath(target, dest, init.name, true);
  if (slot.parent) data.set('Parent', slot.parent);
  slot.container.push(fieldRef);
  if (resources) dest.set('DR', resources);
  if (ordered) {
    const order = target.resolve(dest.get('CO'));
    dest.set('CO', [...(isArray(order) ? order : []), fieldRef]);
  }
  ownAnnots(target, page).push(widgetRef);
}
