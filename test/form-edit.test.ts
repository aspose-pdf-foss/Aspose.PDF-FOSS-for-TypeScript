import { describe, expect, it } from 'vitest';
import { Document, type Rect } from '../src/index.js';
import { name, isRef, type PdfDict, type PdfObject } from '../src/types.js';
import { encodePdfText } from '../src/metadata.js';
import { parseStandaloneAction } from '../src/actions.js';
import { annotationReferences } from '../src/structwrite.js';
import { worksheetCalculationAction } from '../src/xlsxformulaaction.js';
import { buildFormPdf } from './helpers/build-form-pdf.js';
import { buildSharedWidgetPdf } from './helpers/build-shared-widget-pdf.js';

const rect: Rect = [10, 20, 110, 50];
const here = { page: 1, rect };
const str = (v: string): PdfObject => ({ kind: 'string', bytes: encodePdfText(v) });
function template() {
  const doc = Document.New();
  doc.AddPage();
  doc.AddPage();
  return doc;
}

describe('Form.RenameField', () => {
  it('moves a shared terminal across groups, prunes empty ancestors and updates held handles', () => {
    const doc = template(), form = doc.Form;
    const field = form.AddTextField({ ...here, name: 'old.branch.id', value: 'A' });
    field.AttachWidget({ ...here, page: 2 });
    const cached = doc.Form, held = cached.Get('old.branch.id')!;
    const sibling = form.AddTextField({ ...here, name: 'client.extra' });
    const result = form.RenameField(field, 'client.顧客.id2');
    expect(result.field.Dict).toBe(field.Dict);
    expect(result.opaqueScripts).toBe(0);
    expect(field.Name).toBe('id2');
    expect(held.FullName).toBe('client.顧客.id2');
    expect(cached.Get('old.branch.id')).toBeUndefined();
    expect(cached.Get(held.FullName)!.Dict).toBe(held.Dict);
    expect(form.Get(sibling.FullName)!.Dict).toBe(sibling.Dict);
    held.Value = 'New';
    const out = Document.Open(doc.Save());
    expect(out.Form.Fields.map(f => f.FullName)).toEqual(['client.extra', 'client.顧客.id2']);
    const live = out.Form.Get('client.顧客.id2')!;
    const group = out.resolve(live.Dict.get('Parent')) as PdfDict;
    expect(out.resolve(group.get('Parent'))).toBe(out.resolve(out.Form.Get('client.extra')!.Dict.get('Parent')));
    for (const w of live.Widgets) expect(out.resolve(w.get('Parent'))).toBe(live.Dict);
    expect(out.Pages.map(p => p.SearchAnnotations('New').length)).toEqual([1, 1]);
  });

  it('carries inherited settings out of a group without losing the merged annotation', () => {
    const doc = Document.Open(buildFormPdf());
    const old = doc.Form.Get('parent.child')!;
    const parent = doc.resolve(old.Dict.get('Parent')) as PdfDict;
    parent.set('Ff', 2);
    parent.set('MaxLen', 40);
    doc.Form.RenameField('parent.child', 'top');
    const out = Document.Open(doc.Save());
    const f = out.Form.Get('top')!;
    expect(f).toMatchObject({ Type: 'text', Value: 'inherited', Required: true });
    expect(f.Dict.get('MaxLen')).toBe(40);
    expect(f.Dict.has('Parent')).toBe(false);
    expect(out.Pages[0].Annotations.some(a => a.Dict === f.Dict)).toBe(true);
    expect(out.Form.Get('parent')).toBeUndefined();
  });

  it('updates reset, submit, mixed Hide, unsigned locks and chains without changing unrelated operands', () => {
    const doc = template(), form = doc.Form;
    const field = form.AddTextField({ ...here, name: 'old', value: 'old' });
    const ref = (form.Dict!.get('Fields') as PdfObject[])[0];
    form.Dict!.set('CO', [ref]);
    const submit = form.AddPushButton({ ...here, name: 'send',
      action: { type: 'submit', url: 'https://example.org/', fields: ['old', 'older'] } });
    const action = doc.resolve(submit.Dict.get('A')) as PdfDict;
    const next = new Map<string, PdfObject>([['S', name('ResetForm')], ['Fields', [ref, str('old')]]]);
    action.set('Next', next);
    const link = doc.Pages[0].AddLink({ rect, action: { type: 'hide', targets: ['old', doc.Pages[0].Annotations[0]] } });
    const sig = form.AddSignatureField({ ...here, name: 'sig', lock: { action: 'include', fields: ['old'] } });
    form.RenameField('old', 'new');
    expect(field.Value).toBe('old');
    expect(parseStandaloneAction(doc, action)).toMatchObject({ fields: ['new', 'older'] });
    const entries = next.get('Fields') as PdfObject[];
    expect(entries[0]).toBe(ref);
    expect(entries[1]).toEqual(str('new'));
    expect(form.Dict!.get('CO')).toEqual([ref]);
    expect(link.Action).toMatchObject({ type: 'hide', targets: ['new', { Dict: field.Dict }] });
    const lock = doc.resolve(sig.Dict.get('Lock')) as PdfDict;
    expect(lock.get('Fields')).toEqual([str('new')]);
    const out = Document.Open(doc.Save());
    expect(out.Form.Get('new')!.Value).toBe('old');
  });

  it('rebinds known calculations and barcode dependencies while leaving opaque scripts intact', () => {
    const doc = template(), form = doc.Form;
    form.AddTextField({ ...here, name: 'old', value: '12' });
    const script = 'this.getField("old").value = 7;';
    const total = form.AddTextField({ ...here, name: 'total', actions: {
      calculate: { type: 'javascript', script: 'AFSimple_Calculate("SUM", ["old", "other"]);' },
      validate: { type: 'javascript', script },
    } });
    const sheet = form.AddTextField({ ...here, name: 'sheet', actions: {
      calculate: { type: 'javascript', script: worksheetCalculationAction('1', ['old', 'other']) },
    } });
    const tab = form.AddBarcodeField({ ...here, name: 'tab', fields: ['old'] });
    const json = form.AddBarcodeField({ ...here, name: 'json', encoding: 'json', fields: ['old'] });
    const report = form.RenameField('old', 'items.amount');
    expect(report.opaqueScripts).toBe(1);
    expect(total.Actions.validate).toEqual({ type: 'javascript', script });
    expect(total.Actions.calculate).toMatchObject({ script: 'AFSimple_Calculate("SUM", ["items.amount","other"]);' });
    expect(sheet.Actions.calculate).toMatchObject({ script: worksheetCalculationAction('1', ['items.amount', 'other']) });
    expect(tab.Actions.calculate).toMatchObject({ script: expect.stringContaining('"items.amount"') });
    expect(json.Dict.get('JSONBarcode')).toEqual([str('items.amount')]);
  });

  it('keeps the original defaults under a group with its own flags and text length limit', () => {
    const doc = template(), form = doc.Form;
    const sibling = form.AddTextField({ ...here, name: 'client.id' });
    const group = doc.resolve(sibling.Dict.get('Parent')) as PdfDict;
    group.set('Ff', 3);
    group.set('MaxLen', 2);
    form.AddTextField({ ...here, name: 'name', value: 'Ada' });
    form.RenameField('name', 'client.person.name');
    const out = Document.Open(doc.Save()).Form;
    const field = out.Get('client.person.name')!;
    expect(field.Required).toBe(false);
    expect(field.Dict.get('MaxLen')).toBe(0);
    expect(field.Value).toBe('Ada');
    expect(out.Get('client.id')!.Required).toBe(true);
  });

  it('reports a shared document script once and rejects ambiguous destination groups', () => {
    const doc = template(), form = doc.Form;
    const a = form.AddTextField({ ...here, name: 'a.x' });
    const b = form.AddTextField({ ...here, name: 'b.y' });
    const script = new Map<string, PdfObject>([['S', name('JavaScript')], ['JS', str('custom();')]]);
    const tree = new Map<string, PdfObject>([['Names', [str('one'), script, str('two'), script]]]);
    doc.catalog().set('Names', new Map([['JavaScript', tree]]));
    expect(form.RenameField(a, 'a.new').opaqueScripts).toBe(1);
    (doc.resolve(b.Dict.get('Parent')) as PdfDict).set('T', str('a'));
    const before = doc.Save();
    expect(() => form.RenameField(a, 'a.z')).toThrow(RangeError);
    expect(doc.Save()).toEqual(before);
  });

  it('rejects duplicate names, terminal prefixes and malformed names without changing actions or the tree', () => {
    const doc = template(), form = doc.Form;
    const f = form.AddTextField({ ...here, name: 'a.b' });
    form.AddTextField({ ...here, name: 'dest' });
    form.AddPushButton({ ...here, name: 'button', action: { type: 'reset', fields: ['a.b'] } });
    const before = doc.Save(), count = [...doc.objectEntries()].length;
    for (const bad of ['dest', 'dest.x', 'a', 'a.b.x', '', '.n', 'x..y', 'x.']) {
      expect(() => form.RenameField(f, bad)).toThrow();
      expect(f.FullName).toBe('a.b');
      expect([...doc.objectEntries()]).toHaveLength(count);
      expect(doc.Save()).toEqual(before);
    }
    const duplicate = form.AddTextField({ ...here, name: 'a.c' });
    duplicate.Dict.set('T', str('b'));
    const bytes = doc.Save();
    expect(() => form.RenameField('a.b', 'fresh')).toThrow(RangeError);
    expect(() => form.RenameField(f, 'fresh')).toThrow(RangeError);
    expect(doc.Save()).toEqual(bytes);
  });
});

