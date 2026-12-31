import type { Document } from './document.js';
import { PdfDict, PdfObject, isArray, isDict, isName, isStream, isString, name } from './types.js';
import { decodePdfByteString, decodePdfText, encodePdfByteString, encodePdfText } from './metadata.js';
import { encodeDest, resolvePageDest, type OutlineView } from './outline.js';
import { decodeStream } from './filters.js';
import type { StructElement } from './struct.js';
import { rethrowLimit } from './errors.js';
import {
  encodeEmbeddedAction, readEmbeddedAction, encodeRemoteAction, readRemoteAction,
  type GoToEmbeddedAction, type GoToRemoteAction, type LaunchAction,
} from './embeddedgoto.js';
export type { GoToRemoteAction, LaunchAction } from './embeddedgoto.js';
import { encodeHide, encodeLayerAction, readHide, readLayerAction, type HideAction, type SetOCGStateAction } from './visibilityactions.js';
export type { HideAction, SetOCGStateAction } from './visibilityactions.js';

/** A GoTo action: jump to a page in this document. */
export type GoToAction = { type: 'goto'; page: number; view?: OutlineView };
/** A URI action: open an external URL. */
export type UriAction = { type: 'uri'; uri: string };
/** A SubmitForm action: send the form's field values to `url`. */
export type SubmitAction = {
  type: 'submit';
  url: string;
  /** Fully-qualified field names. Omit to submit every field. */
  fields?: string[];
  /** Treat `fields` as an exclusion list (/Flags IncludeExclude). */
  exclude?: boolean;
  /** Wire format. Default 'fdf'. */
  format?: 'fdf' | 'html' | 'xfdf' | 'pdf';
};
/** A ResetForm action: clear the named fields, or every field. */
export type ResetAction = { type: 'reset'; fields?: string[]; exclude?: boolean };
/** A JavaScript action. */
export type JavaScriptAction = { type: 'javascript'; script: string };
/** A viewer command such as `{ type: 'named', name: 'NextPage' }`.
 *  Supply a nonempty byte name (U+0001 through U+00FF). Viewer-specific
 *  commands are preserved. Use a go-to action for a destination. */
export type NamedAction = { type: 'named'; name: string };

/** Structured action data for links, bookmarks, buttons and field triggers.
 *  Reading an action describes the viewer operation without executing it. */
export type PdfAction =
  GoToAction | GoToEmbeddedAction | GoToRemoteAction | LaunchAction | UriAction | SubmitAction | ResetAction |
  JavaScriptAction | NamedAction | HideAction | SetOCGStateAction;

/** Call after committing validated actions. An incremental save can only raise
 * the effective version via the catalog, since the original header is signed or retained. */
export function recordActionVersion(doc: Document, action?: PdfObject, triggers?: PdfDict): void {
  let minimum = 0;
  for (const raw of [action, ...(triggers?.values() ?? [])]) {
    const dict = doc.resolve(raw);
    if (!isDict(dict)) continue;
    const kind = doc.resolve(dict.get('S'));
    if (!isName(kind) || !['GoToE', 'GoToR', 'Launch'].includes(kind.name)) continue;
    if (kind.name === 'GoToE') minimum = Math.max(minimum, 1.6);
    if (dict.has('NewWindow')) minimum = Math.max(minimum, 1.2);
    const file = doc.resolve(dict.get('F'));
    if (isDict(file) && file.has('Desc')) minimum = Math.max(minimum, 1.6);
    if (isDict(file) && file.has('UF')) minimum = Math.max(minimum, 1.7);
  }
  if (minimum && Number(doc.Version) < minimum) doc.catalog().set('Version', name(String(minimum)));
}

