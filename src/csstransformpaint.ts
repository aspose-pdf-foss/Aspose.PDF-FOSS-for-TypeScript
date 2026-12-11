/** Apply one CSS painting transform to PDF content and its new annotations. */
import type { FlowFragmentArea, FlowPageArea, PlaceContext } from './flowelement.js';
import { apply, IDENTITY, invert, mul, translate, type Matrix, type Rect } from './text.js';
import { bounds, boxCorners } from './tableorient.js';
import { appendTransformedDrawing, type DrawingClip } from './pagecontent.js';
import { isArray, isDict, isName, type PdfDict } from './types.js';
import { finiteArray, wrapWidgetAppearance, type WidgetTransform } from './widgettransform.js';
import type { RunLinkGeometry } from './runlink.js';

type Doc = PlaceContext['doc'];

function determinant([a, b, c, d]: Matrix): number {
  return a * d - b * c;
}

function isTranslation([a, b, c, d]: Matrix): boolean {
  return a === 1 && b === 0 && c === 0 && d === 1;
}

function widgetAppearance(doc: Doc, dict: PdfDict, from: Rect, to: Rect, matrix: Matrix): void {
  const ap = doc.resolve(dict.get('AP'));
  if (!isDict(ap)) return;
  const transform: WidgetTransform = {
    box: [0, 0, from[2] - from[0], from[3] - from[1]],
    matrix: mul(mul(translate(from[0], from[1]), matrix), translate(-to[0], -to[1])),
  };
  const mapped = new Map(ap);
  for (const key of ['N', 'R', 'D']) {
    const entry = ap.get(key);
    const resolved = doc.resolve(entry);
    if (isDict(resolved)) mapped.set(key, new Map([...resolved].map(
      ([state, form]) => [state, wrapWidgetAppearance(doc, form, transform)])));
    else if (entry !== undefined) mapped.set(key, wrapWidgetAppearance(doc, entry, transform));
  }
  dict.set('AP', mapped);
}

function placeAnnotation(doc: Doc, dict: PdfDict, matrix: Matrix): void {
  const from = finiteArray(doc, dict.get('Rect'), 4) as Rect | undefined;
  if (from === undefined) return;
  const subtype = doc.resolve(dict.get('Subtype'));
  if (!isName(subtype)) return;
  if (subtype.name === 'Link') {
    const existing = doc.resolve(dict.get('QuadPoints'));
    const raw = isArray(existing) && existing.length > 0 && existing.length % 8 === 0
      ? finiteArray(doc, existing, existing.length) : undefined;
    const points = raw === undefined ? boxCorners(from, matrix)
      : raw.flatMap((x, i) => i % 2 === 0 ? [apply(matrix, x, raw[i + 1])] : []);
    if (determinant(matrix) < 0) {
      // Link quads are counterclockwise in PDF's upward coordinate space.
      for (let i = 0; i < points.length; i += 4) [points[i + 1], points[i + 3]] = [points[i + 3], points[i + 1]];
    }
    dict.set('Rect', bounds(points));
    dict.set('QuadPoints', points.flat());
  } else if (subtype.name === 'Widget') {
    const to = bounds(boxCorners(from, matrix));
    if (!(to[2] > to[0] && to[3] > to[1])) return;
    widgetAppearance(doc, dict, from, to, matrix);
    dict.set('Rect', to);
  }
}

interface TransformScope {
  matrix: Matrix;
  added: Map<PdfDict, Matrix | null>;
}

const scopes = new WeakMap<PdfDict, TransformScope>();

export function currentPaintTransform(page: PlaceContext['page']): Matrix | undefined {
  return scopes.get(page.Dict)?.matrix;
}

/** Snapshot the source scope now so a link can be created on another page's
 * turn. Its annotation must not inherit whatever scope its target is in. */
