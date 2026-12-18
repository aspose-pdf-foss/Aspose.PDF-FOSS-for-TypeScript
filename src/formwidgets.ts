import type { Document } from './document.js';
import type { Field } from './formfield.js';
import type { Page } from './page.js';
import { apply, invert, type Matrix, type Rect } from './text.js';
import { visualFrame } from './decorate.js';
import { finiteArray } from './widgettransform.js';
import { isArray, isDict, isName, isRef, name, type PdfDict, type PdfObject, type PdfRef } from './types.js';
import { UnsupportedFeatureError } from './errors.js';
import { encodePdfText } from './metadata.js';
import { checkNums, ownAnnots } from './annotation.js';
import { buildButtonAP, generateFieldAppearance, synthOnState, widgetGeom } from './appearance.js';
import { regeneratePushButtonAP } from './buttonap.js';
import { resolveDA } from './da.js';
import { detachUnwiredField, locateField } from './formremove.js';
import { annotationReferences } from './structwrite.js';

/** The 1-based page, or a RangeError naming the valid span. */
export function pageOf(doc: Document, n: number): Page {
  if (!Number.isInteger(n) || n < 1 || n > doc.Pages.length)
    throw new RangeError(`page ${String(n)} out of range [1, ${doc.Pages.length}]`);
  return doc.Pages[n - 1];
}

/** The annotation half of a widget: /Type, /Subtype, /Rect, the print flag, and
 *  the /P back-reference. Exported so radio-group creation can build the kid
 *  widgets it needs without duplicating this. */
export function buildWidgetDict(
  doc: Document, page: Page, rect: [number, number, number, number],
): PdfDict {
  return new Map<string, PdfObject>([
    ['Type', name('Annot')],
    ['Subtype', name('Widget')],
    ['Rect', checkNums('rect', rect, 4)],
    ['F', 4],
    ['P', doc.pageRef(page.Number)],
  ]);
}

// /Parent and /AA have meanings at both levels. Keep the field's parent
// and calculation/validation actions on its existing indirect object.
const widgetKeys = [
  'Type', 'Subtype', 'Rect', 'Contents', 'P', 'NM', 'M', 'F', 'AP', 'AS',
  'Border', 'C', 'StructParent', 'OC', 'H', 'MK', 'A', 'BS', 'Lang',
];
const fieldEvents = new Set(['K', 'F', 'V', 'C']);

function separate(doc: Document, field: PdfDict): PdfDict {
  const widget: PdfDict = new Map();
  for (const key of widgetKeys) {
    if (field.has(key)) widget.set(key, field.get(key)!);
    field.delete(key);
  }
  const actions = doc.resolve(field.get('AA'));
  if (isDict(actions)) {
    const fieldAA: PdfDict = new Map(), widgetAA: PdfDict = new Map();
    for (const [k, v] of actions) (fieldEvents.has(k) ? fieldAA : widgetAA).set(k, v);
    field.delete('AA');
    if (fieldAA.size) field.set('AA', fieldAA);
    if (widgetAA.size) widget.set('AA', widgetAA);
  }
  return widget;
}

interface Location {
  annots: PdfObject[];
  index: number;
  page: PdfRef;
}

function invalid(reason: string): never {
  throw new UnsupportedFeatureError('cannot edit field widgets: ' + reason);
}

export function checkWidgetOwners(field: Field, fields: Field[]): void {
  const members = new Set(field.Widgets);
  if (fields.some(f => f.Dict !== field.Dict && f.Widgets.some(w => members.has(w))))
    invalid('widget belongs to multiple fields');
}

/** Resolve every edge before editing either tree. /P is optional. Only
 *  a unique occurrence in page /Annots establishes widget ownership. */
