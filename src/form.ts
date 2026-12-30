import type { Document } from './document.js';
import { PdfDict, PdfObject, isArray, isDict, isName, isString } from './types.js';
import { decodePdfText } from './metadata.js';
import { Field, classify, wrapField, type FieldAppearanceOptions } from './formfield.js';
import { checkAppearanceOptions } from './appearance.js';
import type {
  TextField, CheckboxField, RadioField, ChoiceField, ButtonField,
} from './formfield.js';
import {
  addTextField, addCheckbox, addRadioGroup, addComboBox, addListBox, addPushButton, addSignatureField,
  type TextFieldInit, type CheckboxInit, type RadioGroupInit,
  type ComboBoxInit, type ListBoxInit, type PushButtonInit, type SignatureFieldInit,
} from './formcreate.js';
import { removeField } from './formremove.js';
import { renameField } from './formrename.js';
import { cloneField, type CloneFieldInit } from './formclone.js';
import { findWidgets, splitFieldWidgets, type WidgetMatch, type WidgetQueryOptions } from './formwidgets.js';
import type { Rect } from './text.js';
import { UnsupportedFeatureError } from './errors.js';
import { addBarcodeField, refreshBarcodeFields, type BarcodeFieldInit, type BarcodeRefreshReport } from './paperbarcode.js';
import { recalculate, checkValues, formFormatter } from './afform.js';
import type { FormScriptOptions, RecalculateReport, ValueCheckReport } from './afrules.js';

// Re-exported so existing import sites (appearance.ts, formdata.ts, index.ts)
// and downstream consumers keep working after the split.
export { Field, wrapField } from './formfield.js';
export type { FieldType } from './formfield.js';
export {
  TextField, CheckboxField, RadioField, ChoiceField, ButtonField,
} from './formfield.js';

interface InheritedSettings {
  type?: string;
  flags: number;
  value: PdfObject;
  maxLen: number;
  buttonOptions: PdfObject;
}

/** Visit terminal handles with their effective input settings in form-tree order. */
export function visitFormFields(
  doc: Document, visit: (field: Field, flags: number, maxLen: number) => void,
): void {
  const acro = doc.resolve(doc.catalog().get('AcroForm'));
  if (!isDict(acro)) return;
  const fields = doc.resolve(acro.get('Fields'));
  if (!isArray(fields)) return;

  const seen = new Set<PdfDict>();
  const walk = (
    node: PdfObject, path: string, inherited: InheritedSettings, depth: number,
  ): void => {
    const d = doc.resolve(node);
    if (!isDict(d) || seen.has(d)) return;
    seen.add(d);
    doc.loadLimits.enforce('maxNestingDepth', depth, 'form field tree');
    const t = doc.resolve(d.get('T'));
    const part = isString(t) ? decodePdfText(t.bytes) : '';
    const full = part === '' ? path : path === '' ? part : `${path}.${part}`;
    const ftRaw = doc.resolve(d.get('FT'));
    const ffRaw = doc.resolve(d.get('Ff'));
    const limit = doc.resolve(d.get('MaxLen'));
    const settings = {
      type: isName(ftRaw) ? ftRaw.name : inherited.type,
      flags: typeof ffRaw === 'number' ? ffRaw : inherited.flags,
      value: d.has('V') ? doc.resolve(d.get('V')) : inherited.value,
      maxLen: typeof limit === 'number' ? Math.max(0, limit) : inherited.maxLen,
      buttonOptions: d.get('Opt') ?? inherited.buttonOptions,
    };

    // A group can omit /T. A widget kid without field entries belongs to this field.
    let hasFieldKids = false;
    const kids = doc.resolve(d.get('Kids'));
    if (isArray(kids)) {
      for (const k of kids) {
        const kd = doc.resolve(k);
        if (isDict(kd) && (kd.has('T') || kd.has('Kids') || kd.has('FT'))) {
          hasFieldKids = true;
          walk(k, full, settings, depth + 1);
        }
      }
    }
    if (!hasFieldKids) {
      const field = wrapField(doc, acro, d, part, full, classify(settings.type, settings.flags),
        settings.flags, settings.value, inherited.buttonOptions);
      visit(field, settings.flags, settings.maxLen);
    }
  };
  const defaults = { flags: 0, value: null, maxLen: 0, buttonOptions: null };
  for (const f of fields) walk(f, '', defaults, 1);
}

