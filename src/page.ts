import { runOperation, runOperationAsync, type OperationContext, type OperationSteps } from './operation.js';
import type { Document } from './document.js';
import type { Layer } from './ocg.js';
import type { ContentStamp } from './contentstamps.js';
import { editContentStamps } from './stampedit.js';
import { inspectContentStamps, type ContentStampInventory } from './stampinventory.js';
import { PdfDict, PdfObject, isArray, isDict, isName, type PdfRef } from './types.js';
import { decodePageContentStreams, pageContentStreams } from './pagecontent.js';
import { ImageInfo, collectImages, collectImagePlacements, type EditableImagePlacement } from './image.js';
import { InlineImageInfo, collectInlineImages } from './inlineimage.js';
import { extractText, extractStructured, walkOpts, TextBlock, type ExtractOptions, type TextReadOptions } from './text.js';
import { readParagraphs, type ParagraphReadOptions } from './paragraphread.js';
import { pageGaps, type PageGapOptions, type PageGapReport } from './pagegaps.js';
import { stackColumns, type ColumnStackReport } from './stackcolumns.js';
import { editableFragments, type EditableTextFragment, type EditableParagraph } from './texttarget.js';
import { searchText, replaceText, TextMatch, type SearchOptions } from './textedit.js';
import { removeAllText } from './removetext.js';
import type { ReplaceTextOptions } from './replacefont.js';
import { restyleText, type TextRestyle, type RestyleTextOptions } from './textrestyle.js';
import { searchAnnotations, searchAnnotationText, type AnnotationMatch, type AnnotationTextMatch } from './annotsearch.js';
import { measureText, stampText, stampTextBlock, StampOptions, TextBlockOptions, AuthoringFont } from './stamp.js';
import { isTextRunList, type TextRun } from './textdecor.js';
import { PageGraphics } from './graphics.js';
import { PageFormat } from './pageformat.js';
import {
  readTransition, readDuration, setTransition, setDuration, type PageTransition,
} from './pagetransition.js';
import { renderPageToSvg, renderPageToSvgAsync, renderPathsToSvg, SvgOptions } from './svgrender.js';
import { renderPageToHtml, renderPageToHtmlAsync, HtmlOptions } from './html.js';
import { renderPageToDocx, renderPageToDocxAsync, type DocxOptions } from './docxexport.js';
import {
  renderPageToMarkdown, renderPageToMarkdownAsync, renderPageToMarkdownAssets, renderPageToMarkdownAssetsAsync,
  type MarkdownExportOptions, type MarkdownExportResult,
} from './mdexport.js';
import { renderPageToPng, renderPageToPngAsync, renderPageToPixelsSteps, type ImageOptions, type PixelOptions, type RasterPixels } from './raster.js';
import { addImage, AddImageOptions } from './imageembed.js';
import { addBarcode, BarcodeSpec, AddBarcodeOptions } from './barcodeplace.js';
import { addSvgObject, AddSVGOptions, AddSVGResult } from './svgembed.js';
import { drawTable, AddTableOptions, AddTableResult } from './tablerender.js';
import { TableBuilder } from './tableauthor.js';
import { drawTOC, AddTOCResult } from './tocrender.js';
import type { TOCEntry, TOCOptions } from './toc.js';
import { redactPage, redactText, RedactOptions } from './redact.js';
import { applyRedactions, ApplyRedactionsOptions, markRedactText, MarkRedactTextOptions } from './redactapply.js';
import { flattenAnnotations } from './flatten.js';
import { stampWith, StampWithOptions, resizePage, scalePage, ResizeOptions } from './compose.js';
import type { Rect } from './text.js';
import { extractTables, type Table, type TableExtractOptions } from './table.js';
import { extractPaths, type EditablePagePath, type PagePath } from './paths.js';
import { extractArtifacts, removeArtifacts, type PageArtifact, type ArtifactFilter } from './artifact.js';
import type { PrinterMarksOptions } from './printermarks.js';
import type { MovieOptions, RichMediaOptions, ScreenOptions, SoundOptions } from './media.js';
import {
  Annotation, wrapAnnotation, addTextNote, TextAnnotation, TextNoteOptions,
  addPrinterMarks, type PrinterMarkAnnotation,
  addStamp, StampAnnotation, StampAnnotationOptions,
  addWatermarkAnnotation, WatermarkAnnotation, WatermarkAnnotationOptions,
  addHighlight, addUnderline, addStrikeOut, addSquiggly, MarkupAnnotation, MarkupOptions,
  addLink, LinkAnnotation, LinkOptions,
  addFileAttachment, FileAttachmentAnnotation, FileAttachmentOptions,
  addSound, SoundAnnotation, addMovie, MovieAnnotation,
  addScreen, ScreenAnnotation, addRichMedia, RichMediaAnnotation,
  addSquare, addCircle, SquareCircleAnnotation, SquareCircleOptions,
  addLine, LineAnnotation, LineOptions,
  addPolygon, addPolyline, PolyAnnotation, PolygonOptions, PolylineOptions,
  addInk, InkAnnotation, InkOptions,
  addFreeText, FreeTextAnnotation, FreeTextOptions,
  addPopup, PopupAnnotation, PopupOptions,
  addRedact, RedactAnnotation, RedactAnnotationOptions,
  addCaret, CaretAnnotation, CaretOptions,
} from './annotation.js';
import {
  addTextField, addCheckbox, addComboBox, addListBox, addPushButton, addSignatureField,
  type TextFieldInit, type CheckboxInit, type ComboBoxInit, type ListBoxInit,
  type PushButtonInit, type SignatureFieldInit,
} from './formcreate.js';
import type { Field, TextField, CheckboxField, ChoiceField, ButtonField } from './formfield.js';
import { addBarcodeField, type BarcodeFieldInit } from './paperbarcode.js';
import { registerStructIds, untagObjects } from './structwrite.js';
import { unlinkRemovedReplyParents } from './annotlinks.js';
import { unlinkVisibilityTargets } from './visibilityactions.js';
import { removeAssociatedFiles } from './embeddedfile.js';
import { checkOnSkipped, markdownElementsSteps, type AddMarkdownResult, type MarkdownFlowOptions } from './mdflow.js';
import { htmlElementsSteps, type AddHtmlResult, type HtmlFlowOptions } from './htmlflow.js';
import { docxElementsSteps, checkDocxOptions, type AddDocxResult, type DocxFlowOptions, type DocxSkipped } from './wmlimport.js';
import { SkipLog, mergeSkipped } from './wmlflow.js';
import type { NotRendered } from './htmlreport.js';
import type { HtmlDocument } from './htmldom.js';
import { placeElementsSteps } from './flowplace.js';
import {
  normalizeNoteOptions, notesAsTrailing, takenIds, NoteLinks, type FlowNoteOptions, type FlowEndnoteOptions,
} from './flownotes.js';
import { paragraph } from './flow.js';
import type { MdDocument } from './mdast.js';
import type { StructElement } from './struct.js';
import type { FlowElement } from './flowelement.js';

/** Validate a rectangle and return a defensive copy. */
function checkBox(key: string, box: number[]): number[] {
  if (
    !Array.isArray(box) ||
    box.length !== 4 ||
    !box.every((x) => typeof x === 'number' && Number.isFinite(x))
  ) {
    throw new TypeError(`${key} must be [llx, lly, urx, ury] (4 finite numbers)`);
  }
  return [...box];
}

/** A single PDF page: a live, mutable handle over its real page dict. */
export class Page {
  constructor(
    private readonly doc: Document,
    /** The live page dict from the objects map (not a copy). */
    readonly Dict: PdfDict,
    /** 1-based position in document order. */
    readonly Number: number,
  ) {}

  /** @internal The owning document (used for cross-document page copy). */
  get Document(): Document {
    return this.doc;
  }

  /** @internal A private page dictionary for staging content and resource edits. */
  copyForContentEdit(): Page {
    return new Page(this.doc, new Map(this.Dict), this.Number);
  }

  /** Resolve an inheritable key: own dict, then up the /Parent chain (cycle-guarded). */
  private inherited(key: string): PdfObject {
    let node: PdfObject = this.Dict;
    const seen = new Set<PdfDict>();
    while (isDict(node)) {
      if (seen.has(node)) break;
      seen.add(node);
      if (node.has(key)) return this.doc.resolve(node.get(key));
      node = this.doc.resolve(node.get('Parent'));
    }
    return null;
  }

  private box(key: string, dflt: number[]): number[] {
    const b = this.inherited(key);
    if (isArray(b) && b.length === 4) {
      const nums = b.map((x) => this.doc.resolve(x)).filter((x): x is number => typeof x === 'number');
      if (nums.length === 4) return nums;
    }
    return dflt;
  }

  /** Unrotated sheet corners [llx, lly, urx, ury]. The nearest MediaBox
   *  entry wins. An absent or unusable result defaults to US Letter.
   *  A null entry currently stops the parent search. */
  get MediaBox(): number[] {
    return this.box('MediaBox', PageFormat.Letter.mediaBox());
  }

  /** Override /MediaBox on this page. Stores a copy of four finite
   *  coordinates in the supplied order. An explicit or inherited
   *  /CropBox stays in effect. Content and explicit print boundaries
   *  keep their coordinates. Check the bleed after shrinking the sheet. */
  set MediaBox(box: number[]) {
    this.Dict.set('MediaBox', checkBox('MediaBox', box));
    this.doc.markModified();
  }

  /** Visible region in unrotated coordinates. The nearest CropBox
   *  entry wins. An absent or unusable result falls back to MediaBox.
   *  A null entry currently stops the parent search. Changing the crop
   *  leaves image samples and redaction coordinates unchanged. Use
   *  GetText({ limitToPageBounds: true }) for a bounded read. */
  get CropBox(): number[] {
    return this.box('CropBox', this.MediaBox);
  }