export function planWidgets(doc: Document, field: Field, target?: Page) {
  if (field.Type === 'radio' || field.Type === 'signature' || field.Type === 'unknown')
    invalid(field.Type + ' field');
  const acro = doc.resolve(doc.catalog().get('AcroForm')) as PdfDict;
  const roots = doc.resolve(acro.get('Fields')) as PdfObject[];
  const path = locateField(doc, roots, field.Dict);
  if (!path) throw new RangeError('field is no longer in this document');
  const slot = path[path.length - 1];
  const fieldRef = slot.container[slot.index];
  const rawKids = doc.resolve(field.Dict.get('Kids'));
  if (rawKids !== null && !isArray(rawKids)) invalid('malformed Kids');
  const kids = isArray(rawKids) ? rawKids : undefined;
  const merged = field.Dict.has('Subtype');
  if (merged && kids?.length) invalid('merged widget also owns child widgets');
  const widgets = merged || kids ? field.Widgets : [];
  const members = new Set(widgets);
  if (members.size !== (merged ? 1 : kids?.length ?? 0)) invalid('malformed or duplicate widget');
  for (const w of widgets) {
    const subtype = doc.resolve(w.get('Subtype'));
    if (!isName(subtype) || subtype.name !== 'Widget') invalid('expected a widget');
    if (!merged && (w.has('T') || w.has('FT') || w.has('Kids')
      || (w.has('Parent') && doc.resolve(w.get('Parent')) !== field.Dict)))
      invalid('conflicting widget parent');
  }

  const places = new Map<PdfDict, Location>();
  const replies: PdfDict[] = [];
  const destination = target && doc.resolve(target.Dict.get('Annots'));
  if (target && (destination === slot.container || (kids && destination === kids)))
    invalid('aliased field and annotation arrays');
  if (destination != null && !isArray(destination)) invalid('malformed page Annots');
  for (const page of doc.Pages) {
    const annots = doc.resolve(page.Dict.get('Annots'));
    if (!isArray(annots)) continue;
    if (page !== target && annots === destination) invalid('shared page Annots');
    for (const [index, raw] of annots.entries()) {
      const w = doc.resolve(raw);
      if (!isDict(w)) continue;
      if (merged && doc.resolve(w.get('IRT')) === field.Dict) replies.push(w);
      if (!members.has(w)) continue;
      if (places.has(w)) invalid('ambiguous page ownership');
      if (annots === kids || annots === slot.container) invalid('aliased field and annotation arrays');
      places.set(w, { annots, index, page: doc.pageRef(page.Number) });
    }
  }
  if (places.size !== widgets.length) invalid('widget missing from page Annots');

  // Checkbox /Opt is indexed by widget. Choice /Opt lists values instead.
  let exports: PdfObject[] | undefined;
  if (field.Type === 'checkbox') {
    for (const { node } of path) {
      const opt = doc.resolve(node.get('Opt'));
      if (isArray(opt)) exports = opt.slice();
    }
    if (exports && exports.length !== widgets.length) invalid('misaligned checkbox exports');
  }
  return { acro, path, slot, fieldRef, kids, merged, widgets, places, replies, exports };
}

export function normalStates(doc: Document, widget: PdfDict): PdfDict | undefined {
  const ap = doc.resolve(widget.get('AP'));
  const states = isDict(ap) ? doc.resolve(ap.get('N')) : undefined;
  return isDict(states) ? states : undefined;
}

/** First non-Off key of a widget's /AP /N dict — its "on" appearance state.
 *
 *  Exported for the same reason `readRichTextValue` is: `htmlforms.ts` reads it
 *  off a widget it holds directly, with no `Field` handle to go through.
 *
 *  **Invariant:** this is NOT `synthOnState`. That helper guesses an on-state
 *  for documents we did not author — `/AS`, then `/Opt[i]`, then `/V`, then
 *  `'Yes'` — and every one of its inputs reads `Off` for an unchecked box with
 *  a custom export value. This reads what the widget itself states. */
export function widgetOnState(doc: Document, widget: PdfDict): string | undefined {
  const n = normalStates(doc, widget);
  if (!n) return undefined;
  for (const k of n.keys()) if (k !== 'Off') return k;
  return undefined;
}

