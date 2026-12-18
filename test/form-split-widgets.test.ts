import { describe, expect, it } from 'vitest';
import { Document, TextField, UnsupportedFeatureError, type Field } from '../src/index.js';
import { isRef, name, type PdfDict, type PdfObject } from '../src/types.js';
import { annotationObjects } from '../src/structwrite.js';
import { buildFormPdf } from './helpers/build-form-pdf.js';
import { buildSharedWidgetPdf } from './helpers/build-shared-widget-pdf.js';

const first = { page: 1, rect: [10, 10, 210, 40] as [number, number, number, number] };
const second = { page: 2, rect: [20, 200, 190, 230] as [number, number, number, number] };
const pdfString = (value: string): PdfObject => ({ kind: 'string', bytes: new TextEncoder().encode(value) });

function template() {
  const doc = Document.New();
  doc.AddPage();
  doc.AddPage();
  return doc;
}

function shared() {
  const doc = template();
  const field = doc.Form.AddTextField({ ...first, name: 'client.name', value: 'Ada' });
  field.AttachWidget(second);
  return { doc, field };
}

function checkLinks(doc: Document, field: Field, pages: number[]) {
  const kids = doc.resolve(field.Dict.get('Kids')) as PdfObject[];
  expect(kids).toHaveLength(pages.length);
  for (const [i, pageNumber] of pages.entries()) {
    const page = doc.Pages[pageNumber - 1];
    const widget = field.Widgets[i];
    expect(isRef(kids[i])).toBe(true);
    expect(doc.resolve(kids[i])).toBe(widget);
    expect(doc.resolve(widget.get('Parent'))).toBe(field.Dict);
    expect(doc.resolve(widget.get('P'))).toBe(page.Dict);
    expect(widget.has('V') || widget.has('T')).toBe(false);
    const annots = doc.resolve(page.Dict.get('Annots')) as PdfObject[];
    expect(annots.filter(raw => doc.resolve(raw) === widget)).toEqual([kids[i]]);
  }
}

