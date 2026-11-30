import type { Document } from './document.js';
import { decodePdfByteString } from './metadata.js';
import { nameTreeEntries } from './nametree.js';
import type { OperationContext, OperationSteps } from './operation.js';
import { resolveNamedDest } from './outline.js';
import { buildPages } from './pagetree.js';
import { escapeName } from './serialize.js';
import { isArray, isDict, isName, isRef, isString, type PdfDict, type PdfObject } from './types.js';
import { ValidationReport, type ValidationIssue } from './validation.js';

// ISO 32000-1, table 151. Check the actual array before a reader can
// normalize absent coordinates to null or an unknown view to Fit.
const operands = new Map([
  ['XYZ', 3], ['Fit', 0], ['FitH', 1], ['FitV', 1], ['FitR', 4],
  ['FitB', 0], ['FitBH', 1], ['FitBV', 1],
]);

function viewError(doc: Document, dest: PdfObject[]): string | undefined {
  const view = doc.resolve(dest[1]);
  if (!isName(view) || !operands.has(view.name)) return 'Expected a supported destination view name.';
  const arity = operands.get(view.name)!;
  if (dest.length !== arity + 2) return `/${view.name} requires ${arity} view operands.`;
  for (let i = 2; i < dest.length; i++) {
    const v = doc.resolve(dest[i]);
    if (v === null && view.name !== 'FitR') continue;
    if (typeof v !== 'number' || !Number.isFinite(v))
      return `Invalid coordinate or zoom in /${view.name} operand ${i - 1}.`;
    if (view.name === 'XYZ' && i === 4 && v < 0) return 'XYZ zoom must be nonnegative.';
  }
  return undefined;
}

/** Audit the reachable navigation entry points, without interpreting scripts,
 *  decoding streams, or resolving files and URIs outside the document. */
