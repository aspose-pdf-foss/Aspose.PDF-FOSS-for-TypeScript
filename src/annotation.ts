import type { Document } from './document.js';
import type { StructElement } from './struct.js';
import type { Page } from './page.js';
import type { ExtractOptions } from './text.js';
import { inspectMarkedText, type MarkedTextResult } from './markedtext.js';
import type { FieldBorderStyle } from './fieldstyle.js';
import {
  drawingBorder, readBorderStyle, readBorderWidth, readDashPattern,
  setBorderStyle, setBorderWidth, setDashPattern, type DrawingBorderOptions,
} from './annotborder.js';
import { PdfDict, PdfObject, PdfRef, PdfStream, isArray, isDict, isName, isRef, isStream, isString, name } from './types.js';
import { decodePdfByteString, decodePdfText, encodePdfByteString, encodePdfText, formatPdfDate, parsePdfDate } from './metadata.js';
import { widgetGeom, appearanceXObject, buildAppearanceXObject, installAP, type WidgetGeom } from './appearance.js';
import {
  quadsBBox, offsetQuads, installShapeAP, leaderLength, lineRect, drawHighlight,
  drawUnderline, drawStrikeOut, drawSquiggly, drawEnding,
  paddedRect, redactMarkBody, caretBody, AP_FONT_KEY,
  regenerateAppearance, type QuadCorners,
} from './annotdraw.js';

export { quadsBBox, offsetQuads, type QuadCorners };
import { enc, escapeName } from './serialize.js';
import { freeTextFont, checkFreeTextFont, registerFreeTextFont } from './annotfont.js';
import type { AuthoringFont } from './stamp.js';
import { STAMP_FONT, stampCaption, stampLabelBody, watermarkLabelBody } from './annotstamp.js';
import { parseDA } from './da.js';
import { flattenAnnotation } from './flatten.js';
import { clearReplyLink, hasReplyCycle, isAnnotationDict, replyParentDict } from './annotlinks.js';
import { removeField } from './formremove.js';
import { num } from './pagecontent.js';
import { buildImageXObject, type BuiltImage } from './imageembed.js';
import { parseDest, encodeDest, type OutlineDest, type OutlineView } from './outline.js';
import { encodeAction, parseAction, recordActionVersion, type PdfAction } from './actions.js';
import {
  buildFilespec, readFilespecBytes, filespecName, upsertEmbeddedFile, addAssociatedFile,
  type AttachmentOptions,
} from './embeddedfile.js';
import { PdfParseError, UnsupportedFeatureError } from './errors.js';
import type { Layer } from './ocg.js';
import { buildRectilinearMeasure, readRectilinearMeasure, type RectilinearMeasure } from './measure.js';
import {
  applyPrinterBoxes, colorBarMark, cornerMark, fittedPrinterBoxes, paintPrinterMarks, planPrinterMarks,
  pageInformationMark, pageInformationText, type PageInformationOptions,
  printerMarkBoxes, printerMarkForm, registrationMark, type ColorsOfCMYK, type MarkDrawing,
  type PrinterMarkCornerPosition, type PrinterMarkSidePosition, type PrinterMarksOptions,
} from './printermarks.js';
import type { Rect } from './text.js';
import { decodeStream } from './filters.js';
import {
  asDict, checkChoice, checkMediaFile, prepareRichMedia, installRichMedia, mediaAsset, mediaFileRef,
  mediaName, mediaNumber, readRendition, renditionAction, richAssets, richConfiguration, richInstance,
  richSetting, richPlayerContent, usesRichPlayer, setRichCondition, type MediaAsset, type MediaRendition, type MovieOptions,
  type RichMediaOptions, type ScreenOptions, type SoundOptions,
} from './media.js';

// Annotation flag bits (/F), PDF 32000-1 §12.5.3.
const FLAG_HIDDEN = 1 << 1; // bit 2, value 2
const FLAG_PRINT = 1 << 2;  // bit 3, value 4
const FLAG_READ_ONLY = 1 << 6; // bit 7, value 64

/** Read an n-length array of resolved numbers from `o`, or undefined. */
function numArray(doc: Document, o: PdfObject | undefined, n: number): number[] | undefined {
  const a = doc.resolve(o);
  if (!isArray(a) || a.length < n) return undefined;
  const out: number[] = [];
  for (let i = 0; i < n; i++) {
    const v = doc.resolve(a[i]);
    if (typeof v !== 'number') return undefined;
    out.push(v);
  }
  return out;
}

/** Validate an array of exactly `n` finite numbers; returns a defensive copy. */
export function checkNums(key: string, v: number[], n: number): number[] {
  const error = () => new TypeError(`${key} must be ${n} finite numbers`);
  if (!Array.isArray(v) || v.length !== n) throw error();
  const numbers = [...v];
  if (!numbers.every(Number.isFinite)) throw error();
  return numbers;
}

/** A PdfString tagged object carrying a PDF text string. */
function pdfText(s: string): PdfObject {
  return { kind: 'string', bytes: encodePdfText(s) };
}

/** A PDF text string entry, decoded; undefined when absent or not a string.
 *  Shared by every accessor over a plain text-string key (/T today).
 *
 *  Exported for `annotsearch.ts`, which sweeps the entries an annotation
 *  CARRIES (/Contents, /T, /Subj) off dicts of any subtype and so has no
 *  accessor to go through — the reason `readRichTextValue` is exported from
 *  `formfield.ts`. Decoding a text string keeps one owner. */
export function readTextString(doc: Document, dict: PdfDict, key: string): string | undefined {
  const s = doc.resolve(dict.get(key));
  return isString(s) ? decodePdfText(s.bytes) : undefined;
}

/** Write (or delete, when `v` is undefined) a PDF text string entry. `label` is
 *  the public property name, so the thrown message names what the caller wrote. */
export function writeTextString(dict: PdfDict, key: string, v: string | undefined, label: string): void {
  if (v === undefined) { dict.delete(key); return; }
  if (typeof v !== 'string') throw new TypeError(`${label} must be a string`);
  dict.set(key, pdfText(v));
}

/** The relationship between a markup annotation and its /IRT parent. */
export type ReplyType = 'R' | 'Group';

export interface AnnotationReplyOptions {
  contents: string;
  author?: string;
  /** Defaults to the parent annotation's rectangle, or [0, 0, 0, 0]. */
  rect?: [number, number, number, number];
}

// PDF 32000-1 §12.5.6.3, Table 171.
const STATE_MODELS = {
  Marked: 'Marked', Unmarked: 'Marked',
  Accepted: 'Review', Rejected: 'Review', Cancelled: 'Review', Completed: 'Review', None: 'Review',
} as const;

export type AnnotationState = keyof typeof STATE_MODELS;
export type AnnotationStateModel = (typeof STATE_MODELS)[AnnotationState];

/** Options for a state reply. The author identifies whose state is changing. */
export interface AnnotationStateReplyOptions extends Partial<AnnotationReplyOptions> {
  state: AnnotationState;
  author: string;
}

function modelForState(state: unknown): AnnotationStateModel | undefined {
  if (typeof state !== 'string' || !Object.hasOwn(STATE_MODELS, state)) return undefined;
  return STATE_MODELS[state as AnnotationState];
}

// PDF markup annotation subtypes. MarkupAnnotation is the text-markup subset.
export const REPLY_MARKUP_SUBTYPES: ReadonlySet<string> = new Set([
  'Text', 'FreeText', 'Line', 'Square', 'Circle', 'Polygon', 'PolyLine',
  'Highlight', 'Underline', 'Squiggly', 'StrikeOut', 'Stamp', 'Caret',
  'Ink', 'FileAttachment', 'Sound', 'Redact',
]);

function requireReplyMarkup(doc: Document, dict: PdfDict): void {
  const subtype = doc.resolve(dict.get('Subtype'));
  if (!isName(subtype) || !REPLY_MARKUP_SUBTYPES.has(subtype.name)) {
    throw new UnsupportedFeatureError('a reply relationship must be written on a markup annotation');
  }
}

/** A live, mutable handle over an annotation dictionary. Page.Annotations
 *  returns typed subclasses where supported and this base class for
 *  widgets and unknown subtypes. Repeated reads can wrap the same Dict. */
export class Annotation {
  constructor(
    protected readonly doc: Document,
    /** The live annotation dict from the objects map (not a copy). */
    readonly Dict: PdfDict,
  ) {}

  /** Flag the owning document as modified after an in-place edit so a later
   *  {@link Document.Sign} rewrites in full rather than dropping the change in an
   *  incremental append. Every setter on this handle (and its subclasses) calls
   *  it. */
  protected touch(): void {
    this.doc.markModified();
  }

  /** Bake just this annotation into static page content: draw its /AP /N
   *  appearance into the page's /Contents at its /Rect and drop it from
   *  /Annots. A baked parent takes its same-page popup with it. Flattening
   *  the popup itself returns false, even if it is open and carries /AP.
   *  Hidden, NoView and switched-off annotations and those with no usable
   *  appearance also return false and stay in place.
   *
   *  Flattening a /Redact mark bakes the preview and leaves the content
   *  beneath it intact. Use {@link Page.ApplyRedactions} to apply marks.
   *
   *  When its structure reference resolves, the baked appearance replaces
   *  the annotation in reading order. A baked widget is also unwired
   *  from the field tree when present. Use Field.Flatten to bake
   *  all widgets belonging to one field. */
  Flatten(): boolean {
    if (!flattenAnnotation(this.doc, this.Dict)) return false;
    // A no-op for anything that is not in the field tree, matched by identity.
    removeField(this.doc, this.Dict);
    return true;
  }

  /** /Subtype name without leading '/'; '' when missing. */
  get Subtype(): string {
    const s = this.doc.resolve(this.Dict.get('Subtype'));
    return isName(s) ? s.name : '';
  }

  /** The first four /Rect entries describe two opposite corners in page
   *  space. Returns undefined if any is missing or nonnumeric.
   *  Assign four finite numbers to replace the entry. Editing the returned
   *  array alone has no effect on the dictionary. */
  get Rect(): [number, number, number, number] | undefined {
    const r = numArray(this.doc, this.Dict.get('Rect'), 4);
    return r ? [r[0], r[1], r[2], r[3]] : undefined;
  }

  set Rect(v: [number, number, number, number] | undefined) {
    this.touch();
    if (v === undefined) { this.Dict.delete('Rect'); return; }
    this.Dict.set('Rect', checkNums('Rect', v, 4));
  }

  /** Assign RGB [r, g, b] in 0..1. Reads the first three /C entries if
   *  all are numeric, otherwise undefined. Check the stored array length
   *  before using imported colours. CMYK is truncated to three values. */
  get Color(): [number, number, number] | undefined {
    const c = numArray(this.doc, this.Dict.get('C'), 3);
    return c ? [c[0], c[1], c[2]] : undefined;
  }

  set Color(v: [number, number, number] | undefined) {
    this.touch();
    if (v === undefined) { this.Dict.delete('C'); return; }
    const c = checkNums('Color', v, 3);
    if (c.some((x) => x < 0 || x > 1)) throw new TypeError('Color components must be in 0..1');
    this.Dict.set('C', c);
  }

  /** /Contents text; undefined when absent. */
  get Contents(): string | undefined {
    const s = this.doc.resolve(this.Dict.get('Contents'));
    return isString(s) ? decodePdfText(s.bytes) : undefined;
  }

  set Contents(v: string | undefined) {
    this.touch();
    if (v === undefined) { this.Dict.delete('Contents'); return; }
    if (typeof v !== 'string') throw new TypeError('Contents must be a string');
    this.Dict.set('Contents', pdfText(v));
  }

  /** The immediate parent (/IRT). Assign a same-page annotation to link
   *  this markup. Assign undefined to remove both /IRT and /RT. */
  get InReplyTo(): Annotation | undefined {
    const parent = replyParentDict(this.doc, this.Dict);
    return parent === undefined ? undefined : wrapAnnotation(this.doc, parent);
  }

  set InReplyTo(parent: Annotation | undefined) {
    if (parent === undefined) {
      clearReplyLink(this.Dict);
      this.touch();
      return;
    }
    if (!(parent instanceof Annotation)) throw new TypeError('InReplyTo must be an Annotation');
    requireReplyMarkup(this.doc, this.Dict);
    const { annots } = requireAttachedAnnotation(this.doc, this.Dict);
    const parentIndex = parent.doc === this.doc ? annotationIndex(this.doc, annots, parent.Dict) : -1;
    if (parentIndex < 0 || !isAnnotationDict(this.doc, parent.Dict)) {
      throw new UnsupportedFeatureError('reply parent must be an annotation on the same page');
    }

    if (hasReplyCycle(this.doc, this.Dict, parent.Dict)) {
      throw new UnsupportedFeatureError('InReplyTo would create a reply cycle');
    }
    const type = this.doc.resolve(this.Dict.get('RT'));
    if (isName(type) && type.name === 'Group') requireGroupPrimary(this.doc, parent.Dict);
    if (hasGroupMembers(this.doc, annots, this.Dict)) {
      throw new UnsupportedFeatureError('a primary group annotation cannot have a reply parent');
    }
    this.Dict.set('IRT', makeIndirectAnnotation(this.doc, annots, parentIndex, parent.Dict));
    this.touch();
  }

  /** /RT relationship. 'Group' requires a primary with no parent.
   *  Clearing the type keeps the link and restores its default 'R'. */
  get ReplyType(): ReplyType | undefined {
    if (replyParentDict(this.doc, this.Dict) === undefined) return undefined;
    const type = this.doc.resolve(this.Dict.get('RT'));
    if (type === null) return 'R';
    return isName(type) && (type.name === 'R' || type.name === 'Group') ? type.name : undefined;
  }

  set ReplyType(type: ReplyType | undefined) {
    if (type === undefined) {
      this.Dict.delete('RT');
      this.touch();
      return;
    }
    if (type !== 'R' && type !== 'Group') throw new TypeError('ReplyType must be R or Group');
    requireReplyMarkup(this.doc, this.Dict);
    const parent = replyParentDict(this.doc, this.Dict);
    const { annots } = requireAttachedAnnotation(this.doc, this.Dict);
    const parentIndex = parent === undefined ? -1 : annotationIndex(this.doc, annots, parent);
    if (parent === undefined || parentIndex < 0) {
      throw new UnsupportedFeatureError('ReplyType requires a reply parent on the same page');
    }
    if (type === 'Group') requireGroupPrimary(this.doc, parent);
    this.Dict.set('IRT', makeIndirectAnnotation(this.doc, annots, parentIndex, parent));
    this.Dict.set('RT', name(type));
    this.touch();
  }

  /** Create a /Text reply on this annotation's page. The parent must
   *  belong to exactly one current page. The reply copies its rectangle
   *  by default. Check the effective version on older inputs (8ygz). */
  AddReply(options: AnnotationReplyOptions): TextAnnotation {
    const { contents, author, rect } = options;
    if (typeof contents !== 'string') throw new TypeError('contents must be a string');
    if (author !== undefined && typeof author !== 'string') throw new TypeError('author must be a string');
    const { page, annots, index } = requireAttachedAnnotation(this.doc, this.Dict);
    const reply = addTextNote(this.doc, page, {
      rect: rect === undefined ? (this.Rect ?? [0, 0, 0, 0]) : rect,
      contents,
      author,
    });
    reply.Dict.set('IRT', makeIndirectAnnotation(this.doc, annots, index, this.Dict));
    return reply;
  }