// Each doc.Form access creates a facade. A structural edit through one
// facade invalidates the field lists held by the others.
const treeRevision = new WeakMap<Document, number>();

/** The document's interactive form: terminal fields of the /AcroForm tree. */
export class Form {
  private fields: Field[] = [];
  private readonly doc: Document;
  private revision = 0;

  constructor(doc: Document) {
    this.doc = doc;
    this.build(false);
  }

  /** Terminal fields in tree order. A group with multiple widgets has one
   *  entry. Read Fields again after adding, renaming, splitting or removing
   *  fields with Form methods. Get a fresh doc.Form after creating fields
   *  through Page methods (c77e), redaction, flattening or flag edits through
   *  another handle. A held Form can miss additions or retain old entries. */
  get Fields(): Field[] {
    if (this.revision !== (treeRevision.get(this.doc) ?? 0)) this.build(false);
    return this.fields;
  }

  /** The live /AcroForm dict, or undefined when the document has no form.
   *
   *  Exposed for `htmlforms.ts`, which needs it as `resolveDA`'s fallback for a
   *  field carrying no /DA of its own. Re-resolving `/Root /AcroForm` there
   *  would be a second reader of one dict, and the two would eventually
   *  disagree about /DA inheritance. */
  get Dict(): PdfDict | undefined {
    const acro = this.doc.resolve(this.doc.catalog().get('AcroForm'));
    return isDict(acro) ? acro : undefined;
  }

  /** Rebuild held field handles after a structural edit. */
  private build(edited = true): void {
    this.revision = treeRevision.get(this.doc) ?? 0;
    if (edited) treeRevision.set(this.doc, ++this.revision);
    this.fields = [];
    visitFormFields(this.doc, field => this.fields.push(field));
  }

  /** First terminal field with this exact, case-sensitive FullName,
   *  or undefined. Include parent names, for example `parent.child`. */
  Get(fullName: string): Field | undefined {
    return this.Fields.find((f) => f.FullName === fullName);
  }

  /** Find widgets on a 1-based page in annotation order. Defaults to full
   *  containment in PDF user space, including the boundary. 'intersects'
   *  requires positive overlap. 'visual' uses the displayed CropBox for both
   *  the query and returned rectangles. */
  FindWidgets(page: number, rect: Rect, options: WidgetQueryOptions = {}): WidgetMatch[] {
    return findWidgets(this.doc, this.Fields, page, rect, options);
  }

  /** Copy a live text, checkbox, choice or push button field and one widget
   *  into this form. The source may belong to another document. Supply an
   *  unused full name and a destination page and rectangle. The copy owns
   *  its resources and remains usable after the source document closes. */
  CloneField(source: Field, init: CloneFieldInit): Field {
    if (!(source instanceof Field)) throw new TypeError('CloneField takes a source Field');
    cloneField(this.doc, source, init);
    this.build();
    return this.Get(init.name)!;
  }

  /** Rename a terminal field, moving it between dotted paths when needed.
   *  Returns the current field and the number of unrecognised JavaScript
   *  actions left untouched for review. Exact targets and recognised
   *  calculation and barcode references follow the name change. Renaming
   *  does not execute scripts or rewrite native XFA packets. */
  RenameField(field: Field | string, fullName: string): { field: Field; opaqueScripts: number } {
    if (typeof field !== 'string' && !(field instanceof Field))
      throw new TypeError('RenameField takes a Field or a full field name');
    const opaqueScripts = renameField(this.doc, this.doc.Form.Fields, field, fullName);
    this.build();
    return { field: this.Get(fullName)!, opaqueScripts };
  }

