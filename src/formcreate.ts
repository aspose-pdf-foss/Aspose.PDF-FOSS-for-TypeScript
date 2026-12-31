import type { Document } from './document.js';
import {
  PdfDict, PdfObject, PdfRef, isArray, isDict, isName, isRef, isString, name,
} from './types.js';
import { num } from './pagecontent.js';
import { decodePdfText, encodePdfText } from './metadata.js';
import type { StdFont } from './metrics.js';
import type { Page } from './page.js';
import { checkNums, ownAnnots } from './annotation.js';
import { pageOf, buildWidgetDict } from './formwidgets.js';
import {
  generateFieldAppearance, buildButtonAP, widgetGeom, mkOps, buildAppearanceXObject, installAP,
} from './appearance.js';
import { resolveDA } from './da.js';
import {
  encodeAction, encodeFieldActions, recordActionVersion, type FieldActions, type PdfAction,
} from './actions.js';
import { buildImageXObject } from './imageembed.js';
import {
  buildPushButtonAP, BUTTON_POSITIONS, TP_FOR, type ButtonIconPosition,
} from './buttonap.js';
import {
  classify, Field, TextField, CheckboxField, RadioField, ChoiceField, ButtonField,
  type FieldType,
} from './formfield.js';
import {
  FF_READONLY, FF_REQUIRED, FF_NOEXPORT, FF_MULTILINE, FF_PASSWORD, FF_COMB, FF_RADIO,
  FF_COMBO, FF_EDIT, FF_MULTISELECT, FF_PUSHBUTTON, FF_FILESELECT, FF_RICHTEXT,
  FF_DONOTSPELLCHECK, FF_DONOTSCROLL,
} from './fieldflags.js';
import {
  ensureDRFont, fieldDA, pdfLatin, checkColor, checkWidgetStyle, checkFieldStyle,
  applyWidgetStyle, type FieldStyle, type NormalizedStyle, type WidgetStyle,
} from './fieldstyle.js';
import { normalizeOptions, optArray, type ChoiceOption } from './choiceopt.js';
import { encodeSeedValue, type SeedValue } from './sigseed.js';
import { encodeFieldLock, type FieldLock } from './siglock.js';

// Re-exported so existing import sites (test/form-create.test.ts, index.ts) keep
// working after the move to fieldstyle.ts and choiceopt.ts.
export { ensureDRFont, fieldDA } from './fieldstyle.js';
export type { FieldStyle, WidgetStyle, FieldBorderStyle } from './fieldstyle.js';
export type { ChoiceOption } from './choiceopt.js';

/** Object numbers for a signature or document timestamp append. The shared
 *  field helpers record allocations and existing objects changed in place.
 *  Include indirect /Fields and /Annots arrays themselves. For direct arrays
 *  record the containing object. Ordinary field creation omits this set and
 *  uses the document's normal save path. */
export type TouchedObjects = Set<number>;

/** The document's /AcroForm dict, created as an indirect object with an empty
 *  /Fields when absent. Idempotent; also repairs a missing or non-array
 *  /Fields, since everything downstream appends to it. */
export function ensureAcroForm(doc: Document, touched?: TouchedObjects): PdfDict {
  const catalog = doc.catalog();
  const acroRef = catalog.get('AcroForm');
  const existing = doc.resolve(acroRef);
  if (isDict(existing)) {
    // Include an indirect form even without /Fields repair. An existing
    // direct form needs its catalog in the signing delta too. That owner
    // is currently missed (d2ez), even if an indirect /Fields survives.
    if (isRef(acroRef)) touched?.add(acroRef.num);
    if (!isArray(doc.resolve(existing.get('Fields')))) existing.set('Fields', []);
    return existing;
  }
  const acro: PdfDict = new Map<string, PdfObject>([['Fields', []]]);
  const acroRefNew = doc.allocObject(acro);
  catalog.set('AcroForm', acroRefNew);
  touched?.add(acroRefNew.num);
  const rootRef = doc.trailer.get('Root');
  if (isRef(rootRef)) touched?.add(rootRef.num);
  return acro;
}

/** Append a field to /AcroForm /Fields.
 *
 *  When /Fields is an *indirect* array we mutate that object in place, so it has
 *  to join the delta on its own account: writing back only /AcroForm emits bytes
 *  that did not change and drops the new field. */
export function appendField(
  doc: Document, acro: PdfDict, fieldRef: PdfRef, touched?: TouchedObjects,
): void {
  const fieldsRef = acro.get('Fields');
  const fields = doc.resolve(fieldsRef);
  if (isArray(fields)) {
    fields.push(fieldRef);
    if (isRef(fieldsRef)) touched?.add(fieldsRef.num);
  } else {
    acro.set('Fields', [fieldRef]);
  }
}

/** Where a new terminal field attaches: the live array to append its ref to,
 *  the enclosing node's ref (undefined at the root), and the terminal partial
 *  name. Only a `create: true` resolution may be used to mutate. */
export interface FieldPath {
  container: PdfObject[];
  parent: PdfRef | undefined;
  partial: string;
  inheritedFlags: number;
}

/** A PdfString carrying a PDF text string. */
function pdfText(s: string): PdfObject {
  return { kind: 'string', bytes: encodePdfText(s) };
}