// SubmitForm /Flags, PDF 32000-1 table 237, commented with the 1-based
// specification bit — bit N is 1 << (N - 1), and an off-by-one here silently
// selects a different behaviour rather than failing.
const SUBMIT_INCLUDE_EXCLUDE = 1 << 0; // bit 1
const SUBMIT_EXPORT_FORMAT = 1 << 2;   // bit 3  (HTML)
const SUBMIT_XFDF = 1 << 5;            // bit 6
const SUBMIT_PDF = 1 << 8;             // bit 9
// ResetForm /Flags, table 239.
const RESET_INCLUDE_EXCLUDE = 1 << 0;  // bit 1

function pdfText(s: string): PdfObject {
  return { kind: 'string', bytes: encodePdfText(s) };
}

function fieldNames(fields: unknown): PdfObject[] | undefined {
  if (fields === undefined) return undefined;
  if (!Array.isArray(fields) || !fields.every((f) => typeof f === 'string'))
    throw new TypeError('action.fields must be an array of strings');
  return fields.map((f) => pdfText(f as string));
}

/** The first structure element, in TREE ORDER, whose content lies on `page`
 *  (1-based, as `doc.pageRef` and `Page.Number` are).
 *
 *  Tree order rather than content order because it is deterministic and
 *  independent of how the page was drawn — two documents with the same
 *  structure produce the same destination. `StructElement.Page` walks `/Pg` up
 *  the ancestor chain, so an element inheriting its page from a parent is
 *  found. Returns `undefined` for an untagged document, which is what keeps
 *  every existing fixture byte-identical. */
function firstElementOnPage(doc: Document, page: number): StructElement | undefined {
  const root = doc.GetStructTree();
  if (!root) return undefined;
  const walk = (els: StructElement[], depth: number): StructElement | undefined => {
    if (depth > 64) return undefined;
    for (const el of els) {
      if (el.Page?.Number === page) return el;
      const found = walk(el.Children, depth + 1);
      if (found !== undefined) return found;
    }
    return undefined;
  };
  return walk(root.Children, 0);
}

/** Whether `el` or an element below it lies on `page`. A /Note holds no
 *  content of its own — its mark and body are children — so its own `Page`
 *  is INHERITED from the citing element, which is the wrong page for an
 *  endnote; the descendants are what say where it actually is. */
function hasContentOnPage(el: StructElement, page: number, depth: number): boolean {
  if (depth > 64) return false;
  if (el.Dict.has('Pg') && el.Page?.Number === page) return true;
  return el.Children.some((c) => hasContentOnPage(c, page, depth + 1));
}

/** Build the /A dict for `a`. Validates everything before returning, so a
 *  caller that lets this throw has allocated nothing.
 *
 *  `structTarget` (internal, mba3) names the structure element a GoTo's /SD
 *  points at, for a caller that KNOWS it — a note link targets the /Note or
 *  the citing element, not whatever element happens to come first on the
 *  page. It is honoured only when it is on the target page and has a ref;
 *  otherwise the page's first element is used, as before. */
