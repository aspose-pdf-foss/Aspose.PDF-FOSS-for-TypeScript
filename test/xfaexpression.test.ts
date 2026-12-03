import { describe, expect, it } from 'vitest';
import { UnsupportedFeatureError } from '../src/errors.js';
import { EventBudget, EventLimitError, evaluateEventExpression, parseEventScript } from '../src/xfaexpression.js';
import type { EventPhase } from '../src/xfaexpression.js';

const js = 'application/x-javascript', fc = 'application/x-formcalc';
const values = new Map<string, (string | number | boolean)[]>([
  ['twentyA', ['12.5']], ['twenty2A', ['3']], ['Enabled', [1]], ['Title', ['cost']],
  ['Invoice[1].Row[*].Cost', [2, '3', 10]], ['Empty[*]', []], ['Ambiguous', [1, 2]],
  ['dollar', ['7']], ['amount', ['5']],
]);

function run(text: string, language: string | undefined, phase: EventPhase = 'calculate') {
  const budget = new EventBudget();
  const op = parseEventScript(text, language, phase, budget);
  const value = evaluateEventExpression(op.expression, path => values.get(path) ?? [], budget);
  return { kind: op.kind, target: op.target, value };
}

describe('bounded XFA conversion expressions', () => {
  it('reads the unlabelled rawValue assignment used by DD 1155', () => {
    expect(run('this.rawValue = twentyA.rawValue*twenty2A.rawValue', undefined))
      .toEqual({ kind: 'value', target: 'this', value: 37.5 });
  });

  it.each([
    ['10 - 2 * (1 + 3) / 4 - 1', js, 7],
    ['$.rawValue = -(-.5) + 2.5e1', fc, 25.5],
    ['Title.rawValue + "s"', js, 'costs'],
    ['twentyA + twenty2A', fc, 15.5],
    ['2 eq 1 + 1', fc, 1],
    ['"abc" eq 0', fc, 1],
    ['5 - "abc"', fc, 5],
    ['Sum(2, "abc", 5)', fc, 7],
    ['If("0", "hidden", "visible")', fc, 'visible'],
    ['sum(dollar + amount)', undefined, 12], // Unlabelled DD 3183 FormCalc.
    ['Sum(Invoice[1].Row[*].Cost)', '', 15],
    ['Title.rawValue !== "cost"', js, false],
    ['Sum(Invoice[1].Row[*].Cost, 5)', fc, 20],
    ['Count(Invoice[1].Row[*].Cost, 5)', fc, 4],
    ['Count(Empty[*])', fc, 0],
    ['"a""b"', fc, 'a"b'],
  ] as const)('evaluates %s', (script, language, result) => {
    expect(run(script, language).value).toBe(result);
  });

  it('evaluates only the selected presence branch', () => {
    expect(run('Details[1].presence = Enabled.rawValue > 0 ? "hidden" : Missing.rawValue;', js, 'ready'))
      .toEqual({ kind: 'presence', target: 'Details[1]', value: 'hidden' });
    expect(run('$.presence = If(Enabled lt 1, missing, "visible")', fc, 'initialize'))
      .toEqual({ kind: 'presence', target: 'this', value: 'visible' });
  });

  it.each(['Parent._Row.setInstances(2)', 'Parent.Row.instanceManager.setInstances(2)'])(
    'parses %s as an operation on the repeated family', script => {
      expect(run(script, js, 'initialize')).toEqual({ kind: 'count', target: 'Parent.Row', value: 2 });
    });

  it.each([
    ['this.rawValue = 2; other.rawValue = 4', js, 'calculate'],
    ['other.rawValue = 4', js, 'calculate'],
    ['2 + 2', 'text/plain', 'calculate'],
    ['1--2', js, 'calculate'],
    ['1 !== 2', fc, 'calculate'],
    ['1 != 2', fc, 'calculate'],
    ['Sum(Row[*].Cost)', js, 'calculate'],
    ['true ? 1 : 0', fc, 'calculate'],
    ['Sum(Row[1 + 1].Cost)', fc, 'calculate'],
    ['Row[*].Cost + 1', fc, 'calculate'],
    ['foo(2)', js, 'calculate'],
    ['this.rawValue = 3', js, 'initialize'],
    ['Row.setInstances(2)', js, 'ready'],
    ['Row.instanceManager.setInstances(2, 3)', js, 'ready'],
    ['Title.presence = "hidden"', js, 'calculate'],
    ['1 / 0', js, 'calculate'],
    ['Missing', fc, 'calculate'],
    ['Ambiguous', fc, 'calculate'],
    ['"unfinished', fc, 'calculate'],
  ] as const)('refuses incomplete or unsupported %s (%s)', (script, language, phase) => {
    expect(() => run(script, language, phase)).toThrow(UnsupportedFeatureError);
  });

  it('shares work across parsing and aggregate visits, and caps caller limits', () => {
    const op = parseEventScript('Sum(Invoice[1].Row[*].Cost)', fc, 'calculate', new EventBudget());
    expect(() => evaluateEventExpression(op.expression, () => values.get('Invoice[1].Row[*].Cost')!, new EventBudget(3)))
      .toThrow(EventLimitError);
    const budget = new EventBudget(2);
    budget.spend(2);
    expect(() => parseEventScript('1', fc, 'calculate', budget)).toThrow(/work/i);
    expect(() => new EventBudget(500_000).spend(100_001)).toThrow(/work/i);
    expect(() => parseEventScript(' '.repeat(100_001), fc, 'calculate', new EventBudget())).toThrow(/work/i);
  });

  it('checks nested syntax and left-associated evaluation before recursing', () => {
    expect(() => parseEventScript('('.repeat(500) + '1' + ')'.repeat(500), js, 'calculate', new EventBudget()))
      .toThrow(/depth/i);
    expect(() => run(Array.from({ length: 300 }, () => '1').join('+'), fc)).toThrow(/depth/i);
    expect(() => parseEventScript('1', fc, 'calculate', new EventBudget(200, 0))).toThrow(/depth/i);
  });

  it('accounts for the active expression frames when a lookup evaluates a dependency', () => {
    const expr = parseEventScript('1 + B', fc, 'calculate', new EventBudget()).expression;
    const budget = new EventBudget(1000, 4);
    let remaining = 3;
    function dependency(): number[] {
      if (remaining-- === 0) return [1];
      return [Number(evaluateEventExpression(expr, dependency, budget))];
    }
    expect(() => evaluateEventExpression(expr, dependency, budget)).toThrow(/depth/i);
    expect(evaluateEventExpression(expr, () => [2], budget)).toBe(3);
  });
});