  /** Override /CropBox on this page and update the effective Rect.
   *  Stores four finite coordinates as given, without clipping to
   *  MediaBox. Rotation affects rendered dimensions. Content outside
   *  the crop remains in the document. */
  set CropBox(box: number[]) {
    this.Dict.set('CropBox', checkBox('CropBox', box));
    this.doc.markModified();
  }

  /** Own-dict (non-inheritable) box read; falls back to CropBox. */
  private ownBox(key: string): number[] {
    const b = this.doc.resolve(this.Dict.get(key));
    if (isArray(b) && b.length === 4) {
      const nums = b.map((x) => this.doc.resolve(x)).filter((x): x is number => typeof x === 'number');
      if (nums.length === 4) return nums;
    }
    return this.CropBox;
  }

  /** Page-local print bleed. An absent or malformed entry follows CropBox.
   *  Without a declared bleed, AddPrinterMarks uses the finished boundary. */
  get BleedBox(): number[] {
    return this.ownBox('BleedBox');
  }

  /** Store a copy of four finite coordinates on this page. Leaves the crop
   *  and the other print boundaries unchanged. */
  set BleedBox(box: number[]) {
    this.Dict.set('BleedBox', checkBox('BleedBox', box));
    this.doc.markModified();
  }

  /** Page-local finished boundary. Falls back to CropBox even when
   *  AddPrinterMarks uses an explicit ArtBox for the finish. */
  get TrimBox(): number[] {
    return this.ownBox('TrimBox');
  }

  /** Store the finished page corners on this page. The stored coordinates
   *  stay fixed when CropBox changes. */
  set TrimBox(box: number[]) {
    this.Dict.set('TrimBox', checkBox('TrimBox', box));
    this.doc.markModified();
  }

  /** Page-local artwork boundary. An absent or malformed entry follows
   *  CropBox independently of TrimBox and BleedBox. */
  get ArtBox(): number[] {
    return this.ownBox('ArtBox');
  }

  /** Store the artwork boundary on this page without moving or clipping
   *  any page content. */
  set ArtBox(box: number[]) {
    this.Dict.set('ArtBox', checkBox('ArtBox', box));
    this.doc.markModified();
  }

  /** Read-only visible rectangle in unrotated page coordinates.
   *  Assign CropBox to change it. */
  get Rect(): number[] {
    return this.CropBox;
  }

  /** Inherited clockwise display rotation in degrees, normalized modulo 360.
   *  Use 0, 90, 180 or 270. The CropBox stays in unrotated PDF coordinates. */
  get Rotate(): number {
    const r = this.inherited('Rotate');
    if (typeof r !== 'number') return 0;
    return ((Math.trunc(r) % 360) + 360) % 360;
  }

  /** Set the page's clockwise rotation in degrees, overriding any inherited
   *  value. Use finite multiples of 90. Nonfinite input can serialize as
   *  /Rotate NaN and trigger recovery on reopen (0jom). */
  set Rotate(deg: number) {
    this.Dict.set('Rotate', ((Math.trunc(deg) % 360) + 360) % 360);
    this.doc.markModified();
  }

  /** The page's /Trans transition dictionary, or undefined when it states none
   *  (32000-1 Table 165) — what a viewer plays on arriving at this page in a
   *  presentation. A present but empty dict reads as `{}`.
   *
   *  Not inherited: /Trans is not an inheritable page attribute, unlike the
   *  {@link Rotate} and {@link Resources} beside it. */
  get Transition(): PageTransition | undefined {
    return readTransition(this.doc, this.Dict);
  }

  /** Replace the page's /Trans WHOLLY; `null` or `undefined` deletes it.
   *
   *  Whole-value rather than `SetViewerPreferences`' merge, because the
   *  dictionary is a UNIT — a style plus that style's parameters — and merging
   *  would leave a stale /SS, or a Glitter-only 315, beside a newly-set style.
   *
   *  Throws TypeError for the wrong kind of value and RangeError for one
   *  outside its allowed set, validating the whole object before writing
   *  anything, so a rejected assignment leaves the page byte-identical. */
  set Transition(t: PageTransition | null | undefined) {
    setTransition(this.doc, this.Dict, t);
  }

  /** The page's /Dur — how long it is displayed before advancing in a
   *  presentation, in seconds — or undefined when it states none.
   *
   *  Distinct from {@link PageTransition.duration} (/D), which is how long the
   *  transition EFFECT runs. Not inherited. */
  get Duration(): number | undefined {
    return readDuration(this.doc, this.Dict);
  }

  /** Write the page's /Dur; `null` or `undefined` deletes it. Throws TypeError
   *  for a value that is not a finite number and RangeError for a negative one. */
  set Duration(seconds: number | null | undefined) {
    setDuration(this.doc, this.Dict, seconds);
  }

  /** The page's resource dictionary, or undefined when absent; inherited. */
  get Resources(): PdfDict | undefined {
    const r = this.inherited('Resources');
    return isDict(r) ? r : undefined;
  }

  /** Decoded bytes in page order, joining /Contents streams with a newline.
   *  Resolves indirect filters and parameters. The cumulative decoded
   *  byte limit excludes the inserted separators. A Form invocation
   *  remains a Do operator. {@link GetText} follows it into the Form.
   *  Empty if absent. Pass to `parseContentStream` to inspect operators
   *  across stream boundaries. The joined list has its own indices. */
  get Contents(): Uint8Array {
    const parts = decodePageContentStreams(this.doc, pageContentStreams(this.doc, this));
    if (parts.length === 0) return new Uint8Array(0);
    const total = parts.reduce((n, p) => n + p.length, 0) + (parts.length - 1);
    const out = new Uint8Array(total);
    let off = 0;
    for (let i = 0; i < parts.length; i++) {
      if (i > 0) out[off++] = 0x0a;
      out.set(parts[i], off);
      off += parts[i].length;
    }
    return out;
  }

  /** Export this page's marks for a layer in the same document as an
   *  unencrypted one-page PDF. Includes nested content even when hidden.
   *  Omits annotations and preserves page boxes and rotation. An unused
   *  layer produces a blank page. Removed or foreign layers raise TypeError.
   *  Shared resources may remain, so use redaction for sensitive content. */
  SaveLayer(layer: Layer): Uint8Array {
    return this.doc.savePageLayer(this, layer);
  }

  /** A fresh array of live handles in /Annots order, including hidden
   *  annotations and widgets. Skips entries that resolve to non-dictionaries.
   *  Edit properties on a handle or inspect its raw `.Dict`. To change page
   *  membership, use a subtype method such as {@link AddTextNote} or call
   *  {@link RemoveAnnotation}. Mutating this array does not edit the page. */
  get Annotations(): Annotation[] {
    const a = this.doc.resolve(this.Dict.get('Annots'));
    if (!isArray(a)) return [];
    const out: Annotation[] = [];
    for (const e of a) {
      const d = this.doc.resolve(e);
      if (isDict(d)) out.push(wrapAnnotation(this.doc, d));
    }
    return out;
  }

  /** Remove the first matching entry from this page's /Annots by handle or
   *  live dictionary identity. After reopening, look up the handle again.
   *  Detach surviving replies and remove matching /OBJR children.
   *  An older object key, nested parent tree or ID tree can retain a
   *  pruned structure element. Removing a widget alone leaves its field.
   *  Remove linked popups separately. A surviving popup can keep its parent
   *  and the parent's text reachable through /Parent after a full save.
   *  Check numeric GoToE targets after removal. Later /Annots positions
   *  shift and an existing link or bookmark can select a different file.
   *  Removal edits the resolved list in place. If two pages reference
   *  the same indirect array, both lose the entry (ccra).
   *  An absent annotation has no effect. Use Form.RemoveField to delete a
   *  field and all its widgets from the form and pages. */
  RemoveAnnotation(a: Annotation | PdfDict): void {
    const target = a instanceof Annotation ? a.Dict : a;
    const arr = this.doc.resolve(this.Dict.get('Annots'));
    if (!isArray(arr)) return;
    for (let i = 0; i < arr.length; i++) {
      if (this.doc.resolve(arr[i]) === target) {
        arr.splice(i, 1);
        const removed = new Set([target]);
        unlinkRemovedReplyParents(this.doc, arr, removed);
        unlinkVisibilityTargets(this.doc, removed);
        // A tagged annotation is also named by an OBJR in the structure tree,
        // which is reachable from /Root — leaving it there keeps the annotation
        // in the saved bytes with no /Annots entry anywhere.
        untagObjects(this.doc, removed);
        const file = target.get('FS');
        const subtype = this.doc.resolve(target.get('Subtype'));
        if (file && isName(subtype) && subtype.name === 'FileAttachment')
          removeAssociatedFiles(this.doc, [file]);
        this.doc.markModified();
        return;
      }
    }
  }

  /** Add a /Text sticky note and return its live handle. The note starts
   *  printable. Supply four finite coordinates for `rect` and optional RGB
   *  components in 0..1 for `color`. Use `popup` to add a companion
   *  window. Check untyped inputs first. Invalid icon, open or author
   *  values can throw TypeError after the note has been attached. */
  AddTextNote(opts: TextNoteOptions): TextAnnotation {
    return addTextNote(this.doc, this, opts);
  }

  /** Add a /Stamp (rubber-stamp) annotation to this page. Provide exactly one of
   *  `name` (named caption), `text` (custom label), or `image` (encoded
   *  bytes). The artwork belongs to the annotation's normal appearance.
   *  SearchAnnotations reads the painted label. SearchAnnotationText
   *  reads the review comment. Editing StampName leaves the label intact. */
  AddStamp(opts: StampAnnotationOptions): StampAnnotation {
    return addStamp(this.doc, this, opts);
  }

