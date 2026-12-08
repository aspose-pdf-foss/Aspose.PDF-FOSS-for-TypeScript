import type { Document } from './document.js';
import { rewriteRefs } from './extractor.js';
import type { CopiedFieldNames } from './formcopyactions.js';
import { availableCopyName } from './formcopyresources.js';
import { decodePdfByteString } from './metadata.js';
import { flatNameNode, nameTreeEntries } from './nametree.js';
import type { StructureTargets } from './structpreserve.js';
import { buildOutlineObjects, resolveNamedDest, walkOutlineItems, type OutlineItem, type OutlineTarget } from './outline.js';
import {
  isArray, isDict, isName, isRef, isStream, isString, name, ref, type PdfDict, type PdfObject, type PdfRef, type PdfString,
} from './types.js';

interface PageCopy { source: PdfDict; output: PdfRef }

/** Accumulate in input order and build the output trees once, after all
 * source-local references have been resolved against their own page maps. */
export class NavigationCatalog {
  readonly entries: [PdfString, PdfObject][] = [];
  readonly legacy: PdfDict = new Map();
  readonly items: OutlineItem[] = [];
  readonly targets = new Map<OutlineItem, OutlineTarget>();
  readonly structureElements = new Map<OutlineItem, PdfRef>();
  readonly structureTargets: StructureTargets = new Map();
  private readonly occupied = new Map<string, true>();

  reserve(names: Set<string>): Map<string, string> {
    const aliases = new Map<string, string>();
    for (const original of names) {
      const key = availableCopyName(original, this.occupied, names);
      this.occupied.set(key, true);
      if (key !== original) aliases.set(original, key);
    }
    return aliases;
  }

  publish(doc: Document, allocate: (object: PdfObject) => PdfRef): void {
    const catalog = doc.catalog();
    if (this.entries.length) {
      const existing = doc.resolve(catalog.get('Names'));
      const names: PdfDict = isDict(existing) ? existing : new Map();
      names.set('Dests', allocate(flatNameNode(this.entries)));
      if (!isDict(existing)) catalog.set('Names', names);
    }
    if (this.legacy.size) catalog.set('Dests', this.legacy);
    if (this.items.length) catalog.set('Outlines', ref(buildOutlineObjects(this.items, {
      targets: this.targets, structureElements: this.structureElements, alloc: obj => allocate(obj).num,
    })));
  }
}

/** Append the collision suffix in the original byte encoding. Two keys
 * that decode alike may have different bytes and lead to different pages. */
function renameKey(key: PdfString, aliases: ReadonlyMap<string, string>): PdfString {
  const original = decodePdfByteString(key.bytes);
  const renamed = aliases.get(original);
  if (renamed === undefined) return key;
  const suffix = renamed.slice(original.length);
  if (key.bytes[0] !== 0xfe || key.bytes[1] !== 0xff)
    return { kind: 'string', bytes: Buffer.concat([key.bytes, Buffer.from(suffix, 'ascii')]) };
  const end = key.bytes.length - key.bytes.length % 2;
  return { kind: 'string', bytes: Buffer.concat([
    key.bytes.subarray(0, end), Buffer.from(suffix, 'utf16le').swap16(), key.bytes.subarray(end),
  ]) };
}

/** Resolve one input's navigation. Page identity and ordinary resource
 * identity are different when a page is repeated in a selection. */
export class SelectedNavigation {
  fieldBindings?: CopiedFieldNames;
  private readonly first = new Map<PdfDict, PdfRef>();
  // A present but omitted target must still shadow a lower-priority spelling.
  private readonly legacyNames = new Map<string, boolean>();
  private readonly decodedNames = new Map<string, boolean>();
  private readonly exactNames = new Map<string, boolean>();
  private copiedNameTables = false;
  private aliases = new Map<string, string>();

  constructor(private readonly source: Document, pages: readonly PageCopy[],
    private readonly allocate: (object: PdfObject) => PdfRef, private readonly wholeMerge?: NavigationCatalog) {
    // Element numbers belong to this input occurrence, even for Merge(doc, doc).
    wholeMerge?.structureTargets.clear();
    for (const page of pages)
      if (!this.first.has(page.source)) this.first.set(page.source, page.output);
  }

  private bindElement(raw: PdfObject | undefined, bind: (cloned: PdfRef) => void): boolean {
    if (!this.wholeMerge || !isRef(raw)) return false;
    const element = this.source.resolve(raw);
    if (!isDict(element) || !element.has('S')) return false;
    const targets = this.wholeMerge.structureTargets;
    const bindings = targets.get(raw.num);
    if (bindings) bindings.push(bind);
    else targets.set(raw.num, [bind]);
    return true;
  }

