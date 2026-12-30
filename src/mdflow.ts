import type { OperationControlOptions } from './checkpoint.js';
import { runOperation, type OperationContext, type OperationSteps } from './operation.js';
/** The Markdown AST to a flat list of Flow elements.
 *
 *  This module owns the MAPPING and nothing else: it knows about columns,
 *  rects and pagination not at all. Both consumers — Flow's column engine and
 *  flowplace.ts's rect placer — take the `FlowElement[]` it returns, which is
 *  what makes three entry points cost one implementation.
 *
 *  Nothing here throws on document content. Every string is a valid CommonMark
 *  document (see markdown.ts), so damage shows up as literal text; the only
 *  TypeErrors come from the caller's own options. */

import { resolveHyphenation, type HyphenationOptions } from './hyphenate.js';
import { parseMarkdown, type MarkdownOptions } from './markdown.js';
import type {
  MdBlock, MdCodeBlock, MdDocument, MdHeading, MdImage, MdInline, MdItem, MdList, MdParagraph,
  MdTable,
} from './mdast.js';
import type { Compromise, FlowElement } from './flowelement.js';
import {
  paragraph, heading, list, image,
  type FlowAtomic, type FlowListItem, type FlowListNode,
} from './flow.js';
import { imageGeometry } from './imagegeometry.js';
import { imageSize } from './imageembed.js';
import { codeBlock, quote, rule } from './flowblock.js';
import type { Undrawable } from './textcoverage.js';
import { table } from './flowtable.js';
import { createTable, type TableBuilder } from './tableauthor.js';
import { inlineRuns, plainText, type AtomicResolver, type NoteResolver } from './mdruns.js';
import type { FlowNote } from './flownotes.js';
import { decodeDataUri } from './datauri.js';
import {
  noteStyle, resolveMarkdownStyle, type MarkdownStyle, type ResolvedMarkdownStyle,
} from './mdstyle.js';
import { rethrowLimit } from './errors.js';

/** Shared rendering options. `gfm` applies to source strings only.
 *  A supplied {@link MdDocument} is used as parsed. */
export interface MarkdownFlowOptions extends MarkdownOptions, OperationControlOptions {
  /** Configure body, heading and code fonts in {@link MarkdownStyle}.
   *  Register embedded faces on the destination document. */
  style?: MarkdownStyle;
  /** Supply the bytes for an image destination. `data:` URIs are decoded
   *  without it, since that needs no I/O and this library's core never touches
   *  `fs`. Return `undefined` for a destination you cannot resolve: the image
   *  falls back to its alt text and names itself in `skipped`. */
  resolveImage?: (destination: string, title: string) => Uint8Array | undefined;
  /** Called for what the engine could only place by compromising (`kk3q`):
   *  `'squeezed'` when nesting ran out of room to indent and a block drew
   *  narrower than specified, `'overflow'` when a block was drawn past the
   *  column bottom, `'image:scaled-to-fit'` when an over-tall image was scaled.
   *  The same strings `describeNotRendered` gives for the HTML records.
   *
   *  These are PLACEMENT-time facts, so `doc.AddMarkdown` and
   *  `page.AddMarkdown` fold them into the `skipped` they return; a caller
   *  needs this only for a `Flow`, whose `AddMarkdown` returns before
   *  `Render` runs. One record per block and kind, however many levels of
   *  nesting squeezed it. */
  onSkipped?: (construct: string) => void;
  /** Hyphenate paragraphs, list items and table cells (v9j3.2). Headings and
   *  code blocks never hyphenate. `false` opts out of a flow's default.
   *  Default: off. */
  hyphenate?: HyphenationOptions | false;
  /** Where GFM footnotes go (v9j3.3.1): `'foot'` (default) at the foot of the
   *  column citing them, `'end'` as endnotes after the content, as GitHub
   *  renders them. `page.AddMarkdown`, which has one rect, places either kind
   *  after the content inside it. */
  footnotePlacement?: 'foot' | 'end';
}