  /** Add a printable /Watermark with either WinAnsi text or an encoded image.
   *  The description is independent of the artwork. Use {@link AddStamp} for
   *  a rubber stamp. Neither annotation appears in {@link GetContentStamps}. */
  AddWatermarkAnnotation(opts: WatermarkAnnotationOptions): WatermarkAnnotation {
    return addWatermarkAnnotation(this.doc, this, opts);
  }

  /** Add prepress trim, bleed, registration, color-bar or page information marks.
   *  Grow the media and, by default, the crop as needed. If the crop defines
   *  the finish, preserve the original crop as TrimBox. Returns the annotation
   *  handles, or an empty array for marks written directly into page content. */
  AddPrinterMarks(options: PrinterMarksOptions = {}): PrinterMarkAnnotation[] {
    return addPrinterMarks([this], options);
  }

  /** Fill each quad in {@link MarkupOptions} with translucent yellow by
   *  default. Set `opacity` at creation to override 0.4. A value of 1
   *  can hide the text beneath the fill. Each quad paints separately,
   *  so overlapping areas receive the fill more than once. */
  AddHighlight(opts: MarkupOptions): MarkupAnnotation {
    return addHighlight(this.doc, this, opts);
  }

  /** Draw a horizontal line near the bottom of each quad's bounding box. */
  AddUnderline(opts: MarkupOptions): MarkupAnnotation {
    return addUnderline(this.doc, this, opts);
  }

  /** Draw a horizontal line through the middle of each quad's bounding box. */
  AddStrikeOut(opts: MarkupOptions): MarkupAnnotation {
    return addStrikeOut(this.doc, this, opts);
  }

  /** Draw a zigzag along the bottom of each quad's bounding box. */
  AddSquiggly(opts: MarkupOptions): MarkupAnnotation {
    return addSquiggly(this.doc, this, opts);
  }

  /** Attach a /Link with a PdfAction over an existing page region. Local
   *  GoTo pages start at 1. The default border width is zero. This writes
   *  no caption or appearance stream. The `highlight` option controls
   *  activation feedback. Use {@link AddHighlight} for text markup. */
  AddLink(opts: LinkOptions): LinkAnnotation {
    return addLink(this.doc, this, opts);
  }

  /** Create an AcroForm text field here. Set multiline for wrapped text.
   *  After page-level field creation, get a fresh doc.Form for lookups (c77e). */
  AddTextField(init: Omit<TextFieldInit, 'page'>): TextField {
    return addTextField(this.doc, { ...init, page: this.Number });
  }

  /** Create a paper forms barcode field whose widget lands on this page.
   *  Supply opposite corners in rect. Use fields to select the source
   *  answers and Form.RefreshBarcodes to inspect the calculated value.
   *  For a fixed symbol placed by width and height use AddBarcode. */
  AddBarcodeField(init: Omit<BarcodeFieldInit, 'page'>): TextField {
    return addBarcodeField(this.doc, { ...init, page: this.Number });
  }

  /** Create an AcroForm checkbox whose widget lands on this page.
   *  Use checked for the initial value and exportValue for the marked state. */
  AddCheckbox(init: Omit<CheckboxInit, 'page'>): CheckboxField {
    return addCheckbox(this.doc, { ...init, page: this.Number });
  }

  /** Create an AcroForm combo box whose widget lands on this page.
   *  Use an export string for value, or enable editable for free text. */
  AddComboBox(init: Omit<ComboBoxInit, 'page'>): ChoiceField {
    return addComboBox(this.doc, { ...init, page: this.Number });
  }

  /** Create an AcroForm list box whose widget lands on this page.
   *  Enable multiSelect to supply an array of export strings. */
  AddListBox(init: Omit<ListBoxInit, 'page'>): ChoiceField {
    return addListBox(this.doc, { ...init, page: this.Number });
  }

  /** Create an AcroForm push button whose widget lands on this page.
   *  Use action for activation and actions for field triggers. Specify
   *  `iconPosition` when combining an icon with a nonempty caption.
   *  The position describes the icon before widget rotation. */
  AddPushButton(init: Omit<PushButtonInit, 'page'>): ButtonField {
    return addPushButton(this.doc, { ...init, page: this.Number });
  }

  /** Create an empty AcroForm signature field whose widget lands on this page.
   *  Omit `page` from the options. Pass the returned Field.FullName to
   *  Sign or Certify as fieldName. A visible signing appearance uses
   *  this.Number - 1 and the same rectangle. Omit seedValue and lock
   *  to reserve the field for a document timestamp. */
  AddSignatureField(init: Omit<SignatureFieldInit, 'page'>): Field {
    return addSignatureField(this.doc, { ...init, page: this.Number });
  }

  /** Embed a file and place a /FileAttachment icon annotation on this page. */
  AddFileAttachment(opts: FileAttachmentOptions): FileAttachmentAnnotation {
    return addFileAttachment(this.doc, this, opts);
  }

  /** Store sound samples and their format without playback. Supply the rate in Hz. */
  AddSound(opts: SoundOptions): SoundAnnotation { return addSound(this.doc, this, opts); }

  /** Embed a movie when bytes are supplied. Otherwise store the name as
   *  an external path without opening it. */
  AddMovie(opts: MovieOptions): MovieAnnotation { return addMovie(this.doc, this, opts); }

  /** Embed a media clip with its MIME type in a screen rendition action.
   *  Inspect the stored file through `Rendition?.asset`. */
  AddScreen(opts: ScreenOptions): ScreenAnnotation { return addScreen(this.doc, this, opts); }

  /** Store PDF 2.0 rich media with a static poster or play symbol.
   *  Read the clip through `Content` and an optional player through `Player`.
   *  Rendering and flattening use only the static appearance. */
  AddRichMedia(opts: RichMediaOptions): RichMediaAnnotation { return addRichMedia(this.doc, this, opts); }

  /** Draw a /Square rectangle inside rect. Call RegenerateAppearance
   *  after changing the returned annotation's InteriorColor. */
  AddSquare(opts: SquareCircleOptions): SquareCircleAnnotation {
    return addSquare(this.doc, this, opts);
  }

  /** Draw a /Circle ellipse inside rect. Call RegenerateAppearance
   *  after changing the returned annotation's InteriorColor. */
  AddCircle(opts: SquareCircleOptions): SquareCircleAnnotation {
    return addCircle(this.doc, this, opts);
  }

  /** Add a /Redact review mark. The normal appearance outlines each
   *  quad in `color` at the requested opacity. The original content remains
   *  extractable even if a fill and overlay are specified. Use
   *  {@link ApplyRedactions} to remove it and paint the fill and overlay.
   *  Flattening only bakes the preview and discards the baked mark.
   *  On a tagged page the baked stroke can trigger UntaggedContent.
   *  Check saved text separately even when no warning appears. */
  AddRedact(opts: RedactAnnotationOptions): RedactAnnotation {
    return addRedact(this.doc, this, opts);
  }

  /** Mark each string or RegExp match with at least one glyph rectangle,
   *  including hidden optional content. Return the number of marks.
   *  A multiline match adds one annotation with several quads.
   *  Text remains extractable until
   *  {@link ApplyRedactions} runs. */
  MarkRedactText(find: string | RegExp, opts?: MarkRedactTextOptions): number {
    return markRedactText(this.doc, this, find, opts ?? {});
  }

  /** Draw a /Line between two page points. The annotation rectangle
   *  includes the stroke, optional endings and leader offset. */
  AddLine(opts: LineOptions): LineAnnotation {
    return addLine(this.doc, this, opts);
  }

  /** Add a closed /Polygon with an optional fill. Its initial rectangle
   *  includes at least one point of padding around the vertices. */
  AddPolygon(opts: PolygonOptions): PolyAnnotation {
    return addPolygon(this.doc, this, opts);
  }

  /** Add an open /PolyLine. Specifying a non-None ending reserves
   *  max(8, 3 * width) points around the original vertices. */
  AddPolyline(opts: PolylineOptions): PolyAnnotation {
    return addPolyline(this.doc, this, opts);
  }

  /** Add an /Ink annotation. Each stroke connects at least two points
   *  with straight segments. All strokes share one rectangle. */
  AddInk(opts: InkOptions): InkAnnotation {
    return addInk(this.doc, this, opts);
  }

  /** Add a /FreeText box or callout with a normal appearance and local font
   *  resources. Call {@link FreeTextAnnotation.RegenerateAppearance} after
   *  editing plain Contents, CalloutLine or CalloutEnding. Keep the
   *  new leader and its ending inside the annotation rectangle. */
  AddFreeText(opts: FreeTextOptions): FreeTextAnnotation {
    return addFreeText(this.doc, this, opts);
  }

  /** Suggest a text insertion without editing page text. Set
   *  `symbol: 'paragraph'` at creation to draw a paragraph sign beside
   *  the wedge. The suggested words belong in `contents`. */
  AddCaret(opts: CaretOptions): CaretAnnotation {
    return addCaret(this.doc, this, opts);
  }

  /** Attach a viewer window to an indirect markup annotation on this page.
   *  Avoid using another popup as the parent. A nested window can keep
   *  flattened markup reachable through the parent chain (l3ip).
   *  Pass the parent handle or its Dict. The window defaults to closed,
   *  has no appearance, and points back to the parent via Parent.
   *  Use the popup option on AddFreeText to create both in one call.
   *  To edit a window, update its handle. Calling AddPopup again adds
   *  another entry and replaces the parent's link. */
  AddPopup(opts: PopupOptions): PopupAnnotation {
    return addPopup(this.doc, this, opts);
  }

  /** Image resources on this page and in nested Form XObjects, one handle
   *  per resource entry, including unused names and aliases. Compare
   *  ImageInfo.Stream to identify aliases. Use GetImagePlacements for
   *  individual draws and InlineImages for inline image operators. */
  get Images(): ImageInfo[] {
    return collectImages(this.doc, this.Resources, this);
  }