  /** Create a text field on `init.page` and return its handle. Single-line
   *  by default. Use `multiline` for wrapping or `comb` with positive `maxLen`
   *  for a row of cells.
   *  Creates /AcroForm, its /DR font resource and any intermediate field nodes
   *  named by a dotted `init.name` as needed. Throws without mutating the
   *  document on a malformed argument, an out-of-range page, a duplicate name,
   *  or a name routed through an existing terminal field. Keep the path
   *  within maxNestingDepth. Rebuilding the field list can hit this limit
   *  after the field was added (6900). */
  AddTextField(init: TextFieldInit): TextField {
    const field = addTextField(this.doc, init);
    this.build();
    return field;
  }

  /** Create a paper forms barcode: a text field carrying a /PMD dictionary that
   *  draws as a PDF417, Data Matrix or QR symbol of the form's data (2srz.4).
   *  By default it carries Acrobat's own tab-delimited calculation script, so
   *  Acrobat Pro recomputes it too. Throws without mutating the document on a
   *  bad argument. */
  AddBarcodeField(init: BarcodeFieldInit): TextField {
    const field = addBarcodeField(this.doc, init);
    this.build();
    return field;
  }

  /** Create a checkbox on `init.page` and return its handle. The widget carries
   *  both /AP states from the start, keyed by `init.exportValue` (default
   *  'Yes'). Throws without mutating the document on a malformed argument, an
   *  out-of-range page, a duplicate name, or an export value of 'Off'. */
  AddCheckbox(init: CheckboxInit): CheckboxField {
    const field = addCheckbox(this.doc, init);
    this.build();
    return field;
  }

  /** Create a radio group whose kid widgets may sit on different pages, and
   *  return the parent field's handle. There is no Page.AddRadioGroup: a group
   *  is not bound to one page. Throws without mutating the document on an empty
   *  options array, an empty, duplicated or 'Off' export value, a `selected`
   *  matching no option, or an out-of-range page. */
  AddRadioGroup(init: RadioGroupInit): RadioField {
    const field = addRadioGroup(this.doc, init);
    this.build();
    return field;
  }

  /** Create a combo box (a dropdown) on `init.page` and return its handle.
   *  With `editable`, the user may type a value outside `init.options`. Throws
   *  without mutating the document on a malformed or duplicated option, a value
   *  matching no option on a non-editable field, or `multiSelect`. */
  AddComboBox(init: ComboBoxInit): ChoiceField {
    const field = addComboBox(this.doc, init);
    this.build();
    return field;
  }

  /** Create a list box on `init.page` and return its handle. With
   *  `multiSelect`, `init.value` may be a string[]. Throws without mutating the
   *  document on a malformed or duplicated option, a value matching no option,
   *  or `editable`. */
  AddListBox(init: ListBoxInit): ChoiceField {
    const field = addListBox(this.doc, init);
    this.build();
    return field;
  }

  /** Create a push button on `init.page` and return its handle. A push button
   *  has no value. Supply an optional activation action. When supplying both
   *  an icon and a nonempty caption, choose an explicit `iconPosition`.
   *  Layout uses the icon's position relative to the caption before
   *  rotation. Check all three captions after changing the widget style.
   *  Throws without mutating the document on a malformed caption, an unknown
   *  `iconPosition`, an icon-bearing layout with no icon (or the reverse), or a
   *  malformed action. */
  AddPushButton(init: PushButtonInit): ButtonField {
    const field = addPushButton(this.doc, init);
    this.build();
    return field;
  }

