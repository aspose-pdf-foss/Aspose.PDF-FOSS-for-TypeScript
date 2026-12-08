import type { ContentOp } from './content.js';
import type { Document } from './document.js';
import type { ContentAddr } from './editcontent.js';
import { UnsupportedFeatureError } from './errors.js';
import type { Page } from './page.js';
import { MAX_XOBJECT_DEPTH } from './pagecontent.js';
import { apply, contentStreamBytes, invert, visitPageBytes, type ContentVisitor, type Matrix, type Rect } from './text.js';
import { isArray, isDict, isName, type PdfDict, type PdfObject } from './types.js';

type Point = [number, number];
type Rewrite = (geometry: readonly ContentAddr[], paint: ContentAddr, replacement: ContentOp[]) => void;
const op = (operator: string, ...operands: number[]): ContentOp => ({ operator, operands });
const unsupported = (detail: string) => new UnsupportedFeatureError('cannot redact vector path: ' + detail);
const bounds = (points: Point[]): Rect => {
  const box: Rect = [Infinity, Infinity, -Infinity, -Infinity];
  for (const [x, y] of points) {
    box[0] = Math.min(x, box[0]); box[2] = Math.max(x, box[2]);
    box[1] = Math.min(y, box[1]); box[3] = Math.max(y, box[3]);
  }
  return box;
};
const corners = ([l, b, r, t]: Rect): Point[] => [[l, b], [r, b], [r, t], [l, t]];
const overlaps = (a: Rect, b: Rect) => a[0] < b[2] && b[0] < a[2] && a[1] < b[3] && b[1] < a[3];
const contains = (a: Rect, b: Rect) => a[0] <= b[0] && a[1] <= b[1] && a[2] >= b[2] && a[3] >= b[3];
const cross = (a: Point, b: Point, p: Point) =>
  (b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]);
function area(polygon: Point[]): number {
  const value = polygon.reduce((sum, p, i) =>
    sum + cross(polygon[0], p, polygon[(i + 1) % polygon.length]), 0);
  if (!Number.isFinite(value)) throw unsupported('non-finite polygon area');
  return value;
}

/** Split a convex polygon at a page-space edge. Keep each boundary in both
 * pieces so adjacent survivors meet at precisely the same vertex. */
function halfPlane(polygon: Point[], axis: 0 | 1, edge: number, sign: number): Point[] {
  const out: Point[] = [];
  let prev = polygon.at(-1)!;
  for (const pt of polygon) {
    const a = sign * (prev[axis] - edge), b = sign * (pt[axis] - edge);
    if ((a < 0 && b > 0) || (a > 0 && b < 0)) {
      const t = a / (a - b);
      const p: Point = [prev[0] + t * (pt[0] - prev[0]), prev[1] + t * (pt[1] - prev[1])];
      p[axis] = edge;
      out.push(p);
    }
    if (b >= 0) out.push(pt);
    prev = pt;
  }
  return out;
}

function subtract(polygon: Point[], rect: Rect): Point[][] {
  if (!overlaps(bounds(polygon), rect)) return [polygon];
  let inside = polygon;
  const outside: Point[][] = [];
  for (const i of [0, 2, 1, 3]) {
    const axis = (i % 2) as 0 | 1, sign = i < 2 ? 1 : -1;
    const piece = halfPlane(inside, axis, rect[i], -sign);
    inside = halfPlane(inside, axis, rect[i], sign);
    if (!area(inside)) return [polygon];
    if (area(piece)) outside.push(piece);
  }
  return outside;
}

interface Stroke {
  width: number; cap: number; miter: number; dashed: boolean; adjust: boolean;
  fillColor?: ContentOp; defaultSpace?: PdfObject;
  alpha: number; fillAlpha: number; overprint: boolean; fillOverprint: boolean;
}

function defaultSpace(doc: Document, resources: PdfDict | undefined, color: ContentOp) {
  const spaces = doc.resolve(resources?.get('ColorSpace'));
  const key = color.operator === 'rg' ? 'DefaultRGB' : color.operator === 'k' ? 'DefaultCMYK' : 'DefaultGray';
  return isDict(spaces) ? doc.resolve(spaces.get(key)) : undefined;
}
interface Geometry {
  operators: string[]; addresses: ContentAddr[]; points: Point[]; clipped: boolean;
}
const newGeometry = (): Geometry => ({ operators: [], addresses: [], points: [], clipped: false });
const arity: Record<string, number> = { re: 4, m: 2, l: 2, c: 6, v: 4, y: 4, h: 0 };