  /** Measure and edit individual image draws, including inline images and
   *  draws inside Forms. The optional positive finite `minDpi` flags a draw
   *  if either measurable axis is strictly below it. Re-enumerate after edits.
   *  After Reorder, read the page from Document.Pages again for its current
   *  number. A retained Page can report its previous position (oq43).
   *  Use {@link Images} for page-wide edits to an image resource. */
  GetImagePlacements(options: { minDpi?: number } = {}): EditableImagePlacement[] {
    return collectImagePlacements(this.doc, this, options.minDpi);
  }

  /** Inline (`BI … EI`) images drawn by this page, in content order,
   *  descending into Form XObjects; [] when none.
   *
   *  Deliberately separate from {@link Images}, which enumerates image
   *  XObjects. An inline image lives in no object and has no resource name, so
   *  the two are addressed differently and neither collection contains the
   *  other's entries.
   *
   *  A repeated Form can contribute an entry per draw. Enumerate again
   *  after redaction to read changed samples. Removal can also shift
   *  the operator address used by `InlineImageInfo.Remove`. */
  get InlineImages(): InlineImageInfo[] {
    return collectInlineImages(this.doc, this);
  }

  /** Marked /Artifact scopes in opening order, including Form XObjects.
   *  A bare BMC supplies no properties. A BDC can name a type, subtype,
   *  attached edges and bounds. Check bboxSource for declared or measured
   *  bounds. Empty scopes can have neither.
   *
   *  Each nested scope records its parent's address. Read again after
   *  edits that shift operator positions, or use {@link RemoveArtifacts}
   *  to remove several matching scopes together. */
  get Artifacts(): PageArtifact[] {
    return extractArtifacts(this.doc, this);
  }

  /** Delete the marked scopes selected by a predicate or by type, subtype
   *  or both. An empty object or missing filter throws TypeError. Returns
   *  the number of distinct selected addresses. A selected parent removes
   *  all its contents, including unselected children. The edit prunes
   *  resources used only by the removed content. A bottom Bates number and
   *  a running footer can both match `{ subtype: 'Footer' }`. */
  RemoveArtifacts(filter: ArtifactFilter): number {
    return removeArtifacts(this.doc, this, filter);
  }

  /** Read page content and Form XObjects in reading order (default),
   *  raw drawing order or a fixed-pitch grid. Invisible OCR text is
   *  extractable. An image alone contributes no text.
   *  Reading order can insert a space when the gap after a glyph's advance
   *  exceeds a quarter of the next glyph's effective size. A TJ adjustment
   *  can create this gap within a single show operation.
   *  Extraction can miss text if a /Contents stream ends with operands
   *  for an operator in the next stream. Inspect the joined {@link Contents}.
   *  Simple fonts index /Widths by character code and Type 0 fonts
   *  index the descendant's /W by CID. One code can yield several characters.
   *  A rectangle or the CropBox can limit extraction to fully contained glyph advances.
   *  `/ToUnicode` takes precedence per code. Simple fonts fall back to
   *  `/Differences` and the base encoding, including StandardEncoding.
   *  For Type 0 fonts, Adobe collection tables fill gaps by CID when available.
   *  Reading order follows vertical columns top to bottom and right to left.
   *  Raw mode follows drawing order. Grid mode aligns columns using a
   *  fixed pitch. Rectangle and CropBox filters use both endpoints of
   *  each glyph advance in unrotated page coordinates.
   *  With `actualText: true`, emit the outermost replacement once per
   *  span. Excluding any glyph in a span excludes the entire replacement.
   *  Returns "" for pages with no text-showing operators.
   *
   *  `glyphRecovery` matches eligible symbolic TrueType glyphs against
   *  caller-supplied outlines for this read. It leaves font mappings intact.
   *  The selected glyphs must include a mapped code below 32 in that font.
   *  A separate search needs its own recovery options.
   *  Pass `{ includeHidden: true }` to include content on layers switched
   *  off in the document's default optional-content configuration. */
  GetText(options?: TextReadOptions): string {
    return extractText(this.doc, this, options);
  }

  /** Return editable fragments in drawing order. Each carries a page-space
   *  box `quad` [left, bottom, right, top], font size and optional font name.
   *  A run can span multiple text strings. Editing requires one contiguous
   *  range in a single string. Read fresh handles after an edit.
   *  For a lowered glyph within a run, check {@link Search} hits because
   *  the fragment box can omit the drop. Use {@link GetStructuredText} for
   *  geometric grouping. Vertical runs have `vertical: true`.
   *  Optional bold and italic flags come from the font. A smaller raised or
   *  lowered run can carry `script`. Inspect glyphs for fill colour because
   *  one fragment can span a colour change.
   *  Horizontal Type 3 advances use the first FontMatrix coefficient.
   *  The painted procedure can extend outside the fragment or be missing.
   *  Embedded programs can supply advances for gaps in PDF widths. For a
   *  Standard-14 font without either, advances use the face's AFM metrics.
   *  Use {@link GetText} for column reading order. An empty page returns [].
   *  Pass `{ includeHidden: true }` to include text on switched-off layers. */
  GetTextFragments(options?: ExtractOptions): EditableTextFragment[] {
    return editableFragments(this.doc, this, options);
  }

  /** Group fragments by their lower edges and use vertical gaps and left edges
   *  to group lines into blocks. Lines run top to bottom and their plain
   *  fragments run left to right. Columns can share a line. Each line and
   *  block combines the reported fragment boxes in its page-space `quad`.
   *  Inferred spaces count toward style offsets in the line text.
   *  Returns [] without text.
   *  Pass `{ includeHidden: true }` to include switched-off layers.
   *  Use {@link GetTextFragments} for editable runs in drawing order. */
  GetStructuredText(options?: ExtractOptions): TextBlock[] {
    return extractStructured(this.doc, this, options);
  }

  /** Preview upward text moves on a single-column page. The default body
   *  spans the middle 80% of the CropBox height. Fixed headers and footers
   *  can appear in `skipped` alongside eligible `moves`. */
  AnalyzeGaps(options: PageGapOptions = {}): PageGapReport {
    return pageGaps(this.doc, this, options, false);
  }

  /** Remeasure the live page and apply eligible moves in one edit.
   *  Pass the same `body` as in AnalyzeGaps to reuse its margins.
   *  An empty `moves` array means the page was left unchanged. */
  CompactGaps(options: PageGapOptions = {}): PageGapReport {
    return pageGaps(this.doc, this, options, true);
  }

  /** Preview two or three left-to-right columns of horizontal text.
   *  Check `columns` for line counts and translations in reading order,
   *  or `skipped` for the reason the layout was declined. */
  AnalyzeColumns(): ColumnStackReport {
    return stackColumns(this.doc, this, false);
  }

  /** Recheck this page and stack whole columns below the first one.
   *  Keep line breaks and move supported single-column highlights with
   *  their text. A skipped layout leaves the page unchanged. */
  StackColumns(): ColumnStackReport {
    return stackColumns(this.doc, this, true);
  }

  /** Read paragraphs in column order. Set joinContinuations to follow
   *  column breaks on this page. Only unjoined paragraphs support Align. */
  GetParagraphs(options?: ParagraphReadOptions): EditableParagraph[] {
    return readParagraphs([this], options);
  }

  /** Reconstruct tables on the page. When the page is tagged and exposes
   *  `/Table` structure elements, the structure tree is used as the
   *  authoritative source for rows/cells/spans (with header/scope/section and
   *  summary semantics); otherwise tables are detected from ruling lines and
   *  text geometry. Geometry groups crossing rules into grids, then checks
   *  the remaining text for borderless tables. It sorts outer tables by
   *  descending top edge, then left to right. If slightly offset rules
   *  join distant grids, select each region separately. A tagged table
   *  can have one cell. A top-level ruled grid needs an interior divider even when
   *  the box contains text. Aligned text inside an undivided frame can
   *  still form a borderless grid. A tagged table can include later pages
   *  whose printed rows may also be detected there by geometry. Use
   *  Document.GetTables({ stitch: false }) to read separate slices.
   *  Geometry uses one dominant angle per page. For a rotated grid,
   *  rotate the upright table, row and cell corners about the origin
   *  by table.angle radians to recover page coordinates before the
   *  separate display rotation in Page.Rotate. A page-space
   *  region selects tagged tables by centre and filters geometry before
   *  detection. Use `{ structure: 'off', includeHidden: true }` to inspect
   *  text on hidden layers. Read child grids recursively through
   *  cell.tables. Ruled children need at least two rows and two columns
   *  and can share the containing cell's borders. Separate inset grids
   *  in one cell can merge. Try one region per grid in that case.
   *  Only outer tables appear here. Returns [] when none found. */
  GetTables(options?: TableExtractOptions): Table[] {
    return extractTables(this.doc, this, options);
  }

  /** Read page and Form paths in drawing order. One handle covers all
   *  subpaths of a paint operation, including a combined fill and stroke.
   *  A clip-only path has both paints null. Apply ctm to local points.
   *  bbox already uses page coordinates. A Form can report default colors
   *  and width when it relies on the caller's graphics state.
   *  Pass `{ includeHidden: true }` to include hidden layers. Extract again
   *  after edits. Returns [] if no paths qualify. Resource limits propagate. */
  GetPaths(options?: ExtractOptions): EditablePagePath[] {
    return extractPaths(this.doc, this, walkOpts(options));
  }

  /** Find every occurrence of `find` (a literal string or RegExp) in the page's
   *  text, using the same word/line assembly as `GetText`. Each match carries the
   *  matched substring, a box per line with matched glyphs and the glyph
   *  events behind it. Matches without glyphs have empty `quads` and `hits`.
   *  {@link RedactText} and {@link MarkRedactText} skip those matches.
   *  With `actualText: true`, any part of a replacement matches the full
   *  span's glyphs. `glyphRecovery` marks
   *  inferred hits while preserving source codes and positions.
   *  A `region` filters glyph centres before assembling lines. Its edges
   *  are inclusive. A RegExp is always applied globally. Set `includeHidden`
   *  to include disabled layers as the editing methods do. Search again
   *  after edits because operator addresses can change. */
  Search(find: string | RegExp, options?: SearchOptions): TextMatch[] {
    return searchText(this.doc, this, find, options);
  }

