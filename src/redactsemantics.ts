import type { Document } from './document.js';
import type { Page } from './page.js';
import type { EditableContent } from './editcontent.js';
import type { ContentOp } from './content.js';
import { isArray, isDict, isName, isStream, name, type PdfDict, type PdfObject } from './types.js';
import { ensureOwnSubdict, ensureUnsharedResources, freshKey } from './pagecontent.js';
import { visitResourceReferences } from './formedit.js';

const textKeys = ['ActualText', 'Alt', 'E'];

export function redactionResourceScope(doc: Document, page: Page, path: readonly string[]) {
  let resources = page.Resources;
  let length = 0;
  for (let i = 0; i < path.length; i++) {
    const objects = doc.resolve(resources?.get('XObject'));
    const form = isDict(objects) ? doc.resolve(objects.get(path[i])) : undefined;
    const local = isStream(form) ? doc.resolve(form.dict.get('Resources')) : undefined;
    if (isDict(local)) { resources = local; length = i + 1; }
  }
  return { resources, path: path.slice(0, length) };
}

/** An unrelated page need not parse any stream. Start at its resources and
 * appearances; ignore stream payloads and follow shared dictionaries by identity. */
function mayUseLists(doc: Document, page: Page, lists: ReadonlySet<PdfDict>): boolean {
  const pending: (PdfObject | undefined)[] = [page.Resources];
  const annots = doc.resolve(page.Dict.get('Annots'));
  if (isArray(annots)) for (const entry of annots) {
    const annot = doc.resolve(entry);
    if (isDict(annot)) pending.push(annot.get('AP'));
  }
  const seen = new Set<PdfDict | PdfObject[]>();
  while (pending.length) {
    const object = doc.resolve(pending.pop());
    const container = isStream(object) ? object.dict : object;
    if (isDict(container) && lists.has(container)) return true;
    if ((!isDict(container) && !isArray(container)) || seen.has(container)) continue;
    seen.add(container);
    for (const child of container.values()) pending.push(child);
  }
  return false;
}

/** Hold structure edits until content surgery succeeds. Named property lists
 * can contain indirect objects, so the scrubbed copy remains a resource. */
export class RedactionSemantics {
  private readonly hits = new Map<string, { path: string; key: number; mcid: number }>();
  private readonly bindings = new Map<string, { replacements: Map<string, string>; properties: PdfDict }>();
  private readonly replaced = new Set<PdfDict>();
  private readonly tree;

  constructor(private readonly doc: Document, private readonly page: Page, private readonly ec: EditableContent) {
    this.tree = doc.GetStructTree();
  }

  affected(props: PdfDict, owner: PdfDict, path: readonly string[]): boolean {
    const mcid = this.doc.resolve(props.get('MCID'));
    const key = this.doc.resolve(owner.get('StructParents'));
    if (typeof mcid === 'number' && typeof key === 'number') {
      this.hits.set(JSON.stringify([path, key, mcid]), { path: JSON.stringify(path), key, mcid });
    }
    return textKeys.some(key => props.has(key));
  }

  rewrite(op: ContentOp, props: PdfDict, path: readonly string[]): ContentOp {
    const clean = new Map(props);
    for (const key of textKeys) clean.delete(key);
    const operand = op.operands[1];
    if (!isName(operand)) return { ...op, operands: [op.operands[0], clean] };
    this.replaced.add(props);

    // A resource-less Form looks names up in its caller. Install the new
    // binding in that same namespace so its other inherited names still work.
    const owner = redactionResourceScope(this.doc, this.page, path).path;
    const id = JSON.stringify(owner);
    let scope = this.bindings.get(id);
    if (!scope) {
      const resources = owner.length ? this.ec.ownXObjectResources(owner) : ensureUnsharedResources(this.doc, this.page);
      scope = { properties: ensureOwnSubdict(this.doc, resources, 'Properties'), replacements: new Map() };
      this.bindings.set(id, scope);
    }
    let key = scope.replacements.get(operand.name);
    if (!key) {
      key = freshKey(scope.properties, 'RdProp');
      scope.properties.set(key, clean);
      scope.replacements.set(operand.name, key);
    }
    return { ...op, operands: [op.operands[0], name(key)] };
  }

  plan(originalPage: Page, privateOwners: ReadonlyMap<string, ReadonlyMap<number, PdfDict>>): () => void {
    const updates = this.replaced.size ? this.planBindings(originalPage) : [];
    const elements = new Set<PdfDict>();
    for (const { path, key, mcid } of this.hits.values()) {
      let owner = privateOwners.get(path)?.get(mcid) ?? this.tree?.ElementFor(key, mcid)?.Dict;
      while (owner && !elements.has(owner)) {
        elements.add(owner);
        const parent = this.doc.resolve(owner.get('P'));
        owner = isDict(parent) && parent.has('S') ? parent : undefined;
      }
    }
    return () => {
      for (const [resources, properties] of updates) resources.set('Properties', properties);
      for (const element of elements) for (const key of textKeys) element.delete(key);
    };
  }

  /** After copy-on-write, several live resource dictionaries can still reach
   * the old property list. Keep a binding wherever a surviving BDC or DP
   * names it. Delay every shared-dictionary mutation until all streams read. */
  private planBindings(originalPage: Page): [PdfDict, PdfDict][] {
    const uses = new Map<PdfDict, { properties: PdfDict; unused: Set<string> }>();
    const checked = new Set<PdfDict>();
    const inspect = (resources: PdfDict | undefined, names?: Set<string>) => {
      if (!resources) return;
      if (!checked.has(resources)) {
        checked.add(resources);
        const properties = this.doc.resolve(resources.get('Properties'));
        if (isDict(properties)) {
          const unused = new Set<string>();
          for (const [key, entry] of properties) {
            const list = this.doc.resolve(entry);
            if (isDict(list) && this.replaced.has(list)) unused.add(key);
          }
          if (unused.size) uses.set(resources, { properties, unused });
        }
      }
      const usage = uses.get(resources);
      if (usage && names) for (const key of names) usage.unused.delete(key);
    };

    // Superseded inherited resources can remain reachable on a /Pages node
    // even after its last inheriting leaf has acquired its own /Resources.
    const seen = new Set<PdfDict>();
    let node = this.doc.resolve(this.page.Dict.get('Parent'));
    while (isDict(node) && !seen.has(node)) {
      seen.add(node);
      const resources = this.doc.resolve(node.get('Resources'));
      if (isDict(resources)) inspect(resources);
      node = this.doc.resolve(node.get('Parent'));
    }
    for (const live of this.doc.Pages) {
      const page = live.Dict === originalPage.Dict ? this.page : live;
      if (page === this.page || mayUseLists(this.doc, page, this.replaced)) {
        visitResourceReferences(this.doc, page, page.Resources, (refs, resources) => inspect(resources, refs.get('Properties')));
      }
    }
    const updates: [PdfDict, PdfDict][] = [];
    for (const [resources, { properties, unused }] of uses) {
      if (!unused.size) continue;
      const clean = new Map(properties);
      for (const key of unused) clean.delete(key);
      updates.push([resources, clean]);
    }
    return updates;
  }
}
