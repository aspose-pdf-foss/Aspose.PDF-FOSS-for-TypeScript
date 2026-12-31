import type { OperationControlOptions } from './checkpoint.js';
import { runOperation, runOperationAsync, type OperationContext, type OperationSteps } from './operation.js';
import type { Document } from './document.js';
import {
  PdfDict, PdfObject, PdfStream, isDict, isStream, isName, isArray,
} from './types.js';
import { UnsupportedFeatureError, rethrowLimit } from './errors.js';
import { collectGlyphUsageSteps, UsageMap } from './glyphusage.js';
import { shrinkGlyf, shrinkCff, shrinkNameKeyedCff, shrinkType1, shrinkCffSfnt, ShrinkResult } from './fontshrink.js';
import { Type1Font } from './type1.js';
import { dedupStreamsSteps } from './dedup.js';
import { recompressStreamsSteps } from './recompress.js';
import { optimizeImagesSteps, OptimizeImageOptions, ImageOptimization, SkippedImage } from './imageopt.js';
import { optimizeBilevelImagesSteps, type BilevelOptimizationResult } from './bilevelopt.js';
import { pruneDefaultResourcesSteps, DrPruneResult } from './drprune.js';
import { parseSfnt } from './sfnt.js';
import { hasSignatureField } from './signature.js';
import { unembedStandard14Steps, UnembeddedFont, UnembedSkip } from './unembed.js';
import { decodeStream, encodeStream } from './filters.js';

/** The dr, fonts, dedup and compress passes default to true.
 *  Supply images explicitly to enable lossy image optimization. */
export interface OptimizeOptions extends OperationControlOptions {
  /** Subset embedded programs, including Type 1 /FontFile and OpenType
   *  with CFF outlines as well as simple TrueType and Type1C. Unused
   *  glyph slots can remain in the font with empty outlines.
   *  A shared program needs complete usage information from every user.
   *  A simple user also protects the program's `post` glyph names.
   *  For Type 0 alone the subset can use a nameless version 3 header.
   *  The scan can miss a font carried across page streams or restored
   *  by Q. Disable this pass for such inputs to preserve the outlines. */
  fonts?: boolean;
  /** Merge matching indirect streams. Eligible losslessly encoded images
   *  can share the smallest encoding of the same samples. Disable when
   *  images use indirect filters or predictor parameters. Unresolved
   *  parameters can make different images compare equal (sjds). */
  dedup?: boolean;
  /** Try level 9 Flate on unfiltered and single-Flate streams.
   *  Keep only smaller payloads. Independent of Save's compressed option.
   *  Disable for indirect filters. An unresolved filter can be lost when
   *  its encoded bytes are mistaken for unfiltered input (oha0). */
  compress?: boolean;
  /** Prune unused /AcroForm /DR entries before other passes. Defaults to true.
   *  XFA or an incomplete resource scan sets report.dr.skipped.
   *  Disable this pass if the page and /DR share the same /Font
   *  dictionary. Pruning can delete a name the page uses. Also disable
   *  it when a DP marked-content point relies on /DR /Properties. */
  dr?: boolean;
  /** Remove eligible simple Type 1 programs naming a Latin Standard-14 face.
   *  Off by default. Viewer substitution can move ink despite unchanged widths.
   *  Incomplete /Widths can also lose advances supplied by the program.
   *  Every user of a shared descriptor must qualify. PDF/A, PDF/X and PDF/UA
   *  declarations block removal. See `unembedded` and `unembedSkipped`. */
  unembedStandard14?: boolean;
  /** Opt into lossy JPEG recompression of eligible image XObjects.
   *  Pass {} to keep dimensions or set dpi to allow downsampling.
   *  Inspect images and skippedImages on the returned report. */
  images?: OptimizeImageOptions;
  /** Opt into lossless JBIG2 generic regions for indirect 1-bit DeviceGray
   *  images and stencils. Replace only smaller payloads. Existing image
   *  codecs, Brotli and documents declaring PDF/A-1 produce skips in
   *  `report.jbig2`. Inline images are outside the scan. Optimize before
   *  saving with Brotli so the scan still has a supported input filter. */
  jbig2?: boolean;
}

export type { OptimizeImageOptions, ImageOptimization, SkippedImage, DrPruneResult, UnembeddedFont, UnembedSkip };