  /** Search the text drawn by each visible annotation's normal appearance.
   *  A match contains the annotation, matched text and one page-space quad
   *  per line. Matches cannot cross appearances. RegExp searches are global.
   *  `ignoreCase`, `wholeWord` and `region` work as for {@link Search}.
   *  Hidden, NoView, popup and switched-off annotations remain excluded
   *  even with `includeHidden`.
   *
   *  Appearance glyphs have no editable page-content address. Redacting
   *  their quads can remove whole intersecting annotations and any page
   *  content underneath. */
  SearchAnnotations(find: string | RegExp, options?: Omit<SearchOptions, 'actualText' | 'glyphRecovery'>): AnnotationMatch[] {
    return searchAnnotations(this.doc, this, find, options);
  }

  /** Search every annotation, including Hidden, NoView and popup entries.
   *  Within each annotation the order is body (`/Contents`), author (`/T`),
   *  subject (`/Subj`) and plain text extracted from rich content (`/RC`).
   *  Strings match literally and regular expressions search globally.
   *  Matches identify the entry and value without geometry. The same words
   *  can also occur in an appearance. */
  SearchAnnotationText(find: string | RegExp): AnnotationTextMatch[] {
    return searchAnnotationText(this.doc, this, find);
  }

  /** Replace page text, including hidden layers, and return the number of
   *  matches backed by glyphs. The default positioning can leave gaps or
   *  overlaps. Use `adjust` to shift following text, redistribute word
   *  spacing or reflow the affected paragraphs. A region filters matches,
   *  but editing a reused Form can also change another draw on this page.
   *  By default the matched font is tried first. `matchRegisteredFonts`
   *  and `fallbackFonts` can supply missing glyphs. An undrawable character
   *  throws `UnsupportedFeatureError` unless `onUndrawable` is supplied
   *  to report and omit it. Search again after editing. */
  ReplaceText(find: string | RegExp, replacement: string, options?: ReplaceTextOptions): number {
    return replaceText(this.doc, this, find, replacement, options);
  }

  /** Change how matched text LOOKS without changing what it says (u3l5.6):
   *  `style.color`, `fontSize` and `font` rewrite each match in place — colour
   *  alone keeps the original glyph bytes — and `underline`, `strikethrough`
   *  and `background` decorate it with `AddText`'s geometry. `options` take
   *  `ReplaceText`'s search, font-fallback and `adjust` options. A match that
   *  cannot be restyled throws `UnsupportedFeatureError` and changes nothing.
   *  Returns the number of matches. */
  RestyleText(find: string | RegExp, style: TextRestyle, options?: RestyleTextOptions): number {
    return restyleText(this.doc, this, find, style, options);
  }

  /** Horizontal advance of `text` in points at `fontSize` (default 12) for `font`:
   *  one of the 12 Latin Standard-14 faces (default Helvetica) or an embedded
   *  font handle from {@link Document.AddFont}. Measurement records no glyphs
   *  for embedding. The ink can extend beyond the advance. Inherits the font's shaping
   *  default. Pass the same direction, script, language and feature overrides
   *  as {@link AddText} to include the same glyph advances. An ordered
   *  `fallbackFonts` list selects a covering face per cluster, as in AddText.
   *  An empty list requires the primary face to cover every cluster.
   *  Supply the same list when measuring, wrapping and painting.
   *  Use a positive finite size. Measurement alone can accept a font name
   *  or size that drawing rejects (cvut). */
  MeasureText(
    text: string, fontSize = 12, font: AuthoringFont = 'Helvetica',
    opts: Pick<StampOptions, 'shape' | 'dir' | 'script' | 'language' | 'features' | 'fallbackFonts'> = {},
  ): number {
    return measureText(text, fontSize, font, opts.shape, opts.dir, opts.script, opts.language, opts.features, opts.fallbackFonts);
  }

  /** Stamp one line at baseline anchor (x, y) in PDF user space, preserving
   *  existing content. The anchor defaults to the left end of the line.
   *  Use `align` to anchor its centre or right end. Rotation is about
   *  that anchor. The default 12-point Helvetica stamp draws over prior
   *  content. Set `behind` for an underlay. Stamps sharing a `stampId`
   *  on this page can be removed together with {@link RemoveContentStamps}
   *  after reopening. Use {@link AddTextBlock}
   *  for wrapping. Without `fallbackFonts`, WinAnsi and unshaped embedded
   *  stamps silently skip characters the selected face cannot encode.
   *  For an embedded font, {@link StampOptions.shape} (with `dir`/`script`/
   *  `language` and `features`) enables bidi reordering, Arabic joining
   *  and OpenType substitution and positioning. Supply text in logical
   *  order. Standard-14 fonts ignore shaping options. A shaped stamp can
   *  draw in visual order. Supply `fallbackFonts: []` for strict coverage
   *  with the primary face and a logical /ActualText span. */
  AddText(text: string, x: number, y: number, options?: StampOptions): void {
    stampText(this.doc, this, text, x, y, options ?? {});
  }

  /** List stream-identified placements and C++ AspStamp text blocks in
   *  paint order, including hidden placements and repeated IDs. Numeric
   *  and string IDs are distinct. Excludes stamp annotations.
   *  A partially redacted image can remain visible after losing its
   *  placement ID (2hp6). Check GetImagePlacements() separately. */
  GetContentStamps(): ContentStamp[] {
    return this.InspectContentStamps().stamps.map(({ id, kind }) => ({ id, kind }));
  }

  /** Inspect visible and hidden placements in paint order. Repeated IDs
   *  select a group. Overlapping scopes are flagged as ambiguous. Inspect
   *  again after edits because stream and operator positions may change. */
  InspectContentStamps(): ContentStampInventory {
    return inspectContentStamps(this.doc, this);
  }

  /** Set the absolute page-space anchor of each match, including hidden ones.
   *  Repeated moves use the original anchor. Returns the number changed. */
  MoveContentStamps(id: ContentStamp['id'], x: number, y: number): number {
    return editContentStamps(this.doc, this, id, { x, y });
  }

  /** Hide each matching placement with an empty clip. Content remains
   *  recoverable via {@link ShowContentStamps}. Returns the number changed. */
  HideContentStamps(id: ContentStamp['id']): number {
    return editContentStamps(this.doc, this, id, 'hide');
  }

  /** Restore hidden placements at their current positions. Returns the number changed. */
  ShowContentStamps(id: ContentStamp['id']): number {
    return editContentStamps(this.doc, this, id, 'show');
  }

  /** Remove matching placement streams and AspStamp blocks on this page.
   *  Return the number removed, or zero for no match. The ID must be a
   *  nonempty string or safe integer. Numeric and string IDs are distinct. */
  RemoveContentStamps(id: ContentStamp['id']): number {
    return editContentStamps(this.doc, this, id, 'remove');
  }

  /** Wrap `text` in [x, y, w, h] from the lower-left corner in PDF user
   *  space. Height limits the number of complete lines. The rectangle
   *  does not clip the ink. Explicit newlines end paragraphs. A word wider
   *  than the box can split at Unicode line breaks, including between CJK
   *  ideographs, with or without shaping. An unbreakable segment can
   *  overflow horizontally. A split inside a word adds no space to the
   *  remainder. A style change alone does not split a word. Continue
   *  with the returned runs to preserve their colours and fonts.
   *  Returns `null` when nothing remains to lay out, including for wholly
   *  undrawable input. If the first line is too tall, retry with more
   *  height. Keep the original text because the remainder can lose
   *  leading spaces even when nothing fits (nm8h). Set `rotate` to turn
   *  the laid-out lines about (x, y) in degrees, positive counter-clockwise.
   *  The angle preserves the remainder. Link annotations and inline
   *  boxes currently stay in their unrotated positions.
   *  Existing content is preserved. Shaping takes the same `shape`, `dir`,
   *  `script`, `language` and `features` options as {@link AddText}.
   *  Each styled span shapes independently within a line.
   *
   *  Pass a {@link TextRun} list instead of a string to mix fonts, sizes, colours
   *  and decorations within the block; the remainder comes back as runs. */
  AddTextBlock(
    text: string, rect: [number, number, number, number], options?: TextBlockOptions,
  ): string | null;
  AddTextBlock(
    runs: TextRun[], rect: [number, number, number, number], options?: TextBlockOptions,
  ): TextRun[] | null;
  AddTextBlock(
    content: string | TextRun[], rect: [number, number, number, number], options?: TextBlockOptions,
  ): string | TextRun[] | null {
    // Two identical arms: TypeScript resolves an overloaded call by picking one
    // signature, and a `string | TextRun[]` argument matches neither. Narrowing
    // first is what lets each arm pick its own.
    return isTextRunList(content)
      ? stampTextBlock(this.doc, this, content, rect, options ?? {})
      : stampTextBlock(this.doc, this, content, rect, options ?? {});
  }

  /** Lay a Markdown document into the rectangle [x, y, w, h] (PDF user space,
   *  `y` the bottom edge) on this page. Existing content is preserved.
   *
   *  Returns `usedHeight`, the `skipped` report, and a `remainder` of the
   *  elements that did not fit — pass it to `placeElements` to continue into
   *  another rect or page. Supply `structParent` for tagged placement.
   *  Notes follow the content inside this rectangle. Links to and from
   *  notes are finalized on return. For automatic pagination with links
   *  across pages use `Document.AddMarkdown` or a `Flow`. */
  AddMarkdown(src: string | MdDocument, rect: [number, number, number, number], options: MarkdownFlowOptions & {
      /** Gap between consecutive blocks, on top of the style's own spacing.
       *  Default 0. */
      paragraphSpacing?: number;
      /** Grouping element the content tags under. Omit for untagged output. */
      structParent?: StructElement;
    } = {}): AddMarkdownResult {
    return runOperation('AddMarkdown', options, (context) => this.addMarkdownSteps(src, rect, options, context));
  }

