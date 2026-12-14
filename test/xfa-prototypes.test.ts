import { describe, expect, it } from 'vitest';
import { Document, LoadLimits, ResourceLimitError } from '../src/index.js';
import { buildXfaPlan } from '../src/xfaconvert.js';
import { buildXfaPdf } from './helpers/build-xfa-pdf.js';

const pageSet = `<pageSet><pageArea name="Page"><medium short="612pt" long="792pt"/>
  <contentArea x="36pt" y="72pt" w="540pt" h="300pt"/></pageArea></pageSet>`;

function form(body: string, styles: string, datasets?: string, limits = LoadLimits.defaults) {
  const template = `<template><subform name="form1" layout="tb">${pageSet}
    ${body}<proto>${styles}</proto></subform></template>`;
  return Document.Open(buildXfaPdf({ template, needsRendering: true, datasets }), { limits });
}

const base = `<field id="base" name="style" w="120pt" h="24pt" access="readOnly">
  <ui><textEdit multiLine="1"/></ui><value><text maxChars="12">default</text></value></field>`;

describe('local XFA prototypes', () => {
  // Three 200pt rows in a 300pt area, as in the .NET XfaPrototypeTests.
  it.each(['use="#tall"', 'usehref="#tall"', 'usehref=".#som($template.#subform.styles.#draw[1])"',
    'use="form1.styles.line[1]"'])('paginates and paints inherited draws with %s', ref => {
    const rows = [1, 2, 3].map(i => `<draw ${ref}><value><text>ROW ${i}</text></value></draw>`).join('');
    const doc = form(`<subform layout="tb">${rows}</subform>`, `<subform name="styles">
      <draw name="line" h="10pt"/><draw name="line" id="tall" w="400pt" h="200pt">
      <font typeface="Arial" size="20pt"/><value><text>prototype</text></value></draw></subform>`);
    const before = doc.Save();
    const expected = ['ROW 1', 'ROW 2', 'ROW 3'];
    expect(doc.GetXfaPages().map(p => p.GetText().trim())).toEqual(expected);
    expect(Buffer.from(doc.Save()).equals(before)).toBe(true);
    expect(doc.ConvertXfaToAcroForm()).toMatchObject({ pagesCreated: 3, xfaRemoved: true });
    const pages = Document.Open(doc.Save()).Pages;
    expect(pages.map(p => p.GetText().trim())).toEqual(expected);
    expect(pages[0].GetTextFragments()[0].fontSize).toBeCloseTo(20);
  });

  it('keeps the placeholder if the only text belongs to a master or a body field was refused', () => {
    const draw = '<draw use="#label"/>';
    const label = '<draw id="label" w="120pt" h="20pt"><font typeface="Arial"/><value><text>Label</text></value></draw>';
    const master = pageSet.replace('</pageArea>', draw + '</pageArea>');
    const template = `<template><subform name="F" layout="tb">${master}<proto>${label}</proto></subform></template>`;
    for (const doc of [
      Document.Open(buildXfaPdf({ template, needsRendering: true })),
      form(draw + '<field name="missing" w="50pt" h="20pt"><ui><signature/></ui></field>', label),
      form(draw + '<field w="50pt" h="20pt"><ui><textEdit/></ui></field>', label),
    ]) {
      expect(doc.GetXfaPages()).toEqual([]);
      expect(doc.ConvertXfaToAcroForm()).toMatchObject({ pagesCreated: 0, xfaRemoved: false });
    }
  });

  it('uses the local value kind and UI, and inherits complete option lists in order', () => {
    const doc = form(`<field name="number" use="#base"><ui><numericEdit/></ui><value><integer>8</integer></value></field>
      <field name="pick" use="#list"/><field name="other" use="#list"><items><text>C</text></items></field>`,
      `${base}<field id="list" w="90pt" h="20pt"><ui><choiceList/></ui>
      <items><text>One</text><text>Two</text></items><items save="1"><text>A</text><text>B</text></items></field>`);
    const [number, pick, other] = buildXfaPlan(doc, {}).entries;
    expect(number).toMatchObject({ defaultValue: '8', ff: 1 });
    expect(number.maxLen).toBeUndefined();
    expect(pick.options).toEqual([{ export: 'A', display: 'One' }, { export: 'B', display: 'Two' }]);
    expect(other.options).toEqual([{ export: 'C' }]);
  });

  it.each([false, true])('charges inherited repetitions during conversion (events %s)', evaluateEvents => {
    const doc = form('<subform name="row" use="#rowStyle"/>',
      `<subform id="rowStyle" layout="tb"><occur initial="150" max="150"/><field name="cell" use="#base"/></subform>${base}`,
      undefined, LoadLimits.defaults.with({ maxContainerItems: 120 }));
    expect(() => doc.ConvertXfaToAcroForm({ evaluateEvents })).toThrow(ResourceLimitError);
    expect(doc.Form.Fields).toHaveLength(0);
  });

  it('completes nested defaults through forward references without sharing overrides or inheriting names', () => {
    const doc = form(`<field name="A" use="#mid" w="80pt" access="open">
      <value><text>local</text></value><ui><textEdit multiLine="0"/></ui></field>
      <field name="B" usehref=".#mid"/><field use="#mid"/>`,
      `<field id="mid" use="#base"><value><text maxChars="9"/></value></field>${base}`);
    const entries = buildXfaPlan(doc, {}).entries;
    expect(entries).toHaveLength(2);
    expect(entries[0]).toMatchObject({ name: 'form1[0].A[0]', defaultValue: 'local', maxLen: 9,
      ff: 0, rect: [36, 696, 116, 720] });
    expect(entries[1]).toMatchObject({ name: 'form1[0].B[0]', defaultValue: 'default', maxLen: 9,
      ff: 4097, rect: [36, 672, 156, 696] });
  });

  it('binds distinct repeated rows and keeps a local set of children instead of mixing in inherited boxes', () => {
    const doc = form(`<subform name="row" use="#rowStyle"/>
      <subform name="other" use="#rowStyle"><field name="own" use="#base"/></subform>`,
      `<subform id="rowStyle" layout="tb"><occur max="-1"/><field name="cell" use="#base"/></subform>${base}`,
      '<datasets><data><form1><row><cell>One</cell></row><row><cell>Two</cell></row></form1></data></datasets>');
    const names = ['form1[0].row[0].cell[0]', 'form1[0].row[1].cell[0]'];
    expect(doc.GetXfaDatasetFields().map(d => d.boundNames)).toEqual([[names[0]], [names[1]]]);
    expect(doc.GetXfaPages()[0].GetText()).toMatch(/One[\s\S]*Two/);
    doc.ConvertXfaToAcroForm({ evaluateEvents: true });
    const saved = Document.Open(doc.Save());
    expect(saved.Form.Fields.map(f => f.FullName)).toEqual([...names, 'form1[0].other[0].own[0]']);
    expect(names.map(n => saved.Form.Get(n)?.Value)).toEqual(['One', 'Two']);
  });

  it('ignores external, missing, wrong-kind and self references and terminates mutual cycles', () => {
    const doc = form(`<field name="a" usehref="other.xdp#base"/><field name="b" use="#missing"/>
      <field name="c" use="#draw"/><field name="d" id="self" use="#self"/>
      <field name="e" use="#left"/><field name="f" use="#base"/>`,
      `${base}<draw id="draw"><ui><textEdit/></ui></draw>
      <field id="left" use="#right"><ui><textEdit/></ui></field>
      <field id="right" use="#left"><value><text>cycle</text></value></field>`);
    expect(buildXfaPlan(doc, {}).entries.map(e => [e.name, e.defaultValue])).toEqual([
      ['form1[0].e[0]', 'cycle'], ['form1[0].f[0]', 'default'],
    ]);
  });

  it('keeps a pageSet prototype out of pagination until it is referenced', () => {
    const template = `<template><proto>${pageSet.replace('<pageSet>', '<pageSet id="master">')}</proto>
      <subform name="F" layout="tb"><pageSet use="#master"/><field name="x" use="#base"/>
      <proto>${base}</proto></subform></template>`;
    const doc = Document.Open(buildXfaPdf({ template, needsRendering: true, singleStream: true }));
    expect(doc.ConvertXfaToAcroForm().fields).toEqual([
      { name: 'F[0].x[0]', type: 'text', route: 'positioned', page: 1 },
    ]);
  });

  it('bounds copied descendants before applying changes to the document', () => {
    const doc = form('<subform use="#row"/>'.repeat(12),
      '<subform id="row">' + '<draw w="10pt" h="1pt"/>'.repeat(12) + '</subform>',
      undefined, LoadLimits.defaults.with({ maxContainerItems: 120 }));
    const before = doc.Save();
    expect(() => doc.ConvertXfaToAcroForm()).toThrow(ResourceLimitError);
    expect(() => doc.GetXfaPages()).toThrow(ResourceLimitError);
    expect(Buffer.from(doc.Save()).equals(before)).toBe(true);
  });
});
