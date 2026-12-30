import type { OperationControlOptions } from './checkpoint.js';
import { runOperation, runOperationAsync, type OperationContext, type OperationSteps } from './operation.js';
import { resolveHyphenation, type HyphenationOptions } from './hyphenate.js';
import { resolveTabStops, type TabStop } from './tabstops.js';
import type { Document } from './document.js';
import type { Page } from './page.js';
import type { StructElement } from './struct.js';
import { FloatingBox } from './floatbox.js';
import {
  flowTextBlock, stampText, measureText, measureTextBlock, singleTextLineHeight, resolveAtomics, textBlockBaselines,
  type TextBlockOptions, type StampOptions, type AuthoringFont, type BlockAtomic,
  type AtomicSpec,
} from './stamp.js';
import { EmbeddedFont } from './embeddedfont.js';
import { coverageOf, type Undrawable } from './textcoverage.js';
import {
  validateDecoration, validateBackground, resolveDecor, decorRects, vmetricsFor, isTextRunList,
  type Decoration, type Background, type TextRun,
} from './textdecor.js';
import { buildImageXObject, drawBuiltImage, type BuiltImage } from './imageembed.js';
import { num, appendContent, wrapMarkedContent, withPaginationArtifacts } from './pagecontent.js';
import { allocContentMcid, registerStructIds } from './structwrite.js';
import { enc } from './serialize.js';
import type { PdfRef } from './types.js';
import { PageFormat } from './pageformat.js';
import {
  clearTo, insetsAt, nextBoundary, pruneFloats, resolveFloatTop, resolveInnerClearance,
  type ActiveFloat,
} from './floatstack.js';
import {
  forcedPageBreak, htmlLeadingFloatPlacement, htmlPageBreakMargins, htmlStartMargins, insetScale, isForcedPageBreak, leadingFloatPageBreak,
  nonNegative, normalizeClear, normalizeSpacing, pageOverlay,
  wrapPlacementRemainder, type Compromise,
  type FlowClear, type FlowElement, type FloatContent, type MeasureContext, type MeasureResult,
  type FlowPageArea, type PlaceContext, type PlaceResult, type HeadingSlot,
} from './flowelement.js';
import {
  lowerNotes, rebaseForMarks, NoteLinks, refsIn, keptRefs, normalizeNoteOptions, settleBudget, NoteNumberer, NoteColumn,
  takenIds, nextNoteId, tagNote, noteRestart, isNoteRestart, formatMark,
  type FlowTextRun, type NoteRef, type MarkFormat, type FlowNoteOptions, type FlowEndnoteOptions, type ResolvedNoteOptions,
} from './flownotes.js';
import { UnsupportedFeatureError } from './errors.js';

import {
  rule, codeBlock, quote, indented,
  type FlowRuleOptions, type FlowCodeOptions, type FlowQuoteOptions,
} from './flowblock.js';
import { table, type FlowTableOptions } from './flowtable.js';
import type { TableBuilder } from './tableauthor.js';
import { markdownElementsSteps, type MarkdownFlowOptions, type MarkdownResult } from './mdflow.js';
import { htmlElementsSteps, type HtmlFlowOptions, type HtmlFlowResult } from './htmlflow.js';
import { docxElementsSteps, type DocxFlowOptions, type DocxFlowResult, type DocxSkipped, type OpenedDocxSource } from './wmlimport.js';
import type { HtmlDocument } from './htmldom.js';
import type { MdDocument } from './mdast.js';

export type {
  FlowClear, FlowElement, MeasureContext, PlaceContext, PlaceResult,
} from './flowelement.js';

export { rule, codeBlock, quote } from './flowblock.js';
export type {
  FlowRuleOptions, FlowCodeOptions, FlowQuoteOptions, FlowQuoteBar,
} from './flowblock.js';

export { table } from './flowtable.js';
export type { FlowTableOptions } from './flowtable.js';

export { PageFormat } from './pageformat.js';

export type { FlowNote, FlowTextRun, FlowNoteOptions, FlowEndnoteOptions, MarkFormat } from './flownotes.js';

/** Options for {@link Document.NewFlow}. All lengths are in points. */
export interface FlowOptions {
  /** Page size for every page the flow creates. Default {@link PageFormat.A4}. */
  format?: PageFormat;
  /** Number of columns. Integer >= 1. Default 1. */
  columns?: number;
  /** Gutter between columns. >= 0. Default 0. */
  columnGap?: number;
  /** Left page margin. >= 0. Default 72. */
  marginLeft?: number;
  /** Right page margin. >= 0. Default 72. */
  marginRight?: number;
  /** Top page margin. >= 0. Default 72. */
  marginTop?: number;
  /** Bottom page margin. >= 0. Default 72. */
  marginBottom?: number;
  /** Vertical gap inserted between consecutive elements in a column. >= 0.
   *  Default 0. Dropped at a column top. */
  paragraphSpacing?: number;
  /** Emit logical structure (`/H1`..`/H6`, `/P`) into the document structure tree
   *  on Render. Default false (output is byte-identical to an untagged flow). */
  tagged?: boolean;
  /** Natural language of this flow's content, as a BCP 47 tag (e.g. 'en-US'),
   *  written to the `/Sect` the flow creates. Requires `tagged: true`.
   *
   *  It goes on the flow's own element rather than the document catalog so two
   *  flows in different languages can share one document, and so appending a
   *  flow to an existing document cannot relabel that document's language.
   *  `StructElement.EffectiveLang` walks ancestors before falling back to
   *  {@link Document.Lang}, so this satisfies PDF/UA's natural-language
   *  requirement for exactly the content this flow adds. */
  lang?: string;
  /** Move a heading that fits when the next measurable block cannot start
   *  below it. Skipped at a column start, beside a float and before a column
   *  break or side float. Default true. Override one heading with
   *  {@link FlowHeadingOptions.keepWithNext}. */
  keepHeadingsWithNext?: boolean;
  /** Hyphenate every paragraph, list and Markdown block of this flow (v9j3.2).
   *  An element's own `hyphenate` wins; `false` turns it off for that element.
   *  `lang`, when unstated, is this flow's own `lang`. Tables state their own
   *  (`createTable({ hyphenate })`). Default: off. */
  hyphenate?: HyphenationOptions;
  /** Tab stops for every paragraph, heading and list of this flow (v9j3.1).
   *  An element's own `tabStops` wins; `false` turns them off for that
   *  element. Default: off. */
  tabStops?: TabStop[];
  /** Points between implicit stops, with {@link tabStops}. Default 36. */
  defaultTabInterval?: number;
  /** How this flow's footnotes look (v9j3.3): mark format and start, mark
   *  size, note body size, the separator rule, spacing. A footnote is cited
   *  through {@link FlowTextRun.footnote} and placed at the foot of the column
   *  holding its reference. Default: arabic from 1, 8pt notes under a 0.5pt
   *  rule a third of the column wide. */
  footnotes?: FlowNoteOptions;
  /** How this flow's endnotes look (v9j3.3) — as {@link footnotes}, plus
   *  `newPage`. Endnotes follow the flow's content. Default: lower roman from
   *  1, 10pt notes, continuing after the content. */
  endnotes?: FlowEndnoteOptions;
  /** Called as Render creates each page (v9j3.5), before any of the flow's
   *  content lands on it, with the page and its 0-based index among the
   *  pages this flow creates — so what it draws sits UNDER the content.
   *  The total is not known yet; for 'Page i of N' use {@link onRendered}.
   *  In a tagged flow everything it draws through the authoring APIs is an
   *  `/Artifact /Pagination` sequence (a body already tagged or artifacted
   *  is left alone). An exception propagates out of Render. */
  onPage?: (page: Page, index: number) => void;
  /** Called once after Render has laid everything out (v9j3.5), with every
   *  page this flow created, in order — the same array Render returns. What
   *  it draws lands ON TOP of the content. Artifacted as {@link onPage}. */
  onRendered?: (pages: Page[]) => void;
  /** Number this flow's headings (v9j3.6): every heading, from `AddHeading`,
   *  `AddMarkdown` and `AddHtml` alike, numbered once at Render in order —
   *  DOCX headings excepted, which carry Word's own labels. A level advancing
   *  restarts every deeper one, and a level never reached shows its start
   *  (Word's rule). `{}` gives 1., 1.1., 1.1.1. Default: no numbering. */
  headingNumbering?: HeadingNumbering;
}

/** Resolved, validated flow geometry (identical on every page). @internal */
export interface Geometry {
  format: PageFormat;
  columns: number;
  columnGap: number;
  paragraphSpacing: number;
  contentLeft: number;
  contentTop: number;
  contentBottom: number;
  columnWidth: number;
  columnHeight: number;
}

/** Validate `options` and derive the page/column geometry. @internal */
export function normalizeFlowOptions(options: FlowOptions = {}): Geometry {
  const format = options.format ?? PageFormat.A4;
  if (!(format instanceof PageFormat)) throw new TypeError('format must be a PageFormat');
  const columns = options.columns ?? 1;
  if (!Number.isInteger(columns) || columns < 1)
    throw new TypeError('columns must be an integer >= 1');
  const columnGap = nonNegative(options.columnGap, 0, 'columnGap');
  const marginLeft = nonNegative(options.marginLeft, 72, 'marginLeft');
  const marginRight = nonNegative(options.marginRight, 72, 'marginRight');
  const marginTop = nonNegative(options.marginTop, 72, 'marginTop');
  const marginBottom = nonNegative(options.marginBottom, 72, 'marginBottom');
  const paragraphSpacing = nonNegative(options.paragraphSpacing, 0, 'paragraphSpacing');

  const contentLeft = marginLeft;
  const contentTop = format.height - marginTop;
  const contentBottom = marginBottom;
  const contentWidth = format.width - marginLeft - marginRight;
  const columnWidth = (contentWidth - (columns - 1) * columnGap) / columns;
  const columnHeight = contentTop - contentBottom;
  if (columnWidth <= 0)
    throw new TypeError('flow columnWidth must be positive (reduce margins, columns, or columnGap)');
  if (columnHeight <= 0)
    throw new TypeError('flow column height must be positive (reduce top/bottom margins)');

  return {
    format, columns, columnGap, paragraphSpacing,
    contentLeft, contentTop, contentBottom, columnWidth, columnHeight,
  };
}

/** Height budget offered to an element the engine can only place by drawing it
 *  past the column bottom (`zch2.16`). Finite because `place` builds a rect
 *  from it and stamp.ts refuses a non-finite one, and far larger than any
 *  content a page can hold, so `measure` reports the element's NATURAL height
 *  against it. @internal */
const OVERFLOW_PROBE = 1e6;

/** Left edge (PDF user space) of column `col` (0-based). @internal */
export function columnX(g: Geometry, col: number): number {
  return g.contentLeft + col * (g.columnWidth + g.columnGap);
}

/** Flowed text: a plain string, or a {@link FlowTextRun} list mixing styles
 *  within one wrapped block — and, inside a Flow, citing footnotes and
 *  endnotes (v9j3.3). A plain {@link TextRun} list is still accepted. */
export type FlowText = string | FlowTextRun[];

/** Whether flowed text would draw nothing — which decides whether an element
 *  ever gets a structure node. */
function isEmptyFlowText(t: FlowText): boolean {
  return isTextRunList(t) ? t.every((r) => r.text.length === 0) : t.length === 0;
}

/** The three helpers below each have two identical arms. TypeScript resolves an
 *  overloaded call by picking one signature, and a `string | TextRun[]` argument
 *  matches neither; narrowing first is what lets each arm pick its own. Wrapping
 *  them here keeps that shape in one place rather than at four call sites. */
function measureFlowText(
  t: FlowText, width: number, availHeight: number, o: TextBlockOptions,
): { usedHeight: number; remainder: FlowText | null; hasZeroHeightContent?: true } {
  return isTextRunList(t)
    ? measureTextBlock(t, width, availHeight, o)
    : measureTextBlock(t, width, availHeight, o);
}

/** A measure result with the kept note references attached — only when there
 *  are any, so a note-free element reports exactly what it always did. */
function withNotes(m: MeasureResult, text: FlowText, remainder: FlowText | null): MeasureResult {
  const notes = keptRefs(text, remainder);
  return notes.length > 0 ? { ...m, notes } : m;
}

function drawFlowText(
  doc: Document, page: Page, t: FlowText,
  rect: [number, number, number, number], o: TextBlockOptions, pageArea?: FlowPageArea,
): { remainder: FlowText | null; remainderAtomics?: BlockAtomic[]; usedHeight: number; firstBaseline?: number } {
  return isTextRunList(t)
    ? flowTextBlock(doc, page, t, rect, o, pageArea)
    : flowTextBlock(doc, page, t, rect, o, pageArea);
}

/** Typographic options for {@link Flow.AddParagraph} (a subset of the text-block
 *  options; flow content is always laid top-down, so `valign` is not offered). */
/** A box placed among a paragraph's runs — an image on a line of text.
 *
 *  `data` is IMAGE BYTES rather than a built XObject, so a pure mapper like
/**
 * A box placed among a paragraph's runs — an image on a line of text.
 *
 * `data` is IMAGE BYTES rather than a built XObject, so a pure mapper like
 * cssflow.ts can produce one without importing any PDF object module; the
 * builder does the same `buildImageXObject` call `image()` already does.
 *
 * **The shape and its validator live in `stamp.ts` as `AtomicSpec`**, because
 * a table cell needs both (`dsw8`) and `tableauthor.ts` cannot reach this
 * module: `flow.ts` → `flowtable.ts` → `tableauthor.ts`, so that edge would
 * close a cycle. The name stays `FlowAtomic` here, which is what the
 * authoring API exports.
 */
export type FlowAtomic = AtomicSpec;

export interface FlowParagraphOptions {
  /** Boxes to place among the runs — an image on a line of text. A PARALLEL
   *  channel rather than a field on TextRun, so textdecor.ts's model does not
   *  change and every existing caller is byte-identical by construction. */
  atomics?: FlowAtomic[];
  font?: AuthoringFont;
  fontSize?: number;
  color?: [number, number, number];
  align?: 'left' | 'center' | 'right' | 'justify';
  leading?: number;
  /** Rule below the baseline of every line. Default: none. */
  underline?: Decoration;
  /** Rule through the glyphs of every line. Default: none. */
  strikethrough?: Decoration;
  /** Fill painted behind each line's text. Default: none. */
  background?: Background;
  /** Points inserted above this element (dropped at a column top). >= 0. Default 0. */
  spaceBefore?: number;
  /** Points inserted below this element (dropped at a column top). >= 0. Default 0. */
  spaceAfter?: number;
  /** Indent in points (`m2fp.5`). `left`/`right` narrow the text box from each
   *  side (>= 0); `firstLine` shifts the FIRST line of the paragraph — negative
   *  is a hanging indent, and may not reach past `left`. An indent wider than
   *  the column squeezes, reporting `'squeezed'`, rather than throwing.
   *  Default: none. */
  indent?: { left?: number; right?: number; firstLine?: number };
  /** Drop this element below the floats on the given side(s) before placing it.
   *  Default: none. */
  clear?: FlowClear;
  /** Called when the resolved face cannot draw some or all of this text.
   *  Opt-in: a caller who passes nothing gets the previous silence. Fires once,
   *  at BUILD time, from the builder this option was handed to. */
  onUndrawable?: (u: Undrawable) => void;
  /** Break words across lines with a drawn hyphen (v9j3.2). `false` overrides
   *  a flow-wide default. Default: off. */
  hyphenate?: HyphenationOptions | false;
  /** Tab stops (v9j3.1), in points from the COLUMN's left edge — before
   *  `indent.left` — so a stop lands where it says whatever the indent.
   *  `false` overrides a flow-wide default; `[]` means default stops only.
   *  Default: off, a tab then draws nothing. */
  tabStops?: TabStop[] | false;
  /** Points between implicit stops past the last explicit one (v9j3.1).
   *  Default 36. */
  defaultTabInterval?: number;
}