  /** Append a /Text record with a nonblank author and optional comment.
   *  Call on the reviewer's previous record to continue that branch.
   *  The parent retains its own state. */
  AddStateReply(options: AnnotationStateReplyOptions): TextAnnotation {
    const { state, author, contents = '', rect } = options;
    if (modelForState(state) === undefined) throw new TypeError('invalid annotation state');
    if (typeof author !== 'string' || author.trim().length === 0) {
      throw new TypeError('state reply author must be a non-empty string');
    }
    const reply = this.AddReply({ author, contents, rect });
    reply.State = state;
    return reply;
  }

  /** /NM annotation name; undefined when absent. */
  get Name(): string | undefined {
    const s = this.doc.resolve(this.Dict.get('NM'));
    return isString(s) ? decodePdfText(s.bytes) : undefined;
  }

  set Name(v: string | undefined) {
    this.touch();
    if (v === undefined) { this.Dict.delete('NM'); return; }
    if (typeof v !== 'string') throw new TypeError('Name must be a string');
    this.Dict.set('NM', pdfText(v));
  }

  /** Layer referenced directly by /OC, or undefined if no layer matches.
   *  Assign a layer from this document. A foreign reference can select
   *  an unrelated local layer. Setting undefined removes /OC. */
  get Layer(): Layer | undefined {
    return this.doc.OptionalContent.layerForRef(this.Dict.get('OC'));
  }

  set Layer(v: Layer | undefined) {
    this.touch();
    if (v === undefined) { this.Dict.delete('OC'); return; }
    this.Dict.set('OC', v.Ref);
  }

  /** /M modification date (parsed Date, or raw string when unparseable).
   *  Assign it explicitly when changing the note text or position. */
  get ModDate(): Date | string | undefined {
    const s = this.doc.resolve(this.Dict.get('M'));
    return isString(s) ? parsePdfDate(decodePdfByteString(s.bytes)) : undefined;
  }

  set ModDate(v: Date | string | undefined) {
    this.touch();
    if (v === undefined) { this.Dict.delete('M'); return; }
    const text = v instanceof Date ? formatPdfDate(v) : String(v);
    this.Dict.set('M', { kind: 'string', bytes: encodePdfByteString(text) });
  }

  /** /F flag bitfield; 0 when absent. */
  get Flags(): number {
    const f = this.doc.resolve(this.Dict.get('F'));
    return typeof f === 'number' ? f : 0;
  }

  /** Replace the integer bitmask. Use Print or Hidden to edit one flag. */
  set Flags(v: number) {
    if (typeof v !== 'number' || !Number.isInteger(v)) throw new TypeError('Flags must be an integer');
    this.Dict.set('F', v);
    this.touch();
  }

  get Print(): boolean { return (this.Flags & FLAG_PRINT) !== 0; }
  set Print(v: boolean) { this.Flags = v ? (this.Flags | FLAG_PRINT) : (this.Flags & ~FLAG_PRINT); }

  get Hidden(): boolean { return (this.Flags & FLAG_HIDDEN) !== 0; }
  set Hidden(v: boolean) { this.Flags = v ? (this.Flags | FLAG_HIDDEN) : (this.Flags & ~FLAG_HIDDEN); }

  /** Stored /CA constant opacity in 0..1, or undefined when absent.
   *  Assigning this value leaves an existing appearance stream unchanged. */
  get Opacity(): number | undefined {
    const a = this.doc.resolve(this.Dict.get('CA'));
    return typeof a === 'number' ? a : undefined;
  }

  set Opacity(v: number | undefined) {
    this.touch();
    if (v === undefined) { this.Dict.delete('CA'); return; }
    if (typeof v !== 'number' || !Number.isFinite(v) || v < 0 || v > 1) throw new TypeError('Opacity must be in 0..1');
    this.Dict.set('CA', v);
  }
}

/** A /Text sticky note. New notes omit /AP and may have a companion /Popup.
 *  When reading an existing note, its /AP takes precedence over the icon. */
export class TextAnnotation extends Annotation {
  /** Setting /State selects its model. Clearing just /State returns
   *  the model default, 'Unmarked' for Marked or 'None' for Review. */
  get State(): AnnotationState | undefined {
    const model = this.StateModel;
    if (model === undefined) return undefined;
    const raw = this.doc.resolve(this.Dict.get('State'));
    if (raw === null) return model === 'Marked' ? 'Unmarked' : 'None';
    if (!isString(raw)) return undefined;
    const state = decodePdfText(raw.bytes);
    return modelForState(state) === model ? state as AnnotationState : undefined;
  }

  set State(state: AnnotationState | undefined) {
    if (state === undefined) {
      this.Dict.delete('State');
    } else {
      const model = modelForState(state);
      if (model === undefined) throw new TypeError('invalid annotation state');
      this.Dict.set('State', pdfText(state));
      this.Dict.set('StateModel', pdfText(model));
    }
    this.touch();
  }

  /** /StateModel on this record. Clearing it also clears /State. */
  get StateModel(): AnnotationStateModel | undefined {
    const model = readTextString(this.doc, this.Dict, 'StateModel');
    return model === 'Marked' || model === 'Review' ? model : undefined;
  }

  set StateModel(model: AnnotationStateModel | undefined) {
    if (model === undefined) {
      this.Dict.delete('State');
      this.Dict.delete('StateModel');
    } else {
      if (model !== 'Marked' && model !== 'Review') throw new TypeError('invalid annotation state model');
      const state = readTextString(this.doc, this.Dict, 'State');
      if (modelForState(state) !== model) this.Dict.delete('State');
      this.Dict.set('StateModel', pdfText(model));
    }
    this.touch();
  }

  /** Case-sensitive /Name icon. Removing it returns the getter to undefined.
   *  With no /AP, missing or unknown icons draw as Note. The annotation
   *  identifier is the separate Name property (/NM). */
  get Icon(): string | undefined {
    const n = this.Dict.get('Name');
    return isName(n) ? n.name : undefined;
  }

  set Icon(v: string | undefined) {
    this.touch();
    if (v === undefined) { this.Dict.delete('Name'); return; }
    if (typeof v !== 'string') throw new TypeError('Icon must be a string');
    this.Dict.set('Name', name(v));
  }

  /** Initial /Open flag on the note, false when absent. A companion
   *  /Popup stores its own flag independently. */
  get Open(): boolean {
    return this.doc.resolve(this.Dict.get('Open')) === true;
  }

  set Open(v: boolean) {
    if (typeof v !== 'boolean') throw new TypeError('Open must be a boolean');
    this.Dict.set('Open', v);
    this.touch();
  }

  /** /T text label (the note's author); undefined when absent. */
  get Author(): string | undefined { return readTextString(this.doc, this.Dict, 'T'); }

  set Author(v: string | undefined) {
    this.touch();
    writeTextString(this.Dict, 'T', v, 'Author');
  }
}

/** A /Stamp (rubber-stamp) annotation. /Name holds the stamp name for standard
 *  stamps (Approved, Confidential, Draft, …); custom text/image stamps leave it
 *  unset and carry their content in the /AP appearance. */
export class StampAnnotation extends Annotation {
  /** Stamp designation (/Name), distinct from the annotation ID (Name,
   *  /NM). Absent on newly created text and image stamps. Changing this
   *  entry leaves an existing normal appearance intact. */
  get StampName(): string | undefined {
    const n = this.Dict.get('Name');
    return isName(n) ? n.name : undefined;
  }

  set StampName(v: string | undefined) {
    this.touch();
    if (v === undefined) { this.Dict.delete('Name'); return; }
    if (typeof v !== 'string') throw new TypeError('StampName must be a string');
    this.Dict.set('Name', name(v));
  }
}

/** A /Watermark in the page's annotation list. The normal appearance
 *  carries the artwork independently of the annotation's Contents. */
export class WatermarkAnnotation extends Annotation {}

/** The four text-markup subtypes, lower-cased. */
export type MarkupType = 'highlight' | 'underline' | 'strikeout' | 'squiggly';

const MARKUP_SUBTYPES: Record<string, MarkupType> = {
  Highlight: 'highlight', Underline: 'underline', StrikeOut: 'strikeout', Squiggly: 'squiggly',
};

/** /QuadPoints as a flat list of 8·n finite numbers; [] when absent. Shared by
 *  MarkupAnnotation and RedactAnnotation — one copy of the grammar. */
function readQuadPoints(doc: Document, dict: PdfDict): number[] {
  const a = doc.resolve(dict.get('QuadPoints'));
  if (!isArray(a)) return [];
  const out: number[] = [];
  for (const e of a) { const v = doc.resolve(e); if (typeof v === 'number') out.push(v); }
  return out;
}

/** Validate and write /QuadPoints: a non-empty list of finite numbers, 8·n. */
function writeQuadPoints(dict: PdfDict, q: number[]): void {
  if (!Array.isArray(q) || q.length === 0 || q.length % 8 !== 0 ||
      !q.every((x) => typeof x === 'number' && Number.isFinite(x)))
    throw new TypeError('QuadPoints must be a non-empty list of finite numbers, length a multiple of 8');
  dict.set('QuadPoints', [...q]);
}

/** /Q justification as 'left' | 'center' | 'right' (0/1/2). */
function readAlignment(doc: Document, dict: PdfDict): 'left' | 'center' | 'right' {
  const q = doc.resolve(dict.get('Q'));
  return q === 1 ? 'center' : q === 2 ? 'right' : 'left';
}

function writeAlignment(dict: PdfDict, v: 'left' | 'center' | 'right'): void {
  dict.set('Q', v === 'center' ? 1 : v === 'right' ? 2 : 0);
}

/** /IC interior colour [r,g,b] in 0..1; undefined when absent. */
function readInteriorColor(doc: Document, dict: PdfDict): [number, number, number] | undefined {
  const c = numArray(doc, dict.get('IC'), 3);
  return c ? [c[0], c[1], c[2]] : undefined;
}

function writeInteriorColor(dict: PdfDict, v: [number, number, number] | undefined): void {
  if (v === undefined) { dict.delete('IC'); return; }
  const c = checkNums('InteriorColor', v, 3);
  if (c.some((x) => x < 0 || x > 1)) throw new TypeError('InteriorColor components must be in 0..1');
  dict.set('IC', c);
}

/** Parsed /DA (font resource name, size, colour); Helv/0/black when absent. */
function readDA(doc: Document, dict: PdfDict): { fontName: string; size: number; color: [number, number, number] } {
  const s = doc.resolve(dict.get('DA'));
  return parseDA(isString(s) ? new TextDecoder('latin1').decode(s.bytes) : '');
}

/** A text-markup annotation (/Highlight, /Underline, /StrikeOut, /Squiggly)
 *  positioned by /QuadPoints (8 numbers per marked quad). */
export class MarkupAnnotation extends Annotation {
  /** Lower-cased markup kind derived from /Subtype. */
  get MarkupType(): MarkupType {
    return MARKUP_SUBTYPES[this.Subtype] ?? 'highlight';
  }

  /** One group of four (x, y) pairs per quad, or [] when absent.
   *  Assigning points updates /QuadPoints alone. It leaves the original
   *  Rect and normal appearance in place. */
  get QuadPoints(): number[] { return readQuadPoints(this.doc, this.Dict); }

  set QuadPoints(q: number[]) { writeQuadPoints(this.Dict, q); this.touch(); }

  /** Read the owning page's text under the current QuadPoints in reading
   *  order. Overlapping quads select a glyph once. Returns an empty string
   *  for no selected text. Call before removing or flattening the markup. */
  GetMarkedText(options?: ExtractOptions): string {
    return this.InspectMarkedText(options).text;
  }

  /** Inspect selected text, UTF-16 spans, invalid quad indices and the
   *  separate /Contents comment. Requires exactly one owning page. */
  InspectMarkedText(options?: ExtractOptions): MarkedTextResult {
    const { page } = requireAttachedAnnotation(this.doc, this.Dict);
    return inspectMarkedText(this.doc, page, this.Dict, this.Contents, options);
  }
}

abstract class DrawingAnnotation extends Annotation {
  /** /BS /S, or the effective style of the legacy /Border. */
  get BorderStyle(): FieldBorderStyle { return readBorderStyle(this.doc, this.Dict); }
  set BorderStyle(v: 'solid' | 'dashed') {
    setBorderStyle(this.doc, this.Dict, v);
    this.refreshDrawing();
  }

  /** The stated dash lengths in points. A dashed border defaults to [3]. */
  get DashPattern(): number[] | undefined { return readDashPattern(this.doc, this.Dict); }
  set DashPattern(v: number[] | undefined) {
    setDashPattern(this.doc, this.Dict, v);
    this.refreshDrawing();
  }

  get BorderWidth(): number { return readBorderWidth(this.doc, this.Dict); }
  set BorderWidth(v: number) {
    setBorderWidth(this.doc, this.Dict, v);
    this.updateStrokeBounds();
    this.refreshDrawing();
  }

  /** /Line derives its rectangle from the stroke and endpoints. */
  protected updateStrokeBounds(): void {}

  /** Rebuild the normal appearance from the live PDF properties.
   *  A false result can leave an earlier appearance in place. */
  RegenerateAppearance(): boolean { return regenerateAppearance(this.doc, this.Dict); }

  protected refreshDrawing(): void {
    this.touch();
    this.RegenerateAppearance();
  }
}

/** 'square' or 'circle' — the two subtypes SquareCircleAnnotation covers. */
export type ShapeType = 'square' | 'circle';

/** A /Square or /Circle annotation: a stroked (optionally filled) rectangle or
 *  inscribed ellipse in /Rect. */
export class SquareCircleAnnotation extends DrawingAnnotation {
  /** 'circle' for /Circle, else 'square'. */
  get ShapeType(): ShapeType {
    return this.Subtype === 'Circle' ? 'circle' : 'square';
  }

  /** /IC interior fill color RGB [r,g,b] in 0..1. Set undefined for no
   *  fill. Call RegenerateAppearance after changing or clearing the fill. */
  get InteriorColor(): [number, number, number] | undefined {
    const c = numArray(this.doc, this.Dict.get('IC'), 3);
    return c ? [c[0], c[1], c[2]] : undefined;
  }

  set InteriorColor(v: [number, number, number] | undefined) {
    this.touch();
    if (v === undefined) { this.Dict.delete('IC'); return; }
    const c = checkNums('InteriorColor', v, 3);
    if (c.some((x) => x < 0 || x > 1)) throw new TypeError('InteriorColor components must be in 0..1');
    this.Dict.set('IC', c);
  }
}

/** Supported /LE line-ending styles. */
export type LineEnding = 'None' | 'OpenArrow' | 'ClosedArrow' | 'Circle' | 'Square';

const LINE_ENDINGS: ReadonlySet<string> = new Set<string>([
  'None', 'OpenArrow', 'ClosedArrow', 'Circle', 'Square',
]);

function requireAnnotationVersion(doc: Document, minimum: '1.6' | '1.7'): void {
  // An incremental save keeps the original header and raises its effective
  // version through the catalog.
  if (Number(doc.Version) < Number(minimum)) doc.catalog().set('Version', name(minimum));
}

function attachAnnotationMeasure(doc: Document, annotation: PdfDict, measure: PdfDict): void {
  requireAnnotationVersion(doc, '1.7');
  annotation.set('Measure', measure);
}

function writeLeaderLength(doc: Document, dict: PdfDict, value: number): void {
  if (value === 0) dict.delete('LL');
  else {
    requireAnnotationVersion(doc, '1.6');
    dict.set('LL', value);
  }
}

