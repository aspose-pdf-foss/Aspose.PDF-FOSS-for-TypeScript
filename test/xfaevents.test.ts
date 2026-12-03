import { describe, expect, it } from 'vitest';
import { parseXml } from '../src/xml.js';
import { parseXfaDataGroups, parseXfaDatasets, parseXfaGlobals } from '../src/xfadata.js';
import { evaluateXfaEvents } from '../src/xfaevents.js';

const xml = (s: string) => parseXml(Buffer.from(s));
const calc = (name: string, expression: string) =>
  `<field name="${name}"><ui><textEdit/></ui><calculate><script contentType="application/x-formcalc">${expression}</script></calculate></field>`;
const event = (phase: string, script: string) =>
  `<event activity="${phase}" ref="$form"><script contentType="application/x-javascript">${script}</script></event>`;

function run(body: string, data = '', options: { maxEventOperations?: number; maxEventDepth?: number } = {},
  hybrid: Map<string, string | undefined> = new Map(), saved: Map<string, string> = new Map()) {
  const root = xml(`<template><subform name="F" layout="tb">${body}</subform></template>`);
  const dataset = xml(`<data>${data}</data>`);
  const diagnostics: Array<[string, string, string]> = [];
  const result = evaluateXfaEvents(root, parseXfaDataGroups(dataset), parseXfaDatasets(dataset),
    parseXfaGlobals(dataset), saved, hybrid, options, (name, phase, reason) => diagnostics.push([name, phase, reason]));
  return { ...result, diagnostics };
}