/** Validate an element's tab options at BUILD time, before Render (v9j3.1). */
function checkTabs(o: { tabStops?: TabStop[] | false; defaultTabInterval?: number }): void {
  if (o.tabStops !== undefined && o.tabStops !== false) resolveTabStops(o.tabStops, o.defaultTabInterval);
}

/** The block options for an element's tab stops — empty unless stated, so an
 *  element without them hands the block exactly the options it always did. */
function tabOptions(o: { tabStops?: TabStop[] | false; defaultTabInterval?: number }): Partial<TextBlockOptions> {
  return o.tabStops ? {
    tabStops: o.tabStops,
    ...(o.defaultTabInterval !== undefined ? { defaultTabInterval: o.defaultTabInterval } : {}),
  } : {};
}

/** Block options with the tab origin set (v9j3.1): only when the block has
 *  stops and sits right of the origin, so every other caller is unchanged. */
function withTabOrigin(o: TextBlockOptions, origin: number | undefined): TextBlockOptions {
  return o.tabStops !== undefined && origin ? { ...o, tabOrigin: origin } : o;
}

/** A shortened fragment can defer the whole prefix. On a fresh fragment,
 *  defer it only when the caller can place oversized content. Grid line
 *  counts relax on fresh fragments to keep placement moving. */
function withFragmentRules(opts: TextBlockOptions, ctx: MeasureContext): TextBlockOptions {
  const fresh = ctx.availHeight + 1e-8 >= (ctx.fragmentHeight ?? ctx.availHeight);
  const deferZeroHeightPrefix = !fresh || ctx.fragmentOverflow === true;
  const lineKeep = fresh && opts.lineKeep !== undefined ? { ...opts.lineKeep, relax: true } : opts.lineKeep;
  const lineStartLimit = ctx.floatLineStartLimit;
  return deferZeroHeightPrefix || lineKeep !== opts.lineKeep || lineStartLimit !== undefined
    ? { ...opts, lineKeep, deferZeroHeightPrefix, lineStartLimit } : opts;
}

/** A paragraph's indent, validated and resolved to numbers. @internal */
function normalizeIndent(o: FlowParagraphOptions): { left: number; right: number; firstLine: number } {
  const i = o.indent;
  if (i === undefined) return { left: 0, right: 0, firstLine: 0 };
  if (typeof i !== 'object' || i === null) throw new TypeError('indent must be an object');
  const left = i.left ?? 0, right = i.right ?? 0, firstLine = i.firstLine ?? 0;
  if (!Number.isFinite(left) || left < 0) throw new TypeError('indent.left must be a non-negative finite number');
  if (!Number.isFinite(right) || right < 0) throw new TypeError('indent.right must be a non-negative finite number');
  if (!Number.isFinite(firstLine)) throw new TypeError('indent.firstLine must be a finite number');
  if (firstLine < -left) throw new TypeError('indent.firstLine may not hang past indent.left');
  return { left, right, firstLine };
}

/** Options for {@link Flow.AddHeading}. Extends {@link FlowParagraphOptions}; the
 *  heading `level` (1..6) is the positional argument, not an option. */
export interface FlowHeadingOptions extends FlowParagraphOptions {
  /** Override the flow's {@link FlowOptions.keepHeadingsWithNext} policy for this
   *  heading. `undefined` inherits the flow default (true). */
  keepWithNext?: boolean;
  /** `false` leaves this heading out of the flow's
   *  {@link FlowOptions.headingNumbering}: no label, and it does not count
   *  (v9j3.6). Default true; meaningless when the flow numbers nothing. */
  numbered?: boolean;
}

/** One heading level's label (v9j3.6), Word's model. `text` is a template
 *  whose `%n` is level n's counter, written in LEVEL n's `format`: `'%1.%2.'`
 *  is 1.2., `'Chapter %1'` is Chapter 1. Defaults: `format` 'arabic',
 *  `start` 1, `text` '%1.' at level 1, '%1.%2.' at level 2, and so on. */
export interface HeadingLevelFormat {
  text?: string;
  format?: MarkFormat;
  start?: number;
}

/** {@link FlowOptions.headingNumbering}: up to six {@link HeadingLevelFormat}s,
 *  level 1 first; a level not given takes the defaults. */
export interface HeadingNumbering {
  levels?: HeadingLevelFormat[];
}

/** Default font size (points) for heading levels 1..6 when `fontSize` is unset. */
const HEADING_SIZES = [24, 18, 14, 12, 10, 8];

function paragraphOptions(
  o: FlowParagraphOptions, preparedAtomics?: BlockAtomic[], firstLineIndent = o.indent?.firstLine,
): TextBlockOptions {
  return {
    font: o.font, fontSize: o.fontSize, color: o.color, align: o.align, leading: o.leading,
    underline: o.underline, strikethrough: o.strikethrough, background: o.background,
    atomics: preparedAtomics ?? resolveAtomics(o.atomics),
    // Only when stated, so a paragraph with no first-line indent hands the
    // block exactly the options it always did (m2fp.5).
    ...(firstLineIndent ? { firstLineIndent } : {}),
    ...(o.hyphenate ? { hyphenate: o.hyphenate } : {}),
    ...tabOptions(o),
  };
}

/** The text a first-line indent needs: the run path carries it, so a string
 *  becomes one run. Unchanged when no first-line indent is stated. @internal */
function forFirstLine(text: FlowText, firstLine: number): FlowText {
  return firstLine !== 0 && typeof text === 'string' ? [{ text }] : text;
}

/** A word-wrapped text element (paragraph or heading) flowed through
 *  {@link flowTextBlock}. `structType` (`'P'`, `'H1'`..`'H6'`) and `tag` drive
 *  logical-structure tagging when the flow is tagged. @internal */
class TextElement implements FlowElement {
  constructor(
    private text: FlowText,
    private opts: TextBlockOptions & Pick<FlowElement, 'wrapThroughFloat'>,
    private readonly structType: string,
    readonly spaceBefore: number,
    readonly spaceAfter: number,
    private tag?: StructElement,
    readonly keepWithNextEligible: boolean = false,
    readonly keepWithNext?: boolean,
    readonly clear?: FlowClear,
    /** A numbered heading's level (v9j3.6); undefined for every other text,
     *  and for a continuation, whose label was drawn with its first part. */
    private readonly headingLevel?: number,
  ) {}

  /** (v9j3.6) Prefix the label: a plain string stays a plain string, so a
   *  numbered heading still takes the single-run path; a run list gains one
   *  leading run, styled by the block, and every atomic moves past it. */
  headingSlot(): HeadingSlot | undefined {
    const level = this.headingLevel;
    if (level === undefined) return undefined;
    return {
      level,
      label: (text: string): void => {
        const lead = `${text} `;
        if (typeof this.text === 'string') { this.text = lead + this.text; return; }
        this.text = [{ text: lead }, ...this.text];
        const at = this.opts.atomics;
        if (at !== undefined) this.opts = { ...this.opts, atomics: at.map((a) => ({ ...a, beforeRun: a.beforeRun + 1 })) };
      },
    };
  }

  /** The options with the first-line indent scaled by an enclosing indent's
   *  squeeze (`MeasureContext.indentScale`), so a hanging line reaches back
   *  only by the left room actually granted. */
  private blockOptions(ctx: MeasureContext): TextBlockOptions {
    const k = ctx.indentScale;
    const fi = this.opts.firstLineIndent;
    const opts = k === undefined || k === 1 || !fi ? this.opts : { ...this.opts, firstLineIndent: fi * k };
    return withTabOrigin(withFragmentRules(opts, ctx), ctx.tabOrigin);
  }

  noteRefs(): NoteRef[] { return refsIn(this.text); }

  get wrapThroughFloat(): boolean | undefined { return this.opts.wrapThroughFloat; }
  get placeWhenEmpty(): boolean { return this.opts.atomics?.some(a => 'mark' in a) ?? false; }

  baselines(width: number) { return textBlockBaselines(this.text, width, this.opts); }

  singleLineHeight(ctx: MeasureContext): number | undefined {
    if (!isTextRunList(this.text) || this.opts.atomics?.length) return undefined;
    return singleTextLineHeight(this.text, ctx.width, ctx.fragmentHeight ?? ctx.availHeight, this.blockOptions(ctx));
  }

  measure(ctx: MeasureContext): MeasureResult {
    if (ctx.availHeight <= 0) return { usedHeight: 0, fits: false };
    const { usedHeight, remainder, hasZeroHeightContent } = measureFlowText(this.text, ctx.width, ctx.availHeight, this.blockOptions(ctx));
    return withNotes({ usedHeight, fits: remainder === null,
      ...(hasZeroHeightContent ? { hasZeroHeightContent } : {}) }, this.text, remainder);
  }

  place(ctx: PlaceContext): PlaceResult {
    if (ctx.availHeight <= 0) return { usedHeight: 0, remainder: this, drew: false };
    // First placement of non-empty text under a tagged flow: create this element's
    // /Hn or /P node in reading order. Empty text draws nothing, so it never tags
    // (no orphan). flowTextBlock only allocates an MCID when a line actually paints,
    // so an overflow probe that draws nothing here leaves the node childless until
    // it draws in the next column.
    if (this.tag === undefined && ctx.structParent
      && (!isEmptyFlowText(this.text) || this.opts.atomics?.some(a => 'paint' in a))) {
      // Text painted within an inline formatting box belongs to its /Span.
      this.tag = ctx.structParent.Type === 'Span' ? ctx.structParent : ctx.structParent.Append(this.structType);
    }
    const base = this.blockOptions(ctx);
    const opts = this.tag ? { ...base, tag: this.tag } : base;
    const rect: [number, number, number, number] =
      [ctx.x, ctx.top - ctx.availHeight, ctx.width, ctx.availHeight];
    const { remainder, remainderAtomics, usedHeight, firstBaseline } =
      drawFlowText(ctx.doc, ctx.page, this.text, rect, opts, ctx.pageArea);
    if (usedHeight === 0 && firstBaseline === undefined) {
      // Nothing drawn: null remainder = empty/undrawable (discard); else it did
      // not fit in the leftover space (retry this element in the next column).
      return { usedHeight: 0, remainder: remainder === null ? null : this, drew: false };
    }
    // The structure element that holds each reference this chunk drew — where
    // a tagged flow hangs the reference's /Note (v9j3.3).
    for (const r of keptRefs(this.text, remainder)) r.owner = this.tag;
    return {
      usedHeight,
      // Continuation carries spaceBefore = 0 (already started) and the same tag.
      // `{ ...this.opts, atomics: remainderAtomics }` and NOT `this.opts`: the
      // original atomics index the ORIGINAL run list, and sliceContent has
      // re-based these onto the sliced one. Carrying the originals forward
      // puts an image at the wrong place, or off the end where it vanishes.
      remainder: remainder === null ? null
        // …and never the first-line indent: a continuation's first line is not
        // the paragraph's (m2fp.5).
        : new TextElement(remainder, { ...this.opts, atomics: remainderAtomics, firstLineIndent: undefined },
          this.structType, 0, this.spaceAfter, this.tag),
      drew: true,
    };
  }
}

/** Report what the block's face cannot draw, once, at BUILD time.
 *
 *  Invariant: the sink is CONSUMED here and never forwarded. `paragraphOptions`
 *  and `bodyOptions` copy an explicit whitelist of fields rather than
 *  spreading, so `flowTextBlock` cannot fire it a second time when the block is
 *  painted — and that whitelist is what enforces it.
 *
 *  Note the scan runs only when a sink is installed: a caller who asks for
 *  nothing pays nothing. @internal */
function reportCoverage(
  text: FlowText, font: AuthoringFont, softHyphens: boolean, onUndrawable?: (u: Undrawable) => void,
): void {
  if (onUndrawable === undefined) return;
  const u = coverageOf(text, font, font instanceof EmbeddedFont && font.shape, undefined, undefined, { softHyphens });
  if (u !== undefined) onUndrawable(u);
}

/** Build a word-wrapped paragraph element. The builder behind
 *  {@link Flow.AddParagraph}; use it to compose the `blocks` of a list item or
 *  the contents of a block quote. */
export function paragraph(text: FlowText, o: FlowParagraphOptions = {}): FlowElement[] {
  return buildParagraph(text, o);
}

function buildParagraph(
  text: FlowText, o: FlowParagraphOptions, preparedAtomics?: BlockAtomic[], firstLineIndent?: number,
  lineKeep?: TextBlockOptions['lineKeep'], wrapThroughFloat?: boolean,
): FlowElement[] {
  if (o.hyphenate !== undefined && o.hyphenate !== false) resolveHyphenation(o.hyphenate);
  checkTabs(o);
  const ind = normalizeIndent(o);
  reportCoverage(text, o.font ?? 'Helvetica', !!o.hyphenate, o.onUndrawable);
  const { spaceBefore, spaceAfter } = normalizeSpacing(o);
  const opts = {
    ...paragraphOptions({ ...o, atomics: rebaseForMarks(text, o.atomics) }, preparedAtomics, firstLineIndent),
    lineKeep, wrapThroughFloat,
  };
  return indented([new TextElement(forFirstLine(lowerNotes(text, o.fontSize ?? 12), ind.firstLine), opts, 'P', spaceBefore, spaceAfter,
    undefined, false, undefined, normalizeClear(o.clear))], ind.left, ind.right);
}

/** Build a word-wrapped heading element. `level` is an integer 1..6, driving a
 *  default font size (24/18/14/12/10/8) and a Helvetica-Bold default, both
 *  overridable, and (when the flow is tagged) the `/H1`..`/H6` structure type.
 *  The builder behind {@link Flow.AddHeading}. */
export function heading(level: number, text: FlowText, o: FlowHeadingOptions = {}): FlowElement[] {
  return buildHeading(level, text, o);
}

function buildHeading(
  level: number, text: FlowText, o: FlowHeadingOptions, preparedAtomics?: BlockAtomic[], firstLineIndent?: number,
  lineKeep?: TextBlockOptions['lineKeep'], wrapThroughFloat?: boolean,
): FlowElement[] {
  if (!Number.isInteger(level) || level < 1 || level > 6)
    throw new TypeError('heading level must be an integer in 1..6');
  if (o.keepWithNext !== undefined && typeof o.keepWithNext !== 'boolean')
    throw new TypeError('keepWithNext must be a boolean');
  if (o.numbered !== undefined && typeof o.numbered !== 'boolean')
    throw new TypeError('numbered must be a boolean');
  checkTabs(o);
  const ind = normalizeIndent(o);
  const withDefaults: FlowParagraphOptions = {
    ...o,
    font: o.font ?? 'Helvetica-Bold',
    fontSize: o.fontSize ?? HEADING_SIZES[level - 1],
  };
  // AFTER withDefaults, so the reported face is the one the painter will use.
  reportCoverage(text, withDefaults.font ?? 'Helvetica-Bold', !!o.hyphenate, o.onUndrawable);
  const { spaceBefore, spaceAfter } = normalizeSpacing(o);
  const opts = {
    ...paragraphOptions({ ...withDefaults, atomics: rebaseForMarks(text, withDefaults.atomics) }, preparedAtomics, firstLineIndent),
    lineKeep, wrapThroughFloat,
  };
  return indented([new TextElement(forFirstLine(lowerNotes(text, withDefaults.fontSize!), ind.firstLine), opts, 'H' + String(level),
    spaceBefore, spaceAfter, undefined, true, o.keepWithNext, normalizeClear(o.clear),
    o.numbered === false ? undefined : level)], ind.left, ind.right);
}

/** @internal HTML's atomics and first-line indent are already resolved.
 *  CSS allows the first line to hang outside the content box. */
export function htmlText(
  level: number, runs: TextRun[], options: FlowParagraphOptions, atomics?: BlockAtomic[], firstLineIndent?: number,
  lineKeep?: TextBlockOptions['lineKeep'],
): FlowElement[] {
  return level === 0 ? buildParagraph(runs, options, atomics, firstLineIndent, lineKeep, true)
    : buildHeading(level, runs, options, atomics, firstLineIndent, lineKeep, true);
}

// ---- heading numbering (v9j3.6) ----------------------------------------------

/** @internal */
interface ResolvedHeadingLevel { text: string; format: MarkFormat; start: number }

