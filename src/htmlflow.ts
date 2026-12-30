import type { OperationControlOptions } from './checkpoint.js';
import { runOperation, type OperationContext, type OperationSteps } from './operation.js';
/** Shared HTML import for Document, Flow and Page.
 *
 *  Parse strings once, resolve fonts and turn CSS boxes into FlowElements.
 *  Flow supplies its column width, Document creates a Flow and Page passes
 *  rect[2]. This width matters before placement because the layout engine
 *  reads resolved margins in `spaceBefore` during lookahead. Wrapping still
 *  depends on available space at placement.
 *
 *  Keep `paragraphSpacing` at zero to use collapsed CSS margins alone.
 *  Explicit spacing adds a gap between elements. */

import type { Document } from './document.js';
import type { HtmlDocument, HtmlElement, HtmlNode } from './htmldom.js';
import type { UnsupportedDeclaration } from './cssprop.js';
import type { FamilyResolver } from './cssinline.js';
import type { NotRendered } from './htmlreport.js';
import type { FlowElement } from './flowelement.js';
import { parseHtml } from './htmltree.js';
import { elementFloat } from './flowfloat.js';
import { buildSvgForm } from './svgembed.js';
import { lowerHtmlSteps } from './cssflow.js';
import { documentFamilyResolver, stylesheetFontResolver } from './cssfont.js';
import { rethrowLimit } from './errors.js';

/** Options shared by the three `AddHtml` entry points. */
export interface HtmlFlowOptions extends OperationControlOptions {
  /** Render supported text inputs, textareas and checkboxes with a name
   *  or ID as AcroForm widgets. Default false. */
  interactiveForms?: boolean;
  /** Replace the default family lookup, bypassing registered folders,
   *  stylesheet faces and resolveFont for HTML text. */
  resolveFamily?: FamilyResolver;
  /** Supply bytes synchronously for an @font-face URL, even during async
   *  import. Data URLs decode directly. Return undefined to try the next
   *  source. A thrown error stops import. URL results, including misses,
   *  are cached for one import. No callback is needed for local() sources.
   *  Check the embedded face and extracted text if a fallback changes wrapping. */
  resolveFont?: (src: string) => Uint8Array | undefined;
  /** Supply image bytes for external sources. Data URLs decode directly.
   *  Return `undefined` for an unresolved image. Check `skipped` for the
   *  result, including table cells that use nonblank alternative text. */
  resolveImage?: (src: string, alt: string) => Uint8Array | undefined;
  /** Receive placement reports such as a scaled image, a float placed in
   *  normal flow, overflow or squeezed content. A Flow reports these during
   *  `Render`, after `AddHtml` has returned. Document and Page also include
   *  these reports in `skipped`, so count them only once. */
  onNotRendered?: (r: NotRendered) => void;
}

/** What every HTML entry point reports. */
export interface HtmlFlowResult {
  /** Dropped or degraded constructs in processing order. Box construction
   *  precedes conversion to flow elements, followed by placement for
   *  Document and Page. `describeNotRendered` formats a single record.
   *  Details for missing glyphs can include source text. */
  skipped: NotRendered[];
  /** Unsupported CSS declarations and descriptors. A face can still load
   *  with an ignored descriptor. A missing font URL can fall back without
   *  a CSS error. Check skipped for text the chosen face could not draw. */
  unsupported: UnsupportedDeclaration[];
}

/** What {@link htmlElements} produced. */
export interface HtmlElements extends HtmlFlowResult {
  /** Ready for a Flow or for `placeElements` — place with
   *  `paragraphSpacing: 0`. */
  elements: FlowElement[];
}

/** What {@link Page.AddHtml} reports. */
export interface AddHtmlResult extends HtmlFlowResult {
  /** Vertical space consumed, from the rect's top edge. */
  usedHeight: number;
  /** Elements that did not fit, ready to pass to `placeElements` — `[]` when
   *  everything fit. */
  remainder: FlowElement[];
}

/** Prepare flow elements at the destination width in PDF points.
 *  Place them in the same document. CSS percentages are already resolved.
 *  Keep paragraphSpacing at zero for CSS margins alone and use
 *  onNotRendered to collect later placement decisions. */
export function htmlElements(doc: Document, src: string | HtmlDocument, width: number, options: HtmlFlowOptions = {}): HtmlElements {
  return runOperation('htmlElements', options, (context) => htmlElementsSteps(doc, src, width, options, context));
}

/** @internal Shared resumable algorithm; delegate within the parent context. */
export function* htmlElementsSteps(doc: Document, src: string | HtmlDocument, width: number, options: HtmlFlowOptions, context: OperationContext): OperationSteps<HtmlElements> {
  if (options.resolveImage !== undefined && typeof options.resolveImage !== 'function')
    throw new TypeError('resolveImage must be a function');
  const { resolveFamily, resolveFont } = options;
  if (resolveFont !== undefined && typeof resolveFont !== 'function')
    throw new TypeError('resolveFont must be a function');
  const root = typeof src === 'string' ? parseHtml(src) : src;
  yield context.progress('parse', 1, 1);
  return yield* lowerHtmlSteps(root, {
    width,
    limits: doc.loadLimits,
    resolveFamily: resolveFamily ?? documentFamilyResolver(doc),
    stylesheetFonts: resolveFamily === undefined
      ? faces => stylesheetFontResolver(doc, faces, resolveFont)
      : undefined,
    resolveImage: options.resolveImage,
    interactiveForms: options.interactiveForms === true,
    // The adapter captures this Document. cssflow.ts is a pure leaf and cannot
    // construct one; placeElements needs one and paintAt takes only a Page.
    onNotRendered: options.onNotRendered,
    makeFloat: (els, w, spacing, onDegraded) =>
      elementFloat(doc, els, w, spacing, onDegraded),
    // The importer captures this Document. cssflow.ts is a pure leaf and
    // cannot construct one. Called at BUILD time, so its report reaches the
    // one AddHtml hands back before anything is drawn.
    renderSvg: (markup, size) => {
      try {
        return buildSvgForm(doc, new TextEncoder().encode(markup), size);
      } catch (caught) { rethrowLimit(caught);
        // parseXml throws PdfParseError on markup it cannot read, and the
        // importer throws for a root that is not <svg>. A mapper whose whole
        // contract is that damage is a value must not let either out.
        return undefined;
      }
    },
  }, context);
}

/** The first HTML child element of `nodes` with this tag name. */
function child(nodes: HtmlNode[], name: string): HtmlElement | undefined {
  for (const n of nodes)
    if (n.kind === 'element' && n.ns === 'html' && n.name === name) return n;
  return undefined;
}

/** The document's `<title>` text, or undefined when it has none or it is
 *  blank.
 *
 *  Blank rather than `''` on purpose: `SetMetadata({ title: '' })` would write
 *  an empty `/Info /Title`, which is worse than leaving the document's own
 *  title alone. `<title>` is RCDATA, so its children are text nodes. */
export function documentTitle(root: HtmlDocument): string | undefined {
  const html = child(root.children, 'html');
  const head = html === undefined ? undefined : child(html.children, 'head');
  const title = head === undefined ? undefined : child(head.children, 'title');
  if (title === undefined) return undefined;
  let text = '';
  for (const n of title.children) if (n.kind === 'text') text += n.data;
  text = text.trim();
  return text === '' ? undefined : text;
}
