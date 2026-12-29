import type { Document } from './document.js';
import {
  PdfDict, PdfObject, isArray, isDict, isName, isString, name,
} from './types.js';
import { decodePdfText, encodePdfText } from './metadata.js';
import { UnsupportedFeatureError } from './errors.js';
import { checkAppearanceOptions, generateFieldAppearance, buildButtonAP, synthOnState } from './appearance.js';
import { regeneratePushButtonAP } from './buttonap.js';
import { flattenFieldWidgets } from './flatten.js';
import {
  checkWidgetOwners, editFieldWidgets, normalStates, placeFieldWidget, widgetOnState, type WidgetPlacement,
} from './formwidgets.js';
import { resolveDA } from './da.js';
import { readPmd } from './pmd.js';
import { barcodeModel } from './barcodemodel.js';
import { readRichTextMarkup, richTextToPlain } from './richtext.js';
import { evaluateRules, type FormScriptOptions } from './afrules.js';
import { formFormatter } from './afform.js';
import {
  applyWidgetStyle, checkColor, checkFieldStyle, ensureDRFont, fieldDA, pdfLatin,
  type FieldStyle,
} from './fieldstyle.js';
import {
  applyFieldActions, encodeAction, parseAction, parseFieldActions, recordActionVersion,
  type FieldActions, type FieldActionsUpdate, type PdfAction,
} from './actions.js';
import {
  normalizeOption, optArray, parseOptions, type ChoiceOption,
} from './choiceopt.js';
import {
  FF_RADIO, FF_PUSHBUTTON, FF_COMBO, FF_EDIT, FF_MULTISELECT,
  FF_READONLY, FF_REQUIRED, FF_NOEXPORT, FF_MULTILINE, FF_PASSWORD, FF_COMB,
  FF_FILESELECT, FF_RICHTEXT, FF_DONOTSPELLCHECK, FF_DONOTSCROLL,
} from './fieldflags.js';

/** Options for regenerating field appearances (jzn8). */
export interface FieldAppearanceOptions extends FormScriptOptions {
  /** Draw the value as the field's recognised AForm format script displays it
   *  (`FormattedValue`). The stored /V is never changed. Default false. */
  format?: boolean;
  /** Position single-line text, comb rows and combo displays in the
   *  rotated widget's inner box. Omit for the original optical center.
   *  Multiline text, rich text and lists keep their own layout. Applies
   *  to this call only. Supply it again when regenerating or flattening. */
  valign?: 'top' | 'center' | 'bottom';
}

export type FieldType =
  'text' | 'checkbox' | 'radio' | 'choice' | 'pushbutton' | 'signature' | 'unknown';


export function classify(ft: string | undefined, ff: number): FieldType {
  switch (ft) {
    case 'Tx': return 'text';
    case 'Ch': return 'choice';
    case 'Sig': return 'signature';
    case 'Btn':
      if (ff & FF_PUSHBUTTON) return 'pushbutton';
      if (ff & FF_RADIO) return 'radio';
      return 'checkbox';
    default: return 'unknown';
  }
}

/** A PdfString carrying a PDF text string. */
function pdfString(s: string): PdfObject {
  return { kind: 'string', bytes: encodePdfText(s) };
}

/** Rich-text markup, verbatim. Lives in richtext.ts since `v0tz.3`; re-exported
 *  here so every existing import path keeps working. */
export { readRichTextMarkup } from './richtext.js';

/** @deprecated Use {@link readRichTextMarkup}, whose name says it returns
 *  markup. Kept as the import path `formdata.ts` and the tests already use. */
export const readRichTextValue = readRichTextMarkup;

export { widgetOnState } from './formwidgets.js';

// Several independently acquired Field handles can name one dictionary.
// Keep their names current without retaining handles after the document dies.
const renamed = new WeakMap<PdfDict, { partial: string; full: string }>();

export function recordFieldName(dict: PdfDict, partial: string, full: string): void {
  renamed.set(dict, { partial, full });
}

/** A terminal AcroForm field: a live, mutable handle over its field dict. */
export class Field {
  constructor(
    protected readonly doc: Document,
    /** The live, resolved /AcroForm dict (target for /NeedAppearances). */
    protected readonly acroForm: PdfDict,
    /** The live terminal field dict from the objects map (not a copy). */
    readonly Dict: PdfDict,
    private readonly initialName: string,
    private readonly initialFullName: string,
    readonly Type: FieldType,
    /** Effective /Ff at walk time. setFlag updates this handle only.
     *  Another handle can still draw with stale flags (wlzm). */
    protected ff: number,
    /** Effective /V seen at walk time (used when the dict has no own /V). */
    private readonly initialV: PdfObject,
    /** Ancestor /Opt for buttons (ISO 32000-1, Table 227). */
    private readonly inheritedButtonOptions: PdfObject = null,
  ) {}