  /** Create an empty signature field (/FT /Sig, no /V) on `init.page` and return
   *  its handle: a place for a signature that someone else fills later.
   *  {@link Document.Sign} with `fieldName` set to its full name fills it rather
   *  than creating a second field. To reserve it for a document timestamp,
   *  omit seedValue and lock, save and reopen, then pass the full name to
   *  {@link Document.AddDocumentTimestamp}. Sets /SigFlags SignaturesExist without
   *  disturbing the bits already there. The widget draws an empty box — a thin
   *  grey border unless a border or background colour is given. Throws without
   *  mutating the document on a malformed argument, an out-of-range page, a
   *  duplicate name, or a name routed through an existing terminal field. */
  AddSignatureField(init: SignatureFieldInit): Field {
    const field = addSignatureField(this.doc, init);
    this.build();
    return field;
  }

  /** Give each of a shared field's widgets on a 1-based page an independent
   *  sibling field. Returns the new fields in widget order. If all widgets
   *  are selected, the first keeps the original field. An empty result
   *  means there was nothing to split. Read FullName on each result because
   *  the _pN suffix can gain a collision counter. Named groups, radio buttons,
   *  signatures and unknown field types are unsupported. */
  SplitWidgets(field: Field | string, page: number): Field[] {
    if (typeof field !== 'string' && !(field instanceof Field))
      throw new TypeError('SplitWidgets takes a Field or a full field name');
    const fields: Field[] = [];
    const matches: { field: Field; flags: number }[] = [];
    visitFormFields(this.doc, (f, flags) => {
      fields.push(f);
      if (typeof field === 'string' ? f.FullName === field : f.Dict === field.Dict)
        matches.push({ field: f, flags });
    });
    if (!matches.length) {
      if (typeof field === 'string' && fields.some(f => f.FullName.startsWith(field + '.')))
        throw new UnsupportedFeatureError('cannot split a named field group');
      throw new RangeError('field is not in this document');
    }
    if (matches.length > 1) throw new RangeError('ambiguous field name');
    const { field: live, flags } = matches[0];
    const created = splitFieldWidgets(this.doc, live, flags, fields, page);
    if (!created.length) return [];
    this.build();
    const added = new Set(created);
    return this.fields.filter(f => added.has(f.Dict));
  }

  /** Delete one terminal field by exact FullName or Field handle and
   *  remove its widgets from every page. Empty parent branches and
   *  calculation-order entries for removed nodes are pruned. On success
   *  returns true and refreshes the form's field list. Read Fields again
   *  after removal. A previously returned array keeps its original entries.
   *  Returns false without changing the PDF for a group name, unknown
   *  name, removed handle or handle from another document.
   *
   *  Removal drops the widgets' structure references without painting their
   *  appearances. XFA packets and shared default resources remain in place.
   *  Review Hide actions that target a widget directly. They can keep its
   *  dictionary reachable after removal.
   *  Use {@link Field.Flatten} to retain visible appearances or
   *  {@link Field.DetachWidget} to remove just one of several widgets.
   *  For signed approvals, {@link Document.PreviewSignatureEdit} and
   *  {@link Document.ClearSignature} check locks and signature impact.
   *  Direct removal skips those checks. */
  RemoveField(field: Field | string): boolean {
    const target = typeof field === 'string' ? this.Get(field) : field;
    if (target === undefined) return false;
    if (!(target instanceof Field))
      throw new TypeError('RemoveField takes a Field or a full field name');
    if (!removeField(this.doc, target.Dict)) return false;
    this.build();
    return true;
  }

  /** Refresh every field and drop the AcroForm /NeedAppearances flag.
   *  Use a fresh doc.Form after another handle changes a field's
   *  Password flag to avoid drawing the value as plain text (wlzm).
   *  Preserve nonempty checkbox and radio state dictionaries and generate
   *  missing ones. Text and choice widgets clip their content
   *  inside the painted box without shortening the stored values.
   *  `{ format: true }` draws each field's `FormattedValue` where it has one.
   *  The valign option applies to this generation pass only. */
  GenerateAppearances(opts: FieldAppearanceOptions = {}): void {
    checkAppearanceOptions(opts);
    const format = opts.format ? formFormatter(this.doc, opts) : undefined;
    for (const f of this.Fields) f.drawAppearance(format?.(f), opts.valign);
    const acro = this.doc.resolve(this.doc.catalog().get('AcroForm'));
    if (isDict(acro)) acro.delete('NeedAppearances');
    this.doc.markModified();
  }