  private bindStructureArray(raw: PdfObject | undefined, bind: (array: PdfObject[]) => void): boolean {
    const dest = this.source.resolve(raw);
    if (!isArray(dest)) return false;
    const view = dest.slice(1).map(v => this.source.resolve(v));
    if (!view.every(v => v === null || typeof v === 'number' || isName(v))) return false;
    return this.bindElement(dest[0], ref => bind([ref, ...view]));
  }

  private catalogDestination(raw: PdfObject, publish: (dest: PdfObject) => void): boolean {
    const page = this.explicit(raw);
    const value = this.source.resolve(raw);
    if (this.wholeMerge && isDict(value) && value.has('SD')) {
      const pair: PdfDict = new Map();
      if (page) pair.set('D', page);
      if (this.bindStructureArray(value.get('SD'), dest => {
        pair.set('SD', dest);
        if (!page) publish(pair);
      })) {
        if (page) publish(pair);
        return true;
      }
    }
    if (!page) return !!this.wholeMerge && this.bindStructureArray(value, publish);
    publish(page);
    return true;
  }

  private explicit(value: PdfObject | undefined, current?: PageCopy): PdfObject[] | undefined {
    let dest = this.source.resolve(value);
    if (isDict(dest)) dest = this.source.resolve(dest.get('D'));
    if (!isArray(dest)) return undefined;
    const page = this.source.resolve(dest[0]);
    if (!isDict(page)) return undefined;
    const target = page === current?.source ? current.output : this.first.get(page);
    if (!target) return undefined;
    // Destination operands are scalar values. Resolve indirect coordinates
    // without following page dictionaries through the resource copier.
    const view = dest.slice(1).map(v => this.source.resolve(v));
    if (!view.every(v => v === null || typeof v === 'number' || isName(v))) return undefined;
    return [target, ...view];
  }

  private destination(value: PdfObject | undefined, current?: PageCopy): PdfObject | undefined {
    const dest = this.source.resolve(value);
    // Append/InsertPages import fields without importing the destination catalog.
    if (!this.copiedNameTables && (isName(dest) || isString(dest)))
      return this.explicit(resolveNamedDest(this.source, isName(dest) ? dest.name : dest.bytes));
    if (isName(dest))
      return (this.legacyNames.get(dest.name) ?? this.decodedNames.get(dest.name)) ? name(this.aliases.get(dest.name) ?? dest.name) : undefined;
    if (isString(dest))
      return (this.exactNames.get(Buffer.from(dest.bytes).toString('hex')) ??
        this.legacyNames.get(decodePdfByteString(dest.bytes))) ? renameKey(dest, this.aliases) : undefined;
    return this.explicit(dest, current);
  }

  /** Field triggers may refer to other fields by name, or jump to a page. */
  fieldAction(raw: PdfObject | undefined, project: (action: PdfDict) => PdfDict | undefined, current?: PageCopy): PdfRef | undefined {
    const action = this.source.resolve(raw);
    if (!isDict(action)) return undefined;
    return this.action(action, r => r, current, new Map(), 1, true, project);
  }

  copyTarget(node: PdfDict, remap: (r: PdfRef) => PdfRef, write: (target: OutlineTarget) => void, current?: PageCopy): void {
    const raw = this.source.resolve(node.get('Dest'));
    if (raw !== null) {
      const dest = this.destination(raw, current);
      if (dest !== undefined) write(['Dest', dest]);
      else if (this.wholeMerge) this.bindStructureArray(raw, array => write(['Dest', array]));
      return;
    }
    const action = this.source.resolve(node.get('A'));
    if (!isDict(action)) return;
    const copied = this.action(action, remap, current, new Map(), 1, current === undefined && !this.wholeMerge);
    if (copied) write(['A', copied]);
  }

  copyAdditionalActions(original: PdfDict, output: PdfDict, remap: (r: PdfRef) => PdfRef, current: PageCopy): void {
    const triggers = this.source.resolve(original.get('AA'));
    if (!isDict(triggers)) return;
    const copied: PdfDict = new Map();
    const seen = new Map<PdfDict, PdfRef>();
    for (const [event, raw] of triggers) {
      const action = this.source.resolve(raw);
      if (!isDict(action)) continue;
      const target = this.action(action, remap, current, seen, 1, false);
      if (target) copied.set(event, target);
    }
    if (copied.size) output.set('AA', copied);
  }