abstract class MeasuredAnnotation extends DrawingAnnotation {
  /** Snapshot of rectilinear calibration. Missing, unsupported or malformed
   *  metadata reads as undefined. Assign a replacement to update the PDF
   *  or undefined to remove /Measure. Check calibration after resizing. */
  get Measure(): RectilinearMeasure | undefined {
    return readRectilinearMeasure(this.doc, this.Dict.get('Measure'));
  }

  set Measure(value: RectilinearMeasure | undefined) {
    const measure = buildRectilinearMeasure(value);
    if (measure === undefined) this.Dict.delete('Measure');
    else attachAnnotationMeasure(this.doc, this.Dict, measure);
    this.touch();
  }
}

/** A /Line annotation: a straight segment between /L endpoints with optional
 *  /LE endings (arrowheads/shapes) at each end. */
export class LineAnnotation extends MeasuredAnnotation {
  /** /L endpoints [x1,y1,x2,y2] in page coordinates. Assigning endpoints
   *  recomputes Rect and redraws the line. Missing or malformed /L reads
   *  as undefined. Clearing /L can leave a visible stroke (xpvl).
   *  Use Page.RemoveAnnotation to remove the line. */
  get Line(): [number, number, number, number] | undefined {
    const l = numArray(this.doc, this.Dict.get('L'), 4);
    return l ? [l[0], l[1], l[2], l[3]] : undefined;
  }

  set Line(v: [number, number, number, number] | undefined) {
    if (v === undefined) { this.Dict.delete('L'); this.touch(); return; }
    this.Dict.set('L', checkNums('Line', v, 4));
    this.updateStrokeBounds();
    this.refreshDrawing();
  }

  /** Signed perpendicular distance in points between the measured endpoints
   *  and the line. Reversing the sign changes sides. Use distinct endpoints
   *  before a nonuniform ResizePages transform. */
  get LeaderLineLength(): number { return leaderLength(this.doc, this.Dict); }
  set LeaderLineLength(v: number) {
    if (!Number.isFinite(v)) throw new TypeError('LeaderLineLength must be finite');
    writeLeaderLength(this.doc, this.Dict, v);
    this.updateStrokeBounds();
    this.refreshDrawing();
  }

  protected override updateStrokeBounds(): void {
    const line = this.Line;
    const hasEndings = this.LineEndings?.some(ending => ending !== 'None') ?? false;
    if (line) this.Dict.set('Rect', lineRect(line, this.BorderWidth, hasEndings, this.LeaderLineLength));
  }

  /** /LE endings [start, end]. Set undefined to remove both decorations.
   *  The setter updates the stroke bounds and redraws the line. */
  get LineEndings(): [LineEnding, LineEnding] | undefined {
    const le = this.doc.resolve(this.Dict.get('LE'));
    if (!isArray(le) || le.length < 2) return undefined;
    const s = this.doc.resolve(le[0]); const e = this.doc.resolve(le[1]);
    if (!isName(s) || !isName(e)) return undefined;
    return [s.name as LineEnding, e.name as LineEnding];
  }

  set LineEndings(v: [LineEnding, LineEnding] | undefined) {
    if (v === undefined) this.Dict.delete('LE');
    else {
      if (!Array.isArray(v) || v.length !== 2 || !LINE_ENDINGS.has(v[0]) || !LINE_ENDINGS.has(v[1]))
        throw new TypeError('LineEndings must be [start, end] of supported ending names');
      this.Dict.set('LE', [name(v[0]), name(v[1])]);
    }
    this.updateStrokeBounds();
    this.refreshDrawing();
  }
}

/** All resolved finite numbers in array `o`; [] when `o` is not an array. */
function readNumList(doc: Document, o: PdfObject | undefined): number[] {
  const a = doc.resolve(o);
  if (!isArray(a)) return [];
  const out: number[] = [];
  for (const e of a) { const v = doc.resolve(e); if (typeof v === 'number' && Number.isFinite(v)) out.push(v); }
  return out;
}

/** Validate a flat point list: an even-length list of ≥4 finite numbers (at least
 *  two points). Returns a defensive copy. */
function checkVertices(key: string, v: number[]): number[] {
  if (!Array.isArray(v) || v.length < 4 || v.length % 2 !== 0 ||
      !v.every((x) => typeof x === 'number' && Number.isFinite(x)))
    throw new TypeError(`${key} must be an even-length list of at least 4 finite numbers`);
  return [...v];
}

/** 'polygon' or 'polyline' — the two subtypes PolyAnnotation covers. */
export type PolyType = 'polygon' | 'polyline';

/** A /Polygon (closed) or /PolyLine (open) annotation: a multi-vertex path in
 *  /Vertices, optionally filled (/IC) and, for polylines, capped with /LE
 *  endings. */
export class PolyAnnotation extends MeasuredAnnotation {
  /** 'polyline' for /PolyLine, else 'polygon'. */
  get PolyType(): PolyType {
    return this.Subtype === 'PolyLine' ? 'polyline' : 'polygon';
  }

  /** /Vertices as a flat list [x1,y1,x2,y2,…], empty when absent.
   *  Assign a dense array with at least two points. After editing,
   *  adjust Rect to fit the stroke and endings and call RegenerateAppearance. */
  get Vertices(): number[] { return readNumList(this.doc, this.Dict.get('Vertices')); }

  set Vertices(v: number[]) {
    this.Dict.set('Vertices', checkVertices('Vertices', v));
    this.touch();
  }

  /** /IC polygon fill RGB [r,g,b] in 0..1, undefined when absent.
   *  Call RegenerateAppearance after changing the fill. */
  get InteriorColor(): [number, number, number] | undefined {
    const c = numArray(this.doc, this.Dict.get('IC'), 3);
    return c ? [c[0], c[1], c[2]] : undefined;
  }

  set InteriorColor(v: [number, number, number] | undefined) {
    this.touch();
    if (v === undefined) { this.Dict.delete('IC'); return; }
    const c = checkNums('InteriorColor', v, 3);
    if (c.some((x) => x < 0 || x > 1)) throw new TypeError('InteriorColor components must be in 0..1');
    this.Dict.set('IC', c);
  }

  /** /LE endings [start, end] for /PolyLine. Call RegenerateAppearance
   *  after changing the pair. An absent entry returns undefined. */
  get LineEndings(): [LineEnding, LineEnding] | undefined {
    const le = this.doc.resolve(this.Dict.get('LE'));
    if (!isArray(le) || le.length < 2) return undefined;
    const s = this.doc.resolve(le[0]); const e = this.doc.resolve(le[1]);
    if (!isName(s) || !isName(e)) return undefined;
    return [s.name as LineEnding, e.name as LineEnding];
  }

  set LineEndings(v: [LineEnding, LineEnding] | undefined) {
    this.touch();
    if (v === undefined) { this.Dict.delete('LE'); return; }
    if (!Array.isArray(v) || v.length !== 2 || !LINE_ENDINGS.has(v[0]) || !LINE_ENDINGS.has(v[1]))
      throw new TypeError('LineEndings must be [start, end] of supported ending names');
    this.Dict.set('LE', [name(v[0]), name(v[1])]);
  }
}

/** An /Ink annotation: one or more freehand strokes, each a flat point list in
 *  /InkList. */
export class InkAnnotation extends DrawingAnnotation {
  /** /InkList as one flat coordinate list per stroke, empty when absent.
   *  Reading can return a single point. Writing and drawing require at
   *  least two points per stroke. Use dense arrays, fit Rect around all
   *  strokes and call RegenerateAppearance after editing. */
  get InkList(): number[][] {
    const a = this.doc.resolve(this.Dict.get('InkList'));
    if (!isArray(a)) return [];
    return a.map((s) => readNumList(this.doc, s)).filter((s) => s.length >= 2 && s.length % 2 === 0);
  }

  set InkList(v: number[][]) {
    if (!Array.isArray(v) || v.length === 0)
      throw new TypeError('InkList must be a non-empty array of strokes');
    this.Dict.set('InkList', v.map((s) => checkVertices('ink stroke', s)));
    this.touch();
  }
}

/** Build a /DA PDF string `/<font> <size> Tf r g b rg` (ASCII/latin1). */
function buildDA(fontName: string, size: number, color: [number, number, number]): PdfObject {
  const [r, g, b] = color;
  return { kind: 'string', bytes: enc(`/${escapeName(fontName)} ${num(size)} Tf ${num(r)} ${num(g)} ${num(b)} rg`) };
}

type FreeTextRect = [number, number, number, number];

function rectDifferences(outer: FreeTextRect, inner: FreeTextRect): number[] {
  const [x0, y0, x1, y1] = checkNums('innerRect', inner, 4);
  const rd = [x0 - Math.min(outer[0], outer[2]), Math.max(outer[1], outer[3]) - y1,
    Math.max(outer[0], outer[2]) - x1, y0 - Math.min(outer[1], outer[3])];
  if (x1 <= x0 || y1 <= y0 || rd.some(d => d < 0))
    throw new TypeError('innerRect must have positive area and lie within the annotation rectangle');
  return rd;
}

function checkEffect(effect: 'none' | 'cloudy'): void {
  if (effect !== 'none' && effect !== 'cloudy') throw new TypeError("borderEffect must be 'none' or 'cloudy'");
}

function checkIntensity(intensity: number): void {
  if (!Number.isFinite(intensity) || intensity < 0 || intensity > 2)
    throw new TypeError('borderEffectIntensity must be in 0..2');
}

/** A /FreeText annotation: text drawn directly on the page, optionally with a
 *  callout leader line (/CL, /IT FreeTextCallout, /LE ending). */
export class FreeTextAnnotation extends Annotation {
  /** Rebuild /AP /N and its font resources after editing Contents, FontSize,
   *  TextColor or Alignment. Usable rich text (/RC) takes precedence over
   *  plain Contents. Returns false if the appearance cannot be built. */
  RegenerateAppearance(): boolean { return regenerateAppearance(this.doc, this.Dict); }

  /** Resolved default face, including the PDF subset prefix when present.
   *  Rich runs can select other faces. Each Tf in a generated appearance
   *  uses that Form's own font dictionary. */
  get FontName(): string { return freeTextFont(this.doc, this.Dict, this.da().fontName).name; }

  /** Select a Latin Standard-14 face or a font registered with this document and
   *  regenerate the appearance. A reopened subset may lack new glyphs. */
  SetFont(font: AuthoringFont): void {
    checkFreeTextFont(this.doc, font);
    const { size, color } = this.da();
    const key = registerFreeTextFont(this.doc, this.Dict, font);
    this.Dict.set('DA', buildDA(key, size, color));
    this.touch();
    this.RegenerateAppearance();
  }

  /** The text box in page coordinates, derived from /Rect and /RD. */
  get InnerRect(): FreeTextRect | undefined {
    const r = this.Rect;
    if (!r) return undefined;
    const [l, t, right, b] = numArray(this.doc, this.Dict.get('RD'), 4) ?? [0, 0, 0, 0];
    return [Math.min(r[0], r[2]) + l, Math.min(r[1], r[3]) + b,
      Math.max(r[0], r[2]) - right, Math.max(r[1], r[3]) - t];
  }

  set InnerRect(v: FreeTextRect | undefined) {
    if (v === undefined) this.Dict.delete('RD');
    else {
      const outer = this.Rect;
      if (!outer) throw new TypeError('InnerRect requires an annotation rectangle');
      this.Dict.set('RD', rectDifferences(outer, v));
      requireAnnotationVersion(this.doc, '1.6');
    }
    this.touch();
    this.RegenerateAppearance();
  }

  private effects(): PdfDict {
    const be = this.doc.resolve(this.Dict.get('BE'));
    return isDict(be) ? be : new Map();
  }

  get BorderEffect(): 'none' | 'cloudy' {
    const s = this.doc.resolve(this.effects().get('S'));
    return isName(s) && s.name === 'C' ? 'cloudy' : 'none';
  }

  set BorderEffect(v: 'none' | 'cloudy') {
    checkEffect(v);
    if (v === 'none') this.Dict.delete('BE');
    else {
      this.Dict.set('BE', new Map(this.effects()).set('S', name('C')));
      requireAnnotationVersion(this.doc, '1.6');
    }
    this.touch();
    this.RegenerateAppearance();
  }

  /** Effective cloud intensity, 0..2. An unspecified cloudy intensity draws at 1. */
  get BorderEffectIntensity(): number {
    const i = this.doc.resolve(this.effects().get('I'));
    return typeof i === 'number' ? Math.min(2, Math.max(0, i)) : this.BorderEffect === 'cloudy' ? 1 : 0;
  }

  set BorderEffectIntensity(v: number) {
    checkIntensity(v);
    this.Dict.set('BE', new Map(this.effects()).set('I', v));
    requireAnnotationVersion(this.doc, '1.6');
    this.touch();
    this.RegenerateAppearance();
  }

  /** Parsed /DA (font resource name, size, color); Helvetica/0/black default. */
  private da(): { fontName: string; size: number; color: [number, number, number] } {
    return readDA(this.doc, this.Dict);
  }

  /** /Q text justification as 'left' | 'center' | 'right' (0/1/2). */
  get Alignment(): 'left' | 'center' | 'right' { return readAlignment(this.doc, this.Dict); }

  set Alignment(v: 'left' | 'center' | 'right') { this.touch(); writeAlignment(this.Dict, v); }

  /** /DA font size (0 = auto). */
  get FontSize(): number { return this.da().size; }

  set FontSize(v: number) {
    if (typeof v !== 'number' || !Number.isFinite(v) || v < 0) throw new TypeError('FontSize must be a non-negative finite number');
    this.touch();
    const d = this.da();
    this.Dict.set('DA', buildDA(d.fontName, v, d.color));
  }

  /** /DA fill color [r,g,b] in 0..1. */
  get TextColor(): [number, number, number] { return this.da().color; }

  set TextColor(v: [number, number, number]) {
    const c = checkNums('TextColor', v, 3);
    if (c.some((x) => x < 0 || x > 1)) throw new TypeError('TextColor components must be in 0..1');
    this.touch();
    const d = this.da();
    this.Dict.set('DA', buildDA(d.fontName, d.size, [c[0], c[1], c[2]]));
  }

  /** Border width from /BS /W; 1 when absent. */
  get BorderWidth(): number { return readBorderWidth(this.doc, this.Dict); }
  set BorderWidth(v: number) { setBorderWidth(this.doc, this.Dict, v); this.touch(); }

  /** /IC interior (box background) color [r,g,b] in 0..1; undefined when absent. */
  get InteriorColor(): [number, number, number] | undefined {
    return readInteriorColor(this.doc, this.Dict);
  }

  set InteriorColor(v: [number, number, number] | undefined) {
    this.touch();
    writeInteriorColor(this.Dict, v);
  }

  /** /IT intent name; undefined when absent. */
  get Intent(): string | undefined {
    const n = this.Dict.get('IT');
    return isName(n) ? n.name : undefined;
  }

  set Intent(v: string | undefined) {
    this.touch();
    if (v === undefined) { this.Dict.delete('IT'); return; }
    if (typeof v !== 'string') throw new TypeError('Intent must be a string');
    this.Dict.set('IT', name(v));
  }

  /** /CL in page coordinates, tip first. Supply four or six finite
   *  numbers with no missing entries (lu1g). Assigning or clearing the
   *  line leaves Rect, InnerRect, Intent and CalloutEnding unchanged.
   *  Call RegenerateAppearance() after the final edit. */
  get CalloutLine(): number[] | undefined {
    const a = this.doc.resolve(this.Dict.get('CL'));
    if (!isArray(a) || (a.length !== 4 && a.length !== 6)) return undefined;
    const out: number[] = [];
    for (const e of a) { const v = this.doc.resolve(e); if (typeof v !== 'number') return undefined; out.push(v); }
    return out;
  }

