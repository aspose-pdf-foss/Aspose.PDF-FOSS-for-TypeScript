import { availableCopyName } from './formcopyresources.js';
import { escapeXml, type XmlNode } from './xml.js';

export interface XfaMasterNames {
  pageSet: string;
  areas: ReadonlyMap<string, string>;
  orderedAreas: readonly string[];
}

const local = (node: XmlNode) => node.name.slice(node.name.indexOf(':') + 1);
const children = (node: XmlNode, kind: string) => node.children.filter(n => local(n) === kind);
function walk(node: XmlNode, visit: (n: XmlNode) => void): void {
  visit(node);
  for (const child of node.children) walk(child, visit);
}

/** Source XML nodes belong to this composition. Rewrite their attributes in
 * place; the packet serializer preserves the original markup around each edit. */
export function prepareXfaMasters(template: XmlNode, input: number, usedIds: Map<string, string>,
  usedAreas: Map<string, string>, refuse: (why: string) => never) {
  const sets: XmlNode[] = [];
  walk(template, node => { if (local(node) === 'pageSet') sets.push(node); });
  if (!sets.length) return undefined;
  const root = template.children[0];
  const set = sets[0];
  if (sets.length !== 1 || template.children.length !== 1 || local(root) !== 'subform' || !root.children.includes(set))
    refuse('expected one pageSet directly on the single root subform');
  if ((set.attrs.get('relation') ?? 'orderedOccurrence') !== 'orderedOccurrence')
    refuse('unsupported pageSet relation ' + set.attrs.get('relation'));
  if (set.text.trim() || set.source!.markup?.length || [...set.attrs.keys()].some(
    k => !['name', 'id', 'relation', 'xmlns'].includes(k) && !k.startsWith('xmlns:')))
    refuse('unsupported pageSet content or attributes');
  const areas = children(set, 'pageArea');
  const occurs = children(set, 'occur');
  if (!areas.length || occurs.length > 1 || areas.length + occurs.length !== set.children.length)
    refuse('expected pageArea children and at most one occur in the ordered pageSet');
  const last = areas[areas.length - 1];
  if ((children(last, 'occur')[0]?.attrs.get('max') ?? '-1').trim() !== '-1' || !children(last, 'contentArea').length)
    refuse('the final pageArea of the pageSet must accept overflow on the same master');
  const occur = occurs[0];
  if (occur) {
    // A single, unbounded page area never exhausts its page set. With
    // multiple areas a backward break can start another set instance.
    const max = (occur.attrs.get('max') ?? '-1').trim();
    if (occur.children.length || occur.text.trim() || occur.source!.markup?.length
      || [...occur.attrs.keys()].some(k => !['min', 'max', 'initial'].includes(k))
      || !/^[01]$/.test((occur.attrs.get('min') ?? '1').trim())
      || !/^[01]$/.test((occur.attrs.get('initial') ?? '1').trim())
      || max !== '-1' && (areas.length > 1 || !/^[1-9]\d*$/.test(max)))
      refuse('unsupported pageSet occurrence constraints');
  }

  const originalIds = new Set<string>();
  const oldId = new Map<XmlNode, string>();
  walk(root, node => {
    const id = node.attrs.get('id');
    if (!id) return;
    if (originalIds.has(id)) refuse('duplicate template id ' + id);
    originalIds.add(id);
    oldId.set(node, id);
  });
  for (const [node, id] of oldId) {
    const alias = availableCopyName(id, usedIds, originalIds);
    usedIds.set(alias, id);
    node.attrs.set('id', alias);
  }
  const names = new Map<string, string>();
  const orderedAreas: string[] = [];
  const originalNames = new Set(areas.map(a => a.attrs.get('name') ?? ''));
  const targets = new Map<string, XmlNode[]>();
  let serial = 0;
  function index(node: XmlNode): void {
    const kind = local(node);
    const id = oldId.get(node);
    const name = node.attrs.get('name');
    for (const key of [id && '#' + id, name]) {
      if (!key) continue;
      const lookup = kind + '/' + key;
      const hits = targets.get(lookup);
      if (hits) hits.push(node);
      else targets.set(lookup, [node]);
    }
    // Break targets use a local XML id, so two sources can retain identical
    // content-area names and still select their own area unambiguously.
    if (!id || /[\s.[\]$!*]/.test(id)) {
      const key = availableCopyName('MergeArea_' + input + '_' + ++serial, usedIds, originalIds);
      usedIds.set(key, key);
      node.attrs.set('id', key);
    }
  }
  for (const area of areas) {
    index(area);
    for (const region of children(area, 'contentArea')) index(region);
    const name = area.attrs.get('name');
    let base = name;
    if (!base) {
      walk(area, n => { if (['field', 'exclGroup'].includes(local(n))) refuse('field on an unnamed pageArea'); });
      base = 'MergePage_' + input + '_' + (orderedAreas.length + 1);
      while (originalNames.has(base)) base += '_';
    }
    if (name && names.has(name)) refuse('ambiguous pageArea name ' + name);
    const alias = availableCopyName(base, usedAreas, originalNames);
    usedAreas.set(alias, base);
    if (name) names.set(name, alias);
    area.attrs.set('name', alias);
    orderedAreas.push(alias);
  }
  function rebase(node: XmlNode, attr: string, type: string): void {
    const raw = node.attrs.get(attr)?.trim();
    if (!raw) return;
    if (/[\s.[\]$!*]/.test(raw)) refuse('unsupported ' + attr + ' expression ' + raw);
    const choices = type === 'overflow' ? ['pageArea', 'contentArea'] : [type];
    const hits = choices.flatMap(kind => targets.get(kind + '/' + raw) ?? []);
    if (hits.length !== 1) refuse('unresolved or ambiguous ' + attr + ' ' + raw);
    node.attrs.set(attr, '#' + hits[0].attrs.get('id'));
  }
  walk(root, node => {
    switch (local(node)) {
      case 'breakBefore': case 'breakAfter':
        rebase(node, 'target', node.attrs.get('targetType') ?? 'auto');
        break;
      case 'break':
        rebase(node, 'beforeTarget', node.attrs.get('before') ?? 'auto');
        rebase(node, 'afterTarget', node.attrs.get('after') ?? 'auto');
        rebase(node, 'overflowTarget', 'overflow');
        break;
      case 'overflow':
        rebase(node, 'target', 'overflow');
        break;
    }
  });

  // The standalone paginator consumes the root's break, or its first visible
  // subform child's, to select the starting page. Transfer that selection to
  // the fresh section boundary so the original break does not run twice.
  function before(node: XmlNode) {
    const modern = children(node, 'breakBefore')[0];
    const legacy = children(node, 'break')[0];
    const b = modern ?? legacy;
    const kind = b?.attrs.get(modern ? 'targetType' : 'before') ?? 'auto';
    return b && kind !== 'auto' ? { node: b, modern, kind, target: b.attrs.get(modern ? 'target' : 'beforeTarget') } : undefined;
  }
  const first = children(root, 'subform').find(n => !['hidden', 'inactive'].includes(n.attrs.get('presence') ?? ''));
  const start = before(root) ?? (first && before(first));
  const replacements = new Map<XmlNode, string>();
  const noOp = children(root, 'breakBefore')[0];
  if (noOp) replacements.set(noOp, '');
  if (start) {
    if (!['pageArea', 'contentArea', 'pageOdd'].includes(start.kind)) refuse('unsupported initial break ' + start.kind);
    if (first && first.children.includes(start.node) && children(first, 'occur').length)
      refuse('a repeated initial subform has a break that also selects the starting master');
    if (start.modern) replacements.set(start.node, '');
    else {
      start.node.attrs.delete('before');
      start.node.attrs.delete('beforeTarget');
      start.node.attrs.delete('startNew');
    }
  }
  const kind = start?.target ? start.kind : 'pageArea';
  const target = start?.target || '#' + areas[0].attrs.get('id');
  const tag = root.name.slice(0, root.name.indexOf(':') + 1) + 'breakBefore';
  replacements.set(set, '<' + tag + ' targetType="' + kind + '" target="' + escapeXml(target) + '" startNew="1"/>');
  return { set, areas, replacements, names: { pageSet: '#pageSet[0]', areas: names, orderedAreas } satisfies XfaMasterNames };
}
