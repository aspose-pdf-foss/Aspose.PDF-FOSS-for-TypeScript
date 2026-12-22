import { describe, expect, it } from 'vitest';
import { formatActionScript, type ActionScriptResult, type PdfAction } from '../src/index.js';

describe('formatActionScript', () => {
  it('converts one-based local pages once and flags lost view settings', () => {
    const result: ActionScriptResult = formatActionScript({ type: 'goto', page: 1 });
    expect(result).toEqual({ status: 'formatted', script: 'this.pageNum = 0;' });
    expect(formatActionScript({ page: 42 })).toEqual({ status: 'formatted', script: 'this.pageNum = 41;' });
    const target = Object.freeze({ page: 4, view: Object.freeze({ type: 'FitH' as const, top: 72 }) });
    const expected = { status: 'formatted', script: 'this.pageNum = 3;', warning: 'view-omitted' };
    expect(formatActionScript(target)).toEqual(expected);
    expect(formatActionScript({ type: 'goto', ...target })).toEqual(expected);
  });

  it('distinguishes named destinations from menu commands with the same spelling', () => {
    expect(formatActionScript({ name: 'NextPage' })).toEqual({
      status: 'formatted', script: 'this.gotoNamedDest("NextPage");',
    });
    expect(formatActionScript({ type: 'named', name: 'NextPage' })).toEqual({
      status: 'formatted', script: 'app.execMenuItem("NextPage");',
    });
  });

  it('quotes every text slot, including line terminators, without evaluating it', () => {
    const text = '"); throw 1; //\\\r\n\t\0\u2028\u2029雪😀\ud800';
    const literal = String.raw`"\"); throw 1; //\\\r\n\t\u0000\u2028\u2029雪😀\ud800"`;
    expect(JSON.parse(literal)).toBe(text);
    for (const [result, script] of [
      [formatActionScript({ type: 'uri', uri: text }), `app.launchURL(${literal}, true);`],
      [formatActionScript({ name: text }), `this.gotoNamedDest(${literal});`],
      [formatActionScript({ type: 'named', name: text }), `app.execMenuItem(${literal});`],
      [formatActionScript({ type: 'submit', url: text }), `this.submitForm({cURL: ${literal}, cSubmitAs: "FDF"});`],
    ] as const) {
      expect(result).toEqual({ status: 'formatted', script });
    }
  });

  it.each([
    [undefined, 'FDF'], ['fdf', 'FDF'], ['xfdf', 'XFDF'], ['html', 'HTML'], ['pdf', 'PDF'],
  ] as const)('formats an entire form with format %s', (format, expected) => {
    const action = Object.freeze({ type: 'submit' as const, url: 'https://example.test/', format });
    expect(formatActionScript(action)).toEqual({
      status: 'formatted',
      script: `this.submitForm({cURL: "https://example.test/", cSubmitAs: "${expected}"});`,
    });
  });

  it('never widens a restricted submission or interpolates an unknown format', () => {
    const submit = { type: 'submit', url: 'https://example.test/' } as const;
    for (const options of [{ fields: [] }, { fields: ['name'] }, { exclude: true }]) {
      expect(formatActionScript({ ...submit, ...options })).toEqual({
        status: 'unsupported', reason: 'field-selection',
      });
    }
    expect(formatActionScript({ ...submit, format: 'other' } as never))
      .toEqual({ status: 'unsupported', reason: 'unsupported-format' });
  });

  it('rejects invalid page numbers without coercing them into source text', () => {
    for (const page of [0, -1, 1.5, NaN, Infinity, Number.MAX_SAFE_INTEGER + 1, '1' as never]) {
      expect(formatActionScript({ type: 'goto', page })).toEqual({ status: 'unsupported', reason: 'invalid-page' });
    }
  });

  it('reports malformed inputs without throwing or producing partial commands', () => {
    for (const bad of [null, undefined, {}, { name: '', page: 2 }, { name: '' },
      { type: 'named', name: 7 }, { type: 'uri', uri: '' }, { type: 'submit', url: null }]) {
      expect(formatActionScript(bad as never)).toEqual({ status: 'unsupported', reason: 'invalid-input' });
    }
  });

  it('refuses other actions, including raw scripts, without running or returning them', () => {
    const actions: PdfAction[] = [
      { type: 'reset' }, { type: 'hide', targets: ['a'] }, { type: 'setOCGState', state: [] },
      { type: 'launch', file: 'a.pdf' }, { type: 'gotoRemote', file: 'b.pdf', dest: { page: 2 } },
      { type: 'gotoEmbedded', target: [], dest: { name: 'a' } },
      { type: 'javascript', script: 'throw new Error("never run");' },
    ];
    for (const action of actions) {
      expect(formatActionScript(action)).toEqual({ status: 'unsupported', reason: 'unsupported-action' });
    }
  });
});
