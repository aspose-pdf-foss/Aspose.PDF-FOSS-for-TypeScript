/** Strict, ordered font selection for page authoring. All probes are pure.
 *  PDF resources and subset codes are allocated only by the painter. */
import { EmbeddedFont } from './embeddedfont.js';
import { encodeWinAnsi } from './encoding.js';
import { rethrowLimit, UnsupportedFeatureError } from './errors.js';
import type { FontDriver } from './layout.js';
import { itemizeScripts, reorderLine } from './bidi.js';
import { measureShaped, shapeText, type ShapedRun, type ShapeOpts } from './shape.js';
import type { AuthoringFont } from './stamp.js';
import { handledClusters, shapeBlockText, shapeOptionsFor, textDriver, withoutSoftHyphens, type TextShapeOptions } from './textshape.js';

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

/** Whole logical paragraphs retain the script and direction of neutral text
 *  on both sides of a block control or a font switch. */
interface Paragraph { start: number; text: string }
function splitParagraphs(text: string): Paragraph[] {
  let start = 0;
  return text.split('\n').map(part => {
    const paragraph = { start, text: part };
    start += Array.from(part).length + 1;
    return paragraph;
  });
}

/** Callback clusters explicitly account for every character of a handled
 *  run. The built-in shaper skips missing cmap entries, so its ligatures
 *  can only be discovered within uninterrupted nominal coverage. */
function inspectFace(face: Face, chars: string[], controls: Uint8Array, paragraphs: Paragraph[]) {
  const { font, shaping } = face;
  const ends = new Map<number, { end: number; missing?: boolean }>();
  const covered = Uint8Array.from(chars, (ch, i) => {
    if (controls[i] || (shaping && shapingControl.test(ch))) return 1;
    return font instanceof EmbeddedFont ? Number(!!font.sfnt.cmapLookup(ch.codePointAt(0)!))
      : encodeWinAnsi(ch).length;
  });
  const nominal = font instanceof EmbeddedFont && font.shaper && shaping ? covered.slice() : undefined;
  if (!(font instanceof EmbeddedFont) || !shaping) return { covered, ends, nominal };
  const handled = nominal && new Uint8Array(chars.length);
  if (handled) for (const { start, text } of paragraphs) {
    for (const cluster of handledClusters(shapeBlockText(font, text, shaping))) {
      const from = start + cluster.start, to = start + cluster.end;
      handled.fill(1, from, to);
      covered.fill(Number(cluster.covered), from, to);
      if (to > from + 1) ends.set(from, { end: to, missing: !cluster.covered });
    }
  }
  for (let start = 0; start < chars.length;) {
    if (!covered[start] || handled?.[start] || controls[start]) { start++; continue; }
    let end = start + 1;
    while (end < chars.length && covered[end] && !handled?.[end] && !controls[end]) end++;
    const output = shapeText(chars.slice(start, end).join(''), font.sfnt, shaping);
    const clusters = new Map<number, boolean>();
    for (const run of output) for (const g of run.glyphs) {
      clusters.set(g.cluster, g.gid !== 0 && clusters.get(g.cluster) !== false);
    }
    const starts = [...clusters.keys()].sort((a, b) => a - b);
    for (let k = 0; k < starts.length; k++) {
      const from = start + starts[k], to = k + 1 < starts.length ? start + starts[k + 1] : end;
      if (clusters.get(starts[k]) && to > from + 1) ends.set(from, { end: to });
    }
    start = end;
  }
  return { covered, ends, nominal };
}