  /** Document that owns this field, including its indirect resources. */
  get Document(): Document { return this.doc; }

  /** Partial name (/T), empty when missing. */
  get Name(): string { return renamed.get(this.Dict)?.partial ?? this.initialName; }

  /** Non-empty ancestor and terminal names joined with dots. */
  get FullName(): string { return renamed.get(this.Dict)?.full ?? this.initialFullName; }

  /** Live widget dictionaries in field order. A merged field is its own
   *  widget. Read this property again after the first attachment separates
   *  the original widget. Use a current member for placement or removal. */
  get Widgets(): PdfDict[] {
    const kids = this.doc.resolve(this.Dict.get('Kids'));
    if (!isArray(kids)) return [this.Dict];
    if (kids.length === 0) {
      const subtype = this.doc.resolve(this.Dict.get('Subtype'));
      if (isName(subtype) && subtype.name === 'Widget') return [this.Dict];
    }
    const out: PdfDict[] = [];
    for (const k of kids) {
      const d = this.doc.resolve(k);
      if (isDict(d)) out.push(d);
    }
    return out;
  }

  /** Add another view of this field on a 1-based page. The rectangle is
   *  [left, bottom, right, top] in PDF user space by default, or relative
   *  to the displayed CropBox with space: 'visual'. Returns the new widget.
   *  The first attachment separates a merged field and widget. Read
   *  Widgets again to get the original appearance's new dictionary.
   *  Attach, detach and placement support text, checkbox, choice and push
   *  button fields. Use Form.CloneField for an independent copy. */
  AttachWidget(init: WidgetPlacement): PdfDict {
    const live = this.currentWidgetField();
    if (!live) throw new RangeError('field is no longer in this document');
    return editFieldWidgets(this.doc, live, live.ff, { attach: init });
  }

  /** Move or resize one widget. A move to another page appends it to the
   *  destination annotation array. Moving on the same page preserves its
   *  slot. Placement keeps the field value and the widget's own rotation. */
  PlaceWidget(widget: PdfDict, placement: WidgetPlacement): void {
    if (!isDict(widget)) throw new TypeError('expected a widget dictionary');
    const live = this.currentWidgetField();
    if (!live) throw new RangeError('field is no longer in this document');
    placeFieldWidget(this.doc, live, live.ff, widget, placement);
  }

  /** Remove one entry from Widgets by dictionary identity. Returns false
   *  for a nonmember. Removing the last widget throws RangeError. Use
   *  Form.RemoveField for the whole field. */
  DetachWidget(widget: PdfDict): boolean {
    if (!isDict(widget)) throw new TypeError('expected a widget dictionary');
    const live = this.currentWidgetField();
    return live !== undefined && editFieldWidgets(this.doc, live, live.ff, { detach: widget });
  }

  private currentWidgetField(): Field | undefined {
    // Re-read effective flags and inherited values even for a held handle.
    const fields = this.doc.Form.Fields;
    const live = fields.find(f => f.Dict === this.Dict);
    if (!live) return undefined;
    checkWidgetOwners(live, fields);
    return live;
  }

  /** True when the widget's /AP /N has an appearance state named `state`. */
  protected hasState(widget: PdfDict, state: string): boolean {
    return normalStates(this.doc, widget)?.has(state) ?? false;
  }

  /** First non-Off key of the widget's /AP /N dict, or undefined. */
  protected onState(widget: PdfDict): string | undefined {
    return widgetOnState(this.doc, widget);
  }

  /**
   * A button's widgets with their on-state and EXPORT value (164g.39). A
   * button field's `/Opt` (32000-1 12.7.4.2.4) holds one text string per widget
   * in `/Kids` order, naming that widget's export, while the on-state may then
   * be an index name (`/0`, `/1`) -- Adobe writes exactly that for every radio
   * group of DoD DD 3183. Without `/Opt`, or past its end, a widget's export is
   * its on-state, which is what this library always assumed.
   */
  protected buttonChoices(): Array<{ widget: PdfDict; state: string; export: string }> {
    const opt = this.doc.resolve(this.Dict.get('Opt') ?? this.inheritedButtonOptions);
    const out: Array<{ widget: PdfDict; state: string; export: string }> = [];
    this.Widgets.forEach((w, i) => {
      const state = this.onState(w);
      if (state === undefined) return;
      const o = isArray(opt) ? this.doc.resolve(opt[i]) : undefined;
      out.push({ widget: w, state, export: isString(o) ? decodePdfText(o.bytes) : state });
    });
    return out;
  }

