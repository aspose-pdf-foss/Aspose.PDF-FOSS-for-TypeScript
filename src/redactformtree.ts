import type { Document } from './document.js';
import type { Page } from './page.js';
import { UnsupportedFeatureError } from './errors.js';
import { numsArrays } from './numbertree.js';
import { isArray, isDict, isName, isRef, isStream, name, type PdfDict, type PdfObject, type PdfRef, type PdfStream } from './types.js';

const replacementKeys = ['ActualText', 'Alt', 'E'];

export interface FormPlacement {
  stream: PdfStream;
  entry: PdfObject;
  page: Page;
  path: readonly string[];
}

export interface FormTreeSplit {
  source: PdfStream;
  placements: readonly FormPlacement[];
  base: FormPlacement;
}

function ambiguous(reason: string): never {
  throw new UnsupportedFeatureError(`ambiguous tagged Form during redaction: ${reason}`);
}

interface Mark {
  dict: PdfDict;
  mcid: number;
  source: PdfStream;
}

interface Branch {
  dict: PdfDict;
  entry: PdfObject;
  kids: (Branch | Mark)[];
  /** Updating /Pg here cannot change the page of unrelated children. */
  exclusive: boolean;
}

function children(doc: Document, owner: PdfDict): PdfObject[] {
  const raw = owner.get('K');
  const kids = doc.resolve(raw);
  return isArray(kids) ? kids : raw == null ? [] : [raw];
}

function readNamespace(doc: Document, source: PdfStream, pages: ReadonlySet<PdfDict>, leaves: PdfObject[][]) {
  const key = doc.resolve(source.dict.get('StructParents'));
  if (typeof key !== 'number' || !Number.isSafeInteger(key) || key < 0)
    return ambiguous('invalid structure parent key');
  let slots: PdfObject[] | undefined;
  for (const nums of leaves) for (let i = 0; i < nums.length; i += 2) {
    if (doc.resolve(nums[i]) !== key) continue;
    const array = doc.resolve(nums[i + 1]);
    if (slots || !isArray(array)) return ambiguous('invalid parent-tree array');
    slots = array;
  }
  if (!slots) return ambiguous('missing parent-tree array');
  const owners = new Map<number, PdfDict>();
  for (const [mcid, slot] of slots.entries()) {
    if (slot === null) continue;
    const owner = doc.resolve(slot);
    if (!isDict(owner) || !owner.has('S')) return ambiguous('invalid MCID owner');
    owners.set(mcid, owner);
  }
  return { key, slots, owners, pages, marks: new Set<number>() };
}

/** Project the forward tree onto the Forms' MCRs. Each non-null parent-tree
 * slot must have exactly one corresponding forward edge, including when a
 * single element owns several MCIDs. A detached parent-tree owner can also
 * keep a contradictory forward edge reachable on Save. */
