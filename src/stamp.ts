import { stampWriter } from './contentstamps.js';
import type { Document } from './document.js';
import type { Page } from './page.js';
import { PdfObject, PdfDict, isDict, isName, isRef, name, ref } from './types.js';
import { StdFont } from './metrics.js';
import {
  layoutText, layoutRuns, LaidLine, LaidSegment, FontDriver, winAnsiDriver,
  type SoftWrapPolicy,
  type LayoutRun, type RunSlice, type TextLayoutRun, type WidowLookahead, isAtomicRun,
  weaveByBeforeRun, lastTabIndex,
} from './layout.js';
import { resolveTabStops, leaderGlyph, leaderFill, type TabStop, type TabLayout } from './tabstops.js';
import { EmbeddedFont } from './embeddedfont.js';
import { emitLine } from './otemit.js';
import { validateFeatures, type ShapedRun, type ShapeOpts } from './shape.js';
import { shapeBlockText, shapeOptionsFor, textDriver, type TextShapeOptions } from './textshape.js';
import { ClusterFontDriver } from './clusterfont.js';
import { encodePdfText } from './metadata.js';
import { resolveHyphenation, hyphenator, type HyphenationOptions, type Hyphenator } from './hyphenate.js';
import { enc, serializeString } from './serialize.js';
import type { StructElement } from './struct.js';
import { buildImageXObject, drawBuiltImage, type BuiltImage } from './imageembed.js';
import { allocContentMcid, appendContentKid, reserveContentMcid, retargetMcid } from './structwrite.js';
import {
  num, freshKey, ensureOwnResources, ensureOwnSubdict, registerExtGState, appendContent,
  prependContent, wrapMarkedContent, wrapArtifact,
} from './pagecontent.js';
import {
  resolveDecor, decorRects, vmetricsFor, hasZeroLineStrut, isTextRunList, runLineMetrics, runOffsetX, runSoftWrap,
  type DecorationOptions, type MeasuredTextRun, type ResolvedDecor, type LineBox, type TextRun, type OffsetTextRun,
  type WrappingTextRun,
} from './textdecor.js';
import { placeRunLinks, hasRunLinkArea, isDeferredLink, type RunLinkBox, type RunLink, type LinkedRun, type RunLinkGroup } from './runlink.js';
import { coverageOf, drawsNothing, type Undrawable } from './textcoverage.js';
import type { FlowPageArea } from './flowelement.js';
import { transformedTextPages, type LinkPageClip } from './csstransformpaint.js';
import { paintCssPageSlice } from './csspaintorder.js';
import type { Rect } from './text.js';
import { getStd14Sfnt } from './std14fonts.js';
import { glyphInkBounds } from './sfnt.js';

/** The 12 Latin Standard-14 fonts authoring supports (WinAnsi-encodable).
 *  Symbol/ZapfDingbats are excluded: their width tables exist but their
 *  text->byte encoders (built-in encodings, not WinAnsi) do not. */
export const AUTHORING_FONTS: readonly StdFont[] = [
  'Helvetica', 'Helvetica-Bold', 'Helvetica-Oblique', 'Helvetica-BoldOblique',
  'Times-Roman', 'Times-Bold', 'Times-Italic', 'Times-BoldItalic',
  'Courier', 'Courier-Bold', 'Courier-Oblique', 'Courier-BoldOblique',
];

/** A font for the text-authoring API: one of the 12 Latin Standard-14 faces (by
 *  name) or an embedded font handle from {@link Document.AddFont}. */
export type AuthoringFont = StdFont | EmbeddedFont;

/** Resolve an authoring `font` option to its measuring/encoding driver. */
export function driverFor(font: AuthoringFont): FontDriver {
  return font instanceof EmbeddedFont ? font.driver() : winAnsiDriver(font);
}

/** Options for stamping text onto a page. */
export interface StampOptions extends DecorationOptions {
  /** Nonempty string or safe integer for `Page.GetContentStamps`.
   *  Reuse an ID to move, hide, show or remove matching placements together. */
  stampId?: string | number;
  /** Standard-14 base font (one of the 12 Latin faces) or an embedded font
   *  handle from {@link Document.AddFont}. Default 'Helvetica'. */
  font?: AuthoringFont;
  /** Try the primary face first, then these alternatives for a complete
   *  cluster. An empty list requires primary coverage. Any list makes a
   *  missing cluster an UnsupportedFeatureError, including in overflow text.
   *  Keep a base and its marks together in the same styled run. */
  fallbackFonts?: readonly AuthoringFont[];
  /** Font size in points. Default 12. */
  fontSize?: number;
  /** Fill color as three explicit RGB components in 0..1. Default
   *  [0, 0, 0]. Sparse arrays can produce invalid PDF operands (bmwd). */
  color?: [number, number, number];
  /** Rotation in degrees, counter-clockwise about (x, y). Default 0. */
  rotate?: number;
  /** Fill opacity in 0..1. Default 1 (no /ExtGState emitted). With lower
   *  opacity, reusing an existing graphics state can also apply its blend
   *  mode. Check the stamp color against the page artwork. */
  opacity?: number;
  /** Which point of the baseline (x, y) anchors. Default 'left'. */
  align?: 'left' | 'center' | 'right';
  /** When set, wrap this text in a marked-content sequence and attach it to the
   *  given structure element (emits `/<type> << /MCID n >> BDC … EMC`). */
  tag?: StructElement;
  /** @internal Mark this stamp as an /Artifact: content that belongs to no
   *  structure element (`/Artifact BMC … EMC`). Mutually exclusive with `tag`. */
  artifact?: boolean;
  /** Enable/disable complex-text shaping for this call, overriding the font's
   *  default. Ignored for Standard-14 fonts. */
  shape?: boolean;
  /** Base direction for shaping. Default 'auto' uses the first strong
   *  character. Each bidi run retains its own resolved direction.
   *  Use `align` separately to anchor the right edge of an RTL line. */
  dir?: 'auto' | 'ltr' | 'rtl';
  /** OpenType script tag override (default: auto per script itemization). */
  script?: string;
  /** OpenType language-system tag, including any padding spaces (e.g.
   *  `'ARA '`). The built-in shaper falls back to the default language system. */
  language?: string;
  /** Four printable ASCII characters per OpenType tag, for example
   *  `{ onum: true, liga: false }`. Enable shaping on an embedded font
   *  and pass the same map to MeasureText. A rich span inherits block
   *  features by tag. Set a tag to false to turn it off for that span.
   *  The built-in shaper ignores unavailable features. Request `curs: true`
   *  for cursive anchor positioning in fonts that provide it. Run direction
   *  controls spacing.
   *  The lookup's RIGHT_TO_LEFT flag selects the vertical attachment parent. */
  features?: ShapeOpts['features'];
  /** Draw this stamp beneath existing page content instead of on top of it.
   *  Default false. On a page with nothing to sink beneath this is a plain draw. */
  behind?: boolean;
  /** Report undrawable characters at most once per draw call. A shaped
   *  span reports only total loss. Measurement skips this callback.
   *  Supplying fallbackFonts switches to strict coverage and bypasses it. */
  onUndrawable?: (u: Undrawable) => void;
}

/** True when `font` is an embedded handle AND shaping is effectively on. */
function effectiveShape(font: AuthoringFont, callShape: boolean | undefined): font is EmbeddedFont {
  return font instanceof EmbeddedFont && (callShape ?? font.shape);
}

/** Fire `onUndrawable` for a DIRECT page-level draw, where the call IS the
 *  paint. Deliberately not called from measureTextBlock, wrapLines or
 *  flowTextBlock: the flow engine measures speculatively many times per
 *  element, and a flow block has already reported at BUILD time through its
 *  builder — firing here too would report every flowed paragraph twice.
 *  @internal */
export function reportUndrawable(
  content: string | TextRun[],
  // Structural rather than StampOptions: TextBlockOptions Omits `align` and
  // redeclares it with 'justify', so it is not assignable to StampOptions —
  // and this needs only the three fields named here from either.
  options: ShapeOpts & {
    font?: AuthoringFont;
    fallbackFonts?: readonly AuthoringFont[];
    shape?: boolean;
    hyphenate?: HyphenationOptions;
    onUndrawable?: (u: Undrawable) => void;
  },
  layout = false,
): void {
  if (options.fallbackFonts !== undefined || options.onUndrawable === undefined) return;
  const font = options.font ?? 'Helvetica';
  const u = coverageOf(content, font, effectiveShape(font, options.shape), options.shape, options,
    layout ? { softHyphens: options.hyphenate !== undefined } : undefined);
  if (u !== undefined) options.onUndrawable(u);
}

function shapeOptsFrom(o: ShapeOpts): ShapeOpts {
  return { dir: o.dir, script: o.script, language: o.language, features: o.features };
}

/** Rendered width of `text` in points for `font` (default Helvetica) at `fontSize`.
 *  Reflects shaping when `font` is an embedded handle with shaping effectively on. */
export function measureText(
  text: string, fontSize: number, font: AuthoringFont = 'Helvetica',
  shape?: boolean, dir?: StampOptions['dir'], script?: string, language?: string,
  features?: ShapeOpts['features'], fallbackFonts?: readonly AuthoringFont[],
): number {
  validateFeatures(features);
  if (fallbackFonts !== undefined)
    return clusterDriver(text, font, fallbackFonts, { shape, dir, script, language, features }).measure(text, fontSize);
  if (effectiveShape(font, shape)) return font.measureShaped(text, fontSize, { dir, script, language, features });
  return driverFor(font).measure(text, fontSize);
}

interface NormalizedOptions {
  font: AuthoringFont;
  fontSize: number;
  color: [number, number, number];
  rotate: number;
  opacity: number;
  align: 'left' | 'center' | 'right';
  behind: boolean;
  decor: ResolvedDecor | undefined;
}

export function validateFont(font: AuthoringFont): void {
  if (font instanceof EmbeddedFont) return;
  if (typeof font !== 'string' || !AUTHORING_FONTS.includes(font))
    throw new TypeError(
      `font must be one of the 12 Latin Standard-14 fonts or a Document.AddFont handle, got ${JSON.stringify(font)}`);
}

function clusterDriver(text: string, font: AuthoringFont, fallbacks: readonly AuthoringFont[],
  options: TextShapeOptions, run: TextShapeOptions = {}, softHyphens = false): ClusterFontDriver {
  if (!Array.isArray(fallbacks)) throw new TypeError('fallbackFonts must be an array of authoring fonts');
  const fonts = [font, ...fallbacks];
  for (const face of fonts) validateFont(face);
  return new ClusterFontDriver(text, fonts, run, options, softHyphens);
}

function normalizeOptions(o: StampOptions): NormalizedOptions {
  validateFeatures(o.features);
  const font = o.font ?? 'Helvetica';
  validateFont(font);
  const fontSize = o.fontSize ?? 12;
  if (!Number.isFinite(fontSize) || fontSize <= 0)
    throw new TypeError('fontSize must be a positive finite number');
  const rotate = o.rotate ?? 0;
  if (!Number.isFinite(rotate)) throw new TypeError('rotate must be a finite number');
  const opacity = o.opacity ?? 1;
  if (!Number.isFinite(opacity) || opacity < 0 || opacity > 1)
    throw new TypeError('opacity must be in 0..1');
  const color = o.color ?? [0, 0, 0];
  if (!Array.isArray(color) || color.length !== 3 ||
      !color.every((c) => Number.isFinite(c) && c >= 0 && c <= 1))
    throw new TypeError('color must be [r, g, b] with each component in 0..1');
  const align = o.align ?? 'left';
  if (align !== 'left' && align !== 'center' && align !== 'right')
    throw new TypeError("align must be 'left', 'center', or 'right'");
  const behind = o.behind ?? false;
  if (typeof behind !== 'boolean') throw new TypeError('behind must be a boolean');
  const decor = resolveDecor(o, color, fontSize, vmetricsFor(font));
  return { font, fontSize, color, rotate, opacity, align, behind, decor };
}