export interface FontOptimization {
  /** BaseFont of the first font dictionary in this program's usage group.
   *  Distinct programs can have the same name. */
  baseFont: string;
  gidsKept: number;
  gidsDropped: number;
  /** Encoded program bytes before minus after replacement, including
   *  any savings from dropping glyph names. A second
   *  descriptor can retain the original stream, increasing file size. */
  bytesSaved: number;
}

export interface SkippedFont {
  baseFont: string;
  reason: string;
}

export interface OptimizeReport {
  /** One entry per program replaced with a smaller stream. All dictionaries
   *  sharing a program contribute glyphs. Savings count once per program.
   *  Glyph IDs can remain allocated even when their outlines have been removed. */
  fonts: FontOptimization[];
  /** Fonts left untouched, and why. Incomplete usage for one dictionary
   *  prevents subsetting the entire shared program. */
  skipped: SkippedFont[];
  /** Standard-14 fonts whose embedded program was removed. Empty unless
   *  `unembedStandard14` was set. */
  unembedded: UnembeddedFont[];
  /** Standard-14 fonts `unembedStandard14` declined, and why. Custom faces are
   *  never listed: they are simply out of its scope. */
  unembedSkipped: UnembedSkip[];
  /** Accepted JPEG replacements, one per stream regardless of draw count. */
  images: ImageOptimization[];
  /** Streams the JPEG pass declined and why. Empty when the pass is off. */
  skippedImages: SkippedImage[];
  /** Lossless bilevel image rewrites and declines. Empty unless jbig2 is set;
   *  independent of the lossy JPEG images/skippedImages lists. */
  jbig2: BilevelOptimizationResult;
  /** True when the lossy JPEG pass ran, even if it replaced no image.
   *  Lossless JBIG2 replacements alone leave this false. */
  lossy: boolean;
  /** Number and raw size of duplicate streams removed across all passes. */
  dedup: { merged: number; bytesSaved: number };
  /** Number of smaller stream replacements and their combined savings. */
  compress: { streams: number; bytesSaved: number };
  /** Removed Category/Name keys, newly unreachable stream bytes and any
   *  reason the default resource pass declined to run. */
  dr: DrPruneResult;
  /** Sum of the stream savings for this call. Compare Save() lengths
   *  with the same options before and after to include changes to object
   *  headers, dictionaries and cross-reference data. */
  bytesSaved: number;
}

function nameOf(doc: Document, o: PdfObject | undefined): string | undefined {
  const r = doc.resolve(o);
  return isName(r) ? r.name : undefined;
}

const baseFontOf = (doc: Document, font: PdfDict): string =>
  nameOf(doc, font.get('BaseFont')) ?? '(unnamed)';

/** The descendant CIDFont of a Type0, or the font itself for a simple font. */
function descendantOf(doc: Document, font: PdfDict): PdfDict {
  const desc = doc.resolve(font.get('DescendantFonts'));
  if (isArray(desc)) {
    const d0 = doc.resolve(desc[0]);
    if (isDict(d0)) return d0;
  }
  return font;
}

interface FontProgram { descriptor: PdfDict; key: 'FontFile' | 'FontFile2' | 'FontFile3'; stream: PdfStream }

/** Locate a font's embedded program: its descriptor key and stream. */
function fontProgram(doc: Document, font: PdfDict): FontProgram | undefined {
  const fd = doc.resolve(descendantOf(doc, font).get('FontDescriptor'));
  if (!isDict(fd)) return undefined;
  for (const key of ['FontFile2', 'FontFile3', 'FontFile'] as const) {
    const s = doc.resolve(fd.get(key));
    if (isStream(s)) return { descriptor: fd, key, stream: s };
  }
  return undefined;
}

/** Font subtypes that never resolve a glyph by name: a Type0 goes code -> CID ->
 *  GID through `/CIDToGIDMap` or a CFF charset.
 *
 *  The CIDFont descendants are excluded for the same reason, and excluding them
 *  is load-bearing rather than tidy: a Type0's `/FontDescriptor` hangs off its
 *  descendant, not off the Type0 dict itself (see `fontProgram`, which reaches it
 *  via `descendantOf`). A descendant is a `/Type /Font` dict with
 *  `/Subtype /CIDFontType2` — "not Type0" — so a rule that excluded only `Type0`
 *  would veto every Type0 program through its own descendant and quietly reduce
 *  this whole pass to a no-op. A descendant is only ever reachable through its
 *  Type0 parent, which already stands in for it (glyphusage.ts:382-388 documents
 *  the same trap for the usage scan). */