function inspectTree(doc: Document, sources: ReadonlyMap<PdfStream, ReadonlySet<PdfDict>>) {
  const tree = doc.GetStructTree();
  const parentTree = doc.resolve(tree?.Dict.get('ParentTree'));
  if (!tree?.Ref || !isDict(parentTree)) return ambiguous('missing structure parent tree');
  const leaves = numsArrays(doc, parentTree);
  const namespaces = new Map([...sources].map(([source, pages]) => [source, readNamespace(doc, source, pages, leaves)]));
  const keys = new Set<number>();
  for (const { key } of namespaces.values()) {
    if (keys.has(key)) return ambiguous('Form streams share a parent-tree key');
    keys.add(key);
  }
  const seen = new Set<PdfDict>();
  const repeated = new Set<PdfDict>();
  const selected = new Set<PdfDict>();
  function walk(dict: PdfDict, entry: PdfObject, inheritedPage: PdfObject | undefined, depth: number): Branch | undefined {
    doc.loadLimits.enforce('maxNestingDepth', depth, 'Form structure tree');
    if (seen.has(dict)) { repeated.add(dict); return; }
    seen.add(dict);
    const page = dict.has('Pg') ? doc.resolve(dict.get('Pg')) : inheritedPage;
    const kids: (Branch | Mark)[] = [];
    let exclusive = true;
    for (const raw of children(doc, dict)) {
      const kid = doc.resolve(raw);
      if (isDict(kid) && kid.has('S')) {
        const branch = walk(kid, raw, page, depth + 1);
        if (branch) {
          if (doc.resolve(kid.get('P')) !== dict || !isRef(raw)) return ambiguous('invalid element parent');
          kids.push(branch);
        }
        if (!branch?.exclusive) exclusive = false;
      } else if (isDict(kid)) {
        const stm = doc.resolve(kid.get('Stm'));
        const stmOwn = doc.resolve(kid.get('StmOwn'));
        const source = isStream(stm) && namespaces.has(stm) ? stm : stmOwn;
        const ns = isStream(source) ? namespaces.get(source) : undefined;
        if (!isStream(source) || !ns) { exclusive = false; continue; }
        const id = doc.resolve(kid.get('MCID'));
        const type = doc.resolve(kid.get('Type'));
        const pg = kid.has('Pg') ? doc.resolve(kid.get('Pg')) : page;
        if (!isName(type) || type.name !== 'MCR' || stm !== source || (kid.has('StmOwn') && stmOwn !== source) ||
            typeof id !== 'number' || ns.owners.get(id) !== dict || ns.marks.has(id) ||
            (pg !== undefined && (!isDict(pg) || !ns.pages.has(pg)))) return ambiguous('inconsistent marked-content reference');
        kids.push({ dict: kid, mcid: id, source });
        ns.marks.add(id);
      } else exclusive = false;
    }
    if (kids.length) {
      selected.add(dict);
      return { dict, entry, kids, exclusive };
    }
  }

  const root = walk(tree.Dict, tree.Ref, undefined, 1);
  for (const { marks, owners } of namespaces.values())
    if (marks.size !== owners.size) return ambiguous('unreachable MCID owner');
  for (const nums of leaves) for (let i = 1; i < nums.length; i += 2) {
    const value = doc.resolve(nums[i]);
    for (const slot of isArray(value) ? value : [value]) {
      const owner = doc.resolve(slot);
      if (isDict(owner) && !seen.has(owner) && walk(owner, slot, undefined, 1))
        return ambiguous('detached marked-content reference');
    }
  }
  for (const node of repeated) if (selected.has(node)) return ambiguous('element has multiple parents');

  // Keep the single /Document element as the common container of the draws.
  let container = root;
  let documentText = false;
  if (root?.kids.length === 1 && 'kids' in root.kids[0]) {
    const first = root.kids[0];
    const role = doc.resolve(first.dict.get('S'));
    if (isName(role) && tree.ResolveRole(role.name) === 'Document') {
      documentText = replacementKeys.some(k => first.dict.has(k));
      if (documentText && !first.exclusive)
        return ambiguous('Document replacement text spans unrelated content');
      container = first;
    }
  }
  const branches: Branch[] = [];
  for (const child of container?.kids ?? []) {
    if (!('kids' in child)) return ambiguous('content directly owned by the shared document root');
    branches.push(child);
  }
  return { namespaces, branches, container, documentText };
}

function bindMark(mark: PdfDict, placement: FormPlacement, page: PdfRef): void {
  mark.set('Stm', placement.entry);
  if (mark.has('StmOwn')) mark.set('StmOwn', placement.entry);
  mark.set('Pg', page);
}

