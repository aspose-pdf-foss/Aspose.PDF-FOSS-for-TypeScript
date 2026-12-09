/** Apply one CSS painting transform to PDF content and its new annotations. */
import type { PlaceContext } from './flowelement.js';
import { apply, mul, translate, type Matrix, type Rect } from './text.js';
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

export function paintedPoint(page: PlaceContext['page'], x: number, y: number): [number, number] {
  const matrix = scopes.get(page.Dict)?.matrix;
  return matrix === undefined ? [x, y] : apply(matrix, x, y);
}

/** CSS matrices are applied per drawing scope. Annotation geometry receives
 *  the composed matrix once so nested rotations do not inflate widget boxes. */
export function paintWithTransform(ctx: PlaceContext, matrix: Matrix, paint: () => void): void {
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
    appendTransformedDrawing(doc, page, matrix, paint);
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
