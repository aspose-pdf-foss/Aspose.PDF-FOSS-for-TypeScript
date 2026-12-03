import { describe, expect, it } from 'vitest';
import { xfaBoundNames } from '../src/xfabindings.js';
import { parseXfaDatasets } from '../src/xfadata.js';
import { parseXml } from '../src/xml.js';

const xml = (s: string) => parseXml(new TextEncoder().encode(s));
function names(template: string, data: string) {
  const datasets = xml(`<datasets><data>${data}</data></datasets>`);
  return Object.fromEntries(xfaBoundNames(xml(`<template>${template}</template>`), datasets, parseXfaDatasets(datasets)));
}

describe('native XFA dataset bindings', () => {
  it('indexes fields through transparent containers and counts names shared with a draw', () => {
    expect(names(`<subform name="form"><draw name="x"/><subform><field name="x"/></subform>
      <subform><area><field name="x"/></area></subform></subform>`,
    '<form><x/><x/></form>')).toEqual({
      'form[0].x[0]': ['form[0].#subform[0].x[1]'],
      'form[0].x[1]': ['form[0].#subform[1].#area[0].x[2]'],
    });
  });

  it('keeps the first same-named datum available after an alias binds elsewhere', () => {
    expect(names(`<subform name="f"><field name="x"><bind match="dataRef" ref="$record.other"/></field>
      <field name="x"/></subform>`, '<f><x>A</x><other>B</other></f>')).toEqual({
      'f[0].other[0]': ['f[0].x[0]'],
      'f[0].x[0]': ['f[0].x[1]'],
    });
  });

  it('joins explicit references to leaf occurrences even when all values are equal', () => {
    expect(names(`<subform name="form"><field name="a"><bind match="dataRef" ref="$record.x[1]"/></field>
      <field name="b"><bind match="dataRef" ref="$data.form.x"/></field>
      <field name="c"><bind match="dataRef" ref="$.form.x[1]"/></field>
      <field name="x"><bind match="none"/></field>
      <field name="x"><bind match="dataRef" ref="$record.missing"/></field></subform>`,
    '<form><x>same</x><x>same</x></form>')).toEqual({
      'form[0].x[0]': ['form[0].b[0]'],
      'form[0].x[1]': ['form[0].a[0]', 'form[0].c[0]'],
    });
  });

  it('keeps an empty first data group as the record', () => {
    expect(names('<subform><field name="a"><bind match="dataRef" ref="$record.x"/></field></subform>',
      '<empty dataNode="dataGroup"/><other><x/></other>')).toEqual({});
  });

  it('resolves children in their explicitly bound data group and indexes repeated groups', () => {
    const form = `<subform name="order"><subform name="panel">
      <bind match="dataRef" ref="$record.shipping"/><field name="zip"/></subform>
      <subform name="line"><bind match="dataRef" ref="$record.items.row[*]"/>
      <occur min="0" max="-1"/><field name="qty"/></subform></subform>`;
    expect(names(form, '<order><panel><zip>A</zip></panel><shipping><zip>B</zip></shipping>' +
      '<items><row><qty>2</qty></row><row><qty>3</qty></row></items></order>')).toEqual({
      'order[0].shipping[0].zip[0]': ['order[0].panel[0].zip[0]'],
      'order[0].items[0].row[0].qty[0]': ['order[0].line[0].qty[0]'],
      'order[0].items[0].row[1].qty[0]': ['order[0].line[1].qty[0]'],
    });
  });

  it('includes aliases in each required subform instance without local data', () => {
    const form = `<subform name="f"><subform name="row"><occur min="2" max="2"/>
      <field name="alias"><bind match="dataRef" ref="$record.total"/></field></subform></subform>`;
    expect(names(form, '<f><total>9</total></f>')).toEqual({
      'f[0].total[0]': ['f[0].row[0].alias[0]', 'f[0].row[1].alias[0]'],
    });
  });

  it('counts data siblings across named subforms with no binding', () => {
    const form = `<subform name="f"><subform name="left"><bind match="none"/><field name="x"/></subform>
      <subform name="right"><bind match="none"/><field name="x"/></subform></subform>`;
    expect(names(form, '<f><x>A</x><x>B</x></f>')).toEqual({
      'f[0].x[0]': ['f[0].left[0].x[0]'],
      'f[0].x[1]': ['f[0].right[0].x[0]'],
    });
  });

  it('binds a global to its own path first and otherwise to the first leaf of its literal name', () => {
    const form = `<subform name="form"><field name="a.b"><bind match="global"/></field>
      <subform name="absent"><field name="a.b"><bind match="global"/></field></subform></subform>`;
    expect(names(form, '<form><outer><a.b/></outer><a.b/></form>')).toEqual({
      'form[0].a.b[0]': ['form[0].a.b[0]'],
      'form[0].outer[0].a.b[0]': ['form[0].absent[0].a.b[0]'],
    });
  });

  it('uses data-backed repeats under positioned parents and does not manufacture empty repetitions', () => {
    const form = `<subform name="f"><subform name="row"><occur min="999999999" max="-1"/>
      <field name="x"/></subform></subform>`;
    expect(names(form, '<f><row><x/></row><row><x/></row></f>')).toEqual({
      'f[0].row[0].x[0]': ['f[0].row[0].x[0]'],
      'f[0].row[1].x[0]': ['f[0].row[1].x[0]'],
    });
  });

  it('reports the radio selection once and only explicit or global fields on master pages', () => {
    expect(names(`<subform name="f"><exclGroup name="choice"><field name="yes"/><field name="no"/></exclGroup>
      <pageSet><pageArea name="Page"><field name="implicit"/>
        <field name="choice"><bind match="global"/></field>
        <field name="alias"><bind match="dataRef" ref="$record.choice"/></field>
      </pageArea></pageSet></subform>`, '<f><choice>yes</choice></f><implicit/>')).toEqual({
      'f[0].choice[0]': ['f[0].choice[0]', 'f[0].#pageSet[0].Page[0].choice[0]', 'f[0].#pageSet[0].Page[0].alias[0]'],
    });
  });
});