interface WidgetEdit {
  staged: PdfDict;
  live?: PdfDict;
  location?: Location;
  ref?: PdfObject;
}

/** Stage both ends of a widget's links. Retain the live dictionary so
 *  held annotation handles and structure references keep their identity. */
function stageWidgets(draft: Document, owner: PdfRef, entries: WidgetEdit[]): PdfRef[] {
  return entries.map(({ staged, live, location, ref }) => {
    staged.set('Parent', owner);
    if (location) staged.set('P', location.page);
    return isRef(ref) ? ref : draft.allocObject(live ?? staged);
  });
}

function publishWidgets(entries: WidgetEdit[], refs: PdfRef[]): void {
  for (const [i, { staged, live, location }] of entries.entries()) {
    if (location) location.annots[location.index] = refs[i];
    if (live) for (const [key, v] of staged) live.set(key, v);
  }
}

/** Preserve authored button artwork. Splitting also refreshes value-driven
 *  text and choice streams, which can be stale on an imported template. */
export function fillAppearances(doc: Document, acro: PdfDict, parent: PdfDict, field: Field,
  flags: number, widgets: PdfDict[], refresh = false): void {
  const rebuild = refresh && (field.Type === 'text' || field.Type === 'choice');
  const missing = rebuild ? widgets : widgets.filter(w => {
    const ap = doc.resolve(w.get('AP'));
    return !isDict(ap) || !doc.resolve(ap.get('N'));
  });
  const value = field.rawValue();
  if (field.Type === 'checkbox') {
    const da = resolveDA(doc, parent, acro);
    const shared = widgetOnState(doc, widgets[0]) ?? synthOnState(doc, widgets[0], parent, 0, value);
    for (const w of widgets) {
      const on = widgetOnState(doc, w) ?? shared;
      w.set('AS', name(isName(value) && value.name !== 'Off' ? on : 'Off'));
    }
    for (const w of missing) {
      w.delete('AP');
      buildButtonAP(doc, w, shared, 'checkbox', da);
    }
  } else if (field.Type === 'pushbutton') {
    for (const w of missing) {
      if (parent.has('DA')) w.set('DA', parent.get('DA')!);
      regeneratePushButtonAP(doc, w, acro);
    }
  } else if (missing.length) {
    const previous = missing.map(w => w.get('AP'));
    generateFieldAppearance(doc, acro, new Map(parent).set('Kids', missing), field.Type, flags, value);
    // The generator can leave an old appearance in place on invalid
    // geometry or an oversized barcode. That is not a successful refresh.
    if (missing.some((w, i) => w.get('AP') === previous[i])) invalid('could not refresh appearance');
  }
  for (const w of missing) {
    const ap = doc.resolve(w.get('AP'));
    if (!isDict(ap) || !doc.resolve(ap.get('N'))) invalid('could not generate appearance');
  }
}

/** One existing page and a rectangle in points, with the origin at the
 *  bottom left of the displayed CropBox when space is visual. */
export interface WidgetPlacement {
  page: number;
  rect: Rect;
  space?: 'pdf' | 'visual';
}

export interface WidgetQueryOptions {
  /** Default contained, including equality. Intersection requires positive area. */
  match?: 'contained' | 'intersects';
  /** Coordinate system of the query and returned rectangles. Default pdf. */
  space?: 'pdf' | 'visual';
}

export interface WidgetMatch {
  field: Field;
  /** Live dictionary accepted by Field.PlaceWidget and Field.DetachWidget. */
  widget: PdfDict;
  /** Snapshot in the query's coordinate system. */
  rect: Rect;
}

function pageMatrix(page: Page, space: WidgetPlacement['space']): Matrix | undefined {
  if (space === undefined || space === 'pdf') return undefined;
  if (space !== 'visual') throw new TypeError("space must be 'pdf' or 'visual'");
  if (![0, 90, 180, 270].includes(page.Rotate)) invalid('expected a quarter-turn page rotation');
  return visualFrame(page).M;
}

