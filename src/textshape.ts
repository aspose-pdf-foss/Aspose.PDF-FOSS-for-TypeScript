/** Shared authoring-font shaping resolution and pure measuring drivers.
 *  No PDF object/document work: page blocks, tables and intrinsic sizing must
 *  resolve the same run to the same advances. @internal */
import { EmbeddedFont } from './embeddedfont.js';
import { winAnsiDriver, type FontDriver } from './layout.js';
import { measureShaped, validateFeatures, type ShapedRun, type ShapeOpts } from './shape.js';
import type { AuthoringFont } from './stamp.js';

export interface TextShapeOptions extends ShapeOpts { shape?: boolean }

/** The callback owns the full logical interval between consecutive cluster
 *  starts. Any .notdef in a shared cluster disqualifies the whole interval. */
export function* handledClusters(runs: ShapedRun[]) {
  for (const run of runs) {
    if (!run.handled) continue;
    const coverage = new Map<number, boolean>();
    for (const g of run.glyphs)
      coverage.set(g.cluster, g.gid !== 0 && coverage.get(g.cluster) !== false);
    const starts = [...coverage.keys()].sort((a, b) => a - b);
    for (let i = 0; i < starts.length; i++)
      yield { start: starts[i], end: starts[i + 1] ?? run.handled.end, covered: coverage.get(starts[i])! };
  }
}

/** With hyphenation on, shaping sees the word without discretionary hyphens.
 *  Layout still takes and returns UTF-16 offsets into the original string. */
export function withoutSoftHyphens(text: string) {
  if (!text.includes('\u00ad')) return undefined;
  const offsets = new Uint32Array(text.length + 1);
  for (let i = 0; i < text.length; i++)
    offsets[i + 1] = offsets[i] + Number(text[i] !== '\u00ad');
  return { text: text.replaceAll('\u00ad', ''), offsets };
}

/** Shape one block segment, preserving its logical offsets across layout
 *  controls. Used for sizing and painting alike. */
export function shapeBlockText(font: EmbeddedFont, text: string, so: ShapeOpts): ShapedRun[] {
  return font.shapeText(text, so, undefined, { blockLayout: true });
}

/** Probe the paragraphs the layout engine will draw. A speculative shape of
 *  a prefix cannot tell whether the cut removed part of a source cluster. */
function layoutSource(font: EmbeddedFont, text: string, so: ShapeOpts, softHyphens: boolean) {
  const visible = softHyphens ? withoutSoftHyphens(text) : undefined;
  const input = visible?.text ?? text;
  const boundaries = new Uint8Array(input.length + 1).fill(1);
  let glyphs = 0;
  for (const match of input.matchAll(/[^\n]+/g)) {
    const runs = shapeBlockText(font, match[0], so);
    for (const run of runs) glyphs += run.glyphs.length;
    const offsets = [match.index!];
    for (const ch of match[0]) {
      const start = offsets[offsets.length - 1];
      if (ch.length === 2) boundaries[start + 1] = 0;
      offsets.push(start + ch.length);
    }
    for (const { start, end } of handledClusters(runs))
      boundaries.fill(0, offsets[start] + 1, offsets[end]);
  }
  // Even when every cluster is one code point, its advance may depend on a
  // neighbour. Keep the contextual width path for every attempted line.
  const canBreak = (offset: number) => boundaries[visible?.offsets[offset] ?? offset] === 1;
  return { glyphs, canBreak };
}

/** Resolve a run over its block, then the resolved font's shaping default. */
export function shapeOptionsFor(
  font: AuthoringFont, own: TextShapeOptions = {}, block: TextShapeOptions = {},
): ShapeOpts | undefined {
  validateFeatures(block.features);
  validateFeatures(own.features);
  if (!(font instanceof EmbeddedFont) || !(own.shape ?? block.shape ?? font.shape)) return undefined;
  return {
    dir: own.dir ?? block.dir,
    script: own.script ?? block.script,
    language: own.language ?? block.language,
    features: own.features === undefined ? block.features
      : { ...block.features, ...own.features },
  };
}

/** Shaped layout encodes nothing: only positioned emission records glyphs.
 *  `measureOnly` also suppresses recording on the unshaped embedded path. */
export function textDriver(
  font: AuthoringFont, so?: ShapeOpts, measureOnly = false, sourceText?: string, softHyphens = false,
): FontDriver {
  if (font instanceof EmbeddedFont && so !== undefined) {
    const source = font.shaper && sourceText !== undefined ? layoutSource(font, sourceText, so, softHyphens) : undefined;
    return {
      contextual: true, canBreak: source?.canBreak,
      measure: (t, fs) => measureShaped(shapeBlockText(font, t, so)) * (fs / (font.sfnt.unitsPerEm || 1000)),
      encode: () => new Uint8Array(0),
      probe: (t) => source && t === sourceText ? source.glyphs
        : shapeBlockText(font, t, so).reduce((n, r) => n + r.glyphs.length, 0),
    };
  }
  const real = font instanceof EmbeddedFont ? font.driver() : winAnsiDriver(font);
  return measureOnly ? { ...real, encode: () => new Uint8Array(0) } : real;
}