  /** Choice fields return /Opt exports. Checkboxes and radio groups
   *  return distinct exports in widget order, skipping widgets without
   *  a marked state. The /Opt string takes precedence over the state
   *  name. Other field types return an empty array. */
  get Options(): string[] {
    if (this.Type === 'choice')
      return parseOptions(this.doc, this.Dict).map((o) => o.export);
    if (this.Type === 'checkbox' || this.Type === 'radio') {
      const out: string[] = [];
      for (const c of this.buttonChoices()) if (!out.includes(c.export)) out.push(c.export);
      return out;
    }
    return [];
  }

  /** @internal A radio group's value as its appearance STATE name, which is
   *  what FDF and XFDF carry for a button (164g.39): `Value` answers the export
   *  instead, and an export would be written into a field whose states are
   *  `0`, `1` and `2`. `''` when `/V` is not a name. */
  radioState(): string {
    const v = this.rawValue();
    return isName(v) ? v.name : '';
  }

  /** @internal The value a radio group's appearance STATE stands for: its
   *  widget's export, so that data carried as a state is set through
   *  `Value`'s rule check. A state no widget has comes back unchanged, and
   *  `Value` then refuses it as it always did. */
  radioValueOfState(state: string): string {
    if (state === 'Off') return state;
    return this.buttonChoices().find((c) => c.state === state)?.export ?? state;
  }

  /** @internal The effective /V, including a value inherited at walk time. */
  rawValue(): PdfObject {
    if (this.Dict.has('V')) return this.doc.resolve(this.Dict.get('V'));
    return this.initialV;
  }

  /** @internal Effective signature /V, including a value inherited from a parent field. */
  signatureValue(): PdfObject {
    return this.rawValue();
  }

  /** Text returns a string, checkboxes a boolean and choices a string
   *  or an array of exports. Radio groups return the selected export
   *  when available, otherwise the state name. Assign 'Off' to clear
   *  a radio group. An absent radio or choice value reads as ''. */
  get Value(): string | string[] | boolean {
    const v = this.rawValue();
    switch (this.Type) {
      case 'text':
        return isString(v) ? decodePdfText(v.bytes) : '';
      case 'checkbox':
        return isName(v) && v.name !== 'Off';
      case 'radio':
        // 164g.39: the selected widget's export, by its /Opt entry.
        return isName(v) ? this.radioValueOfState(v.name) : '';
      case 'choice':
        if (isArray(v)) {
          const out: string[] = [];
          for (const e of v) {
            const r = this.doc.resolve(e);
            if (isString(r)) out.push(decodePdfText(r.bytes));
          }
          return out;
        }
        return isString(v) ? decodePdfText(v.bytes) : '';
      default:
        if (isString(v)) return decodePdfText(v.bytes);
        if (isName(v)) return v.name;
        return '';
    }
  }

  /** Validate and write the terminal answer. Text and choice widgets
   *  redraw. Button widgets select appearance states. A pre-existing
   *  /NeedAppearances flag remains until Form.GenerateAppearances. */
  set Value(v: string | string[] | boolean) {
    if (this.doc.formEnforceRules && this.Type === 'text' && typeof v === 'string') {
      const { rejected } = evaluateRules(this.FullName, this.Actions, v);
      if (rejected.length > 0) throw new RangeError(`field "${this.FullName}": ${rejected[0].message}`);
    }
    this.storeValue(v);
  }

  /** @internal Write a value with no AForm rule check. Recalculate stores a
   *  calculated result through here even when the field's own validate rule
   *  rejects it: Acrobat calculates, then validates. */
  storeValue(v: string | string[] | boolean): void {
    switch (this.Type) {
      case 'text': this.setText(v); break;
      case 'checkbox': this.setCheckbox(v); break;
      case 'radio': this.setRadio(v); break;
      case 'choice': this.setChoice(v); break;
      default:
        throw new UnsupportedFeatureError(`cannot set the value of a ${this.Type} field`);
    }
    // In-place edits to live field/widget dicts: force a full rewrite on the next
    // sign so an incremental append cannot silently drop the new value.
    this.doc.markModified();
  }

  /** The field's /AA additional actions — keystroke, format, validate and
   *  calculate. Absent triggers are simply left out.
   *
   *  Not to be confused with `ButtonField.Action`, which is /A: what activating
   *  the widget does. A push button has both. */
  get Actions(): FieldActions {
    return parseFieldActions(this.doc, this.Dict);
  }

  /** The value as this field's recognised AForm format script would display it
   *  (`AFNumber_Format`, `AFPercent_Format`, `AFDate_*`, `AFTime_*`,
   *  `AFSpecial_Format`), or undefined when there is none. Read-only; /V is
   *  unchanged. No JavaScript is executed: see README's scope. */
  get FormattedValue(): string | undefined {
    return this.GetFormattedValue();
  }