/** Rendering diagnostics. Flow placement happens later, during `Render`. */
export interface MarkdownResult {
  /** Omissions and fallbacks such as `html_block`, `html_inline`, `link`
   *  or `image:<destination>`. Document and page calls also include placement
   *  messages. To observe those on a Flow, pass `onSkipped` when appending. */
  skipped: string[];
}

/** What {@link Page.AddMarkdown} reports. */
export interface AddMarkdownResult extends MarkdownResult {
  /** Vertical space consumed, from the rect's top edge. */
  usedHeight: number;
  /** Unplaced elements for `placeElements`. Empty when everything fit. */
  remainder: FlowElement[];
}

/** What {@link markdownElements} produced. */
export interface MarkdownElements extends MarkdownResult {
  /** The mapped elements, ready for a Flow or for `placeElements`. */
  elements: FlowElement[];
}

/** @internal Everything the per-node builders need. */
interface Ctx {
  st: ResolvedMarkdownStyle;
  opts: MarkdownFlowOptions;
  skipped: string[];
  /** One FlowNote per cited footnote definition, by index (v9j3.3.1). */
  notes?: Map<number, FlowNote>;
  /** The definitions a citation in the BODY actually resolved to — the notes
   *  that will be drawn (v9j3.3.5). A definition cited only from another
   *  note's body is numbered by `resolveFootnotes` but never placed. */
  usedNotes?: Set<number>;
  /** Mapping a note body, where a citation cannot be honoured: notes do not
   *  nest. */
  inNote?: boolean;
}

/** How a citation in an ordinary block becomes a note, or `undefined` where
 *  one cannot be honoured — inside a note body, or with no footnotes. */
function noteResolver(c: Ctx): NoteResolver | undefined {
  const notes = c.notes;
  if (notes === undefined || c.inNote === true) return undefined;
  const kind = c.opts.footnotePlacement === 'end' ? 'endnote' : 'footnote';
  return (ref) => {
    const note = notes.get(ref.index);
    if (note === undefined) return undefined;
    c.usedNotes?.add(ref.index);
    return { kind, note };
  };
}

/** The citation fields of a RunContext for an ordinary block. */
function noteFields(c: Ctx): { note?: NoteResolver; noteRefusal?: string } {
  const note = noteResolver(c);
  return {
    ...(note === undefined ? {} : { note }),
    ...(c.inNote === true ? { noteRefusal: 'footnote (nested)' } : {}),
  };
}

/** The Markdown presentation of an undrawable block. `skipped` is a flat
 *  string list by decision (zch2.7 kept it that way), so the dropped/degraded
 *  distinction becomes two strings rather than a `kind` field. */
function undrawableSink(c: Ctx): (u: Undrawable) => void {
  return (u) => { c.skipped.push(u.all ? 'text' : 'text:partial'); };
}

/** Points per intrinsic image PIXEL, for an image drawn among words (`z77w`).
 *
 *  0.75 is the 96-dpi convention a browser uses, so `![a](x)` and the
 *  `<img src=x>` that `AddHtml` renders come out the SAME size — the CSS path
 *  reaches the same number for an unstyled `<img>`, whose used width is its
 *  intrinsic pixels.
 *
 *  **Note this is NOT `cssflow.ts`'s CSS px → pt rule**, whose "here and
 *  nowhere else" is about the CSS px UNIT. Markdown has no CSS; what is
 *  converted here is an image's own pixel count, which `docxflow.ts` already
 *  reads the same way. Two rules that share a constant are not one rule.
 *
 *  Without an explicit physical size, a BLOCK figure is different: `ImageElement`
 *  defaults its width to the whole region, which is what a lone Markdown image
 *  has always drawn at. */
const PT_PER_PIXEL = 0.75;

/** Markdown image syntax has no dimensions. PNG pHYs can nevertheless carry
 * an explicit physical size, including for a plot cropped from a PDF. */
