import { describe, expect, it } from 'vitest';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Document, UnsupportedFeatureError, type ButtonField, type Field, type Rect } from '../src/index.js';
import { isStream, isString, name, type PdfDict, type PdfObject } from '../src/types.js';
import { FileByteSource, streamByteRange } from '../src/bytesource.js';
import { buildFormPdf } from './helpers/build-form-pdf.js';

const rect: Rect = [10, 20, 180, 50];
const here = { page: 1, rect };
const dest = { ...here, name: 'client.copy' };
const text = (s: string) => ({ kind: 'string' as const, bytes: Buffer.from(s) });
function blank() {
  const d = Document.New();
  d.AddPage();
  return d;
}
function appearance(doc: Document, field: Field) {
  const ap = doc.resolve(field.Widgets[0].get('AP')) as PdfDict;
  const stream = doc.resolve(ap.get('N'));
  if (!isStream(stream)) throw new Error('missing normal appearance');
  return stream;
}
function fonts(doc: Document, resources: PdfObject | undefined) {
  return doc.resolve((doc.resolve(resources) as PdfDict).get('Font')) as PdfDict;
}
function courier(doc: Document) {
  const table = fonts(doc, doc.Form.Dict!.get('DR'));
  (doc.resolve(table.get('Helv')) as PdfDict).set('BaseFont', name('Courier'));
  doc.Form.Dict!.set('DA', text('/Helv 10 Tf 0 g'));
}