  /** Read a text field's display value without recalculating or writing /V.
   *  Standard AForm formats work by default. Pass { customScripts: true } for
   *  supported expressions and named helpers. An absent, unsupported or
   *  over-budget format returns undefined. */
  GetFormattedValue(options: FormScriptOptions = {}): string | undefined {
    return formFormatter(this.doc, options)(this);
  }

  /** Set or clear /AA triggers. An absent key is left as it is and `null`
   *  removes that trigger, the same shape `SetStyle` takes; every action is
   *  validated before the first write. */
  SetActions(actions: FieldActionsUpdate): void {
    applyFieldActions(this.doc, this.Dict, actions);
    this.doc.markModified();
  }

  /** Bake this field's visible appearances, then remove the field and all
   *  its widgets. Returns the number baked, which can be zero. Resolvable
   *  widget tags follow the painted content in reading order. Sibling fields
   *  stay interactive and any XFA packets remain unchanged. Read doc.Form
   *  again after flattening. This field handle is no longer live. */
  Flatten(opts: FieldAppearanceOptions = {}): number {
    this.GenerateAppearance(opts);   // a widget with no /AP has nothing to bake
    return flattenFieldWidgets(this.doc, this.Dict, this.Widgets);
  }

  /** Regenerate this field's appearance stream(s) from its current value, so the
   *  result renders without relying on a viewer honoring /NeedAppearances.
   *  Text and choice appearances clip overflow after painting the border.
   *  Checkbox and radio widgets keep nonempty normal state dictionaries.
   *  For missing states, generate Off and infer the marked name from
   *  /AS, the widget's /Opt entry, /V or the fallback Yes, in that order.
   *  Generation leaves /V and /AS unchanged. Check each radio widget
   *  when several missing states could inherit the same /V.
   *  The full value remains available through {@link Value}. A clipped
   *  drawing can still contain the entire displayed string as extractable
   *  text after flattening.
   *  `{ format: true }` draws `FormattedValue` where there is one. Password
   *  masking uses this handle's flags after formatting. Reacquire the field
   *  through doc.Form before drawing or flattening if another handle
   *  changed those flags (wlzm). */
  GenerateAppearance(opts: FieldAppearanceOptions = {}): void {
    checkAppearanceOptions(opts);
    this.drawAppearance(opts.format ? this.GetFormattedValue(opts) : undefined, opts.valign);
  }

  /** @internal Use an already formatted value from the shared form operation. */
  drawAppearance(formatted?: string, valign?: FieldAppearanceOptions['valign']): void {
    const value: PdfObject = formatted === undefined ? this.rawValue() : { kind: 'string', bytes: encodePdfText(formatted) };
    generateFieldAppearance(this.doc, this.acroForm, this.Dict, this.Type, this.ff, value, valign);
  }

  private regen(): void {
    this.GenerateAppearance();
  }

  /** Restyle this field: border, background and text. Absent keys are left as
   *  they are, so `SetStyle({ borderColor: [1, 0, 0] })` recolours the border
   *  and changes nothing else.
   *
   *  Validation runs before the first write, so a throw leaves the document
   *  unmodified — the same invariant field creation holds. */
  SetStyle(style: FieldStyle): void {
    const ws = checkFieldStyle(style);

    // The /DA is rewritten whole, so unspecified parts come from the current one.
    const cur = resolveDA(this.doc, this.Dict, this.acroForm);
    const std = style.font ?? cur.std;
    const size = style.fontSize ?? cur.size;
    const color = (checkColor('textColor', style.textColor) ?? cur.color) as
      [number, number, number];

    for (const w of this.Widgets) applyWidgetStyle(this.doc, w, ws);
    const key = ensureDRFont(this.doc, this.acroForm, std);
    this.Dict.set('DA', pdfLatin(fieldDA(key, size, color)));

    this.restyleAppearance();
    this.doc.markModified();
  }

  /** Rebuild every widget's appearance after a restyle.
   *
   *  Not GenerateAppearance() for the two button families. That function guards
   *  button regeneration behind an existing-/AP check, to preserve an author's
   *  artwork — but a restyle is precisely the request to replace it. And a push
   *  button is never value-driven at all: its face has to come back from its
   *  own dict. */
  private restyleAppearance(): void {
    const widgets = this.Widgets;
    if (this.Type === 'pushbutton') {
      for (const w of widgets) regeneratePushButtonAP(this.doc, w, this.acroForm);
      return;
    }
    if (this.Type === 'checkbox' || this.Type === 'radio') {
      const da = resolveDA(this.doc, this.Dict, this.acroForm);
      const v = this.rawValue();
      for (let i = 0; i < widgets.length; i++) {
        const on = this.onState(widgets[i])
          ?? synthOnState(this.doc, widgets[i], this.Dict, i, v);
        buildButtonAP(this.doc, widgets[i], on, this.Type, da);
      }
      return;
    }
    this.GenerateAppearance();
  }

