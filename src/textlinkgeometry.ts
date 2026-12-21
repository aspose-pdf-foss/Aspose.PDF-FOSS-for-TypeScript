import type { Document } from './document.js';
import type { LinkAnnotation } from './annotation.js';
import { IDENTITY, layoutLines, mul, runFromGlyph, visitContent, type GlyphEvent, type Rect, type RefRun } from './text.js';
import type { Page } from './page.js';
import { bounds, boxCorners, glyphCorners } from './tableorient.js';
import { isArray, type PdfArray } from './types.js';

type Point = [number, number];
type Quad = Point[];
export interface LinkRegion { rect: Rect; quads: Quad[] }
// Sub-point tolerance for coordinates rounded by PDF writers.
const epsilon = 0.0001;
const near = (a: Point, b: Point) => Math.abs(a[0] - b[0]) <= epsilon && Math.abs(a[1] - b[1]) <= epsilon;
const cross = (a: Point, b: Point, c: Point) =>
  (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);

/** Nonpainting glyphs must be removed before line ordering and word spacing:
 *  an invisible OCR overlay can otherwise interleave with its visible text. */
export function linkTextLayout(doc: Document, page: Page) {
  const runs: RefRun<GlyphEvent>[] = [];
  const columns: RefRun<GlyphEvent>[] = [];
  visitContent(doc, page, {glyph(g) {
    if (!g.text || g.renderMode === 3 || g.renderMode === 7) return;
    if (!g.vertical) {
      runs.push(runFromGlyph(g, g));
      return;
    }
    // A vertical font advances along the transformed text-space Y axis.
    // Project the pen positions onto that direction to order glyphs/columns.
    const m = mul(g.tm, g.ctm), [endX, endY] = g.penEnd;
    const sign = g.advance > 0 ? 1 : -1;
    columns.push({x: endX - m[2] * g.advance * g.tfSize, y: endY - m[3] * g.advance * g.tfSize,
      endX, endY, angle: Math.atan2(sign * m[3], sign * m[2]), size: g.fontSize, text: g.text, ref: g});
  }}, {skipHidden: true});
  const horizontal = layoutLines(runs);
  if (!columns.length) return horizontal;
  // Preserve the library's mixed-page order: vertical columns before the
  // horizontal text, while laying out each column in its writing frame.
  const vertical = layoutLines(columns);
  if (!horizontal.text.length) return vertical;
  return {text: vertical.text + '\n' + horizontal.text, refs: vertical.refs.concat(undefined, horizontal.refs)};
}

/** Keep link /QuadPoints in counterclockwise perimeter order. Join adjacent
 *  glyph cells only while their edges describe a single parallelogram. */
export function textLinkRegion(text: string, refs: (GlyphEvent | undefined)[], start: number, end: number): LinkRegion | undefined {
  const quads: Quad[] = [];
  let run: Quad | undefined, previous: GlyphEvent | undefined;
  for (let i = start; i < end; i++) {
    const glyph = refs[i];
    if (text[i] === '\n') run = undefined;
    if (!glyph || glyph === previous) continue;
    previous = glyph;
    const q = glyphCorners(glyph, IDENTITY);
    if (!q.every(p => p.every(Number.isFinite))) return undefined;
    if (Math.abs(cross(q[0], q[1], q[3])) <= epsilon * epsilon) continue;
    if (run && near(run[1], q[0]) && near(run[2], q[3]) &&
      Math.abs(cross(run[0], run[1], q[1])) <= epsilon * Math.hypot(run[1][0] - run[0][0], run[1][1] - run[0][1])) {
      run[1] = q[1];
      run[2] = q[2];
    } else {
      quads.push(q);
      run = q;
    }
  }
  if (!quads.length) return undefined;
  const rect: Rect = [Infinity, Infinity, -Infinity, -Infinity];
  for (const q of quads) {
    if (cross(q[0], q[1], q[3]) < 0) [q[1], q[3]] = [q[3], q[1]];
    const r = bounds(q);
    rect[0] = Math.min(rect[0], r[0]); rect[1] = Math.min(rect[1], r[1]);
    rect[2] = Math.max(rect[2], r[2]); rect[3] = Math.max(rect[3], r[3]);
  }
  return { rect, quads };
}

/** Accept perimeter and markup-style corner order. Only links require
 *  containment in /Rect. A markup's points can change independently. */
