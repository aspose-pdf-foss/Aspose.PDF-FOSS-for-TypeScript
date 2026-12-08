import { describe, expect, it } from 'vitest';
import { Document } from '../src/document.js';
import { UnsupportedFeatureError } from '../src/errors.js';
import { buildXfaPdf } from './helpers/build-xfa-pdf.js';

function field(name: string, geometry: string, ref: string): string {
  return `<field name="${name}" ${geometry}><ui><textEdit/></ui>
    <bind match="dataRef" ref="$record.${ref}"/></field>`;
}

function masterForm(flowed: boolean) {
  const width = flowed ? 300 : 240;
  const height = flowed ? 450 : 360;
  const label = flowed ? 'flowed' : 'positioned';
  const body = flowed
    ? field('top', 'w="75pt" h="26pt"', 'first') + field('bottom', 'w="80pt" h="22pt"', 'second')
    : field('top', 'x="7pt" y="13pt" w="65pt" h="16pt"', 'first');
  return {
    template: `<template xmlns="http://www.xfa.org/schema/xfa-template/3.3/">
      <subform name="form1" layout="tb"><pageSet><pageArea name="Sheet">
        <occur max="-1"/><medium short="${width}pt" long="${height}pt"/>
        <contentArea x="${flowed ? 28 : 10}pt" y="${flowed ? 37 : 20}pt" w="190pt" h="40pt"/>
        ${field('stamp', `x="${flowed ? 31 : 9}pt" y="4pt" w="90pt" h="12pt"`, 'header')}
      </pageArea></pageSet>
      <subform name="Page1" layout="${flowed ? 'tb' : 'position'}">${body}</subform>
      </subform></template>`,
    datasets: `<datasets><data><form1><header>${label} header</header><first>${label} first</first>
      ${flowed ? '<second>flowed second</second>' : ''}</form1></data></datasets>`,
    needsRendering: true,
  };
}

type Source = ReturnType<typeof masterForm>;
const open = (source: Source) => Document.Open(buildXfaPdf(source));

function renderedPages(input: Document) {
  const report = input.ConvertXfaToAcroForm();
  expect(report.skipped).toEqual([]);
  const doc = Document.Open(input.Save());
  return doc.Pages.map(page => ({
    box: page.MediaBox,
    widgets: page.Annotations.filter(a => a.Subtype === 'Widget').map(widget => {
      const owners = doc.Form.Fields.filter(f => f.Widgets.includes(widget.Dict));
      expect(owners).toHaveLength(1);
      const owner = owners[0];
      return {
        role: owner.FullName.includes('.#pageSet[') ? 'master' : 'body',
        name: owner.FullName.split('.').at(-1),
        value: owner.Value,
        rect: widget.Rect,
      };
    }).sort((a, b) => a.role.localeCompare(b.role)),
  }));
}

describe('merging XFA page masters', () => {
  const positioned = masterForm(false);
  const flowed = masterForm(true);

  it('keeps independently rendered masters, body fields and bound values in source page order', () => {
    const positionedPages = renderedPages(open(positioned));
    const flowedPages = renderedPages(open(flowed));
    expect(positionedPages).toEqual([{
      box: [0, 0, 240, 360],
      widgets: [
        { role: 'body', name: 'top[0]', value: 'positioned first', rect: [17, 311, 82, 327] },
        { role: 'master', name: 'stamp[0]', value: 'positioned header', rect: [9, 344, 99, 356] },
      ],
    }]);
    expect(flowedPages).toEqual([
      { box: [0, 0, 300, 450], widgets: [
        { role: 'body', name: 'top[0]', value: 'flowed first', rect: [28, 387, 103, 413] },
        { role: 'master', name: 'stamp[0]', value: 'flowed header', rect: [31, 434, 121, 446] },
      ] },
      { box: [0, 0, 300, 450], widgets: [
        { role: 'body', name: 'bottom[0]', value: 'flowed second', rect: [28, 391, 108, 413] },
        { role: 'master', name: 'stamp[0]', value: 'flowed header', rect: [31, 434, 121, 446] },
      ] },
    ]);

    for (const [first, second, expected] of [
      [positioned, flowed, [...positionedPages, ...flowedPages]],
      [flowed, positioned, [...flowedPages, ...positionedPages]],
    ] as const) {
      const merged = Document.Open(Document.Merge(open(first), open(second)).Save());
      expect(renderedPages(merged)).toEqual(expected);
    }
  });

  it('identifies the input with a global master binding before the forms can share its value', () => {
    const global = { ...flowed, template: flowed.template.replace('match="dataRef" ref="$record.header"', 'match="global"') };
    const merge = () => Document.Merge(open(positioned), open(global));
    expect(merge).toThrow(UnsupportedFeatureError);
    expect(merge).toThrow(/input 2.*global/i);
  });

  it('carries a dataset edit to every instance of its source master', () => {
    const merged = Document.Open(Document.Merge(open(positioned), open(flowed)).Save());
    const header = merged.GetXfaDatasetFields().find(f => f.value === 'flowed header');
    expect(header).toBeDefined();
    merged.SetXfaDatasetValue(header!.dataPath, 'updated');
    const pages = renderedPages(Document.Open(merged.Save()));
    expect(pages.map(page => page.widgets.filter(w => w.role === 'master').map(w => w.value)))
      .toEqual([['positioned header'], ['updated'], ['updated']]);
  });

  it('preserves an explicit page break even when both fields fit the content area', () => {
    const body = field('bottom', 'w="80pt" h="22pt"', 'second');
    const split = { ...flowed, template: flowed.template.replace('h="40pt"', 'h="120pt"').replace(body,
      '<subform layout="tb"><breakBefore targetType="pageArea" startNew="1"/>' + body + '</subform>') };
    const pages = renderedPages(open(split));
    expect(pages.map(page => page.widgets.filter(w => w.role === 'body').map(w => w.value)))
      .toEqual([['flowed first'], ['flowed second']]);
    const merged = Document.Open(Document.Merge(open(positioned), open(split)).Save());
    expect(renderedPages(merged)).toEqual([...renderedPages(open(positioned)), ...pages]);
  });

  it('reports an unresolved page-area target in its source input', () => {
    const badTarget = { ...flowed, template: flowed.template.replace('<subform name="Page1" layout="tb">',
      '<subform name="Page1" layout="tb"><breakBefore targetType="pageArea" target="#missing" startNew="1"/>') };
    const merge = () => Document.Merge(open(positioned), open(badTarget));
    expect(merge).toThrow(UnsupportedFeatureError);
    expect(merge).toThrow(/input 2.*(?:target|missing)/i);
  });
});
