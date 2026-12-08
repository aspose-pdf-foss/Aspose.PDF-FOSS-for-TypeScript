import type { Document } from './document.js';
import { parseContentStream, serializeContentStream } from './content.js';
import { rewriteRefs } from './extractor.js';
import { copyForSerialization } from './bytesource.js';
import { isArray, isDict, isName, isStream, isString, name, type PdfDict, type PdfObject, type PdfRef } from './types.js';

/** A suffix must be free in both sets so it cannot displace an incoming
 *  sibling which would otherwise retain its name. */
export function availableCopyName(base: string, occupied: ReadonlyMap<string, unknown>, reserved: ReadonlySet<string>): string {
  if (!occupied.has(base)) return base;
  for (let i = 2; ; i++) {
    const candidate = base + '_' + i;
    if (!occupied.has(candidate) && !reserved.has(candidate)) return candidate;
  }
}

/** Merge resource dictionaries without modifying the source or existing
 *  resource tables. AP streams carry their own local resource dictionaries. */
export function copyFormResources(source: Document, target: Document, from: PdfDict, to: PdfDict,
  remap: (r: PdfRef) => PdfRef): Map<string, string> {
  const aliases = new Map<string, string>();
  const incoming = source.resolve(from.get('DR'));
  if (!isDict(incoming) || source === target) return aliases;
  const existing = target.resolve(to.get('DR'));
  const resources: PdfDict = isDict(existing) ? new Map(existing) : new Map();
  for (const [category, entry] of incoming) {
    const table = source.resolve(entry);
    const old = target.resolve(resources.get(category));
    if (category === 'ProcSet' && isArray(table)) {
      const values = new Set<string>();
      for (const v of [...(isArray(old) ? old.map(o => target.resolve(o)) : []), ...table.map(o => source.resolve(o))])
        if (isName(v)) values.add(v.name);
      resources.set(category, [...values].map(name));
    }
    if (!isDict(table)) continue;
    const merged: PdfDict = isDict(old) ? new Map(old) : new Map();
    const reserved = new Set(table.keys());
    const additions: PdfDict = new Map();
    for (const [key, value] of table) {
      const output = availableCopyName(key, merged, reserved);
      if (output !== key) aliases.set(category + '/' + key, output);
      merged.set(output, value);
      additions.set(output, value);
    }
    rewriteRefs(additions, remap);
    for (const [key, value] of additions) merged.set(key, value);
    resources.set(category, merged);
  }
  to.set('DR', resources);
  return aliases;
}

const resourceOperators: Record<string, string> = {
  Tf: 'Font', gs: 'ExtGState', cs: 'ColorSpace', CS: 'ColorSpace',
  scn: 'Pattern', SCN: 'Pattern', Do: 'XObject', sh: 'Shading', BDC: 'Properties', DP: 'Properties',
};

export function copyDefaultAppearance(source: Document, raw: PdfObject, aliases: ReadonlyMap<string, string>): PdfObject {
  const da = source.resolve(raw);
  if (!isString(da) || !aliases.size) return da;
  const ops = parseContentStream(da.bytes, source.loadLimits);
  let changed = false;
  for (const op of ops) {
    const category = resourceOperators[op.operator];
    if (!category) continue;
    const at = category === 'Pattern' ? op.operands.length - 1 : category === 'Properties' ? 1 : 0;
    const operand = op.operands[at];
    if (!isName(operand)) continue;
    const output = aliases.get(category + '/' + operand.name);
    if (output) { op.operands[at] = name(output); changed = true; }
  }
  return changed ? { kind: 'string', bytes: serializeContentStream(ops) } : da;
}

/** An original appearance may resolve a missing local resource against /DR.
 *  Give that operand its old spelling locally when the merged /DR renamed it.
 *  The stream bytes, filters and existing local bindings stay intact. */
export function bindAppearanceResources(doc: Document, acro: PdfDict, aliases: ReadonlyMap<string, string>,
  widgets: Iterable<PdfDict>, allocate: (value: PdfObject) => PdfRef): void {
  if (!aliases.size) return;
  const dr = doc.resolve(acro.get('DR'));
  if (!isDict(dr)) return;
  const overrides = new Map<string, PdfDict>();
  for (const [qualified, output] of aliases) {
    const cut = qualified.indexOf('/');
    const category = qualified.slice(0, cut);
    const table = doc.resolve(dr.get(category));
    if (!isDict(table) || !table.has(output)) continue;
    let entries = overrides.get(category);
    if (!entries) overrides.set(category, entries = new Map());
    entries.set(qualified.slice(cut + 1), table.get(output)!);
  }
  const cache = new Map<PdfObject, PdfRef | null>();
  const bindings = (base: PdfObject): PdfRef | null => {
    const cached = cache.get(base);
    if (cached !== undefined) return cached;
    const merged: PdfDict = isDict(base) ? new Map(base) : new Map();
    let changed = false;
    for (const [category, entries] of overrides) {
      const local = doc.resolve(merged.get(category));
      const table = isDict(local) ? new Map(local) : new Map();
      for (const [key, value] of entries) if (!table.has(key)) {
        table.set(key, value);
        changed = true;
      }
      merged.set(category, table);
    }
    const result = changed ? allocate(merged) : null;
    cache.set(base, result);
    return result;
  };
  // A stream without /Resources draws in its containing page's context. A
  // shared appearance can therefore need a different dictionary on each page.
  const streams = new Map<PdfObject, Map<PdfRef, PdfRef>>();
  const bind = (raw: PdfObject, pageResources: PdfObject): PdfObject => {
    const stream = doc.resolve(raw);
    if (!isStream(stream)) return raw;
    const own = doc.resolve(stream.dict.get('Resources'));
    const resources = bindings(isDict(own) ? own : pageResources);
    if (!resources) return raw;
    let variants = streams.get(stream);
    if (!variants) streams.set(stream, variants = new Map());
    let result = variants.get(resources);
    if (!result) {
      const dict = new Map(stream.dict);
      dict.set('Resources', resources);
      result = allocate(copyForSerialization(stream, dict));
      variants.set(resources, result);
    }
    return result;
  };
  for (const widget of widgets) {
    const ap = doc.resolve(widget.get('AP'));
    if (!isDict(ap)) continue;
    const page = doc.resolve(widget.get('P'));
    const resources = isDict(page) ? doc.resolve(page.get('Resources')) : null;
    const copy = new Map(ap);
    for (const key of ['N', 'R', 'D']) {
      const raw = ap.get(key);
      if (raw === undefined) continue;
      const entry = doc.resolve(raw);
      if (isDict(entry)) copy.set(key, new Map([...entry].map(([state, v]) => [state, bind(v, resources)])));
      else copy.set(key, bind(raw, resources));
    }
    widget.set('AP', copy);
  }
}