  /** Cooperatively yield between work units of {@link AddMarkdown}.
   *  Cancellation leaves completed edits; do not mutate the document while pending. */
  AddMarkdownAsync(src: string | MdDocument, rect: [number, number, number, number], options: MarkdownFlowOptions & {
      /** Gap between consecutive blocks, on top of the style's own spacing.
       *  Default 0. */
      paragraphSpacing?: number;
      /** Grouping element the content tags under. Omit for untagged output. */
      structParent?: StructElement;
    } = {}): Promise<AddMarkdownResult> {
    return runOperationAsync('AddMarkdown', options, (context) => this.addMarkdownSteps(src, rect, options, context));
  }

  private *addMarkdownSteps(src: string | MdDocument, rect: [number, number, number, number], options: MarkdownFlowOptions & {
      /** Gap between consecutive blocks, on top of the style's own spacing.
       *  Default 0. */
      paragraphSpacing?: number;
      /** Grouping element the content tags under. Omit for untagged output. */
      structParent?: StructElement;
    }, context: OperationContext): OperationSteps<AddMarkdownResult> {
    // See Document.AddMarkdown: a fresh array on the way out (kk3q).
    checkOnSkipped(options);
    const late: string[] = [];
    const onSkipped = (s: string): void => { late.push(s); options.onSkipped?.(s); };
    const { elements, skipped } = (yield* markdownElementsSteps(src, { ...options, onSkipped }, context));
    // One rect has no column foot and no next column: GFM footnotes are
    // numbered and placed AFTER the content, inside the same rect (v9j3.3.1).
    // The note size is the one the bodies were mapped at, so the gutter mark
    // matches them in either placement (v9j3.3.1 review).
    const fontSize = options.style?.footnoteSize ?? 8;
    const t = this.trailingNotes(elements, { fontSize }, { fontSize }, options.structParent);
    try {
    const { usedHeight, remainder } = (yield* placeElementsSteps(this.doc, this, t.placed, rect, {
      paragraphSpacing: options.paragraphSpacing,
      structParent: options.structParent,
    }, context));
    return { usedHeight, remainder, skipped: [...skipped, ...late] };

    } finally { t.done(); }
}

  /** Notes for one rect (v9j3.3.1/.2): numbered and placed after the content,
   *  tagged under `structParent` as a flow tags them. Returns the elements to
   *  place and a `done()` that registers the note IDs once placement is over. */
  private trailingNotes(
    elements: FlowElement[], foot: FlowNoteOptions, end: FlowEndnoteOptions, structParent: StructElement | undefined,
  ): { placed: FlowElement[]; done(): void } {
    const root = structParent !== undefined ? this.doc.GetStructTree() ?? undefined : undefined;
    const tagging = structParent !== undefined && root !== undefined
      ? { parent: structParent, taken: takenIds(this.doc, root.Dict), entries: [] as Array<[string, PdfRef]> }
      : undefined;
    const links = new NoteLinks(this.doc);
    const placed = notesAsTrailing(elements, normalizeNoteOptions(foot, 'footnote'), normalizeNoteOptions(end, 'endnote'),
      (t, size) => paragraph(t, { fontSize: size }), tagging, links);
    return {
      placed,
      done: () => {
        // Placement is over: write the note links (v9j3.3.4).
        links.finish();
        if (tagging !== undefined && root !== undefined && tagging.entries.length > 0)
          registerStructIds(this.doc, root.Dict, tagging.entries);
      },
    };
  }

  /** Lay out HTML in `[x, y, width, height]` on this page. The rectangle uses
   *  PDF user space, with `y` at the bottom edge and `width` as the CSS
   *  containing width. Returns `usedHeight`, `skipped`, `unsupported` and
   *  the unplaced `remainder`. A forced break can leave room unused. Pass
   *  the remainder to `placeElements` at the same width to retain percentage
   *  sizes. Placing a target from the remainder can add a forward link
   *  to the earlier page. If the first element cannot fit, increase the height or use
   *  `Document.AddHtml` or a `Flow` for automatic pagination. */
  AddHtml(src: string | HtmlDocument, rect: [number, number, number, number], options: HtmlFlowOptions & {
      /** Gap between consecutive blocks, on top of the CSS margins. Default 0,
       *  and leaving it there is what lets a collapsed margin reproduce
       *  exactly — flow.ts ADDS this between every pair. */
      paragraphSpacing?: number;
      /** Grouping element the content tags under. Omit for untagged output. */
      structParent?: StructElement;
    } = {}): AddHtmlResult {
    return runOperation('AddHtml', options, (context) => this.addHtmlSteps(src, rect, options, context));
  }

  /** Cooperatively yield between work units of {@link AddHtml}.
   *  Cancellation leaves completed edits; do not mutate the document while pending. */
  AddHtmlAsync(src: string | HtmlDocument, rect: [number, number, number, number], options: HtmlFlowOptions & {
      /** Gap between consecutive blocks, on top of the CSS margins. Default 0,
       *  and leaving it there is what lets a collapsed margin reproduce
       *  exactly — flow.ts ADDS this between every pair. */
      paragraphSpacing?: number;
      /** Grouping element the content tags under. Omit for untagged output. */
      structParent?: StructElement;
    } = {}): Promise<AddHtmlResult> {
    return runOperationAsync('AddHtml', options, (context) => this.addHtmlSteps(src, rect, options, context));
  }

  private *addHtmlSteps(src: string | HtmlDocument, rect: [number, number, number, number], options: HtmlFlowOptions & {
      /** Gap between consecutive blocks, on top of the CSS margins. Default 0,
       *  and leaving it there is what lets a collapsed margin reproduce
       *  exactly — flow.ts ADDS this between every pair. */
      paragraphSpacing?: number;
      /** Grouping element the content tags under. Omit for untagged output. */
      structParent?: StructElement;
    }, context: OperationContext): OperationSteps<AddHtmlResult> {
    // See Document.AddHtml: a fresh array on the way out, never a mutation of
    // the one htmlElements returned (zch2.16).
    const late: NotRendered[] = [];
    const sink = (r: NotRendered): void => {
      late.push(r);
      options.onNotRendered?.(r);
    };
    const { elements, skipped, unsupported } =
      (yield* htmlElementsSteps(this.doc, src, rect[2], { ...options, onNotRendered: sink }, context));
    const { usedHeight, remainder } = (yield* placeElementsSteps(this.doc, this, elements, rect, {
      paragraphSpacing: options.paragraphSpacing,
      structParent: options.structParent,
    }, context));
    return { usedHeight, remainder, skipped: [...skipped, ...late], unsupported };
  }

  /** Reflow .docx bytes inside [x, y, width, height]. Explicit page and
   *  column breaks are reported and layout continues in the same box.
   *  Notes follow the body. Check remainder for unplaced elements even
   *  when skipped is empty. The result also includes usedHeight. */
  AddDocx(bytes: Uint8Array, rect: [number, number, number, number], options: DocxFlowOptions & { structParent?: StructElement } = {}): AddDocxResult {
    return runOperation('AddDocx', options, (context) => this.addDocxSteps(bytes, rect, options, context));
  }

  /** Cooperatively yield between work units of {@link AddDocx}.
   *  Cancellation leaves completed edits; do not mutate the document while pending. */
  AddDocxAsync(bytes: Uint8Array, rect: [number, number, number, number], options: DocxFlowOptions & { structParent?: StructElement } = {}): Promise<AddDocxResult> {
    return runOperationAsync('AddDocx', options, (context) => this.addDocxSteps(bytes, rect, options, context));
  }

  private *addDocxSteps(bytes: Uint8Array, rect: [number, number, number, number], options: DocxFlowOptions & { structParent?: StructElement }, context: OperationContext): OperationSteps<AddDocxResult> {
    checkDocxOptions(options);
    const late = new SkipLog();
    const onSkipped = (s: DocxSkipped): void => { late.add(s.name, s.kind, s.count); options.onSkipped?.(s); };
    const { segments, skipped, notes } = (yield* docxElementsSteps(this.doc, bytes, rect[2], { ...options, onSkipped }, context));
    if (segments.length > 1) late.add('w:br (page)', 'degraded', segments.length - 1);
    // Word's notes, numbered by Word's properties and placed after the content
    // inside the rect (v9j3.3.2).
    const t = this.trailingNotes(segments.flat(), notes.footnotes, notes.endnotes, options.structParent);
    try {
    const { usedHeight, remainder } = (yield* placeElementsSteps(this.doc, this, t.placed, rect, {
      paragraphSpacing: 0, structParent: options.structParent,
    }, context));
    return { usedHeight, remainder, skipped: mergeSkipped(skipped, late.list()) };

    } finally { t.done(); }
}

  /** Start a buffered vector-drawing session on this page. Operators are
   *  accumulated until you call apply(), which splices them into /Contents
   *  while preserving existing content. Start a fresh builder after a
   *  nonempty apply() or a rejected path coordinate. */
  Graphics(): PageGraphics {
    return new PageGraphics(this.doc, this);
  }