/** Split a fully-qualified field name into its parts. Rejects empty parts,
 *  which would otherwise produce a field whose FullName does not round-trip. */
export function nameParts(fullName: string): string[] {
  if (typeof fullName !== 'string' || fullName === '')
    throw new TypeError('field name must be a non-empty string');
  const parts = fullName.split('.');
  if (parts.some((p) => p === ''))
    throw new TypeError(`field name '${fullName}' has an empty part`);
  return parts;
}

/** True when `node` ends a branch — the same rule the Form walk uses to decide
 *  where a field ends, extended to cover a node that has no kids *yet*.
 *
 *  A kid carrying /T is a child field, so the node is an intermediate one. Kids
 *  without /T are the node's own widgets, so it is terminal. With no kids at all
 *  the two cases are indistinguishable from the /Kids array alone: an
 *  intermediate node we just created is empty until its first child is appended,
 *  and reading that as terminal would reject every sibling after the first. Fall
 *  back to what the node claims to be — a field (/FT) or a widget — since an
 *  intermediate node needs neither. */
function isTerminal(doc: Document, node: PdfDict): boolean {
  const kids = doc.resolve(node.get('Kids'));
  if (isArray(kids)) {
    for (const k of kids) {
      const kd = doc.resolve(k);
      if (isDict(kd) && (kd as PdfDict).has('T')) return false;
    }
    if (kids.length > 0) return true;
  }
  return node.has('FT') || node.has('Subtype');
}

/** The entry in `container` whose field has partial name `partial`, with the
 *  raw entry alongside the resolved dict — the entry is what a child's
 *  /Parent must reference. */
function findChild(
  doc: Document, container: PdfObject[], partial: string, unique = false,
): { entry: PdfObject; dict: PdfDict } | undefined {
  let match: { entry: PdfObject; dict: PdfDict } | undefined;
  for (const entry of container) {
    const d = doc.resolve(entry);
    if (!isDict(d)) continue;
    const t = doc.resolve((d as PdfDict).get('T'));
    if (isString(t) && decodePdfText(t.bytes) === partial) {
      if (match) throw new RangeError(`ambiguous field path at '${partial}'`);
      match = { entry, dict: d };
      if (!unique) return match;
    }
  }
  return match;
}

/** Walk (and with `create`, build) the field tree down to `fullName`'s terminal
 *  parent. Call once with `create: false` to validate the whole path without
 *  mutating, then again with `create: true` to apply it — creating intermediate
 *  nodes allocates objects, so a single fused pass would strand them when a
 *  conflict is found deeper down. During rename preflight, collect the
 *  existing ancestors and require a unique match at each level. */
export function resolvePath(
  doc: Document, acro: PdfDict, fullName: string, create: boolean, ancestors?: PdfDict[],
): FieldPath {
  const parts = nameParts(fullName);
  const rootFields = doc.resolve(acro.get('Fields'));
  if (!isArray(rootFields)) throw new TypeError('/AcroForm /Fields is not an array');

  let container = rootFields as PdfObject[];
  let parent: PdfRef | undefined;
  let inheritedFlags = 0;
  const partial = parts[parts.length - 1];

  for (let i = 0; i < parts.length - 1; i++) {
    const found = findChild(doc, container, parts[i], ancestors !== undefined);
    if (found) {
      if (isTerminal(doc, found.dict))
        throw new RangeError(`'${parts.slice(0, i + 1).join('.')}' is an existing terminal field`);
      ancestors?.push(found.dict);
      const flags = doc.resolve(found.dict.get('Ff'));
      if (typeof flags === 'number') inheritedFlags = flags;
      let kids = doc.resolve(found.dict.get('Kids'));
      if (!isArray(kids)) {
        kids = [];
        if (create) found.dict.set('Kids', kids);
      }
      // A direct (non-indirect) node cannot be referenced, so children below it
      // simply carry no /Parent — the walk reads the tree top-down regardless.
      parent = isRef(found.entry) ? found.entry : undefined;
      container = kids as PdfObject[];
      continue;
    }
    // The branch is absent, so nothing below it can conflict. On the validation
    // pass there is nothing left to check.
    if (!create) return { container, parent, partial, inheritedFlags };

    const node: PdfDict = new Map<string, PdfObject>([['T', pdfText(parts[i])], ['Kids', []]]);
    if (parent) node.set('Parent', parent);
    const nodeRef = doc.allocObject(node);
    container.push(nodeRef);
    parent = nodeRef;
    container = doc.resolve(node.get('Kids')) as PdfObject[];
  }

  if (findChild(doc, container, partial))
    throw new RangeError(`field '${fullName}' already exists`);
  return { container, parent, partial, inheritedFlags };
}

export { buildWidgetDict } from './formwidgets.js';

/** Options for creating a field with one widget. Page methods supply `page`.
 *  Text defaults to Helvetica at size 0 (auto), in black. Push buttons and
 *  signature fields have their own border defaults. {@link RadioGroupInit}
 *  carries the page and rectangle on each option instead. */
