import { isPromise } from 'node:util/types';
import { SfntFont } from './sfnt.js';
import { applyGsub, applyGpos, type ShapedGlyph, type OtTable, type Gdef } from './otlayout.js';
import { reorderLine, itemizeScripts, arabicJoiningForms } from './bidi.js';
import { markCallerError, rethrowLimit } from './errors.js';

/** One horizontal glyph in visual order. Distances are in font design units. */
export interface FontShapingGlyph {
  /** Glyph index in the registered face. Zero marks an uncovered cluster
   *  when strict font fallback is enabled. */
  readonly gid: number;
  /** Zero-based Unicode code-point offset in the request's logical substring. */
  readonly cluster: number;
  readonly xAdvance: number;
  readonly xOffset: number;
  /** Positive values move the glyph up. */
  readonly yOffset: number;
}
/** A single logical script and bidi embedding-level run of the registered face. */
export interface FontShapingRequest {
  /** Logical substring. Index clusters relative to this string even if
   *  the engine normalizes or reorders it internally. */
  readonly text: string;
  readonly dir: 'ltr' | 'rtl';
  readonly script: string;
  /** OpenType language system tag. Defaults to `dflt`. */
  readonly language: string;
  readonly features: Readonly<Record<string, boolean>>;
  readonly unitsPerEm: number;
}
/** Return glyphs in visual order for one logical run, or undefined to
 *  delegate it to built-in shaping. Include cluster zero. Measurement and
 *  wrapping can call this function repeatedly, including for candidate
 *  faces that do not draw. Return a nonempty synchronous array with finite
 *  positions in font design units. Keep the engine bound to this face. */
export type FontShaper = (request: FontShapingRequest) => readonly FontShapingGlyph[] | undefined;

export interface PositionedGlyph extends FontShapingGlyph {
  /** Draw-time character-code alias when one outline represents different text. */
  code?: number;
}
export interface ShapedRun {
  glyphs: PositionedGlyph[];
  rtl: boolean;
  /** Logical code-point range shaped by the caller, end exclusive. */
  handled?: { start: number; end: number };
}
export interface ShapeOpts {
  dir?: 'auto' | 'ltr' | 'rtl'; script?: string; language?: string;
  /** Font feature overrides; absent tags keep the shaping defaults. */
  features?: Readonly<Record<string, boolean>>;
}

/** Context supplied by the layout engine for a fragment of a larger line. */
export interface ShapeContext { script?: string; blockLayout?: boolean }

// General features applied across a whole segment buffer, in application order.
const GSUB_FEATURES = ['ccmp', 'liga', 'rlig', 'calt'];
const GPOS_FEATURES = ['kern', 'mark', 'mkmk'];
const ARABIC_TAG = 'arab';
const JOINING_FEATURES = new Set(['init', 'medi', 'fina', 'isol']);

/** Validate the JavaScript option boundary before any drawing side effects. @internal */
export function validateFeatures(features: ShapeOpts['features']): void {
  if (features === undefined) return;
  if (features === null || typeof features !== 'object' || Array.isArray(features))
    throw new TypeError('features must be a map of four-character OpenType tags to booleans');
  for (const [tag, on] of Object.entries(features)) {
    if (!/^[\x20-\x7e]{4}$/.test(tag) || typeof on !== 'boolean')
      throw new TypeError('features must map four printable ASCII characters to booleans');
  }
}

function enabledFeatures(defaults: string[], features: ShapeOpts['features'], joining: boolean): string[] {
  const enabled = new Set(defaults);
  if (features) for (const [tag, on] of Object.entries(features)) {
    if (joining && JOINING_FEATURES.has(tag)) continue;
    if (on) enabled.add(tag); else enabled.delete(tag);
  }
  return [...enabled];
}

/** Split logical input by script and resolved bidi level. Return positioned
 *  runs in visual order. Missing layout tables leave nominal glyphs and
 *  advances available. Invalid options, caller errors and some malformed
 *  or unsupported lookups can propagate errors. */
