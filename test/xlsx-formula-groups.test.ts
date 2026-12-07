import { describe, it, expect } from 'vitest';
import { Document, LoadLimits, ResourceLimitError } from '../src/index.js';
import { buildXlsxImport } from './helpers/build-xlsx-import.js';

describe('XLSX grouped formula results', () => {
  it.each(['array', 'dataTable'])('protects stored and implicit %s outputs and their dependents', type => {
    const bytes = buildXlsxImport('<row r="2"><c r="A2"><f t="' + type + '" ref="A2:B3">'
      + (type === 'array' ? 'D2:E3*2' : '') + '</f><v>4</v></c><c r="B2"><v>6</v></c>'
      + '<c r="C2"><f>B2+1</f><v>7</v></c><c r="D2"><v>2</v></c></row>'
      + '<row r="3"><c r="A3"/><c r="C3"><f>B3+1</f><v>9</v></c>'
      + '<c r="D3"><f>D2+1</f><v>3</v></c></row>');
    const doc = Document.New();
    const { skipped } = doc.AddXlsx(bytes, { interactiveForms: true });
    const form = Document.Open(doc.Save()).Form;
    expect(form.Get('S2_B2')?.ReadOnly).toBe(true);
    expect(form.Get('S2_A3')?.ReadOnly).toBe(true);
    expect(form.Get('S2_B3')).toBeUndefined();
    for (const [addr, cache] of [['B2', '6'], ['C2', '7'], ['C3', '9']]) {
      expect(form.Get('S2_' + addr)?.Value).toBe(cache);
      expect(form.Get('S2_' + addr)?.Actions.calculate).toBeUndefined();
      expect(skipped.some(s => s.sheet === 'End' && s.address === addr && /unsupported/.test(s.reason))).toBe(true);
    }
    expect(form.Get('S2_D3')?.Actions.calculate?.type).toBe('javascript');
  });

  it('charges cumulative output range expansion only for interactive import', () => {
    const bytes = buildXlsxImport('<row r="2"><c r="A2"><f t="array" ref="A2:A101">2</f><v>2</v></c>'
      + '<c r="C2"><f t="array" ref="C2:C101">3</f><v>3</v></c></row>');
    const limits = LoadLimits.defaults.with({ maxContainerItems: 160 });
    const doc = Document.New();
    expect(() => doc.AddXlsx(bytes, { interactiveForms: true, limits })).toThrow(ResourceLimitError);
    expect(doc.Pages).toHaveLength(0);
    expect(doc.AddXlsx(bytes, { limits }).pages).toHaveLength(3);
  });
});