function projectDraws(
  doc: Document, group: readonly FormTreeSplit[], inspection: ReturnType<typeof inspectTree>,
  nextKey: () => number, budget: { objects: number; slots: number },
) {
  const { placements, base } = group[0];
  const { namespaces, branches, container, documentText } = inspection;
  const splits = new Map(group.map(split => [split.source, split]));
  const owners = new Map<PdfStream, Map<number, PdfDict>>();
  for (const split of group) {
    const ns = namespaces.get(split.source)!;
    budget.slots += ns.slots.length * (placements.length - 1);
    owners.set(split.base.stream, ns.owners);
  }
  doc.loadLimits.enforce('maxContainerItems', budget.slots, 'new Form parent-tree slots');
  const entries = new Map<number, PdfObject>();
  const updates: (() => void)[] = [];
  const before: PdfDict[] = [], after: PdfDict[] = [];
  const copies: PdfDict[] = [];
  const copyRefs = new Map<PdfDict, PdfRef>();
  const parts: PdfDict[] = [];
  function stage(dict: PdfDict) {
    doc.loadLimits.enforce('maxObjects', ++budget.objects, 'redacted Form structure elements');
    copies.push(dict);
    return dict;
  }
  function copyText(from: PdfDict, to: PdfDict) {
    for (const k of replacementKeys) if (from.has(k)) to.set(k, from.get(k)!);
  }
  function copyBranch(branch: Branch, parent: PdfObject, index: number, pg: PdfRef): PdfDict {
    const copy = stage(new Map(branch.dict));
    copy.delete('ID');
    // The semantics pass walks /P before the new elements acquire refs.
    copy.set('P', parent);
    if (copy.has('Pg')) copy.set('Pg', pg);
    const kids: PdfObject[] = [];
    for (const kid of branch.kids) {
      if ('kids' in kid) kids.push(copyBranch(kid, copy, index, pg));
      else {
        const draw = splits.get(kid.source)!.placements[index];
        const mark = new Map(kid.dict);
        bindMark(mark, draw, pg);
        kids.push(mark);
        owners.get(draw.stream)!.set(kid.mcid, copy);
      }
    }
    const array = isArray(doc.resolve(branch.dict.get('K')));
    updates.push(() => {
      const refs = kids.map(k => isDict(k) ? copyRefs.get(k) ?? k : k);
      copy.set('K', array ? refs : refs[0]);
      if (isDict(parent) && copyRefs.has(parent)) copy.set('P', copyRefs.get(parent)!);
    });
    return copy;
  }

  const pg = doc.pageRef(base.page.Number);
  function bindBase(branch: Branch): void {
    if (branch.exclusive && branch.dict.has('Pg')) branch.dict.set('Pg', pg);
    for (const kid of branch.kids) {
      if ('kids' in kid) bindBase(kid);
      else bindMark(kid.dict, splits.get(kid.source)!.base, pg);
    }
  }
  const baseIndex = placements.indexOf(base);
  for (const [i, placement] of placements.entries()) {
    const pg = doc.pageRef(placement.page.Number);
    // A replacement on the single Document element applies once per draw.
    // Give each draw a Part to carry it while keeping Document's ID and role.
    let part: PdfDict | undefined;
    if (documentText) {
      part = stage(new Map<string, PdfObject>([['Type', name('StructElem')], ['S', name('Part')], ['Pg', pg]]));
      if (container!.dict.has('NS')) part.set('NS', container!.dict.get('NS')!);
      parts.push(part);
    }
    if (placement === base) {
      if (part) {
        const group = part;
        updates.push(() => {
          // If this draw was also edited, semantics already scrubbed the
          // original Document's text through the original owners' /P chains.
          copyText(container!.dict, group);
          group.set('K', branches.map(branch => branch.entry));
          for (const branch of branches) branch.dict.set('P', copyRefs.get(group)!);
        });
      }
      continue;
    }
    for (const split of group) {
      const draw = split.placements[i];
      const fresh = nextKey();
      const bindings = new Map<number, PdfDict>();
      const newSlots: PdfObject[] = namespaces.get(split.source)!.slots.map(() => null);
      entries.set(fresh, newSlots);
      owners.set(draw.stream, bindings);
      updates.push(() => {
        draw.stream.dict.set('StructParents', fresh);
        for (const [mcid, copy] of bindings) newSlots[mcid] = copyRefs.get(copy)!;
      });
    }
    const top = branches.map(branch => {
      const copy = copyBranch(branch, part ?? container!.entry, i, pg);
      copy.set('Pg', pg);
      return copy;
    });
    if (part) {
      const group = part;
      copyText(container!.dict, group);
      updates.push(() => group.set('K', top.map(dict => copyRefs.get(dict)!)));
    } else for (const copy of top) (i < baseIndex ? before : after).push(copy);
  }
  if (container) doc.loadLimits.enforce('maxContainerItems', parts.length ||
    children(doc, container.dict).length + before.length + after.length, 'redacted Form structure children');
  return { owners, entries, apply() {
    for (const copy of copies) copyRefs.set(copy, doc.allocObject(copy));
    for (const update of updates) update();
    for (const split of group) split.base.stream.dict.set('StructParents', namespaces.get(split.source)!.key);
    for (const branch of branches) {
      if (branch.exclusive) branch.dict.set('Pg', pg);
      bindBase(branch);
    }
    if (container && parts.length) {
      for (const part of parts) part.set('P', container.entry);
      for (const key of replacementKeys) container.dict.delete(key);
      container.dict.set('K', parts.map(part => copyRefs.get(part)!));
    } else if (container && branches.length) {
      // Read the live /K: another Form in this transaction may have added
      // siblings beside the same anchors since preparation.
      const kids: PdfObject[] = [];
      for (const raw of children(doc, container.dict)) {
        const child = doc.resolve(raw);
        if (child === branches[0].dict) for (const copy of before) kids.push(copyRefs.get(copy)!);
        kids.push(raw);
        if (child === branches.at(-1)!.dict) for (const copy of after) kids.push(copyRefs.get(copy)!);
      }
      container.dict.set('K', kids);
    }
  } };
}