function isFontWinAnsi(doc: Document, d: PdfDict, font: StdFont): boolean {
  const bf = doc.resolve(d.get('BaseFont'));
  const en = doc.resolve(d.get('Encoding'));
  return isName(bf) && bf.name === font && isName(en) && en.name === 'WinAnsiEncoding';
}

/** Register (or reuse) `font` on the page; returns its resource key. */
function registerFont(doc: Document, page: Page, font: AuthoringFont): string {
  return registerFontIn(doc, ensureOwnSubdict(doc, ensureOwnResources(doc, page), 'Font'), font);
}

/** Register (or reuse) `font` in a `/Font` resource dict the caller owns —
 *  a page's or a Form XObject's (u3l5.2) — and return its key. Standard-14
 *  faces become a WinAnsi Type1 dict; an embedded handle reserves a Type0
 *  object (filled by the document's finalize pass at Save) shared across all
 *  its draws. One owner of "reuse the key when this font is already there". */
export function registerFontIn(doc: Document, fonts: PdfDict, font: AuthoringFont): string {
  if (font instanceof EmbeddedFont) {
    if (font.objNum === undefined) font.objNum = doc.allocObject(new Map<string, PdfObject>()).num;
    for (const [k, v] of fonts) if (isRef(v) && v.num === font.objNum) return k;
    const key = freshKey(fonts, 'F');
    fonts.set(key, ref(font.objNum));
    return key;
  }

  for (const [k, v] of fonts) {
    const d = doc.resolve(v);
    if (isDict(d) && isFontWinAnsi(doc, d, font)) return k;
  }
  const fontDict: PdfDict = new Map<string, PdfObject>([
    ['Type', name('Font')],
    ['Subtype', name('Type1')],
    ['BaseFont', name(font)],
    ['Encoding', name('WinAnsiEncoding')],
  ]);
  const key = freshKey(fonts, 'F');
  fonts.set(key, doc.allocObject(fontDict));
  return key;
}

/** Register `font`'s VERTICAL Type0 dict (`/Identity-V` over the descendant
 *  its horizontal one uses) in a /Font dict, returning its key. The codes are
 *  the horizontal dict's -- two-byte glyph ids -- so `encode` serves both. */
export function registerVerticalFontIn(doc: Document, fonts: PdfDict, font: EmbeddedFont): string {
  if (font.verticalObjNum === undefined) font.verticalObjNum = doc.allocObject(new Map<string, PdfObject>()).num;
  for (const [k, v] of fonts) if (isRef(v) && v.num === font.verticalObjNum) return k;
  const key = freshKey(fonts, 'F');
  fonts.set(key, ref(font.verticalObjNum));
  return key;
}

function buildStampBody(
  bytes: Uint8Array, x: number, y: number, o: NormalizedOptions,
  fontKey: string, width: number, gsKey: string | undefined,
): Uint8Array {
  const f = o.align === 'center' ? 0.5 : o.align === 'right' ? 1 : 0;
  const theta = (o.rotate * Math.PI) / 180;
  const cos = Math.cos(theta), sin = Math.sin(theta);
  const tx = x - f * width * cos;
  const ty = y - f * width * sin;
  const [r, g, b] = o.color;
  const mat = `${num(cos)} ${num(sin)} ${num(-sin)} ${num(cos)} ${num(tx)} ${num(ty)}`;
  const dec = o.decor ? decorRects([{ x: 0, baseline: 0, width }], o.decor) : undefined;
  let s = 'q\n';
  if (gsKey) s += `/${gsKey} gs\n`;
  if (dec?.beneath) s += `q\n${mat} cm\n${dec.beneath}Q\n`;
  s += 'BT\n';
  s += `/${fontKey} ${num(o.fontSize)} Tf\n`;
  s += `${num(r)} ${num(g)} ${num(b)} rg\n`;
  s += `${mat} Tm\n`;
  s += `${serializeString(bytes)} Tj\n`;
  s += 'ET\n';
  if (dec?.above) s += `q\n${mat} cm\n${dec.above}Q\n`;
  s += 'Q';
  return enc(s);
}

/** Like {@link buildStampBody} but injects pre-built shaped show-ops (`inner`,
 *  the `TJ`/`Ts`/`Tj` body from {@link emitLine}) instead of a single `Tj`. */
function buildShapedStampBody(
  inner: string, x: number, y: number, o: NormalizedOptions,
  fontKey: string | undefined, width: number, gsKey: string | undefined,
): Uint8Array {
  const f = o.align === 'center' ? 0.5 : o.align === 'right' ? 1 : 0;
  const theta = (o.rotate * Math.PI) / 180;
  const cos = Math.cos(theta), sin = Math.sin(theta);
  const tx = x - f * width * cos;
  const ty = y - f * width * sin;
  const [r, g, b] = o.color;
  const mat = `${num(cos)} ${num(sin)} ${num(-sin)} ${num(cos)} ${num(tx)} ${num(ty)}`;
  const dec = o.decor ? decorRects([{ x: 0, baseline: 0, width }], o.decor) : undefined;
  let s = 'q\n';
  if (gsKey) s += `/${gsKey} gs\n`;
  if (dec?.beneath) s += `q\n${mat} cm\n${dec.beneath}Q\n`;
  s += 'BT\n';
  if (fontKey !== undefined) s += `/${fontKey} ${num(o.fontSize)} Tf\n`;
  s += `${num(r)} ${num(g)} ${num(b)} rg\n`;
  s += `${mat} Tm\n`;
  s += inner; // ends with a newline
  s += 'ET\n';
  if (dec?.above) s += `q\n${mat} cm\n${dec.above}Q\n`;
  s += 'Q';
  return enc(s);
}

/** @internal How a stamp body is spliced into /Contents. Defaults to
 *  appendContent (draw on top); decorate.ts passes prependContent for an
 *  underlay watermark. */
export type ContentSplice = (doc: Document, page: Page, body: Uint8Array) => void;

function emitClusterText(driver: ClusterFontDriver, text: string, size: number, rise: number,
  keyOf: (font: AuthoringFont) => string): string {
  let ops = '';
  for (const s of driver.spans(text)) {
    if (s.runs && s.font instanceof EmbeddedFont) {
      const font = s.font;
      const runs = font.recordShaped(s.text, s.runs);
      if (!runs.length) continue;
      ops += `/${keyOf(font)} ${num(size)} Tf\n`;
      ops += emitLine(runs, size, font.sfnt.unitsPerEm || 1000, gid => font.sfnt.advanceWidth(gid), rise);
    } else {
      const bytes = driverFor(s.font).encode(s.text);
      if (bytes.length) ops += `/${keyOf(s.font)} ${num(size)} Tf\n${serializeString(bytes)} Tj\n`;
    }
  }
  return ops && withActualText(text, ops);
}

function withActualText(text: string, ops: string): string {
  return `/Span << /ActualText ${serializeString(encodePdfText(text))} >> BDC\n${ops}EMC\n`;
}

/** A visually ordered line can contain multiple glyphs from one caller
 *  cluster. Its logical text belongs to the sequence once. */
function emitShapedText(font: EmbeddedFont, runs: ShapedRun[], text: string, size: number, rise = 0): string {
  const ops = emitLine(runs, size, font.sfnt.unitsPerEm || 1000, gid => font.sfnt.advanceWidth(gid), rise);
  return runs.some(r => r.handled !== undefined) ? withActualText(text, ops) : ops;
}

function emitShapedBlockText(font: EmbeddedFont, text: string, so: ShapeOpts, size: number, rise = 0): string {
  const runs = font.recordShaped(text, shapeBlockText(font, text, so));
  return emitShapedText(font, runs, text, size, rise);
}

/** Reject the one nonsensical marking combination up front: content is either
 *  some element's or no one's. Called before anything is drawn. */
function validateMarking(options: StampOptions | TextBlockOptions): void {
  if (options.artifact && options.tag)
    throw new TypeError('artifact and tag are mutually exclusive');
}

/** Apply the caller's marked-content choice to a built stamp body. */
function markContent(
  doc: Document, page: Page, options: StampOptions | TextBlockOptions, body: Uint8Array,
  mcid?: number,
): Uint8Array {
  if (options.artifact) return wrapArtifact(body);
  return options.tag
    ? wrapMarkedContent(options.tag.Type, mcid ?? allocContentMcid(doc, options.tag, page), body)
    : body;
}

/** Stamp `text` at (x, y) on `page`. Existing content is preserved. */
export function stampText(
  doc: Document, page: Page, text: string, x: number, y: number, options: StampOptions = {},
  splice?: ContentSplice,
): void {
  validateMarking(options);
  const o = normalizeOptions(options);
  reportUndrawable(text, options);
  // An explicit caller-supplied splice wins: decorate.ts's underlay watermark is
  // a structural choice by that caller, not something `behind` should override.
  const put = splice ?? stampWriter(options.stampId, 'text', o.behind, [x, y]);
  const paint = (body: Uint8Array) => {
    const mcid = options.tag ? allocContentMcid(doc, options.tag, page) : undefined;
    put(doc, page, markContent(doc, page, options, body, mcid), mcid);
  };
  if (options.fallbackFonts !== undefined) {
    const driver = clusterDriver(text, o.font, options.fallbackFonts, options);
    const width = driver.measure(text, o.fontSize);
    const ops = emitClusterText(driver, text, o.fontSize, 0, f => registerFont(doc, page, f));
    if (!ops) return;
    const gs = o.opacity < 1 ? registerExtGState(doc, page, o.opacity) : undefined;
    paint(buildShapedStampBody(ops, x, y, o, undefined, width, gs));
    return;
  }
  if (effectiveShape(o.font, options.shape)) {
    const font = o.font;
    const so = shapeOptsFrom(options);
    const runs = font.shapeRuns(text, so);
    if (runs.every((r) => r.glyphs.length === 0)) return; // empty / all-unshapable: no-op
    const fontKey = registerFont(doc, page, font);
    const gsKey = o.opacity < 1 ? registerExtGState(doc, page, o.opacity) : undefined;
    const scale = o.fontSize / (font.sfnt.unitsPerEm || 1000);
    let width = 0;
    for (const r of runs) for (const g of r.glyphs) width += g.xAdvance * scale;
    const inner = emitShapedText(font, runs, text, o.fontSize);
    const body = buildShapedStampBody(inner, x, y, o, fontKey, width, gsKey);
    paint(body);
    return;
  }
  const driver = driverFor(o.font);
  const bytes = driver.encode(text);
  if (bytes.length === 0) return; // empty or all-unencodable: no-op
  const fontKey = registerFont(doc, page, o.font);
  const gsKey = o.opacity < 1 ? registerExtGState(doc, page, o.opacity) : undefined;
  const width = driver.measure(text, o.fontSize);
  const body = buildStampBody(bytes, x, y, o, fontKey, width, gsKey);
  paint(body);
}

/** A box placed among a run block's runs — an image on a line of text.
 *
 *  At stamp.ts's level the image is already BUILT, because this module may
 *  allocate objects and layout.ts may not. flow.ts's FlowAtomic takes bytes
 *  and builds one of these. @internal */
export type BlockAtomic = {
  /** The run index this sits BEFORE; `runs.length` places it at the end. */
  beforeRun: number;
  width: number;
  height: number;
  align: 'baseline' | 'top' | 'bottom';
  softWrap?: SoftWrapPolicy;
} & (
  | { built: BuiltImage }
  | {
    atStart?: boolean;
    mark: (page: Page, x: number, top: number, lineLeft: number, lineBottom: number, pageArea?: FlowPageArea) => void;
  }
  | {
    baseline: number;
    paint(doc: Document, page: Page, rect: [number, number, number, number], parent?: StructElement): void;
  }
);

