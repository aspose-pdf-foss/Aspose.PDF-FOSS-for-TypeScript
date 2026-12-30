import type { Document } from './document.js';
import { ChoiceField, type Field } from './formfield.js';
import { flattenForm } from './flatten.js';
import { rethrowLimit, UnsupportedFeatureError } from './errors.js';

/** Own properties keyed by exact terminal AcroForm names. Omitted and
 * undefined values preserve the template value. Null clears a selection
 * or text. Finite numbers become text, booleans set checkboxes and arrays
 * select multiple exports. Extra columns are ignored. */
export type FormRecord = Readonly<Record<string, string | number | boolean | readonly string[] | null | undefined>>;

export interface FillFormOptions {
  /** Yield one document per row (default), or collect all filled copies
   *  before merging in row order. Neither mode runs calculation actions.
   *  Custom field references can still name the first row after a merge.
   *  Calculate each separate copy first if totals depend on row values. */
  output?: 'separate' | 'combined';
  /** Full terminal names to retain. All other fields are flattened.
   * A flattened appearance can retain text outside its visible clip.
   * Combined output requires a page widget for each retained field.
   * Unknown names raise RangeError before iteration starts. Include
   * dependencies if you will recalculate a separate copy. */
  keepFields?: readonly string[];
}

function assign(field: Field, value: Exclude<FormRecord[string], undefined>): void {
  if (typeof value === 'number') {
    if (field.Type !== 'text') throw new TypeError('only text fields accept numbers');
    if (!Number.isFinite(value)) throw new RangeError('text field numbers must be finite');
    value = String(value);
  }
  if (field.Type === 'text') {
    // A surviving rich-text payload would paint the template over the new /V.
    field.Dict.delete('RV');
    if (value === null) value = '';
  } else if (value === null) {
    if (field.Type === 'checkbox') value = false;
    else if (field.Type === 'radio') value = 'Off';
    else if (field instanceof ChoiceField) {
      if (field.MultiSelect) value = [];
      else {
        // Deleting /V would restore an inherited selection. An explicit
        // empty string shadows it even when the options exclude "".
        field.Dict.set('V', { kind: 'string', bytes: new Uint8Array() });
        field.Dict.delete('I');
        return;
      }
    } else throw new UnsupportedFeatureError('cannot clear a ' + field.Type + ' field');
  }
  field.Value = typeof value === 'object' ? [...value] : value;
}

/** Validate the keep list before advancing a potentially single-use input.
 * The copy factory always starts from the same private snapshot. */
export function fillFormRecords(
  template: Document, records: Iterable<FormRecord>, options: FillFormOptions, copy: () => Document,
): IterableIterator<Document> {
  if (!options || typeof options !== 'object'
    || (options.output !== undefined && options.output !== 'separate' && options.output !== 'combined'))
    throw new TypeError('FillFormRecords: expected separate or combined output');
  if (options.keepFields !== undefined && !Array.isArray(options.keepFields))
    throw new TypeError('FillFormRecords: keepFields must be an array of full field names');
  if (typeof records?.[Symbol.iterator] !== 'function' || typeof records === 'string')
    throw new TypeError('FillFormRecords: records must be an iterable of objects');

  const form = template.Form;
  if (template.resolve(form.Dict?.get('XFA')) !== null)
    throw new UnsupportedFeatureError('FillFormRecords: convert the XFA template to AcroForm first');
  if (!form.Fields.length) throw new UnsupportedFeatureError('FillFormRecords: the template has no form fields');
  const names = new Set<string>();
  for (const field of form.Fields) {
    if (names.has(field.FullName))
      throw new UnsupportedFeatureError('FillFormRecords: ambiguous field ' + field.FullName);
    names.add(field.FullName);
  }
  const keep = new Set(options.keepFields);
  for (const name of keep) {
    if (typeof name !== 'string') throw new TypeError('FillFormRecords: expected a string field name');
    if (!names.has(name)) throw new RangeError('FillFormRecords: unknown field ' + name);
  }
  if (options.output === 'combined' && keep.size) {
    // Merge rebuilds the field tree from copied page widgets. Check the
    // template once, before consuming rows that cannot be replayed.
    const attached = new Set(template.Pages.flatMap(p => p.Annotations.map(a => a.Dict)));
    for (const field of form.Fields) {
      if (keep.has(field.FullName) && !field.Widgets.some(w => attached.has(w)))
        throw new UnsupportedFeatureError('FillFormRecords: no page widget for ' + field.FullName);
    }
  }

  function* filled(): IterableIterator<Document> {
    let index = 0;
    for (const record of records) {
      index++;
      if (!record || typeof record !== 'object' || Array.isArray(record))
        throw new TypeError('FillFormRecords: expected an object at record ' + index);
      const doc = copy();
      for (const field of doc.Form.Fields) {
        const name = field.FullName;
        if (!Object.hasOwn(record, name)) continue;
        const value = record[name];
        if (value === undefined) continue;
        try { assign(field, value); }
        catch (e) {
          rethrowLimit(e);
          const where = 'FillFormRecords: record ' + index + ', field "' + name + '": ';
          if (e instanceof RangeError) throw new RangeError(where + e.message, { cause: e });
          if (e instanceof TypeError) throw new TypeError(where + e.message, { cause: e });
          if (e instanceof UnsupportedFeatureError) throw new UnsupportedFeatureError(where + e.message);
          throw e;
        }
      }
      flattenForm(doc, {}, keep);
      yield doc;
    }
  }
  return filled();
}
