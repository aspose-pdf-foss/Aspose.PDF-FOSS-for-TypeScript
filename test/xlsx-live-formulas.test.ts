import { describe, expect, it } from 'vitest';
import { runInNewContext } from 'node:vm';
import { Document, LoadLimits, ResourceLimitError } from '../src/index.js';
import { isArray, isDict } from '../src/types.js';
import { buildXlsxImport } from './helpers/build-xlsx-import.js';

const row = '<row r="2"><c r="A2"><v>2</v></c>'
  + '<c r="B2"><f>IF(C2&gt;43,C2*2,0)</f><v>88</v></c>'
  + '<c r="C2"><f>SUM($A$2,\'Sales\'!$A$3)</f><v>44</v></c></row>';
const live = { interactiveForms: true } as const;
function order(doc: Document): string[] {
  const refs = doc.resolve(doc.Form.Dict?.get('CO'));
  const names = new Map(doc.Form.Fields.map(f => [f.Dict, f.FullName]));
  if (!isArray(refs)) return [];
  return refs.map(r => {
    const dict = doc.resolve(r);
    if (!isDict(dict) || !names.has(dict)) throw new Error('Calculation order includes an unknown field');
    return names.get(dict)!;
  });
}

describe('live XLSX calculations', () => {
  it('orders a forward reference and cross-sheet calculation after their sources for each import', () => {
    const doc = Document.New();
    const bytes = buildXlsxImport(row);
    doc.AddXlsx(bytes, live);
    doc.AddXlsx(bytes, live);
    const saved = Document.Open(doc.Save());
    expect(order(saved)).toEqual(['S0_A3', 'S2_C2', 'S2_B2', 'S0_A3_2', 'S2_C2_2', 'S2_B2_2']);
    for (const suffix of ['', '_2']) {
      const field = saved.Form.Get('S2_C2' + suffix)!;
      const calc = field.Actions.calculate;
      expect(calc?.type).toBe('javascript');
      if (calc?.type === 'javascript') {
        expect(calc.script).toContain('"S2_A2' + suffix + '"');
        expect(calc.script).toContain('"S0_A3' + suffix + '"');
      }
      expect(field.Value).toBe('44');
    }
    const plain = Document.New();
    plain.AddXlsx(bytes);
    expect(plain.Form.Fields).toHaveLength(0);
    expect(order(plain)).toEqual([]);
  });

  it('preserves caches and reports cycles, unsupported formulas and affected dependents by address', () => {
    const formulas = ['B2+1', 'A2+1', 'A2+3', 'VLOOKUP(1,A2:B2,2)', 'D2+1', '4*5'];
    const cells = formulas.map((f, i) => '<c r="' + 'ABCDEF'[i] + '2"><f>' + f + '</f><v>20</v></c>');
    const doc = Document.New();
    const result = doc.AddXlsx(buildXlsxImport('<row r="2">' + cells.join('') + '</row>'), live);
    expect(result.skipped.filter(s => s.sheet === 'End').map(s => s.address).sort())
      .toEqual(['A2', 'B2', 'C2', 'D2', 'E2']);
    expect(result.skipped.find(s => s.address === 'A2')?.reason).toMatch(/cycl/);
    expect(result.skipped.find(s => s.address === 'D2')?.reason).toMatch(/unsupported/);
    const saved = Document.Open(doc.Save());
    for (const a of 'ABCDE') {
      const field = saved.Form.Get('S2_' + a + '2')!;
      expect(field.Actions.calculate).toBeUndefined();
      expect(field.Value).toBe('20');
    }
    expect(order(saved)).toEqual(['S0_A3', 'S2_F2']);
  });

  it('refuses oversized formula ranges before appending any worksheet pages', () => {
    const doc = Document.New();
    doc.AddPage();
    const bytes = buildXlsxImport('<row r="2"><c r="A2"><f>SUM(B2:B1048576)</f><v>5</v></c></row>');
    expect(() => doc.AddXlsx(bytes, { ...live, limits: LoadLimits.defaults.with({maxContainerItems: 160}) }))
      .toThrow(ResourceLimitError);
    expect(doc.Pages).toHaveLength(1);
    expect(doc.Form.Fields).toHaveLength(0);
  });

  it('keeps array formulas, references to errors and external references as cached results', () => {
    const cells = '<row r="2"><c r="A2"><f t="array" ref="A2:A2">1+2</f><v>3</v></c>'
      + '<c r="B2" t="e"><v>#N/A</v></c><c r="C2"><f>SUM(B2,2)</f><v>12</v></c>'
      + '<c r="D2"><f>[1]External!A4</f><v>17</v></c><c r="E2"><f>9+1</f></c></row>';
    const doc = Document.New();
    const { skipped } = doc.AddXlsx(buildXlsxImport(cells), live);
    expect(skipped.filter(s => s.reason === 'unsupported-formula').map(s => s.address)).toEqual(['A2', 'C2', 'D2']);
    const saved = Document.Open(doc.Save());
    expect(['A2', 'C2', 'D2', 'E2'].map(a => saved.Form.Get('S2_' + a)?.Value)).toEqual(['3', '12', '17', '']);
    expect(order(saved)).toEqual(['S0_A3', 'S2_E2']);
  });

  it('uses the same final cell as the layout when the worksheet repeats an address', () => {
    const doc = Document.New();
    const cells = '<row r="2"><c r="A2"><f>10+1</f><v>11</v></c><c r="A2"><v>5</v></c>'
      + '<c r="B2"><f>A2*2</f><v>10</v></c></row>';
    doc.AddXlsx(buildXlsxImport(cells), live);
    const saved = Document.Open(doc.Save());
    expect(saved.Form.Get('S2_A2')?.ReadOnly).toBe(false);
    expect(saved.Form.Get('S2_A2')?.Value).toBe('5');
    expect(order(saved)).toEqual(['S0_A3', 'S2_B2']);
  });

  it('adds ISO date operands using their Excel serial values and declines invalid dates', () => {
    const doc = Document.New();
    const cells = '<row r="2"><c r="A2" t="d"><v>2024-01-01</v></c><c r="B2"><v>2</v></c>'
      + '<c r="C2"><f>SUM(A2,B2)</f><v>45294</v></c><c r="D2" t="d"><v>2024-02-31</v></c>'
      + '<c r="E2"><f>D2+1</f><v>10</v></c></row>';
    const { skipped } = doc.AddXlsx(buildXlsxImport(cells), live);
    const saved = Document.Open(doc.Save());
    const calc = saved.Form.Get('S2_C2')!.Actions.calculate;
    expect(calc?.type).toBe('javascript');
    if (calc?.type === 'javascript') {
      const event = { value: '45294' };
      runInNewContext(calc.script, { event, getField: () => ({ value: '3' }) });
      expect(Number(event.value)).toBe(45295);
    }
    expect(saved.Form.Get('S2_C2')!.Value).toBe('45294');
    expect(skipped).toContainEqual({ sheet: 'End', address: 'E2', reason: 'unsupported-formula' });
  });
});
