import type { Document } from './document.js';
import type { Page } from './page.js';
import { isArray, type PdfDict } from './types.js';
import {
  buildFragments, IDENTITY, layoutLines, runFromGlyph, visitContent, walkOpts,
  type ExtractOptions, type GlyphEvent, type Rect, type RefRun,
} from './text.js';
import { bounds, glyphCorners } from './tableorient.js';
import { overlap, readConvexQuad, type LinkRegion } from './textlinkgeometry.js';

export interface MarkedTextSpan {
  /** Half-open UTF-16 offsets in the selected text. Unmapped glyphs have zero length. */
  start: number;
  end: number;
  source: 'glyph' | 'fragment' | 'inferred' | 'unmapped';
  /** Page-space bounds of the glyph or fallback fragment. Absent for inserted spacing. */
  bounds?: Rect;
  uncertain: boolean;
}

export interface MarkedTextResult {
  text: string;
  comment?: string;
  spans: MarkedTextSpan[];
  /** Zero-based indexes of malformed or degenerate groups in /QuadPoints. */
  invalidQuads: number[];
}

type Hit = Omit<MarkedTextSpan, 'start' | 'end'>;
type Point = [number, number];

function contains(quad: Point[], x: number, y: number): boolean {
  return quad.every(([u, v], i) => {
    const [a, b] = quad[(i + 1) % 4];
    return (a - u) * (y - v) >= (b - v) * (x - u);
  });
}

function fragmentBounds(glyphs: GlyphEvent[], from: number, to: number): Rect {
  const box: Rect = [Infinity, Infinity, -Infinity, -Infinity];
  for (let i = from; i < to; i++) {
    for (const [x, y] of glyphCorners(glyphs[i], IDENTITY)) {
      box[0] = Math.min(box[0], x);
      box[1] = Math.min(box[1], y);
      box[2] = Math.max(box[2], x);
      box[3] = Math.max(box[3], y);
    }
  }
  return box;
}

/** Only use a fragment when a cell has no area, as with a combining
 *  glyph. Require its own pen position inside the selection too, so a
 *  match at the other end of a fragment cannot select the whole word. */
function fillFragmentBounds(glyphs: GlyphEvent[], missing: Map<number, Hit>): void {
  const ranges: [number, number][] = [];
  buildFragments(glyphs, ranges);
  for (const [from, to] of ranges) {
    let box: Rect | undefined;
    for (let i = from; i < to; i++) {
      const hit = missing.get(i);
      if (!hit) continue;
      box ??= fragmentBounds(glyphs, from, to);
      hit.bounds = box;
    }
  }
}

function assemble(runs: RefRun<Hit>[], result: MarkedTextResult): void {
  const { text, refs } = layoutLines(runs);
  function append(value: string, hit: Hit = { source: 'inferred', uncertain: true }) {
    const start = result.text.length;
    result.text += value;
    result.spans.push({ ...hit, start, end: result.text.length });
  }
  // One decoded glyph can contribute several UTF-16 units. Group by
  // occurrence identity, never by its spelling or by the matching quad.
  let lineStart = true;
  for (let i = 0; i < text.length;) {
    const ref = refs[i];
    let end = i + 1;
    if (ref) while (end < refs.length && refs[end] === ref) end++;
    const value = ref?.source === 'unmapped' ? '' : text.slice(i, end);
    i = end;
    // Defer line breaks until there is mapped text on both sides.
    if (!ref && value === '\n') { lineStart = true; continue; }
    if (lineStart && value) {
      if (!value.trim()) continue;
      if (result.text) append('\n');
      lineStart = false;
    }
    append(value, ref);
  }
}

export function inspectMarkedText(doc: Document, page: Page, dict: PdfDict, comment: string | undefined,
  options?: ExtractOptions): MarkedTextResult {
  const result: MarkedTextResult = { text: '', spans: [], invalidQuads: [] };
  if (comment !== undefined) result.comment = comment;
  const raw = doc.resolve(dict.get('QuadPoints'));
  if (!isArray(raw)) return result;
  const regions: LinkRegion[] = [];
  for (let i = 0; i < raw.length; i += 8) {
    const quad = readConvexQuad(doc, raw, i);
    if (quad) regions.push({ rect: bounds(quad), quads: [quad] });
    else result.invalidQuads.push(i / 8);
  }
  if (!regions.length) return result;

  const runs: RefRun<Hit>[] = [];
  const glyphs: GlyphEvent[] = [];
  const missing = new Map<number, Hit>();
  visitContent(doc, page, { glyph(g) {
    const index = glyphs.push(g) - 1;
    const corners = glyphCorners(g, IDENTITY);
    if (!corners.every(p => p.every(Number.isFinite))) return;
    const [a, b, c, d] = corners;
    const area = (b[0] - a[0]) * (d[1] - a[1]) - (b[1] - a[1]) * (d[0] - a[0]);
    const cell = { rect: bounds(corners), quads: [corners] };
    const fallback = area === 0;
    if (fallback) {
      if (!regions.some(r => contains(r.quads[0], (a[0] + c[0]) / 2, (a[1] + c[1]) / 2))) return;
    } else if (!regions.some(r => overlap(r, cell))) return;
    const hit: Hit = {
      source: !g.text ? 'unmapped' : fallback ? 'fragment' : 'glyph',
      bounds: cell.rect,
      uncertain: fallback || !g.text || g.font.guessedUnicode(g.code) || g.text.includes('\uFFFD'),
    };
    // Keep ties in content order even when we need fragment bounds later.
    if (hit.source === 'fragment') missing.set(index, hit);
    const run = runFromGlyph(g, hit);
    // Keep an unmapped cell in the physical layout to avoid turning the
    // missing advance into an invented word space. Never emit this sentinel.
    if (!g.text) run.text = '\uFFFC';
    runs.push(run);
  } }, walkOpts(options));
  if (missing.size) fillFragmentBounds(glyphs, missing);
  assemble(runs, result);
  return result;
}
