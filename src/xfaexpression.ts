import { rethrowLimit, UnsupportedFeatureError } from './errors.js';

export type EventPhase = 'calculate' | 'initialize' | 'ready';
type Value = string | number | boolean;
type Expression =
  | { kind: 'literal'; value: Value }
  | { kind: 'reference'; path: string }
  | { kind: 'unary'; operator: string; operand: Expression }
  | { kind: 'binary'; operator: string; left: Expression; right: Expression }
  | { kind: 'choice'; test: Expression; yes: Expression; no: Expression }
  | { kind: 'sum' | 'count'; args: Expression[] };
type Program = { root: Expression; formcalc: boolean };
type Operation<K> = { kind: K; target: string; expression: Program };
export type EventOperation = Operation<'value'> | Operation<'presence'> | Operation<'count'>;

export class EventLimitError extends UnsupportedFeatureError {
  constructor(readonly limit: 'work' | 'depth') { super('XFA event ' + limit + ' limit exceeded'); }
}

export class EventBudget {
  private remaining: number;
  private readonly maxDepth: number;
  private lookupDepth = 0;

  constructor(maxWork = 100_000, maxDepth = 64) {
    this.remaining = Math.max(0, Math.min(100_000, Math.floor(maxWork) || 0));
    this.maxDepth = Math.max(0, Math.min(64, Math.floor(maxDepth) || 0));
  }

  spend(n = 1): void {
    if (!Number.isSafeInteger(n) || n < 0 || n > this.remaining) {
      this.remaining = 0;
      throw new EventLimitError('work');
    }
    this.remaining -= n;
  }

  depth(n: number): void {
    if (this.lookupDepth + n > this.maxDepth) throw new EventLimitError('depth');
  }

  // Lookup may synchronously calculate another field. Those expression frames
  // are on top of the ones waiting for the lookup result.
  lookup(n: number, path: string, resolve: (path: string) => Value[]): Value[] {
    this.depth(n);
    this.lookupDepth += n;
    try { return resolve(path); }
    finally { this.lookupDepth -= n; }
  }
}

function refuse(reason: string): never { throw new UnsupportedFeatureError(reason); }

const jsLanguages = new Set(['application/x-javascript', 'application/javascript', 'text/javascript', 'javascript']);
const fcLanguages = new Set(['application/x-formcalc', 'text/formcalc', 'formcalc']);
const token = /\s+|[A-Za-z_$][A-Za-z_0-9$]*|(?:\d+\.?\d*|\.\d+)(?:[Ee][+-]?\d+)?|===|!==|==|!=|<>|<=|>=|\+\+|--|[-+*/%(),.:?=<>\[\];]/y;
const jsString = /"(?:[^"\\\r\n\u2028\u2029]|\\.)*"|'(?:[^'\\\r\n\u2028\u2029]|\\.)*'/y;
const fcString = /"(?:[^"]|"")*"/y;
const identifier = /^[A-Za-z_][A-Za-z_0-9]*$/;

function tokenize(text: string, formcalc: boolean, budget: EventBudget): string[] {
  const tokens: string[] = [];
  for (let at = 0; at < text.length;) {
    budget.spend();
    const quoted = text[at] === '"' || text[at] === "'";
    const pattern = quoted ? (formcalc ? fcString : jsString) : token;
    pattern.lastIndex = at;
    const match = pattern.exec(text);
    if (!match) refuse('Unsupported XFA script token at character ' + at);
    at += match[0].length;
    if (!/^\s/.test(match[0])) tokens.push(match[0]);
  }
  return tokens;
}

const formcalcOperators = new Map(Object.entries({
  eq: '==', ne: '!=', lt: '<', le: '<=', gt: '>', ge: '>=', '<>': '!=',
}));
const precedence = new Map(Object.entries({
  '==': 1, '===': 1, '!=': 1, '!==': 1, '<': 2, '<=': 2, '>': 2, '>=': 2,
  '+': 3, '-': 3, '*': 4, '/': 4, '%': 4,
}));

function isList(expr: Expression): boolean { return expr.kind === 'reference' && expr.path.includes('[*]'); }

class EventParser {
  private pos = 0;
  constructor(private tokens: string[], private formcalc: boolean, private budget: EventBudget) {}

  private peek(): string { return this.tokens[this.pos] ?? ''; }
  private take(value: string): boolean {
    if (this.peek() !== value) return false;
    this.pos++;
    return true;
  }
  private require(value: string): void {
    if (!this.take(value)) refuse('Expected ' + value + ' in XFA script');
  }