const NAME_FREE_SUBTYPES: ReadonlySet<string> = new Set(['Type0', 'CIDFontType0', 'CIDFontType2']);

/**
 * Font dicts whose program no font dict can resolve glyphs by name against, and
 * whose `post` names are therefore safe to drop. A dict outside
 * NAME_FREE_SUBTYPES vetoes the program it reaches — including one with an
 * unrecognized `/Subtype`, which vetoes by default — and that veto covers every
 * other dict reaching the same program.
 *
 * Decide by original stream identity before any replacement. Return font
 * dictionaries so optimizeFontsSteps can require membership for every
 * user in a group. A dictionary missing from this scan cannot authorize
 * removing names. A replacement gets a new stream identity.
 *
 * The scan walks the whole object graph rather than reading `collectGlyphUsage`'s
 * UsageMap, which would answer this today — its safety net already sweeps in every
 * unreached font dict. That reuse is declined on purpose: it would make this
 * veto's correctness a downstream effect of a net written for another purpose,
 * which a later change could narrow with no signal here and a silent, visual
 * failure.
 */
function glyphNameDroppableFonts(doc: Document): Set<PdfDict> {
  const programOf = new Map<PdfDict, PdfStream>();
  const vetoed = new Set<PdfStream>();

  for (const [, obj] of doc.objectEntries()) {
    if (!isDict(obj)) continue;
    if (nameOf(doc, obj.get('Type')) !== 'Font') continue;
    const prog = fontProgram(doc, obj);
    if (!prog) continue;
    programOf.set(obj, prog.stream);
    const subtype = nameOf(doc, obj.get('Subtype'));
    if (subtype === undefined || !NAME_FREE_SUBTYPES.has(subtype)) vetoed.add(prog.stream);
  }

  const droppable = new Set<PdfDict>();
  for (const [font, stream] of programOf) if (!vetoed.has(stream)) droppable.add(font);
  return droppable;
}

/** Shrink one font program in place; a reason string when it cannot be handled. */
function shrinkOne(
  doc: Document, prog: FontProgram, gids: Set<number>, dropGlyphNames: boolean,
): { result: ShrinkResult; bytesSaved: number } | { reason: string } {
  let plain: Uint8Array;
  try { plain = decodeStream(prog.stream); }
  catch (caught) { rethrowLimit(caught); return { reason: 'font program failed to decode' }; }

  let result: ShrinkResult;
  try {
    if (prog.key === 'FontFile2') {
      result = shrinkGlyf(parseSfnt(plain, 0, doc.loadLimits), gids, { dropGlyphNames });
    } else if (prog.key === 'FontFile') {
      result = shrinkType1(new Type1Font(plain, doc.loadLimits), gids);
    } else {
      const sub = nameOf(doc, prog.stream.dict.get('Subtype'));
      // CID-keyed and name-keyed CFFs resolve in opposite directions, and each
      // needs the shrink that preserves its own chain: shrinkCff re-assembles
      // CID-keyed, which would leave a simple font dict with no names to resolve
      // against. See shrinkNameKeyedCff.
      if (sub === 'CIDFontType0C') result = shrinkCff(plain, gids, doc.loadLimits);
      else if (sub === 'Type1C') result = shrinkNameKeyedCff(plain, gids);
      else if (sub === 'OpenType') {
        const f = parseSfnt(plain, 0, doc.loadLimits);
        result = f.outlines === 'cff'
          ? shrinkCffSfnt(f, gids, doc.loadLimits, { dropGlyphNames })
          : shrinkGlyf(f, gids, { dropGlyphNames });
      } else return { reason: `unsupported FontFile3 subtype: ${sub ?? 'none'}` };
    }
  } catch (e) { rethrowLimit(e);
    return { reason: `shrink failed: ${(e as Error).message}` };
  }

  const extra: PdfDict = new Map(prog.stream.dict);
  extra.delete('Filter');
  extra.delete('DecodeParms');
  extra.delete('DP');
  extra.delete('Length');
  if (prog.key === 'FontFile2') extra.set('Length1', result.bytes.length);
  if (result.type1Lengths) {
    extra.set('Length1', result.type1Lengths.length1);
    extra.set('Length2', result.type1Lengths.length2);
    extra.set('Length3', result.type1Lengths.length3);
  }
  const replacement = encodeStream(result.bytes, 'FlateDecode', extra);
  const bytesSaved = prog.stream.raw.length - replacement.raw.length;
  // Blanking trades glyph bytes against fixed rebuild overhead (for CFF, the
  // CID-keyed wrapper). On a small font that trade can lose, so keep the
  // original unless the rewrite is strictly smaller — same rule as recompress.
  if (bytesSaved <= 0) return { reason: 'shrunk program would not be smaller' };
  prog.descriptor.set(prog.key, doc.allocObject(replacement));
  return { result, bytesSaved };
}

