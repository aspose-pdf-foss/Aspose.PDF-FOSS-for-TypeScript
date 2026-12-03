import { describe, expect, it } from 'vitest';
import { parseXml } from '../src/xml.js';
import { layoutPages } from '../src/xfapage.js';
import { parseXfaTemplate, type XfaEventInstances } from '../src/xfatemplate.js';

const xml = (s: string) => parseXml(new TextEncoder().encode(`<template>${s}</template>`));
const state = (overrides: Partial<XfaEventInstances> = {}): XfaEventInstances => ({
  owners: new Map(), families: new Map(), counts: new Map(), presence: new Map(), ...overrides,
});
const row = '<subform name="Row"><occur min="0" initial="0" max="-1"/><field name="amount"/></subform>';

describe('conversion event instances', () => {
  it('records a zero-count family at its actual starting index and excludes the master and other root siblings', () => {
    const root = xml(`<subform name="Form" layout="tb"><pageSet><pageArea name="Master">
      <field name="header"/></pageArea></pageSet><draw name="Row"/>${row}<field name="total"/>
      </subform><subform name="Unused"><field name="other"/></subform>`);
    const events = state();
    parseXfaTemplate(root, undefined, events);
    expect([...events.owners.keys()]).toEqual(['Form[0]', 'Form[0].total[0]']);
    expect(events.owners.get('Form[0]')).toBe(root.children[0]);
    expect(events.families.get('Form[0].Row')).toEqual({ first: 1, count: 0, min: 0, max: -1 });
  });

  it('builds the overridden rows and applies presence to each individual layout node', () => {
    const root = xml(`<subform name="Form" layout="tb">${row}</subform>`);
    const events = state({ counts: new Map([['Form[0].Row', 2]]), presence: new Map([
      ['Form[0]', 'visible'], ['Form[0].Row[0].amount[0]', 'hidden'], ['Form[0].Row[1]', 'hidden'],
    ]) });
    const result = parseXfaTemplate(root, undefined, events);
    expect(result.fields.map(f => f.name)).toEqual(['Form[0].Row[0].amount[0]', 'Form[0].Row[1].amount[0]']);
    expect([...events.owners.keys()]).toEqual([
      'Form[0]', 'Form[0].Row[0]', 'Form[0].Row[0].amount[0]', 'Form[0].Row[1]', 'Form[0].Row[1].amount[0]',
    ]);
    expect(events.families.get('Form[0].Row')?.count).toBe(2);
    const body = result.body!.root;
    expect(body.presence).toBe('visible');
    expect(body.children.map(r => [r.presence, r.children[0].presence]))
      .toEqual([[undefined, 'hidden'], ['hidden', undefined]]);
    expect(parseXfaTemplate(root).fields).toEqual([]);
  });

  it('rejects count changes that would overlap positioned instances or alter duplicate declarations', () => {
    const root = xml(`<subform name="Form"><subform name="Flow" layout="tb">${row}${row}</subform>${row}</subform>`);
    const events = state({ counts: new Map([['Form[0].Row', 2], ['Form[0].Flow[0].Row', 2]]) });
    const result = parseXfaTemplate(root, undefined, events);
    expect(events.families.get('Form[0].Row')).toEqual({ first: 0, count: 0, min: 0, max: 1 });
    expect(events.families.has('Form[0].Flow[0].Row')).toBe(false);
    expect(result.fields).toEqual([]);
  });

  it('charges nested repeated descendants before constructing them', () => {
    const root = xml(`<subform name="Form" layout="tb"><subform name="Row" layout="tb">
      <occur min="0" initial="0" max="4"/><subform name="Cell"><occur initial="30" max="30"/>
      <field name="value"/></subform></subform></subform>`);
    let remaining = 20;
    const events = state({ counts: new Map([['Form[0].Row', 1]]), spend: (n = 1) => {
      remaining -= n;
      if (remaining < 0) throw new Error('exhausted');
    } });
    expect(() => parseXfaTemplate(root, undefined, events)).toThrow('exhausted');
    expect(events.owners.has('Form[0].Row[0].Cell[0]')).toBe(false);
  });

  it('hides the children that pagination places directly when the root is hidden', () => {
    const root = xml(`<subform name="Form" layout="tb"><pageSet><pageArea>
      <contentArea w="100pt" h="100pt"/></pageArea></pageSet>
      <field name="amount" w="20pt" h="10pt"/></subform>`);
    const events = state({ presence: new Map([['Form[0]', 'hidden']]) });
    const layout = layoutPages(parseXfaTemplate(root, undefined, events).body!);
    expect(layout.pages[0].placed.get('Form[0].amount[0]')).toMatchObject({ reason: expect.stringContaining('hidden') });
  });

  it('charges template-time bookend expansions without scheduling any copy as an event owner', () => {
    const root = xml(`<subform name="Form" layout="tb"><subform name="Row" layout="tb">
      <occur min="0" initial="0" max="-1"/><bookend leader="#head"/></subform>
      <proto><subform name="Header" id="head" layout="tb"><subform name="Cell">
      <occur initial="40" max="40"/><field name="value"/></subform></subform></proto></subform>`);
    const counts = new Map([['Form[0].Row', 1]]);
    const events = state({ counts });
    const result = parseXfaTemplate(root, undefined, events);
    expect(result.fields).toHaveLength(40);
    expect([...events.owners.keys()]).toEqual(['Form[0]', 'Form[0].Row[0]']);
    let remaining = 30;
    expect(() => parseXfaTemplate(root, undefined, state({ counts, spend: (n = 1) => {
      remaining -= n;
      if (remaining < 0) throw new Error('exhausted');
    } }))).toThrow('exhausted');
  });
});