const HEADING_FORMATS: readonly MarkFormat[] = ['arabic', 'roman', 'Roman', 'alpha', 'Alpha', 'symbols'];

/** Validate before anything is allocated: TypeError for the wrong kind of
 *  thing, RangeError for a value outside its set. */
function resolveHeadingNumbering(n: HeadingNumbering): ResolvedHeadingLevel[] {
  if (typeof n !== 'object' || n === null || Array.isArray(n)) throw new TypeError('headingNumbering must be an object');
  const given = n.levels ?? [];
  if (!Array.isArray(given)) throw new TypeError('headingNumbering.levels must be an array');
  if (given.length > 6) throw new RangeError('headingNumbering.levels holds at most 6 levels');
  return Array.from({ length: 6 }, (_, i): ResolvedHeadingLevel => {
    const l = given[i] ?? {};
    if (typeof l !== 'object' || l === null) throw new TypeError(`headingNumbering.levels[${i}] must be an object`);
    const text = l.text ?? Array.from({ length: i + 1 }, (_, k) => `%${k + 1}`).join('.') + '.';
    if (typeof text !== 'string') throw new TypeError(`headingNumbering.levels[${i}].text must be a string`);
    for (const m of text.matchAll(/%(\d+)/g)) {
      const k = Number(m[1]);
      if (!(k >= 1 && k <= 6)) throw new RangeError(`headingNumbering.levels[${i}].text names level %${m[1]}; levels are 1..6`);
    }
    const format = l.format ?? 'arabic';
    if (!HEADING_FORMATS.includes(format)) throw new RangeError(`headingNumbering.levels[${i}].format must be one of ${HEADING_FORMATS.join(', ')}`);
    const start = l.start ?? 1;
    if (typeof start !== 'number') throw new TypeError(`headingNumbering.levels[${i}].start must be a number`);
    if (!Number.isInteger(start) || start < 1) throw new RangeError(`headingNumbering.levels[${i}].start must be an integer >= 1`);
    return { text, format, start };
  });
}

/** One pass, in queue order, before anything is measured: a level advancing
 *  restarts every deeper level, and a level never reached shows its start —
 *  Word's rule, as wmlnumbering.ts implements it. */
function numberHeadings(items: FlowItem[], levels: ResolvedHeadingLevel[]): void {
  const counters: (number | undefined)[] = [];
  for (const it of items) {
    const slot = (it as FlowElement).headingSlot?.();
    if (slot === undefined) continue;
    const d = slot.level - 1;
    counters[d] = counters[d] === undefined ? levels[d].start : counters[d]! + 1;
    counters.length = d + 1;
    const value = (k: number): number => counters[k] ?? levels[k].start;
    slot.label(levels[d].text.replace(/%(\d)/g, (_, k: string) => formatMark(value(Number(k) - 1), levels[Number(k) - 1].format)));
  }
}

/** k constant for a 4-Bézier circle approximation (mirrors graphics.ts). */
const KAPPA = 0.5522847498307936;
/** Vector-bullet cycle by depth: filled disc, hollow ring, filled square. */
const BULLET_SHAPES = ['disc', 'ring', 'square'] as const;
const BULLET_GLYPHS = ['•', '◦', '▪'];

/** The two task-list markers, drawn as vector geometry because WinAnsi has no
 *  ballot-box glyph and there is no substitute face to fall back on. */
const CHECK_SHAPES = ['checkbox', 'checked'] as const;
/** Every vector marker shape. @internal */
type MarkerShape = (typeof BULLET_SHAPES)[number] | (typeof CHECK_SHAPES)[number];
const isCheckShape = (s: MarkerShape): boolean => s === 'checkbox' || s === 'checked';

/** A resolved list marker: an ordinal / explicit-bullet text glyph, or a vector
 *  shape (the default bullet cycle, or a task checkbox). @internal */
type ListMarker =
  | { kind: 'text'; text: string }
  | { kind: 'shape'; shape: MarkerShape; actualText: string };

/** Options for {@link Flow.AddList}. All lengths are in points. */
export interface FlowListOptions {
  /** `false` → bullet list; `true` → `1.`/`2.`/`3.` numbered list. Default false. */
  ordered?: boolean;
  /** First ordinal for an ordered list. Integer. Default 1. */
  start?: number;
  /** Text marker for this unordered list. Omit for vector bullets cycling
   *  through disc, ring and square by depth. */
  bullet?: string;
  /** Body + marker font. Default Helvetica. */
  font?: AuthoringFont;
  /** Font size (points). Default 11. */
  fontSize?: number;
  color?: [number, number, number];
  leading?: number;
  /** Rule below the baseline of the marker and of every body line. The marker
   *  and the body are decorated as two separate runs, so the gap between them
   *  stays blank. Default: none. */
  underline?: Decoration;
  /** Rule through the glyphs of the marker and of every body line. Default: none. */
  strikethrough?: Decoration;
  /** Fill painted behind the marker and behind each body line. Default: none. */
  background?: Background;
  /** Body-text indent from the list's left edge (points). Default: auto —
   *  widest measured marker width + a half-em gap. */
  indent?: number;
  /** Vertical gap between consecutive items. >= 0. Default 0. */
  itemSpacing?: number;
  /** Gap above the whole list (dropped at a column top). >= 0. Default 0. */
  spaceBefore?: number;
  /** Gap below the whole list (dropped at a column top). >= 0. Default 0. */
  spaceAfter?: number;
  /** Break item bodies across lines with a drawn hyphen (v9j3.2). `false`
   *  overrides a flow-wide default. Default: off. */
  hyphenate?: HyphenationOptions | false;
  /** Tab stops for every item body (v9j3.1), in points from the LIST's left
   *  edge — before the marker indent. An item's own wins; `false` overrides a
   *  flow-wide default. Default: off. */
  tabStops?: TabStop[] | false;
  /** Points between implicit stops past the last explicit one. Default 36. */
  defaultTabInterval?: number;
  /** Body alignment. Default 'left'. */
  align?: 'left' | 'center' | 'right' | 'justify';
  /** Drop the list below the floats on the given side(s) before placing it.
   *  Applies to the first item only. Default: none. */
  clear?: FlowClear;
  /** Called when the resolved face cannot draw some or all of this text.
   *  Opt-in: a caller who passes nothing gets the previous silence. Fires once,
   *  at BUILD time, from the builder this option was handed to. */
  onUndrawable?: (u: Undrawable) => void;
}

/** Resolved, validated list options (shared by every item of one list). @internal */
interface NormalizedListOptions {
  hyphenate?: HyphenationOptions;
  tabStops?: TabStop[];
  defaultTabInterval?: number;
  ordered: boolean;
  start: number;
  bulletOverride?: string;   // explicit bullet text, or undefined → vector cycle
  font: AuthoringFont;
  fontSize: number;
  color?: [number, number, number];
  leading?: number;
  underline?: Decoration;
  strikethrough?: Decoration;
  background?: Background;
  align?: 'left' | 'center' | 'right' | 'justify';
  /** Gap between the marker's right edge and the body's left edge. */
  markerGap: number;
  itemSpacing: number;
  spaceBefore: number;
  spaceAfter: number;
  indentOverride?: number;   // uniform per-level step, or undefined → per-depth auto
}

/** Paint a vector list marker (disc/ring/square) whose right edge sits at
 *  `rightX`, centered near the first line's x-height. The marker's decoration is
 *  resolved here rather than inherited from `stampText`, because the shape is
 *  filled paths and not glyphs; its horizontal extent is the bullet's own box,
 *  its vertical extent the font's, so a bullet background lines up with the
 *  body's instead of floating as a small square at x-height. Wrapped in the
 *  /Lbl marked content when `tag` is given. @internal */
function drawShapeMarker(
  doc: Document, page: Page, shape: MarkerShape,
  rightX: number, baseline: number, o: NormalizedListOptions, tag?: StructElement,
): void {
  const fontSize = o.fontSize;
  // A checkbox is glyph-sized rather than bullet-sized: it stands in for a
  // character, not for a dot.
  const size = (isCheckShape(shape) ? 0.7 : 0.35) * fontSize;
  const color = o.color ?? [0, 0, 0];
  const [r, g, b] = color;
  const cy = baseline + 0.3 * fontSize; // ~ x-height midpoint
  const left = rightX - size;
  let s: string;
  if (isCheckShape(shape)) {
    const lw = Math.max(0.4, 0.07 * fontSize);
    const bottom = cy - size / 2;
    s = `q\n${num(r)} ${num(g)} ${num(b)} RG\n${num(lw)} w\n`
      + `${num(left + lw / 2)} ${num(bottom + lw / 2)} `
      + `${num(size - lw)} ${num(size - lw)} re\nS\n`;
    if (shape === 'checked') {
      // A two-segment tick inside the box.
      const x0 = left + 0.22 * size, y0 = bottom + 0.52 * size;
      const x1 = left + 0.42 * size, y1 = bottom + 0.28 * size;
      const x2 = left + 0.80 * size, y2 = bottom + 0.74 * size;
      s += `${num(x0)} ${num(y0)} m\n${num(x1)} ${num(y1)} l\n${num(x2)} ${num(y2)} l\nS\n`;
    }
    s += 'Q';
  } else if (shape === 'square') {
    s = `q\n${num(r)} ${num(g)} ${num(b)} rg\n`
      + `${num(left)} ${num(cy - size / 2)} ${num(size)} ${num(size)} re\nf\nQ`;
  } else {
    const rad = size / 2;
    const cx = left + rad;
    const k = rad * KAPPA;
    const path =
      `${num(cx + rad)} ${num(cy)} m\n`
      + `${num(cx + rad)} ${num(cy + k)} ${num(cx + k)} ${num(cy + rad)} ${num(cx)} ${num(cy + rad)} c\n`
      + `${num(cx - k)} ${num(cy + rad)} ${num(cx - rad)} ${num(cy + k)} ${num(cx - rad)} ${num(cy)} c\n`
      + `${num(cx - rad)} ${num(cy - k)} ${num(cx - k)} ${num(cy - rad)} ${num(cx)} ${num(cy - rad)} c\n`
      + `${num(cx + k)} ${num(cy - rad)} ${num(cx + rad)} ${num(cy - k)} ${num(cx + rad)} ${num(cy)} c\nh\n`;
    s = shape === 'disc'
      ? `q\n${num(r)} ${num(g)} ${num(b)} rg\n${path}f\nQ`
      : `q\n${num(r)} ${num(g)} ${num(b)} RG\n${num(Math.max(0.4, 0.08 * fontSize))} w\n${path}S\nQ`;
  }
  // Each decoration layer gets its own q/Q, so its fill colour cannot leak into
  // the shape or into whatever the page draws next. No `cm` is needed: this
  // function already works in absolute page space.
  const decor = resolveDecor(o, color, fontSize, vmetricsFor(o.font));
  const parts: string[] = [];
  if (decor) {
    const d = decorRects([{ x: left, baseline, width: size }], decor);
    if (d.beneath) parts.push(`q\n${d.beneath}Q`);
    parts.push(s);
    if (d.above) parts.push(`q\n${d.above}Q`);
  } else {
    parts.push(s);
  }
  const body = enc(parts.join('\n'));
  const tagged = tag
    ? wrapMarkedContent(tag.Type, allocContentMcid(doc, tag, page), body)
    : body;
  appendContent(doc, page, tagged);
}

/** The marker for item `index` (0-based) of an ordered/unordered sub-list at
 *  `depth`. Ordered → "N."; explicit bullet → that text; else the vector cycle.
 *  @internal */
function markerFor(
  cfg: { ordered: boolean; bulletOverride?: string; start: number }, index: number, depth: number,
): ListMarker {
  if (cfg.ordered) return { kind: 'text', text: `${cfg.start + index}.` };
  if (cfg.bulletOverride !== undefined) return { kind: 'text', text: cfg.bulletOverride };
  return { kind: 'shape', shape: BULLET_SHAPES[depth % 3], actualText: BULLET_GLYPHS[depth % 3] };
}

/** Rendered width of a marker for gutter sizing. @internal */
function markerWidth(m: ListMarker, fontSize: number, font: AuthoringFont): number {
  if (m.kind !== 'shape') return measureText(m.text, fontSize, font);
  return (isCheckShape(m.shape) ? 0.7 : 0.35) * fontSize;
}

/** Validate `options` and resolve the shared list geometry. Per-depth indents are
 *  computed in {@link buildListElements}. @internal */
function normalizeListOptions(o: FlowListOptions): NormalizedListOptions {
  const ordered = o.ordered ?? false;
  if (typeof ordered !== 'boolean') throw new TypeError('ordered must be a boolean');
  const start = o.start ?? 1;
  if (!Number.isInteger(start)) throw new TypeError('start must be an integer');
  if (o.bullet !== undefined && typeof o.bullet !== 'string')
    throw new TypeError('bullet must be a string');
  const font = o.font ?? 'Helvetica';
  const fontSize = o.fontSize ?? 11;
  if (!Number.isFinite(fontSize) || fontSize <= 0)
    throw new TypeError('fontSize must be a positive finite number');
  const itemSpacing = nonNegative(o.itemSpacing, 0, 'itemSpacing');
  const spaceBefore = nonNegative(o.spaceBefore, 0, 'spaceBefore');
  const spaceAfter = nonNegative(o.spaceAfter, 0, 'spaceAfter');
  const indentOverride = o.indent !== undefined ? nonNegative(o.indent, 0, 'indent') : undefined;
  validateDecoration('underline', o.underline);
  validateDecoration('strikethrough', o.strikethrough);
  validateBackground('background', o.background);
  if (o.hyphenate !== undefined && o.hyphenate !== false) resolveHyphenation(o.hyphenate);
  checkTabs(o);
  return {
    hyphenate: o.hyphenate || undefined,
    ...(o.tabStops ? { tabStops: o.tabStops } : {}),
    ...(o.defaultTabInterval !== undefined ? { defaultTabInterval: o.defaultTabInterval } : {}),
    ordered, start, bulletOverride: o.bullet, font, fontSize, color: o.color, leading: o.leading,
    underline: o.underline, strikethrough: o.strikethrough, background: o.background,
    align: o.align, markerGap: 0.5 * fontSize, itemSpacing, spaceBefore, spaceAfter, indentOverride,
  };
}

/** Shared across the items of one sub-list so they append to a single `/L` node,
 *  created lazily on the first item that actually draws. `parentBody` chains a
 *  nested sub-list's `/L` under its parent item's `/LBody`. @internal */
interface ListStructHolder { list?: StructElement; parentBody?: () => StructElement | undefined; }

/** Per-item state shared by every element one item lowers to.
 *
 *  **Invariant:** the marker is owned here, not by one element. An item may
 *  lower to a body plus several blocks, and whichever draws FIRST must paint
 *  the marker — with a private flag the text body owns it, so an item whose
 *  first block is a code block would never draw one at all. The `/LI`, `/Lbl`
 *  and `/LBody` nodes are shared for the same reason. @internal */
interface ItemState {
  markerDrawn: boolean;
  li?: StructElement;
  lbl?: StructElement;
  lbody?: StructElement;
}

/** Create this item's `/LI` + `/Lbl` + `/LBody` under its sub-list's `/L`, once.
 *  A no-op for an untagged flow. An element that draws nothing in this column
 *  leaves the nodes childless until it draws in the next one — the same
 *  behaviour an overflow probe has always had. @internal */
function ensureItemStruct(
  ctx: PlaceContext, marker: ListMarker, holder: ListStructHolder, state: ItemState,
): void {
  if (state.li !== undefined || !ctx.structParent) return;
  const parent = holder.parentBody?.() ?? ctx.structParent;
  if (holder.list === undefined) holder.list = parent.Append('L');
  state.li = holder.list.Append('LI');
  state.lbl = state.li.Append('Lbl',
    marker.kind === 'shape' ? { actualText: marker.actualText } : undefined);
  state.lbody = state.li.Append('LBody');
}

/** Paint the item's marker, right-aligned against the gutter so ordinals line up
 *  on the period, at the first line's baseline. Once per item. @internal */