export function encodeAction(doc: Document, a: PdfAction, structTarget?: StructElement): PdfDict {
  switch (a?.type) {
    case 'gotoRemote':
    case 'launch': return encodeRemoteAction(a);
    case 'gotoEmbedded': return encodeEmbeddedAction(doc, a);
    case 'named':
      if (typeof a.name !== 'string' || !a.name.length || /[^\x01-\xff]/u.test(a.name))
        throw new TypeError('action.name must be a non-empty PDF byte name without NUL');
      return new Map<string, PdfObject>([['S', name('Named')], ['N', name(a.name)]]);
    case 'hide': return encodeHide(doc, a);
    case 'setOCGState': return encodeLayerAction(doc, a);
    case 'goto': {
      const p = a.page;
      if (!Number.isInteger(p) || p < 1 || p > doc.Pages.length)
        throw new RangeError(`action page ${String(p)} out of range 1..${doc.Pages.length}`);
      const dict = new Map<string, PdfObject>([
        ['S', name('GoTo')], ['D', encodeDest(doc.pageRef(p), a.view)],
      ]);
      // ISO 14289-2 8.8-2: a GoTo action satisfies the rule only through /SD.
      // PDAction.containsStructureDestination falls through to FALSE for a /D
      // that is a direct ARRAY, even when that array IS a structure
      // destination -- so /SD is the only route, and it sits BESIDE /D rather
      // than replacing it, which costs no compatibility: a PDF 1.7 viewer
      // reads /D and navigates exactly as before.
      //
      // Written only when the document is tagged AND an element resolves for
      // the target page, so an untagged document is byte-identical.
      const el = structTarget?.Ref !== undefined && hasContentOnPage(structTarget, p, 0)
        ? structTarget : firstElementOnPage(doc, p);
      if (el?.Ref !== undefined) dict.set('SD', encodeDest(el.Ref, a.view));
      return dict;
    }
    case 'uri': {
      if (typeof a.uri !== 'string' || a.uri.length === 0)
        throw new TypeError('action.uri must be a non-empty string');
      const uri: PdfObject = { kind: 'string', bytes: encodePdfByteString(a.uri) };
      return new Map<string, PdfObject>([['S', name('URI')], ['URI', uri]]);
    }
    case 'submit': {
      if (typeof a.url !== 'string' || a.url.length === 0)
        throw new TypeError('action.url must be a non-empty string');
      const names = fieldNames(a.fields);
      let flags = 0;
      if (a.exclude) flags |= SUBMIT_INCLUDE_EXCLUDE;
      switch (a.format ?? 'fdf') {
        case 'fdf': break;
        case 'html': flags |= SUBMIT_EXPORT_FORMAT; break;
        case 'xfdf': flags |= SUBMIT_XFDF; break;
        case 'pdf': flags |= SUBMIT_PDF; break;
        default: throw new TypeError("action.format must be 'fdf', 'html', 'xfdf' or 'pdf'");
      }
      // A URL needs the /FS /URL file-specification form, not a bare string.
      const url: PdfObject = { kind: 'string', bytes: encodePdfByteString(a.url) };
      const fs: PdfDict = new Map<string, PdfObject>([['FS', name('URL')], ['F', url]]);
      const d: PdfDict = new Map<string, PdfObject>([['S', name('SubmitForm')], ['F', fs]]);
      if (names) d.set('Fields', names);
      if (flags !== 0) d.set('Flags', flags);
      return d;
    }
    case 'reset': {
      const names = fieldNames(a.fields);
      const d: PdfDict = new Map<string, PdfObject>([['S', name('ResetForm')]]);
      if (names) d.set('Fields', names);
      if (a.exclude) d.set('Flags', RESET_INCLUDE_EXCLUDE);
      return d;
    }
    case 'javascript': {
      if (typeof a.script !== 'string' || a.script.length === 0)
        throw new TypeError('action.script must be a non-empty string');
      return new Map<string, PdfObject>([['S', name('JavaScript')], ['JS', pdfText(a.script)]]);
    }
    default:
      throw new TypeError('unsupported action.type');
  }
}

function strings(doc: Document, o: PdfObject | undefined): string[] | undefined {
  const a = doc.resolve(o);
  if (!isArray(a)) return undefined;
  const out: string[] = [];
  for (const e of a) { const r = doc.resolve(e); if (isString(r)) out.push(decodePdfText(r.bytes)); }
  return out;
}

/** The URL from a SubmitForm /F: a /FS /URL filespec, or a bare string, which
 *  some producers write. */
function urlOf(doc: Document, o: PdfObject | undefined): string | undefined {
  const f = doc.resolve(o);
  if (isString(f)) return decodePdfByteString(f.bytes);
  if (isDict(f)) {
    const inner = doc.resolve((f as PdfDict).get('F'));
    if (isString(inner)) return decodePdfByteString(inner.bytes);
  }
  return undefined;
}

/** Parse the annotation's /A. A local GoTo uses the shared destination
 *  reader and resolves named targets. With /Dest alone, use parseDest
 *  directly. This function returns undefined when /A is absent. */
