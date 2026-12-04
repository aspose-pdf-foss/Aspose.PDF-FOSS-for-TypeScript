import type { ColumnBand, ColumnRun } from './columnlayout.js';
import { resolveAppearance } from './annotappearance.js';
import { quadsBBox } from './annotdraw.js';
import type { Document } from './document.js';
import { resolveNamedDest } from './outline.js';
import type { Page } from './page.js';
import { visitDestinations } from './resizepages.js';
import type { Rect } from './text.js';
import { isArray, isDict, isName, isRef, isString, type PdfDict, type PdfObject } from './types.js';

// Popups, replies, structure parents and actions can carry positions or
// relationships beyond the highlight itself.
const highlightKeys = new Set(('Type Subtype Rect QuadPoints AP AS P Contents NM M F Border C T ' +
  'CreationDate Subj CA ca BM RC BS').split(' '));

function coordinates(doc: Document, raw: PdfObject | undefined): number[] | undefined {
  const values = doc.resolve(raw);
  if (!isArray(values)) return;
  const coords = Array.from(values, v => doc.resolve(v));
  if (coords.every((v): v is number => typeof v === 'number' && Number.isFinite(v))) return coords;
}

function contains(outer: readonly number[], inner: readonly number[]): boolean {
  return inner[0] >= outer[0] && inner[1] >= outer[1] && inner[2] <= outer[2] && inner[3] <= outer[3];
}

function include(box: Rect, other: readonly number[]): void {
  box[0] = Math.min(box[0], other[0]); box[1] = Math.min(box[1], other[1]);
  box[2] = Math.max(box[2], other[2]); box[3] = Math.max(box[3], other[3]);
}

interface MarkedColumn {
  band: ColumnBand;
  extent: Rect;
  /** Bottom to top. Ceiling is the highest top through this index. */
  lines: { bounds: Rect; ceiling: number }[];
}

function indexBand(band: ColumnBand, runs: readonly Pick<ColumnRun, 'ink'>[]): MarkedColumn {
  const extent: Rect = [Infinity, Infinity, -Infinity, -Infinity];
  let ceiling = -Infinity;
  const lines = [...band.lines].reverse().map(line => {
    include(extent, line.bounds);
    for (const i of line.runs) if (runs[i]) include(extent, runs[i].ink);
    ceiling = Math.max(ceiling, line.bounds[3]);
    return { bounds: line.bounds, ceiling };
  });
  return { band, extent, lines };
}

/** Match each horizontal quad against a single line, regardless of whether
 * the producer ordered its corners clockwise or in Acrobat's Z order. */
function quadBand(quad: number[], rect: number[], columns: MarkedColumn[]): MarkedColumn | undefined {
  const { minX, minY, maxX, maxY } = quadsBBox(quad);
  if (!(minX < maxX && minY < maxY && contains(rect, [minX, minY, maxX, maxY]))) return;
  let corners = 0;
  for (let i = 0; i < 8; i += 2) {
    const x = quad[i], y = quad[i + 1];
    if ((x !== minX && x !== maxX) || (y !== minY && y !== maxY)) return;
    corners |= 1 << (Number(x === maxX) + 2 * Number(y === maxY));
  }
  if (corners !== 15) return;
  let owner: MarkedColumn | undefined;
  for (const column of columns) {
    const { lines } = column;
    let lo = 0, hi = lines.length;
    while (lo < hi) {
      const mid = Math.floor((lo + hi) / 2);
      if (lines[mid].ceiling <= minY) lo = mid + 1;
      else hi = mid;
    }
    for (let i = lo; i < lines.length && lines[i].bounds[1] < maxY; i++) {
      const [left, bottom, right, top] = lines[i].bounds;
      if (left >= maxX || right <= minX || top <= minY) continue;
      // Allow padding and descenders below the extractor's baseline-to-em box.
      const centerY = (minY + maxY) / 2;
      if (owner || minX < left - 1 || maxX > right + 1 || centerY < bottom || centerY > top) return;
      owner = column;
    }
  }
  return owner;
}

