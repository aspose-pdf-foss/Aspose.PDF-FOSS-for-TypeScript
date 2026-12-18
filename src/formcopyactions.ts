import type { Document } from './document.js';
import { encodeAction, parseStandaloneAction } from './actions.js';
import { parseAfCall } from './afcall.js';
import { buildTabScript, parseBarcodeScript } from './pmd.js';
import { decodePdfText, encodePdfText } from './metadata.js';
import { rebindWorksheetCalculation } from './xlsxformulaaction.js';
import { isArray, isDict, isName, isString, type PdfDict, type PdfObject, type PdfRef } from './types.js';

/** Split field events from annotation events when unmerging a widget. */
export function copyTriggers(source: Document, original: PdfDict, output: PdfDict,
  keep: (key: string) => boolean, copy: (raw: PdfObject) => PdfRef | undefined): void {
  const aa = source.resolve(original.get('AA'));
  if (!isDict(aa)) return;
  const triggers: PdfDict = new Map();
  for (const [key, raw] of aa) if (keep(key)) {
    const action = copy(raw);
    if (action) triggers.set(key, action);
  }
  if (triggers.size) output.set('AA', triggers);
}

/** Rebind the field references whose syntax the library understands. Avoid
 *  text substitution in arbitrary JavaScript or in a field's value. */
export class CopiedFieldNames {
  private readonly targets = new Map<string, string[]>();
  private readonly byObject = new Map<PdfDict, string[]>();

  add(ancestors: readonly { dict: PdfDict; path: string }[], output: string): void {
    for (const { dict, path } of ancestors) {
      let list = this.targets.get(path);
      if (!list) this.targets.set(path, list = []);
      list.push(output);
      this.byObject.set(dict, list);
    }
  }

  list(source: Document, entries: PdfObject[]): PdfObject[] {
    const out: string[] = [];
    for (const entry of entries) {
      const value = source.resolve(entry);
      const names = isString(value) ? this.targets.get(decodePdfText(value.bytes))
        : isDict(value) ? this.byObject.get(value) : undefined;
      if (names) for (const n of names) out.push(n);
    }
    return [...new Set(out)].map(s => ({ kind: 'string', bytes: encodePdfText(s) }));
  }

  /** A bookmark or page action can refer to the same fields as a widget.
   * Keep its other operands, including annotation refs in a mixed Hide list,
   * for the importer's ordinary reference walk. */
  rebindNavigation(source: Document, action: PdfDict, copy: PdfDict): void {
    const kind = source.resolve(action.get('S'));
    if (!isName(kind)) return;
    if (kind.name === 'ResetForm' || kind.name === 'SubmitForm') {
      const fields = source.resolve(action.get('Fields'));
      if (isArray(fields)) copy.set('Fields', this.list(source, fields));
    } else if (kind.name === 'Hide') {
      const raw = source.resolve(action.get('T'));
      const entries = isArray(raw) ? raw : [action.get('T')];
      const rebound: PdfObject[] = [];
      for (const entry of entries) {
        if (entry === undefined) continue;
        const target = source.resolve(entry);
        const names = isString(target) && this.targets.get(decodePdfText(target.bytes));
        if (names) {
          for (const n of names) rebound.push({ kind: 'string', bytes: encodePdfText(n) });
        } else rebound.push(entry);
      }
      if (rebound.length) copy.set('T', isArray(raw) || rebound.length > 1 ? rebound : rebound[0]);
    } else if (kind.name === 'JavaScript') {
      const projected = this.action(source, action, true);
      if (projected?.has('JS')) copy.set('JS', projected.get('JS')!);
    }
  }

  /** A selected widget may target itself by reference or field name.
   * Never carry a reference to an unselected annotation into another PDF. */
  widgetAction(source: Document, action: PdfDict, original: PdfDict, widget: PdfRef, local: boolean): PdfDict | undefined {
    const kind = source.resolve(action.get('S'));
    if (!isName(kind) || kind.name !== 'Hide') return this.action(source, action);
    const values = source.resolve(action.get('T'));
    const targets: PdfObject[] = [];
    for (const entry of isArray(values) ? values : [action.get('T')]) {
      if (entry === undefined) continue;
      const value = source.resolve(entry);
      if (value === original) targets.push(widget);
      else if (isString(value)) targets.push(...this.list(source, [entry]));
      else if (local && isDict(value)) targets.push(entry);
    }
    const hide: PdfDict = new Map([['S', kind]]);
    hide.set('T', targets.length === 1 ? targets[0] : targets);
    if (source.resolve(action.get('H')) === false) hide.set('H', false);
    return hide;
  }

  action(source: Document, action: PdfDict, onlyChangedScript = false): PdfDict | undefined {
    const kind = source.resolve(action.get('S'));
    if (!isName(kind) || !['ResetForm', 'SubmitForm', 'JavaScript'].includes(kind.name)) return undefined;
    const typed = parseStandaloneAction(source, action);
    if (typed?.type === 'reset' || typed?.type === 'submit') {
      if (typed.type === 'submit' && !typed.url) return undefined;
      const copy = encodeAction(source, typed);
      const fields = source.resolve(action.get('Fields'));
      if (isArray(fields)) copy.set('Fields', this.list(source, fields));
      const flags = source.resolve(action.get('Flags'));
      if (typeof flags === 'number') copy.set('Flags', flags);
      return copy;
    }
    if (typed?.type !== 'javascript' || !typed.script) return undefined;
    const script = rebindFieldScript(typed.script, f => this.targets.get(f) ?? []) ?? typed.script;
    return onlyChangedScript && script === typed.script ? undefined : encodeAction(source, { type: 'javascript', script });
  }
}

/** Return undefined for opaque scripts. Only rewrite complete recognised
 *  expressions. A page copy may map a name to zero or many fields, while
 *  a rename always maps it to exactly one. */
export function rebindFieldScript(script: string, lookup: (field: string) => string[]): string | undefined {
  const calculation = rebindWorksheetCalculation(script, field => {
    const names = lookup(field);
    return names.length === 1 ? names[0] : undefined;
  });
  if (calculation !== undefined) return calculation;

  const call = parseAfCall(script);
  if (call) {
    if (call.name !== 'AFSimple_Calculate') return script;
    const arg = call.args[1] as string | readonly string[];
    const fields = typeof arg === 'string' ? arg.split(/, ?/g) : arg;
    const names = fields.flatMap(lookup);
    if (names.length === fields.length && names.every((n, i) => n === fields[i])) return script;
    return `AFSimple_Calculate(${JSON.stringify(call.args[0])}, ${JSON.stringify(names)});`;
  }
  const barcode = parseBarcodeScript(script);
  if (barcode?.encoding !== 'tab') return undefined;
  const { fields, exclude } = barcode.params;
  const mapped = fields && fields.flatMap(lookup);
  const omit = exclude && lookup(exclude)[0];
  if (omit === exclude && (!fields || (mapped && fields.length === mapped.length
    && fields.every((f, i) => f === mapped[i])))) return script;
  return buildTabScript({ ...barcode.params, fields: mapped, exclude: omit });
}