export function captureLinkGeometry(page: PlaceContext['page'], pageCoordinates = false): (dict: PdfDict) => void {
  const matrix = pageCoordinates ? undefined : scopes.get(page.Dict)?.matrix;
  return dict => {
    scopes.get(page.Dict)?.added.set(dict, null);
    if (matrix !== undefined) placeAnnotation(page.Document, dict, matrix);
  };
}

export function paintedFragmentTarget(page: PlaceContext['page'], x: number, top: number, area?: FlowPageArea) {
  const matrix = scopes.get(page.Dict)?.matrix;
  if (matrix === undefined) return { page, x, top };
  [x, top] = apply(matrix, x, top);
  const pageAt = printPageLookup(matrix, area);
  if (pageAt === undefined || area === undefined || (top >= area.top - area.height && top <= area.top))
    return { page, x, top };
  const index = Math.max(0, area.index + Math.floor((area.top - top) / area.height));
  return {
    page: index === area.index ? page : pageAt(checkedPageIndex(page.Document, index)),
    x,
    top: Math.min(area.top, top + (index - area.index) * area.height),
  };
}

/** CSS matrices are applied per drawing scope. Annotation geometry receives
 *  the composed matrix once so nested rotations do not inflate widget boxes. */
export function paintWithTransform(ctx: Pick<PlaceContext, 'doc' | 'page'>, matrix: Matrix, paint: () => void, clip?: DrawingClip): void {
  const { doc, page } = ctx;
  const before = doc.resolve(page.Dict.get('Annots'));
  const first = isArray(before) ? before.length : 0;
  const parent = scopes.get(page.Dict);
  const scope = {
    matrix: parent === undefined ? matrix : mul(matrix, parent.matrix),
    added: parent?.added ?? new Map<PdfDict, Matrix | null>(),
  };
  scopes.set(page.Dict, scope);
  try {
    appendTransformedDrawing(doc, page, matrix, paint, clip);
    const entries = doc.resolve(page.Dict.get('Annots'));
    if (isArray(entries)) {
      for (let i = first; i < entries.length; i++) {
        const dict = doc.resolve(entries[i]);
        if (isDict(dict) && !scope.added.has(dict)) scope.added.set(dict, scope.matrix);
      }
    }
    if (parent === undefined) {
      for (const [dict, cm] of scope.added) {
        if (cm !== null) placeAnnotation(doc, dict, cm);
      }
    }
  } finally {
    if (parent === undefined) scopes.delete(page.Dict);
    else scopes.set(page.Dict, parent);
  }
}

export type LinkPageClip = (rect: Rect) => RunLinkGeometry | undefined;
type TextPaint = (page: PlaceContext['page'], clipLink: LinkPageClip, primary: boolean) => void;

interface TextPageCuts {
  source: number;
  verticalExtent(rect: Rect): [number, number];
  wholePage(bottom: number, top: number): number | undefined;
  paint(bottom: number, top: number, draw: TextPaint): void;
}

function printPageLookup(matrix: Matrix, area: FlowPageArea | undefined, clipText = false): FlowPageArea['pageAt'] {
  const det = determinant(matrix);
  if (area === undefined || area.local || area.height <= 0 || !Number.isFinite(det) || det === 0
    || (!clipText && matrix[5] === 0 && isTranslation(matrix))) return undefined;
  return area.pageAt;
}

function checkedPageIndex(doc: Doc, index: number): number {
  doc.loadLimits.enforce('maxObjects', index + 1, 'translated HTML pages');
  if (!Number.isSafeInteger(index)) throw new RangeError('Translated HTML exceeds the representable page range');
  return index;
}

type Point = [number, number];
const cutEpsilon = 1e-8;

function fragmentBounds({ x, top, width, height }: FlowFragmentArea): Rect {
  return [x, top - height, x + width, top];
}

function relativePaintMatrix(page: PlaceContext['page'], matrix: Matrix): Matrix {
  const active = currentPaintTransform(page);
  return active === undefined ? matrix : active === matrix ? IDENTITY : mul(matrix, invert(active));
}