function planHighlight(doc: Document, annot: PdfDict, columns: MarkedColumn[], body: Rect): (() => void) | undefined {
  const subtype = doc.resolve(annot.get('Subtype'));
  if (!isName(subtype) || subtype.name !== 'Highlight' || [...annot.keys()].some(key => !highlightKeys.has(key))
    || (annot.has('AP') && !resolveAppearance(doc, annot))) return;
  const rect = coordinates(doc, annot.get('Rect')), points = coordinates(doc, annot.get('QuadPoints'));
  if (rect?.length !== 4 || !contains(body, rect) || !points?.length || points.length % 8) return;
  let owner: MarkedColumn | undefined;
  for (let i = 0; i < points.length; i += 8) {
    const band = quadBand(points.slice(i, i + 8), rect, columns);
    if (!band || (owner && owner !== band)) return;
    owner = band;
  }
  include(owner!.extent, rect);
  const { dx, dy } = owner!.band;
  const translate = (v: number, i: number) => v + (i % 2 ? dy : dx);
  const movedRect = rect.map(translate);
  if (!contains(body, movedRect)) return;
  return () => {
    if (!dx && !dy) return;
    // Fresh geometry arrays preserve shared indirect objects. The viewer
    // places the same appearance stream's bounding box into the new /Rect.
    annot.set('Rect', movedRect);
    annot.set('QuadPoints', points.map(translate));
  };
}

function canKeepDestinations(doc: Document, page: Page, pages: readonly Page[]): boolean {
  const names = doc.resolve(doc.catalog().get('Names'));
  if (isDict(names) && names.has('JavaScript')) return false;
  const leaves = new Set(pages.map(p => p.Dict));
  let valid = true;
  visitDestinations(doc, pages, raw => {
    if (!valid || raw == null) return;
    let dest: PdfObject | undefined = doc.resolve(raw);
    if (isName(dest) || isString(dest)) dest = resolveNamedDest(doc, isName(dest) ? dest.name : dest.bytes);
    if (isDict(dest)) dest = doc.resolve(dest.get('D'));
    if (!isArray(dest)) { valid = false; return; }
    const target = doc.resolve(dest[0]);
    if (!isRef(dest[0]) || !isDict(target) || !leaves.has(target)) { valid = false; return; }
    if (target !== page.Dict) return;
    const kind = doc.resolve(dest[1]);
    if (!isName(kind)) { valid = false; return; }
    switch (kind.name) {
      case 'Fit': case 'FitB': valid = dest.length === 2; break;
      case 'FitH': case 'FitBH': case 'FitV': case 'FitBV': valid = dest.length === 3 && dest[2] === null; break;
      case 'XYZ': {
        const zoom = doc.resolve(dest[4]);
        valid = dest.length === 5 && dest[2] === null && dest[3] === null
          && (dest[4] === null || (typeof zoom === 'number' && Number.isFinite(zoom) && zoom >= 0));
        break;
      }
      default: valid = false;
    }
  }, action => {
    const kind = doc.resolve(action.get('S'));
    if (!isName(kind) || !['GoTo', 'URI', 'GoToR'].includes(kind.name) || (kind.name === 'GoTo' && !action.has('D')))
      valid = false;
  });
  return valid;
}

export function planColumnHighlights(doc: Document, page: Page, bands: readonly ColumnBand[], body: Rect,
  runs: readonly Pick<ColumnRun, 'ink'>[] = []):
  (() => void) | 'annotations' | 'destination' {
  const pages = doc.Pages, edits: (() => void)[] = [], owned = new Set<PdfDict>();
  const list = doc.resolve(page.Dict.get('Annots'));
  if (!isArray(list) && (list !== null || isRef(page.Dict.get('Annots')))) return 'annotations';
  const columns = isArray(list) && list.length ? bands.map(b => indexBand(b, runs)) : [];
  if (isArray(list)) for (const entry of list) {
    const annot = doc.resolve(entry);
    if (!isDict(annot) || owned.has(annot) || (annot.has('P') && doc.resolve(annot.get('P')) !== page.Dict))
      return 'annotations';
    const edit = planHighlight(doc, annot, columns, body);
    if (!edit) return 'annotations';
    owned.add(annot);
    edits.push(edit);
  }
  // An appearance may paint anywhere inside its /Rect. Include these boxes
  // alongside glyph ink when checking the original gutter and stacked bands.
  for (let i = 1; i < columns.length; i++) {
    const prior = columns[i - 1], current = columns[i];
    if (prior.extent[2] > current.extent[0] ||
      current.extent[3] + current.band.dy > prior.extent[1] + prior.band.dy) return 'annotations';
  }
  if (owned.size) for (const other of pages) {
    if (other.Dict === page.Dict) continue;
    const others = doc.resolve(other.Dict.get('Annots'));
    if (isArray(others) && others.some(entry => {
      const annot = doc.resolve(entry);
      return isDict(annot) && owned.has(annot);
    })) return 'annotations';
  }
  if (!canKeepDestinations(doc, page, pages)) return 'destination';
  return () => { for (const edit of edits) edit(); };
}
