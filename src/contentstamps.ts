import type { Document } from './document.js';
import type { Page } from './page.js';
import { decodePdfText, encodePdfText } from './metadata.js';
import { lookupNumberTree } from './numbertree.js';
import {
  appendContent, normalizeContents, prependContent, scopedContent, streamOf,
} from './pagecontent.js';
import { enc } from './serialize.js';
import { isArray, isDict, isName, isString, name, type PdfObject, type PdfStream } from './types.js';

/** Persistent identity of a single placement in a page's paint order. */
export interface ContentStamp {
  /** Caller-supplied nonempty string or safe integer. Placements can share an ID. */
  id: string | number;
  kind: 'text' | 'image' | 'page';
}

function validId(id: unknown): id is ContentStamp['id'] {
  return typeof id === 'string' ? id.length > 0 : Number.isSafeInteger(id);
}

export function checkId(id: unknown): void {
  if (!validId(id)) throw new TypeError('stampId must be a nonempty string or safe integer');
}

type StampWriter = (doc: Document, page: Page, body: Uint8Array, mcid?: number) => void;

/** Select before allocating resources so invalid identifiers leave the page untouched. */
export function stampWriter(id: ContentStamp['id'] | undefined, kind: ContentStamp['kind'], behind = false,
  origin?: readonly number[]): StampWriter {
  if (id === undefined) return behind ? prependContent : appendContent;
  checkId(id);
  return (doc, page, body, mcid) => {
    const stream = streamOf(scopedContent(doc, body));
    stream.dict.set('AsposeStampID', typeof id === 'string' ? { kind: 'string', bytes: encodePdfText(id) } : id);
    stream.dict.set('AsposeStampKind', name(kind));
    if (origin && Number.isFinite(origin[0]) && Number.isFinite(origin[1]))
      stream.dict.set('AsposeStampOrigin', [origin[0], origin[1]]);
    if (mcid !== undefined) stream.dict.set('AsposeStampMCID', mcid);
    const placement = doc.allocObject(stream);
    const existing = normalizeContents(doc, page.Dict.get('Contents'));
    // Keep both ends of the graphics-state scope when the placement is removed.
    if (existing.length) {
      existing.unshift(doc.allocObject(streamOf(enc('\nq\n'))));
      existing.push(doc.allocObject(streamOf(enc('\nQ\n'))));
    }
    if (behind) existing.unshift(placement);
    else existing.push(placement);
    page.Dict.set('Contents', existing);
  };
}

export function readStamp(stream: PdfStream): ContentStamp | undefined {
  const kind = stream.dict.get('AsposeStampKind');
  if (!isName(kind) || (kind.name !== 'text' && kind.name !== 'image' && kind.name !== 'page')) return;
  const raw = stream.dict.get('AsposeStampID');
  const id = isString(raw) ? decodePdfText(raw.bytes) : raw;
  if (validId(id)) return { id, kind: kind.name };
}

/** Rewriting an operator keeps its enclosing placement and tag removable. */
export function copyStampIdentity(source: PdfStream, target: PdfStream): void {
  for (const key of ['AsposeStampID', 'AsposeStampKind', 'AsposeStampMCID',
    'AsposeStampOrigin', 'AsposeStampOffset', 'AsposeStampHidden']) {
    const value = source.dict.get(key);
    if (value !== undefined) target.dict.set(key, value);
  }
}

/** Release only this page's content kid. Other pages can use the same MCID
 * under the same element. Slot numbers in the parent tree must remain stable. */
export function releaseTag(doc: Document, page: Page, mcid: number): void {
  const key = doc.resolve(page.Dict.get('StructParents'));
  const parents = doc.resolve(doc.GetStructTree()?.Dict.get('ParentTree'));
  if (typeof key !== 'number' || !isDict(parents)) return;
  const slots = doc.resolve(lookupNumberTree(doc, parents, key));
  if (!isArray(slots)) return;
  const element = doc.resolve(slots[mcid]);
  if (!isDict(element)) return;
  const kids = doc.resolve(element.get('K'));
  const matches = (kid: PdfObject) => {
    const k = doc.resolve(kid);
    if (isDict(k)) {
      const type = k.get('Type');
      return isName(type) && type.name === 'MCR' && !k.has('Stm') &&
        doc.resolve(k.get('MCID')) === mcid && doc.resolve(k.get('Pg') ?? element.get('Pg')) === page.Dict;
    }
    return k === mcid && doc.resolve(element.get('Pg')) === page.Dict;
  };
  if (isArray(kids)) {
    const remaining = kids.filter(k => !matches(k));
    if (remaining.length === kids.length) return;
    element.set('K', remaining);
  } else if (kids !== undefined && matches(kids)) element.delete('K');
  else return;
  slots[mcid] = null;
}
