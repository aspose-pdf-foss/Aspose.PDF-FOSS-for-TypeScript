import { describe, expect, it } from 'vitest';
import { ChoiceField, Document } from '../src/index.js';
import { name, type PdfDict } from '../src/types.js';
import { buildFormPdf } from './helpers/build-form-pdf.js';

const open = () => Document.Open(buildFormPdf());

describe('ExportFieldInventory', () => {
  it('enumerates terminal fields in tree order, including fields without answers', () => {
    const doc = open();
    const unknown = doc.Form.Get('font')!;
    unknown.Dict.set('FT', name('Other'));
    doc.Form.AddPushButton({ name: 'submit', page: 1, rect: [0, 0, 40, 20] });
    const inventory = doc.ExportFieldInventory();
    expect(inventory.version).toBe(1);
    expect(inventory.fields.map(f => [f.fullName, f.type])).toEqual([
      ['name', 'text'], ['agree', 'checkbox'], ['color', 'radio'], ['size', 'choice'],
      ['parent.child', 'text'], ['tags', 'choice'], ['sig', 'signature'],
      ['font', 'unknown'], ['submit', 'pushbutton'],
    ]);
    expect(Document.New().ExportFieldInventory()).toEqual({ version: 1, fields: [] });
  });

  it('inherits names, kinds, flags and MaxLen down the Kids tree, respecting zero overrides', () => {
    const doc = open();
    const child = doc.Form.Get('parent.child')!.Dict;
    const parent = doc.resolve(child.get('Parent')) as PdfDict;
    child.delete('Parent');
    parent.set('Ff', 4103); // multiline, no-export, required, read-only
    parent.set('MaxLen', 24);
    const entry = () => doc.ExportFieldInventory().fields.find(f => f.fullName === 'parent.child');
    expect(entry()).toMatchObject({
      name: 'child', fullName: 'parent.child', type: 'text', flags: 4103,
      readOnly: true, required: true, noExport: true, multiline: true, maxLen: 24,
    });
    child.set('Ff', 0);
    child.set('MaxLen', 0);
    expect(entry()).toMatchObject({
      flags: 0, readOnly: false, required: false, noExport: false, multiline: false, maxLen: 0,
    });
  });

  it('preserves ordered export/display pairs, choice modes and button exports', () => {
    const doc = open();
    const radio = doc.Form.Get('color')!;
    const str = (s: string) => ({ kind: 'string' as const, bytes: new TextEncoder().encode(s) });
    radio.Dict.set('Opt', [str('r'), str('g')]);
    const fields = doc.ExportFieldInventory().fields;
    expect(fields.find(f => f.name === 'tags')).toMatchObject({
      combo: false, editable: false, multiSelect: true,
      options: [{ export: 'a', display: 'Alpha' }, { export: 'b', display: 'b' }, { export: 'c', display: 'c' }],
    });
    expect(fields.find(f => f.name === 'font')).toMatchObject({ combo: true, editable: true, multiSelect: false });
    expect(fields.find(f => f.name === 'color')).toMatchObject({ options: ['r', 'g'] });
    expect(fields.find(f => f.name === 'agree')).toMatchObject({ options: ['Yes'] });
  });

  it('finds named descendants of an unnamed group and inherits button export strings', () => {
    const doc = open();
    const radio = doc.Form.Get('color')!;
    const parent = doc.resolve(doc.Form.Get('parent.child')!.Dict.get('Parent')) as PdfDict;
    const str = (s: string) => ({ kind: 'string' as const, bytes: new TextEncoder().encode(s) });
    const group: PdfDict = new Map([['Kids', [radio.Dict]]]);
    parent.set('Kids', [group]);
    parent.set('Opt', [str('r'), str('g')]);
    const acro = doc.Form.Dict!;
    acro.set('Fields', [parent]);
    const fields = () => doc.ExportFieldInventory().fields;
    expect(fields()).toMatchObject([{ fullName: 'parent.color', type: 'radio', options: ['r', 'g'] }]);
    const held = doc.Form.Get('parent.color')!;
    held.Value = 'g';
    expect(held.Value).toBe('g');
    radio.Dict.set('Opt', []);
    expect(fields()).toMatchObject([{ options: ['Red', 'Green'] }]);
  });

  it('produces fresh plain data independent of answers and later template edits', () => {
    const doc = open();
    const before = doc.ExportFieldInventory();
    const copy = JSON.parse(JSON.stringify(before));
    expect(before).toStrictEqual(copy);
    const form = doc.Form;
    form.Get('name')!.Value = 'another answer';
    form.Get('agree')!.Value = true;
    form.Get('color')!.Value = 'Green';
    const tags = form.Get('tags') as ChoiceField;
    tags.Value = ['a', 'c'];
    expect(doc.ExportFieldInventory()).toStrictEqual(copy);
    tags.AddOption('later');
    expect(before).toStrictEqual(copy);
    const oldTags = before.fields.find(f => f.name === 'tags');
    if (oldTags?.type !== 'choice') throw new Error('expected choice');
    oldTags.options[0].display = 'modified snapshot';
    expect(tags.Options).toEqual(['a', 'b', 'c', 'later']);
    const newTags = doc.ExportFieldInventory().fields.find(f => f.name === 'tags');
    if (newTags?.type !== 'choice') throw new Error('expected choice');
    expect(newTags.options[0]).toEqual({ export: 'a', display: 'Alpha' });
    expect(newTags.options.at(-1)).toEqual({ export: 'later', display: 'later' });
  });
});