  operation(phase: EventPhase): EventOperation {
    let op: { kind: EventOperation['kind']; target: string; expression: Expression };
    if (phase === 'calculate') {
      const owner = this.formcalc ? '$' : 'this';
      if (this.peek() === owner && this.tokens.slice(1, 4).join('') === '.rawValue=') this.pos = 4;
      else if (this.formcalc && this.peek() === '$' && this.tokens[1] === '=') this.pos = 2;
      op = { kind: 'value', target: 'this', expression: this.expression(1) };
    } else {
      const path = this.path(), member = path.pop();
      if (!path.length || path.some(part => part.includes('[*]'))) refuse('Expected a single XFA layout target');
      if (member === 'presence') {
        this.require('=');
        op = { kind: 'presence', target: path.join('.'), expression: this.expression(1) };
      } else {
        if (member !== 'setInstances') refuse('Unsupported XFA layout operation');
        const manager = path.pop()!;
        if (manager.startsWith('_') && identifier.test(manager.slice(1))) path.push(manager.slice(1));
        else if (manager !== 'instanceManager' || !path.length) refuse('Expected a named XFA instance manager');
        this.require('(');
        op = { kind: 'count', target: path.join('.'), expression: this.expression(1) };
        this.require(')');
      }
    }
    this.take(';');
    if (this.pos !== this.tokens.length) refuse('Unsupported trailing XFA script');
    return { ...op, expression: { root: op.expression, formcalc: this.formcalc } };
  }

  private path(): string[] {
    const parts: string[] = [];
    do {
      let part = this.peek();
      if (!parts.length && part === '$' && this.formcalc) part = 'this';
      else if (!identifier.test(part)) refuse('Expected an XFA field or subform name');
      this.pos++;
      if (this.take('[')) {
        const index = this.peek();
        if (index !== '*' && (!/^\d+$/.test(index) || !Number.isSafeInteger(Number(index)))) refuse('Invalid XFA occurrence index');
        this.pos++;
        this.require(']');
        part += '[' + index + ']';
      }
      parts.push(part);
    } while (this.take('.'));
    return parts;
  }

  private expression(depth: number, minPrecedence = 0, allowList = false): Expression {
    this.budget.depth(depth);
    this.budget.spend();
    let left = this.primary(depth, allowList);
    for (;;) {
      let operator = this.peek();
      if (this.formcalc && ['===', '!==', '!=', '%'].includes(operator)) refuse('Unsupported FormCalc operator');
      if (this.formcalc) operator = formcalcOperators.get(operator.toLowerCase()) ?? operator;
      const rank = precedence.get(operator);
      if (rank === undefined || rank < minPrecedence) break;
      if (isList(left)) refuse('An XFA wildcard must be a direct aggregate argument');
      this.pos++;
      this.budget.spend();
      const right = this.expression(depth + 1, rank + 1);
      left = { kind: 'binary', operator, left, right };
    }
    if (!this.formcalc && minPrecedence === 0 && this.take('?')) {
      this.budget.spend();
      const yes = this.expression(depth + 1);
      this.require(':');
      return { kind: 'choice', test: left, yes, no: this.expression(depth + 1) };
    }
    return left;
  }

