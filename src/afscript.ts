/** Interpret the closed AcroForm syntax over scalar values and immutable string
 * lists. A field lookup returns a value, never a PDF object or a host function. */
import { rethrowLimit } from './errors.js';
import { makeNumber, printfFixed } from './afnumber.js';
import type { FormScriptOptions } from './afrules.js';
import {
  refuse, ScriptBudget, ScriptFailure, ScriptParser,
  type Expression, type Helper, type Scalar, type Statement,
} from './afsyntax.js';

type Value = Scalar | string[];
type Locals = Map<string, Value>;
type ReadField = (name: string, depth: number) => Scalar;

function scalar(value: Value): Scalar { return Array.isArray(value) ? refuse() : value; }
function finite(n: number): number { return Number.isFinite(n) ? n : refuse(); }
function number(value: Scalar): number { return finite(Number(value)); }
function local(scope: Locals, name: string): Value { return scope.get(name) ?? refuse(); }

function binary(op: string, a: Scalar, b: Scalar): Scalar {
  switch (op) {
    case '===': return a === b;
    case '!==': return a !== b;
    case '==': return a == b;
    case '!=': return a != b;
    case '<': return a < b;
    case '<=': return a <= b;
    case '>': return a > b;
    case '>=': return a >= b;
    case '+': return typeof a === 'string' || typeof b === 'string'
      ? String(a) + String(b) : finite(Number(a) + Number(b));
    case '-': return finite(number(a) - number(b));
    case '*': return finite(number(a) * number(b));
    case '/': return finite(number(a) / number(b));
    case '%': return finite(number(a) % number(b));
    default: return refuse();
  }
}

function method(name: string, value: Scalar, args: Value[]): Scalar {
  if (name === 'toFixed' && typeof value === 'number' && args.length === 1) {
    const digits = number(scalar(args[0]));
    if (Number.isInteger(digits) && digits >= 0 && digits <= 100) return value.toFixed(digits);
  }
  if (typeof value !== 'string') refuse();
  if (name === 'toUpperCase' && !args.length) return value.toUpperCase();
  if (name === 'toLowerCase' && !args.length) return value.toLowerCase();
  if (name === 'replace' && args.length === 2 && typeof args[0] === 'string' && typeof args[1] === 'string') {
    // Literal replacements only. No regular expressions or replacement templates.
    const replacement = args[1];
    if (replacement.includes('$')) refuse();
    return value.replace(args[0], () => replacement);
  }
  return refuse();
}

export function checkScriptOptions(options: FormScriptOptions): void {
  if (!options || typeof options !== 'object') throw new TypeError('Expected form script options');
  if (options.customScripts !== undefined && typeof options.customScripts !== 'boolean')
    throw new TypeError('customScripts must be a boolean');
}

/** One operation shares its work allowance and helper table across all fields.
 * Each action and function invocation has a fresh local scope. */
export class FormScripts {
  readonly budget: ScriptBudget;
  private helpers?: Map<string, Helper | null>;

  constructor(options: FormScriptOptions, private readonly documents: () => readonly { script: string }[]) {
    this.budget = new ScriptBudget(options);
  }

  helper(name: string): Helper {
    if (!this.helpers) {
      const table = new Map<string, Helper | null>();
      for (const { script } of this.documents()) {
        this.budget.spend(1 + script.length);
        try {
          const declarations = new ScriptParser(script, this.budget).declarations();
          for (const fn of declarations) table.set(fn.name, table.has(fn.name) ? null : fn);
        } catch (e) {
          rethrowLimit(e);
          // Skip the entire name-tree entry if it is not declarations alone.
          if (!(e instanceof ScriptFailure) || e.reason !== 'unsupported') throw e;
        }
      }
      this.helpers = table;
    }
    return this.helpers.get(name) ?? refuse();
  }

  run(source: string, initial: string, read: ReadField, depth = 1): string {
    const body = new ScriptParser(source, this.budget).action();
    return new Invocation(this, read).run(body, initial, depth);
  }
}

/** Separate actions can call the same helper during a dependency lookup.
 * Recursion within one action is independent of cycles between fields. */
class Invocation {
  private readonly active = new Set<string>();
  constructor(private readonly scripts: FormScripts, private readonly read: ReadField) {}

  private charge(value: Value): Value {
    if (typeof value === 'string') this.scripts.budget.spend(value.length);
    return value;
  }

  run(body: Statement[], initial: string, depth: number): string {
    const scope: Locals = new Map([['event.value', initial]]);
    this.execute(body, scope, depth);
    return String(scalar(this.charge(local(scope, 'event.value'))));
  }

