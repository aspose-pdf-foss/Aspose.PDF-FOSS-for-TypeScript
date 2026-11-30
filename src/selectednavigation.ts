import type { Document } from './document.js';
import { rewriteRefs } from './extractor.js';
import { decodePdfByteString } from './metadata.js';
import { flatNameNode, nameTreeEntries } from './nametree.js';
import { buildOutlineObjects, resolveNamedDest, walkOutlineItems, type OutlineItem, type OutlineTarget } from './outline.js';
import {
  isArray, isDict, isName, isRef, isStream, isString, ref, type PdfDict, type PdfObject, type PdfRef, type PdfString,
} from './types.js';

interface PageCopy { source: PdfDict; output: PdfRef }

/** Local targets in a single ExtractPages operation. Page identity and
 *  ordinary resource identity are different when a page is repeated. */
export class SelectedNavigation {
  private readonly first = new Map<PdfDict, PdfRef>();
  // A present but omitted target must still shadow a lower-priority spelling.
  private readonly legacyNames = new Map<string, boolean>();
  private readonly decodedNames = new Map<string, boolean>();
  private readonly exactNames = new Map<string, boolean>();
  private copiedNameTables = false;

  constructor(private readonly source: Document, pages: readonly PageCopy[],
    private readonly allocate: (object: PdfObject) => PdfRef) {
    for (const page of pages)
      if (!this.first.has(page.source)) this.first.set(page.source, page.output);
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
    // Merge imports fields without importing the source destination catalog.
    if (!this.copiedNameTables && (isName(dest) || isString(dest)))
      return this.explicit(resolveNamedDest(this.source, isName(dest) ? dest.name : dest.bytes));
    if (isName(dest))
      return (this.legacyNames.get(dest.name) ?? this.decodedNames.get(dest.name)) ? dest : undefined;
    if (isString(dest))
      return (this.exactNames.get(Buffer.from(dest.bytes).toString('hex')) ??
        this.legacyNames.get(decodePdfByteString(dest.bytes))) ? dest : undefined;
    return this.explicit(dest, current);
  }

  /** Field triggers may refer to other fields by name, or jump to a page. */
  fieldAction(raw: PdfObject | undefined, project: (action: PdfDict) => PdfDict | undefined, current?: PageCopy): PdfRef | undefined {
    const action = this.source.resolve(raw);
    if (!isDict(action)) return undefined;
    return this.action(action, r => r, current, new Map(), 1, true, project);
  }

  target(node: PdfDict, remap: (r: PdfRef) => PdfRef, current?: PageCopy): OutlineTarget | undefined {
    if (this.source.resolve(node.get('Dest')) !== null) {
      const dest = this.destination(node.get('Dest'), current);
      return dest === undefined ? undefined : ['Dest', dest];
    }
    const action = this.source.resolve(node.get('A'));
    if (!isDict(action)) return undefined;
    const copied = this.action(action, remap, current, new Map(), 1, current === undefined);
    return copied && ['A', copied];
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
      if (!portableOnly) rewriteRefs(copy, remap);
    }
    const output = this.allocate(copy);
    seen.set(action, output);
    const next = this.source.resolve(action.get('Next'));
    const successors: PdfRef[] = [];
    for (const entry of isArray(next) ? next : [next]) {
      const child = this.source.resolve(entry);
      if (!isDict(child)) continue;
      const result = this.action(child, remap, current, seen, depth + 1, portableOnly || local, project);
      if (result) successors.push(result);
    }
    if (successors.length) copy.set('Next', isArray(next) ? successors : successors[0]);
    return output;
  }

  copyCatalog(catalog: PdfDict, remap: (r: PdfRef) => PdfRef): void {
    this.copiedNameTables = true;
    const sourceCatalog = this.source.catalog();
    const names = this.source.resolve(sourceCatalog.get('Names'));
    if (isDict(names)) {
      const entries: [PdfString, PdfObject][] = [];
      for (const [key, value] of nameTreeEntries(this.source, names.get('Dests'))) {
        const dest = this.explicit(value);
        this.exactNames.set(Buffer.from(key.bytes).toString('hex'), !!dest);
        const decoded = decodePdfByteString(key.bytes);
        if (!this.decodedNames.has(decoded)) this.decodedNames.set(decoded, !!dest);
        if (dest) entries.push([key, dest]);
      }
      if (entries.length) catalog.set('Names', new Map([['Dests', this.allocate(flatNameNode(entries))]]));
    }
    const legacy = this.source.resolve(sourceCatalog.get('Dests'));
    if (isDict(legacy)) {
      const surviving: PdfDict = new Map();
      for (const [key, value] of legacy) {
        const dest = this.explicit(value);
        this.legacyNames.set(key, !!dest);
        if (dest) surviving.set(key, dest);
      }
      if (surviving.size) catalog.set('Dests', surviving);
    }
    const outlines = this.source.resolve(sourceCatalog.get('Outlines'));
    if (!isDict(outlines)) return;
    const targets = new Map<OutlineItem, OutlineTarget>();
    const items = walkOutlineItems(this.source, outlines, (item, node) => {
      const target = this.target(node, remap);
      if (target) targets.set(item, target);
      return !!target || !!item.Children?.length;
    });
    if (items.length) {
      const root = buildOutlineObjects(items, { targets, alloc: obj => this.allocate(obj).num });
      catalog.set('Outlines', ref(root));
    }
  }
}
