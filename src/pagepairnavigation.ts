import type { Document } from './document.js';
import type { Page } from './page.js';
import type { Rect } from './text.js';
import { resolveNamedDest } from './outline.js';
import { visitDestinations } from './resizepages.js';
import { isArray, isDict, isName, isRef, isString, type PdfArray, type PdfDict, type PdfObject } from './types.js';

type Edit = () => void;
// Permit only entries whose position or ownership is known. In particular a
// popup, reply, structure parent or additional action requires a wider move.
const annotationKeys = new Set(('Type Subtype Rect P Contents NM M F AP AS Border C T CreationDate Subj ' +
  'CA ca BM Name Open H BS A Dest QuadPoints').split(' '));

function localTarget(doc: Document, raw: PdfObject | undefined): PdfObject | undefined {
  let value: PdfObject | undefined = doc.resolve(raw);
  if (isName(value) || isString(value)) value = resolveNamedDest(doc, isName(value) ? value.name : value.bytes);
  return isDict(value) ? doc.resolve(value.get('D')) : value;
}

function simpleAnnotation(doc: Document, annot: PdfDict): boolean {
  if ([...annot.keys()].some(key => !annotationKeys.has(key))) return false;
  const subtype = doc.resolve(annot.get('Subtype'));
  if (!isName(subtype)) return false;
  if (subtype.name === 'Text') return !['A', 'Dest', 'QuadPoints'].some(key => annot.has(key));
  if (subtype.name !== 'Link' || annot.has('A') === annot.has('Dest')) return false;
  if (annot.has('Dest')) return isArray(localTarget(doc, annot.get('Dest')));
  const action = doc.resolve(annot.get('A'));
  if (!isDict(action)) return false;
  const kind = doc.resolve(action.get('S'));
  if (!isName(kind)) return false;
  if (kind.name === 'URI') {
    const uri = doc.resolve(action.get('URI'));
    return isString(uri) && uri.bytes.length > 0 && [...action.keys()].every(k => ['Type', 'S', 'URI', 'IsMap'].includes(k));
  }
  return kind.name === 'GoTo' && isArray(localTarget(doc, action.get('D')))
    && [...action.keys()].every(k => ['Type', 'S', 'D'].includes(k));
}

function numbers(doc: Document, raw: PdfObject | undefined): number[] | undefined {
  const value = doc.resolve(raw);
  if (!isArray(value)) return;
  const coords = Array.from(value, v => doc.resolve(v));
  if (coords.every((v): v is number => typeof v === 'number' && Number.isFinite(v))) return coords;
}

function planGeometry(doc: Document, annot: PdfDict, moved: boolean, dy: number,
  body: Rect, firstBottom: number, edits: Edit[]): boolean {
  const rect = numbers(doc, annot.get('Rect'));
  if (!rect || rect.length !== 4) return false;
  const [x0, y0, x1, y1] = rect;
  if (!(x0 < x1 && y0 < y1 && x0 >= body[0] && y0 >= body[1] && x1 <= body[2] && y1 <= body[3])) return false;
  if (moved ? y0 + dy < body[1] || y1 + dy > Math.min(body[3], firstBottom) : y0 < firstBottom) return false;
  if (annot.has('QuadPoints')) {
    const quad = numbers(doc, annot.get('QuadPoints'));
    if (!quad?.length || quad.length % 8 || !quad.every((v, i) => i % 2 ? v >= y0 && v <= y1 : v >= x0 && v <= x1))
      return false;
    if (moved) edits.push(() => annot.set('QuadPoints', quad.map((v, i) => i % 2 ? v + dy : v)));
  }
  if (moved) edits.push(() => annot.set('Rect', [x0, y0 + dy, x1, y1 + dy]));
  return true;
}

const viewLengths = new Map([
  ['XYZ', 5], ['Fit', 2], ['FitH', 3], ['FitV', 3], ['FitR', 6], ['FitB', 2], ['FitBH', 3], ['FitBV', 3],
]);

/** Vertical coordinates move with the target text. A null coordinate keeps
 * the viewer's current value, and zoom and horizontal coordinates survive. */
