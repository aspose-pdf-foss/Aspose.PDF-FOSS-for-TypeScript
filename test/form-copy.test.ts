import { describe, expect, it } from 'vitest';
import { Document } from '../src/document.js';
import { decodeStream } from '../src/filters.js';
import { ButtonField } from '../src/formfield.js';
import { isDict, isStream, name, type PdfDict, type PdfObject } from '../src/types.js';
import { buildClassicPdf } from './helpers/build-pdf.js';

const rect: [number, number, number, number] = [10, 10, 180, 40];
const open = (pages = 1) => Document.Open(buildClassicPdf(pages));
const reopen = (doc: Document) => Document.Open(doc.Save());
const string = (s: string) => ({ kind: 'string' as const, bytes: new TextEncoder().encode(s) });
const names = (doc: Document) => doc.Form.Fields.map(f => f.FullName);
function appearance(doc: Document, widget: PdfDict) {
  const ap = doc.resolve(widget.get('AP'));
  const normal = isDict(ap) ? doc.resolve(ap.get('N')) : null;
  if (!isStream(normal)) throw new Error('missing normal appearance stream');
  return normal;
}

describe('editable fields on copied pages', () => {
  it('retains one hierarchical field with a live widget on each repeated page', () => {
    const src = open(2);
    src.Form.AddTextField({ page: 1, rect, name: 'omit' });
    const field = src.Form.AddTextField({ page: 2, rect, name: 'person.name', value: 'old', required: true });
    const parent = src.resolve(field.Dict.get('Parent')) as PdfDict;
    for (const key of ['FT', 'Ff', 'V', 'DA']) {
      parent.set(key, field.Dict.get(key)!);
      field.Dict.delete(key);
    }
    const out = reopen(src.ExtractPages([2, 2]));
    expect(names(out)).toEqual(['person.name']);
    const copy = out.Form.Get('person.name')!;
    expect([copy.Type, copy.Value, copy.Required]).toEqual(['text', 'old', true]);
    expect(copy.Widgets).toHaveLength(2);
    expect(copy.Widgets[0]).not.toBe(copy.Widgets[1]);
    copy.Value = 'changed';
    const saved = reopen(out);
    const edited = saved.Form.Get('person.name')!;
    expect(edited.Value).toBe('changed');
    for (const [i, widget] of edited.Widgets.entries()) {
      expect(widget).toBe(saved.Pages[i].Annotations[0].Dict);
      expect(saved.resolve(widget.get('P'))).toBe(saved.Pages[i].Dict);
      expect(Buffer.from(decodeStream(appearance(saved, widget))).toString('latin1')).toContain('changed');
    }
    expect(src.Form.Get('person.name')?.Value).toBe('old');
  });

  it('keeps radio exports paired with surviving widgets', () => {
    const src = open(2);
    const radio = src.Form.AddRadioGroup({ name: 'color', options: [
      { page: 1, rect, export: 'red' }, { page: 2, rect, export: 'green' },
    ] });
    radio.Dict.set('Opt', [string('Rouge'), string('Vert')]);
    radio.Value = 'Rouge';
    const out = reopen(src.ExtractPages([2, 2]));
    const group = out.Form.Get('color');
    expect(group?.Options).toEqual(['Vert']);
    expect(group?.Value).toBe('Off');
    group!.Value = 'Vert';
    const saved = reopen(out).Form.Get('color')!;
    expect(saved.Value).toBe('Vert');
    expect(saved.Widgets.map(w => w.get('AS'))).toEqual([name('green'), name('green')]);
    expect(Buffer.from(out.Save()).toString('latin1')).not.toContain('(Rouge)');
  });

  it('assigns independent names and keeps colliding default font resources usable after edits', () => {
    const sources = ['Helvetica', 'Courier'].map((base, i) => {
      const doc = open();
      const field = doc.Form.AddTextField({ page: 1, rect, name: 'customer.email', value: String(i) });
      const acro = doc.Form.Dict!;
      const dr = doc.resolve(acro.get('DR')) as PdfDict;
      const fonts = doc.resolve(dr.get('Font')) as PdfDict;
      (doc.resolve(fonts.get('Helv')) as PdfDict).set('BaseFont', name(base));
      field.Dict.delete('DA');
      if (i === 1) appearance(doc, field.Widgets[0]).dict.delete('Resources');
      acro.set('DA', string('/Helv 10 Tf 0 g'));
      return doc;
    });
    const merged = reopen(Document.Merge(...sources));
    expect(names(merged)).toEqual(['customer.email', 'customer.email_2']);
    expect(merged.Form.Fields.map(f => f.Value)).toEqual(['0', '1']);
    const incomingAP = appearance(merged, merged.Form.Fields[1].Widgets[0]);
    const effective = merged.resolve(incomingAP.dict.get('Resources') ?? merged.Form.Dict!.get('DR')) as PdfDict;
    const initialFonts = merged.resolve(effective.get('Font')) as PdfDict;
    expect((merged.resolve(initialFonts.get('Helv')) as PdfDict).get('BaseFont')).toEqual(name('Courier'));
    merged.Form.Fields.forEach((f, i) => { f.Value = 'edited' + i; });
    const saved = reopen(merged);
    expect(saved.Form.Fields.map(f => f.Value)).toEqual(['edited0', 'edited1']);
    for (const [i, field] of saved.Form.Fields.entries()) {
      const stream = appearance(saved, field.Widgets[0]);
      const resources = saved.resolve(stream.dict.get('Resources')) as PdfDict;
      const fonts = saved.resolve(resources.get('Font')) as PdfDict;
      const font = saved.resolve([...fonts.values()][0]) as PdfDict;
      expect(font.get('BaseFont')).toEqual(name(i ? 'Courier' : 'Helvetica'));
    }
  });

  it('keeps each page’s resource bindings for a shared widget appearance after a font collision', () => {
    const target = open(), src = open(2);
    target.Form.AddTextField({ page: 1, rect, name: 'target' });
    function formStream(body: string) {
      return src.allocObject({ kind: 'stream', dict: new Map<string, PdfObject>([
        ['Type', name('XObject')], ['Subtype', name('Form')], ['BBox', [0, 0, 170, 30]],
      ]), raw: Buffer.from(body) });
    }
    const shared = formStream('/Stamp Do');
    for (const [i, color] of ['1 0 0', '0 0 1'].entries()) {
      const field = src.Form.AddTextField({ page: i + 1, rect, name: 'f' + i });
      field.Widgets[0].set('AP', new Map([['N', shared]]));
      const stamp = formStream(color + ' rg 0 0 170 30 re f');
      src.Pages[i].Dict.set('Resources', new Map([['XObject', new Map([['Stamp', stamp]])]]));
    }
    const before = reopen(src).Pages.map(p => Buffer.from(p.ToPixels().data));
    expect(before[0].equals(before[1])).toBe(false);
    target.Append(src);
    const merged = reopen(target);
    for (const [i, expected] of before.entries())
      expect(Buffer.from(merged.Pages[i + 1].ToPixels().data).equals(expected)).toBe(true);
  });

  it('reserves incoming suffixes, resolves blocked ancestors, and can append itself', () => {
    const target = open();
    const incoming = open();
    for (const n of ['id', 'client']) target.Form.AddTextField({ page: 1, rect, name: n, value: n });
    for (const n of ['id', 'id_2', 'client.name']) incoming.Form.AddTextField({ page: 1, rect, name: n, value: n });
    target.InsertPages(1, incoming);
    expect(names(reopen(target))).toEqual(['id', 'client', 'id_3', 'id_2', 'client_2.name']);
    incoming.Append(incoming);
    const saved = reopen(incoming);
    expect(saved.Form.Get('id_3')?.Value).toBe('id');
    expect(saved.Form.Get('client.name_2')?.Widgets[0]).toBe(saved.Pages[1].Annotations[2].Dict);
  });

  it('remaps field actions to retained pages and omits actions to excluded pages', () => {
    const src = open(2);
    src.Form.AddTextField({ name: 'keep', page: 1, rect, actions: {
      format: { type: 'goto', page: 2 }, validate: { type: 'goto', page: 1 },
    } });
    src.Form.AddTextField({ name: 'excluded', page: 2, rect, value: 'EXCLUDED-FIELD-VALUE' });
    const bytes = src.ExtractPages([1]).Save();
    expect(Buffer.from(bytes).toString('latin1')).not.toContain('EXCLUDED-FIELD-VALUE');
    const actions = Document.Open(bytes).Form.Get('keep')!.Actions;
    expect(actions.format).toBeUndefined();
    expect(actions.validate).toMatchObject({ type: 'goto', page: 1 });
    expect(reopen(Document.Merge(open(), src)).Form.Get('keep')!.Actions.format).toMatchObject({ page: 3 });
  });

  it('reads and changes a pushbutton action on all repeated widgets', () => {
    const src = open();
    const initial = { type: 'uri', uri: 'https://example.org/old' } as const;
    src.Form.AddPushButton({ name: 'go', page: 1, rect, action: initial });
    const out = reopen(src.ExtractPages([1, 1]));
    const button = out.Form.Get('go') as ButtonField;
    expect(button.Action).toEqual(initial);
    button.Action = { type: 'uri', uri: 'https://example.org/new' };
    const saved = reopen(out);
    for (const widget of saved.Form.Get('go')!.Widgets) {
      const action = saved.resolve(widget.get('A')) as PdfDict;
      expect(action.get('URI')).toEqual(string('https://example.org/new'));
    }
  });

  it('keeps the incoming request to generate missing widget appearances', () => {
    const target = open(), source = open();
    target.Form.AddTextField({ name: 'a', page: 1, rect });
    source.Form.AddTextField({ name: 'b', page: 1, rect, value: 'visible' }).Widgets[0].delete('AP');
    source.Form.Dict!.set('NeedAppearances', true);
    target.Append(source);
    expect(reopen(target).Form.Dict!.get('NeedAppearances')).toBe(true);
  });

  it('keeps a copied signature field unsigned under a branch with an inherited signature', () => {
    const target = open(), source = open();
    const signed = target.Form.AddSignatureField({ name: 'sig.first', page: 1, rect });
    const parent = target.resolve(signed.Dict.get('Parent')) as PdfDict;
    parent.set('V', new Map([['Contents', string('fixture')]]));
    expect(target.Signatures[0].isSigned).toBe(true);
    source.Form.AddSignatureField({ name: 'sig.second', page: 1, rect });
    target.Append(source);
    expect(reopen(target).Signatures.map(s => [s.name, s.isSigned])).toEqual([['sig.first', true], ['sig.second', false]]);
  });

  it('retargets a named reset action and a recognised calculation to the incoming fields', () => {
    const forms = ['1', '9'].map(value => {
      const src = open();
      src.Form.AddTextField({ page: 1, rect, name: 'amount', value });
      src.Form.AddTextField({ page: 1, rect, name: 'total', value: '0',
        actions: { calculate: { type: 'javascript', script: 'AFSimple_Calculate("SUM", ["amount"]);' } } });
      const annots = src.resolve(src.Pages[0].Dict.get('Annots'));
      if (!Array.isArray(annots)) throw new Error('missing widgets');
      src.Form.Dict!.set('CO', [annots[1]]);
      src.Form.AddPushButton({ name: 'reset', page: 1, rect, action: { type: 'reset', fields: ['amount'] } });
      return src;
    });
    const out = reopen(Document.Merge(...forms));
    out.Form.Recalculate();
    expect(out.Form.Get('total_2')?.Value).toBe('9');
    expect((out.Form.Get('reset_2') as ButtonField).Action).toMatchObject({ fields: ['amount_2'] });
  });
});
