import type { Document } from './document.js';
import type { Page } from './page.js';
import { UnsupportedFeatureError } from './errors.js';
import { numsArrays } from './numbertree.js';
import { isArray, isDict, isStream, type PdfDict, type PdfObject, type PdfStream } from './types.js';

function childForm(doc: Document, resources: PdfDict | undefined, key: string) {
  const objects = doc.resolve(resources?.get('XObject'));
  const entry = isDict(objects) ? objects.get(key) : undefined;
  const stream = doc.resolve(entry);
  if (!entry || !isStream(stream)) return undefined;
  const local = doc.resolve(stream.dict.get('Resources'));
  return { entry, stream, resources: isDict(local) ? local : resources };
}

/** Match by stream identity. Both the deepest edited stream and each enclosing
 * Form on its COW path can be the target of an MCR's /Stm. */
function editedForms(doc: Document, page: Page, edited: Page, paths: readonly (readonly string[])[]) {
  const forms = new Map<PdfStream, Map<PdfStream, PdfObject>>();
  for (const path of paths) {
    let before = page.Resources;
    let after = edited.Resources;
    for (const key of path) {
      const old = childForm(doc, before, key);
      const current = childForm(doc, after, key);
      if (!old || !current) break;
      if (old.stream !== current.stream) {
        let copies = forms.get(old.stream);
        if (!copies) { copies = new Map(); forms.set(old.stream, copies); }
        copies.set(current.stream, current.entry);
      }
      before = old.resources;
      after = current.resources;
    }
  }
  return forms;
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
 * partially redacted Form. Keep the existing MCR and parent-tree slot. */
export function planRedactedFormBindings(
  doc: Document, page: Page, edited: Page, paths: readonly (readonly string[])[],
): () => void {
  const changes: { item: PdfDict; field: string; replacement: PdfObject }[] = [];
  const root = doc.GetStructTree()?.Dict;
  if (!root || paths.length === 0) return () => {};
  const forms = editedForms(doc, page, edited, paths);
  if (!forms.size) return () => {};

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
        const copies = isStream(old) ? forms.get(old) : undefined;
        if (!copies) continue;
        // A stream shared across tagged pages, or split into several copies
        // on this page, cannot assign one parent-tree namespace to each copy.
        if (copies.size !== 1 || mcrPage(doc, item, owner) !== page.Dict)
          throw new UnsupportedFeatureError('ambiguous tagged Form reference during redaction');
        changes.push({ item, field, replacement: copies.values().next().value! });
      }
    }
  }
  return () => { for (const { item, field, replacement } of changes) item.set(field, replacement); };
}