  /** Another handle may have set flags since this field was acquired. */
  private currentFlags(): number {
    const own = this.doc.resolve(this.Dict.get('Ff'));
    return typeof own === 'number' ? own : this.ff;
  }

  /** Set or clear one /Ff bit. Writes the dict *and* refreshes the cached
   *  effective flags, because GenerateAppearance() reads the cache — updating
   *  only the dict would store the new flag and draw the old one.
   *
   *  Always writes /Ff, even when the result is 0: an explicit `/Ff 0`
   *  overrides a value inherited from a parent field, whereas deleting the key
   *  would silently re-inherit it. */
  protected setFlag(bit: number, on: boolean): void {
    const flags = this.currentFlags();
    this.ff = (on ? flags | bit : flags & ~bit) >>> 0;
    this.Dict.set('Ff', this.ff);
    // Export eligibility has no visual effect. Preserve custom appearances.
    if (bit !== FF_NOEXPORT) this.GenerateAppearance();
    this.doc.markModified();
  }

  /** /Ff ReadOnly (spec bit 1): the field cannot be edited in a viewer. */
  get ReadOnly(): boolean { return (this.ff & FF_READONLY) !== 0; }
  set ReadOnly(v: boolean) { this.setFlag(FF_READONLY, v); }

  /** /Ff Required (spec bit 2): the field must be filled before submit. */
  get Required(): boolean { return (this.ff & FF_REQUIRED) !== 0; }
  set Required(v: boolean) { this.setFlag(FF_REQUIRED, v); }

  /** Inverse of /Ff NoExport (bit 3). Data exports honor this flag when
   *  called with respectNoExport: true. Changing it preserves the widget's
   *  appearance. The field inventory always includes flagged fields. */
  get Exportable(): boolean { return (this.currentFlags() & FF_NOEXPORT) === 0; }
  set Exportable(v: boolean) {
    if (typeof v !== 'boolean') throw new TypeError('Exportable must be a boolean');
    this.setFlag(FF_NOEXPORT, !v);
  }

  private setText(v: string | string[] | boolean): void {
    if (typeof v !== 'string') throw new TypeError('text field value must be a string');
    // A paper forms barcode (2srz.4) whose symbol cannot hold `v` refuses it
    // before /V is written: otherwise /V changes while the drawn symbol keeps
    // the old content, and a scan reads data the field no longer says.
    const pmdDict = this.doc.resolve(this.Dict.get('PMD'));
    const pmd = isDict(pmdDict) ? readPmd(pmdDict, (o) => this.doc.resolve(o)) : undefined;
    if (pmd !== undefined) barcodeModel(v, pmd); // throws RangeError when too large
    this.Dict.set('V', { kind: 'string', bytes: encodePdfText(v) });
    this.regen();
  }

  private setCheckbox(v: string | string[] | boolean): void {
    if (typeof v !== 'boolean') throw new TypeError('checkbox value must be a boolean');
    const widgets = this.Widgets;
    if (!v) {
      this.Dict.set('V', name('Off'));
      for (const w of widgets) w.set('AS', name('Off'));
      this.regen();
      return;
    }
    const on = (widgets.length ? this.onState(widgets[0]) : undefined) ?? 'Yes';
    this.Dict.set('V', name(on));
    for (const w of widgets) w.set('AS', name(this.onState(w) ?? on));
    this.regen();
  }

  private setRadio(v: string | string[] | boolean): void {
    if (typeof v !== 'string') throw new TypeError('radio group value must be a string');
    for (const [answer, state] of this.radioAssignments()) {
      if (answer !== v) continue;
      this.Dict.set('V', name(state));
      for (const w of this.Widgets) w.set('AS', name(this.hasState(w, state) ? state : 'Off'));
      this.regen();
      return;
    }
    throw new RangeError(`radio group has no option '${v}'`);
  }

  /** @internal Accepted answers and their appearance states, in setter precedence order. */
  *radioAssignments(): Generator<[string, string]> {
    yield ['Off', 'Off'];
    // The first export match wins, even when it names another widget's state (164g.39).
    for (const c of this.buttonChoices()) yield [c.export, c.state];
    if (this.Dict.has('Opt')) return;
    for (const widget of this.Widgets) {
      const states = normalStates(this.doc, widget);
      if (states) for (const state of states.keys()) yield [state, state];
    }
  }

