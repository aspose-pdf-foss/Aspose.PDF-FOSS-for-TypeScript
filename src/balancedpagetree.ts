import { PdfParseError, UnsupportedFeatureError } from './errors.js';
import { INHERITABLE_PAGE_KEYS } from './extractor.js';
import { runOperation, type OperationContext, type OperationSteps } from './operation.js';
import { isArray, isDict, isName, isRef, name, ref, type PdfArray, type PdfDict, type PdfObject, type PdfRef } from './types.js';

const DEFAULT_MAX_KIDS = 32;
const BRANCH_KEYS = new Set<string>(['Type', 'Parent', 'Kids', 'Count', ...INHERITABLE_PAGE_KEYS]);

interface SourceBranch {
  reference: PdfRef;
  kids: PdfArray;
  next: number;
  inherited: PdfDict;
  nonNullInherited: PdfDict;
}

interface OutputNode {
  reference: PdfRef;
  dict: PdfDict;
  count: number;
}

/** @internal Output-only graph for standalone serialization. */
export function balancePageTree(objects: Map<number, PdfObject>, trailer: PdfDict, maxKids = DEFAULT_MAX_KIDS): Map<number, PdfObject> {
  return runOperation('balancePageTree', undefined, context => balancePageTreeSteps(objects, trailer, context, maxKids));
}