function pngPointSize(data: Uint8Array): { width: number; height: number } | undefined {
  if (data.length < 33) return undefined;
  const header = new DataView(data.buffer, data.byteOffset, data.byteLength);
  if (header.getUint32(0) !== 0x89504e47 || header.getUint32(4) !== 0x0d0a1a0a
    || header.getUint32(12) !== 0x49484452) return undefined;
  const { dpiX, dpiY } = imageGeometry(data, 'png');
  if (dpiX && dpiY) return { width: header.getUint32(16) * 72 / dpiX, height: header.getUint32(20) * 72 / dpiY };
  return undefined;
}

/** How an inline image becomes a box on the line.
 *
 *  Returns undefined — falling the image back to its alt text, reported by
 *  `inlineRuns` — when the destination cannot be resolved, or when the bytes
 *  are not something `buildImageXObject` accepts. `imageSize` swallows that
 *  throw already, so no format check is needed here. */
function atomicResolver(c: Ctx): AtomicResolver {
  return (n) => {
    const data = decodeDataUri(n.destination)
      ?? c.opts.resolveImage?.(n.destination, n.title);
    if (data === undefined) return undefined;
    const nat = imageSize(data);
    if (nat === undefined || !(nat.width > 0) || !(nat.height > 0)) return undefined;
    return { data, ...(pngPointSize(data) ?? { width: nat.width * PT_PER_PIXEL, height: nat.height * PT_PER_PIXEL }) };
  };
}

/** The atomics a block should carry, or undefined when it has none.
 *
 *  `cssflow.ts` narrows the same way, and it is the honest spelling of "this
 *  block has no atomics" rather than "it has an empty list of them".
 *
 *  **Note, measured, and it covers NOTHING — the obvious reading is wrong:**
 *  returning `[]` here is byte-identical. `resolveAtomics([])` allocates no
 *  XObject and weaves nothing, so a paragraph holding no image hashes the same
 *  either way (verified directly on emitted page bytes, not inferred), and the
 *  mutation reddens not one case across the Markdown suite. Retained as the
 *  clearer statement, not as a byte-identity guard — do not cite the green
 *  suite as covering it. */
const atomicsOrNone = (a: FlowAtomic[]): FlowAtomic[] | undefined =>
  (a.length > 0 ? a : undefined);

/** The single image a paragraph consists of, ignoring surrounding whitespace and
 *  soft breaks; undefined for a paragraph that holds anything else. This is the
 *  shape every Markdown author means as a figure. */
function loneImage(children: MdInline[]): MdImage | undefined {
  const meaningful = children.filter((n) =>
    n.type !== 'softbreak' && !(n.type === 'text' && n.value.trim() === ''));
  return meaningful.length === 1 && meaningful[0].type === 'image'
    ? meaningful[0] : undefined;
}

/** An image block for `n`, or undefined when its bytes cannot be had or decoded.
 *  Never throws: a figure that will not render must cost its own ink, not the
 *  document. */
function imageElement(n: MdImage, c: Ctx, extraBefore: number): FlowElement[] | undefined {
  const data = decodeDataUri(n.destination)
    ?? c.opts.resolveImage?.(n.destination, n.title);
  if (data === undefined) return undefined;
  const alt = plainText(n.children);
  try {
    return image(data, {
      ...pngPointSize(data),
      align: c.st.image.align,
      alt: alt === '' ? undefined : alt,
      spaceBefore: c.st.image.spaceBefore + extraBefore,
      spaceAfter: c.st.image.spaceAfter + c.st.paragraphSpacing,
    });
  } catch (caught) { rethrowLimit(caught);
    // buildImageXObject rejects anything that is not JPEG or PNG.
    return undefined;
  }
}