export function* navigationAuditSteps(doc: Document, context: OperationContext): OperationSteps<ValidationReport> {
  const issues: ValidationIssue[] = [];
  const report = (rule: string, path: string, message: string) =>
    issues.push({ rule, path, severity: 'error', message });
  let visited = 0;
  const progress = () => context.progress('navigation', ++visited);
  const pageRefs = new Map<number, number>();
  const { pages } = buildPages(doc, r => pageRefs.set(r.num, r.gen));
  const catalog = doc.catalog();
  const names = doc.resolve(catalog.get('Names'));
  const tree = isDict(names) ? doc.resolve(names.get('Dests')) : null;
  // The library writes flat trees. Index their exact and decoded spellings
  // during the definition pass. Branched trees use lookupNameTree's /Limits.
  const flat = isDict(tree) && !isArray(doc.resolve(tree.get('Kids'))) ? new Map<string, PdfObject>() : undefined;
  const lookupKey = (key: string | Uint8Array) =>
    typeof key === 'string' ? '/' + key : '<' + Buffer.from(key).toString('hex') + '>';
  const indexedLookup = flat && ((key: string | Uint8Array) => flat.get(lookupKey(key)));
  const resolvedNames = new Map<string, PdfObject | undefined>();

  function destination(raw: PdfObject | undefined, path: string, allowName = true): void {
    const source = doc.resolve(raw);
    let value = source;
    const named = allowName && (isName(source) || isString(source));
    if (named) {
      const key = isName(source) ? source.name : source.bytes;
      const label = lookupKey(key);
      if (!resolvedNames.has(label)) resolvedNames.set(label, resolveNamedDest(doc, key, indexedLookup));
      const found = resolvedNames.get(label);
      if (found === undefined) {
        report('NavigationMissingName', path, `Named destination ${label} does not exist.`);
        return;
      }
      // Report at the use site. Definitions have their own independent paths.
      if (isDict(found)) value = doc.resolve(found.get('D'));
      else value = found;
    } else if (isDict(value)) {
      value = doc.resolve(value.get('D'));
      path += '/D';
    }
    if (!isArray(value)) {
      report('NavigationInvalidView', path, 'Expected an explicit local destination array.');
      return;
    }
    const page = value[0];
    if (!isRef(page) || pageRefs.get(page.num) !== page.gen)
      report('NavigationDeadPage', named ? path : path + '[0]', 'Destination does not reference a page in the current page tree.');
    const error = viewError(doc, value);
    if (error) report('NavigationInvalidView', path, error);
  }

  function* action(raw: PdfObject, path: string, active = new Set<PdfDict>(),
    done = new Set<PdfDict>()): OperationSteps<void> {
    const node = doc.resolve(raw);
    if (!isDict(node)) {
      report('NavigationInvalidAction', path, 'Expected an action dictionary.');
      return;
    }
    if (active.has(node)) {
      report('NavigationActionCycle', path, 'Action chain returns to an action already on this path.');
      return;
    }
    if (done.has(node)) return;
    doc.loadLimits.enforce('maxNestingDepth', active.size + 1, 'navigation action chain');
    active.add(node);
    const kind = doc.resolve(node.get('S'));
    if (!isName(kind)) report('NavigationInvalidAction', path + '/S', 'Expected an action subtype name.');
    else if (kind.name === 'GoTo') destination(node.get('D'), path + '/D');
    yield progress();
    const next = doc.resolve(node.get('Next'));
    if (isArray(next)) {
      for (const [i, child] of next.entries()) yield* action(child, `${path}/Next[${i}]`, active, done);
    } else if (next !== null) yield* action(next, path + '/Next', active, done);
    active.delete(node);
    done.add(node);
  }

  function* actionsOn(node: PdfDict, path: string): OperationSteps<void> {
    const primary = node.get('A');
    if (primary != null) yield* action(primary, path + '/A');
    const additional = doc.resolve(node.get('AA'));
    if (isDict(additional))
      for (const [key, raw] of additional) yield* action(raw, path + '/AA/' + escapeName(key));
  }

  const outlineNodes = new Set<PdfDict>();
  function* outlines(parent: PdfDict, path: string, depth: number): OperationSteps<void> {
    let item = doc.resolve(parent.get('First'));
    let index = 0;
    while (isDict(item) && !outlineNodes.has(item)) {
      doc.loadLimits.enforce('maxNestingDepth', depth, 'navigation outlines');
      outlineNodes.add(item);
      const here = `${path}[${index++}]`;
      if (item.has('Dest')) destination(item.get('Dest'), here + '/Dest');
      yield* actionsOn(item, here);
      yield progress();
      yield* outlines(item, here + '/Children', depth + 1);
      item = doc.resolve(item.get('Next'));
    }
  }

  const annotations = new Set<PdfDict>(), fieldNodes = new Set<PdfDict>();
  function* fields(raw: PdfObject | undefined, path: string, depth: number): OperationSteps<void> {
    const list = doc.resolve(raw);
    if (!isArray(list)) return;
    for (const [i, entry] of list.entries()) {
      const field = doc.resolve(entry);
      if (!isDict(field) || fieldNodes.has(field)) continue;
      doc.loadLimits.enforce('maxNestingDepth', depth, 'navigation fields');
      fieldNodes.add(field);
      const here = `${path}[${i}]`;
      if (!annotations.has(field)) yield* actionsOn(field, here);
      yield progress();
      yield* fields(field.get('Kids'), here + '/Kids', depth + 1);
    }
  }

  const legacy = doc.resolve(catalog.get('Dests'));
  if (isDict(legacy)) for (const [key, raw] of legacy) {
    destination(raw, 'Catalog/Dests/' + escapeName(key), false);
    yield progress();
  }
  for (const [key, raw] of nameTreeEntries(doc, tree)) {
    const exact = lookupKey(key.bytes);
    if (flat) {
      const decoded = lookupKey(decodePdfByteString(key.bytes));
      if (!flat.has(exact)) flat.set(exact, raw);
      if (!flat.has(decoded)) flat.set(decoded, raw);
    }
    destination(raw, `Catalog/Names/Dests[${exact}]`, false);
    yield progress();
  }
  const open = doc.resolve(catalog.get('OpenAction'));
  if (isDict(open) && (open.has('S') || open.has('Next'))) yield* action(open, 'Catalog/OpenAction');
  else if (open !== null) destination(open, 'Catalog/OpenAction', false);
  yield* actionsOn(catalog, 'Catalog');
  if (isDict(names)) for (const [key, raw] of nameTreeEntries(doc, names.get('JavaScript')))
    yield* action(raw, `Catalog/Names/JavaScript[<${Buffer.from(key.bytes).toString('hex')}>]`);
  const root = doc.resolve(catalog.get('Outlines'));
  if (isDict(root)) yield* outlines(root, 'Catalog/Outlines', 1);
  for (const page of pages) {
    const path = `Pages[${page.Number}]`;
    yield* actionsOn(page.Dict, path);
    const annots = doc.resolve(page.Dict.get('Annots'));
    if (isArray(annots)) for (const [i, entry] of annots.entries()) {
      const annot = doc.resolve(entry);
      if (!isDict(annot)) continue;
      annotations.add(annot);
      const here = `${path}/Annots[${i}]`;
      const subtype = doc.resolve(annot.get('Subtype'));
      if (isName(subtype) && subtype.name === 'Link' && annot.has('Dest'))
        destination(annot.get('Dest'), here + '/Dest');
      yield* actionsOn(annot, here);
      yield progress();
    }
    yield progress();
  }
  const form = doc.resolve(catalog.get('AcroForm'));
  if (isDict(form)) yield* fields(form.get('Fields'), 'Catalog/AcroForm/Fields', 1);
  return new ValidationReport(issues);
}
