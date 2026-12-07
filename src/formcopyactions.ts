import type { Document } from './document.js';
import { encodeAction, parseStandaloneAction } from './actions.js';
import { parseAfCall } from './afcall.js';
import { buildTabScript, parseBarcodeScript } from './pmd.js';
import { decodePdfText, encodePdfText } from './metadata.js';
import { rebindWorksheetCalculation } from './xlsxformulaaction.js';
import { isArray, isDict, isName, isString, type PdfDict, type PdfObject } from './types.js';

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

  action(source: Document, action: PdfDict): PdfDict | undefined {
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
    let script = typed.script;
    const calculation = rebindWorksheetCalculation(script, field => {
      const names = this.targets.get(field);
      return names?.length === 1 ? names[0] : undefined;
    });
    if (calculation !== undefined) return encodeAction(source, { type: 'javascript', script: calculation });
    const call = parseAfCall(script);
    if (call?.name === 'AFSimple_Calculate') {
      const arg = call.args[1] as string | readonly string[];
      const fields = typeof arg === 'string' ? arg.split(/, ?/g) : arg;
      const names = fields.flatMap(f => this.targets.get(f) ?? []);
      if (names.length !== fields.length || names.some((n, i) => n !== fields[i]))
        script = `AFSimple_Calculate(${JSON.stringify(call.args[0])}, ${JSON.stringify(names)});`;
    } else {
      const barcode = parseBarcodeScript(script);
      if (barcode?.encoding === 'tab' && barcode.params.fields) {
        const params = barcode.params;
        script = buildTabScript({ ...params, fields: params.fields!.flatMap(f => this.targets.get(f) ?? []),
          exclude: params.exclude && this.targets.get(params.exclude)?.[0] });
      }
    }
    return encodeAction(source, { type: 'javascript', script });
  }
}
