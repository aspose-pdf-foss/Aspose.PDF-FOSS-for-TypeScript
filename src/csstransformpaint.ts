/** Apply one CSS painting transform to PDF content and its new annotations. */
import type { FlowPageArea, PlaceContext } from './flowelement.js';
import { apply, IDENTITY, mul, translate, type Matrix, type Rect } from './text.js';
import { bounds, boxCorners } from './tableorient.js';
import { appendTransformedDrawing } from './pagecontent.js';
import { isArray, isDict, isName, type PdfDict } from './types.js';
import { finiteArray, wrapWidgetAppearance, type WidgetTransform } from './widgettransform.js';

type Doc = PlaceContext['doc'];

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
    if (matrix[0] * matrix[3] - matrix[1] * matrix[2] < 0) {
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
export function captureLinkGeometry(page: PlaceContext['page']): (dict: PdfDict) => void {
  const matrix = scopes.get(page.Dict)?.matrix;
  return dict => {
    scopes.get(page.Dict)?.added.set(dict, null);
    if (matrix !== undefined) placeAnnotation(page.Document, dict, matrix);
  };
}

export function paintedFragmentTarget(page: PlaceContext['page'], x: number, top: number, area?: FlowPageArea) {
  const matrix = scopes.get(page.Dict)?.matrix;
  if (matrix === undefined) return { page, x, top };
  [x, top] = apply(matrix, x, top);
  const pageAt = translatedPageLookup(matrix, area);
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
export function paintWithTransform(ctx: Pick<PlaceContext, 'doc' | 'page'>, matrix: Matrix, paint: () => void, clip?: Rect): void {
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

type TextPaint = (page: PlaceContext['page'], clip: Rect, primary: boolean) => void;

interface TextPageCuts {
  source: number;
  wholePage(bottom: number, top: number): number | undefined;
  paint(bottom: number, top: number, draw: TextPaint): void;
}

function translatedPageLookup(matrix: Matrix, area: FlowPageArea | undefined, clipText = false): FlowPageArea['pageAt'] {
  if (area === undefined || area.local || area.height <= 0 || matrix[0] !== 1 || matrix[1] !== 0
    || matrix[2] !== 0 || matrix[3] !== 1 || (!clipText && matrix[5] === 0)) return undefined;
  return area.pageAt;
}

function checkedPageIndex(doc: Doc, index: number): number {
  doc.loadLimits.enforce('maxObjects', index + 1, 'translated HTML pages');
  if (!Number.isSafeInteger(index)) throw new RangeError('Translated HTML exceeds the representable page range');
  return index;
}

/** Use a physical print-area slice for each visible part of a translated or
 *  clipped grid line. The clip and link geometry use layout coordinates. */
export function translatedTextPages(
  page: PlaceContext['page'], area: FlowPageArea | undefined,
  paintOnPage: (source: PlaceContext['page'], target: PlaceContext['page'], draw: () => void) => void,
): TextPageCuts | undefined {
  const matrix = currentPaintTransform(page) ?? (area?.clipText ? IDENTITY : undefined);
  if (matrix === undefined || area === undefined) return undefined;
  const pageAt = translatedPageLookup(matrix, area, area.clipText);
  if (pageAt === undefined) return undefined;
  const { x, width, height, index } = area;
  const pageBottom = area.top - height;
  const [, , , , dx, dy] = matrix;
  const epsilon = 1e-8;
  const firstPage = (top: number) => index + Math.floor((area.top - top - dy + epsilon) / height);
  const lastPage = (bottom: number) => index + Math.ceil((area.top - bottom - dy - epsilon) / height) - 1;
  return {
    source: index,
    wholePage(bottom, top) {
      const first = firstPage(top);
      return first >= 0 && first === lastPage(bottom) ? first : undefined;
    },
    paint(bottom, top, draw) {
      const first = Math.max(0, firstPage(top));
      const last = lastPage(bottom);
      if (last < first) return;
      checkedPageIndex(page.Document, last);
      const middle = index + Math.floor((area.top - (bottom + top) / 2 - dy) / height);
      const primary = Math.min(last, Math.max(first, middle));
      const paintSlice = (target: number): void => {
        const shift = (target - index) * height;
        const dest = target === index ? page : pageAt(target);
        const clip: Rect = [x - dx, pageBottom - dy - shift, x + width - dx, area.top - dy - shift];
        const transform = target === index ? IDENTITY : mul(matrix, translate(0, shift));
        const paint = () => paintWithTransform(
          { doc: page.Document, page: dest }, transform, () => draw(dest, clip, target === primary), clip);
        if (target === index) paint();
        else paintOnPage(page, dest, paint);
      };
      paintSlice(primary);
      for (let target = first; target <= last; target++) if (target !== primary) paintSlice(target);
    },
  };
}