export function readConvexQuad(doc: Document, raw: PdfArray, start: number, rect?: Rect): Quad | undefined {
  const q: Quad = [];
  for (let j = start; j < start + 8; j += 2) {
    const x = doc.resolve(raw[j]), y = doc.resolve(raw[j + 1]);
    if (typeof x !== 'number' || typeof y !== 'number' || !Number.isFinite(x) || !Number.isFinite(y)) return;
    if (rect && (x < rect[0] - epsilon || x > rect[2] + epsilon || y < rect[1] - epsilon || y > rect[3] + epsilon)) return;
    q.push([x, y]);
  }
  const cx = q.reduce((s, p) => s + p[0], 0) / 4, cy = q.reduce((s, p) => s + p[1], 0) / 4;
  q.sort((a, b) => Math.atan2(a[1] - cy, a[0] - cx) - Math.atan2(b[1] - cy, b[0] - cx));
  if (q.some((p, j) => cross(p, q[(j + 1) % 4], q[(j + 2) % 4]) <= 0)) return;
  return q;
}

export function existingLinkRegion(doc: Document, link: LinkAnnotation): LinkRegion | undefined {
  const r = link.Rect;
  if (!r || !r.every(Number.isFinite)) return undefined;
  const rect: Rect = [Math.min(r[0], r[2]), Math.min(r[1], r[3]), Math.max(r[0], r[2]), Math.max(r[1], r[3])];
  const fallback = { rect, quads: [boxCorners(rect, IDENTITY)] };
  const raw = doc.resolve(link.Dict.get('QuadPoints'));
  if (!isArray(raw) || !raw.length || raw.length % 8) return fallback;
  const quads: Quad[] = [];
  for (let i = 0; i < raw.length; i += 8) {
    const q = readConvexQuad(doc, raw, i, rect);
    if (!q) return fallback;
    quads.push(q);
  }
  return { rect, quads };
}

export function sameRegion(a: LinkRegion, b: LinkRegion): boolean {
  if (a.quads.length === b.quads.length && a.quads.every((q, i) =>
    q.every(p => b.quads[i].some(other => near(p, other))))) return true;
  return coveredBy(a.quads, b.quads) && coveredBy(b.quads, a.quads);
}

/** Two producers may partition the same text into different clickable quads.
 *  Subtract each covering quad from the still-uncovered convex pieces. This
 *  also handles overlapping producer quads without counting their area twice. */
function coveredBy(subject: Quad[], covers: Quad[]): boolean {
  return subject.every(quad => {
    let pieces = [quad];
    for (const cover of covers) {
      const [x, y, r, t] = bounds(cover);
      const remaining: Point[][] = [];
      for (const piece of pieces) {
        const [px, py, pr, pt] = bounds(piece);
        if (px > r + epsilon || py > t + epsilon || pr < x - epsilon || pt < y - epsilon) {
          remaining.push(piece);
          continue;
        }
        let inside = piece;
        for (let i = 0; i < 4 && inside.length; i++) {
          const a = cover[i], b = cover[(i + 1) % 4];
          const tolerance = epsilon * Math.hypot(b[0] - a[0], b[1] - a[1]);
          const keep: Point[] = [], outside: Point[] = [];
          for (const [j, p] of inside.entries()) {
            const q = inside[(j + 1) % inside.length];
            const u = cross(a, b, p) + tolerance, v = cross(a, b, q) + tolerance;
            (u >= 0 ? keep : outside).push(p);
            if ((u >= 0) !== (v >= 0)) {
              const t = u / (u - v);
              const intersection: Point = [p[0] + t * (q[0] - p[0]), p[1] + t * (q[1] - p[1])];
              keep.push(intersection);
              outside.push(intersection);
            }
          }
          if (outside.length >= 3) remaining.push(outside);
          inside = keep;
        }
      }
      pieces = remaining;
      if (!pieces.length) return true;
    }
    return false;
  });
}

function separated(a: Quad, b: Quad): boolean {
  for (let i = 0; i < 4; i++) {
    const p = a[i], next = a[(i + 1) % 4];
    const dx = next[0] - p[0], dy = next[1] - p[1];
    const project = (v: Point) => dx * (v[1] - p[1]) - dy * (v[0] - p[0]);
    const u = a.map(project), v = b.map(project);
    // Tolerance must stay below the width of either projection, even for
    // extremely thin transformed text. A region always intersects itself.
    const tolerance = Math.min(epsilon * Math.hypot(dx, dy),
      (Math.max(...u) - Math.min(...u)) * 1e-8, (Math.max(...v) - Math.min(...v)) * 1e-8);
    if (Math.max(...u) <= Math.min(...v) + tolerance || Math.max(...v) <= Math.min(...u) + tolerance) return true;
  }
  return false;
}

export function overlap(a: LinkRegion, b: LinkRegion): boolean {
  const [x, y, right, top] = a.rect, [u, v, r, t] = b.rect;
  if (x >= r || u >= right || y >= t || v >= top) return false;
  return a.quads.some(q => b.quads.some(other => !separated(q, other) && !separated(other, q)));
}
