import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { Document } from '../src/document.js';
import { decodeStream } from '../src/filters.js';
import { isDict, isStream } from '../src/types.js';
import { buildXfaPdf } from './helpers/build-xfa-pdf.js';
import { packetText } from './helpers/xfa-dynamic.js';

const page = 'form[0].Page[0]';
const field = (name: string, contents = '') =>
  `<field name="${name}" w="2in" h="18pt"><ui><textEdit/></ui>${contents}</field>`;
const calc = (expression: string) => `<calculate><script>${expression}</script></calculate>`;
const event = (phase: string, expression: string) =>
  `<event activity="${phase}"${phase === 'ready' ? ' ref="$form"' : ''}>
    <script contentType="application/x-javascript">${expression}</script></event>`;
const template = (contents: string) => `<template><subform name="form" layout="tb">
  <pageSet><pageArea name="Paper"><medium short="8.5in" long="11in"/><contentArea w="8.5in" h="11in"/></pageArea></pageSet>
  <subform name="Page" layout="tb">${contents}</subform></subform></template>`;
const datasets = (data: string) => `<datasets><data><form><Page>${data}</Page></form></data></datasets>`;
const saved = (name: string, text: string) => `<form><subform name="form"><subform name="Page">
  <field name="${name}"><value><text>${text}</text></value></field></subform></subform></form>`;
const invoice = (targetData = '') => Document.Open(buildXfaPdf({
  template: template(field('quantity') + field('price') + field('total',
    calc('this.rawValue = quantity.rawValue * price.rawValue'))),
  datasets: datasets('<quantity>3</quantity><price>11</price>' + targetData),
  extra: { form: saved('total', '22') },
}));
const value = (doc: Document, name: string) => doc.Form.Get(`${page}.${name}[0]`)?.Value;
const row = '<subform name="Row" layout="tb"><occur min="0" initial="1" max="4"/>'
  + field('item') + '</subform>';