  /** @internal Permitted choice exports, or undefined when any string is accepted. */
  choiceAnswerOptions(): string[] | undefined {
    const editable = (this.ff & FF_COMBO) !== 0 && (this.ff & FF_EDIT) !== 0;
    return editable || !this.Dict.has('Opt') ? undefined : this.Options;
  }

  private setChoice(v: string | string[] | boolean): void {
    let values: string[];
    let isMulti = false;
    if (typeof v === 'string') {
      values = [v];
    } else if (Array.isArray(v) && v.every((e) => typeof e === 'string')) {
      if (!(this.ff & FF_MULTISELECT))
        throw new TypeError('an array value requires a multi-select choice field');
      values = v;
      isMulti = true;
    } else {
      throw new TypeError('choice value must be a string or string[]');
    }
    const opts = this.choiceAnswerOptions();
    if (opts !== undefined) {
      for (const val of values)
        if (!opts.includes(val)) throw new RangeError(`choice field has no option '${val}'`);
    }
    const strs: PdfObject[] = values.map((s) => ({ kind: 'string', bytes: encodePdfText(s) }));
    this.Dict.set('V', isMulti ? strs : strs[0]);
    this.Dict.delete('I'); // selection indices would now be stale
    this.regen();
  }
}

// The subclasses narrow `Type` with `declare`, which re-types the inherited
// property without emitting a field initializer that would clobber it. That
// narrowing is what makes them structurally distinct — without it TypeScript
// would treat every empty subclass as interchangeable with `Field`.

/** A text field (`/FT /Tx`). */
export class TextField extends Field {
  declare readonly Type: 'text';

  /** @internal Test seam for `setFlag`, which is protected. */
  setFlagForTest(bit: number, on: boolean): void { this.setFlag(bit, on); }

  /** /Ff Multiline (spec bit 13): the value wraps across lines. */
  get Multiline(): boolean { return (this.ff & FF_MULTILINE) !== 0; }
  set Multiline(v: boolean) {
    if (v && (this.ff & FF_COMB)) throw new RangeError('a comb field cannot be multiline');
    this.setFlag(FF_MULTILINE, v);
  }

  /** /Ff Password (bit 14) masks the appearance with bullets. The stored
   *  value remains readable. Use this handle or a fresh lookup for edits
   *  and flattening after changing the flag (wlzm). */
  get Password(): boolean { return (this.ff & FF_PASSWORD) !== 0; }
  set Password(v: boolean) {
    if (v && (this.ff & FF_COMB)) throw new RangeError('a comb field cannot be a password field');
    this.setFlag(FF_PASSWORD, v);
  }

  /** /Ff Comb (spec bit 25): the value is laid out in `MaxLen` even cells.
   *  Requires MaxLen > 0, and is forbidden with Multiline, Password or
   *  FileSelect — table 228 states all three. */
  get Comb(): boolean { return (this.ff & FF_COMB) !== 0; }
  set Comb(v: boolean) {
    if (v) {
      if (this.MaxLen <= 0) throw new RangeError('a comb field requires MaxLen > 0');
      if (this.ff & FF_MULTILINE) throw new RangeError('a comb field cannot be multiline');
      if (this.ff & FF_PASSWORD) throw new RangeError('a comb field cannot be a password field');
      if (this.ff & FF_FILESELECT)
        throw new RangeError('a comb field cannot be a file-select field');
    }
    this.setFlag(FF_COMB, v);
  }

  /** Ask the viewer to treat /V as a file path for submission (/Ff bit 21).
   *  The setter neither opens nor attaches the file. Enabling this on a comb
   *  field throws RangeError. Refresh the handle after changing Comb
   *  through another handle to avoid a stale flag check (jp4l). */
  get FileSelect(): boolean { return (this.ff & FF_FILESELECT) !== 0; }
  set FileSelect(v: boolean) {
    if (v && (this.ff & FF_COMB))
      throw new RangeError('a comb field cannot be a file-select field');
    this.setFlag(FF_FILESELECT, v);
  }

  /** /Ff RichText (spec bit 26): the value is a rich text string, carried in
   *  /RV alongside the plain-text /V. See `RichTextValue`. */
  get RichText(): boolean { return (this.ff & FF_RICHTEXT) !== 0; }
  set RichText(v: boolean) { this.setFlag(FF_RICHTEXT, v); }

  /** Ask the viewer to skip spelling checks (/Ff bit 23). The setter
   *  regenerates the appearance using the same text layout rules.
   *  After edits through another handle, read flags via a fresh doc.Form.Get. */
  get DoNotSpellCheck(): boolean { return (this.ff & FF_DONOTSPELLCHECK) !== 0; }
  set DoNotSpellCheck(v: boolean) { this.setFlag(FF_DONOTSPELLCHECK, v); }