export function shapeText(text: string, sfnt: SfntFont, opts: ShapeOpts = {}, resolvedLevel?: number, shaper?: FontShaper, context?: ShapeContext): ShapedRun[] {
  validateFeatures(opts.features);
  const gsubFeatures = enabledFeatures(GSUB_FEATURES, opts.features, true);
  const gposFeatures = enabledFeatures(GPOS_FEATURES, opts.features, false);
  const chars = [...text];
  const codes = chars.map((c) => c.codePointAt(0)!);
  if (codes.length === 0) return [];
  const dir = opts.dir ?? 'auto';

  // Bidi: visual order + per-logical-position embedding levels.
  // A fragment of a multi-font line inherits its resolved embedding level.
  // Re-running bidi on that substring alone would lose enclosing overrides.
  const { levels, order } = resolvedLevel === undefined ? reorderLine(codes, dir)
    : { levels: new Int8Array(codes.length).fill(resolvedLevel),
      order: codes.map((_, i) => resolvedLevel & 1 ? codes.length - i - 1 : i) };
  // Itemize the LOGICAL sequence by script; each segment inherits its bidi run's
  // direction (odd level = RTL). Split further where the level changes.
  const segs = context?.script === undefined ? itemizeScripts(codes)
    : [{ start: 0, end: codes.length, otTag: context.script }];

  const runs: ShapedRun[] = [];
  for (const seg of segs) {
    for (const sub of splitByLevel(seg, levels, context?.blockLayout && shaper ? codes : undefined)) {
      const otTag = opts.script ?? sub.otTag;
      const rtl = (levels[sub.start] & 1) === 1;
      if (shaper) {
        const glyphs = callerGlyphs(shaper, {
          text: chars.slice(sub.start, sub.end).join(''), dir: rtl ? 'rtl' : 'ltr', script: otTag,
          language: opts.language ?? 'dflt', features: opts.features ?? {}, unitsPerEm: sfnt.unitsPerEm,
        }, sub, sfnt.numGlyphs);
        if (glyphs) {
          runs.push({ glyphs, rtl, handled: { start: sub.start, end: sub.end } });
          continue;
        }
      }
      const layout = sfnt.otLayout();
      const glyphs = shapeSegment(codes, sub.start, sub.end, sfnt, layout?.gsub, layout?.gpos, layout?.gdef, otTag, opts.language, rtl,
        gsubFeatures, gposFeatures, opts.features);
      if (glyphs.length) runs.push({ glyphs, rtl });
    }
  }
  // Order runs left-to-right by their leftmost visual position.
  if (runs.length > 1) {
    const visualIndex = new Uint32Array(codes.length).fill(order.length);
    order.forEach((logical, visual) => { visualIndex[logical] = visual; });
    runs.sort((a, b) => visualPos(a, visualIndex) - visualPos(b, visualIndex));
  }
  return runs;
}

interface Seg { start: number; end: number; otTag: string; }

function callerGlyphs(shaper: FontShaper, request: FontShapingRequest, span: Seg, numGlyphs: number): PositionedGlyph[] | undefined {
  try {
    const result = shaper(request);
    if (result === undefined) return undefined;
    // Refuse async shapers synchronously, observing any eventual rejection.
    if (isPromise(result)) void result.catch(() => undefined);
    if (!Array.isArray(result)) throw new TypeError('shaper must return a synchronous array of glyphs or undefined');
    if (result.length === 0) throw new RangeError('shaper returned an empty array for a nonempty run');
    const glyphs: PositionedGlyph[] = [];
    let hasStart = false;
    for (let i = 0; i < result.length; i++) {
      const glyph: FontShapingGlyph = result[i];
      if (!Object.hasOwn(result, i) || !glyph || typeof glyph !== 'object' || Array.isArray(glyph))
        throw new TypeError(`shaper glyph ${i} must be a glyph record`);
      const { gid, cluster, xAdvance, xOffset, yOffset } = glyph;
      if (!Number.isInteger(gid) || gid < 0 || gid >= numGlyphs)
        throw new RangeError(`shaper glyph ${i} gid must be an integer in [0, ${numGlyphs})`);
      if (!Number.isInteger(cluster) || cluster < 0 || cluster >= span.end - span.start)
        throw new RangeError(`shaper glyph ${i} cluster must be a code-point offset within the run`);
      for (const [field, value] of Object.entries({ xAdvance, xOffset, yOffset })) {
        if (!Number.isFinite(value)) throw new TypeError(`shaper glyph ${i} ${field} must be finite`);
      }
      if (cluster === 0) hasStart = true;
      glyphs.push({ gid, cluster: span.start + cluster, xAdvance, xOffset, yOffset });
    }
    if (!hasStart) throw new RangeError('shaper output must include cluster zero');
    return glyphs;
  } catch (caught) {
    rethrowLimit(caught);
    throw markCallerError(caught);
  }
}