  private execute(body: Statement[], scope: Locals, depth: number): Scalar | undefined {
    this.scripts.budget.step(depth);
    const expression = (expr: Expression) => this.evaluate(expr, scope, depth + 1);
    for (const statement of body) {
      this.scripts.budget.step(depth);
      switch (statement.kind) {
        case 'return': return scalar(expression(statement.value));
        case 'assign': {
          const { name, op } = statement;
          if (op !== 'var' && !scope.has(name)) refuse();
          const value = expression(statement.value);
          if (op === '+=' || op === '-=') {
            const previous = scalar(this.charge(local(scope, name)));
            scope.set(name, this.charge(binary(op[0], previous, scalar(value))));
          } else scope.set(name, value);
          break;
        }
        case 'if': {
          const arm = scalar(expression(statement.test)) ? statement.yes : statement.no;
          const returned = this.execute(arm, scope, depth + 1);
          if (returned !== undefined) return returned;
          break;
        }
        case 'for': {
          const list = local(scope, statement.list);
          if (!Array.isArray(list) || statement.index === statement.list) refuse();
          for (let i = 0; i < list.length; i++) {
            scope.set(statement.index, i);
            const returned = this.execute(statement.body, scope, depth + 1);
            if (returned !== undefined) return returned;
            if (scope.get(statement.index) !== i || scope.get(statement.list) !== list) refuse();
          }
          scope.set(statement.index, list.length);
          break;
        }
      }
    }
    return undefined;
  }

  private evaluate(expr: Expression, scope: Locals, depth: number): Value {
    this.scripts.budget.step(depth);
    const next = (arg: Expression) => this.evaluate(arg, scope, depth + 1);
    switch (expr.kind) {
      case 'literal': return this.charge(expr.value);
      case 'local': return this.charge(local(scope, expr.name));
      case 'index': {
        const list = local(scope, expr.name), index = next(expr.index);
        if (!Array.isArray(list) || typeof index !== 'number' || !Number.isInteger(index)
          || index < 0 || index >= list.length) refuse();
        return this.charge(list[index]);
      }
      case 'field': {
        const name = next(expr.name);
        if (typeof name !== 'string') refuse();
        const value = scalar(this.charge(this.read(name, depth + 1)));
        if (expr.asString) return String(value);
        if (typeof value === 'string' && value.trim() && Number.isFinite(Number(value))) return Number(value);
        return value;
      }
      case 'unary': {
        const v = scalar(next(expr.arg));
        return expr.op === '!' ? !v : expr.op === '-' ? -number(v) : number(v);
      }
      case 'binary': {
        const a = scalar(next(expr.left));
        if (expr.op === '&&') return a && next(expr.right);
        if (expr.op === '||') return a || next(expr.right);
        return this.charge(binary(expr.op, a, scalar(next(expr.right))));
      }
      case 'choice': return next(scalar(next(expr.test)) ? expr.yes : expr.no);
      case 'call': {
        const receiver = expr.receiver && scalar(next(expr.receiver));
        const args = expr.args.map(next);
        if (receiver !== undefined) return this.charge(method(expr.name, receiver, args));
        return this.charge(this.call(expr.name, args, depth + 1));
      }
    }
  }

  private call(name: string, args: Value[], depth: number): Scalar {
    this.scripts.budget.step(depth);
    if (name === 'util.printf') {
      if (args.length !== 2 || typeof args[0] !== 'string') refuse();
      const m = /^([^%]*)%,([0-4])\.(\d{1,3})f([^%]*)$/.exec(args[0]);
      if (!m || Number(m[3]) > 100) refuse();
      return m[1] + printfFixed(Number(m[2]), Number(m[3]), number(scalar(args[1]))) + m[4];
    }
    if (name === 'Number' || name === 'String' || name === 'AFMakeNumber') {
      if (args.length !== 1) refuse();
      const value = scalar(args[0]);
      if (name === 'Number') return number(value);
      if (name === 'String') return String(value);
      return makeNumber(String(value)) ?? 0;
    }
    if (this.active.has(name)) refuse('cycle');
    const fn = this.scripts.helper(name);
    if (fn.parameters.length !== args.length) refuse();
    const scope: Locals = new Map(fn.parameters.map((p, i) => [p, args[i]]));
    this.active.add(name);
    try { return this.execute(fn.body, scope, depth) ?? refuse(); }
    finally { this.active.delete(name); }
  }
}
