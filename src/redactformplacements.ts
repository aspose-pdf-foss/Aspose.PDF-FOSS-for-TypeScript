import type { Document } from './document.js';
import { Page } from './page.js';
import { EditableContent, type ContentAddr } from './editcontent.js';
import { visitContent, type Rect } from './text.js';
import { isDict, isName, isStream, name, type PdfStream, type PdfDict } from './types.js';
import { UnsupportedFeatureError } from './errors.js';
import { ensureOwnSubdict, ensureUnsharedResources } from './pagecontent.js';
import { reserveAliasNames, visitResourceReferences } from './formedit.js';
import type { ContentOp } from './content.js';

interface Caller {
  children: Map<string, Placement[]>;
  stream?: PdfStream;
}

interface Placement extends Caller {
  addr: ContentAddr;
  affected: boolean;
}

/** Give a resource-less caller private bindings before editing a nested Do.
 * Copying its caller's entire XObject dictionary could retain its own original
 * stream (with the redacted data) through an unused binding. */
function bindInheritedResources(doc: Document, page: Page, form: PdfStream, inherited: PdfDict, local: PdfDict): void {
  const view = new Page(doc, new Map([['Contents', form]]), page.Number);
  visitResourceReferences(doc, view, inherited, (refs, scope) => {
    if (scope !== inherited) return;
    for (const [category, names] of refs) {
      const source = doc.resolve(inherited.get(category));
      if (!isDict(source)) continue;
      const target = ensureOwnSubdict(doc, local, category);
      for (const key of names) {
        const entry = source.get(key);
        if (entry !== undefined) target.set(key, entry);
      }
    }
  });
}

/** Separate draws that share a resource-name path before redaction indexes
 * glyph and property edits by that path. Unique draws retain their bindings. */
export function isolateRedactionFormPlacements(doc: Document, page: Page, rects: readonly Rect[]): void {
  const xobjects = doc.resolve(page.Resources?.get('XObject'));
  if (!rects.length || !isDict(xobjects)) return;
  let hasForm = false;
  for (const entry of xobjects.values()) {
    const stream = doc.resolve(entry);
    const subtype = isStream(stream) && doc.resolve(stream.dict.get('Subtype'));
    if (isName(subtype) && subtype.name === 'Form') { hasForm = true; break; }
  }
  if (!hasForm) return;
  const regions = rects.map(([x0, y0, x1, y1]) =>
    [Math.min(x0, x1), Math.min(y0, y1), Math.max(x0, x1), Math.max(y0, y1)] as Rect);
  const root: Caller = { children: new Map() };
  const structured = new Map<PdfStream, Placement[]>();
  let active: Placement | undefined;
  const ink = ({ quad }: { quad: Rect }) => {
    if (active && !active.affected) active.affected = regions.some(r =>
      quad[0] <= r[2] && r[0] <= quad[2] && quad[1] <= r[3] && r[1] <= quad[3]);
  };
  visitContent(doc, page, {
    enterForm(name, stream, addr) {
      const parent = active;
      const siblings = (parent ?? root).children;
      let group = siblings.get(name);
      if (!group) siblings.set(name, group = []);
      const placement: Placement = { addr, stream, affected: false, children: new Map() };
      group.push(placement);
      if (stream.dict.has('StructParents') || stream.dict.has('StructParent')) {
        let draws = structured.get(stream);
        if (!draws) structured.set(stream, draws = []);
        draws.push(placement);
      }
      active = placement;
      return () => {
        if (parent && placement.affected) parent.affected = true;
        active = parent;
      };
    },
    glyph: ink,
    image: ink,
  });
  for (const draws of structured.values()) {
    if (draws.length > 1 && draws.some(draw => draw.affected))
      throw new UnsupportedFeatureError('cannot redact a repeated Form with a shared structure parent');
  }
  let reserved: Set<string> | undefined;
  let serial = 0;
  const separate = (caller: Caller, path: string[], inherited: PdfDict) => {
    let ec: EditableContent | undefined;
    let objects: PdfDict | undefined;
    if (caller.stream) {
      const local = doc.resolve(caller.stream.dict.get('Resources'));
      if (isDict(local)) inherited = local;
      else {
        ec = new EditableContent(doc, page);
        const own = ec.ownXObjectResources(path);
        bindInheritedResources(doc, page, caller.stream, inherited, own);
        inherited = own;
      }
    }
    const changed = new Map<number, ContentOp[]>();
    const children: { draw: Placement; key: string }[] = [];
    for (const [key, group] of caller.children) {
      // One draw may keep the original binding. Prefer an untouched draw so
      // multiple unaffected placements can continue sharing original bytes.
      const original = group.find(draw => !draw.affected) ?? group[0];
      for (const draw of group) {
        if (!draw.affected) continue;
        let binding = key;
        if (draw !== original) {
          reserved ??= reserveAliasNames(doc, page, page.Resources, 'RdForm');
          ec ??= new EditableContent(doc, page);
          if (!objects) {
            const resources = path.length ? ec.ownXObjectResources(path) : ensureUnsharedResources(doc, page);
            objects = ensureOwnSubdict(doc, resources, 'XObject');
          }
          const target = objects.get(key);
          if (!target) throw new UnsupportedFeatureError('missing nested Form binding during redaction');
          do { binding = `RdForm${serial++}`; } while (objects.has(binding) || reserved.has(binding));
          objects.set(binding, target);
          const { streamIndex, opIndex } = draw.addr;
          let ops = changed.get(streamIndex);
          if (!ops) {
            ops = [...(path.length ? ec.xobjectOps(path) : ec.topOps(streamIndex))];
            changed.set(streamIndex, ops);
          }
          ops[opIndex] = { operator: 'Do', operands: [name(binding)] };
        }
        if ([...draw.children.values()].some(group => group.some(child => child.affected)))
          children.push({ draw, key: binding });
      }
    }
    if (ec) {
      for (const [index, ops] of changed) {
        if (path.length) ec.setXobjectOps(path, ops);
        else ec.setTopOps(index, ops);
      }
      ec.commit();
    }
    for (const { draw, key } of children) separate(draw, [...path, key], inherited);
  };
  separate(root, [], page.Resources!);
}