function fillContours(path: Geometry): Point[][] {
  const contours: Point[][] = [];
  let current: Point[] | undefined;
  let i = 0;
  for (const operator of path.operators) {
    switch (operator) {
      case 're': contours.push(path.points.slice(i, i + 4)); i += 4; current = undefined; break;
      case 'm': current = [path.points[i++]]; contours.push(current); break;
      case 'l':
        if (!current) throw unsupported('line after a closed subpath');
        current.push(path.points[i++]); break;
      case 'h': current = undefined; break;
      default: throw unsupported('partial curved fill');
    }
  }
  for (const points of contours) {
    // Test every vertex against each edge. Checking only successive turns
    // would admit self-intersecting stars. Bound this quadratic test.
    const sign = Math.sign(area(points));
    if (points.length > 64 || !sign || points.some((a, n) =>
      points.some(p => sign * cross(a, points[(n + 1) % points.length], p) < 0)))
      throw unsupported('partial fill requires convex contours of up to 64 vertices');
  }
  return contours;
}

/** Observe path construction in the same execution order as glyphs and images.
 * The current path spans /Contents streams and is independent of q/Q. A Form
 * gets a fresh path and stack, and inherits the caller's stroke parameters. */
export function visitRedactionContent(doc: Document, page: Page, rects: Rect[], visitor: ContentVisitor, rewrite: Rewrite): void {
  let geometry = newGeometry();
  let stroke: Stroke = { width: 1, cap: 0, miter: 10, dashed: false, adjust: false, fillColor: op('g', 0),
    alpha: 1, fillAlpha: 1, overprint: false, fillOverprint: false };
  stroke.defaultSpace = defaultSpace(doc, page.Resources, stroke.fillColor!);
  let stack: Stroke[] = [];
  const regions = rects.filter(r => r[0] < r[2] && r[1] < r[3]);
  const observe = (item: ContentOp, addr: ContentAddr, ctm: Matrix, resources: PdfDict | undefined) => {
    const { operator, operands } = item;
    if (Object.hasOwn(arity, operator)) {
      if (operands.length !== arity[operator] || !operands.every(Number.isFinite)) throw unsupported('malformed geometry');
      const values = operands as number[];
      const [x, y, w, h] = values;
      if (operator === 're') {
        for (const p of corners([x, y, x + w, y + h])) geometry.points.push(apply(ctm, ...p));
      } else {
        for (let i = 0; i < values.length; i += 2) geometry.points.push(apply(ctm, values[i], values[i + 1]));
      }
      geometry.operators.push(operator);
      geometry.addresses.push(addr);
      return;
    }
    switch (operator) {
      case 'q': stack.push(stroke); break;
      case 'Q': stroke = stack.pop() ?? stroke; break;
      case 'w': stroke = { ...stroke, width: Number(operands[0]) }; break;
      case 'J': stroke = { ...stroke, cap: Number(operands[0]) }; break;
      case 'M': stroke = { ...stroke, miter: Number(operands[0]) }; break;
      case 'd': stroke = { ...stroke, dashed: !isArray(operands[0]) || operands[0].length > 0 }; break;
      case 'G': case 'RG': case 'K': {
        const fillColor = { operator: operator.toLowerCase(), operands };
        stroke = { ...stroke, fillColor, defaultSpace: defaultSpace(doc, resources, fillColor) };
        break;
      }
      case 'CS': {
        const key = operands[0];
        let fillColor: ContentOp | undefined;
        if (isName(key)) {
          if (key.name === 'DeviceGray') fillColor = op('g', 0);
          if (key.name === 'DeviceRGB') fillColor = op('rg', 0, 0, 0);
          if (key.name === 'DeviceCMYK') fillColor = op('k', 0, 0, 0, 1);
        }
        stroke = { ...stroke, fillColor, defaultSpace: fillColor && defaultSpace(doc, resources, fillColor) };
        break;
      }
      case 'SC': case 'SCN':
        stroke = { ...stroke, fillColor: stroke.fillColor && operands.every(Number.isFinite)
          ? { operator: stroke.fillColor.operator, operands } : undefined };
        break;
      case 'gs': {
        const states = doc.resolve(resources?.get('ExtGState')), key = operands[0];
        const state = isDict(states) && isName(key) ? doc.resolve(states.get(key.name)) : undefined;
        if (!isDict(state)) break;
        const dash = doc.resolve(state.get('D'));
        const pattern = isArray(dash) ? doc.resolve(dash[0]) : undefined;
        stroke = {
          width: Number(doc.resolve(state.get('LW')) ?? stroke.width),
          cap: Number(doc.resolve(state.get('LC')) ?? stroke.cap),
          miter: Number(doc.resolve(state.get('ML')) ?? stroke.miter),
          dashed: state.has('D') ? !isArray(pattern) || pattern.length > 0 : stroke.dashed,
          adjust: (doc.resolve(state.get('SA')) ?? stroke.adjust) === true,
          fillColor: stroke.fillColor, defaultSpace: stroke.defaultSpace,
          alpha: Number(doc.resolve(state.get('CA')) ?? stroke.alpha),
          fillAlpha: Number(doc.resolve(state.get('ca')) ?? stroke.fillAlpha),
          overprint: (doc.resolve(state.get('OP')) ?? stroke.overprint) === true,
          fillOverprint: (doc.resolve(state.get('op')) ?? doc.resolve(state.get('OP')) ?? stroke.fillOverprint) === true,
        };
        break;
      }
      case 'W': case 'W*': geometry.clipped = true; break;
      case 'S': case 's': case 'f': case 'F': case 'f*': case 'B': case 'B*': case 'b': case 'b*': {
        const replacement = cutPaint(geometry, operator, ctm, stroke, regions, doc, resources);
        if (replacement) rewrite(geometry.addresses, addr, replacement);
        geometry = newGeometry();
        break;
      }
      case 'n': geometry = newGeometry(); break;
    }
  };
  visitPageBytes(doc, page, {
    ...visitor,
    enterForm(name, form, addr) {
      if (addr.path.length >= MAX_XOBJECT_DEPTH) throw unsupported('Form nesting exceeds the editable depth');
      const caller = { geometry, stack, stroke };
      geometry = newGeometry(); stack = [];
      const leave = visitor.enterForm?.(name, form, addr);
      return () => { ({ geometry, stack, stroke } = caller); leave?.(); };
    },
  }, { observeOperator: observe, auditFormDepth: true }, contentStreamBytes(doc, page));
}