/** Paint frame ink with the fragment's physical clip and the item's full geometry. */
export function paintClippedFragment(
  ctx: Pick<PlaceContext, 'doc' | 'page'>, area: FlowFragmentArea, matrix: Matrix, paint: () => void,
): void {
  const polygon = boxCorners(fragmentBounds(area), invert(matrix));
  const clip = matrix[1] === 0 && matrix[2] === 0 ? bounds(polygon) : { polygon };
  paintWithTransform(ctx, relativePaintMatrix(ctx.page, matrix), paint, clip);
}

/** Clip in physical page coordinates, pinning intersection coordinates to
 *  the edge so the two pages share precisely the same cut. */
function clipPolygon(points: Point[], [left, bottom, right, top]: Rect): Point[] {
  const edges = [[0, left, 1], [1, bottom, 1], [0, right, -1], [1, top, -1]] as const;
  for (const [axis, edge, sign] of edges) {
    const clipped: Point[] = [];
    let prev = points.at(-1);
    if (prev === undefined) return [];
    for (const point of points) {
      const inside = (point[axis] - edge) * sign >= 0;
      if (inside !== ((prev[axis] - edge) * sign >= 0)) {
        const ratio = (edge - prev[axis]) / (point[axis] - prev[axis]);
        const other = axis === 0 ? 1 : 0;
        const across = prev[other] + (point[other] - prev[other]) * ratio;
        clipped.push(axis === 0 ? [edge, across] : [across, edge]);
      }
      if (inside) clipped.push(point);
      prev = point;
    }
    points = clipped;
  }
  // A cut through a corner can leave coincident or collinear vertices.
  const distinct = points.filter((p, i) => {
    const q = points[(i + 1) % points.length];
    return Math.hypot(p[0] - q[0], p[1] - q[1]) > cutEpsilon;
  });
  return distinct.filter((p, i) => {
    const a = distinct[(i + distinct.length - 1) % distinct.length], b = distinct[(i + 1) % distinct.length];
    return Math.abs((p[0] - a[0]) * (b[1] - p[1]) - (p[1] - a[1]) * (b[0] - p[0])) > cutEpsilon ** 2;
  });
}

/** PDF links require quadrilaterals. Subdivide a non-quad convex cut by
 *  joining its interior center to the edge midpoints. */
function cutLinkGeometry(rect: Rect, cut: Rect, matrix: Matrix): RunLinkGeometry | undefined {
  const polygon = clipPolygon(boxCorners(rect, matrix), cut);
  const n = polygon.length;
  if (n < 3) return undefined;
  if (determinant(matrix) < 0) polygon.reverse();
  let quads = polygon;
  if (n !== 4) {
    const center: Point = [polygon.reduce((sum, p) => sum + p[0], 0) / n,
      polygon.reduce((sum, p) => sum + p[1], 0) / n];
    const midpoints: Point[] = polygon.map(([x, y], i) => {
      const [u, v] = polygon[(i + 1) % n];
      return [(x + u) / 2, (y + v) / 2];
    });
    quads = polygon.flatMap((p, i) => [p, midpoints[i], center, midpoints[(i + n - 1) % n]]);
  }
  return { rect: bounds(polygon), quadPoints: quads.flat() };
}

/** Route transformed lines to their physical print slices. The paint clip
 *  maps the page back to layout space. Link polygons clip in page space. */