function paragraphElements(n: MdParagraph, c: Ctx, extraBefore: number): FlowElement[] {
  const img = loneImage(n.children);
  if (img !== undefined) {
    const els = imageElement(img, c, extraBefore);
    if (els !== undefined) return els;
    // Unresolvable: report it once HERE and render the alt text below.
    // inlineRuns would otherwise report the same destination a second time.
    c.skipped.push(`image:${img.destination}`);
    // Its ALT inlines, which hold no image node, so nothing here can report
    // the same destination twice or ask the resolver for it again.
    return paragraph(
      inlineRuns(img.children, c.st, { family: c.st.family, fontSize: c.st.fontSize },
        c.skipped).runs,
      {
        font: c.st.family.regular, fontSize: c.st.fontSize, color: c.st.color,
        leading: c.st.leading, align: c.st.align,
        spaceBefore: extraBefore, spaceAfter: c.st.paragraphSpacing,
        onUndrawable: undrawableSink(c), hyphenate: c.opts.hyphenate,
      });
  }
  const content = inlineRuns(n.children, c.st,
    { family: c.st.family, fontSize: c.st.fontSize, atomic: atomicResolver(c), ...noteFields(c) },
    c.skipped);
  return paragraph(content.runs, {
    atomics: atomicsOrNone(content.atomics),
    font: c.st.family.regular,
    fontSize: c.st.fontSize,
    color: c.st.color,
    leading: c.st.leading,
    align: c.st.align,
    spaceBefore: extraBefore,
    spaceAfter: c.st.paragraphSpacing,
    onUndrawable: undrawableSink(c),
    hyphenate: c.opts.hyphenate,
  });
}

function headingElements(n: MdHeading, c: Ctx, extraBefore: number): FlowElement[] {
  const size = c.st.heading.sizes[n.level - 1];
  // A heading takes atomics too: FlowHeadingOptions extends the paragraph
  // options, so supporting one and not the other would be an arbitrary hole
  // in `# Title ![icon](x)`.
  const content = inlineRuns(n.children, c.st,
    { family: c.st.heading.family, fontSize: size, atomic: atomicResolver(c), ...noteFields(c) },
    c.skipped);
  return heading(n.level, content.runs, {
    atomics: atomicsOrNone(content.atomics),
    font: c.st.heading.family.regular,
    fontSize: size,
    color: c.st.heading.color,
    align: c.st.align === 'justify' ? 'left' : c.st.align,
    spaceBefore: c.st.heading.spaceBefore + extraBefore,
    spaceAfter: c.st.heading.spaceAfter,
    onUndrawable: undrawableSink(c),
  });
}

function codeElements(n: MdCodeBlock, c: Ctx, extraBefore: number): FlowElement[] {
  // The AST's literal ends with the newline that closed its last line; emitting
  // it would add a blank line at the bottom of every code block.
  const literal = n.literal.endsWith('\n') ? n.literal.slice(0, -1) : n.literal;
  return codeBlock(literal, {
    font: c.st.code.font,
    fontSize: c.st.code.fontSize,
    color: c.st.code.color,
    background: c.st.code.background,
    padding: c.st.code.padding,
    spaceBefore: c.st.code.spaceBefore + extraBefore,
    spaceAfter: c.st.code.spaceAfter + c.st.paragraphSpacing,
    onUndrawable: undrawableSink(c),
  });
}

/** One Markdown item as a Flow list node.
 *
 *  The item's leading paragraph becomes the body text so it shares the marker's
 *  line; everything after it — further paragraphs, a code block, a quote, a
 *  NESTED LIST — becomes `blocks`, placed at the item's own indent under its
 *  `/LBody`. A nested list is not special-cased: it is a block like any other,
 *  so its indent composes with its parent's and its `/L` lands under the parent
 *  item's `/LBody` through the same path. */