export interface FieldInit extends FieldStyle {
  /** 1-based page number carrying the widget. */
  page: number;
  /** Widget rectangle [llx, lly, urx, ury] in default user space. */
  rect: [number, number, number, number];
  /** Fully qualified field name. Each dot starts another level. Keep the
   *  resulting field depth within maxNestingDepth. A depth error can occur
   *  after insertion (6900). */
  name: string;
  /** /Ff ReadOnly (bit 1). */
  readOnly?: boolean;
  /** /Ff Required (bit 2). */
  required?: boolean;
  /** False sets NoExport (bit 3), true clears it. */
  exportable?: boolean;
  /** /AA additional actions: keystroke, format, validate and calculate. */
  actions?: FieldActions;
}

function checkExportable(value: boolean | undefined): void {
  if (value !== undefined && typeof value !== 'boolean') throw new TypeError('exportable must be a boolean');
}

/** Leave inheritance live when no flags are requested. An explicit
 *  export override must preserve the other bits, even when it writes zero. */
function writeFlags(dict: PdfDict, init: Pick<FieldInit, 'readOnly' | 'required' | 'exportable'>,
  bits = 0, inherited = 0): number {
  if (init.readOnly) bits |= FF_READONLY;
  if (init.required) bits |= FF_REQUIRED;
  if (init.exportable === undefined) {
    if (bits === 0) return inherited;
    // A type flag such as Combo forces an own /Ff, shadowing the group.
    bits |= inherited & FF_NOEXPORT;
  } else {
    bits |= inherited;
    bits = (init.exportable ? bits & ~FF_NOEXPORT : bits | FF_NOEXPORT) >>> 0;
  }
  dict.set('Ff', bits);
  return bits;
}

/** Options for Form.AddTextField / Page.AddTextField. */
export interface TextFieldInit extends FieldInit {
  /** Initial /V. Default ''. */
  value?: string;
  /** /Ff Multiline (spec bit 13): the value wraps across lines. */
  multiline?: boolean;
  /** /Ff Password (spec bit 14): the appearance shows bullets, not the value. */
  password?: boolean;
  /** /Ff Comb (spec bit 25): `maxLen` evenly spaced cells. Requires
   *  `maxLen` > 0, and cannot be combined with `multiline`, `password` or
   *  `fileSelect`. */
  comb?: boolean;
  /** Treat the value as a file path for viewer submission (/Ff bit 21).
   *  Setting this flag reads no file and creates no attachment. Incompatible
   *  with `comb`. */
  fileSelect?: boolean;
  /** /Ff RichText (spec bit 26): the value is a rich text string. Pair it with
   *  `richTextValue` for the /RV payload. */
  richText?: boolean;
  /** Ask the viewer to skip spelling checks during editing (/Ff bit 23).
   *  Defaults to false. See TextField.DoNotSpellCheck. */
  doNotSpellCheck?: boolean;
  /** Ask the viewer to stop input when the visible box fills (/Ff bit 24).
   *  Defaults to false. This flag does not truncate a supplied value. */
  doNotScroll?: boolean;
  /** XHTML markup for /RV. Requires `richText`. Supply `value` separately
   *  for the plain /V fallback. Eligible appearances draw styled runs from
   *  /RV. Password and comb fields keep their own appearance rules. */
  richTextValue?: string;
  /** /MaxLen: maximum character count. 0 or absent means unlimited. */
  maxLen?: number;
}

/** The per-type half of a field: its /FT, any type-specific /Ff bits, and extra
 *  dict entries (/V, /MaxLen, /Opt, …). */
export interface FieldSpec {
  ft: string;
  ff?: number;
  entries?: Array<[string, PdfObject]>;
  /** Build this field's /AP instead of the default value-driven generation.
   *  Buttons use it so the on-state carries the export name the caller chose,
   *  rather than the one generateFieldAppearance would guess. */
  buildAP?: (doc: Document, dict: PdfDict, acro: PdfDict) => void;
}

/** What createField hands back so callers can build the typed handle. */
export interface CreatedField {
  acro: PdfDict;
  dict: PdfDict;
  type: FieldType;
  ff: number;
  partial: string;
  fullName: string;
}

/** Attach an allocated widget to the page's own /Annots.
 *
 *  Which object changed depends on how /Annots is stored, and it is the page
 *  only in two of the three cases: an indirect /Annots array is mutated in place
 *  and joins the delta itself, exactly as an indirect /Fields does. */
export function attachWidget(
  doc: Document, page: Page, widgetRef: PdfRef, touched?: TouchedObjects,
): void {
  const annotsRef = page.Dict.get('Annots');
  ownAnnots(doc, page).push(widgetRef);
  if (isRef(annotsRef)) touched?.add(annotsRef.num);
  else touched?.add(doc.pageRef(page.Number).num);
}

/** Create one terminal field as a single merged field/widget dict: validate,
 *  bootstrap the AcroForm, wire the field into the tree at `init.name`, attach
 *  its widget to the page, and generate its appearance.
 *
 *  Ordering is load-bearing. Everything that can throw runs before anything is
 *  allocated, so a rejected call leaves the document byte-identical. */