/** Every font dict that reaches one program, and what they jointly need from it. */
interface ProgramGroup {
  prog: FontProgram;
  fonts: PdfDict[];
  /** The union of the gid sets of every dict in `fonts`. */
  gids: Set<number>;
  /** Set when any dict's usage is incomplete: the whole program is then off
   *  limits, since that dict could have shown any glyph in it. */
  incomplete?: string;
}

/**
 * Group the usage map by program identity rather than by font dict.
 *
 * A program is what gets shrunk, and one program can serve several font dicts —
 * a producer embedding a face once and referencing it from both a Type0 and a
 * simple dict, or from two simple dicts with different `/Encoding`s. Shrinking
 * per dict would run once per dict against the *previous pass's output*, so each
 * pass narrows the program to its own gid set and the survivors are the
 * intersection: glyphs the other dicts show get blanked, silently and visually.
 *
 * Grouping happens up front, on the pristine graph, for the same reason
 * `glyphNameDroppableFonts` resolves early — `shrinkOne` replaces a program with
 * a freshly allocated stream, so stream identity is only a reliable key before
 * any shrink runs.
 */
function groupByProgram(
  doc: Document, usage: UsageMap, report: OptimizeReport, unembedded: ReadonlySet<PdfDict>,
): ProgramGroup[] {
  const groups = new Map<PdfStream, ProgramGroup>();
  for (const [font, u] of usage) {
    const prog = fontProgram(doc, font);
    if (!prog) {
      // Unembedded moments ago by `unembedStandard14`, and reported there.
      if (unembedded.has(font)) continue;
      // Nothing to shrink and nothing to veto. An incomplete scan of a font with
      // no program still says more about why than the missing program does.
      report.skipped.push({
        baseFont: baseFontOf(doc, font),
        reason: u.complete ? 'font program is not embedded' : u.reason ?? 'usage could not be determined',
      });
      continue;
    }
    let g = groups.get(prog.stream);
    if (!g) { g = { prog, fonts: [], gids: new Set() }; groups.set(prog.stream, g); }
    g.fonts.push(font);
    if (!u.complete) g.incomplete ??= u.reason ?? 'usage could not be determined';
    else for (const gid of u.gids) g.gids.add(gid);
  }
  return [...groups.values()];
}

/** @internal Shared resumable algorithm; delegate within the parent context. */
export function* optimizeFontsSteps(doc: Document, report: OptimizeReport, unembedded: ReadonlySet<PdfDict>, context: OperationContext): OperationSteps<void> {
  // Must precede every shrink: shrinkOne swaps in a new program stream, which
  // this answer must not depend on. See glyphNameDroppableFonts.
  const nameDroppable = glyphNameDroppableFonts(doc);
  const usage: UsageMap = yield* collectGlyphUsageSteps(doc, context);
  let completedfonts = 0;
  for (const g of groupByProgram(doc, usage, report, unembedded)) {
    operationUnit: {
    // One program, one entry: reporting per dict would double-count the bytes a
    // single shrink saved.
    const baseFont = baseFontOf(doc, g.fonts[0]);
    if (g.incomplete !== undefined) {
      report.skipped.push({ baseFont, reason: g.incomplete });
      break operationUnit;
    }
    // Names are droppable only when every dict reaching the program licenses it.
    const dropNames = g.fonts.every((f) => nameDroppable.has(f));
    const out = shrinkOne(doc, g.prog, g.gids, dropNames);
    if ('reason' in out) { report.skipped.push({ baseFont, reason: out.reason }); break operationUnit; }
    report.fonts.push({
      baseFont,
      gidsKept: out.result.gidsKept,
      gidsDropped: out.result.gidsDropped,
      bytesSaved: out.bytesSaved,
    });

    }
    yield context.progress('fonts', ++completedfonts, undefined, undefined);
  }
}

