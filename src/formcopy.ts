import type { Document } from './document.js';
import { rewriteRefs } from './extractor.js';
import { availableCopyName, bindAppearanceResources, copyDefaultAppearance, copyFormResources } from './formcopyresources.js';
import { CopiedFieldNames } from './formcopyactions.js';
import type { SelectedNavigation } from './selectednavigation.js';
import { FF_RADIO } from './fieldflags.js';
import { UnsupportedFeatureError } from './errors.js';
import { decodePdfText, encodePdfText } from './metadata.js';
import {
  isArray, isDict, isName, isRef, isString, name, type PdfDict, type PdfObject, type PdfRef,
} from './types.js';

const inherited = ['FT', 'Ff', 'V', 'DV', 'DA', 'Q', 'MaxLen', 'Opt'];
const fieldKeys = new Set([...inherited, 'T', 'TU', 'TM', 'DS', 'RV', 'I', 'TI', 'Lock', 'SV', 'PMD']);
const fieldTriggers = new Set(['K', 'F', 'V', 'C']);
type Allocate = (value: PdfObject) => PdfRef;
type Remap = (ref: PdfRef) => PdfRef;

interface FieldNode {
  dict: PdfDict;
  partial: string;
  defaults: PdfDict;
  children: FieldNode[];
  widgets: PdfDict[];
}
interface WidgetCopy { dict: PdfDict; ref: PdfRef; page: { source: PdfDict; output: PdfRef } }

function partialName(doc: Document, field: PdfDict): string {
  const part = doc.resolve(field.get('T'));
  return isString(part) ? decodePdfText(part.bytes) : '';
}

/** The field tree owns ancestry; page /Annots owns the widget occurrences.
 *  Snapshot the source tree before insertion, including self-append. */
export class CopiedForm {
  readonly bindings = new CopiedFieldNames();
  private readonly roots: FieldNode[];
  private readonly occurrences = new Map<PdfDict, WidgetCopy[]>();
  private readonly merged = new Set<PdfDict>();

  constructor(private readonly source: Document, private readonly acro: PdfDict, private readonly navigation: SelectedNavigation) {
    const seen = new Set<PdfDict>();
    const read = (raw: PdfObject, parentDefaults: PdfDict, depth: number): FieldNode[] => {
      const dict = source.resolve(raw);
      if (!isDict(dict) || seen.has(dict)) return [];
      seen.add(dict);
      source.loadLimits.enforce('maxNestingDepth', depth, 'form field tree');
      const defaults = new Map(parentDefaults);
      for (const key of inherited) if (dict.has(key)) defaults.set(key, dict.get(key)!);
      const kids = source.resolve(dict.get('Kids'));
      const resolved = isArray(kids) ? kids.map(k => source.resolve(k)).filter(isDict) : [];
      const children = resolved.filter(k => k.has('T')).flatMap(k => read(k, defaults, depth + 1));
      const subtype = source.resolve(dict.get('Subtype'));
      const combined = isName(subtype) && subtype.name === 'Widget';
      const widgets = combined ? [dict] : resolved.filter(k => !k.has('T'));
      if (combined) this.merged.add(dict);
      for (const w of widgets) this.occurrences.set(w, []);
      return [{ dict, partial: partialName(source, dict), defaults, children, widgets }];
    };
    const fields = source.resolve(acro.get('Fields'));
    const defaults = new Map<string, PdfObject>([
      ['DA', acro.get('DA') ?? { kind: 'string', bytes: Buffer.from('/Helv 0 Tf 0 g') }],
      ['Q', acro.get('Q') ?? 0],
    ]);
    this.roots = isArray(fields) ? fields.flatMap(f => read(f, defaults, 1)) : [];
  }

  owns(widget: PdfDict): boolean { return this.occurrences.has(widget); }

  register(original: PdfDict, dict: PdfDict, ref: PdfRef, page: WidgetCopy['page']): void {
    const copies = this.occurrences.get(original);
    if (!copies) return;
    copies.push({ dict, ref, page });
    dict.delete('Parent');
    dict.delete('Kids');
    dict.delete('A');
    dict.delete('AA');
    if (!this.merged.has(original)) return;
    for (const key of fieldKeys) dict.delete(key);
  }

