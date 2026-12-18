import { describe, expect, it } from 'vitest';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Document, type ExportXmlOptions, type Rect } from '../src/index.js';
import { exportFdfFile, exportJsonFile, exportXfdfFile, exportXmlFile } from '../src/node.js';
import { readFdf } from '../src/fdf.js';
import { readXfdf } from '../src/xfdf.js';
import { readFormJson } from '../src/formjson.js';
import { readFormXml } from '../src/formxml.js';
import type { PdfDict } from '../src/types.js';

const here = { page: 1, rect: [10, 10, 210, 40] as Rect };
function blank() {
  const doc = Document.New();
  doc.AddPage();
  return doc;
}

function template() {
  const doc = blank(), form = doc.Form;
  const skip = form.AddTextField({ ...here, name: 'group.hidden', value: 'internal' });
  const keep = form.AddTextField({ ...here, name: 'group.keep', value: 'shown' });
  const parent = doc.resolve(skip.Dict.get('Parent')) as PdfDict;
  parent.set('Ff', 7);
  skip.Dict.delete('Parent'); // inheritance comes from the field tree
  keep.Dict.set('Ff', 0);
  form.AddCheckbox({ ...here, name: 'empty' });
  form.AddCheckbox({ ...here, name: 'hiddenEmpty' }).Dict.set('Ff', 4);
  const choice = form.AddComboBox({ ...here, name: 'choice', options: ['A', 'B'], value: 'A' });
  choice.Dict.set('Ff', 131076); // combo and NoExport
  return Document.Open(doc.Save());
}

describe('Field.Exportable', () => {
  it('inverts bit 3, retains inherited flags and round-trips the inventory without redrawing', () => {
    const doc = template(), f = doc.Form.Get('group.hidden')!;
    const ap = f.Dict.get('AP');
    expect(f.Exportable).toBe(false);
    f.Exportable = true;
    expect(f.Dict.get('Ff')).toBe(3);
    expect(f.Dict.get('AP')).toBe(ap);
    const out = Document.Open(doc.Save());
    const field = out.Form.Get('group.hidden')!;
    expect(field.Exportable).toBe(true);
    expect(out.ExportFieldInventory().fields[0]).toMatchObject({
      flags: 3, readOnly: true, required: true, noExport: false,
    });
    field.Exportable = false;
    expect(Document.Open(out.Save()).ExportFieldInventory().fields[0]).toMatchObject({ flags: 7, noExport: true });
  });

  it('writes an explicit zero for inherited NoExport without changing siblings or the group', () => {
    const doc = blank();
    const a = doc.Form.AddTextField({ ...here, name: 'group.a' });
    doc.Form.AddTextField({ ...here, name: 'group.b' });
    const parent = doc.resolve(a.Dict.get('Parent')) as PdfDict;
    parent.set('Ff', 4);
    doc.Form.Get('group.a')!.Exportable = true;
    expect(a.Dict.get('Ff')).toBe(0);
    expect(parent.get('Ff')).toBe(4);
    expect(Document.Open(doc.Save()).ExportFieldInventory().fields.map(f => f.noExport)).toEqual([false, true]);
  });

  it('preserves unrelated bits across edits through independently acquired field handles', () => {
    const doc = blank();
    const field = doc.Form.AddTextField({ ...here, name: 'a', password: true });
    const other = doc.Form.Get('a')!;
    other.Required = true;
    field.Exportable = false;
    expect(other.Exportable).toBe(false);
    other.ReadOnly = true;
    expect(field.Dict.get('Ff')).toBe(8199);
    field.Exportable = true;
    expect(field.Dict.get('Ff')).toBe(8195);
  });

  it('supports creation through Page and Form including radio groups and nested overrides', () => {
    const doc = blank();
    const a = doc.Pages[0].AddTextField({ name: 'a', rect: here.rect, value: 'x', exportable: false, required: true });
    expect(a.Dict.get('Ff')).toBe(6);
    const radio = doc.Form.AddRadioGroup({ name: 'color', exportable: false, selected: 'red',
      options: [{ ...here, export: 'red' }, { ...here, export: 'blue' }] });
    expect(radio.Dict.get('Ff')).toBe(32772);
    const first = doc.Form.AddTextField({ ...here, name: 'nested.a' });
    (doc.resolve(first.Dict.get('Parent')) as PdfDict).set('Ff', 7);
    const b = doc.Form.AddTextField({ ...here, name: 'nested.b', value: 'b', exportable: true });
    expect(b.Dict.get('Ff')).toBe(3);
    const c = doc.Form.AddTextField({ ...here, name: 'nested.c' });
    expect(c.Exportable).toBe(false);
    expect(c.Dict.has('Ff')).toBe(false);
    const out = Document.Open(doc.Save());
    expect(out.Form.Get('color')!.Value).toBe('red');
    expect(readFormJson(out.ExportJson({ respectNoExport: true })).fields.map(f => f.name)).toEqual(['nested.b']);
  });

  it('keeps the group export policy when creation writes other flag bits', () => {
    const doc = blank(), form = doc.Form;
    const first = form.AddTextField({ ...here, name: 'g.first' });
    (doc.resolve(first.Dict.get('Parent')) as PdfDict).set('Ff', 4);
    const second = form.AddTextField({ ...here, name: 'g.second', value: 'local', required: true });
    expect(second.Exportable).toBe(false);
    expect(second.Required).toBe(true);
    const choice = form.AddComboBox({ ...here, name: 'g.third', options: ['A'], value: 'A' });
    expect(choice.Combo).toBe(true);
    expect(choice.Exportable).toBe(false);
    expect(readFormJson(Document.Open(doc.Save()).ExportJson({ respectNoExport: true })).fields).toEqual([]);
  });

  it('retains high bits of an imported flag word', () => {
    const doc = blank();
    const field = doc.Form.AddTextField({ ...here, name: 'a' });
    field.Dict.set('Ff', 0x80000002);
    field.Exportable = false;
    expect(Document.Open(doc.Save()).ExportFieldInventory().fields[0].flags).toBe(0x80000006);
    field.Exportable = true;
    expect(field.Dict.get('Ff')).toBe(0x80000002);
  });

  it('rejects invalid booleans before writing a flag or creating a form', () => {
    const doc = blank(), before = doc.Save();
    const invalid = 'false' as unknown as boolean;
    expect(() => doc.Form.AddTextField({ ...here, name: 'a', exportable: invalid })).toThrow(TypeError);
    expect(() => doc.Form.AddRadioGroup({ name: 'radio', exportable: invalid, options: [{ ...here, export: 'x' }] }))
      .toThrow(TypeError);
    expect(doc.Save()).toEqual(before);
    const field = doc.Form.AddCheckbox({ ...here, name: 'box' });
    expect(() => { field.Exportable = invalid; }).toThrow(TypeError);
    expect(field.Dict.has('Ff')).toBe(false);
  });
});