function cutPaint(path: Geometry, paint: string, ctm: Matrix, state: Stroke, rects: Rect[],
  doc: Document, resources: PdfDict | undefined): ContentOp[] | undefined {
  if (!path.points.length || !rects.length) return;
  const stroked = !['f', 'F', 'f*'].includes(paint);
  const box = bounds(path.points);
  if (!box.every(Number.isFinite) || !ctm.every(Number.isFinite)) throw unsupported('non-finite coordinates');
  const simpleLine = paint === 'S' && path.operators.length === 2 &&
    path.operators[0] === 'm' && path.operators[1] === 'l';
  if (stroked) {
    if (!Number.isFinite(state.width) || state.width <= 0 || !Number.isFinite(state.miter))
      throw unsupported('device-dependent or invalid stroke width or join');
    // Conservative control hull expanded for caps and miter joins. Use each
    // device axis separately under nonuniform scales and shears.
    const radius = state.width / 2 * (simpleLine ? Math.SQRT2 : Math.max(Math.SQRT2, state.miter));
    const dx = radius * Math.hypot(ctm[0], ctm[2]), dy = radius * Math.hypot(ctm[1], ctm[3]);
    box[0] -= dx; box[2] += dx; box[1] -= dy; box[3] += dy;
  }
  const touching = rects.filter(r => overlaps(r, box));
  if (!touching.length) return;
  if (path.clipped) throw unsupported('paint also establishes a clipping path');
  if (touching.some(r => contains(r, box))) return [];
  const determinant = ctm[0] * ctm[3] - ctm[1] * ctm[2];
  if (!Number.isFinite(determinant) || determinant === 0) throw unsupported('non-invertible paint transform');
  const inverse = invert(ctm);
  let contours: Point[][];
  if (stroked) {
    if (!simpleLine || state.cap !== 0 || state.dashed || state.adjust) throw unsupported('partial complex stroke');
    const [a, b] = path.points.map(p => apply(inverse, ...p));
    const dx = b[0] - a[0], dy = b[1] - a[1], length = Math.hypot(dx, dy);
    if (!length) return; // a zero-length butt stroke paints nothing
    const nx = -dy / length * state.width / 2, ny = dx / length * state.width / 2;
    const outline: Point[] = [[a[0] - nx, a[1] - ny], [b[0] - nx, b[1] - ny],
      [b[0] + nx, b[1] + ny], [a[0] + nx, a[1] + ny]];
    contours = [outline.map(p => apply(ctm, ...p))];
  } else contours = fillContours(path);
  let pieces = contours;
  for (const region of touching) {
    pieces = pieces.flatMap(p => subtract(p, region));
    if (pieces.length > 4096) throw unsupported('too many surviving fragments');
  }
  if (pieces.length === contours.length && pieces.every((p, i) => p === contours[i])) return;
  if (!pieces.length) return [];
  const out: ContentOp[] = [];
  if (stroked) {
    // One fill composites all surviving fragments together. Separate strokes
    // would antialias both sides of their shared edges and leave visible seams.
    if (!state.fillColor || state.alpha !== state.fillAlpha || state.overprint !== state.fillOverprint)
      throw unsupported('stroke color, opacity or overprint cannot be reproduced by a fill');
    if (defaultSpace(doc, resources, state.fillColor) !== state.defaultSpace)
      throw unsupported('stroke color space changes across Form resources');
    out.push(op('q'), state.fillColor);
  }
  for (const piece of pieces) {
    const points = piece.map(p => apply(inverse, ...p));
    if (points.some(p => !p.every(Number.isFinite))) throw unsupported('non-finite surviving coordinates');
    out.push(op('m', ...points[0]));
    for (const p of points.slice(1)) out.push(op('l', ...p));
    out.push(op('h'));
  }
  out.push(op(stroked ? 'f' : paint));
  if (stroked) out.push(op('Q'));
  return out;
}
