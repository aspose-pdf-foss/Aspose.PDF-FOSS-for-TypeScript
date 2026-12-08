import type { Document } from './document.js';
import type { Page } from './page.js';
import { UnsupportedFeatureError } from './errors.js';
import { numsArrays } from './numbertree.js';
import { isArray, isDict, isStream, type PdfDict, type PdfObject, type PdfStream } from './types.js';
import { visitContent, type Rect } from './text.js';
import { planFormTreeSplits, type FormPlacement, type FormTreeSplit } from './redactformtree.js';
import { inspectRedactionPlacements, privatizeFormDraws } from './redactformplacements.js';

function childForm(doc: Document, resources: PdfDict | undefined, key: string) {
  const objects = doc.resolve(resources?.get('XObject'));
  const entry = isDict(objects) ? objects.get(key) : undefined;
  const stream = doc.resolve(entry);
  if (!entry || !isStream(stream)) return undefined;
  const local = doc.resolve(stream.dict.get('Resources'));
  return { entry, stream, resources: isDict(local) ? local : resources };
}

/** Redaction may rename Do operands and remove glyph and image operators.
 * The Form draws themselves remain in execution order, even inside a renamed caller. */
function draws(doc: Document, view: Page, page = view): FormPlacement[] {
  const found: FormPlacement[] = [];
  let resources = view.Resources;
  visitContent(doc, view, {
    enterForm(name, stream, addr) {
      const caller = resources;
      const binding = childForm(doc, caller, name);
      if (!binding || binding.stream !== stream) throw new UnsupportedFeatureError('unresolved Form placement');
      found.push({ page, stream, entry: binding.entry, path: [...addr.path, name] });
      resources = binding.resources;
      return () => { resources = caller; };
    },
  });
  return found;
}

/** Skip unrelated pages without decoding their contents. An inherited resource
 * dictionary is already in the search when its resource-less Form is reached. */
function mayDraw(doc: Document, page: Page, candidates: Set<PdfStream>): boolean {
  const pending = [page.Resources];
  const seen = new Set<PdfDict>();
  while (pending.length) {
    const objects = doc.resolve(pending.pop()?.get('XObject'));
    if (!isDict(objects) || seen.has(objects)) continue;
    seen.add(objects);
    for (const entry of objects.values()) {
      const stream = doc.resolve(entry);
      if (!isStream(stream)) continue;
      if (candidates.has(stream)) return true;
      const local = doc.resolve(stream.dict.get('Resources'));
      if (isDict(local)) pending.push(local);
    }
  }
  return false;
}

interface DrawPage {
  page: Page; draft?: Page; before: FormPlacement[]; after: FormPlacement[];
}

/** Predict the stream identities that COW gives selected paths, including
 * their callers. Preflight can then run the very same structure/key planner
 * without registering any provisional streams in the live document. */
function predictCopies(record: DrawPage, ordinals: ReadonlySet<number>): void {
  const ancestors: number[] = [];
  const changed = new Set<number>();
  for (const [i, draw] of record.after.entries()) {
    ancestors.length = draw.path.length - 1;
    ancestors.push(i);
    if (ordinals.has(i)) for (const parent of ancestors) changed.add(parent);
  }
  record.after = record.after.map((draw, i) => changed.has(i) ? { ...draw, stream: { ...draw.stream } } : draw);
}