function drawMarkerOnce(
  ctx: PlaceContext, marker: ListMarker, indent: number,
  o: NormalizedListOptions, state: ItemState, firstBaseline = o.fontSize,
): void {
  if (state.markerDrawn) return;
  const rightEdge = ctx.x + indent - o.markerGap;
  const baseline = ctx.top - firstBaseline;
  if (marker.kind === 'shape') {
    drawShapeMarker(ctx.doc, ctx.page, marker.shape, rightEdge, baseline, o, state.lbl);
  } else if (marker.text !== '') {
    // An empty label (m2fp.5) draws nothing, and still counts as drawn.
    const mw = measureText(marker.text, o.fontSize, o.font);
    const markerOpts: StampOptions = {
      font: o.font, fontSize: o.fontSize, color: o.color,
      underline: o.underline, strikethrough: o.strikethrough, background: o.background,
      ...(state.lbl ? { tag: state.lbl } : {}),
    };
    stampText(ctx.doc, ctx.page, marker.text, rightEdge - mw, baseline, markerOpts);
  }
  state.markerDrawn = true;
}

/** The text-block options an item's body is flowed with. One definition, so
 *  `measure` and `place` cannot drift apart — a field added to one and not the
 *  other measures a layout it does not draw. @internal */
function bodyOptions(o: NormalizedListOptions): TextBlockOptions {
  return {
    font: o.font, fontSize: o.fontSize, color: o.color,
    align: o.align, leading: o.leading,
    underline: o.underline, strikethrough: o.strikethrough, background: o.background,
    ...(o.hyphenate ? { hyphenate: o.hyphenate } : {}),
    ...tabOptions(o),
  };
}

/** Prepared inline boxes and fragmentation constraints for a single HTML list item. @internal */
export type HtmlListItemLayout = Pick<TextBlockOptions, 'atomics' | 'lineKeep'>;

/** One list item: a right-aligned marker (drawn once) plus a word-wrapped body
 *  flowed through {@link flowTextBlock} at an indented x. The marker is either a
 *  text glyph (ordinal / explicit bullet) or a vector shape (default cycle).
 *  Overflow yields a body-only continuation that carries no marker. @internal */
class ListItemElement implements FlowElement {
  /** Set on the list's first element only; a continuation never copies it. */
  clear?: FlowClear;
  /** See {@link FlowElement.onCompromise}. This element draws its own body, so
   *  it is the end of a forwarding chain rather than a link in one. */
  onCompromise?: (how: Compromise) => void;

  constructor(
    private readonly text: FlowText,
    private readonly marker: ListMarker,
    private readonly indent: number,
    private readonly opts: NormalizedListOptions,
    public spaceBefore: number,
    public spaceAfter: number,
    private readonly holder: ListStructHolder,
    private readonly state: ItemState,
    private readonly layout: HtmlListItemLayout,
    private readonly alignMarkerToText: boolean,
  ) {}

  /** Resolve the same per-item layout options for measurement and placement. */
  private bodyOpts(ctx?: MeasureContext): TextBlockOptions {
    const opts = { ...bodyOptions(this.opts), ...this.layout };
    return ctx === undefined ? opts : withFragmentRules(opts, ctx);
  }

  /** Whether this item would paint nothing at all. An item holding an IMAGE
   *  and no text draws, so the emptiness test cannot be `isEmptyFlowText`
   *  alone — read that way, an image-only item gets no `/LI` and no `/LBody`
   *  and its picture lands in no structure element. */
  private drawsNothing(): boolean {
    return isEmptyFlowText(this.text)
      && !this.layout.atomics?.length;
  }

  /** The indent this width can afford (`e1bp`), read through `insetScale` so a
   *  list nested past the column width squeezes rather than driving the body to
   *  zero — where `stamp.ts` refuses the rect. ONE definition: `measure`,
   *  `place` AND the marker all read it, and a marker drawn against the full
   *  indent lands outside the body it belongs to. */
  private indentFor(width: number): number {
    return this.indent * insetScale(width, this.indent);
  }

  noteRefs(): NoteRef[] { return refsIn(this.text); }

  baselines(width: number) {
    const indent = this.indentFor(width);
    return textBlockBaselines(this.text, width - indent, withTabOrigin(this.bodyOpts(), indent));
  }

  measure(ctx: MeasureContext): MeasureResult {
    if (ctx.availHeight <= 0) return { usedHeight: 0, fits: false };
    const indent = this.indentFor(ctx.width);
    const { usedHeight, remainder, hasZeroHeightContent } =
      measureFlowText(this.text, ctx.width - indent, ctx.availHeight,
        withTabOrigin(this.bodyOpts(ctx), (ctx.tabOrigin ?? 0) + indent));
    return withNotes({ usedHeight, fits: remainder === null,
      ...(hasZeroHeightContent ? { hasZeroHeightContent } : {}) }, this.text, remainder);
  }

  place(ctx: PlaceContext): PlaceResult {
    if (ctx.availHeight <= 0) return { usedHeight: 0, remainder: this, drew: false };

    // Lazily build /L → /LI → /Lbl + /LBody on first placement of non-empty text
    // under a tagged flow. Empty text never tags (no orphan); an overflow probe
    // that draws nothing leaves the nodes childless until the item draws. A nested
    // sub-list attaches its /L under the parent item's /LBody (parentBody), falling
    // back to the flow's struct parent at the top level.
    if (!this.drawsNothing())
      ensureItemStruct(ctx, this.marker, this.holder, this.state);

    const indent = this.indentFor(ctx.width);
    const bodyOpts: TextBlockOptions = {
      ...withTabOrigin(this.bodyOpts(ctx), (ctx.tabOrigin ?? 0) + indent),
      ...(this.state.lbody ? { tag: this.state.lbody } : {}),
    };
    const rect: [number, number, number, number] = [
      ctx.x + indent, ctx.top - ctx.availHeight,
      ctx.width - indent, ctx.availHeight,
    ];
    const { remainder, remainderAtomics, usedHeight, firstBaseline } =
      drawFlowText(ctx.doc, ctx.page, this.text, rect, bodyOpts);

    if (usedHeight === 0 && firstBaseline === undefined) {
      // Nothing drawn: null remainder = empty (discard); else it did not fit the
      // leftover space (retry this element in the next column).
      return { usedHeight: 0, remainder: remainder === null ? null : this, drew: false };
    }

    drawMarkerOnce(ctx, this.marker, indent, this.opts, this.state, this.alignMarkerToText ? firstBaseline : undefined);
    for (const r of keptRefs(this.text, remainder)) r.owner = this.state.lbody;
    // (kk3q) The item body drew narrower than its indent asked for.
    if (indent < this.indent) this.onCompromise?.('squeezed');

    if (remainder === null) return { usedHeight, remainder: null, drew: true };
    // Continuation: body-only remainder sharing the same ItemState, so the marker
    // is not redrawn and the struct nodes are reused. spaceBefore = 0 (already
    // started), same spaceAfter.
    return {
      usedHeight,
      // `remainderAtomics` replaces the original atomics, which index the
      // ORIGINAL run list, and sliceContent has re-based these onto the sliced
      // one. Carrying the originals forward puts an image at the wrong place,
      // or off the end where it vanishes at the column break — `TextElement`
      // records the same trap.
      remainder: new ListItemElement(remainder, this.marker, this.indent, this.opts,
        0, this.spaceAfter, this.holder, this.state, { ...this.layout, atomics: remainderAtomics }, this.alignMarkerToText),
      drew: true,
    };
  }
}

/** One non-text block of a list item: the item's indent, the item's marker and
 *  `/LBody`, wrapped around an arbitrary element. Delegates place and measure —
 *  it does not paginate its child, exactly as a quoted element does not.
 *  @internal */
class ListBlockElement implements FlowElement {
  /** Set on the list's first element only; a continuation never copies it. */
  clear?: FlowClear;

  constructor(
    private readonly inner: FlowElement,
    private readonly marker: ListMarker,
    private readonly indent: number,
    private readonly opts: NormalizedListOptions,
    private readonly holder: ListStructHolder,
    private readonly state: ItemState,
    public spaceBefore: number,
    public spaceAfter: number,
    private readonly alignMarkerToBlock: boolean,
  ) {}

  /** Forwarded to the element inside, as `cssframe.ts`'s `BoxElement` does
   *  (`kk3q`): a nest of decorators is then ONE callback, owned by the element
   *  that actually draws, so the `'squeezed'` every scaled level fires is one
   *  record rather than one per level. */
  get onCompromise(): ((how: Compromise) => void) | undefined {
    return this.inner.onCompromise;
  }

  set onCompromise(fn: ((how: Compromise) => void) | undefined) {
    this.inner.onCompromise = fn;
  }

  /** As {@link ListItemElement.indentFor} (`e1bp`), and for its reason: a
   *  nested list's further blocks carry the same cumulative indent. */
  private indentFor(width: number): number {
    return this.indent * insetScale(width, this.indent);
  }

  noteRefs(): NoteRef[] { return this.inner.noteRefs?.() ?? []; }
  headingSlot(): HeadingSlot | undefined { return this.inner.headingSlot?.(); }

  baselines(width: number) { return this.inner.baselines?.(width - this.indentFor(width)); }

  measure(ctx: MeasureContext): MeasureResult {
    const indent = this.indentFor(ctx.width);
    return this.inner.measure?.({ width: ctx.width - indent, availHeight: ctx.availHeight,
      fragmentHeight: ctx.fragmentHeight, tabOrigin: (ctx.tabOrigin ?? 0) + indent })
      ?? { usedHeight: 0, fits: false };
  }

  place(ctx: PlaceContext): PlaceResult {
    if (ctx.availHeight <= 0) return { usedHeight: 0, remainder: this, drew: false };
    ensureItemStruct(ctx, this.marker, this.holder, this.state);
    const indent = this.indentFor(ctx.width);
    const res = this.inner.place({
      ...ctx,
      x: ctx.x + indent,
      width: ctx.width - indent,
      tabOrigin: (ctx.tabOrigin ?? 0) + indent,
      // A block inside an item nests under /LBody, so a multi-paragraph item
      // reads as LI > LBody > P, P rather than as loose content.
      structParent: this.state.lbody ?? ctx.structParent,
    });
    if (res.drew && !this.state.markerDrawn) {
      const offset = this.alignMarkerToBlock ? this.inner.baselines?.(ctx.width - indent)?.[0] : undefined;
      drawMarkerOnce(ctx, this.marker, indent, this.opts, this.state, offset);
    }
    if (res.drew && indent < this.indent) this.onCompromise?.('squeezed');
    return wrapPlacementRemainder(res, tail => new ListBlockElement(tail, this.marker, this.indent, this.opts,
      this.holder, this.state, 0, this.spaceAfter, this.alignMarkerToBlock));
  }
}

/** One nested-list item. A bare string is a leaf item. */
export interface FlowListItem {
  /** The item's word-wrapped body text. A {@link TextRun} list mixes styles
   *  within the item; a bare string is one style throughout. Optional only when
   *  `blocks` is given — an item must have one or the other. */
  text?: FlowText;
  /** Boxes to place among THIS item's `text` — an image on the item's line.
   *
   *  Per ITEM rather than per list, because `beforeRun` indexes that item's own
   *  run list and nothing else. An item that is nothing but an image is
   *  legitimate: give it `text: []` and one atomic. */
  atomics?: FlowAtomic[];
  /** Draw a task-list checkbox for THIS item instead of the computed marker.
   *  Vector-drawn: WinAnsi has no ballot-box glyph. */
  marker?: 'checkbox' | 'checked';
  /** Draw THIS text as the item's marker, in place of the computed ordinal or
   *  bullet — a label computed elsewhere, as a Word document's `1.a)` is
   *  (`m2fp.5`). It is measured into the depth's marker width like any other
   *  marker; `''` draws none. `marker` (a task checkbox) still wins. */
  label?: string;
  /** Further block content for THIS item, built with the flow builders
   *  (`paragraph`, `codeBlock`, `quote`, `list`). Each is placed at the item's
   *  own indent, under its `/LBody`, and the item's marker is drawn by whichever
   *  of the item's elements draws first. */
  blocks?: FlowElement[];
  /** Sub-list nested under this item. */
  items?: FlowListNode[];
  /** Override ordered-ness of THIS item's sub-list. Default: inherit the parent. */
  ordered?: boolean;
  /** Override the marker glyph of THIS item's (unordered) sub-list (drawn as text). */
  bullet?: string;
  /** First ordinal of THIS item's (ordered) sub-list. Integer. Default 1. */
  start?: number;
  /** Override the body + marker font for THIS item. Default: the list font. */
  font?: AuthoringFont;
  /** Override the body + marker font size (points) for THIS item. > 0. Default: the list size. */
  fontSize?: number;
  /** Override the body + marker colour (RGB 0..1) for THIS item. Default: the list colour. */
  color?: [number, number, number];
  /** Override the body alignment for THIS item. Default: the list alignment. */
  align?: 'left' | 'center' | 'right' | 'justify';
  /** Override the body leading (points) for THIS item. >= 0. Default: the list leading. */
  leading?: number;
  /** Override the marker + body underline for THIS item. `false` switches the
   *  list-level value off. Default: the list value. */
  underline?: Decoration;
  /** Override the marker + body strikethrough for THIS item. Default: the list value. */
  strikethrough?: Decoration;
  /** Override the marker + body background for THIS item. Default: the list value. */
  background?: Background;
  /** Gap above THIS item, replacing the default (list spaceBefore at the first
   *  item, else 0). >= 0. */
  spaceBefore?: number;
  /** Gap below THIS item, replacing the default (list spaceAfter at the last
   *  item, else itemSpacing). >= 0. */
  spaceAfter?: number;
  /** Body indent (points from the list's left edge) for THIS item, replacing the
   *  per-depth auto/uniform indent. Affects only this item, not its descendants. */
  indent?: number;
  /** Override the list's tab stops for THIS item's body (v9j3.1). `false`
   *  switches them off. Default: the list value. */
  tabStops?: TabStop[] | false;
  /** Override the list's implicit stop interval for THIS item. */
  defaultTabInterval?: number;
}
/** A list node: a bare string leaf or a {@link FlowListItem} that may nest. */
export type FlowListNode = string | FlowListItem;

/** Per-sub-list marker configuration resolved during the tree walk. @internal */
interface SublistCfg { ordered: boolean; bulletOverride?: string; start: number }

/** Flatten the (possibly nested) `items` tree into a pre-order queue of
 *  {@link ListItemElement}s: per-depth cumulative indents (widest marker at each
 *  depth plus a marker gap, or the uniform `indent` override), chained struct
 *  holders so a sub-list's `/L` attaches under its parent item's `/LBody`, and a
 *  spacing post-pass over the flattened order. @internal */

