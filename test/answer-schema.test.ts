import { Ajv2020 } from 'ajv/dist/2020.js';
import { describe, expect, it } from 'vitest';
import { Document } from '../src/index.js';
import { name, type PdfDict } from '../src/types.js';
import { buildFormPdf } from './helpers/build-form-pdf.js';

const open = () => Document.Open(buildFormPdf());
const ajv = new Ajv2020({ ownProperties: true });
const str = (s: string) => ({ kind: 'string' as const, bytes: new TextEncoder().encode(s) });

describe('ExportAnswerSchema', () => {
  it('uses literal full names and requires the presence of editable required fields', () => {
    const doc = open();
    const parent = doc.resolve(doc.Form.Get('parent.child')!.Dict.get('Parent')) as PdfDict;
    parent.set('Ff', 6); // required, no-export
    parent.set('MaxLen', 2);
    doc.Form.Get('name')!.Dict.set('Ff', 3); // read-only, required
    doc.Form.Get('font')!.Dict.set('FT', name('Other'));
    doc.Form.AddPushButton({ name: 'submit', page: 1, rect: [0, 0, 10, 10] });
    const schema = doc.ExportAnswerSchema();
    expect(schema.$schema).toBe('https://json-schema.org/draft/2020-12/schema');
    const accepts = ajv.compile(schema);
    expect(accepts({})).toBe(false);
    expect(accepts({ parent: { child: 'abc' } })).toBe(false);
    expect(accepts({ 'parent.child': '' })).toBe(true);
    expect(accepts({ 'parent.child': 'longer than two' })).toBe(true);
    for (const key of ['name', 'font', 'submit', 'sig', 'extra'])
      expect(accepts({ 'parent.child': 'x', [key]: 'x' }), key).toBe(false);
    parent.set('Ff', 3);
    const updated = ajv.compile(doc.ExportAnswerSchema());
    expect(updated({})).toBe(true);
    expect(updated({ 'parent.child': 'x' })).toBe(false);
    expect(accepts({})).toBe(false);
  });

  it('validates the same structural answer values as the field setters', () => {
    const doc = open();
    const schema = doc.ExportAnswerSchema();
    const accepts = ajv.compile(schema);
    const cases: [string, unknown, boolean][] = [
      ['name', '', true], ['name', 7, false], ['name', null, false],
      ['agree', false, true], ['agree', true, true], ['agree', 'Yes', false],
      ['color', 'Off', true], ['color', 'Green', true], ['color', 'Blue', false],
      ['size', 'M', true], ['size', ['M'], false], ['size', 'XL', false],
      ['tags', 'a', true], ['tags', ['a', 'c'], true], ['tags', [], true],
      ['tags', ['a', 'a'], true], ['tags', ['Alpha'], false], ['tags', [1], false],
      ['font', 'unlisted', true], ['font', ['Arial'], false],
    ];
    for (const [key, value, valid] of cases) {
      const field = doc.Form.Get(key)!;
      const assign = () => { field.Value = value as string | string[] | boolean; };
      if (valid) expect(assign).not.toThrow(); else expect(assign).toThrow();
      expect(accepts({ [key]: value }), JSON.stringify({ [key]: value })).toBe(valid);
    }
    expect(doc.ExportAnswerSchema()).toEqual(schema);
  });

  it('distinguishes an absent choice list from an empty one and preserves duplicate export semantics', () => {
    const doc = open();
    const tags = doc.Form.Get('tags')!;
    const accepts = () => ajv.compile(doc.ExportAnswerSchema());
    tags.Dict.delete('Opt');
    expect(accepts()({ tags: ['anything'] })).toBe(true);
    expect(() => { tags.Value = ['anything']; }).not.toThrow();
    tags.Dict.set('Opt', []);
    const empty = accepts();
    expect(empty({ tags: [] })).toBe(true);
    expect(empty({ tags: 'anything' })).toBe(false);
    expect(() => { tags.Value = 'anything'; }).toThrow();
    tags.Dict.set('Opt', [[str('x'), str('one')], [str('x'), str('two')]]);
    const repeated = accepts();
    expect(repeated({ tags: ['x', 'x'] })).toBe(true);
    expect(repeated({ tags: 'two' })).toBe(false);
  });

  it('admits secondary radio states only when the setter accepts them', () => {
    const doc = open();
    const radio = doc.Form.Get('color')!;
    const ap = doc.resolve(radio.Widgets[0].get('AP')) as PdfDict;
    const states = doc.resolve(ap.get('N')) as PdfDict;
    states.set('secondary', states.get('Red')!);
    const before = ajv.compile(doc.ExportAnswerSchema());
    expect(before({ color: 'secondary' })).toBe(true);
    expect(() => { radio.Value = 'secondary'; }).not.toThrow();
    radio.Dict.set('Opt', [str('r'), str('g')]);
    const after = ajv.compile(doc.ExportAnswerSchema());
    expect(after({ color: 'secondary' })).toBe(false);
    expect(() => { radio.Value = 'secondary'; }).toThrow();
    expect(after({ color: 'r' })).toBe(true);
    expect(after({ color: 'Off' })).toBe(true);
  });

  it('preserves arbitrary property names and follows Form.Get on duplicates', () => {
    const doc = open();
    doc.Form.Get('name')!.Dict.set('T', str('__proto__'));
    doc.Form.Get('__proto__')!.Required = true;
    doc.Form.Get('agree')!.Dict.set('T', str('constructor'));
    doc.Form.Get('size')!.Dict.set('T', str('constructor'));
    const schema = JSON.parse(JSON.stringify(doc.ExportAnswerSchema()));
    const { properties } = schema;
    expect(properties.constructor).toEqual({ type: 'boolean' });
    const accepts = ajv.compile(schema);
    expect(accepts({ ['__proto__']: 'Ada', constructor: true })).toBe(true);
    expect(accepts({ constructor: true })).toBe(false);
    expect(accepts({ ['__proto__']: 'Ada', extra: 'x' })).toBe(false);
    expect(accepts({ ['__proto__']: 21 })).toBe(false);
    expect(accepts({ ['__proto__']: 'Ada', ['__proto__\n']: 'x' })).toBe(false);
    doc.Form.Get('constructor')!.ReadOnly = true;
    expect(Object.hasOwn(doc.ExportAnswerSchema().properties, 'constructor')).toBe(false);
  });

  it('accepts only the empty answer object for a document without fields', () => {
    const accepts = ajv.compile(Document.New().ExportAnswerSchema());
    expect(accepts({})).toBe(true);
    for (const value of [null, [], '', { extra: false }]) expect(accepts(value)).toBe(false);
  });
});