function itemNode(item: MdItem, parent: MdList, c: Ctx): FlowListItem {
  const kids = item.children;
  const leading = kids.length > 0 && kids[0].type === 'paragraph'
    ? (kids[0] as MdParagraph) : undefined;
  // An image in the item's LEADING paragraph is a box on the item's own line
  // (`092q`). Note a lone one is NOT lifted to a block figure the way a
  // top-level paragraph's is: a figure fills the column width, which inside a
  // list item would tower over the marker beside it, so `- ![badge](x)` draws
  // at its natural size on the item's line. An image in one of the item's
  // FURTHER blocks needs nothing here — those go through `blockElements` and
  // so through `paragraphElements`, which has lifted them since `z77w`.
  const content = leading
    ? inlineRuns(leading.children, c.st,
      { family: c.st.family, fontSize: c.st.fontSize, atomic: atomicResolver(c), ...noteFields(c) },
      c.skipped)
    : undefined;
  const text = content?.runs;
  // A loose item opens a gap above its second block; a tight one does not.
  const gap = parent.tight ? 0 : c.st.paragraphSpacing;
  const blocks = blockElements(leading ? kids.slice(1) : kids, c, gap);

  const node: FlowListItem = {};
  // An item with neither text nor blocks (`- ` on its own) still needs a body:
  // an empty run list draws nothing and the engine discards it.
  if (text !== undefined) node.text = text;
  else if (blocks.length === 0) node.text = [];
  // An item that is NOTHING but an image has an empty run list and one atomic,
  // which is why `text: []` above is a body rather than an absence.
  if (content !== undefined && content.atomics.length > 0) node.atomics = content.atomics;
  if (blocks.length > 0) node.blocks = blocks;
  if (item.checked !== undefined) node.marker = item.checked ? 'checked' : 'checkbox';
  return node;
}

function listElements(n: MdList, c: Ctx, extraBefore: number): FlowElement[] {
  const items: FlowListNode[] = n.children.map((it) => itemNode(it, n, c));
  return list(items, {
    ordered: n.ordered,
    start: n.start,
    bullet: c.st.list.bullet,
    font: c.st.family.regular,
    fontSize: c.st.fontSize,
    color: c.st.color,
    leading: c.st.leading,
    align: c.st.align,
    indent: c.st.list.indent,
    // Tightness is the one mapping decision no HTML rendering can see.
    itemSpacing: n.tight ? c.st.list.itemSpacing : c.st.paragraphSpacing,
    spaceBefore: c.st.list.spaceBefore + extraBefore,
    spaceAfter: c.st.list.spaceAfter + c.st.paragraphSpacing,
    onUndrawable: undrawableSink(c),
    hyphenate: c.opts.hyphenate,
  });
}

/** A GFM table as a `TableBuilder`.
 *
 *  Cells go through `inlineRuns`, the same function a paragraph uses, so bold,
 *  code spans, strikethrough and links behave identically inside a cell. A
 *  second inline mapper is how a cell comes to render bold where a paragraph
 *  renders code.
 *
 *  Note what `setRepeatingRowsCount` makes unnecessary: `CellOptions.header`
 *  already defaults to "cells in the repeating-header rows are column headers",
 *  so setting `header: 'column'` here would restate the documented default —
 *  one statement, not two that can drift apart. */
function mdTable(n: MdTable, c: Ctx): TableBuilder {
  const st = c.st.table;
  const border = { width: st.border.thickness, color: st.border.color };
  const t = createTable({
    font: c.st.family.regular,
    fontSize: st.fontSize,
    leading: st.fontSize * 1.2,
    color: c.st.color,
    padding: st.padding,
    border,
    outerBorder: border,
    hyphenate: c.opts.hyphenate || undefined,
  });
  const body = { family: c.st.family, fontSize: st.fontSize };
  // Resolve header emphasis against the heading family. A plain run omits
  // the regular face and can inherit the table's body font instead (0ee3).
  const header = { family: c.st.heading.family, fontSize: st.fontSize };
  let hasHeader = false;
  for (const row of n.children) {
    if (row.header) hasHeader = true;
    const r = t.addRow(undefined, row.header && st.headerBackground !== false
      ? { background: st.headerBackground }
      : {});
    row.children.forEach((cell, i) => {
      // A cell places atomics too (`dsw8`), so an image in a Markdown table
      // draws rather than flattening to its alt text.
      const content = inlineRuns(cell.children, c.st,
        // A cell cites notes like a paragraph (v9j3.3.3); inside a note body
        // noteFields still yields the 'footnote (nested)' refusal.
        { ...(row.header ? header : body), atomic: atomicResolver(c), ...noteFields(c) },
        c.skipped);
      r.addCell(content.runs, {
        align: n.align[i] ?? 'left',
        ...(content.atomics.length > 0 ? { atomics: content.atomics } : {}),
      });
    });
  }
  // GFM puts the header at row 0 and nowhere else, so repeating one row is
  // exactly "reprint the header on every continuation".
  if (hasHeader) t.setRepeatingRowsCount(1);
  // GFM declares no column widths, so equal fractions would give a
  // two-character 'Qty' column the same share as a paragraph of description.
  t.autoFitColumns();
  return t;
}