describe('Form.SplitWidgets', () => {
  it('rebuilds stale text appearances against the current value on both sides', () => {
    const { doc, field } = shared();
    field.Dict.set('V', pdfString('Latest'));
    doc.Form.SplitWidgets(field, 2);
    const out = Document.Open(doc.Save());
    expect(out.Pages.map(p => p.SearchAnnotations('Latest').length)).toEqual([1, 1]);
    expect(out.Pages.map(p => p.SearchAnnotations('Ada').length)).toEqual([0, 0]);
  });

  it('maps a checked value to the on-state of its new widget', () => {
    const doc = template();
    const box = doc.Form.AddCheckbox({ ...first, name: 'ok', checked: true, exportValue: 'A' });
    const moved = box.AttachWidget(second);
    const ap = doc.resolve(moved.get('AP')) as PdfDict;
    const states = doc.resolve(ap.get('N')) as PdfDict;
    states.set('B', states.get('A')!);
    states.delete('A');
    moved.set('AS', name('B'));
    doc.Form.SplitWidgets('ok', 2);
    const [a, b] = Document.Open(doc.Save()).Form.Fields;
    expect(a.Dict.get('V')).toEqual(name('A'));
    expect(b.Dict.get('V')).toEqual(name('B'));
    expect(b.Widgets[0].get('AS')).toEqual(name('B'));
  });

  it('isolates shared checkbox artwork when restyling a split widget', () => {
    const doc = template();
    const box = doc.Form.AddCheckbox({ ...first, name: 'ok', checked: true });
    const moved = box.AttachWidget(second);
    const old = box.Widgets[0];
    moved.set('AP', old.get('AP')!);
    const states = () => doc.resolve((doc.resolve(old.get('AP')) as PdfDict).get('N')) as PdfDict;
    const before = states().get('Yes');
    const [copy] = doc.Form.SplitWidgets(box, 2);
    copy.SetStyle({ backgroundColor: [1, 0, 0] });
    expect(states().get('Yes')).toEqual(before);
  });

  it('keeps combo labels and choices independent', () => {
    const doc = template();
    const choice = doc.Form.AddComboBox({ ...first, name: 'city', value: 'LDN',
      options: [{ export: 'LDN', display: 'London' }, { export: 'PAR', display: 'Paris' }] });
    choice.AttachWidget(second);
    const [copy] = doc.Form.SplitWidgets('city', 2);
    copy.Value = 'PAR';
    const out = Document.Open(doc.Save());
    expect(out.Form.Fields.map(f => f.Value)).toEqual(['LDN', 'PAR']);
    expect(out.Pages.map(p => p.SearchAnnotations(/London|Paris/)[0].text)).toEqual(['London', 'Paris']);
  });

  it('creates an independent sibling and keeps existing field, widget and tag handles live', () => {
    const { doc, field } = shared();
    const held = doc.Form, form = doc.Form;
    const widget = field.Widgets[1];
    const tag = doc.CreateStructTree().Append('Form');
    tag.AddAnnotation(doc.Pages[1].Annotations[0]);
    const [separate] = form.SplitWidgets(field, 2);
    expect(separate).toBeInstanceOf(TextField);
    expect(separate.FullName).toBe('client.name_p2');
    expect(separate.Value).toBe('Ada');
    expect(separate.Widgets[0]).toBe(widget);
    expect(annotationObjects(doc, tag.Dict)).toEqual([widget]);
    expect(form.Get(separate.FullName)!.Dict).toBe(separate.Dict);
    expect(held.Get(separate.FullName)!.Dict).toBe(separate.Dict);
    expect(field.Widgets).toHaveLength(1);
    field.Value = 'Grace';
    separate.Value = 'Lin';
    const out = Document.Open(doc.Save());
    const [source, split] = out.Form.Fields;
    expect(out.Form.Fields.map(f => [f.FullName, f.Value])).toEqual([
      ['client.name', 'Grace'], ['client.name_p2', 'Lin'],
    ]);
    expect(out.resolve(split.Dict.get('Parent'))).toBe(out.resolve(source.Dict.get('Parent')));
    checkLinks(out, source, [1]);
    checkLinks(out, split, [2]);
    expect(out.Pages.map(p => p.SearchAnnotations('Grace').length)).toEqual([1, 0]);
    expect(out.Pages.map(p => p.SearchAnnotations('Lin').length)).toEqual([0, 1]);
    expect(out.Pages.map(p => p.SearchAnnotations('Ada').length)).toEqual([0, 0]);
  });

  it('uses Annots when P is missing, repairs missing appearances and preserves indirect arrays', () => {
    const doc = Document.Open(buildSharedWidgetPdf());
    const form = doc.Form;
    const source = form.Get('name')!;
    const roots = doc.resolve(form.Dict!.get('Fields')) as PdfObject[];
    form.Dict!.set('Fields', doc.allocObject(roots));
    const co = [roots[0]];
    form.Dict!.set('CO', doc.allocObject(co));
    const [split] = form.SplitWidgets('name', 1);
    expect(doc.resolve(co[0])).toBe(source.Dict);
    expect(doc.resolve(co[1])).toBe(split.Dict);
    expect(isRef(source.Dict.get('Kids'))).toBe(true);
    expect(isRef(form.Dict!.get('Fields'))).toBe(true);
    const out = Document.Open(doc.Save());
    checkLinks(out, out.Form.Get('name')!, [2]);
    checkLinks(out, out.Form.Get('name_p1')!, [1]);
    for (const page of out.Pages) {
      expect(isRef(page.Dict.get('Annots'))).toBe(true);
      expect(page.SearchAnnotations('Bob')).toHaveLength(1);
    }
  });

  it('skips occupied field and group names and splits every selected widget in Kids order', () => {
    const { doc, field } = shared();
    doc.AddPage();
    field.AttachWidget({ ...first, page: 2 });
    field.AttachWidget({ ...first, page: 3 });
    const form = doc.Form;
    form.AddTextField({ ...first, name: 'client.name_p2' });
    form.AddTextField({ ...first, name: 'client.name_p2_2.child' });
    const before = doc.Pages[1].Annotations.map(a => a.Dict);
    const made = form.SplitWidgets('client.name', 2);
    expect(made.map(f => f.FullName)).toEqual(['client.name_p2_3', 'client.name_p2_4']);
    expect(made.map(f => f.Widgets[0])).toEqual(before);
    expect(doc.Pages[1].Annotations.map(a => a.Dict)).toEqual(before);
    made[0].Value = 'First';
    made[1].Value = 'Second';
    field.Value = 'Shared';
    const out = Document.Open(doc.Save());
    checkLinks(out, out.Form.Get('client.name')!, [1, 3]);
    expect(out.Pages[1].SearchAnnotations(/First|Second/).map(m => m.text)).toEqual(['First', 'Second']);
    expect(out.Pages.map(p => p.SearchAnnotations('Shared').length)).toEqual([1, 0, 1]);
  });

  it('keeps the original name on the first widget when all are selected and a repeat is a no-op', () => {
    const { doc, field } = shared();
    field.DetachWidget(field.Widgets[1]);
    const added = field.AttachWidget({ ...second, page: 1 });
    const [split] = doc.Form.SplitWidgets(field, 1);
    expect(split.Widgets[0]).toBe(added);
    checkLinks(doc, field, [1]);
    const before = doc.Save();
    expect(doc.Form.SplitWidgets(field, 1)).toEqual([]);
    expect(doc.Form.SplitWidgets(field, 2)).toEqual([]);
    expect(doc.Save()).toEqual(before);
  });

  it('preserves inherited type, flags, value and length under the same ancestor', () => {
    const doc = Document.Open(buildFormPdf());
    doc.AddPage();
    const original = doc.Form.Get('parent.child')!;
    const parent = doc.resolve(original.Dict.get('Parent')) as PdfDict;
    parent.set('Ff', 2);
    parent.set('MaxLen', 24);
    parent.set('DA', pdfString('/Helv 13 Tf 0 g'));
    original.AttachWidget(second);
    const [copy] = doc.Form.SplitWidgets(original, 2);
    expect(copy.Value).toBe('inherited');
    expect(copy.Required).toBe(true);
    expect((copy as TextField).MaxLen).toBe(24);
    expect(copy.Dict.get('DA')).toEqual(parent.get('DA'));
    copy.Required = false;
    copy.Value = 'edited';
    const out = Document.Open(doc.Save());
    expect(out.Form.Get('parent.child')).toMatchObject({ Required: true, Value: 'inherited' });
    expect(out.Form.Get('parent.child_p2')).toMatchObject({ Required: false, Value: 'edited' });
  });

  it('partitions indexed checkbox exports, preserves state and lets each side toggle alone', () => {
    const doc = template();
    const box = doc.Form.AddCheckbox({ ...first, name: 'ok', checked: true, exportValue: '0' });
    box.AttachWidget(second);
    box.Dict.set('Opt', [pdfString('First'), pdfString('Second')]);
    const [copy] = doc.Form.SplitWidgets(box, 2);
    expect(box.Options).toEqual(['First']);
    expect(copy.Options).toEqual(['Second']);
    expect(copy.Widgets[0].get('AS')).toEqual(name('0'));
    copy.Value = false;
    const out = Document.Open(doc.Save());
    const [a, b] = out.Form.Fields;
    expect([a.Value, b.Value]).toEqual([true, false]);
    expect(a.Widgets[0].get('AS')).toEqual(name('0'));
    expect(b.Widgets[0].get('AS')).toEqual(name('Off'));
    for (const f of [a, b]) {
      const ap = out.resolve(f.Widgets[0].get('AP')) as PdfDict;
      expect((out.resolve(ap.get('N')) as PdfDict).has('0')).toBe(true);
    }
  });

  it('rejects groups, radios, absent fields and stale or foreign handles without writes', () => {
    const doc = Document.Open(buildFormPdf());
    const form = doc.Form;
    const foreign = Document.Open(buildFormPdf()).Form.Get('name')!;
    const before = doc.Save();
    expect(() => form.SplitWidgets('parent', 1)).toThrow(UnsupportedFeatureError);
    expect(() => form.SplitWidgets('color', 1)).toThrow(UnsupportedFeatureError);
    expect(() => form.SplitWidgets('sig', 1)).toThrow(UnsupportedFeatureError);
    expect(() => form.SplitWidgets('missing', 1)).toThrow(RangeError);
    expect(() => form.SplitWidgets(foreign, 1)).toThrow(RangeError);
    expect(() => form.SplitWidgets('name', 0)).toThrow(RangeError);
    expect(doc.Save()).toEqual(before);
    const stale = form.Get('name')!;
    form.RemoveField(stale);
    expect(() => form.SplitWidgets(stale, 1)).toThrow(RangeError);
  });

  it('rolls back the entire split if the last selected appearance cannot be generated', () => {
    const { doc, field } = shared();
    const bad = field.AttachWidget({ ...first, page: 2 });
    bad.delete('AP');
    bad.set('Rect', [1, 2, 1, 2]);
    const form = doc.Form;
    const before = doc.Save(), count = [...doc.objectEntries()].length;
    expect(() => form.SplitWidgets(field, 2)).toThrow(UnsupportedFeatureError);
    expect(form.Get('client.name_p2')).toBeUndefined();
    expect([...doc.objectEntries()]).toHaveLength(count);
    checkLinks(doc, field, [1, 2, 2]);
    expect(doc.Save()).toEqual(before);
  });
});