  /** Stage edits to existing branches. Publish them after every queued source
   *  reference has been rewritten successfully. */
  prepare(target: Document, allocate: Allocate, remap: Remap,
    xfa?: { rootNames?: ReadonlyMap<string, string> }): () => void {
    const survivors = (nodes: FieldNode[]): FieldNode[] => nodes.filter(node => {
      node.children = survivors(node.children);
      const keep = node.children.length || node.widgets.some(w => this.occurrences.get(w)?.length)
        || (xfa && !node.widgets.length);
      if (!keep && xfa) throw new UnsupportedFeatureError('XFA merge: field widget has no copied page: ' + node.partial);
      return keep;
    });
    const roots = survivors(this.roots);
    if (!roots.length && !xfa) return () => {};
    const existing = target.resolve(target.catalog().get('AcroForm'));
    const acro: PdfDict = isDict(existing) ? new Map(existing) : new Map();
    const aliases = copyFormResources(this.source, target, this.acro, acro, remap);
    if (!isDict(existing)) {
      for (const key of ['DA', 'Q']) {
        const value = this.source.resolve(this.acro.get(key));
        if (value !== null) acro.set(key, value);
      }
    }
    if (this.source.resolve(this.acro.get('NeedAppearances')) === true) acro.set('NeedAppearances', true);
    const fieldRefs = new Map<PdfDict, PdfRef>();
    const updates = new Map<PdfDict, PdfObject[]>();
    const staged = new Map<PdfDict, PdfDict>();
    const edit = (dict: PdfDict): PdfDict => {
      let copy = staged.get(dict);
      if (!copy) staged.set(dict, copy = new Map(dict));
      return copy;
    };
    const bindings = this.bindings;
    const finishActions: Array<() => void> = [];
    const widgets: PdfDict[] = [];
    const project = (action: PdfDict) => bindings.action(this.source, action);
    const copyTriggers = (original: PdfDict, output: PdfDict, keep: (key: string) => boolean, page?: WidgetCopy['page']) => {
      const aa = this.source.resolve(original.get('AA'));
      if (!isDict(aa)) return;
      const triggers: PdfDict = new Map();
      for (const [key, raw] of aa) if (keep(key)) {
        const action = this.navigation.fieldAction(raw, project, remap, page);
        if (action) triggers.set(key, action);
      }
      if (triggers.size) output.set('AA', triggers);
    };

    const append = (nodes: FieldNode[], oldKids: PdfObject | undefined, parent?: PdfRef,
      ancestors: { dict: PdfDict; path: string }[] = [], outputParent = '',
      rootNames?: ReadonlyMap<string, string>): PdfObject[] => {
      const old = target.resolve(oldKids);
      const kids = isArray(old) ? [...old] : [];
      const occupied = new Map<string, PdfObject>();
      for (const entry of kids) {
        const dict = target.resolve(entry);
        if (isDict(dict)) occupied.set(partialName(target, dict), entry);
      }
      const reserved = new Set(nodes.map(n => n.partial));
      for (const node of nodes) {
        const base = rootNames ? rootNames.get(node.partial) : node.partial;
        if (base === undefined)
          throw new UnsupportedFeatureError('XFA merge: AcroForm field has no matching top-level subform: ' + node.partial);
        const sourcePath = [ancestors.at(-1)?.path, node.partial].filter(Boolean).join('.');
        const path = [...ancestors, { dict: node.dict, path: sourcePath }];
        const entry = occupied.get(base);
        if (entry && rootNames) throw new UnsupportedFeatureError('XFA merge: duplicate AcroForm root ' + base);
        const branch = target.resolve(entry);
        const members = isDict(branch) ? target.resolve(branch.get('Kids')) : null;
        if (node.children.length && isDict(branch) && isArray(members) &&
          members.some(k => { const d = target.resolve(k); return isDict(d) && d.has('T'); })) {
          // Scope existing defaults to the old children before adding siblings.
          // In particular a new unsigned field cannot inherit a signed /V.
          const original = edit(branch);
          for (const key of inherited) if (original.has(key)) {
            for (const member of members) {
              const child = target.resolve(member);
              if (isDict(child) && !edit(child).has(key)) edit(child).set(key, original.get(key)!);
            }
            original.delete(key);
          }
          const ref = isRef(entry) ? entry : allocate(branch);
          if (!isRef(entry)) kids[kids.indexOf(entry!)] = ref;
          updates.set(branch, append(node.children, updates.get(branch) ?? members, ref, path,
            [outputParent, node.partial].filter(Boolean).join('.')));
          continue;
        }
        const partial = availableCopyName(base, occupied, reserved);
        const outputPath = [outputParent, partial].filter(Boolean).join('.');
        const combined = this.merged.has(node.dict);
        const data: PdfDict = new Map();
        for (const [key, value] of node.dict) {
          if (key === 'Parent' || key === 'Kids' || key === 'T' || key === 'AA' || key === 'A' || key === 'Lock' || inherited.includes(key)) continue;
          if (!combined || fieldKeys.has(key)) data.set(key, value);
        }
        finishActions.push(() => {
          copyTriggers(node.dict, data, key => !combined || fieldTriggers.has(key));
          const rawLock = this.source.resolve(node.dict.get('Lock'));
          if (isDict(rawLock)) {
            const lock = new Map(rawLock);
            lock.delete('Fields');
            rewriteRefs(lock, remap);
            const fields = this.source.resolve(rawLock.get('Fields'));
            if (isArray(fields)) lock.set('Fields', bindings.list(this.source, fields));
            data.set('Lock', allocate(lock));
          }
        });
        const ref = allocate(data);
        fieldRefs.set(node.dict, ref);
        occupied.set(partial, ref);
        kids.push(ref);
        if (node.children.length) {
          rewriteRefs(data, remap);
          data.set('Kids', append(node.children, undefined, ref, path, outputPath));
        } else {
          bindings.add(path, outputPath);
          for (const [key, value] of node.defaults) data.set(key, value);
          const ft = this.source.resolve(data.get('FT'));
          if (isName(ft) && ft.name === 'Sig') {
            // Byte ranges authenticate the original file only.
            data.delete('V');
            data.delete('DV');
            const flags = target.resolve(acro.get('SigFlags'));
            acro.set('SigFlags', (typeof flags === 'number' ? flags : 0) | 1);
          }
          data.set('DA', copyDefaultAppearance(this.source, data.get('DA')!, aliases));
          const options = this.source.resolve(data.get('Opt'));
          const paired = isName(ft) && ft.name === 'Btn' && isArray(options);
          const exports: PdfObject[] = [];
          const widgetRefs: PdfRef[] = [];
          const states = new Set<string>();
          for (const [index, widget] of node.widgets.entries()) {
            for (const copy of this.occurrences.get(widget) ?? []) {
              copy.dict.set('Parent', ref);
              copy.dict.set('P', copy.page.output);
              widgets.push(copy.dict);
              finishActions.push(() => {
                copyTriggers(widget, copy.dict, key => !combined || !fieldTriggers.has(key), copy.page);
                const action = this.navigation.fieldAction(widget.get('A') ?? node.dict.get('A'), project, remap, copy.page);
                if (action) copy.dict.set('A', action);
              });
              if (!combined && widget.has('DA'))
                copy.dict.set('DA', copyDefaultAppearance(this.source, widget.get('DA')!, aliases));
              widgetRefs.push(copy.ref);
              if (paired) exports.push(options[index] ?? null);
              const ap = this.source.resolve(widget.get('AP'));
              const normal = isDict(ap) ? this.source.resolve(ap.get('N')) : null;
              if (isDict(normal)) for (const state of normal.keys()) states.add(state);
              const state = this.source.resolve(widget.get('AS'));
              if (isName(state)) states.add(state.name);
            }
          }
          if (paired) data.set('Opt', exports);
          const flags = this.source.resolve(data.get('Ff'));
          if (isName(ft) && ft.name === 'Btn' && typeof flags === 'number' && (flags & FF_RADIO) &&
            node.widgets.some(w => !this.occurrences.get(w)?.length)) {
            for (const key of ['V', 'DV']) {
              const value = this.source.resolve(data.get(key));
              if (isName(value) && !states.has(value.name)) data.set(key, name('Off'));
            }
          }
          rewriteRefs(data, remap);
          data.set('Kids', widgetRefs);
        }
        if (partial || node.dict.has('T')) data.set('T', { kind: 'string', bytes: encodePdfText(partial) });
        if (parent) data.set('Parent', parent);
      }
      return kids;
    };

    if (xfa?.rootNames && roots.length) {
      // Compose under the same indexed parent as the XFA template, while
      // retaining each original path for action and calculation rebinding.
      const fields = target.resolve(acro.get('Fields'));
      const existingRoot = isArray(fields) && fields[0];
      const root: PdfDict = isRef(existingRoot) ? target.resolve(existingRoot) as PdfDict
        : new Map([['T', { kind: 'string', bytes: encodePdfText('root[0]') }]]);
      const rootRef = isRef(existingRoot) ? existingRoot : allocate(root);
      updates.set(root, append(roots, root.get('Kids'), rootRef, [], 'root[0]', xfa.rootNames));
      acro.set('Fields', [rootRef]);
    } else acro.set('Fields', append(roots, acro.get('Fields')));
    for (const finish of finishActions) finish();
    const order = this.source.resolve(this.acro.get('CO'));
    if (isArray(order)) {
      const old = target.resolve(acro.get('CO'));
      const co = isArray(old) ? [...old] : [];
      for (const entry of order) {
        const field = this.source.resolve(entry);
        const ref = isDict(field) && fieldRefs.get(field);
        if (ref) co.push(ref);
      }
      if (co.length) acro.set('CO', co);
    }
    return () => {
      bindAppearanceResources(target, acro, aliases, widgets, allocate);
      for (const [dict, copy] of staged) {
        for (const key of inherited) if (copy.has(key)) dict.set(key, copy.get(key)!); else dict.delete(key);
      }
      for (const [branch, kids] of updates) branch.set('Kids', kids);
      if (isDict(existing)) for (const [k, v] of acro) existing.set(k, v);
      else target.catalog().set('AcroForm', allocate(acro));
    };
  }
}