describe('page-scoped widget editing', () => {
  it('distinguishes containment from positive-area overlap in page order', () => {
    const doc = template(), form = doc.Form;
    const a = form.AddTextField({ ...here, name: 'A' });
    a.AttachWidget({ ...here, page: 2 });
    const b = form.AddTextField({ ...here, name: 'B', rect: [100, 30, 180, 90] });
    form.AddTextField({ ...here, name: 'edge', rect: [110, 20, 200, 50] });
    expect(form.FindWidgets(1, rect).map(m => m.field.Name)).toEqual(['A']);
    const hits = form.FindWidgets(1, rect, { match: 'intersects' });
    expect(hits.map(m => m.field.Name)).toEqual(['A', 'B']);
    expect(hits[1].widget).toBe(b.Dict);
    expect(form.FindWidgets(2, rect)[0].widget).toBe(a.Widgets[1]);
    expect(() => form.FindWidgets(0, rect)).toThrow(RangeError);
    expect(() => form.FindWidgets(1, rect, { match: 'wrong' } as never)).toThrow(TypeError);
  });

  it.each([
    [0, [20, 40, 120, 70]], [90, [160, 30, 190, 130]],
    [180, [100, 270, 200, 300]], [270, [30, 210, 60, 310]],
  ] as const)('places and finds a visual rectangle at %i degrees with a nonzero crop origin', (rotate, expected) => {
    const doc = template(), page = doc.Pages[1];
    page.CropBox = [10, 20, 210, 320];
    page.Rotate = rotate;
    const field = doc.Form.AddTextField({ ...here, name: 'name', value: 'Visible' });
    const tag = doc.CreateStructTree().Append('Form');
    tag.AddAnnotation(doc.Pages[0].Annotations[0]);
    field.PlaceWidget(field.Widgets[0], { page: 2, rect, space: 'visual' });
    expect(doc.Pages[0].Annotations).toHaveLength(0);
    expect(page.Annotations[0].Rect).toEqual(expected);
    expect(doc.resolve(annotationReferences(doc, field.Dict)[0].get('Pg'))).toBe(page.Dict);
    const out = Document.Open(doc.Save());
    const [hit] = out.Form.FindWidgets(2, rect, { space: 'visual' });
    expect(hit.rect).toEqual(rect);
    expect(hit.field.FullName).toBe('name');
    expect(hit.widget).toBe(out.Pages[1].Annotations[0].Dict);
    expect(out.resolve(hit.widget.get('P'))).toBe(out.Pages[1].Dict);
    expect(out.Pages[1].SearchAnnotations('Visible')).toHaveLength(1);
  });

  it('resizes only the selected shared widget and preserves indirect arrays and tab order', () => {
    const doc = Document.Open(buildSharedWidgetPdf());
    const f = doc.Form.Get('name')!;
    const [first, second] = f.Widgets;
    f.PlaceWidget(first, { page: 1, rect });
    expect(doc.Pages[0].Annotations[0].Dict).toBe(first);
    expect(isRef(doc.Pages[0].Dict.get('Annots'))).toBe(true);
    expect(first.get('Rect')).toEqual(rect);
    expect(second.get('Rect')).toEqual([20, 200, 190, 230]);
    const ap = doc.resolve(first.get('AP')) as PdfDict;
    expect(doc.resolve(ap.get('N'))).toMatchObject({ kind: 'stream', dict: expect.any(Map) });
    expect(doc.Pages[0].SearchAnnotations('Bob')).toHaveLength(1);
    expect(doc.Form.FindWidgets(1, rect)[0].field.FullName).toBe('name');
  });

  it('keeps checkbox states when attaching and moving a visual widget', () => {
    const doc = template(), form = doc.Form;
    doc.Pages[1].Rotate = 90;
    const field = form.AddCheckbox({ ...here, name: 'opt', checked: true, exportValue: 'Agree' });
    const second = field.AttachWidget({ page: 2, rect, space: 'visual' });
    expect(form.FindWidgets(2, rect, { space: 'visual' })[0].widget).toBe(second);
    field.PlaceWidget(second, here);
    const out = Document.Open(doc.Save());
    expect(out.Form.Get('opt')!.Value).toBe(true);
    expect(out.Form.FindWidgets(1, rect).map(m => m.widget.get('AS'))).toEqual([name('Agree'), name('Agree')]);
    expect(out.Pages[1].Annotations).toHaveLength(0);
  });

  it('rejects foreign widgets, invalid rectangles and unsupported placements without edits', () => {
    const doc = template();
    const f = doc.Form.AddTextField({ ...here, name: 'a' });
    const other = doc.Form.AddTextField({ ...here, name: 'b' });
    const before = doc.Save();
    expect(() => f.PlaceWidget(other.Dict, here)).toThrow(RangeError);
    expect(() => f.PlaceWidget(f.Dict, { page: 2, rect: [1, 2, 1, 5] })).toThrow(RangeError);
    expect(() => f.PlaceWidget(f.Dict, { page: 3, rect })).toThrow(RangeError);
    expect(() => f.PlaceWidget(f.Dict, { ...here, space: 'bad' } as never)).toThrow(TypeError);
    expect(doc.Save()).toEqual(before);
  });
});