/** Coerce/validate one raw node into a {@link FlowListItem}. @internal */
function validateNode(n: FlowListNode): FlowListItem {
  if (typeof n === 'string') return { text: n };
  if (typeof n !== 'object' || n === null)
    throw new TypeError('a list item must be a string or an object');
  if (n.text !== undefined && !(typeof n.text === 'string' || isTextRunList(n.text)))
    throw new TypeError('item.text must be a string or a run list');
  if (n.blocks !== undefined) {
    if (!Array.isArray(n.blocks)) throw new TypeError('item.blocks must be an array');
    for (const b of n.blocks) {
      if (typeof b !== 'object' || b === null || typeof (b as FlowElement).place !== 'function')
        throw new TypeError('each item.blocks entry must be a FlowElement (see the flow builders)');
    }
  }
  if (n.text === undefined && (n.blocks === undefined || n.blocks.length === 0))
    throw new TypeError('a list item must have text or blocks');
  // Shape only; `resolveAtomics` does the per-entry checking when the item is
  // built. An item whose text is `[]` and whose atomics hold one image is the
  // image-only item, so atomics are NOT a reason to require text.
  if (n.atomics !== undefined && !Array.isArray(n.atomics))
    throw new TypeError('item.atomics must be an array');
  if (n.marker !== undefined && n.marker !== 'checkbox' && n.marker !== 'checked')
    throw new TypeError("item.marker must be 'checkbox' or 'checked'");
  if (n.label !== undefined && typeof n.label !== 'string')
    throw new TypeError('item.label must be a string');
  if (n.items !== undefined && !Array.isArray(n.items))
    throw new TypeError('item.items must be an array');
  if (n.ordered !== undefined && typeof n.ordered !== 'boolean')
    throw new TypeError('item.ordered must be a boolean');
  if (n.bullet !== undefined && typeof n.bullet !== 'string')
    throw new TypeError('item.bullet must be a string');
  if (n.start !== undefined && !Number.isInteger(n.start))
    throw new TypeError('item.start must be an integer');
  if (n.font !== undefined && typeof n.font !== 'string')
    throw new TypeError('item.font must be a string');
  if (n.fontSize !== undefined && (!Number.isFinite(n.fontSize) || n.fontSize <= 0))
    throw new TypeError('item.fontSize must be a positive finite number');
  if (n.color !== undefined
      && (!Array.isArray(n.color) || n.color.length !== 3 || !n.color.every((c) => typeof c === 'number')))
    throw new TypeError('item.color must be an [r, g, b] number triple');
  if (n.align !== undefined && !['left', 'center', 'right', 'justify'].includes(n.align))
    throw new TypeError('item.align must be left, center, right, or justify');
  if (n.leading !== undefined && (!Number.isFinite(n.leading) || n.leading < 0))
    throw new TypeError('item.leading must be a non-negative finite number');
  if (n.indent !== undefined && (!Number.isFinite(n.indent) || n.indent < 0))
    throw new TypeError('item.indent must be a non-negative finite number');
  if (n.spaceBefore !== undefined && (!Number.isFinite(n.spaceBefore) || n.spaceBefore < 0))
    throw new TypeError('item.spaceBefore must be a non-negative finite number');
  if (n.spaceAfter !== undefined && (!Number.isFinite(n.spaceAfter) || n.spaceAfter < 0))
    throw new TypeError('item.spaceAfter must be a non-negative finite number');
  validateDecoration('item.underline', n.underline);
  validateDecoration('item.strikethrough', n.strikethrough);
  validateBackground('item.background', n.background);
  checkTabs(n);
  return n;
}

/** Merge an item's style overrides onto the list options. Returns `list`
 *  unchanged when the item sets no style field (uniform-list fast path, keeping
 *  output byte-identical to a plain string list). @internal */
function resolveItemOptions(list: NormalizedListOptions, item: FlowListItem): NormalizedListOptions {
  if (item.font === undefined && item.fontSize === undefined && item.color === undefined
      && item.align === undefined && item.leading === undefined
      && item.underline === undefined && item.strikethrough === undefined
      && item.background === undefined
      && item.tabStops === undefined && item.defaultTabInterval === undefined) {
    return list;
  }
  return {
    ...list,
    font: item.font ?? list.font,
    fontSize: item.fontSize ?? list.fontSize,
    color: item.color ?? list.color,
    align: item.align ?? list.align,
    leading: item.leading ?? list.leading,
    // `??`, not `||`: an item's `underline: false` is an override that switches
    // the list-level rule off, not an absent value to fall back from.
    underline: item.underline ?? list.underline,
    strikethrough: item.strikethrough ?? list.strikethrough,
    background: item.background ?? list.background,
    tabStops: item.tabStops === false ? undefined : item.tabStops ?? list.tabStops,
    defaultTabInterval: item.defaultTabInterval ?? list.defaultTabInterval,
  };
}

function buildListElements(
  items: FlowListNode[], options: FlowListOptions, htmlLayout?: ReadonlyMap<FlowListItem, HtmlListItemLayout>,
): FlowElement[] {
  if (!Array.isArray(items)) throw new TypeError('items must be an array');
  const o = normalizeListOptions(options);

  interface Planned {
    item: FlowListItem; marker: ListMarker; depth: number;
    holder: ListStructHolder; opts: NormalizedListOptions;
    state: ItemState; elements: (ListItemElement | ListBlockElement | typeof forcedPageBreak)[];
  }
  const planned: Planned[] = [];
  const maxWidthByDepth: number[] = [];

  const walk = (nodes: FlowListNode[], depth: number, cfg: SublistCfg, holder: ListStructHolder) => {
    nodes.forEach((raw, index) => {
      const item = validateNode(raw);
      const itemOpts = resolveItemOptions(o, item);
      // Per ITEM, against that item's own resolved body font. An item's
      // `blocks` are built by their own builders and report for themselves.
      if (item.text !== undefined)
        reportCoverage(item.text, itemOpts.font, !!itemOpts.hyphenate, options.onUndrawable);
      const marker: ListMarker = item.marker !== undefined
        ? {
          kind: 'shape',
          shape: item.marker,
          actualText: item.marker === 'checked' ? '☑' : '☐',
        }
        : item.label !== undefined
          ? { kind: 'text', text: item.label }
          : markerFor(cfg, index, depth);
      maxWidthByDepth[depth] =
        Math.max(maxWidthByDepth[depth] ?? 0, markerWidth(marker, itemOpts.fontSize, itemOpts.font));
      const p: Planned = {
        item, marker, depth, holder, opts: itemOpts,
        state: { markerDrawn: false }, elements: [],
      };
      planned.push(p);
      if (item.items && item.items.length > 0) {
        const childCfg: SublistCfg = {
          ordered: item.ordered ?? cfg.ordered,
          bulletOverride: item.bullet,
          start: item.start ?? 1,
        };
        const childHolder: ListStructHolder = { parentBody: () => p.state.lbody };
        walk(item.items, depth + 1, childCfg, childHolder);
      }
    });
  };
  walk(items, 0, { ordered: o.ordered, bulletOverride: o.bulletOverride, start: o.start }, {});

  // Per-depth cumulative indent (uniform step when indentOverride is set).
  const cumulative: number[] = [];
  let acc = 0;
  for (let d = 0; d < maxWidthByDepth.length; d++) {
    acc += o.indentOverride ?? (maxWidthByDepth[d] ?? 0) + o.markerGap;
    cumulative[d] = acc;
  }

  // Construct elements, then assign spacing in flattened (pre-order) order. An
  // item lowers to its text body (when it has one) followed by its blocks, all
  // sharing the item's indent, marker and struct nodes.
  for (const p of planned) {
    const indent = p.item.indent ?? cumulative[p.depth];
    if (p.item.text !== undefined) {
      const layout = htmlLayout?.get(p.item);
      p.elements.push(new ListItemElement(lowerNotes(p.item.text, p.opts.fontSize), p.marker, indent, p.opts, 0, 0,
        p.holder, p.state, {
          ...layout,
          atomics: layout?.atomics ?? resolveAtomics(rebaseForMarks(p.item.text, p.item.atomics)),
        }, htmlLayout !== undefined));
    }
    for (const b of p.item.blocks ?? []) {
      p.elements.push(isForcedPageBreak(b) ? b
        : new ListBlockElement(b, p.marker, indent, p.opts, p.holder, p.state,
          b.spaceBefore ?? 0, b.spaceAfter ?? 0, htmlLayout !== undefined));
    }
  }
  // The item-level gaps land on the item's first and last element; anything
  // between them keeps the spacing its own builder gave it.
  const listClear = normalizeClear(options.clear);
  planned.forEach((p, i) => {
    const body = p.elements.filter(el => 'spaceBefore' in el);
    if (body.length === 0) return;
    const first = body[0];
    const last = body[body.length - 1];
    first.spaceBefore = p.item.spaceBefore ?? (i === 0 ? o.spaceBefore : 0);
    last.spaceAfter = p.item.spaceAfter
      ?? (i === planned.length - 1 ? o.spaceAfter : o.itemSpacing);
    if (i === 0) first.clear = listClear;
  });
  return planned.flatMap((p) => p.elements);
}

/** Build the elements of a bullet or numbered list. The builder behind
 *  {@link Flow.AddList}. */
export function list(items: FlowListNode[], options: FlowListOptions = {}): FlowElement[] {
  return buildListElements(items, options);
}

/** @internal List items with layout options prepared by the HTML mapper. */
export function htmlList(
  items: FlowListItem[], options: FlowListOptions, layout: ReadonlyMap<FlowListItem, HtmlListItemLayout>,
): FlowElement[] {
  return buildListElements(items, options, layout);
}

/** Options for {@link Flow.AddImage}. All lengths are in points. */
export interface FlowImageOptions {
  /** Drawn width. Default: the column (region) width. Clamped down to the region
   *  width if larger (aspect preserved). > 0. */
  width?: number;
  /** Drawn height. Omitted/0 → auto from aspect ratio at the drawn width. >= 0. */
  height?: number;
  /** Override signature detection for JPEG, PNG, BMP or TIFF. Flow uses
   *  the first TIFF frame. Use Page.AddImage to select another frame. */
  format?: 'jpeg' | 'png' | 'bmp' | 'tiff';
  /** Horizontal alignment within the column. Default 'left'. */
  align?: 'left' | 'center' | 'right';
  /** Alt text for the `/Figure` when the flow is tagged. */
  alt?: string;
  /** Points inserted above the image (dropped at a column top). >= 0. Default 0. */
  spaceBefore?: number;
  /** Points inserted below the image (dropped at a column top). >= 0. Default 0. */
  spaceAfter?: number;
  /** Drop the image below the floats on the given side(s) before placing it.
   *  Default: none. */
  clear?: FlowClear;
}

/** Placement options for {@link Flow.AddFloatingBox}. The box's own
 *  `spacing` adds to both gaps. Set geometry on `Document.NewFloatingBox`. */
export interface FlowBoxOptions {
  /** Points inserted above the box (dropped at a column top). >= 0. Default 0. */
  spaceBefore?: number;
  /** Points inserted below the box (dropped at a column top). >= 0. Default 0. */
  spaceAfter?: number;
  /** Drop the box below the floats on the given side(s) before placing it.
   *  Default: none. */
  clear?: FlowClear;
}

/** An atomic raster image flow block. Sized lazily from the region
 *  width so `place` and `measure` agree; never splits across a column. @internal */
export class ImageElement implements FlowElement {
  private readonly iw: number;
  private readonly ih: number;

  constructor(
    private readonly built: BuiltImage,
    private readonly reqWidth: number | undefined,
    private readonly reqHeight: number | undefined,
    private readonly align: 'left' | 'center' | 'right',
    private readonly alt: string | undefined,
    readonly spaceBefore: number,
    readonly spaceAfter: number,
    readonly clear?: FlowClear,
  ) {
    this.iw = built.stream.dict.get('Width') as number;
    this.ih = built.stream.dict.get('Height') as number;
  }

  /** Drawn size for a given region width: default fills the region; an
   *  over-region width clamps down (requested aspect preserved).
   *
   *  `availHeight` is the HEIGHT sibling of that clamp (`zch2.16`), and it
   *  lives here rather than at a second site because one function answers "how
   *  big is this drawn" — two would let them disagree. It defaults to Infinity,
   *  so `measure` and `place` are byte-identical to before; only `shrinkToFit`
   *  passes a real budget, and the engine asks for that solely where the
   *  alternative is refusing the document. */
  private resolveSize(
    regionWidth: number, availHeight = Infinity,
  ): { drawW: number; drawH: number } {
    const baseW = this.reqWidth ?? regionWidth;
    const baseH = this.reqHeight !== undefined && this.reqHeight > 0
      ? this.reqHeight : baseW * (this.ih / this.iw);
    let drawW = baseW;
    let drawH = baseH;
    if (drawW > regionWidth) {
      const factor = regionWidth / drawW;
      drawW = regionWidth;
      drawH *= factor;
    }
    if (drawH > availHeight) {
      const factor = availHeight / drawH;
      drawH = availHeight;
      drawW *= factor;
    }
    return { drawW, drawH };
  }

  /** An image can always be scaled, which is what makes it the one element
   *  type that implements this. The replacement STATES the fitted size, so its
   *  own measure() and place() agree with the engine about what it occupies. */
  shrinkToFit(width: number, availHeight: number): FlowElement | undefined {
    if (!(width > 0) || !(availHeight > 0)) return undefined;
    const { drawW, drawH } = this.resolveSize(width, availHeight);
    if (!(drawW > 0) || !(drawH > 0)) return undefined;
    return new ImageElement(this.built, drawW, drawH, this.align, this.alt,
      this.spaceBefore, this.spaceAfter, this.clear);
  }

  measure(ctx: MeasureContext): { usedHeight: number; fits: boolean } {
    if (ctx.availHeight <= 0) return { usedHeight: 0, fits: false };
    const { drawH } = this.resolveSize(ctx.width);
    return drawH <= ctx.availHeight + 1e-9
      ? { usedHeight: drawH, fits: true }
      : { usedHeight: 0, fits: false };
  }

  place(ctx: PlaceContext): PlaceResult {
    if (ctx.availHeight <= 0) return { usedHeight: 0, remainder: this, drew: false };
    const { drawW, drawH } = this.resolveSize(ctx.width);
    if (drawH > ctx.availHeight + 1e-9) return { usedHeight: 0, remainder: this, drew: false };
    const offsetX = this.align === 'center' ? (ctx.width - drawW) / 2
      : this.align === 'right' ? ctx.width - drawW : 0;
    const fig = ctx.structParent
      ? ctx.structParent.Append('Figure', this.alt !== undefined ? { alt: this.alt } : undefined)
      : undefined;
    drawBuiltImage(ctx.doc, ctx.page, this.built,
      [ctx.x + offsetX, ctx.top - drawH, drawW, drawH], fig ? { tag: fig } : {});
    return { usedHeight: drawH, remainder: null, drew: true };
  }
}

/** An in-flow {@link FloatingBox}: it consumes the full vertical band it needs
 *  and excludes nothing, so no text wraps beside it. Contrast the side float
 *  ({@link Flow.AddFloatBox}), which narrows the channel and needs the
 *  floatstack band bookkeeping. @internal */
class BoxElement implements FlowElement {
  constructor(
    private readonly box: FloatingBox,
    readonly spaceBefore: number,
    readonly spaceAfter: number,
    readonly clear?: FlowClear,
  ) {}

  measure(ctx: MeasureContext): { usedHeight: number; fits: boolean } {
    if (ctx.availHeight <= 0) return { usedHeight: 0, fits: false };
    const h = this.box.measure();
    return h <= ctx.availHeight + 1e-9
      ? { usedHeight: h, fits: true }
      : { usedHeight: 0, fits: false };
  }

  place(ctx: PlaceContext): PlaceResult {
    if (ctx.availHeight <= 0) return { usedHeight: 0, remainder: this, drew: false };
    const h = this.box.measure();
    // Atomic: a box too tall for what is left moves whole to the next column.
    // Splitting a callout across a column boundary reads as a rendering fault,
    // whereas a short column reads as layout — and the box's chrome (its border
    // and background) has no defined way to continue.
    if (h > ctx.availHeight + 1e-9) return { usedHeight: 0, remainder: this, drew: false };
    this.box.paintAt(ctx.page, ctx.x, ctx.top, ctx.structParent);
    return { usedHeight: h, remainder: null, drew: true };
  }
}

/** Validate `options`, embed the image, and build one {@link ImageElement}. @internal */
function buildImageElement(data: Uint8Array, o: FlowImageOptions): FlowElement {
  if (o.width !== undefined && (!Number.isFinite(o.width) || o.width <= 0))
    throw new TypeError('image width must be a positive finite number');
  if (o.height !== undefined && (!Number.isFinite(o.height) || o.height < 0))
    throw new TypeError('image height must be a non-negative finite number');
  const align = o.align ?? 'left';
  if (align !== 'left' && align !== 'center' && align !== 'right')
    throw new TypeError("align must be 'left', 'center', or 'right'");
  if (o.alt !== undefined && typeof o.alt !== 'string')
    throw new TypeError('alt must be a string');
  const { spaceBefore, spaceAfter } = normalizeSpacing(o);
  const built = buildImageXObject(data, o.format);
  return new ImageElement(built, o.width, o.height, align, o.alt, spaceBefore, spaceAfter,
    normalizeClear(o.clear));
}