  /** Ask the viewer to restrict input to the visible box (/Ff bit 24).
   *  Setting this flag regenerates the appearance without truncating Value
   *  or changing MaxLen. Check application-supplied values separately.
   *  After edits through another handle, read flags via a fresh doc.Form.Get. */
  get DoNotScroll(): boolean { return (this.ff & FF_DONOTSCROLL) !== 0; }
  set DoNotScroll(v: boolean) { this.setFlag(FF_DONOTSCROLL, v); }

  /** Raw XHTML markup from a string or stream /RV. Assign a string with
   *  {@link RichText} enabled or assign undefined to remove /RV. The setter
   *  leaves /V and the existing widget drawing unchanged. Set Value
   *  separately and call GenerateAppearance() after the final markup
   *  edit to avoid saving an older drawing (a2l8). Disabling RichText
   *  retains /RV. Refresh the handle if another handle changed that flag. */
  get RichTextValue(): string | undefined {
    return readRichTextValue(this.doc, this.Dict);
  }

  /** Searchable text derived from /RV, with line breaks between blocks.
   *  Returns undefined for absent or unparseable markup. Use
   *  {@link RichTextValue} to preserve markup for FDF/XFDF interchange.
   *  Reading this property leaves the independent /V value unchanged. */
  get RichTextPlain(): string | undefined {
    const markup = readRichTextMarkup(this.doc, this.Dict);
    return markup === undefined ? undefined : richTextToPlain(markup);
  }
  set RichTextValue(v: string | undefined) {
    if (v === undefined) { this.Dict.delete('RV'); this.doc.markModified(); return; }
    if (typeof v !== 'string') throw new TypeError('RichTextValue must be a string');
    // /RV is meaningful only with the flag set, so writing one without it
    // stores a payload every viewer ignores.
    if (!this.RichText)
      throw new RangeError('a rich text value requires the RichText flag');
    this.Dict.set('RV', pdfString(v));
    this.doc.markModified();
  }

  /** /MaxLen: the maximum character count, 0 when absent (unlimited). Writing
   *  0 removes the entry rather than storing a meaningless limit. */
  get MaxLen(): number {
    const v = this.doc.resolve(this.Dict.get('MaxLen'));
    return typeof v === 'number' && v > 0 ? v : 0;
  }
  set MaxLen(v: number) {
    if (typeof v !== 'number' || !Number.isInteger(v) || v < 0)
      throw new TypeError('MaxLen must be a non-negative integer');
    if (v === 0 && (this.ff & FF_COMB))
      throw new RangeError('a comb field requires MaxLen > 0');
    if (v === 0) this.Dict.delete('MaxLen'); else this.Dict.set('MaxLen', v);
    this.GenerateAppearance();
    this.doc.markModified();
  }
}

/** A checkbox (`/FT /Btn`, neither Pushbutton nor Radio). */
export class CheckboxField extends Field { declare readonly Type: 'checkbox'; }

/** A radio group (`/FT /Btn` with the Radio flag). */
export class RadioField extends Field { declare readonly Type: 'radio'; }

/** A combo box or list box (`/FT /Ch`). The two differ only by the Combo flag,
 *  which is why one class covers both — as the Form walk already does. */
export class ChoiceField extends Field {
  declare readonly Type: 'choice';

  /** /Ff Combo (spec bit 18): renders as a dropdown rather than a list.
   *  Read-only: turning a populated list box into a dropdown is a different
   *  field, not a property change. */
  get Combo(): boolean { return (this.ff & FF_COMBO) !== 0; }

  /** /Ff Edit (spec bit 19): the user may type a value not in /Opt. The
   *  specification makes this meaningful only on a combo box, so setting it on
   *  a list box is rejected rather than written and ignored. */
  get Editable(): boolean { return (this.ff & FF_EDIT) !== 0; }
  set Editable(v: boolean) {
    if (v && !(this.ff & FF_COMBO))
      throw new RangeError('Editable applies to a combo box, not a list box');
    this.setFlag(FF_EDIT, v);
  }

  /** /Ff MultiSelect (spec bit 22): more than one option may be selected.
   *  Meaningful only on a list box. */
  get MultiSelect(): boolean { return (this.ff & FF_MULTISELECT) !== 0; }
  set MultiSelect(v: boolean) {
    if (v && (this.ff & FF_COMBO))
      throw new RangeError('MultiSelect applies to a list box, not a combo box');
    this.setFlag(FF_MULTISELECT, v);
  }

  /** Append a string or { export, display? } and regenerate the appearance.
   *  Existing selections and indices stay in place. A malformed option or
   *  empty export throws TypeError. A duplicate export throws RangeError. */
  AddOption(option: ChoiceOption): void {
    const add = normalizeOption(option, 'option');
    const options = parseOptions(this.doc, this.Dict);
    if (options.some((o) => o.export === add.export))
      throw new RangeError(`choice field already has option '${add.export}'`);
    this.Dict.set('Opt', optArray([...options, add]));
    this.GenerateAppearance();
    this.doc.markModified();
  }