// For quarter turns the two opposite corners still bound the rectangle.
function box(rect: number[], matrix?: Matrix): Rect {
  const [x, y, u, v] = rect;
  const [a, b] = matrix ? apply(matrix, x, y) : [x, y];
  const [c, d] = matrix ? apply(matrix, u, v) : [u, v];
  return [Math.min(a, c), Math.min(b, d), Math.max(a, c), Math.max(b, d)];
}

function checkedRect(rect: Rect, matrix?: Matrix): Rect {
  const values = checkNums('rect', rect, 4);
  const [x, y, u, v] = values;
  if (!(x < u && y < v) || !Number.isFinite(u - x + (v - y)))
    throw new RangeError('widget requires a positive, finite rectangle');
  const result = box(values, matrix);
  if (!result.every(Number.isFinite) || result[0] === result[2] || result[1] === result[3])
    throw new RangeError('unrepresentable rectangle');
  return result;
}

export function placementRect(page: Page, placement: WidgetPlacement): Rect {
  return checkedRect(placement.rect, pageMatrix(page, placement.space));
}

export function findWidgets(doc: Document, fields: Field[], number: number, rect: Rect,
  options: WidgetQueryOptions): WidgetMatch[] {
  const page = pageOf(doc, number);
  const mode = options.match === undefined ? 'contained' : options.match;
  if (mode !== 'contained' && mode !== 'intersects') throw new TypeError('invalid widget match mode');
  const matrix = pageMatrix(page, options.space);
  const [x, y, u, v] = checkedRect(rect, matrix);
  const annots = doc.resolve(page.Dict.get('Annots'));
  if (!isArray(annots)) return [];
  const owners = new Map<PdfDict, Field>();
  for (const field of fields) for (const w of field.Widgets) owners.set(w, field);
  const inverse = matrix && invert(matrix);
  const hits: WidgetMatch[] = [];
  for (const raw of annots) {
    const widget = doc.resolve(raw);
    if (!isDict(widget)) continue;
    const field = owners.get(widget);
    const subtype = doc.resolve(widget.get('Subtype'));
    if (!field || !isName(subtype) || subtype.name !== 'Widget') continue;
    const coords = finiteArray(doc, widget.get('Rect'), 4);
    if (!coords) continue;
    const [l, b, r, t] = box(coords);
    if (l === r || b === t) continue;
    const match = mode === 'contained' ? l >= x && b >= y && r <= u && t <= v
      : l < u && b < v && r > x && t > y;
    if (match) hits.push({ field, widget, rect: box(coords, inverse) });
  }
  return hits;
}

export function placeFieldWidget(doc: Document, field: Field, flags: number,
  widget: PdfDict, placement: WidgetPlacement): void {
  const page = pageOf(doc, placement.page);
  const rect = placementRect(page, placement);
  const { acro, slot, fieldRef, kids, merged, widgets, places } = planWidgets(doc, field, page);
  const from = places.get(widget);
  if (!from) throw new RangeError('widget does not belong to this field');
  const dest = doc.pageRef(page.Number);
  const links = annotationReferences(doc, widget);
  const staged = new Map(widget).set('Rect', rect).set('P', dest);
  if (!widgetGeom(doc, staged)) throw new RangeError('widget is too small');
  const index = widgets.indexOf(widget);
  const raw = merged ? fieldRef : kids![index];
  const ref = doc.prepareWidgetObjects(draft => {
    fillAppearances(draft, acro, field.Dict, field, flags, [staged], true);
    return isRef(raw) ? raw : draft.allocObject(widget);
  });
  if (merged) slot.container[slot.index] = ref;
  else kids![index] = ref;
  for (const [key, value] of staged) widget.set(key, value);
  for (const link of links) link.set('Pg', dest);
  if (doc.resolve(from.page) === page.Dict) from.annots[from.index] = ref;
  else {
    from.annots.splice(from.index, 1);
    ownAnnots(doc, page).push(ref);
  }
}

type Attach = { attach: WidgetPlacement };
type Detach = { detach: PdfDict };