  /** Render a standalone SVG string using the page rotation and crop box
   *  by default. Set `annotations: false` to omit visible annotation and
   *  widget appearances. Text and text clips use the viewer's fonts. Vertical runs
   *  position a tspan per glyph. Axial and radial shadings use native SVG
   *  gradients. Pattern fills on outline text use a temporary glyph clip.
   *  Check stroked text against ToPixels. SVG can omit stroking alpha
   *  or emit a hairline as an invisible zero-width stroke.
   *  A selected fill pattern can hide a solid text stroke in modes 1, 2, 5 and 6.
   *  Patterned strokes clip to filled outlines. An empty outline can
   *  leave the pattern unclipped. A dashed outline can lose the join
   *  where a closed path starts. Tiling patterns and soft masks use SVG
   *  patterns and masks. CSS handles blending and isolation. Group opacity
   *  can isolate an inner blend from the page. SVG omits the luminosity
   *  mask backdrop and treats knockout groups as ordinary groups.
   *  CSS isolation cannot reset the backdrop between paints. Compare
   *  the overlap with {@link ToPixels} at the intended output scale.
   *  Both SVG routes can extend native gradients beyond their PDF bounds
   *  or lose shading opacity. Use ToImage to check the backdrop.
   *  For function and mesh shadings use Document.ToSvgBundle
   *  to obtain PNG patches in place of the standalone gray fallback. */
  ToSvg(options?: SvgOptions): string {
    return renderPageToSvg(this.doc, this, options);
  }

  /** Export selected path snapshots as a standalone SVG in CropBox coordinates. */
  PathsToSvg(paths: readonly PagePath[]): string {
    return renderPathsToSvg(this, paths);
  }

  /** Yield between rendering and assembly; a page render itself is atomic. */
  ToSvgAsync(options?: SvgOptions): Promise<string> {
    return renderPageToSvgAsync(this.doc, this, options);
  }

  /** Export this page as HTML. Semantic mode keeps the ancestors of tagged
   *  content on this page or infers structure from layout on untagged input.
   *  An element spanning pages can supply its complete ActualText on each.
   *  An untagged text page can be omitted from a partly tagged document.
   *  A table can belong to this page through its cells alone.
   *  A tagged table spanning several pages can include rows from other
   *  pages. Compare Document.ToHtmlBundle({ split: true }) for page rows.
   *  Semantic mode includes detected vector plots as PNG crops. For a
   *  figure spanning pages, only this page's crops and marked images qualify.
   *  A tagged figure can retain its description without an image source.
   *  Without a plot crop, a nested caption can be omitted. Keep an
   *  editable caption in a sibling paragraph.
   *  Fixed mode positions vertical glyphs individually using PDF metrics.
   *  It omits invisible text runs, including invisible OCR layers.
   *  Use `fragment: true` for body markup without the page and font CSS. */
  ToHtml(options?: HtmlOptions): string {
    return renderPageToHtml(this.doc, this, options);
  }

  /** Export HTML asynchronously with cooperative progress and cancellation. */
  ToHtmlAsync(options?: HtmlOptions): Promise<string> {
    return renderPageToHtmlAsync(this.doc, this, options);
  }

  /** Export this page as a GFM string with inline images. Uses tags where
   *  available and text geometry, fonts and annotations for inferred content.
   *  Detected plots include their labels in the PNG. If an inferred crop
   *  takes a table header, compare {@link GetTables} (tzou). For separate image
   *  files use {@link ToMarkdownAssets}. Damage can leave
   *  partial output. Resource limits, cancellation and caller errors propagate. */
  ToMarkdown(options?: MarkdownExportOptions): string {
    return renderPageToMarkdown(this.doc, this, options);
  }

  /** Export Markdown asynchronously with cooperative progress and cancellation. */
  ToMarkdownAsync(options?: MarkdownExportOptions): Promise<string> {
    return renderPageToMarkdownAsync(this.doc, this, options);
  }

  /** Render this page to a `.docx`. Flow mode includes detected plots
   *  as PNGs at their displayed size. See `Document.ToDocx`. */
  ToDocx(options?: DocxOptions): Uint8Array {
    return renderPageToDocx(this.doc, this, options);
  }

  /** Export DOCX asynchronously with cooperative progress and cancellation. */
  ToDocxAsync(options?: DocxOptions): Promise<Uint8Array> {
    return renderPageToDocxAsync(this.doc, this, options);
  }

  /** Render this page to Markdown plus the image files it references.
   *  Asset numbering restarts on each call. Use `Document.ToMarkdownAssets`
   *  to share files across pages. */
  ToMarkdownAssets(options?: MarkdownExportOptions): MarkdownExportResult {
    return renderPageToMarkdownAssets(this.doc, this, options);
  }

  /** Export Markdown and its image assets asynchronously with cooperative progress and cancellation. */
  ToMarkdownAssetsAsync(options?: MarkdownExportOptions): Promise<MarkdownExportResult> {
    return renderPageToMarkdownAssetsAsync(this.doc, this, options);
  }

  /** Render one image as PNG (default), JPEG, TIFF, BMP, GIF or lossless
   *  WebP. WebP requires webpExecutable. Use quality for JPEG and compression
   *  for TIFF. Deflate, uncompressed, LZW and PackBits work in all TIFF
   *  modes. For a multi-page TIFF use {@link Document.ToTiff}.
   *  Only RGB PNG, TIFF and WebP support a translucent backdrop.
   *  JPEG supports RGB and gray. Fax TIFF ('g3' or 'g4') requires
   *  `mode: 'bilevel'`. With RGB or gray the backend can run before
   *  the encoder rejects incompatible fax settings.
   *  The built-in renderer paints visible annotation and widget appearances
   *  over page content by default. Set `annotations: false` to omit them.
   *  It handles text paint and clipping modes, Type 3
   *  glyph procedures, embedded Type 1 outlines and all seven shading types,
   *  including Type 4 calculator functions in shadings and tint transforms.
   *  Detected calculator faults use range midpoints for the affected input.
   *  It tiles patterns over fills and stroke outlines and applies fill and
   *  stroke opacity, blend modes and alpha or luminosity soft masks.
   *  Luminosity masks use the /BC backdrop. Mask transfer functions (/TR)
   *  are ignored. Group opacity applies once to the composited artwork.
   *  In a knockout group each element starts with the group's initial
   *  backdrop, transparent for isolated groups or inherited for non-isolated
   *  groups. Check partially covered edges, zero-opacity fills and
   *  translucent images separately. Earlier paint can remain visible.
   *  Each text-showing operation counts as one knockout element.
   *  Overprint has a separate RGB approximation.
   *  Gray, bilevel and indexed modes change only the encoded output.
   *  TIFF supports `indexed4` and `indexed8` with an opaque background
   *  and an optional synchronous `paletteMapper`. For bilevel TIFF,
   *  supply `bradley` to compare each pixel with its local mean.
   *  Anti-aliased vector fills (nonzero/even-odd) composite onto an RGBA canvas
   *  at device resolution (`scale`, or `width`/`height`), honoring `/Rotate` and
   *  the crop/media box. One target dimension preserves aspect ratio.
   *  Two dimensions set the exact output size. The built-in renderer can
   *  use bundled outlines for unembedded Standard-14 fonts.
   *  The page backdrop defaults to white and accepts
   *  transparent or a normalized RGB or RGBA color.
   *  The built-in renderer clips shading and tiling fills to available
   *  glyph outlines. If it cannot build that clip, it falls back to solid
   *  text. With a pattern selected, stroke-only text can appear filled
   *  and fill-plus-stroke text can lose its outline. Group opacity
   *  applies once even when /I is omitted.
   *  Non-isolated blends can see the parent backdrop. See {@link ToSvg}
   *  for differences in SVG output. The renderer may skip unsupported
   *  content. A custom `backend`
   *  receives a plaintext snapshot of the entire document. Its errors propagate. */
  ToImage(options?: ImageOptions): Uint8Array {
    return renderPageToPng(this.doc, this, options);
  }

  /** Yield between rendering and encoding; a page render itself is atomic. */
  ToImageAsync(options?: ImageOptions): Promise<Uint8Array> {
    return renderPageToPngAsync(this.doc, this, options);
  }

  /** Render a fresh buffer of tightly packed RGBA pixels with straight alpha.
   *  Non-isolated groups can blend with `background` during rendering.
   *  The built-in renderer includes visible annotation and widget appearances
   *  by default. Set `annotations: false` to sample only page content.
   *  A per-call `backend` must return synchronously at the requested size. */
  ToPixels(options: PixelOptions = {}): RasterPixels {
    return runOperation('ToPixels', options, context => renderPageToPixelsSteps(this.doc, this, options, context));
  }

  /** Yield between rendering the page and converting its samples to bytes. */
  ToPixelsAsync(options: PixelOptions = {}): Promise<RasterPixels> {
    return runOperationAsync('ToPixels', options, context => renderPageToPixelsSteps(this.doc, this, options, context));
  }

  /** Embed JPEG, PNG, BMP or TIFF bytes as an image XObject and paint it
   *  into `[x, y, width, height]` in PDF user space. Set `opts.page` to
   *  select a zero-based TIFF frame. Existing content is preserved.
   *  An expanded hierarchical JPEG can record the smaller base frame
   *  dimensions (0gjz). Compare against a decoded PNG before using its DPI. */
  AddImage(data: Uint8Array, rect: [number, number, number, number], opts?: AddImageOptions): void {
    addImage(this.doc, this, data, rect, opts ?? {});
  }

  /** Generate a barcode and place it in the rectangle [x, y, w, h] (PDF user
   *  space). `spec` selects Code 128, Code 39, EAN-13, UPC-A, EAN-8, QR, PDF417
   *  or Data Matrix. Rendered as filled vector rectangles by default, or a 1-bit
   *  `/ImageMask` stencil with `{ render: 'raster' }`. The rectangle is
   *  [x, y, width, height] including any quiet zone. Supply four finite
   *  values with positive dimensions. QR placement centres a square.
   *  A layer from this document controls only the bars or matrix.
   *  Use `tag`, `alt` or `artifact` to mark the symbol and its optional
   *  label together. */
  AddBarcode(spec: BarcodeSpec, rect: [number, number, number, number], opts?: AddBarcodeOptions): void {
    addBarcode(this.doc, this, spec, rect, opts ?? {});
  }