  set CalloutLine(v: number[] | undefined) {
    this.touch();
    if (v === undefined) { this.Dict.delete('CL'); return; }
    if (!Array.isArray(v) || (v.length !== 4 && v.length !== 6) || !v.every((x) => typeof x === 'number' && Number.isFinite(x)))
      throw new TypeError('CalloutLine must be 4 or 6 finite numbers');
    this.Dict.set('CL', [...v]);
  }

  /** /LE at the callout tip. Use 'None' for a plain line. When /LE
   *  is absent the getter returns undefined and the appearance builder
   *  defaults to OpenArrow. Redraw after changing the ending. */
  get CalloutEnding(): LineEnding | undefined {
    const le = this.doc.resolve(this.Dict.get('LE'));
    return isName(le) ? (le.name as LineEnding) : undefined;
  }

  set CalloutEnding(v: LineEnding | undefined) {
    this.touch();
    if (v === undefined) { this.Dict.delete('LE'); return; }
    if (!LINE_ENDINGS.has(v)) throw new TypeError('CalloutEnding must be a supported ending name');
    this.Dict.set('LE', name(v));
  }
}

/** A /Caret annotation (PDF 32000-1 §12.5.6.11): a text-insertion mark, drawn as
 *  a wedge at the point where text should be added, optionally with a paragraph
 *  sign. */
export class CaretAnnotation extends Annotation {
  /** Reads a direct /Sy /P as 'paragraph'. Other entries, including
   *  indirect names, currently read as 'none'. Setting the symbol changes
   *  /Sy but leaves an existing normal appearance unchanged. */
  get Symbol(): 'none' | 'paragraph' {
    const s = this.Dict.get('Sy');
    return isName(s) && s.name === 'P' ? 'paragraph' : 'none';
  }

  set Symbol(v: 'none' | 'paragraph') {
    if (v !== 'none' && v !== 'paragraph')
      throw new TypeError("Symbol must be 'none' or 'paragraph'");
    this.touch();
    this.Dict.set('Sy', name(v === 'paragraph' ? 'P' : 'None'));
  }

  /** /T text label (who marked the insertion); undefined when absent. */
  get Author(): string | undefined { return readTextString(this.doc, this.Dict, 'T'); }

  set Author(v: string | undefined) {
    this.touch();
    writeTextString(this.Dict, 'T', v, 'Author');
  }
}

/** A /Redact annotation (PDF 32000-1 §12.5.6.23): a *mark* over a region, plus
 *  the overlay to paint when it is applied. Marking removes nothing — see
 *  `Page.ApplyRedactions`. */
export class RedactAnnotation extends Annotation {
  /** /QuadPoints as a flat list of 8·n finite numbers, or [] when absent.
   *  Application uses these coordinates. Setting them leaves /Rect and
   *  the stored preview unchanged. Recreate the mark to move its outline. */
  get QuadPoints(): number[] { return readQuadPoints(this.doc, this.Dict); }
  set QuadPoints(q: number[]) { writeQuadPoints(this.Dict, q); this.touch(); }

  /** /IC as RGB. A missing or one-component gray entry reads as undefined,
   *  so application falls back to black without a usable overlay Form. */
  get InteriorColor(): [number, number, number] | undefined {
    return readInteriorColor(this.doc, this.Dict);
  }
  set InteriorColor(v: [number, number, number] | undefined) {
    this.touch();
    writeInteriorColor(this.Dict, v);
  }

  /** /Q justification of the overlay text. */
  get Alignment(): 'left' | 'center' | 'right' { return readAlignment(this.doc, this.Dict); }
  set Alignment(v: 'left' | 'center' | 'right') { this.touch(); writeAlignment(this.Dict, v); }

  /** /OverlayText drawn over the filled region on apply; undefined when absent. */
  get OverlayText(): string | undefined {
    const s = this.doc.resolve(this.Dict.get('OverlayText'));
    return isString(s) ? decodePdfText(s.bytes) : undefined;
  }
  set OverlayText(v: string | undefined) {
    this.touch();
    if (v === undefined) { this.Dict.delete('OverlayText'); return; }
    if (typeof v !== 'string') throw new TypeError('OverlayText must be a string');
    this.Dict.set('OverlayText', pdfText(v));
  }

  /** /Repeat — tile the overlay text to fill the region. False when absent. */
  get Repeat(): boolean { return this.doc.resolve(this.Dict.get('Repeat')) === true; }
  set Repeat(v: boolean) {
    if (typeof v !== 'boolean') throw new TypeError('Repeat must be a boolean');
    this.touch();
    this.Dict.set('Repeat', v);
  }

  /** /DA font size (0 = auto). */
  get FontSize(): number { return readDA(this.doc, this.Dict).size; }
  set FontSize(v: number) {
    if (typeof v !== 'number' || !Number.isFinite(v) || v < 0)
      throw new TypeError('FontSize must be a non-negative finite number');
    this.touch();
    const d = readDA(this.doc, this.Dict);
    this.Dict.set('DA', buildDA(d.fontName, v, d.color));
  }

  /** /DA fill colour [r,g,b] in 0..1 — the overlay text colour. */
  get TextColor(): [number, number, number] { return readDA(this.doc, this.Dict).color; }
  set TextColor(v: [number, number, number]) {
    const c = checkNums('TextColor', v, 3);
    if (c.some((x) => x < 0 || x > 1)) throw new TypeError('TextColor components must be in 0..1');
    this.touch();
    const d = readDA(this.doc, this.Dict);
    this.Dict.set('DA', buildDA(d.fontName, d.size, [c[0], c[1], c[2]]));
  }

  /** /T text label (who marked it); undefined when absent. */
  get Author(): string | undefined { return readTextString(this.doc, this.Dict, 'T'); }

  set Author(v: string | undefined) {
    this.touch();
    writeTextString(this.Dict, 'T', v, 'Author');
  }

  /** /RO overlay appearance form XObject; undefined when absent. Read-only: we
   *  honour one another producer wrote, but never author one — /IC plus
   *  /OverlayText already say what it would say. */
  get Overlay(): PdfStream | undefined {
    const s = this.doc.resolve(this.Dict.get('RO'));
    return isStream(s) ? s : undefined;
  }
}

/** A /Popup window can refer to a parent annotation via /Parent.
 *  AddPopup writes the reciprocal /Popup link and omits /AP. Static
 *  rendering and flattening ignore even a supplied popup appearance. */
export class PopupAnnotation extends Annotation {
  /** /Open: whether the popup is initially displayed open. false when absent. */
  get Open(): boolean {
    return this.doc.resolve(this.Dict.get('Open')) === true;
  }

  set Open(v: boolean) {
    if (typeof v !== 'boolean') throw new TypeError('Open must be a boolean');
    this.Dict.set('Open', v);
    this.touch();
  }

  /** Resolve /Parent as a typed handle, or undefined when absent.
   *  The parent may have been removed from the page's annotation list.
   *  Compare its Dict with the live entries to check membership. */
  get Parent(): Annotation | undefined {
    const p = this.doc.resolve(this.Dict.get('Parent'));
    return isDict(p) ? wrapAnnotation(this.doc, p as PdfDict) : undefined;
  }
}

/** Action types accepted by links. */
export type {
  GoToAction, GoToRemoteAction, LaunchAction, UriAction, SubmitAction, ResetAction, JavaScriptAction, NamedAction, HideAction, SetOCGStateAction, PdfAction,
} from './actions.js';
/** @deprecated Use PdfAction. Retained so existing imports keep working. */
export type LinkAction = PdfAction;

const LINK_HIGHLIGHTS = { invert: 'I', none: 'N', outline: 'O', push: 'P' } as const;
export type LinkHighlightMode = keyof typeof LINK_HIGHLIGHTS;

function linkHighlightCode(mode: LinkHighlightMode): string {
  if (typeof mode !== 'string' || !Object.hasOwn(LINK_HIGHLIGHTS, mode)) throw new TypeError('invalid link highlight mode');
  return LINK_HIGHLIGHTS[mode];
}

/** A /Link annotation. Inspect Action and Dest independently. A link can
 *  have a direct /Dest without an /A action. Highlight and BorderWidth
 *  control viewer feedback and the border without changing the target. */
export class LinkAnnotation extends Annotation {
  /** Viewer feedback on activation (/H). The PDF default is invert. */
  get Highlight(): LinkHighlightMode {
    const h = this.doc.resolve(this.Dict.get('H'));
    if (isName(h)) {
      for (const mode of Object.keys(LINK_HIGHLIGHTS) as LinkHighlightMode[]) {
        if (LINK_HIGHLIGHTS[mode] === h.name) return mode;
      }
    }
    return 'invert';
  }

  set Highlight(mode: LinkHighlightMode) {
    const code = linkHighlightCode(mode);
    if (mode === 'invert') this.Dict.delete('H');
    else this.Dict.set('H', name(code));
    this.touch();
  }

  /** Prefer /BS when present. Imported links without a border specification default to 1 pt. */
  get BorderWidth(): number {
    return readBorderWidth(this.doc, this.Dict);
  }

  set BorderWidth(width: number) {
    if (!Number.isFinite(width) || width < 0) throw new TypeError('border must be a non-negative finite number');
    if (isDict(this.doc.resolve(this.Dict.get('BS')))) setBorderWidth(this.doc, this.Dict, width);
    else {
      const original = this.doc.resolve(this.Dict.get('Border'));
      const border = isArray(original) && original.length >= 3 ? [...original] : [0, 0, 0];
      border[2] = width;
      this.Dict.set('Border', border);
    }
    this.touch();
  }

  /** Parsed /A action. Read again after page insertion to get the current
   *  target number. A local GoTo resolves a name to its one-based page
   *  and view. Absent, unsupported or unresolved actions return undefined. */
  get Action(): PdfAction | undefined {
    return parseAction(this.doc, this.Dict);
  }

  /** Local target from /Dest or a GoTo action's /D. A named target retains
   *  its name even when it cannot be resolved. A URI alone has no Dest. */
  get Dest(): OutlineDest | undefined {
    return parseDest(this.doc, this.Dict, (o) => this.doc.pageNumberOf(o));
  }
}

/** A sound stream holds sample bytes, independent of any audio container. */
export class SoundAnnotation extends Annotation {
  private get stream(): PdfStream | undefined {
    const stream = this.doc.resolve(this.Dict.get('Sound'));
    return isStream(stream) ? stream : undefined;
  }
  get Icon(): string { return mediaName(this.doc, this.Dict, 'Name') ?? 'Speaker'; }
  set Icon(icon: 'Mic' | 'Speaker') {
    this.Dict.set('Name', name(checkChoice('icon', icon, ['Mic', 'Speaker'])));
    this.touch();
  }
  get Rate(): number | undefined { return mediaNumber(this.doc, this.stream?.dict, 'R'); }
  get Channels(): number { return mediaNumber(this.doc, this.stream?.dict, 'C') ?? 1; }
  get Bits(): number { return mediaNumber(this.doc, this.stream?.dict, 'B') ?? 8; }
  get Encoding(): string { return mediaName(this.doc, this.stream?.dict, 'E') ?? 'Raw'; }
  GetBytes(): Uint8Array {
    const stream = this.stream;
    if (!stream) throw new PdfParseError('missing /Sound stream');
    return new Uint8Array(decodeStream(stream, { resolve: o => this.doc.resolve(o) }));
  }
}

abstract class TitledMediaAnnotation extends Annotation {
  get Title(): string | undefined { return readTextString(this.doc, this.Dict, 'T'); }
  set Title(value: string | undefined) {
    writeTextString(this.Dict, 'T', value, 'title');
    this.touch();
  }
}

function movieAspect(value: [number, number]): number[] {
  const aspect = checkNums('aspect', value, 2);
  if (aspect.some(n => n <= 0)) throw new RangeError('aspect dimensions must be positive');
  return aspect;
}

function movieRotate(value: number): number {
  if (!Number.isSafeInteger(value) || value % 90 !== 0) throw new RangeError('rotate must be a multiple of 90');
  return value;
}

export class MovieAnnotation extends TitledMediaAnnotation {
  private get movie(): PdfDict | undefined { return asDict(this.doc, this.Dict.get('Movie')); }
  private edit(key: string, value: PdfObject | undefined): void {
    const movie = new Map(this.movie);
    if (value === undefined) movie.delete(key);
    else movie.set(key, value);
    this.Dict.set('Movie', movie);
    this.touch();
  }
  get File(): MediaAsset | undefined { return mediaAsset(this.doc, this.movie?.get('F')); }
  get Aspect(): [number, number] | undefined {
    return numArray(this.doc, this.movie?.get('Aspect'), 2) as [number, number] | undefined;
  }
  set Aspect(value: [number, number] | undefined) {
    this.edit('Aspect', value === undefined ? undefined : movieAspect(value));
  }
  get Rotate(): number { return mediaNumber(this.doc, this.movie, 'Rotate') ?? 0; }
  set Rotate(value: number) { this.edit('Rotate', movieRotate(value)); }
  /** /Poster may also be an image XObject in an imported file. */
  get Poster(): boolean | PdfStream {
    const value = this.doc.resolve(this.movie?.get('Poster'));
    return isStream(value) ? value : value === true;
  }
  set Poster(value: boolean) {
    if (typeof value !== 'boolean') throw new TypeError('poster must be a boolean');
    this.edit('Poster', value);
  }
}

export class ScreenAnnotation extends TitledMediaAnnotation {
  get Rendition(): MediaRendition | undefined { return readRendition(this.doc, this.Dict); }
}

export class RichMediaAnnotation extends Annotation {
  get Assets(): MediaAsset[] { return richAssets(this.doc, this.Dict); }
  /** Embedded player in a Video or Sound configuration, if present. */
  get Player(): MediaAsset | undefined {
    const instance = richInstance(this.doc, this.Dict);
    return usesRichPlayer(this.doc, this.Dict, instance) ? mediaAsset(this.doc, instance?.get('Asset')) : undefined;
  }
  get Content(): MediaAsset | undefined {
    const instance = richInstance(this.doc, this.Dict);
    if (instance && usesRichPlayer(this.doc, this.Dict, instance))
      return richPlayerContent(this.doc, this.Dict, instance, this.FlashVars);
    return mediaAsset(this.doc, instance?.get('Asset')) ?? this.Assets[0];
  }
  get Type(): string | undefined { return mediaName(this.doc, richConfiguration(this.doc, this.Dict), 'Subtype'); }
  get FlashVars(): string | undefined {
    const params = asDict(this.doc, richInstance(this.doc, this.Dict)?.get('Params'));
    const value = this.doc.resolve(params?.get('FlashVars'));
    return isString(value) ? decodePdfByteString(value.bytes) : undefined;
  }
  get ActivateOn(): string {
    return mediaName(this.doc, richSetting(this.doc, this.Dict, 'Activation'), 'Condition') ?? 'XA';
  }
  set ActivateOn(value: 'XA' | 'PO' | 'PV') {
    setRichCondition(this.doc, this.Dict, 'Activation', checkChoice('activateOn', value, ['XA', 'PO', 'PV']));
  }
  get DeactivateOn(): string {
    return mediaName(this.doc, richSetting(this.doc, this.Dict, 'Deactivation'), 'Condition') ?? 'XD';
  }
  set DeactivateOn(value: 'XD' | 'PC' | 'PI') {
    setRichCondition(this.doc, this.Dict, 'Deactivation', checkChoice('deactivateOn', value, ['XD', 'PC', 'PI']));
  }
}

