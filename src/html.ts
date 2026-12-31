import type { OperationControlOptions } from './checkpoint.js';
import { runOperation, runOperationAsync, type OperationContext, type OperationSteps } from './operation.js';
import type { Document } from './document.js';
import type { Page } from './page.js';
import { semanticBodySteps } from './htmlsemantic.js';
import { reflowModelSteps } from './docmodel.js';
import { fixedBodySteps } from './htmlfixed.js';
import { rethrowLimit } from './errors.js';

/** Options for {@link Page.ToHtml}, {@link Document.ToHtml} and their
 *  asynchronous variants. Select fixed mode for page geometry and widgets. */
export interface HtmlOptions extends OperationControlOptions {
  /** Default 'semantic' reflows structure or infers it from layout.
   *  Check text-only pages when the document is partly tagged. Inferred
   *  headings can include text marked as a pagination artifact.
   *  Detected vector plots become PNG crops. ToHtml inlines encodable
   *  images as data URIs. ToHtmlBundle writes separate assets.
   *  Choose 'fixed' for positioned pages. Spans follow drawing order.
   *  Horizontal runs use an estimated ascent to place the baseline.
   *  The browser lays out the letters within each run, so PDF spacing
   *  and horizontal scaling can differ. */
  mode?: 'semantic' | 'fixed';
  /** Which page box defines the page size. Default 'crop'. 'fixed' mode only. */
  box?: 'crop' | 'media';
  /** Paint annotation and widget appearances in fixed mode. Default true.
   *  Setting this to false leaves controls requested with `forms` intact. */
  annotations?: boolean;
  /** Fixed mode only. 'map' (default) uses CSS font stacks. 'embed'
   *  emits WOFF for eligible embedded programs and skips fonts with
   *  OS/2 fsType bit 0x0002 set. 'embed-all' bypasses that check.
   *  Each generated font maps span characters to glyph IDs. A ligature
   *  can use a private-use character, which affects copy and search.
   *  Check redistribution rights. Standalone HTML inlines the fonts.
   *  Split bundles build a map per page and share byte-identical WOFF
   *  files. Keep each page's CSS with its assets. Fragments omit font CSS. */
  fonts?: 'map' | 'embed' | 'embed-all';
  /** Graphics behind positioned text in fixed mode.
   *  - 'vector' (default) uses inline SVG and visible text spans. SVG
   *    treats PDF knockout groups as ordinary transparency groups.
   *  - 'raster' uses a PNG without glyphs and visible text spans.
   *  - 'page' includes glyphs in the PNG and makes the spans transparent
   *    for selection. Use this for knockout overlaps involving text.
   *    Invisible PDF text does not produce spans.
   *
   *  A recoverable raster failure restores SVG and visible text together.
   *  Prefer a PNG backdrop for ordinary 1-bit JBIG2 scans. */
  backdrop?: 'vector' | 'raster' | 'page';
  /** Raster scale relative to 72 DPI. Default 2 (144 DPI). Applies to
   *  'raster' and 'page' without changing the displayed page dimensions. */
  backdropScale?: number;
  /** Convert eligible AcroForm widgets to controls on any fixed backdrop.
   *  Default false. Enabling this in semantic mode throws TypeError.
   *  Converted controls replace their widget appearances. Recognised paper
   *  forms barcodes retain their appearance. Signature inputs are disabled.
   *  Hidden and NoView widgets can become visible controls. Check placement,
   *  multiline length limits, custom combo values and multiple selections
   *  against the original PDF.
   *  Review field values (including passwords) and the document's SubmitForm
   *  destination before publishing. PDF field scripts do not transfer. */
  forms?: boolean;
  /** Return body markup only. Default false. This omits the page styles,
   *  transparent text rule and generated font CSS from fixed output. */
  fragment?: boolean;
  /** Title in the complete HTML shell. Defaults to the document metadata
   *  title or an empty string. Omitted from fragments. */
  title?: string;
}

