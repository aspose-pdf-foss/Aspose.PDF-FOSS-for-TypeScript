import type { Document } from './document.js';
import { Page } from './page.js';
import { EditableContent, type ContentAddr } from './editcontent.js';
import { visitContent, type Rect } from './text.js';
import { visitRedactionContent } from './redactpaths.js';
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
  stream: PdfStream;
  affected: boolean;
}

function addPlacement(caller: Caller, name: string, stream: PdfStream, addr: ContentAddr): Placement {
  const placement: Placement = { addr, stream, affected: false, children: new Map() };
  const group = caller.children.get(name) ?? [];
  group.push(placement);
  caller.children.set(name, group);
  return placement;
}

/** Give each selected executed Form draw its own stream on the draft page.
 * The ordinal is assigned on entry, before visiting that Form's children. */
export function privatizeFormDraws(doc: Document, page: Page, ordinals: ReadonlySet<number>): void {
  if (!ordinals.size) return;
  const root: Caller = { children: new Map() };
  const copies = new Set<Placement>();
  let active: Placement | undefined;
  let ordinal = 0;
  visitContent(doc, page, {
    enterForm(name, stream, addr) {
      const parent = active;
      const draw = addPlacement(parent ?? root, name, stream, addr);
      if (ordinals.has(ordinal++)) {
        draw.affected = true;
        copies.add(draw);
      }
      active = draw;
      return () => {
        if (parent && draw.affected) parent.affected = true;
        active = parent;
      };
    },
  });
  if (copies.size !== ordinals.size) throw new UnsupportedFeatureError('Form draw missing during redaction');
  separatePlacements(doc, page, root, copies);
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
  separatePlacements(doc, page, inspectRedactionPlacements(doc, page, rects).root);
}

/** Check vector geometry and shared structure ownership without changing a
 * binding. Document-wide redaction checks every target before the first edit. */
export function inspectRedactionPlacements(doc: Document, page: Page, rects: readonly Rect[]) {
  const regions = rects.map(([x0, y0, x1, y1]) =>
    [Math.min(x0, x1), Math.min(y0, y1), Math.max(x0, x1), Math.max(y0, y1)] as Rect);
  const root: Caller = { children: new Map() };
  const structured = new Map<PdfStream, Placement[]>();
  const ordinals = new Map<Placement, number>();
  let ordinal = 0;
  let active: Placement | undefined;
  const ink = ({ quad }: { quad: Rect }) => {
    if (active && !active.affected) active.affected = regions.some(r =>
      quad[0] <= r[2] && r[0] <= quad[2] && quad[1] <= r[3] && r[1] <= quad[3]);
  };
  visitRedactionContent(doc, page, regions, {
    enterForm(name, stream, addr) {
      const parent = active;
      const placement = addPlacement(parent ?? root, name, stream, addr);
      ordinals.set(placement, ordinal++);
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
  }, () => { if (active) active.affected = true; });
  const affectedOrdinals = new Map<PdfStream, Set<number>>();
  for (const [stream, draws] of structured) {
    if (!draws.some(draw => draw.affected)) continue;
    if (draws.length > 1 && (!doc.GetStructTree() || stream.dict.has('StructParent')))
      throw new UnsupportedFeatureError('cannot redact a repeated Form with a shared structure parent');
    affectedOrdinals.set(stream, new Set(draws.filter(d => d.affected).map(d => ordinals.get(d)!)));
  }
  return { root, affectedOrdinals };
}

function separatePlacements(doc: Document, page: Page, root: Caller, copies?: ReadonlySet<Placement>): void {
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
        // A private copy gets a fresh name even for a unique Do. A nested
        // resource-less Form may also use the original name through inheritance.
        if (copies || draw !== original) {
          reserved ??= reserveAliasNames(doc, page, page.Resources, 'RdForm');
          ec ??= new EditableContent(doc, page);
          if (!objects) {
            const resources = path.length ? ec.ownXObjectResources(path) : ensureUnsharedResources(doc, page);
            objects = ensureOwnSubdict(doc, resources, 'XObject');
          }
          const target = objects.get(key);
          if (!target) throw new UnsupportedFeatureError('missing nested Form binding during redaction');
          do { binding = `RdForm${serial++}`; } while (objects.has(binding) || reserved.has(binding));
          objects.set(binding, copies?.has(draw)
            ? doc.allocObject({ ...draw.stream, dict: new Map(draw.stream.dict) })
            : target);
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