export function createField(doc: Document, init: FieldInit, spec: FieldSpec): CreatedField {
  // 1. Validate every argument against the document, mutating nothing.
  checkExportable(init.exportable);
  const page = pageOf(doc, init.page);
  checkNums('rect', init.rect, 4);
  const style = checkFieldStyle(init);
  nameParts(init.name);
  // Encoded here rather than after allocation: encodeAction is where a bad
  // action is rejected, and the whole point of this ordering is that a rejected
  // call leaves the document byte-identical.
  const aa = init.actions === undefined
    ? undefined : encodeFieldActions(doc, init.actions);

  // 2. Bootstrap. This creates /AcroForm only when it is absent — and when it is
  //    absent there are no fields, so step 3 provably cannot then throw.
  const acro = ensureAcroForm(doc);

  // 3. Validate the field path against the live tree before allocating.
  resolvePath(doc, acro, init.name, false);

  // 4. Mutate.
  const path = resolvePath(doc, acro, init.name, true);
  return writeTerminalField(doc, page, acro, init, spec, path, style, aa);
}

/** Attach a validated terminal field to a resolved path. With no path, the caller
 * owns a unique root name (worksheet addresses in a fresh import draft). */
export function writeTerminalField(
  doc: Document, page: Page, acro: PdfDict, init: FieldInit, spec: FieldSpec,
  path?: FieldPath, style?: NormalizedStyle, aa?: PdfDict,
): CreatedField & { ref: PdfRef } {
  const key = ensureDRFont(doc, acro, init.font ?? 'Helvetica');
  if (!acro.has('DA')) acro.set('DA', pdfLatin(fieldDA(key, 0, [0, 0, 0])));
  const partial = path?.partial ?? init.name;

  const dict = buildWidgetDict(doc, page, init.rect);
  dict.set('FT', name(spec.ft));
  dict.set('T', pdfText(partial));
  const ff = writeFlags(dict, init, spec.ff, path?.inheritedFlags);
  dict.set('DA', pdfLatin(fieldDA(key, init.fontSize ?? 0, init.textColor ?? [0, 0, 0])));
  if (path?.parent) dict.set('Parent', path.parent);
  for (const [k, v] of spec.entries ?? []) dict.set(k, v);
  if (aa) dict.set('AA', aa);
  // After the type's own entries, so a style overwrites any /MK default they
  // set, and before the appearance is built, so mkOps sees it.
  if (style) applyWidgetStyle(doc, dict, style);

  const fieldRef = doc.allocObject(dict);
  if (path) path.container.push(fieldRef);
  else appendField(doc, acro, fieldRef);
  attachWidget(doc, page, fieldRef);

  const type = classify(spec.ft, ff);
  // A real /AP either way, so /NeedAppearances is never needed. Dispatch
  // explicitly rather than relying on generateFieldAppearance no-op'ing on an
  // /AP we just installed — that coupling would be invisible.
  if (spec.buildAP) spec.buildAP(doc, dict, acro);
  else generateFieldAppearance(doc, acro, dict, type, ff, dict.get('V') ?? null);
  recordActionVersion(doc, dict.get('A'), aa);
  doc.markModified();

  return { acro, dict, type, ff, partial, fullName: init.name, ref: fieldRef };
}

/** @internal One terminal field with a widget per piece (164g.13): an XFA
 *  field Adobe splits across pages. The field dict holds the type, flags, `/DA`
 *  and the WHOLE value; each `/Kids` widget is one piece on its own page, with
 *  an appearance drawn from `shown` -- the lines in that piece. Same
 *  validate-then-mutate order as `createField`, so a rejected call leaves the
 *  document byte-identical. An editor that regenerates appearances draws the
 *  whole value from the top of every widget; AcroForm cannot flow text between
 *  widgets. */
export function createSplitField(
  doc: Document, init: Omit<FieldInit, 'page' | 'rect'>,
  pieces: ReadonlyArray<{ page: number; rect: [number, number, number, number]; shown: PdfObject }>,
  spec: FieldSpec,
): CreatedField {
  checkExportable(init.exportable);
  const placed = pieces.map((p) => ({
    page: pageOf(doc, p.page), rect: checkNums('rect', p.rect, 4) as [number, number, number, number], shown: p.shown,
  }));
  const style = checkFieldStyle(init);
  const std: StdFont = init.font ?? 'Helvetica';
  const size = init.fontSize ?? 0;
  const color = (checkColor('textColor', init.textColor ?? [0, 0, 0]) ?? [0, 0, 0]) as [number, number, number];
  nameParts(init.name);
  const aa = init.actions === undefined ? undefined : encodeFieldActions(doc, init.actions);

  const acro = ensureAcroForm(doc);
  resolvePath(doc, acro, init.name, false);

  const key = ensureDRFont(doc, acro, std);
  if (!acro.has('DA')) acro.set('DA', pdfLatin(fieldDA(key, 0, [0, 0, 0])));
  const path = resolvePath(doc, acro, init.name, true);

  const dict: PdfDict = new Map<string, PdfObject>([['FT', name(spec.ft)], ['T', pdfText(path.partial)]]);
  const ff = writeFlags(dict, init, spec.ff, path.inheritedFlags);
  dict.set('DA', pdfLatin(fieldDA(key, size, color)));
  if (path.parent) dict.set('Parent', path.parent);
  for (const [k, v] of spec.entries ?? []) dict.set(k, v);
  if (aa) dict.set('AA', aa);
  const fieldRef = doc.allocObject(dict);
  path.container.push(fieldRef);

  const kids: PdfObject[] = [];
  const widgets: PdfDict[] = [];
  for (const p of placed) {
    const w = buildWidgetDict(doc, p.page, p.rect);
    w.set('Parent', fieldRef);
    w.set('DA', pdfLatin(fieldDA(key, size, color)));
    applyWidgetStyle(doc, w, style);
    const ref = doc.allocObject(w);
    kids.push(ref);
    widgets.push(w);
    attachWidget(doc, p.page, ref);
  }
  dict.set('Kids', kids);

  const type = classify(spec.ft, ff);
  widgets.forEach((w, i) => generateFieldAppearance(doc, acro, w, type, ff, placed[i].shown));
  recordActionVersion(doc, dict.get('A'), aa);
  doc.markModified();
  return { acro, dict, type, ff, partial: path.partial, fullName: init.name };
}