/**
 * A box among the runs as a CALLER states it: image BYTES rather than a built
 * XObject, so a pure mapper can produce one without importing any PDF object
 * module.
 *
 * `flow.ts` re-exports this as `FlowAtomic`, which is the name the authoring
 * API uses.
 */
export interface AtomicSpec {
  /** The run index this sits BEFORE; `runs.length` places it at the end. */
  beforeRun: number;
  data: Uint8Array;
  /** Drawn size in POINTS. Both > 0, or the atomic draws nothing. */
  width: number;
  height: number;
  /** Default 'baseline' — the box's bottom edge sits on the text baseline.
   *  'middle' is not offered: CSS defines it against half the x-height, which
   *  the AFM tables do not expose. */
  align?: 'baseline' | 'top' | 'bottom';
}

/**
 * Validate a caller's atomics and build them.
 *
 * **Invariant:** every atomic is checked BEFORE any XObject is allocated, so a
 * rejected call leaves the document byte-identical — the rule every authoring
 * entry point follows.
 *
 * ONE owner, here rather than in `flow.ts`, because THREE callers need it —
 * `paragraph`/`heading`, a list item, and a table cell — and `tableauthor.ts`
 * cannot reach `flow.ts`: `flow.ts` → `flowtable.ts` → `tableauthor.ts`, so
 * that edge would close a cycle. `stamp.ts` is the leaf all three already
 * reach, and it owns {@link BlockAtomic}, which is what this produces.
 */
export function resolveAtomics(list: AtomicSpec[] | undefined): BlockAtomic[] | undefined {
  if (list === undefined) return undefined;
  if (!Array.isArray(list)) throw new TypeError('atomics must be an array');
  for (let i = 0; i < list.length; i++) {
    const a = list[i];
    if (!Number.isInteger(a?.beforeRun) || a.beforeRun < 0)
      throw new TypeError(`atomic ${i}: beforeRun must be a non-negative integer`);
    if (!(a.data instanceof Uint8Array))
      throw new TypeError(`atomic ${i}: data must be a Uint8Array`);
    for (const k of ['width', 'height'] as const) {
      if (!Number.isFinite(a[k]) || a[k] < 0)
        throw new TypeError(`atomic ${i}: ${k} must be a non-negative finite number`);
    }
    if (a.align !== undefined && !['baseline', 'top', 'bottom'].includes(a.align))
      throw new TypeError(`atomic ${i}: align must be 'baseline', 'top' or 'bottom'`);
  }
  return list.map((a) => ({
    beforeRun: a.beforeRun,
    built: buildImageXObject(a.data),
    width: a.width,
    height: a.height,
    align: a.align ?? 'baseline',
  }));
}

/** Lay out a string or styled runs inside a rectangle. Block alignment and
 *  rotation apply to the lines together. The origin is the lower left. */
export interface TextBlockOptions extends Omit<StampOptions, 'align' | 'rotate' | 'stampId'> {
  /** @internal Plain-text import splits tokens without a line-break opportunity. */
  breakAnywhere?: boolean;
  /** Boxes to place among the runs — an image on a line of text. A PARALLEL
   *  channel rather than a field on TextRun, so textdecor.ts's model — read by
   *  mdruns.ts, tableauthor.ts, flowtable.ts and docmodel.ts — does not change
   *  and every existing caller is byte-identical by construction. Ignored for
   *  a string block. */
  atomics?: BlockAtomic[];
  /** Horizontal alignment, default 'left'. 'justify' spreads spare width
   *  over spaces after the last tab (all spaces on an untabbed line).
   *  Paragraph ends, the last line in the box and lines without eligible
   *  spaces stay left-aligned. An embedded face disables word spacing
   *  (`Tw`) for the whole block, so 'justify' falls back to 'left'. */
  align?: 'left' | 'center' | 'right' | 'justify';
  /** Finite degrees about the rectangle's lower-left corner, positive
   *  counter-clockwise. Default 0. The whole block turns after wrapping
   *  and alignment. The same text fits and the same remainder is returned
   *  at every angle. Leave space outside the original box for the result.
   *  Run link rectangles and inline boxes keep their unrotated positions. */
  rotate?: number;
  /** Vertical alignment of the laid block within the box. Default 'top'. */
  valign?: 'top' | 'center' | 'bottom';
  /** Positive baseline spacing in points for uniform text. Default
   *  1.2 * fontSize. Larger styled runs can increase the line height. */
  leading?: number;
  /** First-line shift in points for run lists. Negative values hang left
   *  of the box. Default 0. For a plain string use [{ text }] to request
   *  indentation explicitly. Flow wraps an indented string in a run. */
  firstLineIndent?: number;
  /** Break words across lines with a drawn hyphen (v9j3.2). Default: off —
   *  output is then byte-identical to before the option existed. */
  hyphenate?: HyphenationOptions;
  /** Tab stops (v9j3.1). Present, a tab advances to the next stop; `[]` means
   *  default stops only. Absent, a tab draws nothing and output is unchanged. */
  tabStops?: TabStop[];
  /** Points between implicit stops past the last explicit one. Default 36. */
  defaultTabInterval?: number;
  /** @internal Points the rect sits RIGHT of the tab origin — a Flow
   *  paragraph's left indent — so stops are measured from the column edge. */
  tabOrigin?: number;
  /** @internal CSS line counts for a fragmented grid paragraph. */
  lineKeep?: { orphans: number; widows: number; relax?: boolean; lookahead?: WeakMap<TextRun[], WidowLookahead> };
  /** @internal Keep a zero-height prefix with the first line that advances. */
  deferZeroHeightPrefix?: boolean;
  /** @internal Stop using the current float width when a line starts at this depth. */
  lineStartLimit?: number;
}

interface NormalizedBlockOptions {
  font: AuthoringFont;
  fontSize: number;
  color: [number, number, number];
  opacity: number;
  align: 'left' | 'center' | 'right' | 'justify';
  valign: 'top' | 'center' | 'bottom';
  leading: number;
  rotate: number;
  behind: boolean;
  decor: ResolvedDecor | undefined;
  /** The resolved hyphenator, or undefined when off (v9j3.2). */
  hyphen?: Hyphenator;
  /** Resolved tab stops, or undefined when off (v9j3.1). */
  tabs?: TabLayout;
}

/** Wrap an already-laid block body in a rotation about (`px`, `py`), or return
 *  it untouched at 0 degrees.
 *
 *  The body draws in page coordinates, and rotation about a point is affine, so
 *  one `cm` around the whole thing is the entire implementation — the line
 *  layout, alignment and decoration code below never learns about rotation. The
 *  0-degree short-circuit is what keeps output byte-identical for every caller
 *  that does not ask for it. */
function rotateBody(body: Uint8Array, deg: number, px: number, py: number): Uint8Array {
  if (deg === 0) return body;
  const theta = (deg * Math.PI) / 180;
  const cos = Math.cos(theta), sin = Math.sin(theta);
  // The rotation fixing (px, py): translate to the origin, turn, translate back.
  const tx = px - px * cos + py * sin;
  const ty = py - px * sin - py * cos;
  const mat = `${num(cos)} ${num(sin)} ${num(-sin)} ${num(cos)} ${num(tx)} ${num(ty)}`;
  // Splice bytes; never round-trip `body` through a string. It carries WinAnsi
  // text in its Tj operands, and both halves of a string round trip corrupt
  // bytes above 127: TextDecoder('latin1') is really windows-1252 (0x80-0x9F
  // decode to other code points), and `enc` is UTF-8 (re-encoding anything
  // above 127 emits two bytes). Either one inflates the body and breaks the
  // stream that contains it.
  const head = enc(`q\n${mat} cm\n`);
  const tail = enc('\nQ');
  const out = new Uint8Array(head.length + body.length + tail.length);
  out.set(head, 0);
  out.set(body, head.length);
  out.set(tail, head.length + body.length);
  return out;
}

function normalizeBlockOptions(o: TextBlockOptions, rich = false): NormalizedBlockOptions {
  validateFeatures(o.features);
  const font = o.font ?? 'Helvetica';
  validateFont(font);
  const fontSize = o.fontSize ?? 12;
  if (!Number.isFinite(fontSize) || fontSize <= 0)
    throw new TypeError('fontSize must be a positive finite number');
  const opacity = o.opacity ?? 1;
  if (!Number.isFinite(opacity) || opacity < 0 || opacity > 1)
    throw new TypeError('opacity must be in 0..1');
  const color = o.color ?? [0, 0, 0];
  if (!Array.isArray(color) || color.length !== 3 ||
      !color.every((c) => Number.isFinite(c) && c >= 0 && c <= 1))
    throw new TypeError('color must be [r, g, b] with each component in 0..1');
  let align = o.align ?? 'left';
  if (align !== 'left' && align !== 'center' && align !== 'right' && align !== 'justify')
    throw new TypeError("align must be 'left', 'center', 'right', or 'justify'");
  // Justification rides on the `Tw` operator, which only affects single-byte
  // code 32 — inert for 2-byte Identity-H text — so embedded fonts fall back to
  // left alignment.
  if (align === 'justify' && font instanceof EmbeddedFont) align = 'left';
  const valign = o.valign ?? 'top';
  if (valign !== 'top' && valign !== 'center' && valign !== 'bottom')
    throw new TypeError("valign must be 'top', 'center', or 'bottom'");
  const leading = o.leading ?? 1.2 * fontSize;
  if (!Number.isFinite(leading) || leading <= 0)
    throw new TypeError('leading must be a positive finite number');
  const behind = o.behind ?? false;
  if (typeof behind !== 'boolean') throw new TypeError('behind must be a boolean');
  const rotate = o.rotate ?? 0;
  if (typeof rotate !== 'number' || !Number.isFinite(rotate))
    throw new TypeError('rotate must be a finite number');
  // NaN here would make every line's width limit NaN and put each word on its
  // own line — a plausible wrong layout rather than an error.
  if (o.firstLineIndent !== undefined && (typeof o.firstLineIndent !== 'number' || !Number.isFinite(o.firstLineIndent)))
    throw new TypeError('firstLineIndent must be a finite number');
  const decor = resolveDecor(o, color, fontSize, vmetricsFor(font));
  // (v9j3.2) Validated here, before anything is drawn; undefined keeps every
  // layout call on its pre-hyphenation path.
  const hyphen = o.hyphenate === undefined ? undefined : hyphenator(resolveHyphenation(o.hyphenate));
  // (v9j3.1) Validated here, before anything is drawn; undefined keeps every
  // layout call on its tab-free path.
  let tabs: TabLayout | undefined;
  if (o.tabStops !== undefined) {
    if (!rich && (o.shape === true || effectiveShape(font, o.shape)))
      throw new TypeError('tabStops cannot be combined with shaping');
    const origin = o.tabOrigin ?? 0;
    if (typeof origin !== 'number' || !Number.isFinite(origin)) throw new TypeError('tabOrigin must be a finite number');
    tabs = { ...resolveTabStops(o.tabStops, o.defaultTabInterval), origin };
  }
  return { font, fontSize, color, opacity, align, valign, leading, rotate, behind, decor, hyphen, tabs };
}