  private action(action: PdfDict, remap: (r: PdfRef) => PdfRef, current: PageCopy | undefined,
    seen: Map<PdfDict, PdfRef>, depth: number, portableOnly: boolean,
    project?: (action: PdfDict) => PdfDict | undefined): PdfRef | undefined {
    const previous = seen.get(action);
    if (previous) return previous;
    this.source.loadLimits.enforce('maxNestingDepth', depth, 'action chain');
    const kind = this.source.resolve(action.get('S'));
    const local = isName(kind) && kind.name === 'GoTo';
    const projected = local ? undefined : project?.(action);
    const copy: PdfDict = projected ?? new Map();
    if (local) {
      const dest = this.destination(action.get('D'), current);
      if (dest === undefined) return undefined;
      copy.set('S', kind);
      copy.set('D', dest);
      if (this.wholeMerge && action.has('SD')) {
        const sd = this.source.resolve(action.get('SD'));
        if (isString(sd) || isName(sd)) {
          const named = this.destination(sd);
          if (named) copy.set('SD', named);
        } else this.bindStructureArray(sd, array => copy.set('SD', array));
      }
    } else if (!projected) {
      for (const [key, operand] of action) {
        if (key === 'Next') continue;
        if (portableOnly) {
          // A bookmark can point outside the selection through e.g. Hide /T
          // -> annotation -> /P. Only carry self-contained action operands.
          const raw = this.source.resolve(operand);
          const values = isArray(raw) ? raw.map(v => this.source.resolve(v)) : [raw];
          if (values.some(v => isRef(v) || isDict(v) || isStream(v) || isArray(v))) return undefined;
          copy.set(key, isArray(raw) ? values : raw);
        } else copy.set(key, operand);
      }
      if (!portableOnly) {
        this.fieldBindings?.rebindNavigation(this.source, action, copy);
        rewriteRefs(copy, remap);
      }
    }
    const output = this.allocate(copy);
    seen.set(action, output);
    const next = this.source.resolve(action.get('Next'));
    const successors: PdfRef[] = [];
    for (const entry of isArray(next) ? next : [next]) {
      const child = this.source.resolve(entry);
      if (!isDict(child)) continue;
      const result = this.action(child, remap, current, seen, depth + 1, portableOnly || (local && !this.wholeMerge), project);
      if (result) successors.push(result);
    }
    if (successors.length) copy.set('Next', isArray(next) ? successors : successors[0]);
    return output;
  }

  copyDestinations(catalog: NavigationCatalog): void {
    this.copiedNameTables = true;
    const sourceCatalog = this.source.catalog();
    const names = this.source.resolve(sourceCatalog.get('Names'));
    const entries = isDict(names) ? [...nameTreeEntries(this.source, names.get('Dests'))] : [];
    const legacy = this.source.resolve(sourceCatalog.get('Dests'));
    const reserved = new Set(entries.map(([key]) => decodePdfByteString(key.bytes)));
    if (isDict(legacy)) for (const key of legacy.keys()) reserved.add(key);
    this.aliases = catalog.reserve(reserved);
    for (const [key, value] of entries) {
      const kept = this.catalogDestination(value, dest => catalog.entries.push([renameKey(key, this.aliases), dest]));
      this.exactNames.set(Buffer.from(key.bytes).toString('hex'), kept);
      const decoded = decodePdfByteString(key.bytes);
      if (!this.decodedNames.has(decoded)) this.decodedNames.set(decoded, kept);
    }
    if (isDict(legacy)) {
      for (const [key, value] of legacy) {
        const kept = this.catalogDestination(value, dest => catalog.legacy.set(this.aliases.get(key) ?? key, dest));
        this.legacyNames.set(key, kept);
      }
    }
  }

  copyOutlines(catalog: NavigationCatalog, remap: (r: PdfRef) => PdfRef): void {
    const outlines = this.source.resolve(this.source.catalog().get('Outlines'));
    if (!isDict(outlines)) return;
    const items = walkOutlineItems(this.source, outlines, (item, node) => {
      this.copyTarget(node, remap, target => catalog.targets.set(item, target));
      if (this.wholeMerge) this.bindElement(node.get('SE'), ref => catalog.structureElements.set(item, ref));
      return !!this.wholeMerge || catalog.targets.has(item) || !!item.Children?.length;
    });
    for (const item of items) catalog.items.push(item);
  }
}