/** Create a single-line text field (`/FT /Tx`) and return its live handle. */
export function addTextField(doc: Document, init: TextFieldInit): TextField {
  const value = init.value ?? '';
  if (typeof value !== 'string') throw new TypeError('value must be a string');

  const maxLen = init.maxLen ?? 0;
  if (typeof maxLen !== 'number' || !Number.isInteger(maxLen) || maxLen < 0)
    throw new TypeError('maxLen must be a non-negative integer');
  // The specification forbids these pairings, and appearance.ts silently
  // resolves each one in favour of something the caller did not ask for.
  if (init.comb) {
    if (maxLen <= 0) throw new RangeError('a comb field requires maxLen > 0');
    if (init.multiline) throw new RangeError('a comb field cannot be multiline');
    if (init.password) throw new RangeError('a comb field cannot be a password field');
    if (init.fileSelect) throw new RangeError('a comb field cannot be a file-select field');
  }
  const rv = init.richTextValue;
  if (rv !== undefined) {
    if (typeof rv !== 'string') throw new TypeError('richTextValue must be a string');
    if (!init.richText) throw new RangeError('richTextValue requires richText');
  }

  let ff = 0;
  if (init.multiline) ff |= FF_MULTILINE;
  if (init.password) ff |= FF_PASSWORD;
  if (init.comb) ff |= FF_COMB;
  if (init.fileSelect) ff |= FF_FILESELECT;
  if (init.richText) ff |= FF_RICHTEXT;
  if (init.doNotSpellCheck) ff |= FF_DONOTSPELLCHECK;
  if (init.doNotScroll) ff |= FF_DONOTSCROLL;

  const entries: Array<[string, PdfObject]> = [['V', pdfText(value)]];
  if (maxLen > 0) entries.push(['MaxLen', maxLen]);
  if (rv !== undefined) entries.push(['RV', pdfText(rv)]);

  const c = createField(doc, init, { ft: 'Tx', ff, entries });
  return new TextField(
    doc, c.acro, c.dict, c.partial, c.fullName, 'text', c.ff, null,
  );
}

/** Options for Form.AddCheckbox / Page.AddCheckbox. */
export interface CheckboxInit extends FieldInit {
  /** /AP on-state name, which is also the export value. Default 'Yes'. */
  exportValue?: string;
  /** Initial state. Default false. */
  checked?: boolean;
}

/** Create a checkbox (`/FT /Btn`, neither Radio nor Pushbutton) and return its
 *  live handle. The widget carries both appearance states from the start. */
export function addCheckbox(doc: Document, init: CheckboxInit): CheckboxField {
  const on = init.exportValue ?? 'Yes';
  if (typeof on !== 'string' || on === '')
    throw new TypeError('exportValue must be a non-empty string');
  // 'Off' names every button's unselected appearance, so an export value of
  // 'Off' would collide with the field's own off state.
  if (on === 'Off') throw new RangeError("'Off' is reserved for the unselected state");
  const checked = init.checked === true;
  const state = checked ? on : 'Off';

  const c = createField(doc, init, {
    ft: 'Btn',
    entries: [['V', name(state)], ['AS', name(state)]],
    buildAP: (d, dict, acro) => { buildButtonAP(d, dict, on, 'checkbox', resolveDA(d, dict, acro)); },
  });
  return new CheckboxField(
    doc, c.acro, c.dict, c.partial, c.fullName, 'checkbox', c.ff, null,
  );
}

/** One button of a radio group. */
export interface RadioOption {
  /** 1-based page number carrying this widget. */
  page: number;
  rect: [number, number, number, number];
  /** /AP on-state name for this kid, and its export value. */
  export: string;
}

/** Options for Form.AddRadioGroup. Deliberately not a FieldInit: page and rect
 *  are per-option, and a button draws no /DA text — `fontSize` would be a
 *  documented key that does nothing, since the mark is sized to its box.
 *
 *  It carries `textColor` regardless, because the dot itself is drawn in the
 *  /DA colour. The style applies to the group as a unit: every kid widget gets
 *  the same box. */