  /** Recompute every paper-barcode field's content (2srz.4) and redraw what
   *  changed. `Save`, `Sign` and every flatten do this themselves, and a
   *  render draws what it would write; call it to see the report. A barcode
   *  whose content and appearance are current is left untouched.
   *  Call before exporting the stored answers. Inspect notRecomputed
   *  before relying on a printed symbol. */
  RefreshBarcodes(): BarcodeRefreshReport {
    return refreshBarcodeFields(this.doc);
  }

  /** When true, setting a text field's `Value` first checks it against the
   *  field's recognised keystroke and validate rules and throws RangeError on
   *  a rejection, leaving the document unchanged. Default false. Stored on the
   *  document, so it survives `doc.Form` being rebuilt. */
  get EnforceRules(): boolean {
    return this.doc.formEnforceRules;
  }

  set EnforceRules(v: boolean) {
    if (typeof v !== 'boolean') throw new TypeError('EnforceRules must be a boolean');
    this.doc.formEnforceRules = v;
  }

  /** Recompute recognised AFSimple_Calculate calls once in /CO order.
   *  With customScripts, interpret the bounded subset in dependency order
   *  and include unlisted calculations. Only changed values are written.
   *  A field can appear in both notInOrder and changed. Inspect
   *  unrecognised for failures before flattening the calculated fields.
   *  Generated AddXlsx calculations require a supporting viewer and appear
   *  in `unrecognised` in both modes. */
  Recalculate(options: FormScriptOptions = {}): RecalculateReport {
    return recalculate(this.doc, this.Fields, options);
  }

  /** Report each field value its own recognised keystroke or validate rule
   *  rejects. Reads only; changes nothing. */
  CheckValues(): ValueCheckReport {
    return checkValues(this.Fields);
  }
}

/** Would `Form.Fields` stay within `maxNestingDepth`. A probe that never
 *  throws, for a caller to whom the field tree is optional: a render draws a
 *  paper barcode's pending appearance (2srz.4) only as a preview, and must not
 *  refuse a page it rendered before because the preview's walk would.
 *
 *  It visits nodes in `build`'s order -- pre-order, kids carrying /T only,
 *  each dict once -- so a node shared at two depths is counted at the depth
 *  `build` meets it first, and the two answers cannot disagree. Iterative, so
 *  the probe itself cannot overflow the stack the bound exists to protect. */
export function fieldTreeWithinLimits(doc: Document): boolean {
  const max = doc.loadLimits.maxNestingDepth;
  if (max === null) return true;
  const acro = doc.resolve(doc.catalog().get('AcroForm'));
  if (!isDict(acro)) return true;
  const fields = doc.resolve(acro.get('Fields'));
  if (!isArray(fields)) return true;
  const seen = new Set<PdfDict>();
  const stack: [PdfObject, number][] = [];
  for (let i = fields.length - 1; i >= 0; i--) stack.push([fields[i], 1]);
  while (stack.length > 0) {
    const [node, depth] = stack.pop()!;
    const d = doc.resolve(node);
    if (!isDict(d) || seen.has(d)) continue;
    seen.add(d);
    if (depth > max) return false;
    const kids = doc.resolve(d.get('Kids'));
    if (!isArray(kids)) continue;
    for (let i = kids.length - 1; i >= 0; i--) {
      const kd = doc.resolve(kids[i]);
      if (isDict(kd) && kd.has('T')) stack.push([kids[i], depth + 1]);
    }
  }
  return true;
}
