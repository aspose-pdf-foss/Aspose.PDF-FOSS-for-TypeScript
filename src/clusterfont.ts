/** Strict, ordered font selection for page authoring. All probes are pure.
 *  PDF resources and subset codes are allocated only by the painter. */
import { EmbeddedFont } from './embeddedfont.js';
import { encodeWinAnsi } from './encoding.js';
import { rethrowLimit, UnsupportedFeatureError } from './errors.js';
import type { FontDriver } from './layout.js';
import { reorderLine } from './bidi.js';
import { measureShaped, shapeText, type ShapedRun, type ShapeOpts } from './shape.js';
import type { AuthoringFont } from './stamp.js';
import { shapeOptionsFor, textDriver, type TextShapeOptions } from './textshape.js';

const graphemes = new Intl.Segmenter(undefined, { granularity: 'grapheme' });
const structure = /^[\r\n\t]$/;
const shapingControl = /^[\u061C\u200C-\u200F\u202A-\u202E\u2066-\u2069]$/;

interface Face {
  font: AuthoringFont;
  shaping?: ShapeOpts;
}
export interface FontSpan { font: AuthoringFont; text: string; runs?: ShapedRun[] }

interface Selection {
  spans: FontSpan[];
  boundaries: Set<number>;
}

/** Discover substitutions in uninterrupted nominally covered input. The
 *  shaper skips missing cmap entries, so a gap between two output cluster
 *  indices alone cannot distinguish a ligature from a dropped character. */
function inspectFace(face: Face, chars: string[], softHyphens: boolean) {
  const { font, shaping } = face;
  const ends = new Map<number, number>();
  const control = (ch: string) => structure.test(ch) || (softHyphens && ch === '\u00ad');
  const covered = Uint8Array.from(chars, ch => {
    if (control(ch) || (shaping && shapingControl.test(ch))) return 1;
    return font instanceof EmbeddedFont ? Number(!!font.sfnt.cmapLookup(ch.codePointAt(0)!))
      : encodeWinAnsi(ch).length;
  });
  if (!(font instanceof EmbeddedFont) || !shaping) return { covered, ends };
  for (let start = 0; start < chars.length;) {
    if (!covered[start] || control(chars[start])) { start++; continue; }
    let end = start + 1;
    while (end < chars.length && covered[end] && !control(chars[end])) end++;
    const output = shapeText(chars.slice(start, end).join(''), font.sfnt, shaping);
    const clusters = new Map<number, boolean>();
    for (const run of output) for (const g of run.glyphs) {
      clusters.set(g.cluster, g.gid !== 0 && clusters.get(g.cluster) !== false);
    }
    const starts = [...clusters.keys()].sort((a, b) => a - b);
    for (let k = 0; k < starts.length; k++) {
      const from = start + starts[k], to = k + 1 < starts.length ? start + starts[k + 1] : end;
      if (clusters.get(starts[k]) && to > from + 1) ends.set(from, to);
    }
    start = end;
  }
  return { covered, ends };
}

function assign(chars: string[], ends: Uint32Array, coverage: ReturnType<typeof inspectFace>[]) {
  const owners = new Int32Array(chars.length);
  const boundaries = new Set<number>([0]);
  let offset = 0;
  for (let start = 0; start < chars.length;) {
    let end = ends[start];
    // A second face's overlapping ligature cannot extend the first face's
    // cluster: "ab" in one and "bc" in another do not form an "abc" glyph.
    for (const candidate of coverage) {
      let to = ends[start];
      for (let i = start; i < to; i++) to = Math.max(to, ends[i], candidate.ends.get(i) ?? 0);
      if (to > end && !candidate.covered.subarray(start, to).includes(0)) end = to;
    }
    const index = coverage.findIndex(c => !c.covered.subarray(start, end).includes(0));
    if (index < 0) {
      const codes = chars.slice(start, end).map(ch => 'U+' + ch.codePointAt(0)!.toString(16).toUpperCase().padStart(4, '0'));
      throw new UnsupportedFeatureError('No authoring font covers cluster ' + codes.join(' '));
    }
    owners.fill(index, start, end);
    for (let i = start; i < end; i++) offset += chars[i].length;
    boundaries.add(offset);
    start = end;
  }
  return { owners, boundaries };
}

function select(text: string, faces: Face[], dir: ShapeOpts['dir'], softHyphens: boolean): Selection {
  const chars = Array.from(text);
  const ends = new Uint32Array(chars.length);
  let cp = 0;
  for (const { segment } of graphemes.segment(text)) {
    const next = cp + Array.from(segment).length;
    ends[cp] = next;
    cp = next;
  }
  const coverage = faces.map(face => inspectFace(face, chars, softHyphens));
  for (;;) {
    const { owners, boundaries } = assign(chars, ends, coverage);
    const bidi = faces.some((f, i) => f.shaping && owners.includes(i))
      ? reorderLine(chars.map(ch => ch.codePointAt(0)!), dir ?? 'auto') : undefined;
    const spans = shapeSpans(chars, faces, owners, bidi, coverage);
    if (spans) return { spans, boundaries };
  }
}