function editedForms(doc: Document, page: Page, edited: Page | undefined, predicted: ReadonlySet<number>) {
  const before = draws(doc, page);
  const target: DrawPage = { page, draft: edited, before, after: edited ? draws(doc, edited, page) : before };
  if (!edited) predictCopies(target, predicted);
  // Semantic hits used the paths in the content-edit draft. Giving another
  // draw a private caller can rename that caller for an already-edited draw.
  const semanticPaths = target.after.map(draw => draw.path);
  const records = new Map<PdfDict, DrawPage>([[page.Dict, target]]);
  const pages = doc.Pages;
  for (;;) {
    const groups = new Map<PdfStream, FormPlacement[]>();
    const candidates = new Set<PdfStream>();
    for (const record of records.values()) {
      if (record.before.length !== record.after.length) throw new UnsupportedFeatureError('Form draw order changed during redaction');
      for (const [i, draw] of record.before.entries()) {
        if (draw.stream === record.after[i].stream) continue;
        groups.set(draw.stream, []);
        if (draw.stream.dict.has('StructParents') || draw.stream.dict.has('StructParent')) candidates.add(draw.stream);
      }
    }
    const seen = new Set<PdfStream>();
    let anotherPass = false;
    for (const live of pages) {
      let record = records.get(live.Dict);
      if (!record) {
        if (!candidates.size || !mayDraw(doc, live, candidates)) continue;
        const before = draws(doc, live);
        records.set(live.Dict, record = { page: live, before, after: before });
      }
      const extra = new Set<number>();
      for (const [i, draw] of record.before.entries()) {
        const dest = record.after[i];
        groups.get(draw.stream)?.push(dest);
        if (!candidates.has(draw.stream)) continue;
        if (seen.has(dest.stream)) extra.add(i);
        seen.add(dest.stream);
      }
      if (!extra.size) continue;
      if (edited) {
        const draft = record.draft ??= live.copyForContentEdit();
        privatizeFormDraws(doc, draft, extra);
        const after = draws(doc, draft, live);
        if (after.length !== record.before.length || [...extra].some(i => after[i].stream === record!.after[i].stream))
          throw new UnsupportedFeatureError('could not isolate a repeated Form draw');
        record.after = after;
      } else predictCopies(record, extra);
      // Copying a nested draw can also split its enclosing tagged Form.
      anotherPass = true;
    }
    if (!anotherPass) return { groups, records, target, semanticPaths };
  }
}

/** Preserve every existing key, including indirect values and sparse arrays.
 * Flatten a /Kids number tree only when there is a new namespace to insert. */
function planParentKeys(doc: Document, root: PdfDict) {
  const tree = doc.resolve(root.get('ParentTree'));
  if (!isDict(tree)) throw new UnsupportedFeatureError('missing Form structure parent tree');
  const entries = new Map<number, PdfObject>();
  let next = Number(doc.resolve(root.get('ParentTreeNextKey')) ?? 0);
  for (const nums of numsArrays(doc, tree)) {
    for (let i = 0; i < nums.length; i += 2) {
      const key = doc.resolve(nums[i]);
      if (typeof key !== 'number' || !Number.isSafeInteger(key) || key < 0 ||
          entries.has(key) || nums[i + 1] === undefined)
        throw new UnsupportedFeatureError('invalid structure parent tree keys');
      entries.set(key, nums[i + 1]);
      next = Math.max(next, key + 1);
    }
  }
  return {
    entries,
    nextKey() {
      if (!Number.isSafeInteger(next + 1) || next < 0) throw new UnsupportedFeatureError('invalid next structure key');
      return next++;
    },
    apply() {
      tree.set('Nums', [...entries].sort(([a], [b]) => a - b).flatMap(([k, v]) => [k, v]));
      tree.delete('Kids'); tree.delete('Limits');
      root.set('ParentTreeNextKey', next);
    },
  };
}

function mcrPage(doc: Document, item: PdfDict, parent: PdfDict): PdfObject | undefined {
  if (item.has('Pg')) return doc.resolve(item.get('Pg'));
  let node: PdfObject | undefined = parent;
  const seen = new Set<PdfDict>();
  while (isDict(node) && !seen.has(node)) {
    if (node.has('Pg')) return doc.resolve(node.get('Pg'));
    seen.add(node);
    doc.loadLimits.enforce('maxNestingDepth', seen.size, 'structure tree');
    node = doc.resolve(node.get('P'));
  }
  return doc.Pages.length === 1 ? doc.Pages[0].Dict : undefined;
}

/** Stage references before publishing the edited page. A full save follows
 * /MCR /Stm just as it follows /Resources, even for an untouched MCID in a
 * partially redacted Form. Rebind a unique draw and split shared ownership. */
export function planRedactedFormBindings(
  doc: Document, page: Page, edited: Page, paths: readonly (readonly string[])[],
) {
  return planBindings(doc, page, edited, paths.length > 0, new Set());
}