describe('Form.CloneField', () => {
  it('creates an independent nested sibling in place without duplicating pages or default fonts', () => {
    const doc = blank(), form = doc.Form;
    const field = form.AddTextField({ ...here, name: 'client.name', required: true, value: 'Ada' });
    const cached = doc.Form;
    const copy = form.CloneField(field, { ...dest, rect: [20, 70, 220, 100] });
    expect(copy.Dict).not.toBe(field.Dict);
    expect(copy.Widgets[0]).not.toBe(field.Widgets[0]);
    expect(cached.Get(dest.name)!.Dict).toBe(copy.Dict);
    expect(copy.Value).toBe('Ada');
    expect(copy.Required).toBe(true);
    copy.Value = 'Bea';
    expect(field.Value).toBe('Ada');
    expect(fonts(doc, form.Dict!.get('DR')).size).toBe(1);
    const out = Document.Open(doc.Save());
    expect(out.Pages).toHaveLength(1);
    expect(out.Form.Fields.map(f => f.Value)).toEqual(['Ada', 'Bea']);
    expect(out.Pages[0].SearchAnnotations('Bea')).toHaveLength(1);
  });

  it('brings one text field and its font from a closed file, including the original and regenerated appearances', () => {
    const src = blank(), target = blank();
    src.Form.AddTextField({ ...here, name: 'other', value: 'SECRET-UNSELECTED' });
    const field = src.Form.AddTextField({ ...here, name: 'person.name', value: 'Ada' });
    field.Dict.delete('DA');
    courier(src);
    appearance(src, field).dict.delete('Resources');
    target.Form.AddTextField({ ...here, name: 'client.id', value: '123' });
    const dir = mkdtempSync(join(tmpdir(), 'clone-field-'));
    try {
      const file = join(dir, 'template.pdf');
      writeFileSync(file, src.Save());
      // Force file-backed streams even for a small template.
      const input = Document.openMergeInput(file, {});
      try {
        const selected = input.Form.Get('person.name')!;
        expect(streamByteRange(appearance(input, selected)).buf).toBeInstanceOf(FileByteSource);
        target.Form.CloneField(selected, dest);
      } finally { input.Close(); }
    } finally { rmSync(dir, { recursive: true, force: true }); }
    const bytes = target.Save();
    expect(Buffer.from(bytes).includes('SECRET-UNSELECTED')).toBe(false);
    const out = Document.Open(bytes), copy = out.Form.Get(dest.name)!;
    expect(out.Form.Fields.map(f => f.FullName)).toEqual(['client.id', dest.name]);
    expect(out.Pages).toHaveLength(1);
    const local = fonts(out, appearance(out, copy).dict.get('Resources'));
    expect((out.resolve(local.get('Helv')) as PdfDict).get('BaseFont')).toEqual(name('Courier'));
    copy.Value = 'Grace';
    out.Form.Get('client.id')!.Value = '234';
    const saved = Document.Open(out.Save());
    for (const [i, f] of saved.Form.Fields.entries()) {
      const table = fonts(saved, appearance(saved, f).dict.get('Resources'));
      const font = saved.resolve([...table.values()][0]) as PdfDict;
      expect(font.get('BaseFont')).toEqual(name(i ? 'Courier' : 'Helvetica'));
    }
    expect(saved.Pages[0].SearchAnnotations('Grace')).toHaveLength(1);
  });

  it('materializes inherited settings in a new form and respects the visual crop frame', () => {
    const src = Document.Open(buildFormPdf()), target = blank();
    target.Pages[0].CropBox = [10, 20, 210, 320];
    target.Pages[0].Rotate = 90;
    const field = src.Form.Get('parent.child')!;
    const parent = src.resolve(field.Dict.get('Parent')) as PdfDict;
    parent.set('Ff', 2);
    parent.set('MaxLen', 40);
    target.Form.CloneField(field, { ...dest, space: 'visual' });
    const out = Document.Open(target.Save());
    const [hit] = out.Form.FindWidgets(1, rect, { space: 'visual' });
    expect(hit.field).toMatchObject({ FullName: dest.name, Value: 'inherited', Required: true });
    expect(hit.field.Dict.get('MaxLen')).toBe(40);
    expect(hit.widget.get('Rect')).toEqual([160, 30, 190, 200]);
    expect(out.resolve(hit.widget.get('P'))).toBe(out.Pages[0].Dict);
    expect(out.resolve(hit.widget.get('Parent'))).toBe(hit.field.Dict);
    expect(out.Pages[0].SearchAnnotations('inherited')).toHaveLength(1);
  });

  it('selects one checkbox widget with its own export and leaves tags and other widgets behind', () => {
    const src = blank(), target = blank();
    const box = src.Form.AddCheckbox({ ...here, name: 'opt', checked: true, exportValue: 'Agree' });
    const second = box.AttachWidget(here);
    second.set('StructParent', 42);
    second.set('F', 6);
    box.Dict.set('Opt', [text('first'), text('second')]);
    courier(src);
    target.Form.AddTextField({ ...here, name: 'existing' });
    const before = src.Save();
    const copy = target.Form.CloneField(box, { ...dest, widget: second });
    expect(copy.Widgets).toHaveLength(1);
    expect(copy.Widgets[0].has('StructParent')).toBe(false);
    expect(copy.Widgets[0].get('F')).toBe(6);
    expect(copy.Widgets[0].get('AS')).toEqual(name('Agree'));
    expect(copy.Options).toEqual(['second']);
    copy.Value = false;
    expect(src.Save()).toEqual(before);
    src.Close();
    const out = Document.Open(target.Save()).Form.Get(dest.name)!;
    expect(out.Value).toBe(false);
    out.Value = true;
    expect(out.Widgets[0].get('AS')).toEqual(name('Agree'));
  });

  it('detaches choice options, multiple selections, source bytes and indices', () => {
    const src = blank(), target = blank();
    const field = src.Form.AddListBox({ ...here, name: 'colors', multiSelect: true,
      options: ['red', 'green', 'blue'], value: ['red', 'blue'] });
    courier(src);
    target.Form.AddTextField({ ...here, name: 'existing' });
    const copy = target.Form.CloneField(field, dest);
    const first = (field.Dict.get('Opt') as PdfObject[])[0];
    if (isString(first)) first.bytes.fill(0);
    expect(copy.Options).toEqual(['red', 'green', 'blue']);
    expect(copy.Value).toEqual(['red', 'blue']);
    expect(copy.Dict.get('I')).toEqual([0, 2]);
    copy.Value = ['green'];
    src.Close();
    const out = Document.Open(target.Save()).Form.Get(dest.name)!;
    expect(out.Value).toEqual(['green']);
    expect(out.Dict.has('I')).toBe(false);
    expect(out.Options).toEqual(['red', 'green', 'blue']);
  });

  it('projects calculation order, linked actions and self references onto the selected field only', () => {
    const src = blank(), target = blank();
    const f = src.Form.AddTextField({ ...here, name: 'old', actions: {
      calculate: { type: 'javascript', script: 'AFSimple_Calculate("SUM", ["old", "other"]);' },
      validate: { type: 'reset', fields: ['old', 'other'] },
      format: { type: 'goto', page: 1 },
    } });
    src.Form.AddTextField({ ...here, name: 'other' });
    src.Form.Dict!.set('CO', src.Form.Dict!.get('Fields')!);
    target.AddPage();
    target.Form.CloneField(f, { ...dest, page: 2 });
    const out = Document.Open(target.Save()), copy = out.Form.Get(dest.name)!;
    expect(copy.Actions.validate).toMatchObject({ fields: [dest.name] });
    expect(copy.Actions.calculate).toMatchObject({ script: 'AFSimple_Calculate("SUM", ["client.copy"]);' });
    expect(copy.Actions.format).toMatchObject({ page: 2 });
    const order = out.resolve(out.Form.Dict!.get('CO')) as PdfObject[];
    expect(order).toHaveLength(1);
    expect(out.resolve(order[0])).toBe(copy.Dict);
    expect(f.Actions.validate).toMatchObject({ fields: ['old', 'other'] });
  });

  it('keeps other local targets when cloning a button in the same form', () => {
    const doc = blank();
    doc.Form.AddTextField({ ...here, name: 'other' });
    const btn = doc.Form.AddPushButton({ ...here, name: 'send',
      action: { type: 'submit', url: 'https://example.org/', fields: ['send', 'other'] } });
    doc.Form.CloneField(btn, dest);
    const copy = Document.Open(doc.Save()).Form.Get(dest.name) as ButtonField;
    expect(copy.Action).toMatchObject({ type: 'submit', fields: [dest.name, 'other'] });
  });

  it('rebinds chained visibility actions without capturing an unrelated destination field', () => {
    const src = blank(), target = blank();
    target.Form.AddTextField({ ...here, name: 'other' });
    const f = src.Form.AddPushButton({ ...here, name: 'send',
      action: { type: 'hide', targets: ['send', 'other'] } });
    const action = src.resolve(f.Dict.get('A')) as PdfDict;
    action.set('Next', new Map<string, PdfObject>([['S', name('ResetForm')], ['Fields', [text('send')]]]));
    target.Form.CloneField(f, dest);
    const out = Document.Open(target.Save());
    const button = out.Form.Get(dest.name) as ButtonField;
    expect(button.Action).toMatchObject({ type: 'hide', targets: [dest.name] });
    const hide = out.resolve(button.Widgets[0].get('A')) as PdfDict;
    const next = out.resolve(hide.get('Next')) as PdfDict;
    const entries = out.resolve(next.get('Fields')) as PdfObject[];
    expect(isString(entries[0]) && Buffer.from(entries[0].bytes).toString()).toBe(dest.name);
  });

  it('rejects a flat dotted name collision and rolls back a late failure after copying resources', () => {
    const src = blank(), target = blank();
    const f = src.Form.AddTextField({ ...here, name: 'source' });
    const other = target.Form.AddTextField({ ...here, name: 'other' });
    other.Dict.set('T', text(dest.name));
    const before = target.Save(), count = [...target.objectEntries()].length;
    expect(() => target.Form.CloneField(f, dest)).toThrow(RangeError);
    const tiny: Rect = [1, 1, 1.0001, 2];
    expect(() => target.Form.CloneField(f, { ...dest, name: 'a.b.c', rect: tiny })).toThrow(RangeError);
    expect([...target.objectEntries()]).toHaveLength(count);
    expect(target.Save()).toEqual(before);
  });

  it('rejects live signatures, radio groups, stale handles and bad destinations before publishing anything', () => {
    const src = blank(), target = blank();
    const f = src.Form.AddTextField({ ...here, name: 'source' });
    const sig = src.Form.AddSignatureField({ ...here, name: 'sig' });
    sig.Dict.set('V', new Map<string, PdfObject>([['Type', name('Sig')], ['Contents', text('signed')]]));
    const radio = src.Form.AddRadioGroup({ name: 'radio', options: [{ ...here, export: 'a' }, { ...here, export: 'b' }] });
    target.Form.AddTextField({ ...dest });
    const before = target.Save(), count = [...target.objectEntries()].length;
    const form = target.Form;
    for (const s of [sig, radio]) expect(() => form.CloneField(s, { ...here, name: 'fresh' })).toThrow(UnsupportedFeatureError);
    for (const bad of [dest.name, 'client', 'client.copy.x', 'a..b', 'x\n']) {
      expect(() => form.CloneField(f, { ...here, name: bad })).toThrow();
    }
    const fresh = { ...here, name: 'new.branch.field' };
    expect(() => form.CloneField(f, { ...fresh, page: 2 })).toThrow(RangeError);
    expect(() => form.CloneField(f, { ...fresh, rect: [1, 2, 1, 4] })).toThrow(RangeError);
    expect(() => form.CloneField(f, { ...fresh, widget: sig.Dict })).toThrow(RangeError);
    src.Form.RemoveField(f);
    expect(() => form.CloneField(f, fresh)).toThrow(RangeError);
    expect([...target.objectEntries()]).toHaveLength(count);
    expect(target.Save()).toEqual(before);
  });
});