/** If a contextual lookup produces .notdef after a font switch, disqualify
 *  that face at the offending input and resolve again. Each retry removes at
 *  least one (face, character) choice, before any PDF state is touched. */
function shapeSpans(chars: string[], faces: Face[], owners: Int32Array, bidi: ReturnType<typeof reorderLine> | undefined,
  coverage: ReturnType<typeof inspectFace>[]): FontSpan[] | undefined {
  const visualIndex = new Uint32Array(chars.length).fill(chars.length);
  bidi?.order.forEach((logical, visual) => { visualIndex[logical] = visual; });
  const spans: (FontSpan & { visual: number })[] = [];
  let retry = false;
  for (let start = 0; start < chars.length;) {
    const face = faces[owners[start]];
    let end = start + 1;
    while (end < chars.length && owners[end] === owners[start] && bidi?.levels[end] === bidi?.levels[start]) end++;
    const level = bidi?.levels[start];
    const rtl = level !== undefined && (level & 1) !== 0;
    const part = chars.slice(start, end);
    if (rtl && !face.shaping) part.reverse();
    const text = part.join('');
    const runs = face.shaping && face.font instanceof EmbeddedFont
      ? shapeText(text, face.font.sfnt, face.shaping, level) : undefined;
    if (runs) for (const r of runs) for (const g of r.glyphs) {
      if (g.gid === 0) {
        coverage[owners[start]].covered[start + g.cluster] = 0;
        retry = true;
      }
    }
    let visual = start;
    if (bidi) {
      visual = chars.length;
      for (let i = start; i < end; i++) visual = Math.min(visual, visualIndex[i]);
    }
    spans.push({ font: face.font, text, visual, runs });
    start = end;
  }
  if (bidi) spans.sort((a, b) => a.visual - b.visual);
  return retry ? undefined : spans;
}

/** A driver retains the original cluster boundaries for line breaking. The
 *  small last-value cache shares a laid segment between width and emission. */
export class ClusterFontDriver implements FontDriver {
  readonly contextual: boolean;
  readonly embedded: boolean;
  readonly shaped: boolean;
  private readonly faces: Face[];
  private readonly dir: ShapeOpts['dir'];
  private readonly source: Selection;
  private cachedText?: string;
  private cached?: Selection;

  constructor(private readonly text: string, fonts: readonly AuthoringFont[],
    own: TextShapeOptions, block: TextShapeOptions, private readonly softHyphens = false) {
    this.faces = fonts.map(font => ({ font, shaping: shapeOptionsFor(font, own, block) }));
    this.dir = own.dir ?? block.dir;
    this.source = select(text, this.faces, this.dir, softHyphens);
    this.embedded = this.source.spans.some(s => s.font instanceof EmbeddedFont);
    this.shaped = this.source.spans.some(s => s.runs !== undefined && s.runs.length > 0);
    // Single-unit unshaped clusters have additive widths, including across
    // font switches. Keep the linear word-packing path for ordinary text.
    this.contextual = this.shaped || this.source.boundaries.size !== text.length + 1;
  }

  canBreak(offset: number): boolean { return this.source.boundaries.has(offset); }
  spans(text: string): FontSpan[] {
    if (text === this.text) return this.source.spans;
    if (text !== this.cachedText) {
      this.cached = select(text, this.faces, this.dir, this.softHyphens);
      this.cachedText = text;
    }
    return this.cached!.spans;
  }
  measure(text: string, size: number): number {
    let width = 0;
    for (const s of this.spans(text)) width += s.runs && s.font instanceof EmbeddedFont
      ? measureShaped(s.runs) * (size / (s.font.sfnt.unitsPerEm || 1000))
      : textDriver(s.font, undefined, true).measure(s.text, size);
    return width;
  }
  encode(): Uint8Array { return new Uint8Array(0); }
  probe(text: string): number {
    // Optional insertions such as hyphens and tab leaders may be unavailable.
    // The constructor has already rejected any missing cluster in source text.
    if (text.length === 1 && text !== this.text) {
      try {
        return this.spans(text).some(s => s.runs ? s.runs.length > 0 : textDriver(s.font).probe(s.text) > 0) ? 1 : 0;
      } catch (e) {
        rethrowLimit(e);
        if (e instanceof UnsupportedFeatureError) return 0;
        throw e;
      }
    }
    return /[^\r\n\t]/.test(text) ? 1 : 0;
  }
}
