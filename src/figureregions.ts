import type { Document } from './document.js';
import type { Page } from './page.js';
import type { StructElement } from './struct.js';
import { FigureContent } from './figurecontent.js';
import { deviceBbox, extractPaths } from './paths.js';
import type { Rect } from './text.js';

/** Unrotated PDF page coordinates, suitable for pageRegionRenderer. */
export interface FigureRegion { page: Page; bbox: Rect; tag?: StructElement }

// Bound untagged path parsing across every invocation of a form, then independently bound
// the pairwise component search (at most 32,640 box comparisons per page).
const MAX_WALK_BYTES = 256 * 1024;
const MAX_SUBPATHS = 256;
const JOIN_GAP = 4; // points, e.g. the gap between a plot's baseline and bars

function visibleBox(box: Rect, crop: number[]): Rect | undefined {
  const clipped: Rect = [Math.max(box[0], crop[0]), Math.max(box[1], crop[1]),
    Math.min(box[2], crop[2]), Math.min(box[3], crop[3])];
  return clipped.every(Number.isFinite) && clipped[0] < clipped[2] && clipped[1] < clipped[3] ? clipped : undefined;
}

interface Mark { box: Rect; filled: boolean; trace: boolean }

function inferredRegions(doc: Document, page: Page): Rect[] {
  const marks: Mark[] = [];
  const crop = page.CropBox;
  let count = 0;
  for (const path of extractPaths(doc, page, { skipHidden: true }, { maxBytes: MAX_WALK_BYTES })) {
    if (path.artifact || (!path.fill && !path.stroke)) continue;
    for (const sub of path.subpaths) {
      if (++count > MAX_SUBPATHS) return [];
      const points = sub.segments;
      if (points.length < 2) continue;
      const curved = points.some(p => p.op === 'cubic');
      const start = points[0].pt, end = points[points.length - 1].pt;
      const returnsToStart = start[0] === end[0] && start[1] === end[1];
      // A plain stroked frame can enclose an entire page of unrelated marks.
      const frame = !curved && ((sub.closed && points.length === 4) || (returnsToStart && points.length === 5));
      if (frame && !path.fill) continue;
      const raw = deviceBbox([sub], path.ctm);
      const pad = path.stroke ? Math.max(0.25, path.lineWidth / 2) : 0;
      const box = visibleBox([raw[0] - pad, raw[1] - pad, raw[2] + pad, raw[3] + pad], crop);
      if (!box) continue;
      if (frame && box[2] - box[0] >= 0.9 * (crop[2] - crop[0]) &&
          box[3] - box[1] >= 0.9 * (crop[3] - crop[1])) continue;
      const spansArea = raw[2] - raw[0] >= 3 && raw[3] - raw[1] >= 3;
      const [x, y] = points[0].pt;
      const dx = points[1].pt[0] - x, dy = points[1].pt[1] - y;
      const bends = points.slice(2).some(({ pt }) => Math.abs(dx * (pt[1] - y) - dy * (pt[0] - x)) > 1e-6);
      marks.push({ box, filled: !!path.fill && spansArea,
        trace: spansArea && (curved || (!sub.closed && points.length >= 4 && bends)) });
    }
  }

  const regions: Rect[] = [];
  const visited = new Set<number>();
  for (let first = 0; first < marks.length; first++) {
    if (visited.has(first)) continue;
    const component = [first];
    visited.add(first);
    const extent: Rect = [...marks[first].box];
    let fills = 0, hasTrace = false;
    for (let i = 0; i < component.length; i++) {
      const { box, filled, trace } = marks[component[i]];
      if (filled) fills++;
      hasTrace ||= trace;
      extent[0] = Math.min(extent[0], box[0]); extent[1] = Math.min(extent[1], box[1]);
      extent[2] = Math.max(extent[2], box[2]); extent[3] = Math.max(extent[3], box[3]);
      for (let j = first + 1; j < marks.length; j++) {
        if (visited.has(j)) continue;
        const other = marks[j].box;
        if (box[0] > other[2] + JOIN_GAP || other[0] > box[2] + JOIN_GAP ||
            box[1] > other[3] + JOIN_GAP || other[1] > box[3] + JOIN_GAP) continue;
        visited.add(j);
        component.push(j);
      }
    }
    if ((fills >= 2 || hasTrace) && extent[2] - extent[0] >= 12 && extent[3] - extent[1] >= 12) regions.push(extent);
  }
  return regions;
}

/** Find candidate extents in unrotated page space, clipped to the CropBox.
 *  A page with structure ownership or StructParents skips path inference.
 *  A declared figure box still needs a separate content check before export.
 *  Results follow requested page order and, for tags, structure-tree order. */
export function detectFigureRegions(doc: Document, pages: readonly Page[]): FigureRegion[] {
  const regions: FigureRegion[] = [];
  for (const step of figureRegionSteps(doc, pages))
    if ('regions' in step) for (const region of step.regions) regions.push(region);
  return regions;
}

type RegionStep = { elementsVisited: number } | { page: Page; regions: FigureRegion[] };

export function* figureRegionSteps(doc: Document, pages: readonly Page[]): Generator<RegionStep> {
  const selected = new Set(pages);
  const tagged = new Set<Page>();
  const byPage = new Map<Page, FigureRegion[]>();
  const figures = new FigureContent(doc, undefined, true);
  const stack = (doc.GetStructTree()?.Children ?? []).reverse();
  const seen = new Set<StructElement['Dict']>();
  while (stack.length) {
    const el = stack.pop()!;
    if (seen.has(el.Dict)) continue;
    seen.add(el.Dict);
    const owner = el.Page;
    if (owner) tagged.add(owner);
    for (const item of el.ContentItems) if (item.page) tagged.add(item.page);
    const isFigure = el.StandardType === 'Figure';
    // Extent measurement may walk page content. Give async callers control
    // before each such measurement and periodically on long tag-only walks.
    if (isFigure || seen.size % 64 === 0) yield { elementsVisited: seen.size };
    if (isFigure) {
      const layout = el.LayoutAttributes?.bbox;
      let layoutPage = owner;
      if (layout && !owner) {
        const refs = figures.extentsOf(el, () => false);
        if (refs.size === 1) layoutPage = refs.keys().next().value;
      }
      const declared = layoutPage && layout && visibleBox(layout, layoutPage.CropBox);
      const extents = figures.extentsOf(el, page => selected.has(page) && !(declared && layoutPage === page));
      for (const [page, measured] of extents) {
        tagged.add(page);
        if (!selected.has(page)) continue;
        const bbox = (page === layoutPage && declared) ||
          (measured && visibleBox(measured, page.CropBox));
        if (!bbox) continue;
        const region = { page, bbox, tag: el };
        const list = byPage.get(page);
        if (list) list.push(region); else byPage.set(page, [region]);
      }
    } else {
      const children = el.Children;
      for (let i = children.length - 1; i >= 0; i--) stack.push(children[i]);
    }
  }
  for (const page of pages) {
    const regions: FigureRegion[] = tagged.has(page) || page.Dict.has('StructParents')
      ? byPage.get(page) ?? []
      : inferredRegions(doc, page).map(bbox => ({ page, bbox }));
    yield { page, regions };
  }
}