function planView(doc: Document, dest: PdfArray, dy: number, targetCrop: number[] | undefined, edits: Edit[]): boolean {
  const kind = doc.resolve(dest[1]);
  if (!isName(kind) || viewLengths.get(kind.name) !== dest.length) return false;
  const coords = dest.slice(2).map(v => doc.resolve(v));
  if (kind.name === 'FitR' && !(typeof coords[0] === 'number' && typeof coords[1] === 'number'
    && typeof coords[2] === 'number' && typeof coords[3] === 'number'
    && coords[0] < coords[2] && coords[1] < coords[3])) return false;
  for (const [i, v] of coords.entries()) {
    if (v === null && kind.name !== 'FitR' && !isRef(dest[i + 2])) continue;
    if (typeof v !== 'number' || !Number.isFinite(v) || (kind.name === 'XYZ' && i === 2 && v < 0)) return false;
    const vertical = kind.name === 'FitH' || kind.name === 'FitBH' || (kind.name === 'XYZ' && i === 1)
      || (kind.name === 'FitR' && (i === 1 || i === 3));
    if (vertical && targetCrop) {
      if (!Number.isFinite(v + dy) || v + dy < targetCrop[1] || v + dy > targetCrop[3]) return false;
      edits.push(() => { dest[i + 2] = v + dy; });
    }
  }
  return true;
}

export function planPairNavigation(doc: Document, first: Page, second: Page, dy: number,
  body: Rect, firstBottom: number): Edit | 'annotations' | 'destination' {
  const edits: Edit[] = [], pages = doc.Pages, firstRef = doc.pageRef(first.Number);
  const owned = new Set<PdfDict>();
  const existing = doc.resolve(first.Dict.get('Annots')), incoming = doc.resolve(second.Dict.get('Annots'));
  for (const [page, list] of [[first, existing], [second, incoming]] as const) {
    if (list === null && !isRef(page.Dict.get('Annots'))) continue;
    if (!isArray(list)) return 'annotations';
    for (const entry of list) {
      const annot = doc.resolve(entry);
      if (!isDict(annot) || owned.has(annot) || (annot.has('P') && doc.resolve(annot.get('P')) !== page.Dict)
        || (page === second && annot.has('AP'))
        || !simpleAnnotation(doc, annot) || !planGeometry(doc, annot, page === second, dy, body, firstBottom, edits))
        return 'annotations';
      owned.add(annot);
      if (page === second) edits.push(() => annot.set('P', firstRef));
    }
  }
  if (owned.size) for (const page of pages) {
    if (page.Dict === first.Dict || page.Dict === second.Dict) continue;
    const list = doc.resolve(page.Dict.get('Annots'));
    if (isArray(list) && list.some(entry => {
      const a = doc.resolve(entry);
      return isDict(a) && owned.has(a);
    })) return 'annotations';
  }
  if (isArray(incoming) && incoming.length) edits.push(() => {
    first.Dict.set('Annots', (isArray(existing) ? existing : []).concat(incoming));
    second.Dict.delete('Annots');
  });

  const seen = new Set<PdfArray>();
  const pageRefs = new Map(pages.map(page => {
    const r = doc.pageRef(page.Number);
    return [r.num, r.gen];
  }));
  const names = doc.resolve(doc.catalog().get('Names'));
  let valid = !(isDict(names) && names.has('JavaScript'));
  visitDestinations(doc, pages, raw => {
    if (!valid || raw == null) return;
    const dest = localTarget(doc, raw);
    if (!isArray(dest)) { valid = false; return; }
    if (seen.has(dest)) return;
    seen.add(dest);
    const target = dest[0];
    if (!isRef(target) || pageRefs.get(target.num) !== target.gen) { valid = false; return; }
    const moved = doc.resolve(target) === second.Dict;
    valid = planView(doc, dest, dy, moved ? first.CropBox : undefined, edits);
    if (moved) edits.push(() => { dest[0] = firstRef; });
  }, action => {
    const kind = doc.resolve(action.get('S'));
    if (!isName(kind) || !['GoTo', 'URI', 'GoToR'].includes(kind.name) || (kind.name === 'GoTo' && !action.has('D')))
      valid = false;
  });
  return valid ? () => { for (const edit of edits) edit(); } : 'destination';
}