  private primary(depth: number, allowList: boolean): Expression {
    const first = this.peek();
    if (this.take('(')) {
      const expr = this.expression(depth + 1, 0, allowList);
      this.require(')');
      return expr;
    }
    if (this.take('-') || this.take('+')) return { kind: 'unary', operator: first, operand: this.expression(depth + 1, 5) };
    if (/^(?:\d|\.\d)/.test(first)) {
      this.pos++;
      return { kind: 'literal', value: finite(Number(first)) };
    }
    if (/^["']/.test(first)) {
      this.pos++;
      const contents = first.slice(1, -1);
      const escapes: Record<string, string> = { n: '\n', r: '\r', t: '\t', '\\': '\\', '"': '"', "'": "'" };
      const value = this.formcalc ? contents.replace(/""/g, '"') : contents.replace(/\\(.)/g, (_, c: string) =>
        escapes[c] ?? refuse('Unsupported string escape in XFA script'));
      return { kind: 'literal', value };
    }
    if (this.take('true') || this.take('false')) return { kind: 'literal', value: first === 'true' };
    const parts = this.path();
    if (this.take('(')) {
      const name = parts[0].toLowerCase();
      if (!this.formcalc || parts.length !== 1 || !['if', 'sum', 'count'].includes(name)) refuse('Unsupported XFA function call');
      const args: Expression[] = [];
      do { args.push(this.expression(depth + 1, 0, name !== 'if')); } while (this.take(','));
      this.require(')');
      if (name === 'if') {
        if (args.length !== 3) refuse('FormCalc If requires three arguments');
        return { kind: 'choice', test: args[0], yes: args[1], no: args[2] };
      }
      return { kind: name === 'sum' ? 'sum' : 'count', args };
    }
    if (parts.length > 1 && parts.at(-1) === 'rawValue') parts.pop();
    else if (!this.formcalc) refuse('Expected an XFA rawValue reference');
    const expr: Expression = { kind: 'reference', path: parts.join('.') };
    if (!allowList && isList(expr)) refuse('An XFA wildcard must be a direct aggregate argument');
    return expr;
  }
}

export function parseEventScript(text: string, language: string | undefined, phase: EventPhase, budget: EventBudget): EventOperation {
  budget.spend(text.length + (language?.length ?? 0));
  const declared = language?.trim().toLowerCase();
  function parse(formcalc: boolean): EventOperation {
    return new EventParser(tokenize(text, formcalc, budget), formcalc, budget).operation(phase);
  }
  if (declared) {
    if (jsLanguages.has(declared)) return parse(false);
    if (fcLanguages.has(declared)) return parse(true);
    return refuse('Unsupported XFA script language ' + declared);
  }
  // Omitted contentType defaults to FormCalc. Designer also emits the
  // current-field JavaScript assignment without a type (DD 1155).
  if (phase === 'calculate') return parse(!/^\s*this\s*\.\s*rawValue\s*=(?!=)/.test(text));
  try { return parse(true); }
  catch (error) {
    rethrowLimit(error);
    if (!(error instanceof UnsupportedFeatureError) || error instanceof EventLimitError) throw error;
    budget.spend(text.length);
    return parse(false);
  }
}

function finite(n: number): number {
  if (!Number.isFinite(n)) refuse('XFA expression requires a finite number');
  return n;
}

function numeric(value: Value, formcalc: boolean): number {
  const n = Number(value);
  return formcalc && Number.isNaN(n) ? 0 : finite(n);
}

function binary(op: string, a: Value, b: Value, formcalc: boolean): Value {
  // FormCalc compares two strings as strings, and promotes other operand
  // pairs to numbers. Arithmetic always promotes both operands.
  if (formcalc && (precedence.get(op)! >= 3 || typeof a !== 'string' || typeof b !== 'string')) {
    a = numeric(a, true);
    b = numeric(b, true);
  }
  switch (op) {
    case '===': return a === b;
    case '!==': return a !== b;
    case '==': return a == b;
    case '!=': return a != b;
    case '<': return a < b;
    case '<=': return a <= b;
    case '>': return a > b;
    case '>=': return a >= b;
    case '+':
      if (typeof a === 'string' || typeof b === 'string') return String(a) + String(b);
      return finite(Number(a) + Number(b));
    case '-': return finite(Number(a) - Number(b));
    case '*': return finite(Number(a) * Number(b));
    case '/': return finite(Number(a) / Number(b));
    case '%': return finite(Number(a) % Number(b));
    default: return refuse('Unsupported XFA expression operator');
  }
}

export function evaluateEventExpression(expression: Program, lookup: (path: string) => Value[], budget: EventBudget): Value {
  // Charge string operands before conversion, comparison or concatenation.
  function read(value: Value): Value {
    if (typeof value === 'string') budget.spend(value.length);
    return value;
  }

  function evaluate(expr: Expression, depth: number): Value {
    budget.depth(depth);
    budget.spend();
    switch (expr.kind) {
      case 'literal': return expr.value;
      case 'reference': {
        const values = budget.lookup(depth, expr.path, lookup);
        if (values.length !== 1) refuse('Unresolved or ambiguous XFA field ' + expr.path);
        return values[0];
      }
      case 'unary': {
        const n = numeric(read(evaluate(expr.operand, depth + 1)), expression.formcalc);
        return expr.operator === '-' ? -n : n;
      }
      case 'binary': {
        const a = read(evaluate(expr.left, depth + 1)), b = read(evaluate(expr.right, depth + 1));
        const value = binary(expr.operator, a, b, expression.formcalc);
        return expression.formcalc && typeof value === 'boolean' ? Number(value) : value;
      }
      case 'choice': {
        const test = evaluate(expr.test, depth + 1);
        const condition = expression.formcalc ? numeric(read(test), true) : test;
        return evaluate(condition ? expr.yes : expr.no, depth + 1);
      }
      case 'sum':
      case 'count': {
        let total = 0;
        for (const arg of expr.args) {
          let values: Value[];
          if (arg.kind === 'reference' && isList(arg)) {
            budget.spend();
            values = budget.lookup(depth + 1, arg.path, lookup);
          } else {
            values = [evaluate(arg, depth + 1)];
          }
          budget.spend(values.length);
          if (expr.kind === 'count') total += values.length;
          else for (const value of values) total = finite(total + numeric(read(value), true));
        }
        return total;
      }
    }
  }
  return evaluate(expression.root, 1);
}