/** Build a JPEG, PNG, BMP or TIFF block using default image limits.
 *  The builder behind {@link Flow.AddImage}. */
export function image(data: Uint8Array, options: FlowImageOptions = {}): FlowElement[] {
  return [buildImageElement(data, options)];
}

/** Sentinel enqueued by {@link Flow.AddColumnBreak}. @internal */
interface ColumnBreak { readonly kind: 'column-break'; }
/** A floating box enqueued by {@link Flow.AddFloatBox}. @internal */
interface FloatItem { readonly kind: 'float'; readonly box: FloatContent; readonly side: 'left' | 'right'; }
type FlowItem = FlowElement | ColumnBreak | FloatItem;
function isBreak(item: FlowItem): item is ColumnBreak {
  return (item as ColumnBreak).kind === 'column-break';
}
function isFloat(item: FlowItem): item is FloatItem {
  return (item as FloatItem).kind === 'float';
}
function isContinuedOverlay(item: FlowItem): item is FlowElement & { readonly [pageOverlay]: 'continue' | 'after' } {
  const kind = (item as FlowElement)[pageOverlay];
  return kind === 'continue' || kind === 'after';
}

/** The float a queue item carries: an explicit FloatItem (AddFloatBox) or an
 *  ordinary element with a marker (a CSS float). Undefined for anything that
 *  places in flow. One lookup, so the engine has ONE float branch. @internal */
function floatOf(item: FlowItem): { content: FloatContent; side: 'left' | 'right' } | undefined {
  if (isFloat(item)) return { content: item.box, side: item.side };
  const f = (item as FlowElement).float;
  return f === undefined ? undefined : { content: f.content, side: f.side };
}

/** A flow layout container. Create via {@link Document.NewFlow}. Queue content
 *  with {@link AddParagraph}/{@link AddColumnBreak}, then call {@link Render} to
 *  append the laid-out pages to the document. */
export class Flow {
  private readonly geometry: Geometry;
  private readonly items: FlowItem[] = [];
  private readonly tagged: boolean;
  private readonly lang?: string;
  private readonly keepHeadingsWithNext: boolean;
  private readonly hyphenate?: HyphenationOptions;
  private readonly tabStops?: TabStop[];
  private readonly defaultTabInterval?: number;
  private readonly footOpts: ResolvedNoteOptions;
  private readonly endOpts: ResolvedNoteOptions;
  private rendered = false;
  private readonly onPage?: (page: Page, index: number) => void;
  private readonly onRendered?: (pages: Page[]) => void;
  private readonly headingLevels?: ResolvedHeadingLevel[];

  constructor(private readonly doc: Document, options?: FlowOptions) {
    this.geometry = normalizeFlowOptions(options);
    if (options?.tagged !== undefined && typeof options.tagged !== 'boolean')
      throw new TypeError('tagged must be a boolean');
    this.tagged = options?.tagged ?? false;
    // Validated here rather than in normalizeFlowOptions, which returns Geometry
    // — page and column measurements only, and it never sees `tagged`. The
    // cross-check belongs where both values are in hand.
    if (options?.lang !== undefined) {
      if (typeof options.lang !== 'string' || options.lang === '')
        throw new TypeError('lang must be a non-empty string');
      if (!this.tagged)
        throw new TypeError('lang requires tagged: true — an untagged flow has no /Sect to carry it');
    }
    this.lang = options?.lang;
    if (options?.onPage !== undefined && typeof options.onPage !== 'function')
      throw new TypeError('onPage must be a function');
    if (options?.onRendered !== undefined && typeof options.onRendered !== 'function')
      throw new TypeError('onRendered must be a function');
    this.onPage = options?.onPage;
    this.onRendered = options?.onRendered;
    if (options?.headingNumbering !== undefined) this.headingLevels = resolveHeadingNumbering(options.headingNumbering);
    if (options?.keepHeadingsWithNext !== undefined && typeof options.keepHeadingsWithNext !== 'boolean')
      throw new TypeError('keepHeadingsWithNext must be a boolean');
    this.keepHeadingsWithNext = options?.keepHeadingsWithNext ?? true;
    this.footOpts = normalizeNoteOptions(options?.footnotes, 'footnote');
    this.endOpts = normalizeNoteOptions(options?.endnotes, 'endnote');
    if (options?.hyphenate !== undefined) {
      resolveHyphenation(options.hyphenate, options.lang);
      this.hyphenate = options.hyphenate.lang === undefined && options.lang !== undefined
        ? { ...options.hyphenate, lang: options.lang } : options.hyphenate;
    }
    if (options?.tabStops !== undefined || options?.defaultTabInterval !== undefined) {
      if (options.tabStops === undefined) throw new TypeError('defaultTabInterval requires tabStops');
      resolveTabStops(options.tabStops, options.defaultTabInterval);
      this.tabStops = options.tabStops;
      this.defaultTabInterval = options.defaultTabInterval;
    }
  }

  /** An element's options with the flow's tab-stop default applied (v9j3.1):
   *  its own value wins, `false` included. */
  private withTabs<T extends { tabStops?: TabStop[] | false; defaultTabInterval?: number }>(o: T): T {
    if (o.tabStops !== undefined || this.tabStops === undefined) return o;
    return {
      ...o, tabStops: this.tabStops,
      ...(o.defaultTabInterval === undefined && this.defaultTabInterval !== undefined
        ? { defaultTabInterval: this.defaultTabInterval } : {}),
    };
  }

  /** An element's options with the flow's hyphenation default applied (v9j3.2):
   *  its own value wins, `false` included; a value without `lang` takes the
   *  flow's. */
  private withHyphenation<T extends { hyphenate?: HyphenationOptions | false }>(o: T): T {
    if (o.hyphenate === false) return o;
    if (o.hyphenate === undefined) return this.hyphenate ? { ...o, hyphenate: this.hyphenate } : o;
    return o.hyphenate.lang === undefined && this.lang !== undefined
      ? { ...o, hyphenate: { ...o.hyphenate, lang: this.lang } } : o;
  }

  /** Append a word-wrapped paragraph. Chainable. */
  AddParagraph(text: FlowText, options: FlowParagraphOptions = {}): this {
    this.items.push(...paragraph(text, this.withTabs(this.withHyphenation(options))));
    return this;
  }

  /** Append a word-wrapped heading. `level` is an integer 1..6, driving a default
   *  font size (24/18/14/12/10/8) and a Helvetica-Bold default, both overridable
   *  via `options`, and (when the flow is tagged) the `/H1`..`/H6` structure type.
   *  Chainable. */
  AddHeading(level: number, text: FlowText, options: FlowHeadingOptions = {}): this {
    this.items.push(...heading(level, text, this.withTabs(options)));
    return this;
  }

  /** Append a bullet (default) or numbered (`{ ordered: true }`) list. Each
   *  string in `items` is one word-wrapped item; the marker is drawn once even
   *  when an item spans a column/page boundary. Empty array is a no-op. Items may
   *  nest: pass `{ text, items: [...] }` for a sub-list — sub-lists indent per
   *  depth, ordered numbering restarts per level, and unordered markers cycle
   *  • ◦ ▪ (drawn as vector shapes). An item's `ordered`/`bullet`/`start` override
   *  its own sub-list. Chainable. */
  AddList(items: FlowListNode[], options: FlowListOptions = {}): this {
    this.items.push(...list(items, this.withTabs(this.withHyphenation(options))));
    return this;
  }

  /** Append JPEG, PNG, BMP or TIFF bytes as one block. By default the image
   *  fills the available width at its natural aspect ratio. It moves whole
   *  to a fresh column when necessary and scales down if still too tall.
   *  Uses default image limits even on a document with custom limits (zy7y).
   *  Returns this flow. */
  AddImage(data: Uint8Array, options: FlowImageOptions = {}): this {
    this.items.push(...image(data, options));
    return this;
  }

  /** Append a horizontal rule — a section divider, and Markdown's thematic
   *  break. Atomic: it never splits across a column. Chainable. */
  AddRule(options: FlowRuleOptions = {}): this {
    this.items.push(...rule(options));
    return this;
  }

  /** Append a preformatted code block. Indentation and line breaks are
   *  preserved; a line too wide for the column wraps rather than running off the
   *  page. Splits between source lines across a column. Chainable. */
  AddCodeBlock(text: string, options: FlowCodeOptions = {}): this {
    this.items.push(...codeBlock(text, options));
    return this;
  }

  /** Append a block quote: the given elements, indented behind a gutter bar.
   *  Build the elements with the flow builders (`paragraph`, `list`,
   *  `codeBlock`, `quote` itself for a nested quote). Each child paginates on its
   *  own, so a long quote flows across columns and its bar follows. Chainable. */
  AddQuote(blocks: FlowElement[], options: FlowQuoteOptions = {}): this {
    this.items.push(...quote(blocks, options));
    return this;
  }

  /** @internal Append already-built elements. The seam AddMarkdown and AddHtml
   *  use internally, exposed so a float can be driven from a hand-built
   *  FloatContent with no CSS stack in the way. */
  AddElements(elements: FlowElement[]): this {
    if (!Array.isArray(elements)) throw new TypeError('elements must be an array');
    this.items.push(...elements);
    return this;
  }

  /** Append a table built with `createTable`. Keep rows connected by a span
   *  together across columns and pages. Repeat leading rows when they fit
   *  with new content. A tagged flow keeps one `Table` across all slices.
   *  Returns this flow. */
  AddTable(t: TableBuilder, options: FlowTableOptions = {}): this {
    this.items.push(...table(t, options));
    return this;
  }

  /** Append CommonMark text or a parsed tree. Use `{ gfm: true }` on text
   *  to include tables, task items, strikethrough, autolinks and footnotes.
   *  The blocks paginate and tag alongside other content in this flow.
   *
   *  Returns `{ skipped }` for mapping diagnostics such as omitted raw HTML.
   *  Pass `onSkipped` to receive placement warnings during {@link Render}. */
  AddMarkdown(src: string | MdDocument, options: MarkdownFlowOptions = {}): MarkdownResult {
    return runOperation('AddMarkdown', options, (context) => this.addMarkdownSteps(src, options, context));
  }

  /** Cooperatively yield between work units of {@link AddMarkdown}.
   *  Cancellation leaves completed edits; do not mutate the document while pending. */
  AddMarkdownAsync(src: string | MdDocument, options: MarkdownFlowOptions = {}): Promise<MarkdownResult> {
    return runOperationAsync('AddMarkdown', options, (context) => this.addMarkdownSteps(src, options, context));
  }

  /** @internal Delegate in the parent operation's captured control context. */
  *addMarkdownSteps(src: string | MdDocument, options: MarkdownFlowOptions, context: OperationContext): OperationSteps<MarkdownResult> {
    // (v9j3.2) The flow's hyphenation default reaches Markdown it adds.
    // The same rule as AddParagraph and AddList: its own value wins, false
    // included, and one without a lang takes the flow's (v9j3.2 review).
    const h = this.withHyphenation(options);
    // A GFM note body is mapped at the flow's own note size unless the style
    // states one, so the gutter mark the engine draws matches it (v9j3.3.1).
    const own = (h.footnotePlacement === 'end' ? this.endOpts : this.footOpts).fontSize;
    const o = h.style?.footnoteSize !== undefined ? h : { ...h, style: { ...h.style, footnoteSize: own } };
    const { elements, skipped } = (yield* markdownElementsSteps(src, o, context));
    this.items.push(...elements);
    return { skipped };
  }

  /** Append an HTML document: it is parsed (HTML5), styled through the CSS
   *  cascade, laid out as a box tree and lowered onto flow elements, so the
   *  result paginates, tags and mixes with hand-built content like any other
   *  flow.
   *
   *  The column width determines CSS percentages at import. Text wraps
   *  against the available width during placement, including any space
   *  reserved for floats. A forced page break advances to a new page
   *  even if another column is available. The HTML title leaves this
   *  document's metadata unchanged.
   *
   *  The result contains `skipped` for constructs dropped or degraded during
   *  import and `unsupported` for CSS declarations the cascade could not use.
   *  Set `options.onNotRendered` to collect additional placement reports
   *  during `Render`. */
  AddHtml(src: string | HtmlDocument, options: HtmlFlowOptions = {}): HtmlFlowResult {
    return runOperation('AddHtml', options, (context) => this.addHtmlSteps(src, options, context));
  }

  /** Cooperatively yield between work units of {@link AddHtml}.
   *  Cancellation leaves completed edits; do not mutate the document while pending. */
  AddHtmlAsync(src: string | HtmlDocument, options: HtmlFlowOptions = {}): Promise<HtmlFlowResult> {
    return runOperationAsync('AddHtml', options, (context) => this.addHtmlSteps(src, options, context));
  }

  /** @internal Delegate in the parent operation's captured control context. */
  *addHtmlSteps(src: string | HtmlDocument, options: HtmlFlowOptions, context: OperationContext): OperationSteps<HtmlFlowResult> {
    const { elements, skipped, unsupported } =
      (yield* htmlElementsSteps(this.doc, src, this.geometry.columnWidth, options, context));
    this.items.push(...elements);
    return { skipped, unsupported };
  }

  /** Append .docx bytes to this flow. Page and column breaks advance a
   *  column. The flow keeps its own geometry and note numbering. Inspect
   *  skipped for import issues and set onSkipped to hear about placement
   *  compromises during Render. The returned array stays unchanged. */
  AddDocx(src: Uint8Array | OpenedDocxSource, options: DocxFlowOptions = {}): DocxFlowResult {
    return runOperation('AddDocx', options, (context) => this.addDocxSteps(src, options, context));
  }

  /** Cooperatively yield between work units of {@link AddDocx}.
   *  Cancellation leaves completed edits; do not mutate the document while pending. */
  AddDocxAsync(src: Uint8Array | OpenedDocxSource, options: DocxFlowOptions = {}): Promise<DocxFlowResult> {
    return runOperationAsync('AddDocx', options, (context) => this.addDocxSteps(src, options, context));
  }