/** @internal Shared by synchronous and asynchronous full saves. */
export function* balancePageTreeSteps(
  objects: Map<number, PdfObject>, trailer: PdfDict, context: OperationContext, maxKids = DEFAULT_MAX_KIDS,
): OperationSteps<Map<number, PdfObject>> {
  if (!Number.isSafeInteger(maxKids) || maxKids < 2) throw new RangeError('maxKids must be an integer of at least two');
  const resolve = (value: PdfObject | undefined) => isRef(value) ? objects.get(value.num) : value;
  const catalog = resolve(trailer.get('Root'));
  const rootRef = isDict(catalog) ? catalog.get('Pages') : undefined;
  const root = resolve(rootRef);
  if (!isDict(root)) throw new PdfParseError('cannot balance page tree: missing /Pages dictionary');
  if (!isRef(rootRef)) throw new UnsupportedFeatureError('cannot balance an inline /Pages root');
  const rootKids = resolve(root.get('Kids'));
  const rootType = resolve(root.get('Type'));
  if (!isArray(rootKids) || !isName(rootType) || rootType.name !== 'Pages' || resolve(root.get('Parent')) != null)
    throw new PdfParseError('cannot balance page tree: invalid /Pages root');

  const output = new Map<number, PdfObject>();
  for (const [num, value] of objects) {
    output.set(num, value);
    yield context.progress('balanceObjects', output.size, objects.size);
  }
  // Temporary negative keys cannot capture a legal dangling PDF reference.
  // Both full-write planners renumber every reachable object before emission.
  let temporary = 0;
  function allocate(value: PdfObject): PdfRef {
    do { --temporary; } while (output.has(temporary));
    output.set(temporary, value);
    return ref(temporary);
  }

  // The root stays in place. Only overrides on branches that disappear
  // need to travel with their leaves. Intern a direct compound value once
  // so an inherited resource dictionary cannot multiply by the page count.
  const shared = new Map<PdfDict | PdfArray, PdfRef>();
  function sharedValue(value: PdfObject): PdfObject {
    if (!isDict(value) && !isArray(value)) return value;
    let reference = shared.get(value);
    if (!reference) {
      reference = allocate(value);
      shared.set(value, reference);
    }
    return reference;
  }

  function copyLeaf(child: PdfDict, childRef: PdfRef, branch: SourceBranch): OutputNode {
    const copy = new Map(child);
    let fallback: PdfDict | undefined;
    for (const [key, inherited] of branch.inherited) {
      const own = child.get(key);
      if (own === undefined) copy.set(key, sharedValue(inherited));
      // Page's getters stop at a stated null. PDF readers can look through
      // it. Keep the retiring non-null ancestor visible to those readers
      // without changing what the live API observes on reopening.
      if (resolve(own === undefined ? inherited : own) == null) {
        const value = branch.nonNullInherited.get(key);
        if (value !== undefined) (fallback ??= new Map()).set(key, sharedValue(value));
      }
    }
    output.set(childRef.num, copy);
    if (!fallback) return { reference: childRef, dict: copy, count: 1 };
    fallback.set('Type', name('Pages'));
    fallback.set('Kids', [childRef]);
    fallback.set('Count', 1);
    const reference = allocate(fallback);
    copy.set('Parent', reference);
    return { reference, dict: fallback, count: 1 };
  }

  const stack: SourceBranch[] = [{
    reference: rootRef, kids: rootKids, next: 0, inherited: new Map(), nonNullInherited: new Map(),
  }];
  const seen = new Set<PdfDict>([root]);
  let level: OutputNode[] = [];
  let edges = 0;
  while (stack.length) {
    const branch = stack[stack.length - 1]!;
    if (branch.next >= branch.kids.length) {
      stack.pop();
      continue;
    }
    const childRef = branch.kids[branch.next++]!;
    const child = resolve(childRef);
    if (child != null) {
      if (!isDict(child)) throw new PdfParseError('cannot balance page tree: /Kids contains a non-dictionary');
      if (!isRef(childRef)) throw new UnsupportedFeatureError('cannot balance an inline page-tree child');
      if (seen.has(child)) throw new PdfParseError('cannot balance a cyclic or shared page-tree node');
      seen.add(child);
      const parent = child.get('Parent');
      if (!isRef(parent) || parent.num !== branch.reference.num)
        throw new PdfParseError('cannot balance page tree: /Parent disagrees with /Kids');
      const type = resolve(child.get('Type'));
      if (isName(type) && type.name === 'Page') {
        level.push(copyLeaf(child, childRef, branch));
      } else {
        const kids = resolve(child.get('Kids'));
        if (!isName(type) || type.name !== 'Pages' || !isArray(kids))
          throw new PdfParseError('cannot balance page tree: expected /Page or /Pages with /Kids');
        for (const key of child.keys()) {
          if (!BRANCH_KEYS.has(key)) throw new UnsupportedFeatureError(`cannot balance a /Pages branch with /${key}`);
        }
        const inherited = new Map(branch.inherited);
        const nonNullInherited = new Map(branch.nonNullInherited);
        for (const key of INHERITABLE_PAGE_KEYS) {
          const value = child.get(key);
          if (value === undefined) continue;
          inherited.set(key, value);
          if (resolve(value) != null) nonNullInherited.set(key, value);
        }
        stack.push({ reference: childRef, kids, next: 0, inherited, nonNullInherited });
      }
    }
    yield context.progress('balanceWalk', ++edges);
  }

  // Build equally deep levels. Divide a level into nearly equal groups so
  // the last branch is not left with a single child whenever one more fits.
  let built = 0;
  while (level.length > maxKids) {
    const parents: OutputNode[] = [];
    let start = 0;
    for (let groups = Math.ceil(level.length / maxKids); groups > 0; groups--) {
      const end = start + Math.ceil((level.length - start) / groups);
      const dict: PdfDict = new Map([['Type', name('Pages')]]);
      const reference = allocate(dict);
      const count = attachChildren(dict, reference, level, start, end);
      parents.push({ reference, dict, count });
      start = end;
      yield context.progress('balanceBranches', ++built);
    }
    level = parents;
  }
  const rootCopy = new Map(root);
  attachChildren(rootCopy, rootRef, level, 0, level.length);
  output.set(rootRef.num, rootCopy);
  yield context.progress('balanceBranches', ++built);
  return output;
}

function attachChildren(dict: PdfDict, reference: PdfRef, level: OutputNode[], start: number, end: number): number {
  const kids: PdfArray = [];
  let count = 0;
  for (let i = start; i < end; i++) {
    const child = level[i]!;
    child.dict.set('Parent', reference);
    kids.push(child.reference);
    count += child.count;
  }
  dict.set('Kids', kids);
  dict.set('Count', count);
  return count;
}