export function parseAction(doc: Document, annot: PdfDict): PdfAction | undefined {
  const a = doc.resolve(annot.get('A'));
  if (!isDict(a)) return undefined;
  return parseActionDict(doc, a as PdfDict, annot);
}

/** Parse an action dict that is not an annotation's /A — a field's /AA /F, say.
 *  A GoTo destination then has nowhere to fall back to but the action's own /D,
 *  which the one-key host expresses for the shared destination reader. */
export function parseStandaloneAction(
  doc: Document, value: PdfObject | undefined,
): PdfAction | undefined {
  const a = doc.resolve(value);
  if (!isDict(a)) return undefined;
  return parseActionDict(doc, a as PdfDict, new Map([['A', a]]));
}

/** The body shared by both: `host` is where a GoTo destination may live besides
 *  the action's own /D. */
function parseActionDict(
  doc: Document, a: PdfDict, annot: PdfDict,
): PdfAction | undefined {
  const s = doc.resolve((a as PdfDict).get('S'));
  if (!isName(s)) return undefined;
  switch (s.name) {
    case 'GoToR':
    case 'Launch': return readRemoteAction(doc, a, s.name);
    case 'GoToE': return readEmbeddedAction(doc, a);
    case 'Named': {
      const command = doc.resolve(a.get('N'));
      return isName(command) && command.name.length > 0 ? { type: 'named', name: command.name } : undefined;
    }
    case 'Hide': return readHide(doc, a);
    case 'SetOCGState': return readLayerAction(doc, a);
    case 'URI': {
      const u = doc.resolve((a as PdfDict).get('URI'));
      return isString(u) ? { type: 'uri', uri: decodePdfByteString(u.bytes) } : undefined;
    }
    case 'GoTo': {
      // Resolved here, unlike an outline or link read: the modelled GoTo action
      // carries a page number and has nowhere to put a name, so a dangling name
      // is an unmodelled action rather than a target with no page.
      const pageOf = (o: PdfObject) => doc.pageNumberOf(o);
      const d = resolvePageDest(doc, annot, pageOf);
      return d ? { type: 'goto', page: d.page, view: d.view } : undefined;
    }
    case 'SubmitForm': {
      const url = urlOf(doc, (a as PdfDict).get('F'));
      if (url === undefined) return undefined;
      const flagsRaw = doc.resolve((a as PdfDict).get('Flags'));
      const flags = typeof flagsRaw === 'number' ? flagsRaw : 0;
      const out: SubmitAction = { type: 'submit', url };
      const names = strings(doc, (a as PdfDict).get('Fields'));
      if (names) out.fields = names;
      if (flags & SUBMIT_INCLUDE_EXCLUDE) out.exclude = true;
      if (flags & SUBMIT_PDF) out.format = 'pdf';
      else if (flags & SUBMIT_XFDF) out.format = 'xfdf';
      else if (flags & SUBMIT_EXPORT_FORMAT) out.format = 'html';
      else out.format = 'fdf';
      return out;
    }
    case 'ResetForm': {
      const out: ResetAction = { type: 'reset' };
      const names = strings(doc, (a as PdfDict).get('Fields'));
      if (names) out.fields = names;
      const flagsRaw = doc.resolve((a as PdfDict).get('Flags'));
      if (typeof flagsRaw === 'number' && (flagsRaw & RESET_INCLUDE_EXCLUDE)) out.exclude = true;
      return out;
    }
    case 'JavaScript': {
      const js = doc.resolve((a as PdfDict).get('JS'));
      if (isString(js)) return { type: 'javascript', script: decodePdfText(js.bytes) };
      // 32000-1 table 217: /JS is a text string OR a text stream. Reading only
      // the string made the whole action vanish, not merely its script — and
      // the stream form is what a producer picks for a large document-level
      // script. Damage costs the action, never the parse: this grammar is one
      // of the layers that ignores what it cannot read.
      if (isStream(js)) {
        try {
          return { type: 'javascript', script: decodePdfText(decodeStream(js)) };
        } catch (caught) { rethrowLimit(caught);
          return undefined;
        }
      }
      return undefined;
    }
    default:
      return undefined;
  }
}