/** Map one block. `extraBefore` is added to the element's own `spaceBefore`,
 *  which is how a loose list item opens a gap above its first extra block.
 *  @internal */
function blockToElements(n: MdBlock, c: Ctx, extraBefore: number): FlowElement[] {
  switch (n.type) {
    case 'paragraph': return paragraphElements(n, c, extraBefore);
    case 'heading': return headingElements(n, c, extraBefore);
    case 'code_block': return codeElements(n, c, extraBefore);
    case 'list': return listElements(n, c, extraBefore);
    case 'thematic_break':
      return rule({
        thickness: c.st.rule.thickness,
        color: c.st.rule.color,
        spaceBefore: c.st.rule.spaceBefore + extraBefore,
        spaceAfter: c.st.rule.spaceAfter,
      });
    case 'block_quote':
      return quote(blockElements(n.children, c, 0), {
        indent: c.st.quote.indent,
        bar: c.st.quote.bar,
        spaceBefore: c.st.quote.spaceBefore + extraBefore,
        spaceAfter: c.st.quote.spaceAfter + c.st.paragraphSpacing,
      });
    case 'table': {
      return table(mdTable(n, c), {
        spaceBefore: c.st.table.spaceBefore + extraBefore,
        spaceAfter: c.st.table.spaceAfter,
        onUndrawable: undrawableSink(c),
      });
    }
    // Raw HTML is out of scope by design (mdast.ts has recorded that since
    // gl6o.1); it names itself rather than vanishing.
    case 'html_block': c.skipped.push('html_block'); return [];
    default: return [];
  }
}

/** Map a run of sibling blocks. `spaceBeforeFirst` applies to the first element
 *  produced, and to nothing else.
 *
 *  NOT exported: its `Ctx` parameter is module-private, and an exported function
 *  naming a private type fails `.d.ts` emit (`npm run build`). @internal */
function blockElements(blocks: MdBlock[], c: Ctx, spaceBeforeFirst: number): FlowElement[] {
  return runOperation('blockElements', undefined, (context) => blockElementsSteps(blocks, c, spaceBeforeFirst, context));
}

function* blockElementsSteps(blocks: MdBlock[], c: Ctx, spaceBeforeFirst: number, context: OperationContext): OperationSteps<FlowElement[]> {
  const out: FlowElement[] = [];
  let completedlower = 0;
  for (const b of blocks) {
    operationUnit: {
    out.push(...blockToElements(b, c, out.length === 0 ? spaceBeforeFirst : 0));

    }
    yield context.progress('lower', ++completedlower, blocks.length, undefined);
  }
  return out;
}

/** Lower a Markdown document to Flow elements.
 *
 *  `src` may be source text (parsed here, with `options` forwarded to
 *  `parseMarkdown`) or an already parsed tree, so a caller that wants to inspect
 *  or rewrite the AST first is not forced to re-parse. */
export function markdownElements(src: string | MdDocument, options: MarkdownFlowOptions = {}): MarkdownElements {
  return runOperation('markdownElements', options, (context) => markdownElementsSteps(src, options, context));
}