export function editFieldWidgets(doc: Document, field: Field, flags: number, edit: Attach): PdfDict;
export function editFieldWidgets(doc: Document, field: Field, flags: number, edit: Detach): boolean;
export function editFieldWidgets(doc: Document, field: Field, flags: number, edit: Attach | Detach): PdfDict | boolean {
  const page = 'attach' in edit ? pageOf(doc, edit.attach.page) : undefined;
  const { acro, slot, fieldRef, kids, merged, widgets, places, replies, exports } = planWidgets(doc, field, page);
  const parent = new Map(field.Dict);
  const entries: WidgetEdit[] = widgets.map((w, i) => ({
    staged: merged ? separate(doc, parent) : new Map(w),
    live: merged ? undefined : w, location: places.get(w), ref: kids?.[i],
  }));

  let added: PdfDict | undefined;
  if ('detach' in edit) {
    const index = widgets.indexOf(edit.detach);
    if (index < 0) return false;
    if (entries.length === 1) throw new RangeError('use Form.RemoveField to remove the last widget');
    entries.splice(index, 1);
    exports?.splice(index, 1);
  } else {
    added = buildWidgetDict(doc, page!, placementRect(page!, edit.attach));
    if (!widgetGeom(doc, added)) throw new RangeError('widget is too small');
    const original = entries[0]?.staged;
    for (const key of ['F', 'Border', 'C', 'OC', 'H', 'MK', 'A', 'AA', 'BS']) {
      const v = original?.get(key);
      if (v !== undefined) added.set(key, isDict(v) ? new Map(v) : v);
    }
    entries.push({ staged: added });
    if (exports?.length) exports.push(exports[0]);
  }
  if (exports) parent.set('Opt', exports);
  const links = merged ? annotationReferences(doc, field.Dict) : [];
  const { owner, refs } = doc.prepareWidgetObjects(draft => {
    const owner = isRef(fieldRef) ? fieldRef : draft.allocObject(field.Dict);
    const refs = stageWidgets(draft, owner, entries);
    fillAppearances(draft, acro, parent, field, flags, entries.map(e => e.staged));
    return { owner, refs };
  });

  // Preserve the field object, array identities and the original tab order.
  slot.container[slot.index] = owner;
  publishWidgets(entries, refs);
  for (const link of links) link.set('Obj', refs[0]);
  for (const reply of replies) reply.set('IRT', refs[0]);
  if (kids) {
    kids.length = refs.length;
    refs.forEach((v, i) => { kids[i] = v; });
  } else parent.set('Kids', refs);
  field.Dict.clear();
  for (const [key, v] of parent) field.Dict.set(key, v);
  if ('detach' in edit) {
    detachUnwiredField(doc, edit.detach);
    edit.detach.delete('Parent');
    edit.detach.delete('P');
    return true;
  }
  ownAnnots(doc, page!).push(refs[refs.length - 1]);
  return added!;
}

// Reserve both terminal names and the group names on the way to them.
function siblingNames(field: Field, fields: Field[], page: number): () => string {
  const prefix = field.Name ? field.FullName.slice(0, -field.Name.length)
    : field.FullName ? field.FullName + '.' : '';
  const used = new Set<string>();
  for (const f of fields) {
    if (f.FullName.startsWith(prefix)) used.add(f.FullName.slice(prefix.length).split('.', 1)[0]);
  }
  const base = (field.Name || 'field').replaceAll('.', '_') + '_p' + page;
  let next = 1;
  return () => {
    for (;;) {
      const candidate = next === 1 ? base : base + '_' + next;
      next++;
      if (!used.has(candidate)) return candidate;
    }
  };
}

// Preserve the identity of indirect arrays. Appending one element at a time
// avoids the argument limit of splice(...refs) on large page selections.
function replaceSlot(array: PdfObject[], index: number, refs: PdfRef[]): void {
  const tail = array.slice(index + 1);
  array.length = index;
  for (const ref of refs) array.push(ref);
  for (const item of tail) array.push(item);
}