/** One run with every inherited property filled in and its driver built. */
interface ResolvedRun {
  layout: LayoutRun;
  font: AuthoringFont;
  color: [number, number, number];
  decor: ResolvedDecor | undefined;
  /** The /URI this run links to, a deferred note link (v9j3.3.4), or undefined. */
  link: RunLink | undefined;
  /** Baseline shift in points (`TextRun.rise`), 0 when unset. */
  rise: number;
  offsetX?: number;
  /** Whether `decor` is the run's OWN (it follows `rise`) rather than the
   *  block's (it stays on the line's baseline). */
  ownDecor: boolean;
  /** Defined only for a shaped embedded span. */
  shaping?: ShapeOpts;
}

/** Resolve a run list against the block's options.
 *
 *  Validation runs over EVERY run before any byte is emitted, so a bad run late
 *  in the list leaves the document untouched — the rule every authoring entry
 *  point in this codebase follows.
 *
 *  A run inherits any property it does not state, so the common case (`{ text }`
 *  with one bold run among them) restates nothing. */
function resolveRuns(
  runs: TextRun[], o: NormalizedBlockOptions, options: TextBlockOptions, measureOnly = false,
): ResolvedRun[] {
  const out: ResolvedRun[] = [];
  for (let i = 0; i < runs.length; i++) {
    // Read as a LinkedRun: a note mark's link is a DeferredLink (mba3).
    const r: LinkedRun = runs[i];
    if (typeof r?.text !== 'string') throw new TypeError(`run ${i}: text must be a string`);
    const font = r.font ?? o.font;
    validateFont(font);
    const shaping = shapeOptionsFor(font, r, options);
    const driver = options.fallbackFonts === undefined ? textDriver(font, shaping, measureOnly, r.text, o.hyphen !== undefined)
      : clusterDriver(r.text, font, options.fallbackFonts, options, r, o.hyphen !== undefined);
    if (o.tabs !== undefined && (driver instanceof ClusterFontDriver ? driver.shaped : shaping !== undefined))
      throw new TypeError('tabStops cannot be combined with shaping');
    const fontSize = r.fontSize ?? o.fontSize;
    if (!Number.isFinite(fontSize) || fontSize <= 0)
      throw new TypeError(`run ${i}: fontSize must be a positive finite number`);
    const color = r.color ?? o.color;
    if (!Array.isArray(color) || color.length !== 3 ||
        !color.every((c) => Number.isFinite(c) && c >= 0 && c <= 1))
      throw new TypeError(`run ${i}: color must be [r, g, b] with each component in 0..1`);
    // Rejected before anything is emitted, like every other run property: a bad
    // link late in the list must leave the document byte-identical.
    if (r.link !== undefined && !isDeferredLink(r.link) && (typeof r.link !== 'string' || r.link === ''))
      throw new TypeError(`run ${i}: link must be a non-empty string`);
    // A note reference is lowered by Flow alone (flownotes.ts). Anywhere else
    // it would be drawn without its note — refuse rather than drop it.
    // `!== undefined`, not hasOwnProperty: `footnote: cond ? note : undefined`
    // is the everyday way to cite a note conditionally, and it cites nothing.
    if ((r as { footnote?: unknown }).footnote !== undefined
        || (r as { endnote?: unknown }).endnote !== undefined)
      throw new TypeError(`run ${i}: footnote/endnote runs are supported only inside a Flow`);
    const rise = r.rise ?? 0;
    if (typeof rise !== 'number' || !Number.isFinite(rise))
      throw new TypeError(`run ${i}: rise must be a finite number`);
    // A run that states no decoration of its own inherits the block's, which is
    // what keeps a block-level underline spanning the whole line.
    const own = r.underline !== undefined || r.strikethrough !== undefined
      || r.background !== undefined;
    const decor = own ? resolveDecor(r, color, fontSize, vmetricsFor(font)) : o.decor;
    out.push({
      layout: { text: r.text, driver, fontSize, lineMetrics: (r as MeasuredTextRun)[runLineMetrics],
        softWrap: (r as WrappingTextRun)[runSoftWrap] },
      font, color, decor, link: r.link, rise, ownDecor: own, shaping,
      offsetX: (r as OffsetTextRun)[runOffsetX],
    });
  }
  return out;
}

/** Justification rides on `Tw`, which moves only single-byte code 32 and is inert
 *  for 2-byte Identity-H text. One embedded run is enough to make the whole block
 *  fall back to left, exactly as one embedded font does for the string path. */
function justifiable(runs: ResolvedRun[]): boolean {
  return runs.every(r => !(r.font instanceof EmbeddedFont)
    && (isAtomicRun(r.layout) || !(r.layout.driver instanceof ClusterFontDriver) || !r.layout.driver.embedded));
}

/** Runs and atomics woven into ONE list, in document order, plus a map from
 *  woven index to the atomic that produced it.
 *
 *  Shared by flowTextBlock and measureTextBlock deliberately: they already
 *  share resolveRuns and layoutRuns, and a second weave is how a paragraph
 *  comes to measure one way and paint another — the failure the
 *  one-wrapping-engine rule exists to prevent.
 *
 *  With no atomics it returns `resolved` UNCHANGED, which is what keeps every
 *  existing caller's bytes identical. */
function weaveAtomics(
  resolved: ResolvedRun[], atomics: BlockAtomic[] | undefined, blockFont: AuthoringFont,
): { woven: ResolvedRun[]; atomicOf: Map<number, BlockAtomic> } {
  const atomicOf = new Map<number, BlockAtomic>();
  // The interleaving ORDER is layout.ts's, shared with tableauthor.ts's cell
  // measurement so the two cannot drift. What is local here is the SHAPE of
  // the woven element and the woven-index map the painter reads.
  const woven = weaveByBeforeRun(resolved, atomics?.filter((a) => !('mark' in a)), (a, i): ResolvedRun => {
    atomicOf.set(i, a);
    return {
      layout: { softWrap: a.softWrap, atomic: { width: a.width, height: a.height, align: a.align,
        ...('paint' in a ? { baseline: a.baseline } : {}) } },
      // An atomic has no font, colour, decoration or link of its own. These
      // are inert and exist only so the array stays homogeneous; the painter
      // returns before reading any of them.
      font: resolved[0]?.font ?? blockFont,
      color: [0, 0, 0],
      decor: undefined,
      link: undefined,
      rise: 0,
      ownDecor: false,
    };
  });
  return { woven, atomicOf };
}

type InlineMark = Extract<BlockAtomic, { mark: unknown }>;

/** Place zero-size source marks between laid runs. They never enter layoutRuns,
 * so their source boundary adds neither a break opportunity nor a line band. */
function placeInlineMarks(
  page: Page, atomics: BlockAtomic[], content: TextRun[], atomicOf: Map<number, BlockAtomic>,
  lines: LaidLine[], boxes: SegmentBox[], remainder: RunSlice[], x: number, top: number,
  rest: { runs: TextRun[]; atomics: BlockAtomic[] }, pageArea?: FlowPageArea,
): void {
  // Two marks at the same run index can sit on opposite sides of a box.
  // Locate each in woven order without introducing a layout run for it.
  const firstAt = new Uint32Array(content.length + 1);
  const marks: { marker: InlineMark; offset: number }[] = [];
  for (const a of atomics) {
    if ('mark' in a) marks.push({ marker: a, offset: firstAt[a.beforeRun] });
    else firstAt[a.beforeRun]++;
  }
  let count = 0;
  for (let i = 0; i < firstAt.length; i++) {
    const boxesAtRun = firstAt[i];
    firstAt[i] = i + count;
    count += boxesAtRun;
  }
  const firstRest = remainder[0]?.run ?? content.length + atomicOf.size;
  const nextSource = firstAt.findIndex(at => at > firstRest);
  const firstRestSource = nextSource === -1 ? content.length : nextSource - 1;
  type Edge = { x: number; top: number; bottom: number };
  const left: Array<Edge | undefined> = [];
  const right: Array<Edge | undefined> = [];
  let boxIndex = 0;
  let bandTop = top;
  for (const line of lines) {
    const bottom = bandTop - line.height;
    for (const segment of line.segments) {
      const box = boxes[boxIndex++];
      const index = segment.run;
      right[index] ??= { x: box.flowX, top: bandTop, bottom };
      left[index] = { x: box.flowX + box.width, top: bandTop, bottom };
    }
    bandTop = bottom;
  }
  const wovenLength = content.length + atomicOf.size;
  for (let i = 1; i < wovenLength; i++) left[i] ??= left[i - 1];
  for (let i = wovenLength - 2; i >= 0; i--) right[i] ??= right[i + 1];
  const restMarks: { atomic: BlockAtomic; at: number }[] = [];
  for (const { marker, offset } of marks) {
    const index = firstAt[marker.beforeRun] + offset;
    if (remainder.length > 0 && (index > firstRest
      || (index === firstRest && (lines.length === 0 || (marker.atStart && right[index] === undefined))))) {
      const beforeRun = marker.beforeRun - firstRestSource;
      restMarks.push({ atomic: { ...marker, beforeRun }, at: index });
      continue;
    }
    const preceding = left[index - 1];
    const following = right[index];
    const afterBreak = offset === 0 && content[marker.beforeRun - 1]?.text.endsWith('\n') && preceding !== undefined;
    const edge = marker.atStart || afterBreak
      ? following ?? (offset > 0 ? preceding : preceding && { x, top: preceding.bottom, bottom: preceding.bottom })
      : preceding ?? following;
    marker.mark(page, edge?.x ?? x, edge?.top ?? top, x, preceding && !afterBreak ? edge?.bottom ?? top : edge?.top ?? top, pageArea);
  }
  if (restMarks.length > 0) {
    const restBoxes = remainder.filter(s => atomicOf.has(s.run))
      .map((s, i) => ({ atomic: rest.atomics[i], at: s.run }));
    rest.atomics = [...restMarks, ...restBoxes].sort((a, b) => a.at - b.at).map(a => a.atomic);
  }
}

/** Is every run either an atomic or fully unencodable? An atomic draws without
 *  a glyph, so a block that is nothing but boxes must still reach the painter. */
function nothingDrawable(runs: ResolvedRun[]): boolean {
  return runs.every((r) => !isAtomicRun(r.layout) && drawsNothing(r.layout.text, r.layout.driver));
}

/** Rebuild the remainder's runs AND its atomics, with each atomic's
 *  `beforeRun` re-based onto the new list.
 *  Adjacent slices from the same run merge, so a remainder re-flows into the same
 *  number of runs it started with rather than one per line. */
function sliceContent(
  slices: RunSlice[], source: TextRun[], atomicOf: Map<number, BlockAtomic>,
  woven: ResolvedRun[],
): { runs: TextRun[]; atomics: BlockAtomic[] } {
  // `source` is indexed by the ORIGINAL run list and `slices` by the woven
  // one, so a woven index has to be taken back to a source index.
  const sourceIndex: number[] = [];
  let n = 0;
  for (let i = 0; i < woven.length; i++) sourceIndex.push(atomicOf.has(i) ? -1 : n++);

  const runs: TextRun[] = [];
  const atomics: BlockAtomic[] = [];
  let lastRun = -1;
  for (const s of slices) {
    const a = atomicOf.get(s.run);
    if (a !== undefined) {
      // Re-based onto the REBUILT list: it sits before whatever run comes
      // next there. Carrying the original index forward lands the image in
      // the wrong place, or off the end where it vanishes.
      atomics.push({ ...a, beforeRun: runs.length });
      lastRun = -1;                       // an atomic breaks the merge run
      continue;
    }
    if (s.run === lastRun) { runs[runs.length - 1].text += s.text; continue; }
    runs.push({ ...source[sourceIndex[s.run]], text: s.text });
    lastRun = s.run;
  }
  return { runs, atomics };
}

/** Share count-only widow probes between measurement, painting, and the raw
 *  run lists they hand to the next grid fragment. */