function assign(chars: string[], ends: Uint32Array, coverage: ReturnType<typeof inspectFace>[]) {
  const owners = new Int32Array(chars.length);
  const boundaries = new Set<number>([0]);
  let offset = 0;
  for (let start = 0; start < chars.length;) {
    let end = ends[start];
    // A second face's overlapping ligature cannot extend the first face's
    // cluster: "ab" in one and "bc" in another do not form an "abc" glyph.
    for (let f = 0; f < coverage.length; f++) {
      const candidate = coverage[f];
      let to = ends[start];
      let missingCluster = false;
      for (let i = start; i < to; i++) {
        const cluster = candidate.ends.get(i);
        to = Math.max(to, ends[i], cluster?.end ?? 0);
        if (cluster?.missing) missingCluster = true;
      }
      if (to <= end) continue;
      // If the first attempted face returns .notdef for a multi-character
      // cluster, the next face must cover the entire rejected interval.
      if (!candidate.covered.subarray(start, to).includes(0)
        || (missingCluster && !coverage.slice(0, f).some(c => !c.covered.subarray(start, end).includes(0)))) end = to;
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
  const hasShaper = faces.some(f => f.shaping && f.font instanceof EmbeddedFont && f.font.shaper);
  const visible = softHyphens && hasShaper ? withoutSoftHyphens(text) : undefined;
  const input = visible?.text ?? text;
  const chars = Array.from(input);
  const ends = new Uint32Array(chars.length);
  let cp = 0;
  for (const { segment } of graphemes.segment(input)) {
    const next = cp + Array.from(segment).length;
    ends[cp] = next;
    cp = next;
  }
  const controls = Uint8Array.from(chars, ch => Number(structure.test(ch) || (softHyphens && ch === '\u00ad')));
  // A font switch can leave a fragment starting with punctuation or marks.
  // Keep the script run resolved on the full text seen by the coverage probe.
  const paragraphs = hasShaper ? splitParagraphs(input) : [];
  const scripts = hasShaper ? scriptRunsByPosition(paragraphs, chars.length) : undefined;
  const coverage = faces.map(face => inspectFace(face, chars, controls, paragraphs));
  for (;;) {
    const { owners, boundaries } = assign(chars, ends, coverage);
    const bidi = faces.some((f, i) => f.shaping && owners.includes(i))
      ? reorderLine(chars.map(ch => ch.codePointAt(0)!), dir ?? 'auto') : undefined;
    const spans = shapeSpans(chars, faces, owners, bidi, coverage, controls, scripts);
    if (spans) {
      if (!visible) return { spans, boundaries };
      const original = new Set<number>();
      for (let i = 0; i < visible.offsets.length; i++)
        if (boundaries.has(visible.offsets[i])) original.add(i);
      return { spans, boundaries: original };
    }
  }
}

function scriptRunsByPosition(paragraphs: Paragraph[], length: number) {
  const scripts = new Array<ReturnType<typeof itemizeScripts>[number] | undefined>(length);
  for (const { start, text } of paragraphs) {
    const codes = Array.from(text, ch => ch.codePointAt(0)!);
    for (const run of itemizeScripts(codes)) scripts.fill(run, start + run.start, start + run.end);
  }
  return scripts;
}

/** A callback can decline a shorter span after covering the original run.
 *  Restore nominal coverage for declined input and inspect the clusters that
 *  were actually formed after the switch. */
function refineCoverage(candidate: ReturnType<typeof inspectFace>, runs: ShapedRun[], start: number, end: number) {
  let changed = false;
  const actual = candidate.nominal?.slice(start, end);
  if (actual) {
    for (const cluster of handledClusters(runs)) {
      actual.fill(Number(cluster.covered), cluster.start, cluster.end);
      const from = start + cluster.start, to = start + cluster.end;
      const known = candidate.ends.get(from);
      if (to > (known?.end ?? from + 1) || (known && !known.missing && !cluster.covered)) {
        candidate.ends.set(from, { end: Math.max(known?.end ?? to, to), missing: !cluster.covered });
        changed = true;
      }
    }
    for (let i = 0; i < actual.length; i++) {
      if (actual[i] === 0) { candidate.covered[start + i] = 0; changed = true; }
    }
  }
  for (const run of runs) {
    if (run.handled) continue;
    for (const g of run.glyphs) {
      if (g.gid === 0) { candidate.covered[start + g.cluster] = 0; changed = true; }
    }
  }
  return changed;
}

/** If a contextual lookup produces .notdef after a font switch, disqualify
 *  that face at the offending input and resolve again. Each retry removes at
 *  least one (face, character) choice or lengthens a cluster discovered in
 *  the chosen span, before any PDF state is touched. */
function shapeSpans(chars: string[], faces: Face[], owners: Int32Array, bidi: ReturnType<typeof reorderLine> | undefined,
  coverage: ReturnType<typeof inspectFace>[], controls: Uint8Array, scripts?: ReturnType<typeof scriptRunsByPosition>): FontSpan[] | undefined {
  const visualIndex = new Uint32Array(chars.length).fill(chars.length);
  bidi?.order.forEach((logical, visual) => { visualIndex[logical] = visual; });
  const spans: (FontSpan & { visual: number })[] = [];
  let retry = false;
  for (let start = 0; start < chars.length;) {
    const face = faces[owners[start]];
    const candidate = coverage[owners[start]];
    let end = start + 1;
    while (end < chars.length && owners[end] === owners[start] && bidi?.levels[end] === bidi?.levels[start]
      && (!candidate.nominal || scripts?.[start] === scripts?.[end])
      && !(candidate.nominal && (controls[start] || controls[end]))) end++;
    const level = bidi?.levels[start];
    const rtl = level !== undefined && (level & 1) !== 0;
    const part = chars.slice(start, end);
    if (rtl && !face.shaping) part.reverse();
    const text = part.join('');
    let runs: ShapedRun[] | undefined;
    if (face.shaping && face.font instanceof EmbeddedFont) {
      runs = candidate.nominal && controls[start] ? [] : face.font.shapeText(text, face.shaping, level,
        candidate.nominal ? { script: scripts?.[start]?.otTag } : undefined);
      if (refineCoverage(candidate, runs, start, end)) retry = true;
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
