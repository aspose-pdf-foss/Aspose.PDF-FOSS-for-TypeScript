import type { LoadLimits } from './loadlimits.js';
import type { XmlNode } from './xml.js';

const local = new Set(['id', 'name', 'use', 'usehref']);
const boxes = new Set(['subform', 'subformSet', 'area', 'exclGroup', 'field', 'draw']);

/** Only a fragment in this packet is eligible. A non-empty use takes precedence. */
function reference(el: XmlNode): string | undefined {
  const use = el.attrs.get('use')?.trim();
  if (use) return use;
  const href = el.attrs.get('usehref')?.trim();
  if (href?.startsWith('.#')) return href.slice(1);
  return href?.startsWith('#') ? href : undefined;
}

/** Resolve against the declarations, before a copied child can change a path's
 * ordinal. A proto exposes its children in the enclosing scope. */
function lookup(root: XmlNode, ids: Map<string, XmlNode>) {
  const scopes = new Map<XmlNode, Map<string, XmlNode[]>>();
  function scope(parent: XmlNode) {
    let index = scopes.get(parent);
    if (index) return index;
    index = new Map<string, XmlNode[]>();
    const add = (key: string, child: XmlNode) => {
      const match = index.get(key);
      if (match) match.push(child);
      else index.set(key, [child]);
    };
    for (const c of parent.children) {
      for (const child of c.name === 'proto' ? c.children : [c]) {
        add('#' + child.name, child);
        const name = child.attrs.get('name');
        if (name && !name.startsWith('#')) add(name, child);
      }
    }
    scopes.set(parent, index);
    return index;
  }
  return (ref: string): XmlNode | undefined => {
    if (ref.startsWith('#som(') && ref.endsWith(')')) ref = ref.slice(5, -1);
    else if (ref.startsWith('#')) return ids.get(ref.slice(1));
    let node = root;
    for (const part of ref.split('.')) {
      const step = part.trim();
      if (step === 'xfa' || step === 'template' || step === '$template') continue;
      const match = /^([^\[\]]+)(?:\[(\d+)\])?$/.exec(step);
      if (!match) return;
      const next = scope(node).get(match[1])?.[Number(match[2] ?? 0)];
      if (!next) return;
      node = next;
    }
    return node === root ? undefined : node;
  };
}

/** Complete a freshly decoded, private template once, before data binding,
 * layout or event-driven rebuilds. Return whether layout needs to account for
 * inherited repetitions. The source packet bytes stay untouched. */
export function resolveXfaPrototypes(root: XmlNode, limits: LoadLimits): boolean {
  const ids = new Map<string, XmlNode>();
  const refs = new Map<XmlNode, { ref: string; depth: number }>();
  function index(el: XmlNode, depth: number): void {
    const id = el.attrs.get('id');
    if (id && !ids.has(id)) ids.set(id, el);
    const ref = reference(el);
    if (ref) refs.set(el, { ref, depth });
    for (const c of el.children) index(c, depth + 1);
  }
  index(root, 1);
  if (!refs.size) return false;
  const find = lookup(root, ids);
  const targets = new Map<XmlNode, { base: XmlNode; depth: number }>();
  for (const [el, { ref, depth }] of refs) {
    const target = find(ref);
    if (target && target !== el && target.name === el.name) targets.set(el, { base: target, depth });
  }
  if (!targets.size) return false;

  // A small declaration graph can expand exponentially. Charge before copying,
  // including attribute lists and text that layout will process at every use.
  let items = 0, bytes = 0;
  function charge(count: number, text: string): void {
    limits.enforce('maxContainerItems', items += count, 'XFA prototype expansion');
    limits.enforce('maxDecodedStreamBytes', bytes += Buffer.byteLength(text), 'XFA prototype text');
  }

  // The layout index assigns each XML node one parent. Copy descendants with
  // their names and mixed content intact, without introducing duplicate IDs.
  function copy(el: XmlNode, depth: number): XmlNode {
    limits.enforce('maxNestingDepth', depth, 'XFA prototype expansion');
    charge(1 + el.attrs.size, el.text);
    const attrs = new Map(el.attrs);
    attrs.delete('id');
    attrs.delete('use');
    attrs.delete('usehref');
    const children = el.children.map(c => copy(c, depth + 1));
    let i = 0;
    const nodes = el.nodes.map(n => typeof n === 'string' ? n : children[i++]);
    return { name: el.name, attrs, children, nodes, text: el.text };
  }

  function merge(el: XmlNode, base: XmlNode, depth: number): void {
    charge(1 + base.attrs.size + base.children.length, '');
    for (const [key, value] of base.attrs)
      if (!local.has(key) && !el.attrs.has(key)) el.attrs.set(key, value);
    if (!base.children.length) {
      if (!el.nodes.length && base.text) {
        charge(0, base.text);
        el.text = base.text;
        el.nodes.push(base.text);
      }
      return;
    }
    const choice = (el.name === 'value' || el.name === 'ui') && el.children.length > 0;
    const ownBoxes = el.children.some(c => boxes.has(c.name));
    const own = new Map<string, XmlNode | null>();
    for (const c of el.children) own.set(c.name, own.has(c.name) ? null : c);
    const counts = new Map<string, number>();
    for (const c of base.children) counts.set(c.name, (counts.get(c.name) ?? 0) + 1);
    for (const c of base.children) {
      const child = own.get(c.name);
      const box = boxes.has(c.name);
      // A repeated property is a list. A local list replaces the whole list.
      if (child && !box && counts.get(c.name) === 1) merge(child, c, depth + 1);
      else if (child === undefined && !choice && !(box && ownBoxes)) {
        const inherited = copy(c, depth + 1);
        el.children.push(inherited);
        el.nodes.push(inherited);
      }
    }
  }

  const active = new Set<XmlNode>();
  const done = new Set<XmlNode>();
  function complete(el: XmlNode): void {
    if (done.has(el) || active.has(el)) return;
    limits.enforce('maxNestingDepth', active.size + 1, 'XFA prototype chain');
    active.add(el);
    for (const c of el.children) complete(c);
    const target = targets.get(el);
    if (target && !active.has(target.base)) {
      complete(target.base);
      merge(el, target.base, target.depth);
    }
    active.delete(el);
    done.add(el);
  }
  complete(root);
  return true;
}