export interface RadioGroupInit extends WidgetStyle {
  /** Fully-qualified field name; '.' separates hierarchy levels. */
  name: string;
  /** At least one option. */
  options: RadioOption[];
  /** Initially selected export value. Omit for an unselected group whose
   *  Value reads 'Off'. */
  selected?: string;
  /** The dot's colour, written to the group's /DA. Default black. */
  textColor?: [number, number, number];
  readOnly?: boolean;
  required?: boolean;
  /** False sets NoExport on the group, true clears it. */
  exportable?: boolean;
  /** /AA additional actions, as on every other field type. */
  actions?: FieldActions;
}

/** How `addRadioGroup` names its widgets' states (164g.37). Internal: the
 *  public `Form.AddRadioGroup` passes none. */
export interface RadioGroupShape {
  /** Write the exports into `/Opt` and name widget i's on-state `i`
   *  (32000-1 12.7.4.2.4), as Adobe writes every radio group of DD 3183.
   *  Absent, each on-state IS its export, as before. */
  indexStates?: boolean;
}

/** Create a radio group: a parent field carrying one kid widget per option,
 *  each on its own page. Returns the parent's live handle.
 *
 *  Every option is validated before the first object is allocated. Rejecting
 *  option 3 after wiring the parent and two kids would strand all three, so the
 *  up-front pass is what makes a failed call leave the document unchanged. */
export function addRadioGroup(doc: Document, init: RadioGroupInit, shape: RadioGroupShape = {}): RadioField {
  checkExportable(init.exportable);
  nameParts(init.name);
  const options = init.options;
  if (!Array.isArray(options) || options.length === 0)
    throw new TypeError('a radio group needs at least one option');

  const seen = new Set<string>();
  const pages: Page[] = [];
  const rects: Array<[number, number, number, number]> = [];
  for (let i = 0; i < options.length; i++) {
    const o = options[i];
    if (typeof o?.export !== 'string' || o.export === '')
      throw new TypeError(`radio option ${i}: export must be a non-empty string`);
    // 'Off' names every button's unselected appearance state.
    if (o.export === 'Off')
      throw new RangeError(`radio option ${i}: 'Off' is reserved for the unselected state`);
    if (seen.has(o.export))
      throw new RangeError(`radio option ${i}: duplicate export '${o.export}'`);
    seen.add(o.export);
    pages.push(pageOf(doc, o.page));
    rects.push(checkNums(`radio option ${i} rect`, o.rect, 4) as [number, number, number, number]);
  }
  if (init.selected !== undefined && !seen.has(init.selected))
    throw new RangeError(`radio group has no option '${init.selected}'`);
  const style = checkWidgetStyle(init);
  const markColor = (checkColor('textColor', init.textColor ?? [0, 0, 0]) ?? [0, 0, 0]) as
    [number, number, number];
  const aa = init.actions === undefined
    ? undefined : encodeFieldActions(doc, init.actions);

  const acro = ensureAcroForm(doc);
  const daKey = ensureDRFont(doc, acro, 'Helvetica');
  resolvePath(doc, acro, init.name, false);
  const path = resolvePath(doc, acro, init.name, true);

  // 164g.37: widget i's on-state, and the state the selection names.
  const stateOf = (i: number): string => (shape.indexStates ? String(i) : options[i].export);
  const at = init.selected === undefined ? -1 : options.findIndex((o) => o.export === init.selected);
  const selState = at < 0 ? 'Off' : stateOf(at);

  // The parent is a field, not an annotation: no /Subtype and no /Rect. Its
  // kids carry no /T, which is what makes the Form walk treat this node as a
  // terminal radio field whose /Kids are widgets.
  const kids: PdfObject[] = [];
  const parent: PdfDict = new Map<string, PdfObject>([
    ['FT', name('Btn')],
    ['T', pdfText(path.partial)],
    ['V', name(selState)],
    // A group draws no text, but its dot takes the /DA colour — so the colour
    // has to live here, or a later regeneration would lose it.
    ['DA', pdfLatin(fieldDA(daKey, 0, markColor))],
    ['Kids', kids],
  ]);
  const ff = writeFlags(parent, init, FF_RADIO, path.inheritedFlags);
  if (shape.indexStates) parent.set('Opt', options.map((o) => pdfText(o.export)));
  if (path.parent) parent.set('Parent', path.parent);
  if (aa) parent.set('AA', aa);
  const parentRef = doc.allocObject(parent);
  path.container.push(parentRef);

  for (let i = 0; i < options.length; i++) {
    const on = stateOf(i);
    const widget = buildWidgetDict(doc, pages[i], rects[i]);
    widget.set('Parent', parentRef);
    widget.set('AS', name(selState === on ? on : 'Off'));
    const widgetRef = doc.allocObject(widget);
    kids.push(widgetRef);
    attachWidget(doc, pages[i], widgetRef);
    applyWidgetStyle(doc, widget, style);
    buildButtonAP(doc, widget, on, 'radio', resolveDA(doc, parent, acro));
  }

  doc.markModified();
  recordActionVersion(doc, undefined, aa);
  return new RadioField(
    doc, acro, parent, path.partial, init.name, 'radio', ff, parent.get('V') ?? null,
  );
}

/** Options common to both choice field types. */
export interface ChoiceInit extends FieldInit {
  /** The option list. May be empty — an editable combo with no predefined
   *  options is a legitimate free-text dropdown. */
  options: ChoiceOption[];
  /** Initially selected exports. An array requires multiSelect. Creation
   *  stores one selection as a string even when supplied in an array. */
  value?: string | string[];
}