export function transformedTextPages(
  page: PlaceContext['page'], area: FlowPageArea | undefined,
  paintOnPage: (source: PlaceContext['page'], target: PlaceContext['page'], draw: () => void) => void,
): TextPageCuts | undefined {
  const matrix = currentPaintTransform(page) ?? (area?.clipText ? IDENTITY : undefined);
  if (matrix === undefined || area === undefined) return undefined;
  const atBreak = area.clipText === 'forced-break' && !area.local && area.height > 0;
  const previous = atBreak ? area.previous : undefined;
  const pageAt = atBreak ? undefined : printPageLookup(matrix, area, area.clipText === true);
  if (!atBreak && pageAt === undefined) return undefined;
  const inverse = invert(matrix);
  if (!inverse.every(Number.isFinite)) return undefined;
  const { height, index } = area;
  const pageRect = fragmentBounds(area);
  const [x, , rightEdge, pageTop] = pageRect;
  const rightBound = previous === undefined ? rightEdge : Math.max(rightEdge, x + previous.width);
  const [, b, c, , , dy] = matrix;
  const translation = isTranslation(matrix);
  const firstPage = (top: number) => atBreak && top > pageTop + cutEpsilon ? index - 1
    : index + Math.floor((pageTop - top + cutEpsilon) / height);
  const lastPage = (bottom: number) => atBreak && bottom >= pageTop - cutEpsilon ? index - 1
    : index + Math.ceil((pageTop - bottom - cutEpsilon) / height) - 1;
  return {
    source: index,
    verticalExtent(rect) {
      if (translation) return [rect[1] + dy, rect[3] + dy];
      const polygon = boxCorners(rect, matrix);
      const [left, bottom, right, top] = bounds(polygon);
      if (right <= x || left >= rightBound) return [Infinity, -Infinity];
      if (left >= x && right <= rightBound) return [bottom, top];
      // Only the part inside the print width can intersect another page.
      const visible = bounds(clipPolygon(polygon, [x, bottom, rightBound, top]));
      return [visible[1], visible[3]];
    },
    wholePage(bottom, top) {
      const first = firstPage(top);
      return first >= 0 && first === lastPage(bottom) ? first : undefined;
    },
    paint(bottom, top, draw) {
      const previousHasInk = previous !== undefined && bottom < pageTop + previous.height - cutEpsilon;
      const lowest = atBreak ? index - Number(previousHasInk) : 0;
      const first = Math.max(lowest, firstPage(top));
      const last = atBreak ? Math.min(index, lastPage(bottom)) : lastPage(bottom);
      if (last < first) return;
      if (!atBreak) checkedPageIndex(page.Document, last);
      const middle = (bottom + top) / 2;
      const primary = Math.min(last, Math.max(first, index + Math.floor((pageTop - middle) / height)));
      const paintSlice = (target: number): void => {
        const earlier = target === index - 1 ? previous : undefined;
        const targetRect = earlier === undefined ? pageRect : fragmentBounds(earlier);
        const dx = targetRect[0] - x;
        const dy = earlier === undefined ? (target - index) * height : targetRect[1] - pageTop;
        const dest = target === index ? page : earlier?.page ?? pageAt!(target);
        const cut: Rect = [targetRect[0] - dx, targetRect[1] - dy, targetRect[2] - dx, targetRect[3] - dy];
        const polygon = boxCorners(cut, inverse);
        const clip = b === 0 && c === 0 ? bounds(polygon) : { polygon };
        const pageMatrix = target === index ? matrix : mul(matrix, translate(dx, dy));
        const clipLink: LinkPageClip = 'polygon' in clip ? rect => cutLinkGeometry(rect, targetRect, pageMatrix)
          : ([l, bottom, r, top]) => ({ rect: [Math.max(clip[0], l), Math.max(clip[1], bottom),
            Math.min(clip[2], r), Math.min(clip[3], top)] });
        const transform = target === index ? IDENTITY : earlier === undefined ? pageMatrix : relativePaintMatrix(dest, pageMatrix);
        const paint = () => paintWithTransform(
          { doc: page.Document, page: dest }, transform, () => draw(dest, clipLink, target === primary), clip);
        if (target === index) paint();
        else paintOnPage(page, dest, paint);
      };
      paintSlice(primary);
      for (let target = first; target <= last; target++) if (target !== primary) paintSlice(target);
    },
  };
}