describe('conversion event lifecycle', () => {
  it('resolves dependencies and wildcard occurrences from the owning instance', () => {
    const body = `${calc('Total', 'Sum(Row[*].Extended)')}<subform name="Row"><occur min="1" max="4"/>
      ${calc('Extended', 'Units * Price')}<field name="Units"/><field name="Price"/></subform>`;
    const result = run(body, '<F><Row><Units>3</Units><Price>5</Price></Row><Row><Units>8</Units><Price>2</Price></Row></F>');
    expect(result.diagnostics).toEqual([]);
    expect(Object.fromEntries(result.computed)).toEqual({
      'F[0].Row[0].Extended[0]': '15', 'F[0].Row[1].Extended[0]': '16', 'F[0].Total[0]': '31',
    });
  });

  it('reports the cycle for each affected calculation while evaluating an independent field', () => {
    const result = run(calc('A', 'B + 1') + calc('B', 'A + 1') + calc('C', '20 + 2'));
    expect([...result.computed]).toEqual([['F[0].C[0]', '22']]);
    expect(result.diagnostics.map(d => d[0]).sort()).toEqual(['F[0].A[0]', 'F[0].B[0]']);
    expect(result.diagnostics.every(d => d[1] === 'calculate' && /cycl/i.test(d[2]))).toBe(true);
  });

  it('uses the same calculated scalar type for forward and backward references', () => {
    const js = (name: string) => `<field name="${name}"><ui><textEdit/></ui><calculate><script>
      this.rawValue = Item.rawValue + 1</script></calculate></field>`;
    const result = run(js('Before') + calc('Item', '"2"').replace('<textEdit/>', '<numericEdit/>') + js('After'));
    expect(result.computed.get('F[0].Before[0]')).toBe('3');
    expect(result.computed.get('F[0].After[0]')).toBe('3');
  });

  it('keeps the previous count and a completed presence change on expansion exhaustion', () => {
    const result = run(`${event('initialize', 'A.presence = "hidden"')}${event('initialize', '_Row.setInstances(10000000)')}
      <field name="A"/><subform name="Row"><occur min="1" max="-1"/><field name="B"/></subform>`);
    expect(result.diagnostics).toHaveLength(1);
    expect(result.diagnostics[0][2]).toMatch(/work limit/i);
    expect(result.template.fields).toHaveLength(2);
    expect(result.template.body?.root.children[0].presence).toBe('hidden');
  });

  it('bounds dependency depth and still runs a later independent calculation', () => {
    const result = run(calc('A', 'B') + calc('B', 'C') + calc('C', 'D') + calc('D', '4') + calc('E', '5'),
      '', { maxEventDepth: 2 });
    expect(result.diagnostics[0][0]).toBe('F[0].A[0]');
    expect(result.diagnostics[0][2]).toMatch(/depth/i);
    expect(result.computed.has('F[0].A[0]')).toBe(false);
    expect(result.computed.get('F[0].E[0]')).toBe('5');
  });

  it('reads blank dataset values, hybrid values and saved values in order', () => {
    const result = run(calc('A', '99') + calc('B', '98') + '<field name="C"/>' + calc('D', 'B + C'),
      '<F><A/></F>', {}, new Map([['F[0].A[0]', '13'], ['F[0].B[0]', '4']]),
      new Map([['F[0].B[0]', '17'], ['F[0].C[0]', '7'], ['F[0].D[0]', '1000']]));
    expect([...result.computed]).toEqual([['F[0].D[0]', '11']]);
    expect(result.diagnostics).toEqual([]);
  });

  it('uses the owner snapshot during ready and recalculates aggregates after ready grows rows', () => {
    const result = run(`<subform name="Row" layout="tb"><occur min="1" initial="1" max="5"/>
      ${event('ready', '_Row.setInstances(Total.rawValue * 2)')}${calc('Item', '1')}</subform>
      ${calc('Total', 'Sum(Row[*].Item)')}`);
    expect(result.diagnostics).toEqual([]);
    expect(result.computed.get('F[0].Total[0]')).toBe('2');
    expect(result.computed.get('F[0].Row[1].Item[0]')).toBe('1');
  });

  it('refuses a count that would transfer a completed presence assignment to a different owner', () => {
    const result = run(`${event('initialize', 'Row[1].presence = "hidden"')}${event('initialize', '_Row.setInstances(2)')}
      <subform name="Row"><occur min="1" max="3"/><field name="X"/></subform><field name="Row"/>`);
    expect(result.diagnostics).toHaveLength(1);
    expect(result.diagnostics[0][2]).toContain('F[0].Row[1]');
    expect(result.template.fields.map(f => f.name)).toEqual(['F[0].Row[0].X[0]', 'F[0].Row[1]']);
    expect(result.template.body?.root.children[1].presence).toBe('hidden');
  });

  it('rejects instanceManager on a same-name field while allowing the manager of the current row', () => {
    const result = run(`${event('initialize', 'Row[1].instanceManager.setInstances(1)')}
      <subform name="Row"><occur min="1" max="3"/></subform><field name="Row"/>
      <subform name="Other"><occur min="1" max="2"/>${event('initialize', 'this.instanceManager.setInstances(2)')}
      <field name="X"/></subform>`);
    expect(result.diagnostics).toHaveLength(1);
    expect(result.diagnostics[0][0]).toBe('F[0]');
    expect(result.template.fields.at(-1)?.name).toBe('F[0].Other[1].X[0]');
  });

  it('falls back to the saved total if its referenced row is removed at ready', () => {
    const result = run(`${calc('Total', 'Row[1].Qty')}${event('ready', '_Row.setInstances(1)')}
      <subform name="Row"><occur min="1" initial="2" max="3"/>${calc('Qty', '2')}</subform>`,
      '', {}, new Map(), new Map([['F[0].Total[0]', 'original']]));
    expect(result.computed.has('F[0].Total[0]')).toBe(false);
    expect(result.diagnostics[0][0]).toBe('F[0].Total[0]');
  });

  it('declines server-only scripts and adds numeric raw values as numbers in JavaScript', () => {
    const result = run(`<field name="Qty"><ui><numericEdit/></ui></field>
      <field name="Total"><ui><textEdit/></ui><calculate><script>this.rawValue = Qty.rawValue + 1</script></calculate></field>
      <field name="Code"><ui><textEdit/></ui><calculate><script runAt="server">this.rawValue = 2</script></calculate></field>`,
      '<F><Qty>2</Qty></F>');
    expect([...result.computed]).toEqual([['F[0].Total[0]', '3']]);
    expect(result.diagnostics[0][2]).toMatch(/server/i);
  });

  it('uses the saved choice export when a calculation proposes a value outside the list', () => {
    const result = run(calc('Copy', 'Choice') + calc('Long', '1' + ' '.repeat(4000)) +
      `<field name="Choice"><ui><choiceList/></ui><items><text>One</text><text>Two</text></items>
        <calculate><script contentType="application/x-formcalc">"Unknown"</script></calculate></field>`,
      '', { maxEventOperations: 1000 }, new Map(), new Map([['F[0].Choice[0]', 'One']]));
    expect([...result.computed]).toEqual([['F[0].Copy[0]', 'One']]);
    expect(result.diagnostics.map(d => d[0])).toEqual(['F[0].Choice[0]', 'F[0].Long[0]']);
  });

  it('refuses to remove an existing hybrid row even if it has no stored value', () => {
    const result = run(`${event('initialize', '_Row.setInstances(0)')}
      <subform name="Row"><occur min="0" initial="2" max="5"/><field name="A"/></subform>`,
      '', {}, new Map([['F[0].Row[1].A[0]', undefined]]));
    expect(result.template.fields).toHaveLength(2);
    expect(result.diagnostics).toHaveLength(1);
    expect(result.diagnostics[0].slice(0, 2)).toEqual(['F[0]', 'initialize']);
    expect(result.diagnostics[0][2]).toContain('F[0].Row[1].A[0]');
  });
});