function layoutBlockRuns(
  source: TextRun[], resolved: ResolvedRun[], width: number, height: number,
  o: NormalizedBlockOptions, options: TextBlockOptions,
) {
  const cache = Number.isFinite(height) ? options.lineKeep?.lookahead : undefined;
  let lookahead = cache?.get(source);
  if (cache !== undefined && lookahead === undefined) {
    lookahead = { offset: 0, shared: {} };
    cache.set(source, lookahead);
  }
  return layoutRuns(resolved.map(r => r.layout), width, height, o.leading, o.fontSize, options.firstLineIndent ?? 0,
    o.hyphen, o.tabs, options.breakAnywhere, undefined, options.lineKeep, lookahead, options);
}

function validateRect(rect: [number, number, number, number], allowZeroHeight = false): void {
  if (!Array.isArray(rect) || rect.length !== 4 || !rect.every((n) => Number.isFinite(n)))
    throw new TypeError('rect must be [x, y, w, h] of finite numbers');
  if (rect[2] <= 0 || rect[3] < 0 || (rect[3] === 0 && !allowZeroHeight))
    throw new TypeError('rect width and height must be positive');
}

/** Horizontal offset that aligns a line of `lineWidth` within a `boxWidth`. */
function alignOffset(align: NormalizedBlockOptions['align'], boxWidth: number, lineWidth: number): number {
  if (align === 'center') return (boxWidth - lineWidth) / 2;
  if (align === 'right') return boxWidth - lineWidth;
  return 0; // left, and justify (slack goes into Tw), both start at the left edge
}

/** A line's x within its box: its first-line indent (`m2fp.5`), then alignment
 *  within what the indent leaves. For every line with no indent this is exactly
 *  `alignOffset`, which is every line of every caller that states none. */
function lineX(align: NormalizedBlockOptions['align'], boxWidth: number, line: LaidLine): number {
  const ind = line.indent ?? 0;
  return ind + alignOffset(align, boxWidth - ind, line.width);
}

/** The width a line aligns and justifies to: the box less its first-line indent. */
function lineBoxWidth(boxWidth: number, line: LaidLine): number {
  return boxWidth - (line.indent ?? 0);
}

/** Word spacing (the `Tw` operator value) that justifies `line` to `boxWidth` by
 *  spreading its slack across the inter-word gaps. Returns 0 — i.e. no
 *  justification, left fallback — for non-'justify' alignment, hard-break/final
 *  lines (the last-line rule), single-word lines (no gap), or non-positive
 *  slack. `Tw` is in unscaled text-space units, added to each space directly. */
function justifySpacing(
  align: NormalizedBlockOptions['align'], boxWidth: number, line: LaidLine,
): number {
  if (align !== 'justify' || line.hardBreak) return 0;
  // (v9j3.1) With a tab on the line, only the spaces after the LAST tab
  // stretch; the columns stay where the stops put them.
  const t = lastTabIndex(line);
  let gaps = 0;
  if (t < 0) { for (const ch of line.text) if (ch === ' ') gaps++; }
  else for (const s of line.segments.slice(t + 1)) for (const ch of s.text) if (ch === ' ') gaps++;
  if (gaps === 0) return 0;
  const slack = boxWidth - line.width;
  return slack > 0 ? slack / gaps : 0;
}

/** The decoration boxes for a laid block, in absolute user space (the block path
 *  has no rotation, so no `cm` is needed). A justified line is drawn to the full
 *  box width — `Tw` spreads its slack — so its decoration must span `w`, not the
 *  narrower measured `line.width`. */
function blockLineBoxes(
  lines: LaidLine[], x: number, w: number, baselines: number[], o: NormalizedBlockOptions,
): LineBox[] {
  return lines.map((line, i) => {
    const tw = justifySpacing(o.align, lineBoxWidth(w, line), line);
    return {
      x: x + lineX(o.align, w, line),
      baseline: baselines[i],
      width: tw > 0 ? lineBoxWidth(w, line) : line.width,
    };
  });
}

/** Per-line shaped block body: mirrors {@link buildBlockBody} but shapes each
 *  wrapped line (recording gids + /ToUnicode) and injects {@link emitLine} ops.
 *  `Tw` justification is not emitted (embedded fonts fall back to left). */
function buildShapedBlockBody(
  font: EmbeddedFont, lines: LaidLine[], x: number, y: number, w: number, h: number,
  o: NormalizedBlockOptions, fontKey: string, gsKey: string | undefined, so: ShapeOpts,
): Uint8Array {
  const baselines = lineBaselines(lines, blockTopOf(y, h, lines, o));
  const [r, g, b] = o.color;
  const dec = o.decor
    ? decorRects(blockLineBoxes(lines, x, w, baselines, o), o.decor)
    : undefined;
  let s = 'q\n';
  if (gsKey) s += `/${gsKey} gs\n`;
  if (dec?.beneath) s += dec.beneath;
  s += 'BT\n';
  s += `/${fontKey} ${num(o.fontSize)} Tf\n`;
  s += `${num(r)} ${num(g)} ${num(b)} rg\n`;
  let prevOffset = 0;
  for (let i = 0; i < lines.length; i++) {
    const offset = alignOffset(o.align, w, lines[i].width);
    if (i === 0) s += `${num(x + offset)} ${num(baselines[0])} Td\n`;
    else s += `${num(offset - prevOffset)} ${num(baselines[i] - baselines[i - 1])} Td\n`;
    prevOffset = offset;
    s += emitShapedBlockText(font, lines[i].text, so, o.fontSize);
  }
  s += 'ET\n';
  if (dec?.above) s += dec.above;
  s += 'Q';
  return enc(s);
}

/** One laid segment's box, in the frame `buildRunBlockBody` draws in. */
interface SegmentBox {
  flowX: number;
  run: number; x: number; baseline: number; width: number;
  /** Points of trailing space included in `width`.
   *
   *  The separator between two words belongs to the run that PAINTS it, which
   *  is the preceding one — so a linked run followed by more text paints a
   *  space after its last glyph. A link rect trims this; decoration does not,
   *  because it is shipped typography fenced by rich-runs-identity and because
   *  a clickable 3-6pt of blank space is felt where an underline's is not. */
  trailing: number;
  /** The run's baseline shift (`TextRun.rise`); 0 for an atomic. `baseline`
   *  stays the LINE's, so a block-level decoration keeps spanning the line. */
  rise: number;
  /** The box is a tab's gap (v9j3.1): it draws no glyph, so it takes no link
   *  MCID and no link rect of its own. */
  tab?: true;
}

/** Per-segment boxes for a laid run block.
 *
 *  ONE walk feeds both run decoration and link rects: both ask exactly "where
 *  did this segment land", and a second copy is how a justified line's
 *  underline and its link rect come to disagree.
 *
 *  A segment's DRAWN width is not `seg.width`. Under `justify` the emitter sets
 *  `Tw`, which widens every space in the segment, so reading the same
 *  `justifySpacing` the emitter reads is what keeps the boxes on the glyphs —
 *  and the drift accumulates, so the last run on a line is worst hit. Note the
 *  final line of a block is a `hardBreak` and never justified, so only a run on
 *  a MIDDLE line can show the difference. */
function segmentBoxes(
  lines: LaidLine[], x: number, w: number, baselines: number[],
  o: NormalizedBlockOptions, runs: ResolvedRun[],
): SegmentBox[] {
  const out: SegmentBox[] = [];
  lines.forEach((line, i) => {
    const lineTw = justifySpacing(o.align, lineBoxWidth(w, line), line);
    const baseline = baselines[i];
    let dx = x + lineX(o.align, w, line);
    // (v9j3.1) Tw is in force only after the line's last tab, which is exactly
    // what the emitter sets.
    const twFrom = lastTabIndex(line) + 1;
    line.segments.forEach((seg, si) => {
      const tw = si >= twFrom ? lineTw : 0;
      let spaces = 0;
      if (tw > 0) for (const ch of seg.text) if (ch === ' ') spaces++;
      const width = seg.width + tw * spaces;
      // U+0020 only — NOT \s, which in JavaScript also matches U+00A0, the
      // character a code block substitutes for every space so its indentation
      // survives `layoutRuns` collapsing runs of spaces. That is a glyph the
      // author asked for, not a separator. It also matches what justifySpacing
      // counts, which is `ch === ' '` exactly.
      const tail = seg.text.slice(seg.text.replace(/ +$/, '').length);
      const r = runs[seg.run];
      // `width` already includes the Tw those spaces gained, so the nominal
      // advance alone under-trims a justified line. An atomic has no text, so
      // no trailing space to trim.
      const trailing = tail === '' || isAtomicRun(r.layout) ? 0
        : r.layout.driver.measure(tail, r.layout.fontSize) + tw * tail.length;
      out.push({ run: seg.run, flowX: dx, x: dx + (r.offsetX ?? 0), baseline, width, trailing,
        rise: isAtomicRun(r.layout) ? 0 : r.rise, ...(seg.tab !== undefined ? { tab: true as const } : {}) });
      dx += width;
    });
  });
  return out;
}

/** The decoration boxes for a laid block when runs carry their own decoration.
 *  Each distinct ResolvedDecor gets its own box list, so a run-level underline
 *  spans exactly that run and a block-level one still spans the line.
 *
 *  The single-decor fast path is NOT routed through here: an unstyled block must
 *  emit the same bytes it always did, and `blockLineBoxes` is what produced them. */
function runDecorOps(
  boxes: SegmentBox[], runs: ResolvedRun[],
): { beneath: string; above: string } {
  const buckets = new Map<ResolvedDecor, LineBox[]>();
  for (const b of boxes) {
    const d = runs[b.run].decor;
    if (d === undefined) continue;
    const list = buckets.get(d) ?? [];
    // A run's OWN decoration follows its rise; the block's stays on the line.
    list.push({ x: b.x, baseline: b.baseline + (runs[b.run].ownDecor ? b.rise : 0), width: b.width });
    buckets.set(d, list);
  }
  let beneath = '';
  let above = '';
  for (const [d, list] of buckets) {
    const ops = decorRects(list, d);
    beneath += ops.beneath;
    above += ops.above;
  }
  return { beneath, above };
}

/** The first line's baseline for a block of `lineCount` lines in [y, y+h].
 *  Shared by the emitter and the link-box builder so the ink and the annotation
 *  cannot disagree about where line 0 sits. */
function linesHeight(lines: LaidLine[]): number {
  let n = 0;
  for (const l of lines) n += l.height;
  return n;
}

/** The top edge of the laid block within [y, y+h], after vertical alignment.
 *  The block's height is the sum of its line bands, not `lines * leading`. */
function blockTopOf(
  y: number, h: number, lines: LaidLine[], o: NormalizedBlockOptions,
): number {
  const blockHeight = linesHeight(lines);
  const valignOffset = o.valign === 'center' ? (h - blockHeight) / 2
    : o.valign === 'bottom' ? h - blockHeight : 0;
  return y + h - valignOffset;
}

/** Each line's baseline, top-down. A line occupies a band of its own height and
 *  sits `maxFontSize` below that band's top.
 *
 *  This reduces exactly to `blockTop - fontSize - i * leading` when every line
 *  is at the block size, which is the byte-identity argument — and `num()`
 *  rounds to 1e-6, so accumulating the bands prints the same as a constant
 *  step. Using `maxFontSize` rather than the block's `fontSize` is also what
 *  keeps an oversized run on line 0 inside the box. */
function lineBaselines(lines: LaidLine[], blockTop: number): number[] {
  const out: number[] = [];
  let bandTop = blockTop;
  for (const l of lines) {
    out.push(bandTop - l.maxFontSize);
    bandTop -= l.height;
  }
  return out;
}