const formats = {
  FDF: (doc: Document, o?: ExportXmlOptions) => readFdf(doc.ExportFdf(o)),
  XFDF: (doc: Document, o?: ExportXmlOptions) => readXfdf(doc.ExportXfdf(o)),
  JSON: (doc: Document, o?: ExportXmlOptions) => readFormJson(doc.ExportJson(o)),
  XML: (doc: Document, o?: ExportXmlOptions) => readFormXml(doc.ExportXml(o)),
};
describe('respectNoExport', () => {
  it.each(Object.keys(formats) as (keyof typeof formats)[])('filters %s only on request, regardless of includeEmpty', format => {
    const doc = template(), before = doc.Save();
    const names = (opts?: ExportXmlOptions) => formats[format](doc, opts).fields.map(f => f.name);
    const legacy = ['group.hidden', 'group.keep', 'choice'];
    expect(names()).toEqual(legacy);
    expect(names({ respectNoExport: false })).toEqual(legacy);
    expect(names({ respectNoExport: true })).toEqual(['group.keep']);
    expect(names({ respectNoExport: true, includeEmpty: true })).toEqual(['group.keep', 'empty']);
    expect(names({ respectNoExport: false, includeEmpty: true })).toEqual([
      'group.hidden', 'group.keep', 'empty', 'hiddenEmpty', 'choice',
    ]);
    expect(() => names({ respectNoExport: 'yes' as never })).toThrow(TypeError);
    expect(doc.Save()).toEqual(before);
  });

  it('passes the policy through every Node export wrapper', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'form-policy-'));
    try {
      const pdf = join(dir, 'source.pdf'), out = (ext: string) => join(dir, 'data.' + ext);
      await writeFile(pdf, template().Save());
      const policy = { respectNoExport: true };
      await exportFdfFile(pdf, out('fdf'), policy);
      await exportXfdfFile(pdf, out('xfdf'), policy);
      await exportJsonFile(pdf, out('json'), policy);
      await exportXmlFile(pdf, out('xml'), policy);
      for (const data of [readFdf(await readFile(out('fdf'))), readXfdf(await readFile(out('xfdf'))),
        readFormJson(await readFile(out('json'))), readFormXml(await readFile(out('xml')))]) {
        expect(data.fields.map(f => f.name)).toEqual(['group.keep']);
      }
    } finally { await rm(dir, { recursive: true, force: true }); }
  });
});