/** Options for Form.AddComboBox / Page.AddComboBox. */
export interface ComboBoxInit extends ChoiceInit {
  /** /Ff Edit (spec bit 19): the user may type a value not in the list. */
  editable?: boolean;
}

/** Options for Form.AddListBox / Page.AddListBox. */
export interface ListBoxInit extends ChoiceInit {
  /** /Ff MultiSelect (spec bit 22): more than one option may be selected. */
  multiSelect?: boolean;
}

/** Shared body of AddComboBox and AddListBox. `editable` exempts the value from
 *  the /Opt membership check, matching Field.setChoice. */
function addChoice(
  doc: Document, init: ChoiceInit, ff: number, editable: boolean,
): ChoiceField {
  const options = normalizeOptions(init.options);
  const multi = (ff & FF_MULTISELECT) !== 0;

  const raw = init.value;
  let values: string[];
  if (raw === undefined) values = [];
  else if (typeof raw === 'string') values = [raw];
  else if (Array.isArray(raw) && raw.every((v) => typeof v === 'string')) {
    if (!multi) throw new TypeError('an array value requires a multi-select list box');
    values = raw;
  } else {
    throw new TypeError('value must be a string or string[]');
  }

  const exports = options.map((o) => o.export);
  if (!editable)
    for (const v of values)
      if (!exports.includes(v)) throw new RangeError(`choice field has no option '${v}'`);

  const entries: Array<[string, PdfObject]> = [['Opt', optArray(options)]];
  if (values.length === 1) entries.push(['V', pdfText(values[0])]);
  else if (values.length > 1) entries.push(['V', values.map((v) => pdfText(v))]);
  // /I is ascending zero-based /Opt indices (PDF 32000-1 table 231). Free text
  // on an editable combo matches nothing and contributes no index.
  const idx = values.map((v) => exports.indexOf(v)).filter((i) => i >= 0).sort((a, b) => a - b);
  if (idx.length > 0) entries.push(['I', idx]);

  const c = createField(doc, init, { ft: 'Ch', ff, entries });
  return new ChoiceField(
    doc, c.acro, c.dict, c.partial, c.fullName, 'choice', c.ff, null,
  );
}

/** Create a combo box (`/FT /Ch` with the Combo flag) and return its handle. */
export function addComboBox(doc: Document, init: ComboBoxInit): ChoiceField {
  if ((init as ListBoxInit).multiSelect)
    throw new RangeError('multiSelect applies to a list box, not a combo box');
  let ff = FF_COMBO;
  if (init.editable) ff |= FF_EDIT;
  return addChoice(doc, init, ff, init.editable === true);
}

/** Create a list box (`/FT /Ch` without the Combo flag) and return its handle. */
export function addListBox(doc: Document, init: ListBoxInit): ChoiceField {
  if ((init as ComboBoxInit).editable)
    throw new RangeError('editable applies to a combo box, not a list box');
  let ff = 0;
  if (init.multiSelect) ff |= FF_MULTISELECT;
  return addChoice(doc, init, ff, false);
}

/** Options for Form.AddPushButton / Page.AddPushButton. */
export interface PushButtonInit extends FieldInit {
  /** /MK /CA — the normal-state caption. */
  caption?: string;
  /** /MK /RC — the caption while hovered. Defaults to `caption`.
   *  An empty string hides it until a restyle can restore the normal text. */
  rolloverCaption?: string;
  /** /MK /AC — the caption while pressed. Defaults to `caption`.
   *  An explicit empty string has the same restyle limitation as /RC. */
  downCaption?: string;
  /** JPEG, PNG, BMP or TIFF bytes (first frame). All three states share one icon form
   *  published in /MK /I. Its aspect ratio is preserved in the allotted area. */
  icon?: Uint8Array;
  /** Layout in the button's local coordinates, before widget rotation.
   *  Defaults to 'caption-only', or 'icon-only' with an icon and no caption.
   *  With an icon and a nonempty caption, specify a layout explicitly.
   *  'icon-below-caption', 'icon-left-of-caption' and 'icon-right-of-caption'
   *  map to /MK /TP 3, 4 and 5 respectively. For a quarter turn the
   *  widget height becomes the layout width. Leave room for the longest
   *  caption, which can extend beyond its region. */
  iconPosition?: ButtonIconPosition;
  /** The activation action, written to /A. */
  action?: PdfAction;
}

/** Create a push button (`/FT /Btn` with the Pushbutton flag) and return its
 *  handle. A push button has no /V — it exists to have an appearance and an
 *  action. */