/** @internal Shared resumable algorithm; delegate within the parent context. */
export function* markdownElementsSteps(src: string | MdDocument, options: MarkdownFlowOptions, context: OperationContext): OperationSteps<MarkdownElements> {
  if (options.resolveImage !== undefined && typeof options.resolveImage !== 'function')
    throw new TypeError('resolveImage must be a function');
  checkOnSkipped(options);
  if (options.hyphenate !== undefined && options.hyphenate !== false) resolveHyphenation(options.hyphenate);
  // Validate the whole style before building anything, so a rejected call
  // leaves the document byte-identical.
  const st = resolveMarkdownStyle(options.style);
  const fp = options.footnotePlacement;
  if (fp !== undefined && fp !== 'foot' && fp !== 'end')
    throw new TypeError("footnotePlacement must be 'foot' or 'end'");
  const doc = typeof src === 'string' ? parseMarkdown(src, options) : src;
  yield context.progress('parse', 1, 1);
  const c: Ctx = { st, opts: options, skipped: [] };
  const bodies: { index: number; elements: FlowElement[]; skipped: string[] }[] = [];
  if (doc.footnotes !== undefined) {
    // One FlowNote per cited definition, built once, so repeated citations
    // share it. Its body goes through the SAME blockElements a top-level block
    // does, at the note size, with citations inside it refused (no nesting).
    // Each body's reports are kept apart and appended after the main body's,
    // so `skipped` stays in document order — the notes come last — and only
    // for a note the body actually cites: one cited only from another note is
    // never drawn, so what it "could not draw" is not true (v9j3.3.5).
    for (const d of doc.footnotes) {
      const nc: Ctx = { st: noteStyle(st), opts: options, skipped: [], inNote: true };
      bodies.push({ index: d.index, elements: blockElements(d.children, nc, 0), skipped: nc.skipped });
    }
    c.notes = new Map(bodies.map((b) => [b.index, { content: b.elements }]));
    c.usedNotes = new Set();
  }
  const elements = yield* blockElementsSteps(doc.children, c, 0, context);
  const drawn = bodies.filter((b) => c.usedNotes!.has(b.index));
  for (const b of drawn) c.skipped.push(...b.skipped);
  if (options.onSkipped !== undefined) {
    reportCompromises(elements, options.onSkipped);
    // A note body is placed by the engine like any element, so a squeeze or
    // an overflow inside it is reported the same way (v9j3.3.5).
    for (const b of drawn) reportCompromises(b.elements, options.onSkipped);
  }
  return { elements, skipped: c.skipped };
}

/** @internal Refuse a non-function `onSkipped` up front. `doc.AddMarkdown` and
 *  `page.AddMarkdown` wrap the caller's sink in their own before this module
 *  sees it, so they call this first — otherwise a bad value would throw only
 *  once placement fired it, after pages had been allocated. */
export function checkOnSkipped(options: MarkdownFlowOptions): void {
  if (options.onSkipped !== undefined && typeof options.onSkipped !== 'function')
    throw new TypeError('onSkipped must be a function');
}

const COMPROMISE: Readonly<Record<Compromise, string>> = {
  squeezed: 'squeezed', overflow: 'overflow', scaled: 'image:scaled-to-fit',
};

/** Give each mapped element a one-shot report per kind (`kk3q`) — the Markdown
 *  counterpart of `cssflow.ts`'s `attribute`. A decorator FORWARDS
 *  `onCompromise` to what it wraps, so assigning it on the outermost quote or
 *  list block sets it on the element that draws, and every level of a nest then
 *  shares one callback. The engine may fire more than once for one element (a
 *  squeezed box fires at each level, and again on a continuation), which is
 *  what the one-shot is for. */
function reportCompromises(elements: FlowElement[], sink: (s: string) => void): void {
  for (const el of elements) {
    if (el.onCompromise !== undefined) continue;
    const done = new Set<Compromise>();
    el.onCompromise = (how) => {
      if (done.has(how)) return;
      done.add(how);
      sink(COMPROMISE[how]);
    };
  }
}
