import type { Document } from './document.js';
import { visitFormFields } from './form.js';
import type { ChoiceField, Field, TextField } from './formfield.js';
import { displayOf, parseOptions } from './choiceopt.js';
import { FF_NOEXPORT } from './fieldflags.js';

/** Reusable AcroForm template metadata in terminal-field order. */
export interface FieldInventory {
  version: 1;
  fields: FieldInventoryEntry[];
}

/** One terminal field. Narrow on `type` for the settings available for that kind. */
export type FieldInventoryEntry = {
  name: string;
  fullName: string;
  flags: number;
  readOnly: boolean;
  required: boolean;
  noExport: boolean;
} & (
  | { type: 'text'; maxLen: number; multiline: boolean; password: boolean; comb: boolean;
      fileSelect: boolean; richText: boolean; doNotSpellCheck: boolean; doNotScroll: boolean }
  | { type: 'choice'; combo: boolean; editable: boolean; multiSelect: boolean;
      options: { export: string; display: string }[] }
  | { type: 'checkbox' | 'radio'; options: string[] }
  | { type: 'pushbutton' | 'signature' | 'unknown' }
);

/** The form walk supplies the subtype and effective settings. Only read template metadata. */
function describeField(doc: Document, field: Field, flags: number, maxLen: number): FieldInventoryEntry {
  const common = {
    name: field.Name, fullName: field.FullName, flags,
    readOnly: field.ReadOnly, required: field.Required, noExport: (flags & FF_NOEXPORT) !== 0,
  };
  const type = field.Type;
  switch (type) {
    case 'text': {
      const text = field as TextField;
      return {
        ...common, type, maxLen, multiline: text.Multiline, password: text.Password,
        comb: text.Comb, fileSelect: text.FileSelect, richText: text.RichText,
        doNotSpellCheck: text.DoNotSpellCheck, doNotScroll: text.DoNotScroll,
      };
    }
    case 'choice': {
      const choice = field as ChoiceField;
      const options = parseOptions(doc, choice.Dict).map(o => ({ export: o.export, display: displayOf(o) }));
      return { ...common, type, combo: choice.Combo, editable: choice.Editable, multiSelect: choice.MultiSelect, options };
    }
    case 'checkbox':
    case 'radio':
      return { ...common, type, options: field.Options };
    default:
      return { ...common, type };
  }
}

export function collectFieldInventory(doc: Document): FieldInventory {
  const fields: FieldInventoryEntry[] = [];
  visitFormFields(doc, (field, flags, maxLen) => fields.push(describeField(doc, field, flags, maxLen)));
  return { version: 1, fields };
}