/** A /FileAttachment annotation: an icon on the page whose /FS embeds a file. */
export class FileAttachmentAnnotation extends Annotation {
  /** The /Name icon key (PushPin, Paperclip, Graph, Tag). */
  get Icon(): string {
    const n = this.Dict.get('Name');
    return isName(n) ? n.name : 'PushPin';
  }
  set Icon(v: string) { this.Dict.set('Name', name(v)); this.touch(); }

  /** The embedded file's display name (from the /FS filespec). */
  get FileName(): string {
    const fs = this.doc.resolve(this.Dict.get('FS'));
    return isDict(fs) ? filespecName(this.doc, fs) : '';
  }

  /** The filespec's /Desc, if any. */
  get Description(): string | undefined {
    const fs = this.doc.resolve(this.Dict.get('FS'));
    if (!isDict(fs)) return undefined;
    const d = fs.get('Desc');
    return isString(d) ? decodePdfText(d.bytes) : undefined;
  }

  /** Decode the embedded bytes. */
  GetBytes(): Uint8Array {
    const fs = this.Dict.get('FS');
    if (fs === undefined) throw new PdfParseError('file attachment: missing /FS');
    return readFilespecBytes(this.doc, fs);
  }
}

/** A printable /PrinterMark annotation with a normal appearance. */
export class PrinterMarkAnnotation extends Annotation {
  /** Mark identifier (/MN), which may be absent on an imported PDF. */
  get MarkName(): string | undefined {
    const mark = this.doc.resolve(this.Dict.get('MN'));
    return isName(mark) ? mark.name : undefined;
  }
}

/** Add one trim mark at the given corner of the finished page. */
export class TrimMarkAnnotation extends PrinterMarkAnnotation {
  constructor(page: Page, position: PrinterMarkCornerPosition) {
    const boxes = printerMarkBoxes(page);
    const mark = cornerMark(boxes, 'trim', position);
    super(page.Document, attachSinglePrinterMark(page, boxes, mark));
  }
}

/** Add one bleed mark at the given corner of the bleed or finished boundary. */
export class BleedMarkAnnotation extends PrinterMarkAnnotation {
  constructor(page: Page, position: PrinterMarkCornerPosition) {
    const boxes = printerMarkBoxes(page);
    const mark = cornerMark(boxes, 'bleed', position);
    super(page.Document, attachSinglePrinterMark(page, boxes, mark));
  }
}

/** Add one all-colorant registration target beside the given page edge. */
export class RegistrationMarkAnnotation extends PrinterMarkAnnotation {
  constructor(page: Page, position: PrinterMarkSidePosition) {
    const boxes = printerMarkBoxes(page);
    const mark = registrationMark(boxes, position);
    super(page.Document, attachSinglePrinterMark(page, boxes, mark));
  }
}

/** Add an eleven-step tint bar for one of the four CMYK process channels. */
export class ColorBarAnnotation extends PrinterMarkAnnotation {
  constructor(page: Page, rect: Rect, colorOfCMYK: ColorsOfCMYK = 'Black') {
    const boxes = printerMarkBoxes(page);
    const mark = colorBarMark(boxes, rect, colorOfCMYK);
    super(page.Document, attachSinglePrinterMark(page, boxes, mark));
  }
}

/** A printable job label, page number and optional timestamp at a supplied rectangle. */
export class PageInformationAnnotation extends PrinterMarkAnnotation {
  constructor(page: Page, rect: Rect, options?: PageInformationOptions);
  /** @internal Wrap an existing dictionary without allocating or repainting it. */
  constructor(doc: Document, dict: PdfDict);
  constructor(owner: Page | Document, target: Rect | PdfDict, options?: PageInformationOptions) {
    if ('Document' in owner && Array.isArray(target)) {
      const mark = pageInformationMark(target, pageInformationText(owner, options));
      super(owner.Document, attachSinglePrinterMark(owner, printerMarkBoxes(owner), mark));
    } else if (!('Document' in owner) && isDict(target)) {
      super(owner, target);
    } else {
      throw new TypeError('expected a page and page information rectangle');
    }
  }

  override get Contents(): string | undefined { return super.Contents; }
  override set Contents(value: string | undefined) {
    if (value !== undefined && typeof value !== 'string') throw new TypeError('Contents must be a string');
    const rect = this.Rect;
    if (!rect) throw new PdfParseError('page information annotation has no rectangle');
    const mark = pageInformationMark(rect, value ?? '');
    super.Contents = value;
    installAP(this.doc, this.Dict, printerMarkForm(this.doc, mark));
  }
}

function unsharePrinterAnnots(page: Page): void {
  const existing = page.Document.resolve(page.Dict.get('Annots'));
  if (isArray(existing)) page.Dict.set('Annots', [...existing]);
}

function attachSinglePrinterMark(page: Page, boxes: ReturnType<typeof printerMarkBoxes>, mark: MarkDrawing): PdfDict {
  page.Document.pageRef(page.Number);
  applyPrinterBoxes(page, fittedPrinterBoxes(boxes, [mark], true));
  unsharePrinterAnnots(page);
  return attachPrinterMark(page, mark);
}

function attachPrinterMark(page: Page, mark: MarkDrawing): PdfDict {
  const doc = page.Document;
  const dict = createAnnotation(doc, page, { subtype: 'PrinterMark', rect: mark.rect, contents: mark.contents });
  dict.set('MN', name(mark.markName));
  dict.set('F', FLAG_PRINT | FLAG_READ_ONLY);
  installAP(doc, dict, printerMarkForm(doc, mark));
  doc.markModified();
  return dict;
}

/** @internal Shared page-level layout for annotation and content output. */
export function addPrinterMarks(pages: Page[], options: PrinterMarksOptions): PrinterMarkAnnotation[] {
  const { mode = 'annotation', expandCropBox = true, kinds, pageInformation } = options;
  if (mode !== 'annotation' && mode !== 'content') throw new RangeError('invalid printer mark output mode');
  if (typeof expandCropBox !== 'boolean') throw new TypeError('expandCropBox must be a boolean');
  const plans = pages.map((page) => {
    const original = printerMarkBoxes(page);
    const marks = planPrinterMarks(page, original, kinds, pageInformation);
    // A parsed inline page leaf can carry content, but cannot supply an
    // annotation's indirect /P. Discover it before changing earlier pages.
    if (mode === 'annotation' && marks.length) page.Document.pageRef(page.Number);
    const boxes = marks.length ? fittedPrinterBoxes(original, marks, expandCropBox) : original;
    return { page, boxes, marks };
  });
  const annotations: PrinterMarkAnnotation[] = [];
  for (const { page, boxes, marks } of plans) {
    if (marks.length === 0) continue;
    applyPrinterBoxes(page, boxes);
    if (mode === 'content') paintPrinterMarks(page, marks);
    else {
      unsharePrinterAnnots(page);
      for (const mark of marks) annotations.push(wrapPrinterMark(page.Document, attachPrinterMark(page, mark)));
    }
  }
  return annotations;
}

function wrapPrinterMark(doc: Document, dict: PdfDict): PrinterMarkAnnotation {
  const mn = doc.resolve(dict.get('MN'));
  return isName(mn) && mn.name === 'PageInformation'
    ? new PageInformationAnnotation(doc, dict) : new PrinterMarkAnnotation(doc, dict);
}

/** Wrap an annotation dict in its typed handle, dispatching on /Subtype. */
export function wrapAnnotation(doc: Document, dict: PdfDict): Annotation {
  const st = doc.resolve(dict.get('Subtype'));
  const subtype = isName(st) ? st.name : '';
  switch (subtype) {
    case 'Text': return new TextAnnotation(doc, dict);
    case 'Stamp': return new StampAnnotation(doc, dict);
    case 'Watermark': return new WatermarkAnnotation(doc, dict);
    case 'Highlight':
    case 'Underline':
    case 'StrikeOut':
    case 'Squiggly': return new MarkupAnnotation(doc, dict);
    case 'Link': return new LinkAnnotation(doc, dict);
    case 'FileAttachment': return new FileAttachmentAnnotation(doc, dict);
    case 'Sound': return new SoundAnnotation(doc, dict);
    case 'Movie': return new MovieAnnotation(doc, dict);
    case 'Screen': return new ScreenAnnotation(doc, dict);
    case 'RichMedia': return new RichMediaAnnotation(doc, dict);
    case 'Square':
    case 'Circle': return new SquareCircleAnnotation(doc, dict);
    case 'Line': return new LineAnnotation(doc, dict);
    case 'Polygon':
    case 'PolyLine': return new PolyAnnotation(doc, dict);
    case 'Ink': return new InkAnnotation(doc, dict);
    case 'FreeText': return new FreeTextAnnotation(doc, dict);
    case 'Redact': return new RedactAnnotation(doc, dict);
    case 'Caret': return new CaretAnnotation(doc, dict);
    case 'Popup': return new PopupAnnotation(doc, dict);
    case 'PrinterMark': return wrapPrinterMark(doc, dict);
    default: return new Annotation(doc, dict);
  }
}

/** The page's own live /Annots array, created and attached when absent.
 *  @internal Shared with formcreate.ts, which attaches widget annotations the
 *  same way — a widget must land on the page's *own* array, never an inherited
 *  one. A directly referenced array can still be shared between pages.
 *  Mutating that array affects every page that references it (ccra). */
export function ownAnnots(doc: Document, page: Page): PdfObject[] {
  const existing = doc.resolve(page.Dict.get('Annots'));
  if (isArray(existing)) return existing;
  const arr: PdfObject[] = [];
  page.Dict.set('Annots', arr);
  return arr;
}

/** Popup placement for AddPopup / auto-popup. */
export interface PopupSpec {
  /** Page-space window box. Defaults to 200 × 100 points to the right of
   *  the parent, with both top edges aligned. Moving the parent later
   *  leaves this rectangle unchanged. */
  rect?: [number, number, number, number];
  /** /Open initial state. Default false. Pass a boolean. At creation
   *  a nonempty string such as 'false' opens the window (bjir). */
  open?: boolean;
}

/** Common fields accepted by every annotation constructor. */
export interface BaseAnnotInit {
  subtype: string;
  rect: [number, number, number, number];
  color?: [number, number, number];
  contents?: string;
  measure?: RectilinearMeasure;
  /** Auto-attach a companion /Popup to the created annotation. */
  popup?: PopupSpec;
}

/** @internal Build an annotation dict, attach it to the page's own /Annots, and
 *  return the live dict. Sets /Type, /Subtype, /Rect, default /F Print, /M now,
 *  and /P -> the page. Checks the rectangles, colour and contents before
 *  attaching the annotation. Subtype setters can still throw afterwards. */
export function createAnnotation(doc: Document, page: Page, init: BaseAnnotInit): PdfDict {
  if (init.popup?.rect !== undefined) checkNums('popup rect', init.popup.rect, 4);
  const dict: PdfDict = new Map<string, PdfObject>();
  dict.set('Type', name('Annot'));
  dict.set('Subtype', name(init.subtype));
  dict.set('Rect', checkNums('rect', init.rect, 4));
  dict.set('F', FLAG_PRINT);
  dict.set('M', pdfText(formatPdfDate(new Date())));
  if (init.color !== undefined) {
    const c = checkNums('color', init.color, 3);
    if (c.some((x) => x < 0 || x > 1)) throw new TypeError('color components must be in 0..1');
    dict.set('C', c);
  }
  if (init.contents !== undefined) {
    if (typeof init.contents !== 'string') throw new TypeError('contents must be a string');
    dict.set('Contents', pdfText(init.contents));
  }
  const measure = buildRectilinearMeasure(init.measure);
  dict.set('P', doc.pageRef(page.Number));
  if (measure !== undefined) attachAnnotationMeasure(doc, dict, measure);
  const r = doc.allocObject(dict);
  ownAnnots(doc, page).push(r);
  if (init.popup) createPopup(doc, page, r, init.popup, dict);
  return dict;
}

/** Options for Page.AddTextNote. */
export interface TextNoteOptions {
  /** Icon bounds in unrotated page coordinates. */
  rect: [number, number, number, number];
  /** Attach a companion /Popup with its own rectangle and open flag. */
  popup?: PopupSpec;
  /** /Contents body text. */
  contents?: string;
  /** /Name icon. Default 'Note'. */
  icon?: string;
  /** Initial /Open on the note. Defaults to false and creates no window. */
  open?: boolean;
  /** /C colour, RGB 0..1. */
  color?: [number, number, number];
  /** /T author label. */
  author?: string;
}

/** Build and attach a /Text (sticky-note) annotation to `page`; returns its
 *  TextAnnotation handle. Icon defaults to 'Note'. */
export function addTextNote(doc: Document, page: Page, opts: TextNoteOptions): TextAnnotation {
  const dict = createAnnotation(doc, page, {
    subtype: 'Text',
    rect: opts.rect,
    color: opts.color,
    contents: opts.contents,
    popup: opts.popup,
  });
  const note = new TextAnnotation(doc, dict);
  note.Icon = opts.icon ?? 'Note';
  if (opts.open !== undefined) note.Open = opts.open;
  if (opts.author !== undefined) note.Author = opts.author;
  return note;
}

/** Options for Page.AddStamp. Supply exactly one of `name`, `text` or `image`.
 *  Set Contents and Opacity on the returned StampAnnotation.
 *  For text drawn in page content, Page.AddText uses StampOptions. */
export interface StampAnnotationOptions {
  /** Opposite corners [left, bottom, right, top] in page coordinates.
   *  The appearance needs at least 0.001 pt in each dimension. */
  rect: [number, number, number, number];
  /** Auto-attach a companion /Popup. */
  popup?: PopupSpec;
  /** Set /Name and draw its caption. Standard names are case-sensitive,
   *  for example NotApproved draws NOT APPROVED. */
  name?: string;
  /** Custom WinAnsi label. The appearance omits unsupported characters.
   *  Use an image for other scripts. This does not populate Contents. */
  text?: string;
  /** Encoded image bytes, such as JPEG or PNG, stretched to fill rect. */
  image?: Uint8Array;
  /** Frame/text color for name/text stamps, RGB 0..1. Default red [1,0,0]. */
  color?: [number, number, number];
}

/** Build a framed-label /AP form: a stroked border plus centered bold text.
 *  The drawing is annotstamp.ts's, shared with the render-time fallback for a
 *  /Stamp that has no /AP, so the two cannot disagree (`v0tz.2`). */
function buildLabelAppearance(
  doc: Document, g: WidgetGeom, label: string, color: [number, number, number],
): PdfStream {
  const body = stampLabelBody(g.w, g.h, label, color, AP_FONT_KEY);
  return buildAppearanceXObject(doc, g, STAMP_FONT, AP_FONT_KEY, body);
}

/** Build an /AP form that paints `built` (an Image XObject) to fill the box,
 *  registering it under /Im0 in the form's own /Resources. */
function buildImageAppearance(doc: Document, g: WidgetGeom, built: BuiltImage): PdfStream {
  if (built.smask) built.stream.dict.set('SMask', doc.allocObject(built.smask));
  const imgRef = doc.allocObject(built.stream);
  const body = `${num(g.w)} 0 0 ${num(g.h)} 0 0 cm\n/Im0 Do`;
  const images: PdfDict = new Map([['Im0', imgRef]]);
  return appearanceXObject(g, body, new Map([['XObject', images]]));
}