  /** Parse SVG bytes and draw a Form XObject clipped to [x, y, w, h].
   *  The SVG's preserveAspectRatio controls the fit unless `opts.fit`
   *  overrides it. The result reports skipped and rasterized elements.
   *  Unavailable font families use a Latin Standard-14 substitute unless
   *  `opts.font` supplies an embedded face from {@link Document.AddFont}.
   *  Use `tag` for an existing element, `alt` for a new Figure in an existing
   *  structure tree, or `artifact: true` for decoration. The Form placement
   *  is unmarked by default.
   *
   *  Each call parses the bytes. For repeated artwork, draw once on
   *  a {@link Document.NewTemplate} page and place the template on each
   *  destination page in this document. If `rasterized` includes 'filter',
   *  enlarging that template also enlarges the existing bitmap. Import at
   *  each target size or choose `filterScale` at import for the largest
   *  placement. Placing a template does not rerun SVG filters. */
  AddSVGObject(
    data: Uint8Array, rect: [number, number, number, number], opts?: AddSVGOptions,
  ): AddSVGResult {
    return addSvgObject(this.doc, this, data, rect, opts ?? {});
  }

  /** Lay out a built table (see {@link createTable}) with its top-left corner at
   *  (x, top) in PDF user space. Paint backgrounds, images, text and borders
   *  in that order. `opts.width` is the column budget in points.
   *  `opts.cellPadding` supplies the table level of the padding
   *  cascade (default 2), which a row or cell `padding` overrides.
   *  Rows joined by a span stay together. The first group can overflow
   *  `bottomMargin` if it cannot fit. Continue with `result.remainder` or
   *  set `autoPaginate: true` to append pages. Set `tagged: true` to record
   *  cell roles and effective spans. On manual continuation, pass the
   *  returned `struct` as `structParent` to keep one logical table.
   *  Each printed header gets a new tagged row. If only headers fit,
   *  allow more space before drawing the same remainder again. */
  AddTable(table: TableBuilder, x: number, top: number, opts: AddTableOptions): AddTableResult {
    return drawTable(this.doc, this, table, x, top, opts);
  }

  /** Render `entries` as a table of contents into `rect` = [x, y, w, h]: wrapped
   *  titles indented by `level`, dot leaders, right-aligned page labels
   *  (defaulting to each target page's logical /PageLabels label), and a
   *  borderless GoTo link over each row. A too-long TOC is drawn down to the box
   *  bottom and the undrawn entries come back as `result.remainder` (re-draw with
   *  a fresh `AddTOC`); pass `{ autoPaginate: true }` to append pages
   *  at the end of the document. An oversized first row extends below
   *  the box. To continue on a reserved page, pass the previous remainder
   *  and, for tagged rows, reuse its struct as structParent.
   *  Existing content is preserved — on top of the TOC with
   *  `{ behind: true }`, under it otherwise. */
  AddTOC(
    entries: TOCEntry[], rect: [number, number, number, number], opts?: TOCOptions,
  ): AddTOCResult {
    return drawTOC(this.doc, this, entries, rect, opts);
  }

  /** Copy page content and resources from this or another document into a
   *  Form XObject. Annotations and widgets stay on the source. Hidden
   *  artwork can become visible without the source layer configuration.
   *  For a static view, flatten layers on a working copy first. The artwork
   *  follows the source page's clockwise rotation plus any extra `rotate`.
   *  It fills `rect` or this page's CropBox, stretching if proportions differ.
   *  The default draws on top. Use `mode: 'underlay'` to draw behind.
   *  Supply `stampId` to move, hide, show or remove the placement after saving. */
  StampWith(src: Page, opts?: StampWithOptions): void {
    stampWith(this.doc, this, src, opts ?? {});
  }

  /** Set this page's MediaBox and CropBox to `box` ([x0, y0, x1, y1]). With
   *  `{ scaleContent: true }` existing content is scaled to fill the new box
   *  (mapping the old CropBox onto `box`); by default the boxes change and
   *  content keeps its coordinates. Bleed/Trim/Art boxes are left untouched.
   *  Annotation rectangles and incoming destinations keep their coordinates.
   *  Use {@link Document.ResizePages} to fit them with the content.
   *  Throws TypeError for a malformed box. */
  Resize(box: [number, number, number, number], opts?: ResizeOptions): void {
    resizePage(this.doc, this, box, opts ?? {});
  }

  /** Uniformly scale content and page boxes about the origin. Annotation
   *  and destination coordinates stay fixed. A non-finite or non-positive
   *  factor throws RangeError. */
  Scale(factor: number): void {
    scalePage(this.doc, this, factor);
  }

  /** Remove text shows and associated marked-content ActualText on this
   *  page and in the Forms it draws. Clipping text prevents the edit.
   *  Annotation appearances, patterns, structure and metadata can still
   *  contain text. A tagged paragraph can still supply semantic HTML via
   *  its structure element's ActualText. Use redaction for sensitive content. */
  RemoveAllText(): void { removeAllText(this.doc, this); }

  /** Immediately redact rectangles `[x0, y0, x1, y1]` in PDF user space.
   *  Remove intersecting glyphs, covered image pixels and supported painted
   *  paths, then paint an opaque marker. A rotated or skewed image uses
   *  pixel centers inside or on the mapped rectangle. Rounding can miss
   *  a center on an edge (xf1h). Verify the stored samples after saving.
   *  Axis-aligned scaling and translation round out to whole pixels.
   *  Floating-point error can clear an extra row or column (g1sf).
   *  A replacement can lose the image's /OC binding and expose hidden
   *  pixels (shrt), even on a draw that only touches an edge (hjtp).
   *  For unfiltered images, partial edits can change the input byte array
   *  and other draws of the same stream (sqd2). Open a copy if the source
   *  bytes must stay intact. Inspect all surviving placements after saving.
   *  Partial JPEG coverage requires decoding the image, including all
   *  progressive scans. Arithmetic, predictive lossless and hierarchical
   *  JPEGs use the reconstructed grid of the final image. Covered pixels
   *  become opaque black regardless of marker colour. The replacement uses
   *  Flate-compressed 8-bit DeviceRGB even for 12-bit DCT input.
   *  Grayscale JPEG soft masks are resampled
   *  to the base image grid. Mask inversion is ignored (xl3q) and a
   *  broken mask can leave uncovered pixels opaque (40do).
   *  An inverted RGB /Decode mapping on a JPEG
   *  is lost on replacement. Other draws can retain the complete original
   *  JPEG. Check {@link GetImagePlacements} before choosing rectangles
   *  and inspect all image resources again after saving.
   *  Partially covered inline images stay inline with Flate compression.
   *  For supported unmasked sample layouts, covered components become
   *  zero and uncovered samples retain their values. For stencils, covered
   *  bits become non-marking according to the stencil's /Decode array.
   *  The inline RGB fallback requires opaque pixels. A named RGB resource
   *  can become grayscale. CCITT replacements can reverse uncovered
   *  pixels. Check each surviving placement after a full save.
   *  Affected marked content and its structure owners lose /ActualText,
   *  /Alt and /E. Other placements of a
   *  repeated tagged Form can retain their own text and appearance.
   *  By default a touching annotation is removed, including the whole field
   *  for a widget. Pending redaction marks remain. In a document with a
   *  structure tree the marker fill is an artifact.
   *  Unsupported intersections or ambiguous structure bindings can throw
   *  `UnsupportedFeatureError`. Ordinary saves discard prior revisions. */
  Redact(rects: Rect[], opts?: RedactOptions): void {
    redactPage(this.doc, this, rects, opts ?? {});
  }

  /** Immediately redact matches of a string or RegExp, including hidden
   *  optional content. Each matched line supplies a box to {@link Redact},
   *  so nearby glyphs, artwork and overlapping annotations can also be
   *  affected. Count each match with glyph rectangles once. Skip zero-width
   *  matches and inferred separators without glyphs. A zero count leaves
   *  the page and metadata untouched. Check rotated text after saving.
   *  At 180 degrees a positive count can leave the end letters behind
   *  (i2b5). Search annotation contents and appearances separately. */
  RedactText(find: string | RegExp, opts?: RedactOptions): number {
    return redactText(this.doc, this, find, opts ?? {});
  }

  /** Apply marks with usable geometry through the same removal process
   *  as {@link Redact}. Paint each overlay (/RO takes precedence over /IC
   *  and /OverlayText), then remove applied marks and return the count.
   *  With a structure tree, the fill is an artifact and the caption or
   *  overlay Form is marked as a paragraph. `keepAnnotations` preserves
   *  overlapping annotations but applied marks are always consumed.
   *  By default a covered widget removes its field across all pages.
   *  Get a fresh document Form after application to check the result.
   *  Removing a link leaves independent bookmarks and embedded files
   *  in place. Check those destinations separately.
   *  Hidden and NoView marks with usable geometry also apply. A
   *  repeated page in ExtractPages has its own marks to review.
   *  Zero leaves the page untouched. After application, ordinary saves
   *  discard earlier revisions and an explicit incremental save throws. */
  ApplyRedactions(opts?: ApplyRedactionsOptions): number {
    return applyRedactions(this.doc, this, opts ?? {});
  }

  /** Bake visible normal appearances into page content and remove the
   *  baked annotations. Hidden, NoView and switched-off annotations and
   *  those without usable appearances stay in place. Popups are never
   *  painted or counted. Only popups of baked parents leave the page.
   *  Widgets can be baked while their fields remain in the form tree.
   *  Returns the number of appearances painted.
   *  A resolvable annotation tag follows the baked appearance in reading
   *  order. A /Kids-based parent tree leaves the appearance untagged.
   *  A pending redaction loses its mark when baked and the original
   *  content remains. Call {@link ApplyRedactions} before flattening
   *  if the marked content must be removed. */
  FlattenAnnotations(): number {
    return flattenAnnotations(this.doc, this);
  }
}