export function addPushButton(doc: Document, init: PushButtonInit): ButtonField {
  for (const key of ['caption', 'rolloverCaption', 'downCaption'] as const) {
    const v = init[key];
    if (v !== undefined && typeof v !== 'string') throw new TypeError(`${key} must be a string`);
  }
  const caption = init.caption ?? '';
  const hasIcon = init.icon !== undefined;
  const position = init.iconPosition
    ?? (hasIcon && caption === '' ? 'icon-only' : 'caption-only');
  if (!BUTTON_POSITIONS.includes(position))
    throw new TypeError(`iconPosition must be one of ${BUTTON_POSITIONS.join(', ')}`);
  // Reject the pairings that would silently render as something else: an icon
  // that is embedded but never drawn, or a layout with nothing to draw.
  if (position !== 'caption-only' && !hasIcon)
    throw new RangeError(`iconPosition '${position}' needs an icon`);
  if (position === 'caption-only' && hasIcon)
    throw new RangeError("an icon needs an iconPosition other than 'caption-only'");

  // Both of these validate without mutating the document.
  const aDict = init.action === undefined ? undefined : encodeAction(doc, init.action);
  const icon = hasIcon ? buildImageXObject(init.icon!, undefined, 0, doc.loadLimits) : undefined;

  const rollover = init.rolloverCaption ?? caption;
  const down = init.downCaption ?? caption;
  const mk: PdfDict = new Map<string, PdfObject>([
    ['CA', pdfText(caption)],
    ['RC', pdfText(rollover)],
    ['AC', pdfText(down)],
    ['TP', TP_FOR[position]],
  ]);
  // Defaults so a created button looks like a button — applied only when the
  // caller styled neither colour. A null is a deliberate suppression, and
  // applyWidgetStyle (in createField) writes the empty array that honours it.
  if (init.backgroundColor === undefined && init.borderColor === undefined) {
    mk.set('BG', [0.86, 0.86, 0.86]);
    mk.set('BC', [0.5, 0.5, 0.5]);
  }
  const entries: Array<[string, PdfObject]> = [['MK', mk]];
  if (aDict) entries.push(['A', aDict]);

  const c = createField(doc, init, {
    ft: 'Btn',
    ff: FF_PUSHBUTTON,
    entries,
    buildAP: (d, dict, acro) => {
      buildPushButtonAP(d, dict, acro, {
        caption, rolloverCaption: rollover, downCaption: down, icon, position,
      });
    },
  });
  return new ButtonField(
    doc, c.acro, c.dict, c.partial, c.fullName, 'pushbutton', c.ff, null,
  );
}

/** Options for Form.AddSignatureField / Page.AddSignatureField. The border and
 *  background keys come from FieldStyle; with neither colour stated the box
 *  gets a thin grey border so an empty field is visible on the page. */
export interface SignatureFieldInit extends FieldInit {
  /** Signature constraints in an indirect `/SV` dictionary. See
   *  {@link SeedValue} for required entries and certificate checks.
   *  Omit both seedValue and lock for a standalone timestamp. */
  seedValue?: SeedValue;
  /** Signing carries `/Lock` into a FieldMDP transform. VerifySignatures
   *  reports later field changes via fieldMDP. PDF 2.0 permissions can
   *  also give an approval a document-level verdict in docMDP. */
  lock?: FieldLock;
}

/** /SigFlags SignaturesExist (bit 1). AppendOnly (bit 2) is deliberately NOT
 *  set here: it belongs to a document that carries a signature, and an empty
 *  field is not one. Signing sets it. */
const SIGFLAGS_SIGNATURES_EXIST = 1;

/** Create an empty signature field (`/FT /Sig`, no /V) and return its handle.
 *
 *  The field is a place for a signature, not a signature: it carries no value
 *  until {@link Document.Sign} is called with its full name, which fills it
 *  rather than creating a second field. Field.Value on it still throws,
 *  because filling one IS signing it.
 *
 *  After validation and allocation, OR SignaturesExist into a direct
 *  /SigFlags integer. An indirect integer currently loses its previous
 *  bits, including AppendOnly (lgjq). Rejected calls leave flags intact. */
export function addSignatureField(doc: Document, init: SignatureFieldInit): Field {
  // Encoded before createField allocates anything: encodeSeedValue is where a
  // malformed seed value is rejected.
  const sv = init.seedValue === undefined ? undefined : encodeSeedValue(init.seedValue);
  const lock = init.lock === undefined ? undefined : encodeFieldLock(init.lock);
  // A null is a deliberate suppression and applyWidgetStyle honours it; only a
  // caller who said nothing about either colour gets the default border.
  const entries: Array<[string, PdfObject]> = [];
  if (init.backgroundColor === undefined && init.borderColor === undefined)
    entries.push(['MK', new Map<string, PdfObject>([['BC', [0.5, 0.5, 0.5]]])]);

  const c = createField(doc, init, {
    ft: 'Sig',
    entries,
    buildAP: (d, dict, acro) => {
      const g = widgetGeom(d, dict);
      if (!g) return;
      const key = ensureDRFont(d, acro, init.font ?? 'Helvetica');
      installAP(d, dict, buildAppearanceXObject(
        d, g, init.font ?? 'Helvetica', key, mkOps(d, dict, g).ops,
      ));
    },
  });
  if (sv) c.dict.set('SV', doc.allocObject(sv));
  if (lock) c.dict.set('Lock', doc.allocObject(lock));
  const flags = c.acro.get('SigFlags');
  c.acro.set('SigFlags', (typeof flags === 'number' ? flags : 0) | SIGFLAGS_SIGNATURES_EXIST);
  return new Field(doc, c.acro, c.dict, c.partial, c.fullName, 'signature', c.ff, null);
}