export function preflightRedactionPlacements(doc: Document, page: Page, rects: readonly Rect[]): void {
  const { affectedOrdinals } = inspectRedactionPlacements(doc, page, rects);
  const predicted = new Set<number>();
  for (const draws of affectedOrdinals.values()) for (const index of draws) predicted.add(index);
  if (predicted.size) planBindings(doc, page, undefined, true, predicted);
}

function planBindings(doc: Document, page: Page, edited: Page | undefined, changed: boolean, predicted: ReadonlySet<number>) {
  const privateOwners = new Map<string, Map<number, PdfDict>>();
  const actions: (() => void)[] = [];
  const result = { privateOwners, apply: () => { for (const action of actions) action(); } };
  const changes: { item: PdfDict; field: string; replacement: PdfObject }[] = [];
  const root = doc.GetStructTree()?.Dict;
  if (!root || !changed) return result;
  const { groups, records, target, semanticPaths } = editedForms(doc, page, edited, predicted);
  const unique = new Map<PdfStream, FormPlacement>();
  const splits: FormTreeSplit[] = [];
  for (const [source, occurrences] of groups) {
    if (occurrences.length === 1) {
      unique.set(source, occurrences[0]);
      continue;
    }
    if (!source.dict.has('StructParents')) {
      if (source.dict.has('StructParent')) throw new UnsupportedFeatureError('repeated object-level Form structure parent');
      // An untagged stream usually has no MCR. Refuse an inconsistent MCR
      // below if one actually names such a split stream.
      continue;
    }
    const base = occurrences.find(draw => draw.stream === source) ?? occurrences[0];
    splits.push({ source, placements: occurrences, base });
  }
  if (splits.length) {
    const keys = planParentKeys(doc, root);
    const plan = planFormTreeSplits(doc, splits, keys.nextKey);
    for (const [key, slots] of plan.entries) keys.entries.set(key, slots);
    doc.loadLimits.enforce('maxContainerItems', keys.entries.size * 2, 'redacted Form parent tree');
    for (const [i, draw] of target.after.entries()) {
      const owners = plan.owners.get(draw.stream);
      if (owners) privateOwners.set(JSON.stringify(semanticPaths[i]), owners);
    }
    actions.push(plan.apply, keys.apply);
  }
  if (!groups.size) return result;

  const pending = [root];
  const parentTree = doc.resolve(root.get('ParentTree'));
  if (isDict(parentTree)) {
    // A parent-tree binding can keep an owner reachable independently of /K.
    for (const nums of numsArrays(doc, parentTree)) {
      for (let i = 1; i < nums.length; i += 2) {
        const entry = doc.resolve(nums[i]);
        for (const ref of isArray(entry) ? entry : [entry]) {
          const owner = doc.resolve(ref);
          if (isDict(owner)) pending.push(owner);
        }
      }
    }
  }
  const seen = new Set<PdfDict>();
  while (pending.length) {
    const owner = pending.pop()!;
    if (seen.has(owner)) continue;
    seen.add(owner);
    const kids = doc.resolve(owner.get('K'));
    for (const kid of isArray(kids) ? kids : [kids]) {
      const item = doc.resolve(kid);
      if (!isDict(item)) continue;
      if (item.has('S')) pending.push(item);
      for (const field of ['Stm', 'StmOwn']) {
        const old = doc.resolve(item.get(field));
        if (!isStream(old) || !groups.has(old)) continue;
        const replacement = unique.get(old);
        if (!replacement && old.dict.has('StructParents')) continue; // handled by the split plan
        if (!replacement || mcrPage(doc, item, owner) !== replacement.page.Dict)
          throw new UnsupportedFeatureError('ambiguous tagged Form reference during redaction');
        changes.push({ item, field, replacement: replacement.entry });
      }
    }
  }
  actions.push(() => { for (const { item, field, replacement } of changes) item.set(field, replacement); });
  for (const record of records.values()) {
    const draft = record.draft;
    if (!draft || record.page.Dict === page.Dict) continue;
    actions.push(() => {
      for (const key of ['Resources', 'Contents']) record.page.Dict.set(key, draft.Dict.get(key)!);
    });
  }
  return result;
}