/** The clickable boxes for a laid run block: one per (linked run, line).
 *
 *  The vertical extent is the run's own text-tight box — `vmetricsFor` scaled by
 *  the RUN's fontSize, not the block's — which is exactly the rect the
 *  `background` decoration paints. One geometry rule, so a link's clickable area
 *  and its underline cannot drift apart. */
function runLinkBox(b: SegmentBox, r: ResolvedRun): RunLinkBox | undefined {
  // An atomic carries no link of its own, and a tab gap draws no glyph.
  if (r.link === undefined || isAtomicRun(r.layout) || b.tab) return;
  const vm = vmetricsFor(r.font);
  const size = r.layout.fontSize;
  return {
    target: r.link,
    rect: [
      b.x,
      b.baseline + b.rise + vm.descent * size,
      b.x + b.width - b.trailing,
      b.baseline + b.rise + vm.ascent * size,
    ],
  };
}

/** A page slice follows the occupied part of a line, including its clickable area. */
function linePaintExtent(
  line: LaidLine, boxes: SegmentBox[], runs: ResolvedRun[], top: number, project: (rect: Rect) => [number, number],
): [number, number] {
  let bottom = Infinity, highest = -Infinity;
  const include = (rect: Rect): void => {
    if (rect[3] <= rect[1]) return;
    const [low, high] = project(rect);
    if (high <= low) return;
    bottom = Math.min(bottom, low);
    highest = Math.max(highest, high);
  };
  for (const [i, { text }] of line.segments.entries()) {
    const box = boxes[i];
    const run = runs[box.run];
    const layout = run.layout;
    const left = box.x, right = left + box.width;
    if (isAtomicRun(layout)) {
      include([left, top - line.height, right, top]);
      continue;
    }
    if (box.tab || text.length === 0) continue;
    const font = run.font instanceof EmbeddedFont ? run.font.sfnt : getStd14Sfnt(run.font);
    const y = box.baseline + box.rise;
    if (font?.outlines === 'glyf' && run.shaping === undefined && !layout.driver.contextual) {
      const ink = glyphInkBounds(font, text);
      const scale = layout.fontSize / font.unitsPerEm;
      include([left, y + ink.bottom * scale, right, y + ink.top * scale]);
    } else {
      include([left, top - line.height, right, top]);
    }
    const link = runLinkBox(box, run);
    if (link !== undefined) include(link.rect);
    const decoration = run.decor;
    if (decoration === undefined) continue;
    const base = run.ownDecor ? y : box.baseline;
    const bg = decoration.background;
    if (bg !== undefined) include([left - bg.padding, base + bg.bottom - bg.padding,
      right + bg.padding, base + bg.top + bg.padding]);
    for (const rule of [decoration.underline, decoration.strikethrough]) {
      if (rule !== undefined) include([left, base + rule.offset - rule.thickness / 2,
        right, base + rule.offset + rule.thickness / 2]);
    }
  }
  return [bottom, highest];
}

/** The laid segment at flat index `i` across all lines, with the line it is
 *  on — `boxes[i]`'s segment.
 *
 *  Both lists come from the same nested walk, which is what makes the index
 *  shared; a second walk is how a box and its segment come to disagree about
 *  where a picture goes. */
function segAt(
  lines: LaidLine[], i: number,
): { seg: LaidSegment; line: LaidLine } | undefined {
  let n = i;
  for (const line of lines) {
    if (n < line.segments.length) return { seg: line.segments[n], line };
    n -= line.segments.length;
  }
  return undefined;
}

/** (v9j3.1) Leader ink for every tab segment that asks for one: glyphs through
 *  `leaderFill`, the count TOC uses, or for 'line' the run's underline geometry
 *  across the gap. A body of its own, so a tagged block can mark it
 *  `/Artifact` outside its structure sequence. */
function leaderBody(
  lines: LaidLine[], boxes: SegmentBox[], runs: ResolvedRun[], fontKeys: string[],
  keyOf: (font: AuthoringFont) => string,
): string {
  let s = '';
  let i = 0;
  for (const line of lines) {
    for (const seg of line.segments) {
      const b = boxes[i++];
      if (seg.tab === undefined || seg.tab.leader === 'none' || b.width <= 0) continue;
      const r = runs[seg.run];
      const tl = r.layout as TextLayoutRun;
      const clear = 0.25 * tl.fontSize;
      if (seg.tab.leader === 'line') {
        const d = resolveDecor({ underline: true }, r.color, tl.fontSize, vmetricsFor(r.font));
        if (d === undefined || b.width <= 2 * clear) continue;
        const ops = decorRects([{ x: b.x + clear, baseline: b.baseline, width: b.width - 2 * clear }], d);
        s += ops.beneath + ops.above;
        continue;
      }
      const glyph = leaderGlyph(seg.tab.leader)!;
      if (tl.driver.probe(glyph) === 0) continue;            // the face cannot draw it: no leader
      const fill = leaderFill(b.x, b.x + b.width, tl.driver.measure(glyph, tl.fontSize), clear);
      if (fill.count === 0) continue;
      const [cr, cg, cb] = r.color;
      s += `BT\n/${fontKeys[seg.run]} ${num(tl.fontSize)} Tf\n${num(cr)} ${num(cg)} ${num(cb)} rg\n`;
      s += `${num(fill.x)} ${num(b.baseline)} Td\n`;
      // Each leader cell repeats the same measured glyph. A contextual
      // substitution across cells would also change their spacing.
      s += tl.driver instanceof ClusterFontDriver ? emitClusterText(tl.driver, glyph, tl.fontSize, 0, keyOf).repeat(fill.count)
        : `${serializeString(tl.driver.encode(glyph.repeat(fill.count)))} Tj\n`;
      s += 'ET\n';
    }
  }
  return s;
}

/** Per-run block body: one text object, a `Tf` when the font or size changes and
 *  an `rg` when the colour changes, then one `Tj` per segment. No per-segment
 *  `Td` — `Tj` advances the pen by the string's own width. */
function buildRunBlockBody(
  lines: LaidLine[], runs: ResolvedRun[], fontKeys: string[],
  x: number, y: number, w: number, h: number,
  o: NormalizedBlockOptions, gsKey: string | undefined,
  boxes: SegmentBox[], mcids: (number | undefined)[],
  keyOf: (font: AuthoringFont) => string,
): Uint8Array {
  // Recomputed rather than threaded from the caller: `boxes` already carries
  // the same baselines, but reading them back out of the segment list would
  // break on a line with no segments.
  const baselines = lineBaselines(lines, blockTopOf(y, h, lines, o));
  const dec = runDecorOps(boxes, runs);
  let s = 'q\n';
  if (gsKey) s += `/${gsKey} gs\n`;
  if (dec.beneath) s += dec.beneath;
  s += 'BT\n';

  let curFont = '';
  let curSize = -1;
  let curColor = '';
  let prevOffset = 0;
  let prevTw = 0; // Tw defaults to 0 in a fresh text object.
  // Ts likewise: emitted only when a run's rise differs, so a block with no
  // raised run writes exactly the bytes it always did.
  let curRise = 0;
  // Walks `boxes`/`mcids` in step with the segments: all three are built by
  // the same nested iteration, so index i of one names index i of the others.
  let segIdx = 0;
  // An absolute text matrix per segment preserves the unshifted layout pen
  // after translating one inline run. Ordinary blocks retain their Td/Tj path.
  const positioned = runs.some((run) => run.offsetX);
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const tw = justifySpacing(o.align, lineBoxWidth(w, line), line);
    // (v9j3.1) On a line with a tab, Tw stays 0 until after its LAST tab —
    // segmentBoxes applies it from the same place.
    const lastTab = lastTabIndex(line);
    const lineStartTw = lastTab >= 0 ? 0 : tw;
    if (lineStartTw !== prevTw) { s += `${num(lineStartTw)} Tw\n`; prevTw = lineStartTw; }
    let segOnLine = 0;
    const offset = lineX(o.align, w, line);
    if (!positioned) {
      if (i === 0) s += `${num(x + offset)} ${num(baselines[0])} Td\n`;
      else s += `${num(offset - prevOffset)} ${num(baselines[i] - baselines[i - 1])} Td\n`;
    }
    prevOffset = offset;
    for (const seg of line.segments) {
      const r = runs[seg.run];
      const key = fontKeys[seg.run];
      // A nested marked-content sequence inside BT/ET is legal (32000-1 14.6),
      // and assigns glyphs to the inline elements that own them.
      const segIndex = segIdx++;
      const box = boxes[segIndex];
      const mcid = mcids[segIndex];
      const here = segOnLine++;
      if (seg.tab !== undefined) {
        // (v9j3.1) A tab draws nothing and moves the pen by its resolved
        // advance — the atomic mechanism, in the tab's own run font so the
        // kern scales by a size that is really in force.
        const tl = r.layout as TextLayoutRun;
        if (key !== curFont || tl.fontSize !== curSize) {
          s += `/${key} ${num(tl.fontSize)} Tf\n`;
          curFont = key;
          curSize = tl.fontSize;
        }
        if (seg.width > 0) s += `[ ${num(-(seg.width * 1000) / curSize)} ] TJ\n`;
        if (here === lastTab && tw !== prevTw) { s += `${num(tw)} Tw\n`; prevTw = tw; }
        continue;
      }
      // Bound to a local so the type guard narrows it for the rest of the
      // loop body — a guard on `seg.atomic` would not, since it says nothing
      // about `r.layout`.
      const layout = r.layout;
      if (isAtomicRun(layout)) {
        // No Tj, so the pen would not advance and the following text would
        // overprint the image — buildRunBlockBody emits no per-segment Td, by
        // design ("Tj advances the pen by the string's own width"). A TJ with
        // a single negative number kerns by `n/1000 * fontSize`, so the
        // advance is exact at whatever size is in force. A leading atomic
        // selects the block size before advancing the text position.
        if (curSize <= 0) {
          s += `/${key} ${num(o.fontSize)} Tf\n`;
          curFont = key;
          curSize = o.fontSize;
        }
        s += `[ ${num(-(seg.width * 1000) / curSize)} ] TJ\n`;
        continue;
      }
      if (positioned) s += `1 0 0 1 ${num(box.x)} ${num(box.baseline)} Tm\n`;
      if (mcid !== undefined && mcids[segIndex - 1] !== mcid) s += `/Span <</MCID ${mcid}>> BDC\n`;
      if (!(layout.driver instanceof ClusterFontDriver) && (key !== curFont || layout.fontSize !== curSize)) {
        s += `/${key} ${num(layout.fontSize)} Tf\n`;
        curFont = key;
        curSize = layout.fontSize;
      }
      const col = `${num(r.color[0])} ${num(r.color[1])} ${num(r.color[2])} rg`;
      if (col !== curColor) { s += `${col}\n`; curColor = col; }
      if (r.rise !== curRise) { s += `${num(r.rise)} Ts\n`; curRise = r.rise; }
      if (layout.driver instanceof ClusterFontDriver) {
        s += emitClusterText(layout.driver, seg.text, layout.fontSize, r.rise, keyOf);
        curFont = '';
        curSize = layout.fontSize;
      } else if (r.shaping !== undefined && r.font instanceof EmbeddedFont) {
        const font = r.font;
        s += emitShapedBlockText(font, seg.text, r.shaping, layout.fontSize, r.rise);
      } else s += `${serializeString(seg.bytes)} Tj\n`;
      if (mcid !== undefined && mcids[segIndex + 1] !== mcid) s += 'EMC\n';
    }
  }
  if (curRise !== 0) s += '0 Ts\n';
  s += 'ET\n';
  if (dec.above) s += dec.above;
  s += 'Q';
  return enc(s);
}

