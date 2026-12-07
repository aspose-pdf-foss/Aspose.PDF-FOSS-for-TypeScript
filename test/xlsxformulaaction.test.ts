import { runInNewContext } from 'node:vm';
import { describe, expect, it } from 'vitest';
import { Document } from '../src/document.js';
import { worksheetCalculationAction } from '../src/xlsxformulaaction.js';
import { buildClassicPdf } from './helpers/build-pdf.js';

// Only run actions authored by these tests. The library treats PDF JavaScript as data.
function calculate(script: string, values: Record<string, string>, previous = 'cached'): unknown {
  const event = { value: previous };
  runInNewContext(script, {
    event,
    getField(name: string) {
      return Object.hasOwn(values, name) ? { value: values[name] } : null;
    },
  });
  return event.value;
}

// Simulate /CO dispatch and a text widget's string storage between two events.
function calculateField(action: string, field: { value: string }, fields: Map<string, { value: string }>): void {
  const event = { target: field, value: field.value };
  runInNewContext(action, { event, getField: (name: string) => fields.get(name) });
  field.value = String(event.value);
}

describe('worksheet calculation actions', () => {
  it('uses the workbook value behind a formatted cache and reads edited grouped numbers and percentages', () => {
    const script = worksheetCalculationAction('number(read(0)) * number(read(1))', ['Qty', 'Rate'],
      [['1,235', 1234.5], ['10%', 0.1]]);
    expect(calculate(script, { Qty: '1,235', Rate: '10%' })).toBe(123.45);
    expect(calculate(script, { Qty: '2,000', Rate: '12.5%' })).toBe(250);
  });

  it('recovers formatted precision and numeric-looking workbook text from numeric viewer getters', () => {
    const script = worksheetCalculationAction('sum([read(0),read(1)]) * 1000', ['Amount', 'Code'],
      [['1.20', 1.204], ['003', '003']]);
    const fields = [{ value: 1.2, valueAsString: '1.2' }, { value: 3, valueAsString: '3' }];
    const event = { value: 'cached', source: { name: 'Other' } };
    const context = { event, getField: (name: string) => fields[name === 'Amount' ? 0 : 1] };
    runInNewContext(script, context);
    expect(event.value).toBe(1204);
    fields[0] = { value: 1.3, valueAsString: '1.3' };
    runInNewContext(script, context);
    expect(event.value).toBe(1300);
    event.source.name = 'Code'; // The user committed "3" over the original text "003".
    runInNewContext(script, context);
    expect(event.value).toBe(4300);
    event.source.name = 'Other';
    runInNewContext(script, context);
    expect(event.value).toBe(4300);
  });

  it('uses the committed input when an edit exactly matches its original rounded display', () => {
    const script = worksheetCalculationAction('number(read(0)) * 1000', ['Amount'], [['1.20', 1.204]]);
    const amount = { value: 1.2, valueAsString: '1.20' };
    const event = { value: 'cached', source: { name: 'Amount' } };
    const context = { event, getField: () => amount };
    runInNewContext(script, context);
    expect(event.value).toBe(1200);
    event.source.name = 'Other';
    runInNewContext(script, context);
    expect(event.value).toBe(1200);
  });

  it('remembers edits made while an IF branch is inactive', () => {
    const script = worksheetCalculationAction('truth(read(0)) ? number(read(1)) * 1000 : 0', ['Enabled', 'Amount'],
      [['0', 0], ['1.20', 1.204]]);
    const enabled = { value: '0' }, amount = { value: '1.20' };
    const event = { value: 'cached', source: { name: 'Amount' } };
    const context = { event, getField: (name: string) => name === 'Enabled' ? enabled : amount };
    runInNewContext(script, context);
    expect(event.value).toBe(0);
    event.source.name = 'Enabled';
    enabled.value = '1';
    runInNewContext(script, context);
    expect(event.value).toBe(1200);
  });

  it('restores a formatted result when its recalculated raw value matches the cache', () => {
    const script = worksheetCalculationAction('number(read(0)) / 100', ['Quantity'], [], ['25.0%', 0.25]);
    expect(calculate(script, { Quantity: '50' }, '25.0%')).toBe(0.5);
    expect(calculate(script, { Quantity: '25' }, '0.5')).toBe('25.0%');
  });

  it('displays zero when an uncached formula recalculates a direct blank cell reference', () => {
    const script = worksheetCalculationAction('read(0)', ['Blank'], [['', null]], ['', null]);
    expect(calculate(script, { Blank: '' }, '')).toBe(0);
  });

  it('retains the saved value on invalid arithmetic and missing inputs, including non-finite intermediate values', () => {
    const script = worksheetCalculationAction('number(read(0)) / number(read(1))', ['Amount', 'Days']);
    for (const days of ['0', 'NaN', 'three', '3,00', '1e999']) {
      expect(calculate(script, { Amount: '9', Days: days })).toBe('cached');
    }
    expect(calculate(script, { Amount: '9' })).toBe('cached');
    const invalid = worksheetCalculationAction('compare(1/0, 0, ">")', []);
    expect(calculate(invalid, {})).toBe('cached');
  });

  it('compares text without case, ignores text and booleans in a SUM range, and reads only the selected IF branch', () => {
    const script = worksheetCalculationAction(
      'truth(compare(read(0), "open", "=")) ? sum([read(1), read(2), read(3)]) : number(read(4))',
      ['State', 'Number', 'Literal', 'Flag', 'Other'], [['OPEN', 'OPEN'], ['003', 3], ['002', '002'], ['TRUE', true]]);
    expect(calculate(script, { State: 'OPEN', Number: '003', Literal: '002', Flag: 'TRUE' })).toBe(3);
    expect(calculate(script, { State: 'closed', Other: '7' })).toBe(7);
    expect(calculate(worksheetCalculationAction('compare(read(0), 0, "<>")', ['A']), { A: '' })).toBe('FALSE');
  });

  it('distinguishes calculated text and numbers with identical display in a subsequent SUM', () => {
    const input = { value: '1' };
    const formula = { value: '0' };
    const fields = new Map([['Input', input], ['Formula', formula]]);
    const upstream = worksheetCalculationAction('truth(read(0)) ? "123" : 123', ['Input']);
    const downstream = worksheetCalculationAction('sum([read(0)])', ['Formula']);
    const total = { value: 'cached' };
    calculateField(upstream, formula, fields);
    calculateField(downstream, total, fields);
    expect([formula.value, total.value]).toEqual(['123', '0']);
    input.value = '0';
    calculateField(upstream, formula, fields);
    calculateField(downstream, total, fields);
    expect([formula.value, total.value]).toEqual(['123', '123']);
  });

  it('retains all dependent results on an arithmetic error and resumes the chain after a valid edit', () => {
    const input = { value: '2' }, quotient = { value: '5' }, result = { value: '7' };
    const fields = new Map([['A', input], ['B', quotient]]);
    const divide = worksheetCalculationAction('10 / number(read(0))', ['A']);
    const add = worksheetCalculationAction('number(read(0)) + number(read(1))', ['A', 'B']);
    for (const [value, expectedQuotient, expectedResult] of [['2', '5', '7'], ['0', '5', '7'], ['4', '2.5', '6.5']]) {
      input.value = value;
      calculateField(divide, quotient, fields);
      calculateField(add, result, fields);
      expect([quotient.value, result.value]).toEqual([expectedQuotient, expectedResult]);
    }
  });

  const rect: [number, number, number, number] = [10, 10, 100, 30];
  const source = () => Document.Open(buildClassicPdf(2));
  function addResult(doc: Document, script: string): void {
    doc.Form.AddTextField({ name: 'Result', value: 'cached', page: 2, rect,
      actions: { calculate: { type: 'javascript', script } } });
  }
  function scriptOf(doc: Document, name: string): string {
    const action = doc.Form.Get(name)?.Actions.calculate;
    if (action?.type !== 'javascript') throw new Error('missing calculation');
    return action.script;
  }

  it('rebinds to the incoming fields after append, including a field name used as a string result', () => {
    const original = source();
    original.Form.AddTextField({ name: 'Amount', value: '3', page: 1, rect });
    addResult(original, worksheetCalculationAction('truth(read(0)) ? "Amount" : "zero"', ['Amount']));
    original.Append(original);
    const out = Document.Open(original.Save());
    const fields = { Amount: '0', Amount_2: '4' };
    expect(calculate(scriptOf(out, 'Result'), fields)).toBe('zero');
    expect(calculate(scriptOf(out, 'Result_2'), fields)).toBe('Amount');
    out.Append(out);
    expect(calculate(scriptOf(Document.Open(out.Save()), 'Result_2_2'),
      { Amount_2: '0', Amount_2_2: '5' })).toBe('Amount');
  });

  it('preserves the cache after copying the result page without its input into a document with a matching name', () => {
    const original = source(), target = source();
    for (const doc of [original, target]) doc.Form.AddTextField({ name: 'Amount', value: '7', page: 1, rect });
    addResult(original, worksheetCalculationAction('number(read(0)) + 1', ['Amount']));
    target.Append(original.ExtractPages([2]));
    const result = Document.Open(target.Save()).Form.Get('Result')!;
    expect(result.Value).toBe('cached');
    const action = result.Actions.calculate;
    if (action?.type === 'javascript') expect(calculate(action.script, { Amount: '7' })).toBe('cached');
  });

  it('preserves downstream results when projection omits a transitive dependency', () => {
    const original = source();
    original.Form.AddTextField({ name: 'Amount', value: '7', page: 1, rect });
    original.Form.AddTextField({ name: 'Days', value: '2', page: 2, rect });
    addResult(original, worksheetCalculationAction('number(read(0)) + 1', ['Amount']));
    original.Form.AddTextField({ name: 'Times', value: '16', page: 2, rect, actions: {
      calculate: { type: 'javascript', script: worksheetCalculationAction('number(read(0))*number(read(1))', ['Result', 'Days']) },
    } });
    const projected = Document.Open(original.ExtractPages([2]).Save());
    const result = { value: '8' }, days = { value: '5' }, times = { value: '16' };
    const fields = new Map([['Result', result], ['Days', days]]);
    calculateField(scriptOf(projected, 'Result'), result, fields);
    calculateField(scriptOf(projected, 'Times'), times, fields);
    expect([result.value, times.value]).toEqual(['8', '16']);
  });

  it('preserves user-modified scripts byte for byte when inputs are renamed', () => {
    const original = source();
    original.Form.AddTextField({ name: 'Amount', value: '9', page: 1, rect });
    const custom = worksheetCalculationAction('number(read(0)) + 1', ['Amount']) + '\nevent.value = "custom";';
    addResult(original, custom);
    original.Append(original);
    expect(scriptOf(Document.Open(original.Save()), 'Result_2')).toBe(custom);
  });
});
