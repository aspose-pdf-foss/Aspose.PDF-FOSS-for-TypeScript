/** Shared authoring-font shaping resolution and pure measuring drivers.
 *  No PDF object/document work: page blocks, tables and intrinsic sizing must
 *  resolve the same run to the same advances. @internal */
import { EmbeddedFont } from './embeddedfont.js';
import { winAnsiDriver, type FontDriver } from './layout.js';
import { measureShaped, validateFeatures, type ShapedRun, type ShapeOpts } from './shape.js';
import { latinPairAdvance, type ShapedGlyph } from './otlayout.js';
import type { AuthoringFont } from './stamp.js';

export interface TextShapeOptions extends ShapeOpts { shape?: boolean }

const LATIN_KERNING: ShapeOpts = {
  script: 'latn', features: {
    ccmp: false, liga: false, rlig: false, calt: false, mark: false, mkmk: false,
  },
};
const pairAdvances = new WeakMap<EmbeddedFont, ReturnType<typeof latinPairAdvance>>();

/** Use the incremental kerning driver only for fully covered Latin text and
 *  a font whose kerning changes horizontal advances alone. */
export function cssLatinKerning(font: AuthoringFont, text: string): TextShapeOptions | undefined {
  if (!(font instanceof EmbeddedFont) || font.shape || font.shaper !== undefined
    || /[^\n\x20-\x7e\u00a0-\u00ff\u2010-\u201f]/.test(text)) return undefined;
  if (!pairAdvances.has(font)) pairAdvances.set(font, latinPairAdvance(font.sfnt));
  if (pairAdvances.get(font) === undefined) return undefined;
  const glyphClass = font.sfnt.otLayout()?.gdef?.glyphClass;
  const space = font.sfnt.cmapLookup(32);
  if (space === undefined || glyphClass?.classOf(space) === 3) return undefined;
  for (const ch of text) {
    if (ch === '\n') continue;
    const gid = font.sfnt.cmapLookup(ch.charCodeAt(0));
    if (gid === undefined || glyphClass?.classOf(gid) === 3) return undefined;
  }
  return { ...LATIN_KERNING, shape: true };
}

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
  const pair = so.features === LATIN_KERNING.features ? pairAdvances.get(font) : undefined;
  if (pair !== undefined) {
    const glyphs: ShapedGlyph[] = [];
    let cluster = 0;
    for (const ch of text) {
      const gid = font.sfnt.cmapLookup(ch.codePointAt(0)!);
      if (gid !== undefined) {
        const previous = glyphs.at(-1);
        if (previous !== undefined) previous.xAdvance += pair(previous.gid, gid);
        glyphs.push({ gid, cluster, xAdvance: font.sfnt.advanceWidth(gid), xOffset: 0, yOffset: 0 });
      }
      cluster++;
    }
    return glyphs.length ? [{ glyphs, rtl: false }] : [];
  }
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
    features: block.features === undefined ? own.features : own.features === undefined ? block.features
      : { ...block.features, ...own.features },
  };
}

/** Shaped layout encodes nothing: only positioned emission records glyphs.
 *  `measureOnly` also suppresses recording on the unshaped embedded path. */
export function textDriver(
  font: AuthoringFont, so?: ShapeOpts, measureOnly = false, sourceText?: string, softHyphens = false,
): FontDriver {
  if (font instanceof EmbeddedFont && so !== undefined) {
    const pair = so.features === LATIN_KERNING.features ? pairAdvances.get(font) : undefined;
    if (pair !== undefined && !softHyphens) {
      const { sfnt } = font;
      const { probe } = font.driver();
      const scale = 1 / (sfnt.unitsPerEm || 1000);
      const kern = (a: string, b: string): number => {
        const left = sfnt.cmapLookup(a.charCodeAt(0)), right = sfnt.cmapLookup(b.charCodeAt(0));
        return left === undefined || right === undefined ? 0 : pair(left, right);
      };
      return {
        pairAdjustment: (a, b, size) => kern(a, b) * scale * size,
        measure: (text, size) => {
          let widths = 0;
          for (let i = 1; i < text.length; i++) widths += kern(text[i - 1], text[i]);
          return font.measure(text, size) + widths * scale * size;
        },
        encode: () => new Uint8Array(0),
        probe,
      };
    }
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