describe('opt-in XFA conversion events', () => {
  it('recalculates a stored total on request and reopens with the new value', () => {
    const doc = invoice();
    doc.ConvertXfaToAcroForm({ evaluateEvents: true });
    const reopened = Document.Open(doc.Save());
    const total = reopened.Form.Get(page + '.total[0]')!;
    expect(total.Value).toBe('33');
    const ap = reopened.resolve(total.Widgets[0].get('AP'));
    const normal = isDict(ap) && reopened.resolve(ap.get('N'));
    expect(normal && isStream(normal) && Buffer.from(decodeStream(normal)).toString('latin1')).toContain('(33)');
  });

  it('keeps the existing report and saved value when evaluation is omitted or disabled', () => {
    const a = invoice(), b = invoice();
    expect(a.ConvertXfaToAcroForm()).toEqual(b.ConvertXfaToAcroForm({ evaluateEvents: false }));
    expect(value(a, 'total')).toBe('22');
    expect(value(b, 'total')).toBe('22');
  });

  it.each([['<total/>', ''], ['<total>0</total>', '0']])('preserves supplied %s', (data, expected) => {
    const doc = invoice(data);
    doc.ConvertXfaToAcroForm({ evaluateEvents: true });
    expect(value(doc, 'total')).toBe(expected);
  });

  it('uses the calculated value for a form-ready visibility decision with sync/async parity', async () => {
    const bytes = buildXfaPdf({
      template: template(field('total', calc('2 * 3')) + field('details',
        event('ready', 'this.presence = total.rawValue > 5 ? "hidden" : "visible"'))),
    });
    const a = Document.Open(bytes), b = Document.Open(bytes);
    const opts = { evaluateEvents: true };
    const report = a.ConvertXfaToAcroForm(opts);
    expect(await b.ConvertXfaToAcroFormAsync(opts)).toEqual(report);
    for (const converted of [a, b]) {
      const doc = Document.Open(converted.Save());
      expect(value(doc, 'total')).toBe('6');
      expect(doc.Form.Get(page + '.details[0]')?.Dict.has('Rect')).toBe(false);
    }
  });

  it('creates the initialized row count and computes an aggregate over those instances', () => {
    const doc = Document.Open(buildXfaPdf({ template: template(
      event('initialize', '_Row.setInstances(3)') + row.replace(field('item'), field('item', calc('2 * 4')))
      + field('total', calc('Sum(Row[*].item)'))), datasets: datasets('<Row/>'),
    }));
    doc.ConvertXfaToAcroForm({ evaluateEvents: true });
    const reopened = Document.Open(doc.Save());
    expect(reopened.Form.Fields.filter(f => f.FullName.includes('.Row[')).map(f => f.Value)).toEqual(['8', '8', '8']);
    expect(value(reopened, 'total')).toBe('24');
  });

  it('reports the hybrid field that would be discarded and keeps every row', () => {
    const name = page + '.Row[2].item[0]';
    const doc = Document.Open(buildXfaPdf({ template: template(event('initialize', '_Row.setInstances(1)') + row),
      datasets: datasets('<Row/><Row/><Row/>'), acroFieldObjects: [`<< /FT /Tx /T (${name}) /V (retained) >>`],
    }));
    const report = doc.ConvertXfaToAcroForm({ evaluateEvents: true });
    expect(report.skipped).toContainEqual(expect.objectContaining({ what: 'event', name: page, event: 'initialize',
      reason: expect.stringContaining(name) }));
    const reopened = Document.Open(doc.Save());
    expect(reopened.Form.Get(name)?.Value).toBe('retained');
    expect(reopened.Form.Fields.filter(f => f.FullName.includes('.Row['))).toHaveLength(3);
  });

  it('can shrink generated rows while leaving the underlying XFA dataset available', () => {
    const doc = Document.Open(buildXfaPdf({ template: template(event('ready', '_Row.setInstances(1)') + row),
      datasets: datasets('<Row><item>A</item></Row><Row><item>B</item></Row>'),
    }));
    doc.ConvertXfaToAcroForm({ evaluateEvents: true, removeXfa: false });
    const reopened = Document.Open(doc.Save());
    expect(reopened.Form.Fields.map(f => f.Value)).toEqual(['A']);
    expect(reopened.GetXfaDatasetFields().map(f => f.value)).toEqual(['A', 'B']);
  });

  it('retains the last accepted layout when a later row count is out of bounds', () => {
    const doc = Document.Open(buildXfaPdf({ template: template(event('initialize', '_Row.setInstances(2)')
      + event('ready', '_Row.setInstances(5)') + row) }));
    const report = doc.ConvertXfaToAcroForm({ evaluateEvents: true });
    expect(report.skipped).toContainEqual(expect.objectContaining({ what: 'event', name: page, event: 'ready' }));
    expect(Document.Open(doc.Save()).Form.Fields.map(f => f.FullName)).toEqual([
      page + '.Row[0].item[0]', page + '.Row[1].item[0]',
    ]);
  });

  it('retains the saved value on a cycle and still computes an independent field', () => {
    const doc = Document.Open(buildXfaPdf({ template: template(
      field('a', calc('b * 2')) + field('b', calc('a * 3')) + field('other', calc('3 * 3'))),
      extra: { form: saved('a', 'prior') } }));
    const report = doc.ConvertXfaToAcroForm({ evaluateEvents: true });
    expect(value(doc, 'a')).toBe('prior');
    expect(value(doc, 'other')).toBe('9');
    expect(report.skipped).toContainEqual(expect.objectContaining({ what: 'event', event: 'calculate',
      reason: expect.stringMatching(/cycl/i) }));
  });

  it('keeps the saved selection when only the hybrid widget rejects the new option', () => {
    const name = page + '.choice[0]';
    const choice = '<field name="choice" w="2in" h="18pt"><ui><choiceList/></ui>'
      + '<items><text>One</text><text>Two</text></items>' + calc('"Two"') + '</field>';
    const doc = Document.Open(buildXfaPdf({ template: template(choice + field('copy', calc('choice'))),
      extra: { form: saved('choice', 'One') },
      acroFieldObjects: [`<< /FT /Ch /T (${name}) /Opt [(One)] >>`],
    }));
    const report = doc.ConvertXfaToAcroForm({ evaluateEvents: true });
    const reopened = Document.Open(doc.Save());
    expect(reopened.Form.Get(name)?.Value).toBe('One');
    expect(value(reopened, 'copy')).toBe('One');
    expect(report.skipped).toContainEqual(expect.objectContaining({ what: 'event', name, event: 'calculate' }));
  });

  it.each([
    ['unsupported expression', 'someLibrary(12)', {}],
    ['operation budget', '1 * 2', { maxEventOperations: 0 }],
    ['depth limit', '((((((7))))))', { maxEventDepth: 2 }],
  ] as const)('reports %s on its owner and keeps the previous display', (_label, expression, limits) => {
    const doc = Document.Open(buildXfaPdf({ template: template(field('total', calc(expression))),
      extra: { form: saved('total', 'prior') } }));
    const report = doc.ConvertXfaToAcroForm({ evaluateEvents: true, ...limits });
    expect(report.skipped).toContainEqual(expect.objectContaining({ what: 'event', name: page + '.total[0]', event: 'calculate' }));
    expect(value(Document.Open(doc.Save()), 'total')).toBe('prior');
  });

  it('evaluates the original DD 1155 template with fresh line-item data', () => {
    const original = Document.Open(readFileSync(new URL('./fixtures/xfa/dod-dd1155.pdf', import.meta.url)));
    const path = 'form1[0].page1[0].eighteen_twenty6[0].';
    // The distributed PDF has signature fields and explicit blanks on all
    // three values. Use its unmodified template in a fresh unsigned document.
    const doc = Document.Open(buildXfaPdf({ template: packetText(original, 'template'),
      datasets: '<datasets><data><form1><page1><eighteen_twenty6><twentyA>3</twentyA>'
        + '<twenty2A>12.5</twenty2A></eighteen_twenty6></page1></form1></data></datasets>',
    }));
    doc.ConvertXfaToAcroForm({ evaluateEvents: true });
    expect(Document.Open(doc.Save()).Form.Get(path + 'twenty3A[0]')!.Value).toBe('37.5');
  });
});