/** Options for {@link Page.AddWatermarkAnnotation}. Supply one appearance. */
export type WatermarkAnnotationOptions = {
  rect: Rect;
  /** Optional description, independent of the visible artwork. */
  contents?: string;
} & (
  /** Centered WinAnsi text in Helvetica Bold. Defaults to medium gray. */
  | { text: string; color?: [number, number, number]; image?: never }
  /** Encoded image bytes, stretched to fill the rectangle. */
  | { image: Uint8Array; text?: never; color?: never }
);

export function addWatermarkAnnotation(doc: Document, page: Page, opts: WatermarkAnnotationOptions): WatermarkAnnotation {
  const rect = checkNums('rect', opts.rect, 4) as Rect;
  const w = Math.abs(rect[2] - rect[0]), h = Math.abs(rect[3] - rect[1]);
  if (!Number.isFinite(w) || !Number.isFinite(h) || w < 1e-3 || h < 1e-3)
    throw new RangeError('watermark rect must measure at least 0.001 points on each axis');
  if ((opts.text === undefined) === (opts.image === undefined))
    throw new TypeError('AddWatermarkAnnotation requires exactly one of text or image');
  const g: WidgetGeom = { w, h, rotate: 0 };
  const color = checkOptColor('color', opts.color);
  if (opts.image !== undefined && (!(opts.image instanceof Uint8Array) || color !== undefined))
    throw new TypeError('image must be a Uint8Array and color applies only to text');
  // Validate both kinds of artwork before allocating or attaching objects.
  const artwork = opts.image !== undefined
    ? buildImageXObject(opts.image, undefined, 0, doc.loadLimits)
    : watermarkLabelBody(w, h, opts.text, color ?? [0.5, 0.5, 0.5], AP_FONT_KEY);
  const dict = createAnnotation(doc, page, { subtype: 'Watermark', rect, contents: opts.contents, color });
  requireAnnotationVersion(doc, '1.6');
  installAP(doc, dict, typeof artwork === 'string'
    ? buildAppearanceXObject(doc, g, STAMP_FONT, AP_FONT_KEY, artwork)
    : buildImageAppearance(doc, g, artwork));
  return new WatermarkAnnotation(doc, dict);
}

/** Build and attach a /Stamp annotation to `page`; returns its StampAnnotation
 *  handle. Exactly one of opts.name / opts.text / opts.image must be set. */
export function addStamp(doc: Document, page: Page, opts: StampAnnotationOptions): StampAnnotation {
  const modes = [opts.name, opts.text, opts.image].filter((v) => v !== undefined);
  if (modes.length !== 1)
    throw new TypeError('AddStamp requires exactly one of name, text, or image');

  // Parse/validate the image before mutating the page (validate-before-attach).
  const built: BuiltImage | undefined =
    opts.image !== undefined ? buildImageXObject(opts.image, undefined, 0, doc.loadLimits) : undefined;

  const dict = createAnnotation(doc, page, {
    subtype: 'Stamp',
    rect: opts.rect,
    color: opts.color,
    popup: opts.popup,
  });
  const stamp = new StampAnnotation(doc, dict);
  const g = widgetGeom(doc, dict);
  const color = opts.color ?? [1, 0, 0];

  if (opts.name !== undefined) {
    stamp.StampName = opts.name;
    if (g) installAP(doc, dict, buildLabelAppearance(doc, g, stampCaption(opts.name), color));
  } else if (opts.text !== undefined) {
    if (typeof opts.text !== 'string') throw new TypeError('text must be a string');
    if (g) installAP(doc, dict, buildLabelAppearance(doc, g, opts.text, color));
  } else {
    if (g) installAP(doc, dict, buildImageAppearance(doc, g, built!));
  }
  return stamp;
}

export function addSound(doc: Document, page: Page, opts: SoundOptions): SoundAnnotation {
  if (!(opts.bytes instanceof Uint8Array)) throw new TypeError('sound bytes must be a Uint8Array');
  if (!Number.isFinite(opts.rate) || opts.rate <= 0) throw new RangeError('rate must be positive');
  const stream = new Map<string, PdfObject>([['Type', name('Sound')], ['R', opts.rate]]);
  for (const [field, key] of [['channels', 'C'], ['bits', 'B']] as const) {
    const value = opts[field];
    if (value === undefined) continue;
    if (!Number.isSafeInteger(value) || value <= 0) throw new RangeError(`${field} must be a positive integer`);
    stream.set(key, value);
  }
  if (opts.encoding !== undefined)
    stream.set('E', name(checkChoice('encoding', opts.encoding, ['Raw', 'Signed', 'muLaw', 'ALaw'])));
  if (opts.icon !== undefined) checkChoice('icon', opts.icon, ['Speaker', 'Mic']);
  const dict = createAnnotation(doc, page, { subtype: 'Sound', rect: opts.rect, contents: opts.contents });
  if (opts.icon !== undefined) dict.set('Name', name(opts.icon));
  dict.set('Sound', doc.allocObject({ kind: 'stream', dict: stream, raw: new Uint8Array(opts.bytes) }));
  return new SoundAnnotation(doc, dict);
}

export function addMovie(doc: Document, page: Page, opts: MovieOptions): MovieAnnotation {
  checkMediaFile(opts, true);
  const movie: PdfDict = new Map();
  if (opts.aspect !== undefined) movie.set('Aspect', movieAspect(opts.aspect));
  if (opts.rotate !== undefined) movie.set('Rotate', movieRotate(opts.rotate));
  if (opts.poster !== undefined) {
    if (typeof opts.poster !== 'boolean') throw new TypeError('poster must be a boolean');
    movie.set('Poster', opts.poster);
  }
  if (opts.title !== undefined && typeof opts.title !== 'string') throw new TypeError('invalid title');
  const dict = createAnnotation(doc, page, { subtype: 'Movie', rect: opts.rect, contents: opts.contents });
  writeTextString(dict, 'T', opts.title, 'title');
  movie.set('F', mediaFileRef(doc, opts));
  dict.set('Movie', movie);
  return new MovieAnnotation(doc, dict);
}

export function addScreen(doc: Document, page: Page, opts: ScreenOptions): ScreenAnnotation {
  checkMediaFile(opts);
  if (!opts.mimeType) throw new TypeError('screen requires a mimeType');
  if (opts.title !== undefined && typeof opts.title !== 'string') throw new TypeError('invalid title');
  if (opts.renditionName !== undefined && typeof opts.renditionName !== 'string') throw new TypeError('invalid renditionName');
  if (opts.operation !== undefined && ![0, 1, 2, 3, 4].includes(opts.operation))
    throw new RangeError('invalid rendition operation');
  const dict = createAnnotation(doc, page, { subtype: 'Screen', rect: opts.rect, contents: opts.contents });
  writeTextString(dict, 'T', opts.title, 'title');
  dict.set('A', renditionAction(doc, annotationRefOnPage(doc, page, dict)!, opts));
  return new ScreenAnnotation(doc, dict);
}

/** Frame and play triangle in form-local coordinates. Keep the stroke
 *  inside the box even on narrow or very short annotations. */
function playPreview(g: WidgetGeom): PdfStream {
  const size = Math.min(g.w, g.h);
  const stroke = Math.min(1, size / 16);
  const h = Math.min(20, size / 2), w = h * Math.sqrt(3) / 2;
  const x = (g.w - w) / 2, y = g.h / 2;
  return appearanceXObject(g, [
    `1 g 0 G ${num(stroke)} w`,
    `${num(stroke / 2)} ${num(stroke / 2)} ${num(g.w - stroke)} ${num(g.h - stroke)} re B`,
    `0.83 g ${num(x)} ${num(y - h / 2)} m ${num(x)} ${num(y + h / 2)} l ${num(x + w)} ${num(y)} l b`,
  ].join('\n'), new Map());
}

export function addRichMedia(doc: Document, page: Page, input: RichMediaOptions): RichMediaAnnotation {
  const opts = prepareRichMedia(input);
  const poster = opts.poster && buildImageXObject(opts.poster, undefined, 0, doc.loadLimits);
  const dict = createAnnotation(doc, page, { subtype: 'RichMedia', rect: opts.rect, contents: opts.contents });
  installRichMedia(doc, dict, opts);
  const g = widgetGeom(doc, dict);
  if (g) installAP(doc, dict, poster ? buildImageAppearance(doc, g, poster) : playPreview(g));
  return new RichMediaAnnotation(doc, dict);
}

/** Options for {@link Page.AddFileAttachment}. */
export interface FileAttachmentOptions extends AttachmentOptions {
  /** Annotation rectangle [x1, y1, x2, y2] in PDF user space. */
  rect: [number, number, number, number];
  /** Embedded file name. */
  name: string;
  /** File bytes to embed. */
  bytes: Uint8Array;
  /** Icon key. Default 'PushPin'. */
  icon?: 'PushPin' | 'Paperclip' | 'Graph' | 'Tag';
  /** Register the icon's file in /Names /EmbeddedFiles and catalog /AF.
   *  Default false. Supplying only a relationship adds just the /AF association. */
  addToCatalog?: boolean;
  /** Optional /Contents note text. */
  contents?: string;
  /** Optional icon color [r, g, b] in 0..1. */
  color?: [number, number, number];
}

/** Create a /FileAttachment annotation on `page` embedding `opts.bytes`. */
export function addFileAttachment(
  doc: Document, page: Page, opts: FileAttachmentOptions,
): FileAttachmentAnnotation {
  if (!(opts.bytes instanceof Uint8Array)) throw new TypeError('file attachment bytes must be a Uint8Array');
  if (typeof opts.name !== 'string' || opts.name === '') throw new RangeError('file attachment name must be a non-empty string');
  const fs = buildFilespec(opts.bytes, opts.name, opts, (o) => doc.allocObject(o));
  const fsRef = doc.allocObject(fs);
  const dict = createAnnotation(doc, page, {
    subtype: 'FileAttachment', rect: opts.rect, color: opts.color, contents: opts.contents,
  });
  dict.set('FS', fsRef);
  dict.set('Name', name(opts.icon ?? 'PushPin'));
  if (opts.addToCatalog) upsertEmbeddedFile(doc, opts.name, fsRef);
  else if (opts.relationship !== undefined) addAssociatedFile(doc, fsRef);
  return new FileAttachmentAnnotation(doc, dict);
}

/** Shared by Page.AddHighlight, AddUnderline, AddStrikeOut and AddSquiggly.
 *  The enclosing rectangle of all quads sets Rect. A box with positive
 *  width and height gets a normal appearance. */
export interface MarkupOptions {
  /** One or more dense groups of eight finite numbers in PDF page coordinates.
   *  Give (x, y) pairs for top left, top right, bottom left, bottom right. */
  quads: number[];
  /** Auto-attach a companion /Popup. */
  popup?: PopupSpec;
  /** /C color, RGB 0..1. Default yellow for highlight, black otherwise. */
  color?: [number, number, number];
  /** /Contents body text. */
  contents?: string;
  /** Opacity from 0 to 1 for the generated appearance. Highlights store
   *  0.4 by default. Overlapping fills compound even within a single mark.
   *  Strokes default to opaque with no /CA entry. An explicit value,
   *  including 0 or 1, is stored. */
  opacity?: number;
}

/** Validate `quads`: a non-empty list of finite numbers whose length is 8·n. */
function checkQuads(quads: number[]): number[] {
  if (!Array.isArray(quads) || quads.length === 0 || quads.length % 8 !== 0 ||
      !quads.every((x) => typeof x === 'number' && Number.isFinite(x)))
    throw new TypeError('quads must be a non-empty list of finite numbers, length a multiple of 8');
  return [...quads];
}

/** Default /CA for highlights when no opacity is given: translucent enough that
 *  the highlighted text stays legible through the fill. */
const HIGHLIGHT_DEFAULT_OPACITY = 0.4;

/** @internal Build a markup annotation of `subtype`, attach it to the page, set
 *  /QuadPoints + optional /CA, and install an /AP /N drawn by `draw`.
 *  A sparse array can fail after attachment (gijy). `draw` receives
 *  form-space corners and the resolved color. These paths use no text,
 *  though the shared builder also installs a Helvetica resource (lbs4). */
export function addMarkup(
  doc: Document, page: Page, subtype: string, opts: MarkupOptions,
  draw: (qs: QuadCorners[], color: [number, number, number]) => string,
): MarkupAnnotation {
  const quads = checkQuads(opts.quads);
  const defaultColor: [number, number, number] = subtype === 'Highlight' ? [1, 1, 0] : [0, 0, 0];
  const color = opts.color ?? defaultColor;
  if (opts.opacity !== undefined &&
      (typeof opts.opacity !== 'number' || !Number.isFinite(opts.opacity) || opts.opacity < 0 || opts.opacity > 1))
    throw new TypeError('opacity must be in 0..1');

  const { minX, minY, maxX, maxY } = quadsBBox(quads);
  const dict = createAnnotation(doc, page, {
    subtype,
    rect: [minX, minY, maxX, maxY],
    color,
    contents: opts.contents,
    popup: opts.popup,
  });
  // Highlights fill each quad solid, which would hide the underlying text; give
  // them a readable translucent default so they work out of the box. Stroked
  // markups (underline/strikeout/squiggly) sit beside the glyphs, so stay opaque.
  const opacity = opts.opacity ?? (subtype === 'Highlight' ? HIGHLIGHT_DEFAULT_OPACITY : 1);

  const markup = new MarkupAnnotation(doc, dict);
  markup.QuadPoints = quads;
  // Record /CA for any explicit override, and for the translucent highlight default.
  if (opts.opacity !== undefined || opacity < 1) markup.Opacity = opacity;

  const w = maxX - minX, h = maxY - minY;
  if (w > 0 && h > 0) {
    const g: WidgetGeom = { w, h, rotate: 0 };
    const qs = offsetQuads(quads, minX, minY);
    let body = '';
    if (opacity < 1) body += '/GS0 gs\n';
    body += draw(qs, color);
    const stream = buildAppearanceXObject(doc, g, 'Helvetica', AP_FONT_KEY, body);
    if (opacity < 1) {
      const gsDict: PdfDict = new Map<string, PdfObject>([
        ['Type', name('ExtGState')], ['ca', opacity], ['CA', opacity],
      ]);
      (stream.dict.get('Resources') as PdfDict).set(
        'ExtGState', new Map<string, PdfObject>([['GS0', doc.allocObject(gsDict)]]),
      );
    }
    installAP(doc, dict, stream);
  }
  return markup;
}

/** Build and attach a /Highlight markup annotation to `page`. */
export function addHighlight(doc: Document, page: Page, opts: MarkupOptions): MarkupAnnotation {
  return addMarkup(doc, page, 'Highlight', opts, drawHighlight);
}

/** Build and attach an /Underline markup annotation to `page`. */
export function addUnderline(doc: Document, page: Page, opts: MarkupOptions): MarkupAnnotation {
  return addMarkup(doc, page, 'Underline', opts, drawUnderline);
}

/** Build and attach a /StrikeOut markup annotation to `page`. */
export function addStrikeOut(doc: Document, page: Page, opts: MarkupOptions): MarkupAnnotation {
  return addMarkup(doc, page, 'StrikeOut', opts, drawStrikeOut);
}

/** Build and attach a /Squiggly markup annotation to `page`. */
export function addSquiggly(doc: Document, page: Page, opts: MarkupOptions): MarkupAnnotation {
  return addMarkup(doc, page, 'Squiggly', opts, drawSquiggly);
}