  /** @internal Delegate in the parent operation's captured control context. */
  *addDocxSteps(src: Uint8Array | OpenedDocxSource, options: DocxFlowOptions, context: OperationContext): OperationSteps<DocxFlowResult> {
    const { segments, skipped, notes, cited } = (yield* docxElementsSteps(this.doc, src, this.geometry.columnWidth, options, context));
    segments.forEach((els, k) => {
      if (k > 0) this.AddColumnBreak();
      this.items.push(...els);
    });
    // Word's numbering applies through doc.AddDocx, which builds the flow from
    // it; a flow built otherwise keeps its own and says so (v9j3.3.2).
    const extra: DocxSkipped[] = [];
    if (cited) {
      const same = (w: ResolvedNoteOptions, mine: ResolvedNoteOptions): boolean =>
        w.format === mine.format && w.start === mine.start && w.restart === mine.restart;
      if (!same(normalizeNoteOptions(notes.footnotes, 'footnote'), this.footOpts))
        extra.push({ name: 'w:footnotePr', count: 1, kind: 'degraded' });
      if (!same(normalizeNoteOptions(notes.endnotes, 'endnote'), this.endOpts))
        extra.push({ name: 'w:endnotePr', count: 1, kind: 'degraded' });
    }
    // SkipLog's order (name, then kind). No merge is needed: neither name is
    // one the mapper reports. Not wmlflow.ts's mergeSkipped: it imports this module.
    return { skipped: extra.length === 0 ? skipped : [...skipped, ...extra].sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : a.kind < b.kind ? -1 : a.kind > b.kind ? 1 : 0)) };
  }

  /** Force the following content to start in the next column (next page if in
   *  the last column). Chainable. */
  AddColumnBreak(): this {
    this.items.push({ kind: 'column-break' });
    return this;
  }

  /** Restart note numbering here (v9j3.3.2): the next footnote (or endnote, or
   *  both when `kind` is omitted) takes its kind's `start` again — Word's
   *  "restart each section". Draws nothing and takes no room. Chainable. */
  RestartNotes(kind?: 'footnote' | 'endnote'): this {
    this.items.push(noteRestart(kind));
    return this;
  }

  /** Float `box` at a column edge. Following text wraps beside it, leaving
   *  `box.spacing` points between the box and the text. A box that needs
   *  more height waits for the next column while later text can pass it.
   *  Tags follow drawing order. Render throws if even an
   *  empty column is too short. See {@link AddFloatingBox} for a block. */
  AddFloatBox(box: FloatingBox, side: 'left' | 'right'): this {
    if (side !== 'left' && side !== 'right') throw new TypeError("side must be 'left' or 'right'");
    this.items.push({ kind: 'float', box, side });
    return this;
  }

  /** Place a fixed-width block. Following text starts below it. Use
   *  `clear: 'both'` to start below earlier side floats too. Without clearance
   *  a wide box can overlap a float or extend past the column edge.
   *  The box moves whole to the next column when space runs out. A box
   *  taller than an empty column can extend below the bottom margin.
   *  Its `spacing` adds to the flow and block gaps between elements. */
  AddFloatingBox(box: FloatingBox, options: FlowBoxOptions = {}): this {
    if (!(box instanceof FloatingBox))
      throw new TypeError('box must be a FloatingBox (see Document.NewFloatingBox)');
    const { spaceBefore, spaceAfter } = normalizeSpacing(options);
    this.items.push(new BoxElement(
      box, spaceBefore + box.spacing, spaceAfter + box.spacing, normalizeClear(options.clear)));
    return this;
  }

  /** Lay out the queued content, appending fresh pages at the end of the
   *  document, and return those pages in order. A pre-aborted signal leaves
   *  this flow reusable. Once layout starts the flow is consumed, even if a
   *  progress callback throws or cancels. See {@link RenderAsync} for timers. */
  Render(options: OperationControlOptions = {}): Page[] {
    return runOperation('Render', options, (context) => this.renderSteps(context));
  }

  /** Cooperatively yield between work units of {@link Render}.
   *  Cancellation leaves completed edits; do not mutate the document while pending. */
  RenderAsync(options: OperationControlOptions = {}): Promise<Page[]> {
    return runOperationAsync('Render', options, (context) => this.renderSteps(context));
  }

  /** @internal Delegate within a parent operation without creating new controls. */
  *renderSteps(context: OperationContext): OperationSteps<Page[]> {
    if (this.rendered) throw new Error('Flow already rendered');
    this.rendered = true;
    const g = this.geometry;
    const pages: Page[] = [];
    const ensurePage = (idx: number): Page => {
      while (pages.length <= idx) {
        const page = this.doc.AddPage(g.format).page;
        pages.push(page);
        if (this.onPage !== undefined) {
          const cb = this.onPage, i = pages.length - 1;
          this.decorate(() => cb(page, i));
        }
      }
      return pages[idx];
    };

    const structParent = this.tagged
      ? this.doc.CreateStructTree().Append('Sect')
      : undefined;
    if (structParent !== undefined && this.lang !== undefined) structParent.Lang = this.lang;
    // Note IDs avoid what /IDTree already holds; registered once, at the end.
    const structRoot = structParent !== undefined ? this.doc.GetStructTree()! : undefined;
    const takenNoteIds = structRoot !== undefined ? takenIds(this.doc, structRoot.Dict) : new Set<string>();
    const noteIdEntries: Array<[string, PdfRef]> = [];

    if (this.headingLevels !== undefined) numberHeadings(this.items, this.headingLevels);
    const queue: FlowItem[] = [];
    const repeatedOverlays: FlowElement[] = [];
    const overlays = new Map<number, FlowElement[]>();
    const lateOverlays = new Map<number, FlowElement[]>();
    const deferOverlay = (index: number, element: FlowElement, queue = overlays): void => {
      const pending = queue.get(index);
      if (pending === undefined) queue.set(index, [element]);
      else pending.push(element);
    };
    const printArea = {
      x: g.contentLeft, top: g.contentTop,
      width: g.columns * g.columnWidth + (g.columns - 1) * g.columnGap,
      height: g.columnHeight, columns: g.columns, pageAt: ensurePage,
    };
    let breakDestination = -1;
    const printPlacement = (index: number) => ({
      pageArea: {
        ...printArea, index, previous: breakDestination === index
          ? { ...printArea, page: ensurePage(index - 1) } : undefined,
      },
      deferOverlay: (element: FlowElement) => deferOverlay(index + 1, element),
    });
    for (const item of this.items) {
      const element = item as FlowElement;
      const overlay = element[pageOverlay];
      if (overlay === 'repeat') repeatedOverlays.push(element);
      else queue.push(item);
    }
    let pageIdx = 0;
    let lastPageBreak = -1;
    const seenHtmlStarts = new WeakSet<object>();
    let col = 0;
    let colTop = g.contentTop;
    let atColumnStart = true;
    let inFlowStarted = false;
    let sharedFloatStart = false;
    let skipFloatRetryGap = false;
    let innerClearanceRetry: { top: number; limit: number } | undefined;
    let pendingSpaceAfter = 0; // spaceAfter of the last fully-placed element in this column
    // Floats active in the current column: left and right concurrently, stacked
    // vertically per side. `band` is the horizontal space to avoid; `bottom` the
    // y the box reaches down to.
    let floats: ActiveFloat[] = [];
    // Floats deferred from a column that ran out of room, re-queued at the top
    // of the next one.
    // Floats deferred to the next column. FlowItem rather than FloatItem since
    // zch2.10: a CSS float is an ordinary element carrying a marker.
    let pending: FlowItem[] = [];

    // Number every note once, in queue (= Add) order, BEFORE anything is
    // measured — so a mark's width never changes after a line was measured
    // (v9j3.3). A flow citing no note leaves `notes` undefined and takes
    // exactly the path it always did: that is the byte-identity argument.
    const noteLinks = new NoteLinks(this.doc);
    const numberer = new NoteNumberer(this.footOpts, this.endOpts,
      (t, fontSize) => paragraph(t, { fontSize }), noteLinks);
    try {
    for (const it of queue) {
      if (isNoteRestart(it)) { numberer.restart(it.noteRestart); continue; }
      if (isBreak(it)) continue;
      const refs = (it as FlowElement).noteRefs?.() ?? [];
      if (refs.length === 0) continue;
      if (floatOf(it) !== undefined)
        throw new UnsupportedFeatureError('footnotes and endnotes inside a float are not supported');
      for (const r of refs) numberer.assign(r);
    }
    const notes = numberer.any ? new NoteColumn(this.footOpts, g.columnWidth) : undefined;
    // restart: 'page' (v9j3.3.2): footnotes placed on the current page, and
    // every reference already committed, whose number is final.
    const pageRestart = this.footOpts.restart === 'page';
    const committed = new Set<NoteRef>();
    let countPage = -1;
    let countOnPage = 0;
    const renumberForPage = (el: FlowElement): void => {
      let n = this.footOpts.start + (countPage === pageIdx ? countOnPage : 0);
      for (const r of el.noteRefs?.() ?? []) {
        if (r.kind !== 'footnote' || committed.has(r)) continue;
        numberer.renumber(r, n);
        if (r.repeatOf === undefined && r.note.mark === undefined) n++;
      }
    };
    const endnoteRefs: NoteRef[] = [];
    // The column bottom as content sees it: raised by the footnote area.
    const effBottom = (): number => g.contentBottom + (notes?.footHeight() ?? 0);
    // The foot height `settleBudget` reasons with: Infinity when the feet
    // would rise above an active float's bottom — the area spans the whole
    // column and would overprint the float (review #4).
    const footFor = (rs: NoteRef[]): number => {
      const h = notes!.footHeight(rs);
      const floor = floats.reduce((m, fl) => Math.min(m, fl.bottom), Infinity);
      return g.contentBottom + h > floor + 1e-9 ? Infinity : h;
    };
    const closeColumn = (): void => {
      if (notes === undefined || notes.empty) return;
      notes.paint({
        doc: this.doc, page: ensurePage(pageIdx), x: columnX(g, col), penY: colTop,
        contentBottom: g.contentBottom, structParent, columnEmpty: atColumnStart,
      });
    };

    // Endnotes and CSS forced page breaks skip the remaining columns.
    let forcePage = false;
    // The ONE place a placed element's references are committed: tagged, held
    // for this column's foot (footnotes) or queued (endnotes). Every path that
    // places an element runs through it, or a note is silently lost.
    const commitRefs = (refs: readonly NoteRef[]): void => {
      if (refs.length === 0) return;
      for (const r of refs) {
        committed.add(r);
        if (r.kind !== 'footnote' || r.repeatOf !== undefined || r.note.mark !== undefined) continue;
        if (countPage !== pageIdx) { countPage = pageIdx; countOnPage = 0; }
        countOnPage++;
      }
      if (structParent !== undefined) {
        // A repeated citation is the same note: tagged once, by its first.
        for (const r of refs) {
          if (r.repeatOf !== undefined) continue;
          tagNote(r, structParent, nextNoteId(r.kind, takenNoteIds));
          noteIdEntries.push([r.id!, r.noteTag!.Ref!]);
        }
      }
      notes!.commit(refs);
      for (const r of refs) if (r.kind === 'endnote' && r.repeatOf === undefined) endnoteRefs.push(r);
    };

    const advanceColumn = () => {
      closeColumn();
      if (forcePage) { col = g.columns - 1; forcePage = false; }
      col++;
      if (col >= g.columns) { col = 0; pageIdx++; }
      colTop = g.contentTop;
      atColumnStart = true;
      inFlowStarted = false;
      sharedFloatStart = false;
      skipFloatRetryGap = false;
      innerClearanceRetry = undefined;
      pendingSpaceAfter = 0;
      floats = [];
      // Carried floats lead the new column — ahead of any remainder a caller
      // re-queued just before calling us, so its text wraps beside them.
      if (pending.length > 0) { queue.unshift(...pending); pending = []; }
    };

    // The outer loop runs the placement loop a second time for the endnotes,
    // which are ordinary flow content once queued (v9j3.3).
    let endnotesQueued = false;
    for (;;) {
    let completedlayout = 0;
  while (queue.length > 0 || pending.length > 0) {
    operationUnit: {
      // Only carried floats left: open the column they were deferred to. The
      // loop condition guarantees `pending` is non-empty here, so advanceColumn
      // always re-queues work and this cannot spin.
      if (queue.length === 0) { advanceColumn(); break operationUnit; }
      const item = queue[0];
      if (isBreak(item)) { queue.shift(); advanceColumn(); break operationUnit; }
      if (isForcedPageBreak(item)) {
        queue.shift();
        if (item === leadingFloatPageBreak && col === 0 && atColumnStart && lastPageBreak !== pageIdx)
          break operationUnit;
        if (col !== 0 || !atColumnStart || lastPageBreak === pageIdx) {
          forcePage = true;
          advanceColumn();
          ensurePage(pageIdx);
          breakDestination = pageIdx;
        }
        lastPageBreak = pageIdx;
        break operationUnit;
      }
      if (isNoteRestart(item)) { queue.shift(); break operationUnit; }
      if (isContinuedOverlay(item)) {
        // Anchor to the page reached by the queue, then paint after layout so
        // later in-flow anchors can supply a static position.
        queue.shift();
        deferOverlay(pageIdx, item, item[pageOverlay] === 'after' ? lateOverlays : overlays);
        break operationUnit;
      }

      // Clear the floats the pen has passed.
      floats = pruneFloats(floats, colTop);
      // A float, whether an explicit FloatItem or an element carrying a marker.
      // The plan is computed BEFORE the branch is entered, so a degradable
      // float that cannot fit an empty column falls through to ordinary
      // placement below instead of continuing down the float path.
      const startMargin = seenHtmlStarts.has(item) ? undefined : htmlStartMargins.get(item);
      if (startMargin !== undefined) seenHtmlStarts.add(item);
      // Carried floats can occupy the new page before its first in-flow box.
      const afterBreak = !inFlowStarted && col === 0 && lastPageBreak === pageIdx;
      const leadingFloat = htmlLeadingFloatPlacement.get(item);
      const sharedBreakMargin = afterBreak && atColumnStart ? leadingFloat?.breakMargin : undefined;
      const forcedMargin = afterBreak ? sharedBreakMargin ?? htmlPageBreakMargins.get(item) : undefined;
      const atLeadingMargin = atColumnStart || forcedMargin !== undefined;
      const leadingMargin = forcedMargin ?? (atColumnStart ? startMargin?.margin ?? 0 : 0);
      const usesSharedStart = atColumnStart && forcedMargin === undefined && startMargin?.sharedWithFloats === true;
      // Apply the leading margin to this fragment only. An automatic
      // advance offers a full column when the margin takes up the room.
      if (leadingMargin > 0 && colTop - leadingMargin <= effBottom()) {
        ensurePage(pageIdx);
        advanceColumn();
        break operationUnit;
      }

      const fl = floatOf(item);
      let floatPlan: { penTop: number; paintTop: number; height: number } | undefined;
      if (fl !== undefined) {
        const box = fl.content;
        const h = box.measure();
        const gap = atLeadingMargin ? leadingMargin
          : pendingSpaceAfter + g.paragraphSpacing + box.spacing;
        const naturalTop = colTop - gap;
        const floatTop = naturalTop - (leadingFloat?.topInset ?? 0);
        // Never share a side; sit beside an opposing float only when the box
        // still fits the channel it leaves.
        const boxTop = resolveFloatTop(
          floats, fl.side, box.width, box.spacing, floatTop, g.columnWidth);
        // A float placed at its starting edge spends the leading gap. The
        // in-flow frame still spends its own inset when the first child places.
        const penTop = boxTop === floatTop ? naturalTop : colTop;
        // The initial HTML float starts with its margin box at the pen. Its
        // own top margin lowers the paint and band bottom together.
        const floatMargin = sharedBreakMargin !== undefined || (atColumnStart && startMargin !== undefined && forcedMargin === undefined)
          ? htmlPageBreakMargins.get(item) ?? 0 : 0;
        const paintTop = boxTop - floatMargin;
        const tallerThanColumn = h > g.columnHeight + 1e-9 && box.splitPaint !== undefined;
        if (paintTop - h >= effBottom() - 1e-9) {
          floatPlan = { penTop, paintTop, height: h };
        } else if ((leadingMargin > 0 || floatMargin > 0) && (!tallerThanColumn || paintTop <= effBottom())) {
          ensurePage(pageIdx);
          advanceColumn();
          break operationUnit;
        } else {
          // A float too tall for a full column can start in the available
          // space here. A shorter one waits for a fresh column.
          let splitHeight = 0;
          let splitTail: FlowElement | undefined;
          if (box.splitPaint !== undefined && (atColumnStart || tallerThanColumn) && paintTop > effBottom()) {
            const page = ensurePage(pageIdx);
            const boxX = fl.side === 'left'
              ? columnX(g, col)
              : columnX(g, col) + g.columnWidth - box.width;
            const s = box.splitPaint(
              page, boxX, paintTop, paintTop - effBottom(), fl.side, structParent, printPlacement(pageIdx));
            splitHeight = s.height;
            splitTail = s.tail;
          }
          if (splitHeight > 0) {
            // The band comes from what was PAINTED. After a split that differs
            // from `h`, and reading `h` narrows the channel past the column
            // bottom for every element below.
            floats.push({
              side: fl.side, band: box.width + box.spacing, bottom: paintTop - splitHeight,
            });
            colTop = penTop;
            sharedFloatStart ||= usesSharedStart;
            atColumnStart = false;
            pendingSpaceAfter = 0;
            queue.shift();
            // The tail leads the next column through the same `pending`
            // mechanism a deferred float already uses. It is accepted only
            // when something was painted, so it is strictly shorter than what
            // produced it and the split terminates.
            if (splitTail !== undefined) pending.push(splitTail);
            break operationUnit;
          }
          if (!atColumnStart) {
            pending.push(item);
            queue.shift();
            break operationUnit;
          }
          // splitPaint absent, or it painted nothing because the content
          // cannot fragment at all. Either way the call had no effect, so
          // degrading here is clean: floatPlan stays undefined and we fall
          // through. The marker rides ON a FlowElement, so "not floating it"
          // is just placing it, frame and content intact — there is no
          // fallback rendering path to write.
          box.onDegraded?.();
          if (box.degradeOnOverflow !== true) {
            throw new Error('Flow: floating box does not fit in an empty column (column too short for the box)');
          }
        }
      }
      if (fl !== undefined && floatPlan !== undefined) {
        const box = fl.content;
        const page = ensurePage(pageIdx);
        const boxX = fl.side === 'left'
          ? columnX(g, col)
          : columnX(g, col) + g.columnWidth - box.width;
        box.paintAt(page, boxX, floatPlan.paintTop, structParent, printPlacement(pageIdx));
        floats.push({
          side: fl.side, band: box.width + box.spacing, bottom: floatPlan.paintTop - floatPlan.height,
        });
        colTop = floatPlan.penTop;
        sharedFloatStart ||= usesSharedStart;
        atColumnStart = false;
        pendingSpaceAfter = 0;
        queue.shift();
        break operationUnit;
      }

      // Past the float branch `item` is an ELEMENT. A FloatItem always
      // continues above — it paints, defers, or throws — because FloatingBox
      // never sets degradeOnOverflow; the only thing that falls through here is
      // a degrading element float, which places like any other element.
      const item2: FlowElement = item as FlowElement;
      if (pageRestart) renumberForPage(item2);

      // Programmatic Flow elements clear the pen before applying their spacing.
      const clearTop = item2.clear === undefined ? undefined : clearTo(floats, item2.clear);
      if (clearTop !== undefined && !item2.clearAfterSpacing) {
        colTop = clearTop;
        floats = pruneFloats(floats, colTop);
      }

      // The first attempt in a float channel has already applied the leading
      // gap, which may be a negative margin.
      const spaceBefore = sharedFloatStart && !inFlowStarted ? 0 : item2.spaceBefore ?? 0;
      const gap: number = skipFloatRetryGap ? 0
        : atLeadingMargin ? leadingMargin
          : pendingSpaceAfter + g.paragraphSpacing + spaceBefore;
      skipFloatRetryGap = false;
      const retry = innerClearanceRetry;
      innerClearanceRetry = undefined;
      const naturalTop = retry?.top ?? colTop - gap;
      const top = clearTop !== undefined && item2.clearAfterSpacing ? Math.min(naturalTop, clearTop) : naturalTop;
      if (top < naturalTop) {
        // Clearance advances the pen even when the box itself is empty.
        colTop = top;
        floats = pruneFloats(floats, colTop);
      }

      // Narrow the region at the element's top. For CSS text the float caps
      // line starts, while the column still caps the full line height.
      const inside = item2.innerClearances && resolveInnerClearance(floats, item2.innerClearances, top, retry?.limit);
      const channelTop = inside?.top ?? top;
      const insets = insetsAt(floats, channelTop);
      const { left: insetL, right: insetR } = insets;
      const besideFloat = insetL > 0 || insetR > 0;
      const usesFloatArea = item2.usesFloatArea === true;
      const floatInsets = usesFloatArea ? undefined : insets;
      const reflowAtBoundary = besideFloat && !item2.floatIndependent && !usesFloatArea;
      // Defined whenever besideFloat: a non-zero inset means a float is in force.
      const boundary = besideFloat ? nextBoundary(floats, channelTop)! : 0;
      const floatLineStartLimit = reflowAtBoundary && item2.wrapThroughFloat ? top - boundary : undefined;
      const columnLeft = columnX(g, col);
      const elemX = columnLeft + (floatInsets?.left ?? 0);
      const elemWidth = g.columnWidth - (floatInsets?.left ?? 0) - (floatInsets?.right ?? 0);
      const bottom = reflowAtBoundary && floatLineStartLimit === undefined ? Math.max(boundary, effBottom()) : effBottom();
      const availHeight = top - bottom;

      // Footnotes (or carry) fill what is left of this column: content waits.
      if (notes !== undefined && top - effBottom() <= 0) { advanceColumn(); break operationUnit; }

      // A left and a right band can swallow the column between them: skip the pen
      // to where it reopens rather than placing into a negative-width region.
      if (elemWidth <= 0) {
        if (inside !== undefined) {
          innerClearanceRetry = { top, limit: boundary };
          break operationUnit;
        }
        colTop = boundary;
        skipFloatRetryGap = item2.floatIndependent === true || item2.wrapThroughFloat === true;
        floats = pruneFloats(floats, colTop);
        break operationUnit;
      }

      // Keep-with-next: an eligible heading that fully fits here but leaves no room
      // for the next element's first line pushes to the next column. Never at a
      // column start (that would loop) and never beside a float (out of scope).
      const keep = item2.keepWithNextEligible
        && (item2.keepWithNext ?? this.keepHeadingsWithNext);
      if (keep && !atColumnStart && !besideFloat && item2.measure) {
        const self = item2.measure({ width: elemWidth, availHeight, fragmentHeight: g.columnHeight });
        // `fits` alone now admits an element with nothing to draw; such a heading
        // has no ink to keep with anything, so it must not push the column.
        if (self.fits && self.usedHeight > 0) {
          // An empty CSS clearance contributes its gap without becoming the
          // content that the heading has to keep with.
          let clearanceGap = 0;
          const after = queue.slice(1).find((q) => {
            if (isNoteRestart(q) || isContinuedOverlay(q)) return false;
            const element = q as FlowElement;
            if (!element.clearanceOnly) return true;
            clearanceGap += element.spaceBefore ?? 0;
            return false;
          });
          const next = after !== undefined && !isBreak(after) && !isFloat(after)
            ? (after as FlowElement) : undefined;
          if (pageRestart && next !== undefined) renumberForPage(next);
          if (next?.measure) {
            const gapNext = (item2.spaceAfter ?? 0) + g.paragraphSpacing + clearanceGap + (next.spaceBefore ?? 0);
            const remaining = (top - self.usedHeight) - gapNext - effBottom();
            // With notes, the next element's first line must fit WITH its own
            // footnotes — the same settling its placement will do — or the
            // heading is stranded above a line that then moves on.
            const nextTop = (top - self.usedHeight) - gapNext;
            const settledNext = notes === undefined || remaining <= 0 ? undefined
              : settleBudget((b) => next.measure!({ width: g.columnWidth, availHeight: b, fragmentHeight: g.columnHeight }),
                remaining, nextTop - g.contentBottom, footFor, false);
            const nextBudget = settledNext === undefined ? remaining
              : settledNext === 'advance' ? 0 : settledNext.budget;
            const measuredNext = nextBudget > 0
              ? next.measure({ width: g.columnWidth, availHeight: nextBudget, fragmentHeight: g.columnHeight }) : undefined;
            if (measuredNext === undefined || (measuredNext.usedHeight <= 0 && !measuredNext.hasZeroHeightContent)) {
              advanceColumn();
              break operationUnit;
            }
          }
        }
      }

      // Reserve the foot for the notes this element would cite (v9j3.3): lower
      // its budget until its kept content and their whole notes share the column.
      let budget = availHeight;
      let placedRefs: NoteRef[] = [];
      const fragmentOverflow = atColumnStart && !besideFloat && !notes?.hasCarry;
      const leadingFloats = col === 0 && !atColumnStart && !inFlowStarted && lastPageBreak !== pageIdx;
      if (notes !== undefined && item2.measure !== undefined) {
        const settled = settleBudget(
          (b) => item2.measure!({
            width: elemWidth, availHeight: b, fragmentHeight: g.columnHeight, fragmentOverflow, besideFloat, floatInsets,
            leadingFloats, floatLineStartLimit,
            clearanceGaps: inside?.gaps,
          }),
          availHeight, top - g.contentBottom, footFor,
          // The split fallback is for a column empty of content AND carry: one
          // only full of the previous note's carry is cured by advancing.
          atColumnStart && !notes.hasCarry);
        if (settled === 'advance') { advanceColumn(); break operationUnit; }
        budget = settled.budget;
        placedRefs = settled.refs;
      }

      const page = ensurePage(pageIdx); // create a page only when content needs it
      const res = item2.place({
        doc: this.doc, page, x: elemX, top, width: elemWidth, availHeight: budget,
        ...printPlacement(pageIdx), fragmentX: columnLeft,
        fragmentHeight: g.columnHeight, fragmentOverflow,
        paragraphSpacing: g.paragraphSpacing, structParent, besideFloat, floatInsets, leadingFloats, floatLineStartLimit,
        floatArea: usesFloatArea && floats.length > 0 ? { x: columnLeft, width: g.columnWidth, floats } : undefined,
        clearanceGaps: inside?.gaps,
      });

      if (res.drew || (res.breakAfter && res.remainder !== null)) {
        if (res.drew) {
          commitRefs(placedRefs);
          colTop = top - res.usedHeight; // consume the gap and the used height
          atColumnStart = false;
          inFlowStarted = true;
        }
        queue.shift();
        if (res.remainder) {
          queue.unshift(res.remainder);
          if (res.breakAfter) {
            queue.unshift(forcedPageBreak);
          } else if (reflowAtBoundary) {
            // Reflowed where the channel widens: continue there — possibly still
            // beside a taller float on the other side. A crossing line may
            // already have advanced the pen farther than the float bottom.
            colTop = floatLineStartLimit === undefined ? boundary : Math.min(colTop, boundary);
            skipFloatRetryGap = item2.wrapThroughFloat === true;
            floats = pruneFloats(floats, colTop);
          } else {
            advanceColumn();
          }
        } else {
          pendingSpaceAfter = item2.spaceAfter ?? 0;
        }
        break operationUnit;
      }
      // Nothing painted.
      if (res.remainder === null) {
        if (item2.clearanceOnly) {
          if (top < naturalTop) pendingSpaceAfter = 0;
          else if (atColumnStart && startMargin !== undefined) colTop = top;
          else pendingSpaceAfter += item2.spaceBefore ?? 0;
        }
        queue.shift();
        break operationUnit;
      }
      if (besideFloat && !usesFloatArea) {
        // Nothing fits in this channel, so continue where it widens.
        if (inside !== undefined) {
          innerClearanceRetry = { top, limit: boundary };
          break operationUnit;
        }
        colTop = boundary;
        skipFloatRetryGap = item2.floatIndependent === true || item2.wrapThroughFloat === true;
        floats = pruneFloats(floats, colTop);
        break operationUnit;
      }
      // A retained margin or carried note can take space from the first
      // element. Advance before trying the empty-column shrink or overflow.
      if (leadingMargin > 0 || (atColumnStart && notes !== undefined && notes.hasCarry)) {
        advanceColumn();
        break operationUnit;
      }
      if (atColumnStart) {
        // Last resort before refusing the document (zch2.16). Asked ONLY here,
        // where availHeight is the whole column: a tall image near a column
        // FOOT must move to the next column rather than shrink to the gap it
        // happens to find.
        const shrunk = item2.shrinkToFit?.(elemWidth, availHeight);
        // Accepted only when the replacement actually FITS. That is the
        // termination proof: one still too tall would be asked again at this
        // same column start, forever.
        if (shrunk !== undefined
          && shrunk.measure?.({ width: elemWidth, availHeight })?.fits === true) {
          item2.onCompromise?.('scaled');
          queue[0] = shrunk;
          break operationUnit;
        }
        // Cannot be scaled: draw it at its natural size, overflowing the
        // column, rather than refusing the whole document. Only UNSPLITTABLE
        // content reaches here — a paragraph, a table and (since zch2.15) a
        // float all split — so the overflow is ONE element, never a cascade.
        item2.onCompromise?.('overflow');
        // The budget must be FINITE: `place` builds its rect from it and
        // stamp.ts refuses a non-finite rect. `measure` at a generous probe
        // reports the element's natural height, which is exactly the room the
        // overflow needs — and keeps the emitted rect tight rather than
        // astronomically tall.
        const probe = item2.measure?.({ width: elemWidth, availHeight: OVERFLOW_PROBE });
        const natural = probe?.usedHeight;
        const over = item2.place({
          doc: this.doc, page, x: elemX, top, width: elemWidth,
          availHeight: natural !== undefined && natural > 0 ? natural : OVERFLOW_PROBE,
          paragraphSpacing: g.paragraphSpacing, structParent,
        });
        queue.shift();
        if (over.drew) {
          // Drawn whole, so every reference it carries was placed.
          if (notes !== undefined) commitRefs(probe?.notes ?? []);
          colTop = top - over.usedHeight;
          atColumnStart = false;
          inFlowStarted = true;
          pendingSpaceAfter = item2.spaceAfter ?? 0;
        }
        break operationUnit;
      }
      advanceColumn();

    }
    yield context.progress('layout', ++completedlayout, undefined, pages.at(-1)?.Number);
  }

      if (endnotesQueued || endnoteRefs.length === 0) break;
      endnotesQueued = true;
      // A fresh page already (col 0, nothing placed) needs no break.
      if (this.endOpts.newPage && !(col === 0 && atColumnStart)) {
        forcePage = true;
        queue.push({ kind: 'column-break' });
      }
      const sep = this.endOpts.separator;
      if (sep !== undefined) {
        queue.push(...rule({
          thickness: sep.thickness, color: sep.color,
          width: Math.min(sep.width ?? g.columnWidth / 3, g.columnWidth), spaceBefore: this.endOpts.spacing,
        }));
      }
      for (const r of endnoteRefs) queue.push(...r.body);
    }

    closeColumn();
    // Carry left after the last element: keep opening columns until it drains.
    // Every column paints some carry (NoteColumn.paint's overflow rule), so this ends.
    let completedlayout = 0;
  while (notes !== undefined && !notes.empty) {
    operationUnit: {
      col++;
      if (col >= g.columns) { col = 0; pageIdx++; }
      colTop = g.contentTop;
      atColumnStart = true;
      closeColumn();

    }
    yield context.progress('layout', ++completedlayout, undefined, pages.at(-1)?.Number);
  }
    if (pages.length === 0) ensurePage(0); // always produce at least one page
    // Positioned continuations can extend the document. Resolve them before
    // running fixed boxes so every resulting page receives the repeated ink.
    const overlayContext = (page: Page, index: number): PlaceContext => ({
      doc: this.doc, page, x: printArea.x, top: printArea.top, width: printArea.width,
      availHeight: printArea.height, structParent,
      pageArea: { ...printArea, index }, fragmentX: printArea.x,
      fragmentHeight: printArea.height, fragmentOverflow: true,
    });
    for (const queue of [overlays, lateOverlays]) {
      for (let index = 0; queue.size > 0; index++) {
        const pending = queue.get(index);
        if (pending === undefined) continue;
        queue.delete(index);
        const page = ensurePage(index);
        const defer = (element: FlowElement) => deferOverlay(index + 1, element, queue);
        const ctx = { ...overlayContext(page, index), deferOverlay: defer };
        for (const element of pending) {
          const { remainder } = element.place(ctx);
          if (remainder !== null) defer(remainder);
        }
        yield context.progress('layout', ++completedlayout, undefined, page.Number);
      }
    }
    if (repeatedOverlays.length > 0) {
      for (const [index, page] of pages.entries()) {
        const ctx = overlayContext(page, index);
        for (const element of repeatedOverlays) element.place(ctx);
        yield context.progress('layout', ++completedlayout, undefined, page.Number);
      }
    }
    // Every note and every citation is placed: write the links (v9j3.3.4).
    } finally {
      noteLinks.finish();
      if (structRoot !== undefined) registerStructIds(this.doc, structRoot.Dict, noteIdEntries);
    }
    yield context.progress('finalize', 1, 1);
    if (this.onRendered !== undefined) {
      const cb = this.onRendered;
      this.decorate(() => cb(pages));
    }
    return pages;
  }

  /** A page callback's drawing is decoration: in a tagged flow it runs in a
   *  pagination-artifact scope, so running heads never read as untagged
   *  content (v9j3.5). An untagged flow runs it as is, byte-identical. */
  private decorate(fn: () => void): void {
    if (this.tagged) withPaginationArtifacts(this.doc, fn); else fn();
  }
}