/** A field's additional-actions (/AA), PDF 32000-1 table 196. In practice every
 *  one of them is a JavaScript action, but any modelled action encodes.
 *
 *  Distinct from an annotation's /A, which is what *activating* it does: a push
 *  button carries both, and neither key may overwrite the other. */
export interface FieldActions {
  /** /K — fires on each keystroke while the value is being edited. */
  keystroke?: PdfAction;
  /** /F — formats the value for display. */
  format?: PdfAction;
  /** /V — validates the value when it changes. */
  validate?: PdfAction;
  /** /C — recalculates the value when another field changes. */
  calculate?: PdfAction;
}

/** A field-actions update: an action to set, `null` to remove that trigger, and
 *  an absent key to leave it as it is — the same shape `SetStyle` takes. */
export type FieldActionsUpdate = {
  [K in keyof FieldActions]?: FieldActions[K] | null;
};

/** Trigger name to /AA key. The array, rather than a bare object, is what keeps
 *  the write order stable across saves. */
const AA_KEYS: ReadonlyArray<[keyof FieldActions, string]> = [
  ['keystroke', 'K'], ['format', 'F'], ['validate', 'V'], ['calculate', 'C'],
];

/** Read a field's /AA into the typed view. Unmodelled and absent triggers are
 *  simply left out. */
export function parseFieldActions(doc: Document, field: PdfDict): FieldActions {
  const aa = doc.resolve(field.get('AA'));
  const out: FieldActions = {};
  if (!isDict(aa)) return out;
  for (const [prop, key] of AA_KEYS) {
    const a = parseStandaloneAction(doc, (aa as PdfDict).get(key));
    if (a !== undefined) out[prop] = a;
  }
  return out;
}

/** Build the /AA dict for a plain set of triggers, or undefined when none were
 *  given. Validates every action and touches nothing, so a creation path can
 *  call it before it has allocated anything. */
export function encodeFieldActions(doc: Document, a: FieldActions): PdfDict | undefined {
  const aa: PdfDict = new Map<string, PdfObject>();
  for (const [prop, key] of AA_KEYS) {
    const act = a[prop];
    if (act !== undefined) aa.set(key, encodeAction(doc, act));
  }
  return aa.size > 0 ? aa : undefined;
}

/** Apply an update to a field's /AA.
 *
 *  Every action is encoded before the first write, so a rejected trigger leaves
 *  the field untouched — the invariant creation and SetStyle both hold.
 *
 *  Only the four named keys are touched. A merged field/widget dict shares one
 *  /AA with the annotation's own triggers (/E, /X, …), so rewriting it whole
 *  would silently drop them; by the same token /AA is removed only once nothing
 *  at all is left in it. */
export function applyFieldActions(
  doc: Document, field: PdfDict, update: FieldActionsUpdate,
): void {
  const writes: Array<[string, PdfDict | null]> = [];
  for (const [prop, key] of AA_KEYS) {
    const a = update[prop];
    if (a === undefined) continue;
    writes.push([key, a === null ? null : encodeAction(doc, a)]);
  }
  if (writes.length === 0) return;

  const existing = doc.resolve(field.get('AA'));
  if (!isDict(existing) && writes.every(([, v]) => v === null)) return;
  // An imported /AA can belong to several fields. Replace this field's
  // dictionary while retaining every untouched trigger and action reference.
  const aa = new Map(isDict(existing) ? existing : undefined);
  for (const [key, v] of writes) {
    if (v === null) aa.delete(key);
    else aa.set(key, v);
  }
  if (aa.size) field.set('AA', aa);
  else field.delete('AA');
  recordActionVersion(doc, undefined, aa);
}