/** Validate an optional RGB color; returns a defensive copy or undefined. */
function checkOptColor(key: string, v: [number, number, number] | undefined): [number, number, number] | undefined {
  if (v === undefined) return undefined;
  const c = checkNums(key, v, 3);
  if (c.some((x) => x < 0 || x > 1)) throw new TypeError(`${key} components must be in 0..1`);
  return [c[0], c[1], c[2]];
}

/** Validate an optional border width; default 1. */
function checkOptWidth(v: number | undefined): number {
  if (v === undefined) return 1;
  if (typeof v !== 'number' || !Number.isFinite(v) || v < 0)
    throw new TypeError('width must be a non-negative finite number');
  return v;
}

/** Validate an optional /CA opacity in 0..1; undefined passes through. */
function checkOptOpacity(v: number | undefined): number | undefined {
  if (v === undefined) return undefined;
  if (typeof v !== 'number' || !Number.isFinite(v) || v < 0 || v > 1)
    throw new TypeError('opacity must be in 0..1');
  return v;
}

/** Validate a /CL callout: 4 or 6 finite numbers; returns a defensive copy. */
function checkCallout(v: number[]): number[] {
  if (!Array.isArray(v) || (v.length !== 4 && v.length !== 6) ||
      !v.every((x) => typeof x === 'number' && Number.isFinite(x)))
    throw new TypeError('callout must be 4 or 6 finite numbers');
  return [...v];
}

/** Options for Page.AddSquare / Page.AddCircle. */
export interface SquareCircleOptions extends DrawingBorderOptions {
  rect: [number, number, number, number];
  /** Auto-attach a companion /Popup. */
  popup?: PopupSpec;
  /** Border stroke color /C, RGB 0..1. Default black [0,0,0]. */
  color?: [number, number, number];
  /** Interior fill color /IC, RGB 0..1. Omitted → no fill. */
  fill?: [number, number, number];
  /** Border width /BS /W. Default 1. */
  width?: number;
  /** /Contents body text. */
  contents?: string;
  /** /CA constant opacity, 0..1. */
  opacity?: number;
}

/** @internal Shared builder for /Square and /Circle. */
function addSquareCircle(doc: Document, page: Page, subtype: 'Square' | 'Circle', opts: SquareCircleOptions): SquareCircleAnnotation {
  const color = checkOptColor('color', opts.color) ?? [0, 0, 0];
  const fill = checkOptColor('fill', opts.fill);
  const width = checkOptWidth(opts.width);
  const bs = drawingBorder(width, opts);
  const opacity = checkOptOpacity(opts.opacity);

  const dict = createAnnotation(doc, page, { subtype, rect: opts.rect, color, contents: opts.contents, popup: opts.popup });
  const annot = new SquareCircleAnnotation(doc, dict);
  dict.set('BS', bs);
  if (fill) annot.InteriorColor = fill;
  if (opacity !== undefined) annot.Opacity = opacity;
  // Record the border half-inset between /Rect and the drawn geometry.
  const half = width / 2;
  dict.set('RD', [half, half, half, half]);

  annot.RegenerateAppearance();
  return annot;
}

/** Build and attach a /Square annotation to `page`. */
export function addSquare(doc: Document, page: Page, opts: SquareCircleOptions): SquareCircleAnnotation {
  return addSquareCircle(doc, page, 'Square', opts);
}

/** Build and attach a /Circle annotation to `page`. */
export function addCircle(doc: Document, page: Page, opts: SquareCircleOptions): SquareCircleAnnotation {
  return addSquareCircle(doc, page, 'Circle', opts);
}

/** Options for Page.AddCaret. */
export interface CaretOptions {
  rect: [number, number, number, number];
  /** /Sy symbol drawn beside the caret. Default 'none'. */
  symbol?: 'none' | 'paragraph';
  /** /C colour, RGB 0..1. Default black [0,0,0]. */
  color?: [number, number, number];
  /** /Contents body text. */
  contents?: string;
  /** /T author label. */
  author?: string;
  /** /CA constant opacity, 0..1. */
  opacity?: number;
  /** Auto-attach a companion /Popup. */
  popup?: PopupSpec;
}

/** Build and attach a /Caret text-insertion annotation to `page`: a filled wedge
 *  marking where text should be inserted, with an optional paragraph sign.
 *  /RD is never written — our caret fills its /Rect, so the difference it would
 *  record is always zero, which is what an absent /RD already means. */
export function addCaret(doc: Document, page: Page, opts: CaretOptions): CaretAnnotation {
  const color = checkOptColor('color', opts.color) ?? [0, 0, 0];
  const opacity = checkOptOpacity(opts.opacity);
  const symbol = opts.symbol ?? 'none';
  if (symbol !== 'none' && symbol !== 'paragraph')
    throw new TypeError("symbol must be 'none' or 'paragraph'");
  if (opts.author !== undefined && typeof opts.author !== 'string')
    throw new TypeError('author must be a string');

  const dict = createAnnotation(doc, page, {
    subtype: 'Caret', rect: opts.rect, color, contents: opts.contents, popup: opts.popup,
  });
  const annot = new CaretAnnotation(doc, dict);
  annot.Symbol = symbol;
  if (opts.author !== undefined) annot.Author = opts.author;
  if (opacity !== undefined) annot.Opacity = opacity;

  const g = widgetGeom(doc, dict);
  if (g) installShapeAP(doc, dict, g, caretBody(g, color, symbol), opacity ?? 1);
  return annot;
}

/** Options for Page.AddLine. */
export interface LineOptions extends DrawingBorderOptions {
  /** Endpoints [x1,y1,x2,y2] in user space (sets /L). */
  line: [number, number, number, number];
  /** Signed offset of the shaft from the endpoints, in points (/LL). */
  leaderLineLength?: number;
  /** Rectilinear calibration metadata. */
  measure?: RectilinearMeasure;
  /** Auto-attach a companion /Popup. */
  popup?: PopupSpec;
  /** Stroke color /C, RGB 0..1. Default black [0,0,0]. */
  color?: [number, number, number];
  /** Line width /BS /W. Default 1. */
  width?: number;
  /** Start ending /LE[0]. Default 'None'. */
  startEnding?: LineEnding;
  /** End ending /LE[1]. Default 'None'. */
  endEnding?: LineEnding;
  /** /Contents body text. */
  contents?: string;
  /** /CA constant opacity, 0..1. */
  opacity?: number;
}

/** Build and attach a /Line annotation to `page`. /Rect is derived from the
 *  endpoint bounding box padded for the line width and any endings. */
export function addLine(doc: Document, page: Page, opts: LineOptions): LineAnnotation {
  const line = checkNums('line', opts.line, 4);
  const color = checkOptColor('color', opts.color) ?? [0, 0, 0];
  const width = checkOptWidth(opts.width);
  const bs = drawingBorder(width, opts);
  const opacity = checkOptOpacity(opts.opacity);
  const start = opts.startEnding ?? 'None';
  const end = opts.endEnding ?? 'None';
  if (!LINE_ENDINGS.has(start) || !LINE_ENDINGS.has(end))
    throw new TypeError('startEnding/endEnding must be a supported ending name');

  const ll = opts.leaderLineLength === undefined ? 0 : opts.leaderLineLength;
  if (!Number.isFinite(ll)) throw new TypeError('leaderLineLength must be finite');
  const hasEndings = start !== 'None' || end !== 'None';
  const rect = lineRect(line, width, hasEndings, ll);

  const dict = createAnnotation(doc, page, {
    subtype: 'Line', rect, color,
    contents: opts.contents, popup: opts.popup, measure: opts.measure,
  });
  const annot = new LineAnnotation(doc, dict);
  dict.set('L', line);
  writeLeaderLength(doc, dict, ll);
  dict.set('BS', bs);
  if (hasEndings) dict.set('LE', [name(start), name(end)]);
  if (opacity !== undefined) annot.Opacity = opacity;

  annot.RegenerateAppearance();
  return annot;
}

/** Options for Page.AddPolygon. */
export interface PolygonOptions extends DrawingBorderOptions {
  /** Flat vertex list [x1,y1,x2,y2,…] (≥2 points); sets /Vertices. */
  vertices: number[];
  /** Rectilinear calibration metadata. */
  measure?: RectilinearMeasure;
  /** Auto-attach a companion /Popup. */
  popup?: PopupSpec;
  /** Border stroke color /C, RGB 0..1. Default black [0,0,0]. */
  color?: [number, number, number];
  /** Interior fill color /IC, RGB 0..1. Omitted → no fill. */
  fill?: [number, number, number];
  /** Border width /BS /W. Default 1. */
  width?: number;
  /** /Contents body text. */
  contents?: string;
  /** /CA constant opacity, 0..1. */
  opacity?: number;
}

/** Build and attach a closed /Polygon annotation to `page`. /Rect is the vertex
 *  bounding box padded for the border width. */
export function addPolygon(doc: Document, page: Page, opts: PolygonOptions): PolyAnnotation {
  const vertices = checkVertices('vertices', opts.vertices);
  const color = checkOptColor('color', opts.color) ?? [0, 0, 0];
  const fill = checkOptColor('fill', opts.fill);
  const width = checkOptWidth(opts.width);
  const bs = drawingBorder(width, opts);
  const opacity = checkOptOpacity(opts.opacity);
  const rect = paddedRect(vertices, Math.max(width, 1));

  const dict = createAnnotation(doc, page, {
    subtype: 'Polygon', rect, color, contents: opts.contents, popup: opts.popup, measure: opts.measure,
  });
  const annot = new PolyAnnotation(doc, dict);
  annot.Vertices = vertices;
  dict.set('BS', bs);
  if (fill) annot.InteriorColor = fill;
  if (opacity !== undefined) annot.Opacity = opacity;

  annot.RegenerateAppearance();
  return annot;
}

/** Options for Page.AddPolyline. */
export interface PolylineOptions extends DrawingBorderOptions {
  /** Flat vertex list [x1,y1,x2,y2,…] (≥2 points); sets /Vertices. */
  vertices: number[];
  /** Rectilinear calibration metadata. */
  measure?: RectilinearMeasure;
  /** Auto-attach a companion /Popup. */
  popup?: PopupSpec;
  /** Stroke color /C, RGB 0..1. Default black [0,0,0]. */
  color?: [number, number, number];
  /** Line width /BS /W. Default 1. */
  width?: number;
  /** Start ending /LE[0]. Default 'None'. */
  startEnding?: LineEnding;
  /** End ending /LE[1]. Default 'None'. */
  endEnding?: LineEnding;
  /** /Contents body text. */
  contents?: string;
  /** /CA constant opacity, 0..1. */
  opacity?: number;
}

/** Build and attach an open /PolyLine annotation to `page`, with optional end
 *  arrowheads. /Rect is the vertex bounding box padded for width and endings. */
export function addPolyline(doc: Document, page: Page, opts: PolylineOptions): PolyAnnotation {
  const vertices = checkVertices('vertices', opts.vertices);
  const color = checkOptColor('color', opts.color) ?? [0, 0, 0];
  const width = checkOptWidth(opts.width);
  const bs = drawingBorder(width, opts);
  const opacity = checkOptOpacity(opts.opacity);
  const start = opts.startEnding ?? 'None';
  const end = opts.endEnding ?? 'None';
  if (!LINE_ENDINGS.has(start) || !LINE_ENDINGS.has(end))
    throw new TypeError('startEnding/endEnding must be a supported ending name');

  const hasEndings = start !== 'None' || end !== 'None';
  const endingSize = Math.max(8, width * 3);
  const rect = paddedRect(vertices, hasEndings ? endingSize : Math.max(width, 1));

  const dict = createAnnotation(doc, page, {
    subtype: 'PolyLine', rect, color, contents: opts.contents, popup: opts.popup, measure: opts.measure,
  });
  const annot = new PolyAnnotation(doc, dict);
  annot.Vertices = vertices;
  dict.set('BS', bs);
  if (hasEndings) annot.LineEndings = [start, end];
  if (opacity !== undefined) annot.Opacity = opacity;

  annot.RegenerateAppearance();
  return annot;
}

/** Options for Page.AddInk. */
export interface InkOptions extends DrawingBorderOptions {
  /** Strokes, each a flat point list [x1,y1,x2,y2,…] (≥2 points); sets /InkList. */
  paths: number[][];
  /** Auto-attach a companion /Popup. */
  popup?: PopupSpec;
  /** Stroke color /C, RGB 0..1. Default black [0,0,0]. */
  color?: [number, number, number];
  /** Line width /BS /W. Default 1. */
  width?: number;
  /** /Contents body text. */
  contents?: string;
  /** /CA constant opacity, 0..1. */
  opacity?: number;
}

/** Build and attach an /Ink annotation to `page`: one or more freehand strokes
 *  (drawn as straight polylines through the points). /Rect is the bounding box
 *  over all points, padded for the line width. */
export function addInk(doc: Document, page: Page, opts: InkOptions): InkAnnotation {
  if (!Array.isArray(opts.paths) || opts.paths.length === 0)
    throw new TypeError('paths must be a non-empty array of strokes');
  const paths = opts.paths.map((s) => checkVertices('ink stroke', s));
  const color = checkOptColor('color', opts.color) ?? [0, 0, 0];
  const width = checkOptWidth(opts.width);
  const bs = drawingBorder(width, opts);
  const opacity = checkOptOpacity(opts.opacity);
  const rect = paddedRect(paths.flat(), Math.max(width, 1));

  const dict = createAnnotation(doc, page, {
    subtype: 'Ink', rect, color, contents: opts.contents, popup: opts.popup,
  });
  const annot = new InkAnnotation(doc, dict);
  annot.InkList = paths;
  dict.set('BS', bs);
  if (opacity !== undefined) annot.Opacity = opacity;

  annot.RegenerateAppearance();
  return annot;
}

/** Options for Page.AddFreeText. */
export interface FreeTextOptions {
  /** A Latin Standard-14 font or an embedded font from the same document. */
  font?: AuthoringFont;
  /** Inner text box in page coordinates. Supply its corners inside rect.
   *  ResizePages maps the box along with the annotation. */
  innerRect?: FreeTextRect;
  borderEffect?: 'none' | 'cloudy';
  /** Cloud intensity in 0..2. */
  borderEffectIntensity?: number;
  /** Text box in page space. A callout expands the stored Rect to include
   *  its leader. InnerRect retains the box unless innerRect overrides it. */
  rect: [number, number, number, number];
  /** Displayed text (required, non-empty). */
  contents: string;
  /** /DA font size. Default 12. */
  fontSize?: number;
  /** /DA text fill color, RGB 0..1. Default black [0,0,0]. */
  textColor?: [number, number, number];
  /** /Q alignment. Default 'left'. */
  align?: 'left' | 'center' | 'right';
  /** Border /C color, RGB 0..1. Default black [0,0,0]. */
  color?: [number, number, number];
  /** Box interior /IC fill, RGB 0..1. Omitted → no fill. */
  fill?: [number, number, number];
  /** Border /BS /W width. Default 1. */
  width?: number;
  /** /CL leader in page space. Supply the tip, optional elbow and attachment
   *  point as four or six finite numbers. */
  callout?: number[];
  /** /LE ending at the callout tip. Default 'OpenArrow' when a callout is set. */
  calloutEnding?: LineEnding;
  /** /CA constant opacity, 0..1. */
  opacity?: number;
  /** Auto-attach a companion /Popup. */
  popup?: PopupSpec;
}

