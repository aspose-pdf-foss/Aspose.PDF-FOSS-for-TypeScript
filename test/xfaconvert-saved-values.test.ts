import { describe, expect, it } from 'vitest';
import { Document } from '../src/document.js';
import { isDict, isString } from '../src/types.js';
import { decodePdfText } from '../src/metadata.js';
import { buildXfaPdf, DIFFERING_DEFAULT_TEMPLATE, POSITIONED_TEMPLATE } from './helpers/build-xfa-pdf.js';

const fieldName = 'form1[0].Page1[0].f[0]';
const template = DIFFERING_DEFAULT_TEMPLATE.replace('<ui><textEdit/></ui>',
  '<ui><numericEdit/></ui><calculate><script>1 + 1</script></calculate>');
const form = (fields: string) => `<form xmlns="http://www.xfa.org/schema/xfa-form/2.8/">
  <subform name="form1"><subform name="Page1">${fields}</subform></subform></form>`;
const total = '<field name="f"><value><decimal>42.50</decimal></value></field>';
const datasets = (data: string) => `<datasets><data><form1><Page1>${data}</Page1></form1></data></datasets>`;

describe('saved XFA form values during conversion', () => {
  it.each([false, true])('recovers the stored calculation across save and reopen (single XDP %s)', singleStream => {
    const doc = Document.Open(buildXfaPdf({ template, singleStream, extra: { form: form(total) } }));
    expect(doc.ConvertXfaToAcroForm().xfaRemoved).toBe(true);
    const reopened = Document.Open(doc.Save());
    const field = reopened.Form.Get(fieldName)!;
    expect(field.Value).toBe('42.50');
    const resetValue = reopened.resolve(field.Dict.get('DV'));
    expect(isString(resetValue) && decodePdfText(resetValue.bytes)).toBe('AUTHORED');
  });

  it.each([['<f>17</f>', '17'], ['<f/>', ''], ['<f>0</f>', '0']])(
    'keeps the dataset value for %s', (data, expected) => {
      const doc = Document.Open(buildXfaPdf({ template, datasets: datasets(data), extra: { form: form(total) } }));
      doc.ConvertXfaToAcroForm();
      const field = doc.Form.Get(fieldName)!;
      expect(field.Dict.has('V')).toBe(true);
      expect(field.Value).toBe(expected);
    });

  it('counts placeholders and ignores values in unrelated containers and field properties', () => {
    const repeated = template.replace('</field>', '</field><field name="f"><ui><textEdit/></ui></field>');
    const saved = form('<subform name="other">' + total + '</subform>'
      + '<field name="f"><items><value><text>item</text></value></items></field>' + total);
    const doc = Document.Open(buildXfaPdf({ template: repeated, extra: { form: saved } }));
    doc.ConvertXfaToAcroForm();
    expect(doc.Form.Get(fieldName)!.Dict.has('V')).toBe(false);
    expect(doc.Form.Get('form1[0].Page1[0].f[1]')!.Value).toBe('42.50');
  });

  it.each([[undefined, '42.50'], ['', ''], ['edited', 'edited']])(
    'recovers a hybrid value only when the AcroForm has no stored value (%s)', (existing, expected) => {
      const doc = Document.Open(buildXfaPdf({ template, extra: { form: form(total) },
        acroFieldObjects: [`<< /FT /Tx /T (${fieldName}) ${existing === undefined ? '' : `/V (${existing})`} >>`] }));
      doc.ConvertXfaToAcroForm();
      expect(doc.Form.Get(fieldName)!.Value).toBe(expected);
    });

  it.each([['', 'inherited'], ['<f1_01>16</f1_01>', '16']])(
    'resolves a hybrid with inherited /V and dataset input %s', (data, expected) => {
      const doc = Document.Open(buildXfaPdf({ template: POSITIONED_TEMPLATE, datasets: datasets(data),
        extra: { form: form('<field name="f1_01"><value><text>saved</text></value></field>') },
        acroFieldObjects: ['{HYBRID}'] }));
      const field = doc.Form.Get('form1[0].Page1[0].f1_01[0]')!;
      const parent = doc.resolve(field.Dict.get('Parent'));
      if (!isDict(parent)) throw new Error('expected a parent field');
      parent.set('V', { kind: 'string', bytes: new TextEncoder().encode('inherited') });
      doc.ConvertXfaToAcroForm();
      expect(doc.Form.Get(field.FullName)!.Value).toBe(expected);
    });
});