export function splitFieldWidgets(doc: Document, field: Field, flags: number,
  fields: Field[], pageNumber: number): PdfDict[] {
  const page = pageOf(doc, pageNumber);
  checkWidgetOwners(field, fields);
  const { acro, path, slot, fieldRef, kids, widgets, places, exports } = planWidgets(doc, field);
  if (!kids || widgets.length < 2) return [];
  const keep: number[] = [], selected: number[] = [];
  widgets.forEach((widget, i) => {
    const onPage = doc.resolve(places.get(widget)!.page) === page.Dict;
    (onPage ? selected : keep).push(i);
  });
  if (!selected.length) return [];
  if (!keep.length) keep.push(selected.shift()!);

  const co = doc.resolve(acro.get('CO'));
  if (co === slot.container || co === kids) invalid('aliased calculation order');
  const coIndex = isArray(co) ? co.findIndex(raw => doc.resolve(raw) === field.Dict) : -1;
  const ancestor = path.at(-2);
  const parentRef = ancestor?.container[ancestor.index];
  if (ancestor && !isRef(parentRef)) invalid('inline field group');
  if (field.Dict.has('Parent') && doc.resolve(field.Dict.get('Parent')) !== ancestor?.node)
    invalid('conflicting field parent');

  // Retain the same ancestor. Some appearance and choice readers consult
  // only the terminal field, so carry the nearest inherited defaults too.
  const defaults: PdfDict = new Map();
  for (const { node } of path) {
    for (const key of ['DA', 'Q', 'MaxLen', 'Opt']) {
      if (node.has(key)) defaults.set(key, node.get(key)!);
    }
  }
  const nextName = siblingNames(field, fields, pageNumber);
  const groups = [keep, ...selected.map(i => [i])].map((indices, index) => {
    const parent = new Map(field.Dict);
    for (const [key, value] of defaults) parent.set(key, value);
    if (parentRef) parent.set('Parent', parentRef);
    if (index > 0) parent.set('T', { kind: 'string', bytes: encodePdfText(nextName()) });
    if (exports) parent.set('Opt', indices.map(i => exports[i]));
    const entries = indices.map(i => {
      const live = widgets[i], staged = new Map(live);
      // SetStyle mutates these dictionaries. An imported template can
      // share them even between widgets with different appearances.
      for (const key of ['MK', 'BS']) {
        const style = doc.resolve(live.get(key));
        if (isDict(style)) staged.set(key, new Map(style));
      }
      if (field.Type === 'checkbox') {
        const ap = doc.resolve(live.get('AP'));
        const states = normalStates(doc, live);
        if (isDict(ap) && states) staged.set('AP', new Map(ap).set('N', new Map(states)));
      }
      return { live, staged, location: places.get(live)!, ref: kids[i] };
    });
    return { parent, entries };
  });

  // No references in the original document change until every sibling
  // has an owner, valid page links and a drawable normal appearance.
  const prepared = doc.prepareWidgetObjects(draft => groups.map(({ parent, entries }, i) => {
    const owner = i === 0 && isRef(fieldRef) ? fieldRef : draft.allocObject(i === 0 ? field.Dict : parent);
    const refs = stageWidgets(draft, owner, entries);
    if (i > 0) parent.set('Kids', refs);
    fillAppearances(draft, acro, parent, field, flags, entries.map(e => e.staged), true);
    if (field.Type === 'checkbox' && field.Value === true)
      parent.set('V', entries[0].staged.get('AS')!);
    return { parent, entries, owner, refs };
  }));

  const original = prepared[0];
  kids.length = 0;
  for (const ref of original.refs) kids.push(ref);
  for (const [key, value] of original.parent) field.Dict.set(key, value);
  for (const group of prepared) publishWidgets(group.entries, group.refs);
  const owners = prepared.map(g => g.owner);
  replaceSlot(slot.container, slot.index, owners);
  if (isArray(co) && coIndex >= 0) replaceSlot(co, coIndex, owners);
  return prepared.slice(1).map(g => g.parent);
}