/** Build and attach a /FreeText annotation to `page`: text drawn on the page,
 *  optionally with a /CL callout leader (arrowhead at its first point). /Rect is
 *  the text box, or its padded union with the callout points when a callout is
 *  set (the text-box padding recorded in /RD). */
export function addFreeText(doc: Document, page: Page, opts: FreeTextOptions): FreeTextAnnotation {
  if (typeof opts.contents !== 'string' || opts.contents.length === 0)
    throw new TypeError('contents must be a non-empty string');
  const rect = checkNums('rect', opts.rect, 4);
  const fontSize = opts.fontSize ?? 12;
  if (typeof fontSize !== 'number' || !Number.isFinite(fontSize) || fontSize <= 0)
    throw new TypeError('fontSize must be a positive finite number');
  const textColor = checkOptColor('textColor', opts.textColor) ?? [0, 0, 0];
  const color = checkOptColor('color', opts.color) ?? [0, 0, 0];
  const fill = checkOptColor('fill', opts.fill);
  const width = checkOptWidth(opts.width);
  const opacity = checkOptOpacity(opts.opacity);
  const align = opts.align ?? 'left';
  if (align !== 'left' && align !== 'center' && align !== 'right')
    throw new TypeError("align must be 'left', 'center', or 'right'");
  const callout = opts.callout !== undefined ? checkCallout(opts.callout) : undefined;
  const calloutEnding = callout ? (opts.calloutEnding ?? 'OpenArrow') : opts.calloutEnding;
  if (calloutEnding !== undefined && !LINE_ENDINGS.has(calloutEnding))
    throw new TypeError('calloutEnding must be a supported ending name');

  // Text box in page space (normalized min/max).
  const bx0 = Math.min(rect[0], rect[2]), by0 = Math.min(rect[1], rect[3]);
  const bx1 = Math.max(rect[0], rect[2]), by1 = Math.max(rect[1], rect[3]);

  // /Rect = text box, or its union with the callout points (padded) when set.
  let annotRect: [number, number, number, number] = [bx0, by0, bx1, by1];
  if (callout) {
    const endingSize = Math.max(8, width * 3);
    const margin = Math.max(width, endingSize);
    let mnX = bx0, mnY = by0, mxX = bx1, mxY = by1;
    for (let i = 0; i < callout.length; i += 2) {
      mnX = Math.min(mnX, callout[i] - margin); mxX = Math.max(mxX, callout[i] + margin);
      mnY = Math.min(mnY, callout[i + 1] - margin); mxY = Math.max(mxY, callout[i + 1] + margin);
    }
    annotRect = [mnX, mnY, mxX, mxY];
  }

  const inner = opts.innerRect ?? (callout ? [bx0, by0, bx1, by1] as FreeTextRect : undefined);
  const rd = inner && rectDifferences(annotRect, inner);
  if (opts.font !== undefined) checkFreeTextFont(doc, opts.font);
  if (opts.borderEffect !== undefined) checkEffect(opts.borderEffect);
  if (opts.borderEffectIntensity !== undefined) checkIntensity(opts.borderEffectIntensity);

  const dict = createAnnotation(doc, page, {
    subtype: 'FreeText', rect: annotRect, color, contents: opts.contents, popup: opts.popup,
  });
  const annot = new FreeTextAnnotation(doc, dict);
  // A FreeText /BS, /RD or /BE requires PDF 1.6 (ISO 32000-1, table 174).
  requireAnnotationVersion(doc, '1.6');
  const key = registerFreeTextFont(doc, dict, opts.font);
  dict.set('DA', buildDA(key, fontSize, textColor));
  writeAlignment(dict, align);
  setBorderWidth(doc, dict, width);
  if (fill) dict.set('IC', fill);
  if (opacity !== undefined) dict.set('CA', opacity);
  if (rd) dict.set('RD', rd);
  if (opts.borderEffect === 'cloudy' || opts.borderEffectIntensity !== undefined) {
    const be: PdfDict = new Map([['S', name(opts.borderEffect === 'cloudy' ? 'C' : 'S')]]);
    if (opts.borderEffectIntensity !== undefined) be.set('I', opts.borderEffectIntensity);
    dict.set('BE', be);
  }
  if (callout) {
    dict.set('CL', callout);
    dict.set('LE', name(calloutEnding!));
    dict.set('IT', name('FreeTextCallout'));
  }
  annot.RegenerateAppearance();
  return annot;
}

/** Supply exactly one of `quads` or `rect` to Page.AddRedact. The mark
 *  leaves content intact until ApplyRedactions edits the bounding rectangle
 *  of each quad. Use `color` for the outline and `fill` for the applied box. */
export interface RedactAnnotationOptions {
  /** /QuadPoints requires 8·n finite numbers without missing array slots. */
  quads?: number[];
  /** Single-region convenience, expanded to one quad. */
  rect?: [number, number, number, number];
  /** /C colour of the pending-mark outline, RGB 0..1. Default red [1,0,0]. */
  color?: [number, number, number];
  /** /IC colour painted over the region on apply, RGB 0..1. Default black. */
  fill?: [number, number, number];
  /** /OverlayText drawn over the filled region on apply. */
  overlayText?: string;
  /** /Repeat — tile the overlay text to fill the region. Default false. */
  repeat?: boolean;
  /** /Q overlay-text justification. Default 'left'. */
  align?: 'left' | 'center' | 'right';
  /** /DA overlay-text font size. Default 12. */
  fontSize?: number;
  /** /DA overlay-text colour, RGB 0..1. Default white [1,1,1]. */
  textColor?: [number, number, number];
  /** /Contents body text. */
  contents?: string;
  /** /T author label. */
  author?: string;
  /** Opacity of the pending outline, 0..1. The applied fill stays opaque. */
  opacity?: number;
  /** Auto-attach a companion /Popup. */
  popup?: PopupSpec;
}

/** @internal One /QuadPoints quad covering `r`, in the TL, TR, BL, BR order
 *  PDF 32000-1 §12.5.6.10 specifies. Shared with markRedactText, which turns
 *  each search hit's line box into a quad. */
export function rectToQuad(r: [number, number, number, number]): number[] {
  const x0 = Math.min(r[0], r[2]), y0 = Math.min(r[1], r[3]);
  const x1 = Math.max(r[0], r[2]), y1 = Math.max(r[1], r[3]);
  return [x0, y1, x1, y1, x0, y0, x1, y0];
}

/** Build and attach a /Redact annotation to `page`. This *marks* the region and
 *  removes nothing; `Page.ApplyRedactions` is what destroys the content. The
 *  installed /AP outlines each quad rather than filling it, so an unapplied mark
 *  never renders like a finished redaction. */
export function addRedact(doc: Document, page: Page, opts: RedactAnnotationOptions): RedactAnnotation {
  const hasQuads = opts.quads !== undefined, hasRect = opts.rect !== undefined;
  if (hasQuads === hasRect)
    throw new TypeError('AddRedact requires exactly one of quads or rect');
  const quads = hasQuads
    ? checkQuads(opts.quads as number[])
    : rectToQuad(checkNums('rect', opts.rect as number[], 4) as [number, number, number, number]);

  const color = checkOptColor('color', opts.color) ?? [1, 0, 0];
  const fill = checkOptColor('fill', opts.fill) ?? [0, 0, 0];
  const textColor = checkOptColor('textColor', opts.textColor) ?? [1, 1, 1];
  const opacity = checkOptOpacity(opts.opacity);
  const fontSize = opts.fontSize ?? 12;
  if (typeof fontSize !== 'number' || !Number.isFinite(fontSize) || fontSize <= 0)
    throw new TypeError('fontSize must be a positive finite number');
  const align = opts.align ?? 'left';
  if (align !== 'left' && align !== 'center' && align !== 'right')
    throw new TypeError("align must be 'left', 'center', or 'right'");
  if (opts.overlayText !== undefined && typeof opts.overlayText !== 'string')
    throw new TypeError('overlayText must be a string');
  if (opts.repeat !== undefined && typeof opts.repeat !== 'boolean')
    throw new TypeError('repeat must be a boolean');
  if (opts.author !== undefined && typeof opts.author !== 'string')
    throw new TypeError('author must be a string');

  const { minX, minY, maxX, maxY } = quadsBBox(quads);
  const dict = createAnnotation(doc, page, {
    subtype: 'Redact',
    rect: [minX, minY, maxX, maxY],
    color,
    contents: opts.contents,
    popup: opts.popup,
  });
  const annot = new RedactAnnotation(doc, dict);
  annot.QuadPoints = quads;
  annot.InteriorColor = fill;
  annot.Alignment = align;
  dict.set('DA', buildDA('Helv', fontSize, textColor));
  if (opts.overlayText !== undefined) annot.OverlayText = opts.overlayText;
  if (opts.repeat) annot.Repeat = true;
  if (opts.author !== undefined) annot.Author = opts.author;
  if (opacity !== undefined) annot.Opacity = opacity;

  const w = maxX - minX, h = maxY - minY;
  if (w > 0 && h > 0) {
    const g: WidgetGeom = { w, h, rotate: 0 };
    installShapeAP(doc, dict, g, redactMarkBody(offsetQuads(quads, minX, minY), color), opacity ?? 1);
  }
  return annot;
}

/** Options for Page.AddPopup. */
export interface PopupOptions extends PopupSpec {
  /** Handle or dictionary of an indirect markup annotation on this
   *  page. Use the markup itself as parent even if it has a popup. */
  parent: Annotation | PdfDict;
}

/** Default popup rect: a ~200×100 box beside the parent's /Rect (right, top). */
function defaultPopupRect(doc: Document, parentDict: PdfDict): [number, number, number, number] {
  const pr = numArray(doc, parentDict.get('Rect'), 4) ?? [0, 0, 0, 0];
  const x1 = Math.max(pr[0], pr[2]), yTop = Math.max(pr[1], pr[3]);
  return [x1, yTop - 100, x1 + 200, yTop];
}

/** Find the /Annots ref that resolves to `dict` on `page`. */
function annotationRefOnPage(doc: Document, page: Page, dict: PdfDict): PdfRef | undefined {
  const arr = doc.resolve(page.Dict.get('Annots'));
  if (!isArray(arr)) return undefined;
  return arr.find((e): e is PdfRef => isRef(e) && doc.resolve(e) === dict);
}

interface AttachedAnnotation {
  page: Page;
  annots: PdfObject[];
  index: number;
}

/** /P is optional. Use current page membership for older PDFs and stale handles. */
function requireAttachedAnnotation(doc: Document, dict: PdfDict): AttachedAnnotation {
  if (!isAnnotationDict(doc, dict)) throw new UnsupportedFeatureError('invalid annotation dictionary');
  let found: AttachedAnnotation | undefined;
  for (const page of doc.Pages) {
    const annots = doc.resolve(page.Dict.get('Annots'));
    if (!isArray(annots)) continue;
    const index = annotationIndex(doc, annots, dict);
    if (index < 0) continue;
    if (found !== undefined) throw new UnsupportedFeatureError('annotation is shared by multiple pages');
    found = { page, annots, index };
  }
  if (found === undefined) throw new UnsupportedFeatureError('expected an annotation attached to a page');
  return found;
}

function annotationIndex(doc: Document, annots: PdfObject[], dict: PdfDict): number {
  return annots.findIndex((entry) => doc.resolve(entry) === dict);
}

/** Older page copies contain inline entries. Promote a parent in its slot so
 *  the reply and the page continue to refer to the same annotation. */
function makeIndirectAnnotation(doc: Document, annots: PdfObject[], index: number, dict: PdfDict): PdfRef {
  const entry = annots[index];
  if (isRef(entry)) return entry;
  const ref = doc.allocObject(dict);
  annots[index] = ref;
  return ref;
}

function requireGroupPrimary(doc: Document, parent: PdfDict): void {
  if (doc.resolve(parent.get('IRT')) !== null) {
    throw new UnsupportedFeatureError('Group requires a primary annotation without a reply parent');
  }
}

function hasGroupMembers(doc: Document, annots: PdfObject[], parent: PdfDict): boolean {
  return annots.some((entry) => {
    const dict = doc.resolve(entry);
    if (!isDict(dict) || doc.resolve(dict.get('IRT')) !== parent) return false;
    const type = doc.resolve(dict.get('RT'));
    return isName(type) && type.name === 'Group';
  });
}

/** @internal Build a /Popup dict, attach it to the page, link it to its parent
 *  (/Parent → parentRef, parent /Popup → new popup). Validates rect first. */
function createPopup(
  doc: Document, page: Page, parentRef: PdfRef, spec: PopupSpec, parentDict: PdfDict,
): PopupAnnotation {
  const rect = spec.rect !== undefined ? checkNums('popup rect', spec.rect, 4) : defaultPopupRect(doc, parentDict);
  const dict: PdfDict = new Map<string, PdfObject>();
  dict.set('Type', name('Annot'));
  dict.set('Subtype', name('Popup'));
  dict.set('Rect', rect);
  dict.set('Parent', parentRef);
  if (spec.open) dict.set('Open', true);
  const r = doc.allocObject(dict);
  ownAnnots(doc, page).push(r);
  parentDict.set('Popup', r);
  return new PopupAnnotation(doc, dict);
}

/** Build and attach a /Popup annotation bound to `opts.parent`. */
export function addPopup(doc: Document, page: Page, opts: PopupOptions): PopupAnnotation {
  const parentDict = opts.parent instanceof Annotation ? opts.parent.Dict : opts.parent;
  if (!isDict(parentDict)) throw new TypeError('parent must be an annotation dict');
  const parentRef = annotationRefOnPage(doc, page, parentDict);
  if (parentRef === undefined) {
    throw new UnsupportedFeatureError('popup parent must be an indirect annotation on this page');
  }
  return createPopup(doc, page, parentRef, { rect: opts.rect, open: opts.open }, parentDict);
}

/** Options for Page.AddLink. */
export interface LinkOptions {
  /** Clickable corners [left, bottom, right, top] in PDF page coordinates. */
  rect: [number, number, number, number];
  /** Any supported viewer action. Use a one-based page for a local GoTo
   *  (default view Fit) or a non-empty string for a URI. Supply only finite
   *  numbers for numeric view operands. */
  action: PdfAction;
  /** /Border width in points; default 0 (invisible). */
  border?: number;
  /** Feedback on activation. Defaults to 'invert'. */
  highlight?: LinkHighlightMode;
}

/** Build and attach a /Link annotation to `page`; returns its LinkAnnotation
 *  handle. Validates the action/border and (for GoTo) resolves the target page
 *  ref before mutating the page. */
export function addLink(
  doc: Document, page: Page, opts: LinkOptions,
  /** @internal The element a GoTo's /SD names (`encodeAction`'s, mba3). */
  structTarget?: StructElement,
): LinkAnnotation {
  const action = opts.action;
  const border = opts.border ?? 0;
  const highlight = opts.highlight === undefined ? 'I' : linkHighlightCode(opts.highlight);
  if (typeof border !== 'number' || !Number.isFinite(border) || border < 0)
    throw new TypeError('border must be a non-negative finite number');

  // Validates before anything is allocated, exactly as the inline copy did.
  const aDict = encodeAction(doc, action, structTarget);

  const dict = createAnnotation(doc, page, { subtype: 'Link', rect: opts.rect });
  dict.set('A', aDict);
  recordActionVersion(doc, aDict);
  dict.set('Border', [0, 0, border]);
  if (highlight !== 'I') dict.set('H', name(highlight));
  return new LinkAnnotation(doc, dict);
}