/**
 * Run enabled passes in order. Prune form resources, optimize JPEG and
 * JBIG2 images, unembed Standard 14 fonts, subset remaining fonts, merge
 * duplicate streams and recompress the survivors.
 *
 * `report.lossy` tracks the JPEG pass only. Unembedding can also change
 * rendering when the viewer substitutes a different font.
 */
export function optimizeDocument(doc: Document, opts: OptimizeOptions = {}): OptimizeReport {
  return runOperation('Optimize', opts, (context) => optimizeDocumentSteps(doc, opts, context));
}

export function optimizeDocumentAsync(doc: Document, opts: OptimizeOptions = {}): Promise<OptimizeReport> {
  return runOperationAsync('Optimize', opts, (context) => optimizeDocumentSteps(doc, opts, context));
}

/** @internal Shared resumable algorithm; delegate within the parent context. */
export function* optimizeDocumentSteps(doc: Document, opts: OptimizeOptions, context: OperationContext): OperationSteps<OptimizeReport> {
  if (hasSignatureField(doc)) {
    throw new UnsupportedFeatureError(
      'Optimize would invalidate an existing signature; optimize before signing',
    );
  }
  doc.markModified();
  const totalPasses = [opts.dr ?? true, !!opts.images, !!opts.jbig2, !!opts.unembedStandard14, opts.fonts ?? true, opts.dedup ?? true, opts.compress ?? true].filter(Boolean).length;
  let completedPasses = 0;
  const report: OptimizeReport = {
    fonts: [], skipped: [],
    unembedded: [], unembedSkipped: [],
    images: [], skippedImages: [],
    jbig2: { images: [], skippedImages: [], bytesSaved: 0 },
    lossy: false,
    dedup: { merged: 0, bytesSaved: 0 },
    compress: { streams: 0, bytesSaved: 0 },
    dr: { removed: [], bytesSaved: 0 },
    bytesSaved: 0,
  };

  // First of all the passes. A /DR entry this removes orphans a font program,
  // and running later means optimizeFonts shrinks that program and
  // recompressStreams re-deflates it — both reporting bytesSaved for bytes the
  // output file never contains.
  if (opts.dr ?? true) {
    report.dr = yield* pruneDefaultResourcesSteps(doc, context);
    yield context.progress('passes', ++completedPasses, totalPasses);
  }

  // Images run first for the same reason fonts precede dedup: a pass that
  // rewrites stream payloads must run before dedup, so dedup can merge the
  // payloads it just made byte-identical (a photo repeated once per page
  // recompresses to N identical streams). compress then skips the DCT streams
  // this wrote, since re-wrapping an image codec only grows it.
  if (opts.images) {
    const r = yield* optimizeImagesSteps(doc, opts.images, context);
    report.images = r.images;
    report.skippedImages = r.skippedImages;
    report.lossy = true;
    yield context.progress('passes', ++completedPasses, totalPasses);
  }
  if (opts.jbig2) {
    report.jbig2 = yield* optimizeBilevelImagesSteps(doc, context);
    yield context.progress('passes', ++completedPasses, totalPasses);
  }
  // Before fonts: a program about to be removed must not be subset first, nor
  // counted twice in bytesSaved.
  let unembedded: ReadonlySet<PdfDict> = new Set();
  if (opts.unembedStandard14) {
    const u = yield* unembedStandard14Steps(doc, context);
    report.unembedded = u.unembedded;
    report.unembedSkipped = u.skipped;
    unembedded = u.fonts;
    yield context.progress('passes', ++completedPasses, totalPasses);
  }
  if (opts.fonts ?? true) {
    yield* optimizeFontsSteps(doc, report, unembedded, context);
    yield context.progress('passes', ++completedPasses, totalPasses);
  }
  if (opts.dedup ?? true) {
    report.dedup = yield* dedupStreamsSteps(doc, context);
    yield context.progress('passes', ++completedPasses, totalPasses);
  }
  if (opts.compress ?? true) {
    report.compress = yield* recompressStreamsSteps(doc, context);
    yield context.progress('passes', ++completedPasses, totalPasses);
  }

  report.bytesSaved =
    report.fonts.reduce((n, f) => n + f.bytesSaved, 0) +
    report.unembedded.reduce((n, f) => n + f.bytesSaved, 0) +
    report.images.reduce((n, i) => n + i.bytesSaved, 0) +
    report.jbig2.bytesSaved +
    report.dr.bytesSaved + report.dedup.bytesSaved + report.compress.bytesSaved;
  doc.markModified();
  return report;
}
