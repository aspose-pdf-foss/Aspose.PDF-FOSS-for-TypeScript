import { describe, expect, it } from 'vitest';
import { Document, PageFormat, UnsupportedFeatureError } from '../src/index.js';
import { buildFormTemplate } from './helpers/build-form-template.js';
import { buildSigner } from './helpers/build-signer.js';
import type { PdfDict } from '../src/types.js';
import { buildXfaPdf, POSITIONED_TEMPLATE } from './helpers/build-xfa-pdf.js';

const reopen = (doc: Document) => Document.Open(doc.Save());
const names = (doc: Document) => doc.Form.Fields.map(field => field.FullName);
const rows = [
  { 'client.name': 'Ada', 'client.note': 'First', paid: false },
  { 'client.name': 'Ben', 'client.note': 'Second', paid: true },
];

describe('FillFormRecords', () => {
  it('lazily fills one private copy per record and keeps exactly the named widgets', () => {
    const template = reopen(buildFormTemplate());
    const before = template.Save();
    const seen: number[] = [];
    function* records() {
      for (const [i, row] of rows.entries()) { seen.push(i); yield row; }
    }
    const separate = template.FillFormRecords(records(), { keepFields: ['client.note', 'paid'] });
    expect(seen).toEqual([]);
    const first = reopen(separate.next().value!);
    expect(seen).toEqual([0]);
    first.Form.Get('client.note')!.Value = 'Edited';
    const second = reopen(separate.next().value!);
    expect(separate.next().done).toBe(true);
    for (const doc of [first, second]) {
      expect(names(doc)).toEqual(['client.note', 'paid']);
      expect(doc.Pages[0].Annotations.map(a => a.Subtype)).toEqual(['Widget']);
      expect(doc.Pages[1].Annotations.map(a => a.Subtype)).toEqual(['Widget']);
    }
    expect(first.Pages[0].GetText()).toContain('Ada');
    expect(second.Pages[0].GetText()).toContain('Ben');
    expect(second.Pages[0].GetText()).not.toContain('Ada');
    expect(first.Form.Get('paid')!.Value).toBe(false);
    expect(second.Form.Get('paid')!.Value).toBe(true);
    expect(second.Form.Get('client.note')!.Value).toBe('Second');
    expect(reopen(first).Form.Get('client.note')!.Value).toBe('Edited');
    expect(Buffer.from(template.Save()).equals(before)).toBe(true);
  });

  it('snapshots before reading a one-shot iterable, ignores extra columns, and flattens by default', () => {
    const template = buildFormTemplate();
    function* records() {
      template.Form.Get('client.name')!.Value = 'Later';
      yield { 'client.name': 42, extra: 'unmatched' };
      yield { 'client.note': undefined };
    }
    const [a, b] = Array.from(template.FillFormRecords(records()), reopen);
    expect(a.Pages[0].GetText()).toContain('42');
    expect(b.Pages[0].GetText()).toContain('Template name');
    expect(b.Pages[1].GetText()).toContain('Template note');
    expect(a.Form.Dict).toBeUndefined();
    expect(b.Pages.every(p => p.Annotations.length === 0)).toBe(true);
  });

  it('clears explicit nulls by field type and never borrows a previous row’s data', () => {
    const doc = buildFormTemplate();
    const form = doc.Form;
    form.AddRadioGroup({ name: 'plan', selected: 'A', options: [
      { page: 1, rect: [50, 650, 70, 670], export: 'A' },
      { page: 1, rect: [80, 650, 100, 670], export: 'B' },
    ] });
    form.AddComboBox({ page: 1, rect: [20, 600, 150, 620], name: 'color', options: ['Red', 'Blue'], value: 'Red' });
    form.AddListBox({ page: 1, rect: [20, 500, 150, 580], name: 'tags', multiSelect: true,
      options: ['one', 'two'], value: ['one'] });
    const output = doc.FillFormRecords([
      { 'client.name': null, paid: null, plan: null, color: null, tags: null },
      { tags: ['one', 'two'] as const, color: 'Blue', plan: 'B' },
      {},
    ], { output: 'separate', keepFields: names(doc) });
    const [clear, set, original] = Array.from(output, d => reopen(d).Form);
    expect(clear.Fields.map(f => f.Value)).toEqual(['', 'Template note', false, 'Off', '', []]);
    expect(clear.Get('color')!.Dict.has('I')).toBe(false);
    expect(set.Fields.map(f => f.Value)).toEqual(['Template name', 'Template note', true, 'B', 'Blue', ['one', 'two']]);
    // The creation API stores a single initial selection as a scalar.
    expect(original.Fields.map(f => f.Value)).toEqual(['Template name', 'Template note', true, 'A', 'Red', 'one']);
  });

  it('clears an inherited choice without changing the sibling that shares it', () => {
    const doc = Document.New(PageFormat.Letter);
    for (const [i, name] of ['team.first', 'team.second'].entries()) {
      const field = doc.Form.AddComboBox({ page: 1, rect: [20, 100 + i * 30, 200, 125 + i * 30],
        name, options: ['Red', 'Blue'], value: 'Red' });
      const parent = doc.resolve(field.Dict.get('Parent')) as PdfDict;
      parent.set('V', field.Dict.get('V')!);
      field.Dict.delete('V');
    }
    const [copy] = doc.FillFormRecords([{ 'team.first': null }], { keepFields: names(doc) });
    expect(reopen(copy).Form.Fields.map(f => f.Value)).toEqual(['', 'Red']);
  });

  it('combines in row order and isolates retained fields even when a suffix is occupied', () => {
    const template = buildFormTemplate();
    template.Form.AddTextField({ name: 'client.note_2', page: 2, rect: [20, 600, 200, 625], value: 'Second label' });
    const output = reopen(template.FillFormRecords(rows, {
      output: 'combined', keepFields: ['client.note', 'client.note_2'],
    }));
    expect(output.Pages).toHaveLength(4);
    expect(output.Pages[0].GetText()).toContain('Ada');
    expect(output.Pages[2].GetText()).toContain('Ben');
    expect(names(output)).toEqual(['client.note', 'client.note_2', 'client.note_3', 'client.note_2_2']);
    const second = output.Form.Get('client.note_3')!;
    expect(second.Value).toBe('Second');
    expect(second.Widgets[0]).toBe(output.Pages[3].Annotations[0].Dict);
    second.Value = 'Edited';
    const again = reopen(output);
    expect(again.Form.Get('client.note')!.Value).toBe('First');
    expect(again.Form.Get('client.note_3')!.Value).toBe('Edited');
  });

  it('removes stale rich text when replacing or clearing a plain value', () => {
    const template = Document.New(PageFormat.Letter);
    template.Form.AddTextField({ name: 'rich', page: 1, rect: [10, 10, 250, 40], value: 'Old',
      richText: true, richTextValue: '<body><p>Old</p></body>' });
    const result = template.FillFormRecords([{ rich: 'New' }, { rich: null }], { output: 'combined' });
    const doc = reopen(result);
    expect(names(doc)).toEqual([]);
    expect(doc.Pages[0].GetText()).toContain('New');
    expect(doc.Pages[1].GetText()).toBe('');
  });

  it('refuses a combined result that would silently lose a retained field', () => {
    const doc = buildFormTemplate();
    doc.Pages[1].Dict.delete('Annots'); // client.note is still in /Fields but has no copied widget
    expect(() => doc.FillFormRecords(rows, { output: 'combined', keepFields: ['client.note'] }))
      .toThrow(UnsupportedFeatureError);
  });

  it('rejects duplicate template names and ignores inherited record properties', () => {
    const doc = buildFormTemplate();
    const record = Object.create({ paid: false });
    const [copy] = doc.FillFormRecords([record], { keepFields: ['paid'] });
    expect(reopen(copy).Form.Get('paid')!.Value).toBe(true);
    doc.Form.Get('client.note')!.Dict.set('T', doc.Form.Get('client.name')!.Dict.get('T')!);
    expect(() => doc.FillFormRecords(rows)).toThrow(/ambiguous.*client.name/);
  });

  it('reports the failing row and field, stops consuming records and leaves the template unchanged', () => {
    const template = buildFormTemplate();
    let closed = false;
    function* records() {
      try {
        yield rows[0];
        yield { 'client.name': 'Bad row', paid: 'not a boolean' };
        throw new Error('read past invalid row');
      } finally { closed = true; }
    }
    const output = template.FillFormRecords(records());
    expect(reopen(output.next().value!).Pages[0].GetText()).toContain('Ada');
    expect(() => output.next()).toThrow(/record 2.*paid/i);
    expect(closed).toBe(true);
    expect(template.Form.Get('client.name')!.Value).toBe('Template name');
    expect(() => template.FillFormRecords(rows, { keepFields: ['typo'] })).toThrow(/typo/);
    expect(() => template.FillFormRecords(rows, { output: 'invalid' as never })).toThrow(TypeError);
    expect(() => template.FillFormRecords([{ paid: 1 }], { output: 'combined' })).toThrow(/record 1.*paid/i);
    expect(() => template.FillFormRecords([{ 'client.name': NaN }], { output: 'combined' })).toThrow(RangeError);
  });

  it('honors validation enabled on the template and never edits a signed template', async () => {
    const doc = buildFormTemplate();
    doc.Form.Get('client.note')!.SetActions({
      validate: { type: 'javascript', script: 'AFRange_Validate(true, 0, true, 10);' },
    });
    doc.Form.EnforceRules = true;
    expect(() => doc.FillFormRecords([{ 'client.note': 12 }], { output: 'combined' })).toThrow(/client.note/);
    const signer = buildSigner();
    await doc.Sign({ certificate: signer.certificate, privateKey: signer.privateKey }, {});
    expect(() => doc.FillFormRecords(rows)).toThrow(UnsupportedFeatureError);
    expect(() => reopen(doc).FillFormRecords(rows)).toThrow(UnsupportedFeatureError);
  });

  it('handles empty batches and rejects templates without usable AcroForm fields', () => {
    const template = buildFormTemplate();
    expect([...template.FillFormRecords([])]).toEqual([]);
    expect(template.FillFormRecords([], { output: 'combined' }).Pages).toHaveLength(0);
    expect(() => Document.New(PageFormat.Letter).FillFormRecords([{}])).toThrow(UnsupportedFeatureError);
    const xfa = Document.Open(buildXfaPdf({ template: POSITIONED_TEMPLATE, acroFieldObjects: ['{HYBRID}'] }));
    expect(() => xfa.FillFormRecords([{}])).toThrow(UnsupportedFeatureError);
  });
});
