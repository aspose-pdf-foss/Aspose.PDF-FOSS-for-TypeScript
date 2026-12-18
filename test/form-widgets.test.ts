import { describe, expect, it } from 'vitest';
import { Document, UnsupportedFeatureError } from '../src/index.js';
import { isRef, name, type PdfDict, type PdfObject } from '../src/types.js';
import { annotationObjects } from '../src/structwrite.js';
import { buildFormPdf } from './helpers/build-form-pdf.js';
import { buildSharedWidgetPdf } from './helpers/build-shared-widget-pdf.js';

const first = { page: 1, rect: [10, 10, 210, 40] as [number, number, number, number] };
const second = { page: 2, rect: [20, 50, 180, 90] as [number, number, number, number] };

function template() {
  const doc = Document.New();
  doc.AddPage();
  doc.AddPage();
  return doc;
}

function sharedText() {
  const doc = template();
  const form = doc.Form;
  const field = form.AddTextField({ ...first, name: 'client.name', value: 'Ada' });
  return { doc, form, field };
}

describe('shared field widgets', () => {
  it('repairs missing appearance and page links on an imported survivor', () => {
    const doc = Document.Open(buildSharedWidgetPdf());
    const field = doc.Form.Get('name')!;
    const removed = field.Widgets[0];
    expect(field.DetachWidget(removed)).toBe(true);
    expect(removed.has('Parent')).toBe(false);
    const out = Document.Open(doc.Save());
    const [survivor] = out.Form.Get('name')!.Widgets;
    expect(out.Pages[1].SearchAnnotations('Bob')).toHaveLength(1);
    expect(out.resolve(survivor.get('P'))).toBe(out.Pages[1].Dict);
    expect(out.Pages[0].Annotations).toHaveLength(5);
  });

  it('refuses a widget shared by two field trees without changing either', () => {
    const doc = Document.Open(buildSharedWidgetPdf());
    const field = doc.Form.Get('name')!;
    const other = doc.Form.Get('size')!;
    other.Dict.set('Kids', field.Dict.get('Kids')!);
    const before = doc.Save();
    expect(() => field.DetachWidget(field.Widgets[0])).toThrow(UnsupportedFeatureError);
    expect(doc.Save()).toEqual(before);
  });

  it('rolls back allocations when the imported barcode value cannot be drawn', () => {
    const doc = template();
    const field = doc.Form.AddBarcodeField({ ...first, name: 'code', symbology: 'qr', encoding: 'value' });
    field.Dict.set('V', { kind: 'string', bytes: new Uint8Array(10000).fill(65) });
    const before = doc.Save();
    const count = [...doc.objectEntries()].length;
    expect(() => field.AttachWidget(second)).toThrow(UnsupportedFeatureError);
    expect([...doc.objectEntries()]).toHaveLength(count);
    expect(doc.Save()).toEqual(before);
  });

  it('keeps field actions on the parent and pointer actions on both widgets', () => {
    const { field } = sharedText();
    const action = new Map<string, PdfObject>([['S', name('ResetForm')]]);
    field.Dict.set('AA', new Map([['K', action], ['U', action]]));
    field.AttachWidget(second);
    expect([...(field.Dict.get('AA') as PdfDict).keys()]).toEqual(['K']);
    for (const widget of field.Widgets)
      expect([...(widget.get('AA') as PdfDict).keys()]).toEqual(['U']);
  });

  it('keeps the field, its ancestor and calculation order while promoting a merged widget', () => {
    const { doc, form, field } = sharedText();
    const parent = doc.resolve(field.Dict.get('Parent')) as PdfDict;
    const fieldRef = (doc.resolve(parent.get('Kids')) as PdfObject[])[0];
    form.Dict!.set('CO', [fieldRef]);
    const added = field.AttachWidget(second);
    expect(form.Get('client.name')!.Widgets).toEqual([field.Widgets[0], added]);
    expect(doc.resolve(fieldRef)).toBe(field.Dict);
    expect(doc.resolve(field.Dict.get('Parent'))).toBe(parent);
    for (const key of ['P', 'Subtype', 'Rect', 'AP']) expect(field.Dict.has(key)).toBe(false);
    expect(doc.Pages.map(p => p.SearchAnnotations('Ada').length)).toEqual([1, 1]);
    field.Value = 'Grace';
    const out = Document.Open(doc.Save());
    const live = out.Form.Get('client.name')!;
    expect(out.Form.Fields).toHaveLength(1);
    expect(live.Value).toBe('Grace');
    expect(out.resolve((out.Form.Dict!.get('CO') as PdfObject[])[0])).toBe(live.Dict);
    expect(live.Widgets).toHaveLength(2);
    for (const [i, widget] of live.Widgets.entries()) {
      const page = out.Pages[i];
      expect(page.Annotations[0].Dict).toBe(widget);
      expect(out.resolve(widget.get('Parent'))).toBe(live.Dict);
      expect(out.resolve(widget.get('P'))).toBe(page.Dict);
      expect(widget.has('V') || widget.has('T')).toBe(false);
      expect(widget.get('Rect')).toEqual([first, second][i].rect);
      expect(page.SearchAnnotations('Grace')).toHaveLength(1);
      expect(page.SearchAnnotations('Ada')).toHaveLength(0);
    }
  });

  it('recovers the page from Annots when P is missing and displays the inherited value', () => {
    const doc = Document.Open(buildFormPdf());
    doc.AddPage();
    const field = doc.Form.Get('parent.child')!;
    field.AttachWidget(second);
    const out = Document.Open(doc.Save());
    const live = out.Form.Get('parent.child')!;
    expect(live.Dict.has('V')).toBe(false);
    expect(live.Value).toBe('inherited');
    expect(out.Pages.map(p => p.SearchAnnotations('inherited').length)).toEqual([1, 1]);
    expect(out.resolve(live.Widgets[0].get('P'))).toBe(out.Pages[0].Dict);
  });

  it('edits indirect Kids and Annots in place, including several widgets on the same page', () => {
    const { doc, field } = sharedText();
    field.AttachWidget(second);
    const kids = doc.allocObject(field.Dict.get('Kids')!);
    field.Dict.set('Kids', kids);
    const page = doc.Pages[1];
    const annots = doc.allocObject(page.Dict.get('Annots')!);
    page.Dict.set('Annots', annots);
    const out = Document.Open(doc.Save());
    const live = out.Form.Get('client.name')!;
    const extra = live.AttachWidget({ ...first, page: 2 });
    expect(live.DetachWidget(live.Widgets[1])).toBe(true);
    expect(live.Widgets[1]).toBe(extra);
    expect(isRef(live.Dict.get('Kids'))).toBe(true);
    expect(isRef(out.Pages[1].Dict.get('Annots'))).toBe(true);
    expect(out.Pages[1].Annotations.map(a => a.Rect)).toEqual([first.rect]);
    expect(live.DetachWidget(live.Widgets[0])).toBe(true);
    live.Value = 'Survivor';
    const result = Document.Open(out.Save());
    expect(result.Pages.map(p => p.Annotations.length)).toEqual([0, 1]);
    expect(result.Pages[1].SearchAnnotations('Survivor')).toHaveLength(1);
    expect(result.Form.Get('client.name')!.Widgets).toHaveLength(1);
  });

  it('refuses the last widget and ignores stale or unrelated widgets', () => {
    const { doc, form, field } = sharedText();
    const other = form.AddTextField({ ...second, name: 'other' });
    const extra = field.AttachWidget(second);
    expect(field.DetachWidget(extra)).toBe(true);
    const before = doc.Save();
    expect(field.DetachWidget(extra)).toBe(false);
    expect(field.DetachWidget(other.Widgets[0])).toBe(false);
    expect(() => field.DetachWidget(field.Widgets[0])).toThrow(RangeError);
    expect(doc.Save()).toEqual(before);
    expect(form.RemoveField(field)).toBe(true);
    expect(() => field.AttachWidget(first)).toThrow(RangeError);
    expect(doc.Pages.map(p => p.Annotations.length)).toEqual([0, 1]);
  });

  it('retains the original structure link without duplicating it on the new page', () => {
    const { doc, field } = sharedText();
    const tag = doc.CreateStructTree().Append('Form');
    tag.AddAnnotation(doc.Pages[0].Annotations[0]);
    const added = field.AttachWidget(second);
    expect(annotationObjects(doc, tag.Dict)[0]).toBe(field.Widgets[0]);
    expect(field.Widgets[0].has('StructParent')).toBe(true);
    expect(added.has('StructParent')).toBe(false);
    field.DetachWidget(field.Widgets[0]);
    expect(annotationObjects(doc, tag.Dict)).toHaveLength(0);
  });

  it('retains a custom checkbox state, even when initially unchecked', () => {
    const doc = template();
    const field = doc.Form.AddCheckbox({ ...first, name: 'ok', exportValue: 'Accepted' });
    const extra = field.AttachWidget(second);
    expect(extra.get('AS')).toEqual(name('Off'));
    field.Value = true;
    const out = Document.Open(doc.Save());
    const live = out.Form.Get('ok')!;
    expect(live.Value).toBe(true);
    expect(live.Options).toEqual(['Accepted']);
    for (const w of live.Widgets) {
      expect(w.get('AS')).toEqual(name('Accepted'));
      const ap = out.resolve(w.get('AP')) as PdfDict;
      expect((out.resolve(ap.get('N')) as PdfDict).has('Accepted')).toBe(true);
    }
    live.DetachWidget(live.Widgets[0]);
    live.Value = false;
    expect(live.Widgets[0].get('AS')).toEqual(name('Off'));
  });

  it('keeps indexed checkbox exports aligned when the first appearance is removed', () => {
    const doc = template();
    const field = doc.Form.AddCheckbox({ ...first, name: 'ok', checked: true, exportValue: '0' });
    field.Dict.set('Opt', [{ kind: 'string', bytes: new TextEncoder().encode('Accept') }]);
    field.AttachWidget(second);
    expect(field.Dict.get('Opt')).toHaveLength(2);
    field.DetachWidget(field.Widgets[0]);
    const live = Document.Open(doc.Save()).Form.Get('ok')!;
    expect(live.Dict.get('Opt')).toHaveLength(1);
    expect(live.Options).toEqual(['Accept']);
    expect(live.Widgets[0].get('AS')).toEqual(name('0'));
  });

  it('treats a merged widget with an empty Kids array as the original appearance', () => {
    const { doc, field } = sharedText();
    field.Dict.set('Kids', doc.allocObject([]));
    field.AttachWidget(second);
    field.Value = 'Both';
    const out = Document.Open(doc.Save());
    const live = out.Form.Get('client.name')!;
    expect(live.Widgets).toHaveLength(2);
    expect(isRef(live.Dict.get('Kids'))).toBe(true);
    expect(out.Pages.map(p => p.SearchAnnotations('Both').length)).toEqual([1, 1]);
  });

  it('renders choice display labels and preserves button actions and captions', () => {
    const doc = template();
    const choice = doc.Form.AddComboBox({ ...first, name: 'city', value: 'LDN',
      options: [{ export: 'LDN', display: 'London' }] });
    choice.AttachWidget(second);
    const button = doc.Form.AddPushButton({ ...first, name: 'go', caption: 'Visit',
      action: { type: 'uri', uri: 'https://example.org/' } });
    button.AttachWidget(second);
    button.DetachWidget(button.Widgets[0]);
    const out = Document.Open(doc.Save());
    expect(out.Pages[1].SearchAnnotations('London')).toHaveLength(1);
    expect(out.Pages[1].SearchAnnotations('Visit')).toHaveLength(1);
    expect(out.Form.Get('go')!.Widgets[0].has('A')).toBe(true);
  });

  it('rejects invalid placement, ambiguous ownership and unsupported fields before publishing edits', () => {
    const { doc, field } = sharedText();
    const before = doc.Save();
    const count = [...doc.objectEntries()].length;
    expect(() => field.AttachWidget({ ...second, page: 3 })).toThrow(RangeError);
    expect(() => field.AttachWidget({ page: 1, rect: [0, 0, 0, 10] })).toThrow(RangeError);
    expect(() => field.AttachWidget({ page: 2, rect: [1, NaN, 2, 4] })).toThrow(TypeError);
    expect(() => field.DetachWidget(field.Dict)).toThrow(RangeError);
    expect([...doc.objectEntries()]).toHaveLength(count);
    expect(doc.Save()).toEqual(before);
    doc.Pages[1].Dict.set('Annots', [...doc.Pages[0].Dict.get('Annots') as PdfObject[]]);
    const broken = doc.Save();
    expect(() => field.AttachWidget(second)).toThrow(UnsupportedFeatureError);
    expect(doc.Save()).toEqual(broken);
    const fixture = Document.Open(buildFormPdf());
    const bytes = fixture.Save();
    for (const key of ['color', 'sig']) {
      const unsupported = fixture.Form.Get(key)!;
      expect(() => unsupported.AttachWidget(first)).toThrow(UnsupportedFeatureError);
      expect(() => unsupported.DetachWidget(unsupported.Widgets[0])).toThrow(UnsupportedFeatureError);
    }
    expect(fixture.Save()).toEqual(bytes);
  });
});
