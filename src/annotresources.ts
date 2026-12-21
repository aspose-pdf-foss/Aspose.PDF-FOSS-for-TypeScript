import type { Document } from './document.js';
import { REPLY_MARKUP_SUBTYPES } from './annotation.js';
import {
  isArray, isDict, isName, isRef, isStream, isString, name, type PdfDict, type PdfObject, type PdfRef, type PdfStream,
} from './types.js';

/** Copy detached resources with one reference map per source PDF. Resource
 *  dictionaries can contain cycles and can point back into document structure.
 *  Never let those back pointers pull pages or unselected annotations along. */
export class ReviewResources {
  private readonly refs = new Map<number | PdfStream, PdfRef>();
  private readonly excluded = new Set<PdfObject>();

  constructor(private readonly source: Document, private readonly draft: Document) {
    for (const page of source.Pages) {
      this.excluded.add(page.Dict);
      const contents = source.resolve(page.Dict.get('Contents'));
      if (isStream(contents) || isArray(contents)) this.excluded.add(contents);
      if (isArray(contents)) for (const entry of contents) {
        const stream = source.resolve(entry);
        if (isStream(stream)) this.excluded.add(stream);
      }
    }
  }

  private forbidden(value: PdfObject): boolean {
    if (this.excluded.has(value)) return true;
    if (!isDict(value)) return false;
    const type = this.source.resolve(value.get('Type'));
    if (isName(type)) return ['Annot', 'Page', 'Pages', 'Catalog', 'Sig', 'Action', 'StructElem', 'OCG', 'OCMD'].includes(type.name);
    const sub = this.source.resolve(value.get('Subtype'));
    return value.has('FT') || (isName(sub) && (REPLY_MARKUP_SUBTYPES.has(sub.name) ||
      sub.name === 'Popup' || sub.name === 'Widget' || sub.name === 'Link'));
  }

  copy(value: PdfObject, omitted: () => void, depth = 0): PdfObject | undefined {
    this.source.loadLimits.enforce('maxNestingDepth', depth, 'annotation resources');
    const object = this.source.resolve(value);
    if (this.forbidden(object) || isRef(object) || (isRef(value) && object === null)) {
      omitted();
      return undefined;
    }
    // Streams can occur directly in the live object model but must be
    // indirect on disk. Reserve first so a resource cycle closes on its copy.
    const key = isStream(object) ? object : isRef(value) ? value.num : undefined;
    if (key !== undefined) {
      const known = this.refs.get(key);
      if (known) return known;
      const ref = this.draft.allocObject(null);
      this.refs.set(key, ref);
      this.draft.replaceObject(ref.num, this.body(object, omitted, depth));
      return ref;
    }
    return this.body(object, omitted, depth);
  }

  private body(value: PdfObject, omitted: () => void, depth: number): PdfObject {
    if (isName(value)) return name(value.name);
    if (isString(value)) return { kind: 'string', bytes: new Uint8Array(value.bytes) };
    if (isArray(value)) return value.map(entry => this.copy(entry, omitted, depth + 1) ?? null);
    if (!isDict(value) && !isStream(value)) return value;
    const dict: PdfDict = new Map();
    for (const [k, child] of isDict(value) ? value : value.dict) {
      const result = this.copy(child, omitted, depth + 1);
      if (result !== undefined) dict.set(k, result);
    }
    if (isDict(value)) return dict;
    return { kind: 'stream', dict, raw: new Uint8Array(value.raw) };
  }
}
