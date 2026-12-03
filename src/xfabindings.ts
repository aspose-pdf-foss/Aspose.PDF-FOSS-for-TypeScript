import type { XmlNode } from './xml.js';
import { parseXfaDataGroups, resolveXfaBinding, xfaRefPath, type XfaDataGroups, type XfaValues } from './xfadata.js';
import { LoadLimits } from './loadlimits.js';
import { newScope, nextIndex, occurOf, type IndexScope } from './xfatemplate.js';

const append = (parent: string, part: string) => parent === '' ? part : `${parent}.${part}`;

/** Split only between indexed steps. An XML local name itself can contain dots. */
function lastStep(path: string) {
  const boundary = path.lastIndexOf('].');
  const index = path.lastIndexOf('[');
  return {
    parent: boundary < 0 ? '' : path.slice(0, boundary + 1),
    name: path.slice(boundary < 0 ? 0 : boundary + 2, index),
    index: path.slice(index + 1, -1),
  };
}

function dataGroup(ref: string, groups: XfaDataGroups) {
  if (!ref) return { available: 1, pathAt: () => ref };
  const step = lastStep(ref);
  const count = groups.count(step.parent, step.name);
  if (step.index === '*') return {
    available: count,
    pathAt: (i: number) => append(step.parent, `${step.name}[${i}]`),
  };
  return { available: Number(step.index) < count ? 1 : 0, pathAt: () => ref };
}

/** An instance without local data can still bind outside its group. */
function bindsElsewhere(node: XmlNode): boolean {
  return node.children.some(child => child.name === 'bind'
    ? ['dataRef', 'global'].includes(child.attrs.get('match') ?? '')
    : bindsElsewhere(child));
}

/** Dataset leaf -> template SOM names in declaration order. Inspect the
 *  template directly: pagination can make master copies, suppress overlapping
 *  rows, or refuse a layout, none of which changes the stored dataset. */
export function xfaBoundNames(template: XmlNode, datasets: XmlNode, values: XfaValues,
  limits = LoadLimits.defaults): ReadonlyMap<string, string[]> {
  const out = new Map<string, string[]>();
  if (!values.size) return out;

  const data = datasets.name === 'data' ? datasets : datasets.children.find(c => c.name === 'data');
  const first = data?.children[0];
  const record = first && `${first.name}[0]`;
  const groups = parseXfaDataGroups(datasets);
  const globals = new Map<string, string>();
  for (const path of values.keys()) {
    const { name } = lastStep(path);
    if (!globals.has(name)) globals.set(name, path);
  }
  const leaf = (path: string) => values.has(path) ? path : undefined;
  const global = (name: string) => globals.get(name);
  let visited = 0;

  function walk(parent: XmlNode, som: string, dataPath: string, scope: IndexScope,
    dataIndices: Map<string, number>, master: boolean): void {
    for (const node of parent.children) {
      const kind = node.name;
      if (!['subform', 'area', 'exclGroup', 'field', 'draw', 'pageSet', 'pageArea'].includes(kind)) continue;
      if (kind === 'pageArea' && parent.name !== 'pageSet') continue;
      if (parent.name === 'pageSet' && kind !== 'pageSet' && kind !== 'pageArea') continue;
      const name = kind === 'pageSet' ? undefined : node.attrs.get('name');
      const bind = node.children.find(c => c.name === 'bind');
      const bindMatch = bind?.attrs.get('match');
      const bindRef = bind?.attrs.get('ref');
      const ref = kind === 'subform' && bindMatch === 'dataRef' && bindRef
        ? xfaRefPath(bindRef, record) : undefined;
      const group = ref === undefined ? undefined : dataGroup(ref, groups);
      // An unbound subform still names a template scope. Its children
      // consume data siblings in the parent group (e.g. Page1 on the IRS W-9).
      const implicit = bindMatch === 'none' || (bindMatch === 'dataRef' && bindRef) ? undefined : name;
      let count = 1;
      let visitCount = 1;
      if (kind === 'subform') {
        const occur = occurOf(node);
        if (!('reason' in occur)) {
          const available = group?.available ?? (implicit
            ? Math.max(0, groups.count(dataPath, implicit) - (dataIndices.get(implicit) ?? 0)) : 0);
          count = Math.max(occur.min, available);
          if (occur.max !== -1) count = Math.min(count, occur.max);
          // A missing named group with only implicit descendants contributes
          // no bindings. Reserve its SOM ordinals without walking empty copies.
          visitCount = implicit && count > available && !bindsElsewhere(node)
            ? available : count;
        }
      }
      visited += visitCount;
      limits.enforce('maxContainerItems', visited, 'XFA template binding instances');
      for (let i = 0; i < visitCount; ++i) {
        const ordinal = nextIndex(scope.byClass, kind);
        const part = name ? `${name}[${nextIndex(scope.byName, name)}]` : `#${kind}[${ordinal}]`;
        // A named draw counts in SOM, but there is no corresponding data element.
        if (kind === 'draw') continue;
        const path = append(som, part);
        const own = group?.pathAt(i) ?? (implicit
          ? append(dataPath, `${implicit}[${nextIndex(dataIndices, implicit)}]`) : dataPath);
        const field = { dataName: name, dataPath: own, bindMatch, bindRef };
        if (kind === 'field' || kind === 'exclGroup') {
          // The group owns the selected value; its member widgets do not bind
          // individually. A master field has no implicit binding (XFA p. 271).
          if (!name || (master && bindMatch !== 'global' && !(bindMatch === 'dataRef' && bindRef))) continue;
          const key = resolveXfaBinding(field, leaf, global, record);
          if (key !== undefined) {
            const names = out.get(key);
            if (names) names.push(path);
            else out.set(key, [path]);
          }
          continue;
        }
        if (kind === 'pageSet' || kind === 'pageArea') {
          walk(node, path, '', newScope(), new Map(), true);
          continue;
        }
        walk(node, path, own, name ? newScope() : scope, own === dataPath ? dataIndices : new Map(), master);
      }
      if (name && count > visitCount) {
        const skipped = count - visitCount;
        scope.byName.set(name, (scope.byName.get(name) ?? 0) + skipped);
        scope.byClass.set(kind, (scope.byClass.get(kind) ?? 0) + skipped);
        if (implicit) dataIndices.set(implicit, (dataIndices.get(implicit) ?? 0) + skipped);
      }
    }
  }
  walk(template, '', '', newScope(), new Map(), false);
  return out;
}