  /** Remove by exact export value and regenerate the appearance. Drop that
   *  selection, rebuild /I and clamp /TI if it falls past the list. Other
   *  selections and unrelated typed text on editable combos survive.
   *  After removing the last selection on a looked-up field, look it up
   *  again and call GenerateAppearance on the new handle. The first
   *  handle can still report and draw its original value (2dme).
   *  To select a replacement, set Value to its export on a fresh
   *  doc.Form lookup. Assigning Value clears /I.
   *  A non-string throws TypeError. An unknown export throws RangeError. */
  RemoveOption(exportValue: string): void {
    if (typeof exportValue !== 'string')
      throw new TypeError('exportValue must be a string');
    const options = parseOptions(this.doc, this.Dict);
    const at = options.findIndex((o) => o.export === exportValue);
    if (at < 0) throw new RangeError(`choice field has no option '${exportValue}'`);
    const kept = options.filter((_, i) => i !== at);
    this.Dict.set('Opt', optArray(kept));

    // A selection naming the option that just went away is stale. /V is touched
    // only when it actually held it — free text on an editable combo never
    // matched an option, and a field with no /V must not acquire an empty one.
    const before = this.selectedValues();
    const values = before.filter((v) => v !== exportValue);
    if (values.length !== before.length) {
      if (values.length === 0) this.Dict.delete('V');
      else if (this.MultiSelect) this.Dict.set('V', values.map((v) => pdfString(v)));
      else this.Dict.set('V', pdfString(values[0]));
    }

    // /I is *indices* into /Opt, so every entry after the removed one shifted.
    // Recomputing from the value renumbers and drops stale entries in one step.
    const idx = values
      .map((v) => kept.findIndex((o) => o.export === v))
      .filter((i) => i >= 0)
      .sort((a, b) => a - b);
    if (idx.length > 0) this.Dict.set('I', idx);
    else this.Dict.delete('I');

    // /TI is the first *visible* option. Past the end it scrolls the list clean
    // off its own box.
    const ti = this.doc.resolve(this.Dict.get('TI'));
    if (typeof ti === 'number' && ti >= kept.length) {
      if (kept.length === 0) this.Dict.delete('TI');
      else this.Dict.set('TI', kept.length - 1);
    }

    this.GenerateAppearance();
    this.doc.markModified();
  }

  /** /V as a list of export strings: one entry for a single value, one per
   *  element for a multi-select array, none when absent. */
  private selectedValues(): string[] {
    const v = this.Value;
    if (Array.isArray(v)) return v;
    return typeof v === 'string' && v !== '' ? [v] : [];
  }
}

/** A push button (`/FT /Btn` with the Pushbutton flag). It has no value — only
 *  an appearance and an activation action. */
export class ButtonField extends Field {
  declare readonly Type: 'pushbutton';

  /** The widget's /A activation action; undefined when absent or unmodelled. */
  get Action(): PdfAction | undefined {
    return parseAction(this.doc, this.Widgets[0] ?? this.Dict) ?? parseAction(this.doc, this.Dict);
  }
  set Action(a: PdfAction | undefined) {
    const action = a === undefined ? undefined : encodeAction(this.doc, a);
    this.Dict.delete('A');
    for (const widget of this.Widgets) {
      if (action) widget.set('A', action);
      else widget.delete('A');
    }
    recordActionVersion(this.doc, action);
    this.doc.markModified();
  }
}

/** Build the handle matching `type`. Signature and unrecognised fields get the
 *  base class: neither is creatable, and `SignatureField` is already the name of
 *  an unrelated export in signature.ts. */
export function wrapField(
  doc: Document, acroForm: PdfDict, dict: PdfDict,
  partial: string, fullName: string, type: FieldType, ff: number, v: PdfObject,
  inheritedButtonOptions: PdfObject = null,
): Field {
  switch (type) {
    case 'text': return new TextField(doc, acroForm, dict, partial, fullName, type, ff, v);
    case 'checkbox': return new CheckboxField(doc, acroForm, dict, partial, fullName, type, ff, v, inheritedButtonOptions);
    case 'radio': return new RadioField(doc, acroForm, dict, partial, fullName, type, ff, v, inheritedButtonOptions);
    case 'choice': return new ChoiceField(doc, acroForm, dict, partial, fullName, type, ff, v);
    case 'pushbutton': return new ButtonField(doc, acroForm, dict, partial, fullName, type, ff, v);
    default: return new Field(doc, acroForm, dict, partial, fullName, type, ff, v);
  }
}