/** Escape a string for use in HTML text or a double-quoted attribute value. */
export function escapeHtml(s: string): string {
  return s.replace(/[&<>"]/g, (c) =>
    c === '&' ? '&amp;' : c === '<' ? '&lt;' : c === '>' ? '&gt;' : '&quot;');
}

const CSS = [
  'body{font-family:serif;margin:2em auto;max-width:45em;line-height:1.5}',
  'table{border-collapse:collapse}',
  'td,th{border:1px solid #999;padding:.25em .5em}',
  'img{max-width:100%}',
].join('');

const FIXED_CSS = [
  '.pg{position:relative;background:#fff;margin:0 auto 8px;overflow:hidden}',
  '.pg>svg{position:absolute;left:0;top:0}',
  '.pg>img{position:absolute;left:0;top:0;width:100%;height:100%}',
  '.pg>span{position:absolute;white-space:pre;line-height:1;transform-origin:0 0}',
  // backdrop:'page' only. The glyphs are already in the raster, so the spans
  // exist purely to be selected and found — painting them would double-draw.
  '.sel>span{color:transparent}',
  // Controls sit above the backdrop and the text. box-sizing so the /Rect is
  // the OUTER box, which is what a PDF rect means; a border would otherwise
  // grow the control past its own field.
  '.pg>input,.pg>textarea,.pg>select,.pg>button'
    + '{position:absolute;box-sizing:border-box;margin:0;font-family:inherit}',
].join('');

export function shell(doc: Document, body: string, opts: HtmlOptions, extraCss = ''): string {
  const css = (opts.mode === 'fixed' ? FIXED_CSS : CSS) + extraCss;
  const title = opts.title ?? doc.GetMetadata().title ?? '';
  const lang = doc.Lang;
  const langAttr = lang ? ` lang="${escapeHtml(lang)}"` : '';
  return `<!doctype html>\n<html${langAttr}>\n<head>\n<meta charset="utf-8">\n`
    + `<title>${escapeHtml(title)}</title>\n<style>${css}</style>\n</head>\n`
    + `<body>\n${body}\n</body>\n</html>\n`;
}

/** The body markup for `pages`. */
/** @internal Shared resumable algorithm; delegate within the parent context. */
export function* bodyForSteps(doc: Document, pages: Page[], opts: HtmlOptions, context: OperationContext): OperationSteps<string> {
  void opts;
  return yield* semanticBodySteps(doc, yield* reflowModelSteps(doc, pages, context), undefined, context);
}

/** @internal Shared resumable algorithm; delegate within the parent context. */
export function* renderSteps(doc: Document, pages: Page[], opts: HtmlOptions, context: OperationContext): OperationSteps<string> {
  const mode = opts.mode ?? 'semantic';
  // Refused rather than ignored: reflowable output has no widget geometry to
  // place a control at, and silently dropping one of two explicitly requested
  // options is the trap `textedit.ts` already guards against with `region`.
  if (opts.forms && mode !== 'fixed')
    throw new TypeError("forms: true requires mode: 'fixed'");
  if (mode === 'fixed') {
    let out = { body: '', css: '' };
    try {
      out = yield* fixedBodySteps(doc, pages, opts, context);
    } catch (caught) { rethrowLimit(caught);
      // Degrade: emit a well-formed shell around whatever was produced.
    }
    const result = opts.fragment ? out.body : shell(doc, out.body, opts, out.css);
    yield context.progress('assemble', 1, 1);
    return result;
  }
  let body = '';
  try {
    body = yield* bodyForSteps(doc, pages, opts, context);
  } catch (caught) { rethrowLimit(caught);
    // Degrade: emit a well-formed shell around whatever was produced. Matches
    // renderPageToSvg, which never throws.
  }
  const result = opts.fragment ? body : shell(doc, body, opts);
  yield context.progress('assemble', 1, 1);
  return result;
}

/** Render one page to HTML. Recovers damaged content; caller cancellation/errors propagate. */
export function renderPageToHtml(doc: Document, page: Page, opts: HtmlOptions = {}): string {
  return runOperation('ToHtml', opts, (context) => renderPageToHtmlSteps(doc, page, opts, context));
}

export function renderPageToHtmlAsync(doc: Document, page: Page, opts: HtmlOptions = {}): Promise<string> {
  return runOperationAsync('ToHtml', opts, (context) => renderPageToHtmlSteps(doc, page, opts, context));
}

/** @internal Shared resumable algorithm; delegate within the parent context. */
export function* renderPageToHtmlSteps(doc: Document, page: Page, opts: HtmlOptions, context: OperationContext): OperationSteps<string> {
  return yield* renderSteps(doc, [page], opts, context);
}

/** Render every page to one HTML document. Recovers damaged content; caller cancellation/errors propagate. */
export function renderDocumentToHtml(doc: Document, opts: HtmlOptions = {}): string {
  return runOperation('ToHtml', opts, (context) => renderDocumentToHtmlSteps(doc, opts, context));
}

export function renderDocumentToHtmlAsync(doc: Document, opts: HtmlOptions = {}): Promise<string> {
  return runOperationAsync('ToHtml', opts, (context) => renderDocumentToHtmlSteps(doc, opts, context));
}

/** @internal Shared resumable algorithm; delegate within the parent context. */
export function* renderDocumentToHtmlSteps(doc: Document, opts: HtmlOptions, context: OperationContext): OperationSteps<string> {
  return yield* renderSteps(doc, doc.Pages, opts, context);
}