function buildBlockBody(
  lines: LaidLine[], x: number, y: number, w: number, h: number,
  o: NormalizedBlockOptions, fontKey: string, gsKey: string | undefined,
  clip = false,
): Uint8Array {
  const baselines = lineBaselines(lines, blockTopOf(y, h, lines, o));

  const [r, g, b] = o.color;
  const dec = o.decor
    ? decorRects(blockLineBoxes(lines, x, w, baselines, o), o.decor)
    : undefined;
  let s = 'q\n';
  if (clip) s += `${[x, y, w, h].map(num).join(' ')} re W n\n`;
  if (gsKey) s += `/${gsKey} gs\n`;
  if (dec?.beneath) s += dec.beneath;
  s += 'BT\n';
  s += `/${fontKey} ${num(o.fontSize)} Tf\n`;
  s += `${num(r)} ${num(g)} ${num(b)} rg\n`;

  let prevOffset = 0;
  let prevTw = 0; // Tw defaults to 0 in a fresh text object.
  for (let i = 0; i < lines.length; i++) {
    const tw = justifySpacing(o.align, w, lines[i]);
    if (tw !== prevTw) {
      s += `${num(tw)} Tw\n`;
      prevTw = tw;
    }
    const offset = alignOffset(o.align, w, lines[i].width);
    if (i === 0) {
      s += `${num(x + offset)} ${num(baselines[0])} Td\n`;
    } else {
      s += `${num(offset - prevOffset)} ${num(baselines[i] - baselines[i - 1])} Td\n`;
    }
    prevOffset = offset;
    s += `${serializeString(lines[i].bytes)} Tj\n`;
  }
  s += 'ET\n';
  if (dec?.above) s += dec.above;
  s += 'Q';
  return enc(s);
}

/** Paint plain worksheet text in an authoritative cell rectangle. A line
 * taller or wider than the cell still draws its visible portion. */
export function stampFixedCellText(
  doc: Document, page: Page, text: string, [x, y, w, h]: [number, number, number, number],
  options: TextBlockOptions, wrap: boolean,
): void {
  const o = normalizeBlockOptions(options);
  const driver = driverFor(o.font);
  if (drawsNothing(text, driver)) return;
  const { lines } = layoutText(text, driver, o.fontSize, wrap ? w : Infinity,
    Math.max(h, o.leading), o.leading);
  if (lines.length) appendContent(doc, page, buildBlockBody(lines, x, y, w, h, o,
    registerFont(doc, page, o.font), undefined, true));
}

/** Flow `text` into the rectangle [x, y, w, h] on `page`, wrapping to the box
 *  width and fitting complete lines to its height. Returns the `remainder` (`null`
 *  when everything fit or nothing was drawable) and `usedHeight`, the vertical
 *  space consumed by the drawn line bands. The run path also reports the
 *  first baseline's depth below the laid-out text's top when a line fits.
 *  Existing content is preserved. */
export function flowTextBlock(
  doc: Document, page: Page, text: string,
  rect: [number, number, number, number], options?: TextBlockOptions, pageArea?: FlowPageArea,
): { remainder: string | null; usedHeight: number };
export function flowTextBlock(
  doc: Document, page: Page, runs: TextRun[],
  rect: [number, number, number, number], options?: TextBlockOptions, pageArea?: FlowPageArea,
): { remainder: TextRun[] | null; remainderAtomics?: BlockAtomic[]; usedHeight: number; firstBaseline?: number };
export function flowTextBlock(
  doc: Document, page: Page, content: string | TextRun[],
  rect: [number, number, number, number], options: TextBlockOptions = {}, pageArea?: FlowPageArea,
): { remainder: string | TextRun[] | null; remainderAtomics?: BlockAtomic[]; usedHeight: number; firstBaseline?: number } {
  validateMarking(options);
  validateRect(rect, isTextRunList(content) && hasZeroLineStrut(content));
  const o = normalizeBlockOptions(options, isTextRunList(content));
  const put = o.behind ? prependContent : appendContent;
  const [x, y, w, h] = rect;

  // (v9j3.1) Only the run path paints tab segments: a string with tab stops
  // becomes one run, and its remainder goes back to a string.
  if ((o.tabs !== undefined || options.fallbackFonts !== undefined) && !isTextRunList(content)) {
    const r = flowTextBlock(doc, page, [{ text: content }], rect, { ...options, atomics: undefined });
    return { remainder: r.remainder === null ? null : r.remainder.map((t) => t.text).join(''), usedHeight: r.usedHeight };
  }

  if (isTextRunList(content)) {
    const { woven: resolved, atomicOf } = weaveAtomics(resolveRuns(content, o, options), options.atomics, o.font);
    const marks = options.atomics?.filter((a): a is InlineMark => 'mark' in a) ?? [];
    if (nothingDrawable(resolved)) {
      for (const a of marks) a.mark(page, x, y + h, x, y + h, pageArea);
      return { remainder: null, usedHeight: 0 };
    }
    // Justification falls back to left when any run is embedded; `ro` is a local
    // copy so the block's own options are not mutated.
    const ro: NormalizedBlockOptions =
      o.align === 'justify' && !justifiable(resolved) ? { ...o, align: 'left' } : o;
    const { lines, remainder, lookahead } = layoutBlockRuns(content, resolved, w, h, ro, options);
    const blockTop = blockTopOf(y, h, lines, ro);
    const baselines = lineBaselines(lines, blockTop);
    const boxes = segmentBoxes(lines, x, w, baselines, ro, resolved);
    const paintLines = (
      page: Page, lines: LaidLine[], boxes: SegmentBox[], y: number, h: number, clipLink?: LinkPageClip, primary = true,
      linkGroups?: (RunLinkGroup | undefined)[],
    ): void => {
      const ink = primary || options.tag === undefined ? options : { ...options, tag: undefined, artifact: true };
      const fontKeys = resolved.map((r) => registerFont(doc, page, r.font));
      const gsKey = ro.opacity < 1 ? registerExtGState(doc, page, ro.opacity) : undefined;
      // An artifacted block declares itself decorative, so its glyphs get no
      // MCID of any kind; an untagged one allocates nothing and emits no BDC,
      // leaving its bytes exactly what they were before links existed.
      const tag = ink.artifact ? undefined : ink.tag;
      const linkParent = primary || options.artifact ? tag : options.tag;
      // The block's own MCID first, so a dump reads in drawing order: the /P is
      // 0 and the links that follow are 1, 2, … MCIDs are identifiers rather
      // than an ordering, but a reversed one reads like a bug.
      const blockMcid = tag !== undefined ? allocContentMcid(doc, tag, page) : undefined;
      // The text stream is painted before the CSS boxes. Give its contiguous
      // text spans their own MCIDs so /K can interleave them with those boxes.
      const orderedTag = tag !== undefined && boxes.some((b) => {
        const atomic = atomicOf.get(b.run);
        return atomic !== undefined && 'paint' in atomic;
      }) ? tag : undefined;
      const linkBoxes = boxes.map((b, i) => {
        const link = runLinkBox(b, resolved[b.run]);
        if (link === undefined) return undefined;
        if (clipLink !== undefined) {
          const geometry = clipLink(link.rect);
          if (geometry === undefined) return undefined;
          link.rect = geometry.rect;
          link.quadPoints = geometry.quadPoints;
        }
        if (linkGroups?.[i] !== undefined) link.group = linkGroups[i];
        return (clipLink === undefined && orderedTag === undefined) || hasRunLinkArea(link) ? link : undefined;
      });
      let textMcid: number | undefined;
      const segmentMcids = boxes.map((b, i) => {
        // Atomics and tab gaps have no glyphs in the surrounding text stream.
        if (b.tab || atomicOf.has(b.run)) {
          textMcid = undefined;
          return undefined;
        }
        if (tag === undefined) return undefined;
        const link = linkBoxes[i];
        if (link !== undefined) {
          textMcid = undefined;
          link.mcid = reserveContentMcid(doc, tag, page);
          return link.mcid;
        }
        if (orderedTag !== undefined) textMcid ??= reserveContentMcid(doc, orderedTag, page);
        return textMcid;
      });
      const bodyBytes = buildRunBlockBody(
        lines, resolved, fontKeys, x, y, w, h, ro, gsKey, boxes, segmentMcids, f => registerFont(doc, page, f));
      put(doc, page,
        markContent(doc, page, ink, rotateBody(bodyBytes, ro.rotate, x, y), blockMcid));
      if (lines.some((l) => lastTabIndex(l) >= 0)) {
        const lead = leaderBody(lines, boxes, resolved, fontKeys, f => registerFont(doc, page, f));
        if (lead !== '') {
          const body = rotateBody(enc(`q\n${lead}Q`), ro.rotate, x, y);
          // Decoration, not content: artifacted whenever the block is tagged
          // or artifacted itself, and a body of its own so it never sits inside
          // the block's marked-content sequence (v9j3.1).
          put(doc, page, options.tag !== undefined || options.artifact ? wrapArtifact(body) : body);
        }
      }
      // After the ink, so the annotation lands on content that exists.
      // measureTextBlock, the dry run, never reaches here — which is what keeps
      // measurement free of side effects.
      if (orderedTag === undefined) placeRunLinks(doc, page, linkBoxes.filter(link => link !== undefined), linkParent);
      const pendingLinks: RunLinkBox[] = [];
      const flushLinks = (): void => {
        if (pendingLinks.length === 0) return;
        placeRunLinks(doc, page, pendingLinks, orderedTag);
        pendingLinks.length = 0;
      };
      // Inline boxes paint outside the surrounding BT…ET. Image boxes use
      // the normal image writer, while a CSS box can paint text and links.
      boxes.forEach((b, i) => {
        if (orderedTag !== undefined) {
          const link = linkBoxes[i];
          if (link !== undefined) pendingLinks.push(link);
          else {
            const mcid = segmentMcids[i];
            if (mcid !== undefined && mcid !== segmentMcids[i - 1]) {
              flushLinks();
              const span = orderedTag.Append('Span');
              retargetMcid(doc, span, page, mcid);
              appendContentKid(doc, span.Dict, mcid, doc.pageRef(page.Number));
            }
          }
        }
        const a = atomicOf.get(b.run);
        if (a === undefined) return;
        const at = segAt(lines, i);
        if (at === undefined || at.seg.atomic === undefined) return;
        // A CSS box can have descent below the line baseline. Images use
        // their bottom edge as the baseline and may have been scaled in layout.
        const drawn = at.seg.atomic;
        const bandTop = b.baseline + at.line.maxFontSize;
        const y = drawn.align === 'baseline' ? b.baseline - (drawn.height - (drawn.baseline ?? drawn.height))
          : drawn.align === 'top' ? bandTop - drawn.height
            : bandTop - at.line.height;
        const rect: [number, number, number, number] = [b.x, y, drawn.width, drawn.height];
        if ('paint' in a) {
          flushLinks();
          // A CSS inline box can own widgets and destinations. Place it once.
          if (primary) a.paint(doc, page, rect, tag?.Append('Span'));
        }
        else if ('built' in a && drawn.width > 0 && drawn.height > 0)
          drawBuiltImage(doc, page, a.built, rect, { artifact: ink.artifact });
      });
      flushLinks();
    };
    if (lines.length > 0) {
      const slice = transformedTextPages(page, pageArea, (source, target, paint) =>
        paintCssPageSlice(source, target, paint, pageArea?.clipText));
      if (slice === undefined) paintLines(page, lines, boxes, y, h);
      else {
        let segment = 0;
        const ink = lines.map((line, i) => {
          const first = segment;
          segment += line.segments.length;
          const lineBoxes = boxes.slice(first, segment);
          const top = baselines[i] + line.maxFontSize;
          const bottom = top - line.height;
          const [low, high] = linePaintExtent(line, lineBoxes, resolved, top, slice.verticalExtent);
          const target = high > low ? slice.wholePage(low, high) : slice.source;
          return { first, top, bottom, low, high, target };
        });
        if (ink.some(({ target }) => target !== slice.source)) {
          let previous: RunLink | undefined;
          let group: RunLinkGroup | undefined;
          const groups = options.tag === undefined ? undefined : boxes.map((box) => {
            const target = resolved[box.run].link;
            if (target === undefined || box.tab) return undefined;
            if (target !== previous) group = {};
            previous = target;
            return group;
          });
          for (let i = 0; i < ink.length;) {
            const { first, top, target } = ink[i];
            let { low, high } = ink[i];
            let end = i + 1;
            // A whole-page stretch retains one text block. Only lines cut by
            // a page edge require the per-line drawing path.
            while (target !== undefined && ink[end]?.target === target) {
              low = Math.min(low, ink[end].low);
              high = Math.max(high, ink[end].high);
              end++;
            }
            const last = ink[end]?.first ?? boxes.length;
            const bottom = ink[end - 1].bottom;
            const part = lines.slice(i, end);
            const lineBoxes = boxes.slice(first, last);
            const linkGroups = groups?.slice(first, last);
            if (target === slice.source) paintLines(page, part, lineBoxes, bottom, top - bottom, undefined, true, linkGroups);
            else slice.paint(low, high, (dest, clipLink, primary) =>
              paintLines(dest, part, lineBoxes, bottom, top - bottom, clipLink, primary, linkGroups));
            i = end;
          }
        } else {
          paintLines(page, lines, boxes, y, h);
        }
      }
    }
    const rest = sliceContent(remainder, content, atomicOf, resolved);
    if (lookahead !== undefined) options.lineKeep?.lookahead?.set(rest.runs, lookahead);
    if (marks.length > 0 && options.atomics !== undefined)
      placeInlineMarks(page, options.atomics, content, atomicOf, lines, boxes, remainder, x, blockTop, rest, pageArea);
    return {
      remainder: remainder.length === 0 ? null : rest.runs,
      remainderAtomics: rest.atomics.length === 0 ? undefined : rest.atomics,
      usedHeight: linesHeight(lines),
      firstBaseline: lines[0]?.maxFontSize,
    };
  }

  const text = content;
  if (effectiveShape(o.font, options.shape)) {
    const font = o.font;
    const so = shapeOptsFrom(options);
    const driver = textDriver(font, so, false, text, o.hyphen !== undefined);
    if (drawsNothing(text, driver)) return { remainder: null, usedHeight: 0 };
    const { lines, remainder } = layoutText(text, driver, o.fontSize, w, h, o.leading, o.hyphen, options.breakAnywhere);
    if (lines.length > 0) {
      const fontKey = registerFont(doc, page, font);
      const gsKey = o.opacity < 1 ? registerExtGState(doc, page, o.opacity) : undefined;
      const body = buildShapedBlockBody(font, lines, x, y, w, h, o, fontKey, gsKey, so);
      put(doc, page, markContent(doc, page, options, rotateBody(body, o.rotate, x, y)));
    }
    return { remainder: remainder === '' ? null : remainder, usedHeight: linesHeight(lines) };
  }
  const driver = driverFor(o.font);
  if (drawsNothing(text, driver)) return { remainder: null, usedHeight: 0 };
  const { lines, remainder } = layoutText(text, driver, o.fontSize, w, h, o.leading, o.hyphen, options.breakAnywhere);
  if (lines.length > 0) {
    const fontKey = registerFont(doc, page, o.font);
    const gsKey = o.opacity < 1 ? registerExtGState(doc, page, o.opacity) : undefined;
    const body = buildBlockBody(lines, x, y, w, h, o, fontKey, gsKey);
    put(doc, page, markContent(doc, page, options, rotateBody(body, o.rotate, x, y)));
  }
  return { remainder: remainder === '' ? null : remainder, usedHeight: linesHeight(lines) };
}