function splitByLevel(seg: Seg, levels: Int8Array, blockCodes?: number[]): Seg[] {
  const out: Seg[] = [];
  let start = seg.start;
  for (let i = start; i < seg.end; i++) {
    // Blocks consume CR, LF and tab as structure. Split before dispatch so
    // a callback never supplies .notdef or an advance for any of them.
    const cp = blockCodes?.[i];
    if (cp === 9 || cp === 10 || cp === 13) {
      if (start < i) out.push({ start, end: i, otTag: seg.otTag });
      start = i + 1;
    } else if (levels[i] !== levels[start]) {
      out.push({ start, end: i, otTag: seg.otTag });
      start = i;
    }
  }
  if (start < seg.end) out.push({ start, end: seg.end, otTag: seg.otTag });
  return out;
}

function visualPos(run: ShapedRun, visualIndex: Uint32Array): number {
  let min = Infinity;
  if (run.handled) {
    // A callback cluster can start on an X9-removed character and include
    // visible text. Its entire logical range participates in placement.
    for (let i = run.handled.start; i < run.handled.end; i++) min = Math.min(min, visualIndex[i]);
  } else {
    for (const g of run.glyphs) min = Math.min(min, visualIndex[g.cluster]);
  }
  return min;
}

function shapeSegment(
  codes: number[], start: number, end: number, sfnt: SfntFont,
  gsub: OtTable | undefined, gpos: OtTable | undefined,
  gdef: Gdef | undefined, otTag: string, lang: string | undefined, rtl: boolean,
  gsubFeatures: string[], gposFeatures: string[], features: ShapeOpts['features'],
): PositionedGlyph[] {
  // Look up the supplied code points before GSUB. No NFC/NFD pass or
  // canonical mark reordering precedes this mapping (5pz). An unmapped
  // code point contributes no glyph. Clusters index the original input.
  // Skipping an unmapped non-joiner can leave adjacent glyphs eligible
  // for ligation (rl1q). RTL reversal keeps the punctuation glyphs (8bjy).
  const buf: ShapedGlyph[] = [];
  for (let i = start; i < end; i++) {
    const gid = sfnt.cmapLookup(codes[i]);
    if (gid === undefined) continue;
    buf.push({ gid, cluster: i, xAdvance: sfnt.advanceWidth(gid), xOffset: 0, yOffset: 0 });
  }
  if (buf.length === 0) return [];

  // Arabic: per-glyph joining-form substitution (single-glyph slices — the forms
  // are non-contextual Single Substitutions keyed by nominal glyph).
  if (gsub && otTag === ARABIC_TAG) applyJoiningForms(codes, start, end, buf, gsub, gdef, otTag, lang, features);

  // General GSUB (ligatures / contextual), then re-seed advances, then GPOS.
  if (gsub) applyGsub(gsub, buf, gdef, otTag, lang, gsubFeatures);
  for (const g of buf) g.xAdvance = sfnt.advanceWidth(g.gid);
  if (gpos) applyGpos(gpos, buf, gdef, otTag, lang, gposFeatures, rtl);

  // Shape logical, reverse for RTL visual emission.
  const glyphs: PositionedGlyph[] = buf.map((g) => ({ gid: g.gid, cluster: g.cluster, xAdvance: g.xAdvance, xOffset: g.xOffset, yOffset: g.yOffset }));
  if (rtl) glyphs.reverse();
  return glyphs;
}

// Substitute each glyph's Arabic positional form on a single-glyph buffer so the
// form feature applies exactly at that position and nowhere else.
function applyJoiningForms(
  codes: number[], start: number, end: number, buf: ShapedGlyph[],
  gsub: OtTable, gdef: Gdef | undefined,
  otTag: string, lang: string | undefined,
  features: ShapeOpts['features'],
): void {
  const forms = arabicJoiningForms(codes, start, end);
  // buf is aligned to the cmappable subset of [start,end); recompute alignment by
  // walking clusters (buf[k].cluster is the code index).
  for (let k = 0; k < buf.length; k++) {
    const form = forms[buf[k].cluster - start];
    if (!form || features?.[form] === false) continue;
    const one: ShapedGlyph[] = [buf[k]];
    applyGsub(gsub, one, gdef, otTag, lang, [form]);
    buf.splice(k, 1, ...one);
    k += one.length - 1;
  }
}

/** Total advance of all runs, in font design units. */
export function measureShaped(runs: ShapedRun[]): number {
  let w = 0;
  for (const r of runs) for (const g of r.glyphs) w += g.xAdvance;
  return w;
}
