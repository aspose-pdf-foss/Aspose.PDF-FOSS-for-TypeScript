import { ChoiceField, type Field } from './formfield.js';

type StringAnswer = { type: 'string'; enum?: string[] } | false;
type AnswerProperty = StringAnswer | { type: 'boolean' }
  | { anyOf: [StringAnswer, { type: 'array'; items: StringAnswer }] };

/** Draft 2020-12 schema for a flat object of editable AcroForm answers.
 *  Dots in names are literal. A field named __proto__ uses patternProperties.
 *  Required checks presence. Text accepts any string and multiselect lists
 *  accept a single permitted string or an array of permitted strings. */
export interface AnswerSchema {
  $schema: 'https://json-schema.org/draft/2020-12/schema';
  type: 'object';
  properties: Record<string, AnswerProperty>;
  required: string[];
  additionalProperties: false;
  patternProperties?: Record<string, AnswerProperty>;
}

function permittedStrings(values?: string[]): StringAnswer {
  if (values === undefined) return { type: 'string' };
  if (values.length === 0) return false;
  return { type: 'string', enum: [...new Set(values)] };
}

function answerProperty(field: Field): AnswerProperty | undefined {
  if (field instanceof ChoiceField) {
    const item = permittedStrings(field.choiceAnswerOptions());
    return field.MultiSelect ? { anyOf: [item, { type: 'array', items: item }] } : item;
  }
  switch (field.Type) {
    case 'text': return { type: 'string' };
    case 'checkbox': return { type: 'boolean' };
    case 'radio': return permittedStrings(Array.from(field.radioAssignments(), ([answer]) => answer));
    default: return undefined;
  }
}

export function collectAnswerSchema(fields: Field[]): AnswerSchema {
  const properties: Record<string, AnswerProperty> = Object.create(null);
  const required: string[] = [];
  const seen = new Set<string>();
  for (const field of fields) {
    const key = field.FullName;
    // Form.Get resolves the first occurrence, including when that field is read-only.
    if (seen.has(key)) continue;
    seen.add(key);
    if (field.ReadOnly) continue;
    const property = answerProperty(field);
    if (property === undefined) continue;
    properties[key] = property;
    if (field.Required) required.push(key);
  }
  const schema: AnswerSchema = {
    $schema: 'https://json-schema.org/draft/2020-12/schema',
    type: 'object', properties, required, additionalProperties: false,
  };
  // Ajv skips the literal __proto__ in "properties". An exact pattern covers
  // that one field. The end assertion also excludes a trailing line break.
  if (Object.hasOwn(properties, '__proto__')) {
    schema.patternProperties = { '^__proto__(?![\\s\\S])': properties['__proto__'] };
    delete properties['__proto__'];
  }
  return schema;
}
