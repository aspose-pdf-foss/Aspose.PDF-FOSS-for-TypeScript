import { describe, expect, it } from 'vitest';
import { Document } from '../src/document.js';
import { UnsupportedFeatureError } from '../src/errors.js';
import { LoadLimits } from '../src/loadlimits.js';
import { isDict, isStream, ref } from '../src/types.js';
import { buildXfaPdf, POSITIONED_TEMPLATE, type XfaPdfSpec } from './helpers/build-xfa-pdf.js';

const template = '<template xmlns="http://www.xfa.org/schema/xfa-template/3.3/"><subform name="form1">'
  + '<subform name="Page1"><field name="f1_01"><bind match="dataRef" ref="$record.saved"/></field>'
  + '</subform></subform></template>';
const fixture = (value: string, options: Partial<XfaPdfSpec> = {}) => Document.Open(buildXfaPdf({
  template, datasets: '<xfa:datasets xmlns:xfa="http://www.xfa.org/schema/xfa-data/1.0/">'
    + `<xfa:data><form1><saved>${value}</saved></form1></xfa:data></xfa:datasets>`,
  acroFieldObjects: ['{HYBRID}'], ...options,
}));

describe('whole-document XFA merge', () => {
  it('reopens duplicate hybrid forms with matching widget names and independent dataset bindings', () => {
    const first = fixture('one');
    const second = fixture('two', { singleStream: true });
    const merged = Document.Open(Document.Merge(first, second).Save());
    const fields = merged.GetXfaDatasetFields();
    expect(fields).toEqual([
      { dataPath: 'root[0].form1[0].saved[0]', value: 'one',
        boundNames: ['root[0].form1[0].Page1[0].f1_01[0]'] },
      { dataPath: 'root[0].form1_2[0].saved[0]', value: 'two',
        boundNames: ['root[0].form1_2[0].Page1[0].f1_01[0]'] },
    ]);
    expect(merged.Form.Fields.map(f => f.FullName)).toEqual(fields.flatMap(f => f.boundNames));
    merged.SetXfaDatasetValue(fields[1].dataPath, 'edited');
    merged.Form.Get(fields[1].boundNames[0])!.Value = 'second widget';
    const reopened = Document.Open(merged.Save());
    expect(reopened.GetXfaDatasetFields().map(f => f.value)).toEqual(['one', 'edited']);
    expect(reopened.Form.Get(fields[0].boundNames[0])!.Value).not.toBe('second widget');
    expect(reopened.Form.Get(fields[1].boundNames[0])!.Value).toBe('second widget');
    expect(second.GetXfaDatasetFields()[0].value).toBe('two');
  });

  it('retains a sole input’s original packets and rendering flag', () => {
    const input = fixture('one', { needsRendering: true, extra: { config: '<config/>' } });
    const merged = Document.Open(Document.Merge(input).Save());
    expect(merged.GetXfaDatasetFields()).toEqual(input.GetXfaDatasetFields());
    expect(merged.catalog().get('NeedsRendering')).toBe(true);
    const form = merged.resolve(merged.catalog().get('AcroForm'));
    const entries = isDict(form) && merged.resolve(form.get('XFA'));
    const config = Array.isArray(entries) && merged.resolve(entries[5]);
    expect(isStream(config) && new TextDecoder().decode(config.raw)).toBe('<config/>');
  });

  it('reserves incoming names for template-only dynamic forms and keeps implicit bindings', () => {
    const dynamic = (templates: string, records?: string) => Document.Open(buildXfaPdf({
      template: '<template>' + templates + '</template>', needsRendering: true,
      datasets: records && '<datasets><data>' + records + '</data></datasets>',
    }));
    const subform = '<subform name="A"><field name="f"/></subform>';
    const a = dynamic(subform);
    const b = dynamic(subform + subform.replace('"A"', '"A_2"'), '<A><f>2</f></A><A_2><f>3</f></A_2>');
    const merged = Document.Open(Document.Merge(a, b).Save());
    expect(merged.catalog().get('NeedsRendering')).toBe(true);
    expect(merged.GetXfaDatasetFields().map(f => [f.boundNames, f.value])).toEqual([
      [['root[0].A_3[0].f[0]'], '2'], [['root[0].A_2[0].f[0]'], '3'],
    ]);
  });

  it.each([
    [{ extra: { config: '<config/>' } }, /input 2.*config/i],
    [{ template: '' }, /input 2.*template/i],
    [{ template: template.replace('3.3', '2.8') }, /input 2.*namespace/i],
    [{ needsRendering: true }, /input 2.*NeedsRendering/i],
    [{ template: template.replace('dataRef', 'global') }, /input 2.*global/i],
    [{ template: template.replace('<subform name="Page1">', '<bind match="none"/><subform name="Page1">') },
      /input 2.*unbound top-level/i],
  ] as const)('reports incompatible input before returning a lossy merge', (spec, reason) => {
    const merge = () => Document.Merge(fixture('one'), fixture('two', spec));
    expect(merge).toThrow(UnsupportedFeatureError);
    expect(merge).toThrow(reason);
  });

  it('identifies an input with a missing XFA object even when it is the only input', () => {
    const input = fixture('one');
    const acro = input.resolve(input.catalog().get('AcroForm'));
    if (!isDict(acro)) throw new Error('missing fixture AcroForm');
    acro.set('XFA', ref(1000));
    expect(() => Document.Merge(input)).toThrow(/XFA merge input 1.*missing/i);
  });

  it('identifies the source whose page master disagrees with its stored page size', () => {
    const form = fixture('one', { template: POSITIONED_TEMPLATE });
    const wrongSize = fixture('two', { template: POSITIONED_TEMPLATE, mediaBox: [0, 0, 200, 300] });
    expect(() => Document.Merge(form, wrongSize)).toThrow(/input 2.*medium/i);
  });

  it('can merge a previously saved master composition with another source', () => {
    const form = () => fixture('value', { template: POSITIONED_TEMPLATE });
    const pair = Document.Open(Document.Merge(form(), form()).Save());
    const result = Document.Open(Document.Merge(pair, form()).Save());
    expect(result.Pages).toHaveLength(3);
    expect(result.Form.Fields).toHaveLength(3);
    expect(result.ConvertXfaToAcroForm().skipped).toEqual([]);
  });

  it('charges expanded XFA layout instances to the source resource policy', () => {
    const template = POSITIONED_TEMPLATE.replace('<subform name="Page1" layout="position">',
      '<subform name="Page1" layout="position"><occur min="24" initial="24" max="24"/>');
    const bytes = buildXfaPdf({ template, needsRendering: true });
    const source = Document.Open(bytes, { limits: LoadLimits.defaults.with({ maxContainerItems: 80 }) });
    expect(() => Document.Merge(source, source)).toThrow(expect.objectContaining({
      name: 'ResourceLimitError', limit: 'maxContainerItems',
    }));
  });

  it('reports a record name that would become two steps in an absolute binding', () => {
    const form = fixture('one', { datasets: '<datasets><data><order.form><saved>answer</saved></order.form>'
      + '<order><form><saved>other</saved></form></order></data></datasets>' });
    expect(form.GetXfaDatasetFields()[0].boundNames).toHaveLength(1);
    expect(() => Document.Merge(form, form)).toThrow(/input 1.*record.*order\.form/i);
  });

  it('copies a widgetless AcroForm value when retaining an original XFA packet set', () => {
    const form = fixture('one', { pages: 0, acroFieldObjects: ['<< /FT /Tx /T (approval) /V (signed-off) >>'] });
    expect(Document.Open(Document.Merge(form).Save()).Form.Get('approval')?.Value).toBe('signed-off');
  });
});