/** Non-destructive twin of {@link flowTextBlock}: run the identical layout for
 *  `text` in a `width` x `availHeight` box and report `usedHeight`
 *  (`linesDrawn * leading`, 0 when nothing fits) and the unconsumed `remainder`
 *  (`null` when everything fit or nothing was drawable), WITHOUT drawing. Because
 *  it calls the same `layoutText` with the same options, its result equals what a
 *  subsequent `flowTextBlock` draw of the same text/box would produce. */
export function measureTextBlock(
  text: string, width: number, availHeight: number, options?: TextBlockOptions,
): { usedHeight: number; remainder: string | null };
export function measureTextBlock(
  runs: TextRun[], width: number, availHeight: number, options?: TextBlockOptions,
): { usedHeight: number; remainder: TextRun[] | null; remainderAtomics?: BlockAtomic[]; hasZeroHeightContent?: true };
export function measureTextBlock(
  content: string | TextRun[], width: number, availHeight: number, options: TextBlockOptions = {},
): { usedHeight: number; remainder: string | TextRun[] | null; remainderAtomics?: BlockAtomic[]; hasZeroHeightContent?: true } {
  return measureBlock(content, width, availHeight, options, false);
}

/** Unfragmented baselines from the same layout that paints the paragraph. */
export function textBlockBaselines(content: string | TextRun[], width: number, options: TextBlockOptions) {
  return measureBlock(content, width, Infinity, options, true).baselines;
}

/** @internal The natural height of a plain single-line run block. */
export function singleTextLineHeight(
  content: TextRun[], width: number, fragmentHeight: number, options: TextBlockOptions,
): number | undefined {
  const measured = measureBlock(content, width, fragmentHeight, { ...options, lineKeep: undefined }, true);
  return measured.lineCount === 1 && measured.remainder === null ? measured.usedHeight : undefined;
}

function measureBlock(
  content: string | TextRun[], width: number, availHeight: number, options: TextBlockOptions, baselines: boolean,
): {
  usedHeight: number; remainder: string | TextRun[] | null; remainderAtomics?: BlockAtomic[];
  baselines?: readonly [first: number, last: number];
  lineCount?: number;
  hasZeroHeightContent?: true;
} {
  const offsets = (lines: LaidLine[], height: number) => {
    const last = lines.at(-1);
    return baselines && last !== undefined
      ? [lines[0].maxFontSize, height - last.height + last.maxFontSize] as const : undefined;
  };
  const o = normalizeBlockOptions(options, isTextRunList(content));
  // (v9j3.1) The same redirect flowTextBlock makes: tabs live on the run path.
  if ((o.tabs !== undefined || options.fallbackFonts !== undefined) && !isTextRunList(content)) {
    const r = measureBlock([{ text: content }], width, availHeight, { ...options, atomics: undefined }, baselines);
    const remainder = Array.isArray(r.remainder) ? r.remainder.map((t) => t.text).join('') : r.remainder;
    return { usedHeight: r.usedHeight, remainder, ...(baselines ? { baselines: r.baselines } : {}) };
  }
  if (isTextRunList(content)) {
    const { woven: resolved, atomicOf } = weaveAtomics(resolveRuns(content, o, options, true), options.atomics, o.font);
    if (nothingDrawable(resolved)) return { usedHeight: 0, remainder: null };
    const { lines, remainder, lookahead } = layoutBlockRuns(content, resolved, width, availHeight, o, options);
    const rest = sliceContent(remainder, content, atomicOf, resolved);
    if (lookahead !== undefined) options.lineKeep?.lookahead?.set(rest.runs, lookahead);
    const usedHeight = linesHeight(lines);
    return {
      usedHeight,
      remainder: remainder.length === 0 ? null : rest.runs,
      remainderAtomics: rest.atomics.length === 0 ? undefined : rest.atomics,
      ...(usedHeight === 0 && lines.length > 0 ? { hasZeroHeightContent: true } : {}),
      ...(baselines ? { baselines: offsets(lines, usedHeight), lineCount: lines.length } : {}),
    };
  }
  let driver: FontDriver;
  if (effectiveShape(o.font, options.shape)) driver = textDriver(o.font, shapeOptsFrom(options), true, content, o.hyphen !== undefined);
  else driver = textDriver(o.font, undefined, true);
  if (drawsNothing(content, driver)) return { usedHeight: 0, remainder: null };
  const { lines, remainder } = layoutText(content, driver, o.fontSize, width, availHeight, o.leading, o.hyphen, options.breakAnywhere);
  const usedHeight = linesHeight(lines);
  return { usedHeight, remainder: remainder === '' ? null : remainder,
    ...(baselines ? { baselines: offsets(lines, usedHeight) } : {}) };
}

/** @internal Greedy-wrap `text` to `width` with no height limit, reporting each
 *  line's measured width. Shares `layoutText` — and its shaped-driver selection —
 *  with {@link flowTextBlock}, so lines drawn afterwards through {@link stampText}
 *  break identically. The width is what a caller needs to know where a line ends
 *  (toc.ts starts a dot leader there), which neither stampTextBlock nor
 *  measureTextBlock reports.
 *  Its drivers encode nothing, keeping speculative measurement free of glyph
 *  recording whether shaping is enabled or disabled. */
export function wrapLines(
  text: string, width: number, options: TextBlockOptions = {},
): { text: string; width: number }[] {
  if (!Number.isFinite(width) || width <= 0)
    throw new TypeError('width must be a positive finite number');
  const o = normalizeBlockOptions(options);
  if (options.fallbackFonts !== undefined) {
    const runs = resolveRuns([{ text }], o, options, true);
    if (nothingDrawable(runs)) return [];
    return layoutRuns(runs.map(r => r.layout), width, Infinity, o.leading, o.fontSize,
      options.firstLineIndent ?? 0, o.hyphen, o.tabs, options.breakAnywhere).lines.map(l => ({ text: l.text, width: l.width }));
  }
  let driver: FontDriver;
  if (effectiveShape(o.font, options.shape)) driver = textDriver(o.font, shapeOptsFrom(options), true, text, o.hyphen !== undefined);
  else driver = textDriver(o.font, undefined, true);
  if (drawsNothing(text, driver)) return [];
  const { lines } = o.tabs === undefined
    ? layoutText(text, driver, o.fontSize, width, Infinity, o.leading, o.hyphen, options.breakAnywhere)
    : layoutRuns([{ text, driver, fontSize: o.fontSize }], width, Infinity, o.leading, o.fontSize, 0, o.hyphen, o.tabs, options.breakAnywhere);
  return lines.map((l) => ({ text: l.text, width: l.width }));
}

/** Flow text or styled runs into [x, y, w, h] on the page. Wide words can
 *  split at Unicode break opportunities. Return the unplaced text or runs,
 *  which can omit leading spaces even if the height admits no line (nm8h).
 *  Return `null` when nothing remains. Existing content is preserved. */
export function stampTextBlock(
  doc: Document, page: Page, text: string,
  rect: [number, number, number, number], options?: TextBlockOptions,
): string | null;
export function stampTextBlock(
  doc: Document, page: Page, runs: TextRun[],
  rect: [number, number, number, number], options?: TextBlockOptions,
): TextRun[] | null;
export function stampTextBlock(
  doc: Document, page: Page, content: string | TextRun[],
  rect: [number, number, number, number], options: TextBlockOptions = {},
): string | TextRun[] | null {
  reportUndrawable(content, options, true);
  // The two arms are identical on purpose: TypeScript resolves an overloaded
  // call by picking one signature, and a `string | TextRun[]` argument matches
  // neither. Narrowing first is what lets each arm pick its own. The same
  // two-armed shape appears in page.ts and flow.ts for the same reason — it is
  // not a copy-paste slip.
  return isTextRunList(content)
    ? flowTextBlock(doc, page, content, rect, options).remainder
    : flowTextBlock(doc, page, content, rect, options).remainder;
}
