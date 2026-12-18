// src/afform.ts
/**
 * Running the recognised AForm scripts over a live form (jzn8):
 * `Form.Recalculate()` and `Form.CheckValues()`. The one module of the feature
 * that holds a `Document`; `Document`, `Form` and `Field` are imported as TYPES
 * only, so this closes no import cycle. Custom syntax is opt-in.
 */
import type { Document } from './document.js';
import type { Field } from './formfield.js';
import { isArray, isDict } from './types.js';
import { parseAfCall } from './afcall.js';
import { parseBarcodeScript } from './pmd.js';
import { simpleCalculate } from './afcalc.js';
import {
  evaluateRules, formatValue, type FormScriptOptions,
  type RecalculateReport, type RecalculatedValue, type UnrecognisedScript,
  type ValueCheckReport, type ValueRejection,
} from './afrules.js';
import { rethrowLimit } from './errors.js';
import { checkScriptOptions, FormScripts } from './afscript.js';
import { refuse, ScriptBudget, ScriptFailure, type Scalar } from './afsyntax.js';

const calcScript = (f: Field): string | undefined => {
  const c = f.Actions.calculate;
  return c !== undefined && c.type === 'javascript' ? c.script : undefined;
};
const textOf = (f: Field): string => { const v = f.Value; return typeof v === 'string' ? v : ''; };
/** AFMakeArrayFromList: a string splits on a comma and an optional space. */
const listOf = (v: string | readonly string[]): string[] => (typeof v === 'string' ? v.split(/, ?/g) : [...v]);

/** Exact, unambiguous scalar reads. Never hand a field object to a script. */
function fieldReader(fields: readonly Field[], visit?: (field: Field, depth: number) => void) {
  const index = new Map<string, Field | null>();
  for (const f of fields) index.set(f.FullName, index.has(f.FullName) ? null : f);
  return (name: string, depth: number): Scalar => {
    const field = index.get(name) ?? refuse();
    visit?.(field, depth);
    const value = field.Value;
    return Array.isArray(value) ? refuse() : value;
  };
}

/** One formatter per operation, including bulk appearance generation. */
export function formFormatter(doc: Document, options: FormScriptOptions): (field: Field) => string | undefined {
  checkScriptOptions(options);
  const custom = options.customScripts ? new FormScripts(options, () => doc.GetJavaScripts()) : undefined;
  let read: ReturnType<typeof fieldReader> | undefined;
  return field => {
    if (field.Type !== 'text') return undefined;
    const action = field.Actions.format;
    if (action?.type !== 'javascript') return undefined;
    const value = textOf(field);
    if (!custom) return formatValue(action.script, value);
    try {
      custom.budget.spend(action.script.length);
      const formatted = formatValue(action.script, value);
      if (formatted !== undefined) return formatted;
      return custom.run(action.script, value, (name, depth) =>
        (read ??= fieldReader(doc.Form.Fields))(name, depth));
    } catch (e) {
      rethrowLimit(e);
      if (!(e instanceof ScriptFailure)) throw e;
      return undefined;
    }
  };
}

/** Default mode visits /CO once. Custom mode visits dependencies on demand
 * and uses /CO, then field order, to choose the next independent root. */
export function recalculate(doc: Document, fields: readonly Field[], options: FormScriptOptions,
  forSave = false): RecalculateReport {
  checkScriptOptions(options);
  const custom = options.customScripts ? new FormScripts(options, () => doc.GetJavaScripts()) : undefined;
  // Bound automatic work even for standard /CO calls, without enabling
  // custom syntax or changing the manual operation's legacy behavior.
  const budget = custom?.budget ?? (forSave ? new ScriptBudget(options) : undefined);
  const changed: RecalculatedValue[] = [];
  const unrecognised: UnrecognisedScript[] = [];
  const notInOrder: string[] = [];

  const acro = doc.resolve(doc.catalog().get('AcroForm'));
  const co = isDict(acro) ? doc.resolve(acro.get('CO')) : undefined;
  const byDict = new Map(fields.map((f) => [f.Dict, f] as const));
  const ordered: Field[] = [];
  const listed = new Set<Field>();
  if (isArray(co)) {
    for (const e of co) {
      const d = doc.resolve(e);
      const f = isDict(d) ? byDict.get(d) : undefined;
      if (f !== undefined && !listed.has(f)) { listed.add(f); ordered.push(f); }
    }
  }
  const scripts = new Map<Field, string>();
  for (const f of fields) {
    const script = calcScript(f);
    if (script === undefined) continue;
    if (!listed.has(f)) {
      notInOrder.push(f.FullName);
      if (custom) ordered.push(f);
    }
    scripts.set(f, script);
  }

  const state = new Map<Field, 'done' | 'failed'>();
  const path: Field[] = [];
  const cycle = new Set<Field>();
  const read = custom && fieldReader(fields, visit);
  function visit(f: Field, depth: number): void {
    const script = scripts.get(f);
    if (script === undefined || state.get(f) === 'done') return;
    if (state.get(f) === 'failed') refuse('dependency');
    const start = path.indexOf(f);
    if (start >= 0) {
      // Only the suffix participates in the cycle. Earlier callers depend on it.
      for (const member of path.slice(start)) cycle.add(member);
      refuse('cycle');
    }
    path.push(f);
    try {
      budget?.step(depth);
      budget?.spend(script.length);
      // Paper barcodes belong to the barcode refresh (2srz.4).
      if (parseBarcodeScript(script) !== undefined) { state.set(f, 'done'); return; }
      if (f.Type !== 'text') refuse();
      const call = parseAfCall(script);
      const from = textOf(f);
      let to: string;
      if (call?.name === 'AFSimple_Calculate') {
        const values: string[] = [];
        for (const name of listOf(call.args[1] as string | readonly string[])) {
          // A name covers itself and its subtree, never a mere string prefix.
          const prefix = name + '.';
          for (const x of fields) {
            budget?.spend(1);
            if (x.FullName !== name && !x.FullName.startsWith(prefix)) continue;
            if (custom) visit(x, depth + 1);
            const value = textOf(x);
            budget?.spend(value.length);
            values.push(value);
          }
        }
        const result = simpleCalculate(call.args[0] as string, values);
        if (result === undefined || (budget && !Number.isFinite(result))) refuse();
        to = String(result);
      } else {
        if (!custom || !read) refuse();
        to = custom.run(script, from, read, depth);
      }
      if (to !== from) {
        f.storeValue(to);
        changed.push({ field: f.FullName, from, to });
      }
      state.set(f, 'done');
    } catch (e) {
      rethrowLimit(e);
      if (!(e instanceof ScriptFailure)) throw e;
      state.set(f, 'failed');
      const reason = cycle.has(f) ? 'cycle' : e.reason;
      unrecognised.push({ field: f.FullName, trigger: 'calculate', script, ...(budget && { reason }) });
      if (path.length > 1) refuse('dependency');
    } finally { path.pop(); }
  }
  for (const f of ordered) if (!state.has(f)) visit(f, 1);
  return { changed, unrecognised, notInOrder };
}

/** Check every text field's value against its recognised keystroke and
 *  validate rules. */
export function checkValues(fields: readonly Field[]): ValueCheckReport {
  const rejected: ValueRejection[] = [];
  const unrecognised: UnrecognisedScript[] = [];
  for (const f of fields) {
    if (f.Type !== 'text') continue;
    const r = evaluateRules(f.FullName, f.Actions, textOf(f));
    rejected.push(...r.rejected);
    unrecognised.push(...r.unrecognised);
  }
  return { rejected, unrecognised };
}