function nestedIn(outer: FormTreeSplit, inner: FormTreeSplit): boolean {
  if (outer.placements.length !== inner.placements.length ||
      outer.placements.indexOf(outer.base) !== inner.placements.indexOf(inner.base)) return false;
  return outer.placements.every((parent, i) => {
    const child = inner.placements[i];
    return parent.page.Dict === child.page.Dict &&
      parent.path.length < child.path.length && parent.path.every((name, j) => name === child.path[j]);
  });
}

/** Project nested Forms together only when every invocation has a matching
 * enclosing invocation. Equal counts alone cannot identify the logical draw. */
function inspectGroups(doc: Document, splits: readonly FormTreeSplit[]) {
  const groups: FormTreeSplit[][] = [];
  const byPath = new Map<string, { split: FormTreeSplit; group: FormTreeSplit[] }>();
  const pathKey = (page: Page, path: readonly string[]) => JSON.stringify([page.Number, path]);
  const ordered = [...splits].sort((a, b) => a.placements[0].path.length - b.placements[0].path.length);
  for (const split of ordered) {
    const { page, path } = split.placements[0];
    let group: FormTreeSplit[] | undefined;
    for (let i = path.length - 1; i > 0; i--) {
      const parent = byPath.get(pathKey(page, path.slice(0, i)));
      if (parent && nestedIn(parent.split, split)) { group = parent.group; break; }
    }
    if (!group) groups.push(group = []);
    group.push(split);
    byPath.set(pathKey(page, path), { split, group });
  }
  const claimed = new Set<PdfDict>();
  return groups.map(group => {
    const pages = new Map(group.map(split =>
      [split.source, new Set(split.placements.map(p => p.page.Dict))]));
    const inspection = inspectTree(doc, pages);
    for (const branch of inspection.branches) {
      if (claimed.has(branch.dict)) return ambiguous('overlapping logical elements have unmatched Form draws');
      claimed.add(branch.dict);
    }
    return { group, inspection };
  });
}

export function planFormTreeSplits(doc: Document, splits: readonly FormTreeSplit[], nextKey: () => number) {
  const owners = new Map<PdfStream, Map<number, PdfDict>>();
  const entries = new Map<number, PdfObject>();
  const actions: (() => void)[] = [];
  const budget = { objects: 0, slots: 0 };
  for (const _ of doc.objectEntries()) budget.objects++;
  for (const { group, inspection } of inspectGroups(doc, splits)) {
    const plan = projectDraws(doc, group, inspection, nextKey, budget);
    for (const [stream, binding] of plan.owners) owners.set(stream, binding);
    for (const [key, slots] of plan.entries) entries.set(key, slots);
    actions.push(plan.apply);
  }
  return { owners, entries, apply() { for (const action of actions) action(); } };
}
