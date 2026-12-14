/** Closed grammar for AcroForm actions. Parse the entire source before
 * interpreting any statement, including both arms of every branch. */
import { AfScanner } from './afcall.js';
import type { FormScriptOptions, UnrecognisedScript } from './afrules.js';
import { UnsupportedFeatureError } from './errors.js';

type Reason = NonNullable<UnrecognisedScript['reason']>;
export class ScriptFailure extends UnsupportedFeatureError {
  constructor(readonly reason: Reason) { super('AcroForm script: ' + reason); }
}

export function refuse(reason: Reason = 'unsupported'): never { throw new ScriptFailure(reason); }

export class ScriptBudget {
  private remaining: number;
  private readonly maxDepth: number;

  constructor(options: FormScriptOptions) {
    this.remaining = options.maxOperations ?? 100_000;
    this.maxDepth = options.maxDepth ?? 64;
    if (!Number.isInteger(this.remaining) || this.remaining < 1 || this.remaining > 100_000)
      throw new RangeError('maxOperations must be an integer from 1 to 100000');
    if (!Number.isInteger(this.maxDepth) || this.maxDepth < 1 || this.maxDepth > 64)
      throw new RangeError('maxDepth must be an integer from 1 to 64');
  }

  spend(cost: number): void {
    this.remaining -= cost;
    if (this.remaining < 0) refuse('work-limit');
  }

  step(depth: number): void {
    this.spend(1);
    if (depth > this.maxDepth) refuse('depth-limit');
  }
}

export type Scalar = string | number | boolean;
export type Expression =
  | { kind: 'literal'; value: Scalar | string[] }
  | { kind: 'local'; name: string }
  | { kind: 'index'; name: string; index: Expression }
  | { kind: 'field'; name: Expression; asString: boolean }
  | { kind: 'unary'; op: string; arg: Expression }
  | { kind: 'binary'; op: string; left: Expression; right: Expression }
  | { kind: 'choice'; test: Expression; yes: Expression; no: Expression }
  | { kind: 'call'; name: string; args: Expression[]; receiver?: Expression };

export type Statement =
  | { kind: 'assign'; name: string; op: string; value: Expression }
  | { kind: 'if'; test: Expression; yes: Statement[]; no: Statement[] }
  | { kind: 'for'; index: string; list: string; body: Statement[] }
  | { kind: 'return'; value: Expression };

export interface Helper { name: string; parameters: string[]; body: Statement[] }

const token = /[a-zA-Z_$][a-zA-Z0-9_$]*|(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?|===|!==|==|!=|<=|>=|&&|\|\||\+\+|--|\+=|-=|[{}();,.?:=<>+\-*/%!\[\]]/y;
const reserved = new Set(['this', 'event', 'if', 'else', 'var', 'for', 'return', 'function', 'true', 'false',
  'getField', 'Number', 'String', 'AFMakeNumber', 'util']);
const precedence = new Map(Object.entries({
  '||': 1, '&&': 2, '==': 3, '!=': 3, '===': 3, '!==': 3,
  '<': 4, '<=': 4, '>': 4, '>=': 4, '+': 5, '-': 5, '*': 6, '/': 6, '%': 6,
}));

export class ScriptParser {
  private readonly tokens: string[] = [];
  private pos = 0;
  private helper = false;

  /** Source length is charged before the caller's first recognition pass. */
  constructor(source: string, private readonly budget: ScriptBudget) {
    const scanner = new AfScanner(source);
    for (;;) {
      scanner.ws();
      if (scanner.bad) refuse();
      if (scanner.atEnd()) break;
      // A leading quote distinguishes decoded strings from punctuation and identifiers.
      this.tokens.push(scanner.sticky(token) ?? '"' + (scanner.string() ?? refuse()));
    }
  }

  private peek(): string { return this.tokens[this.pos] ?? ''; }
  private take(s: string): boolean {
    if (this.peek() !== s) return false;
    this.pos++;
    return true;
  }
  private need(s: string): void { if (!this.take(s)) refuse(); }
  private identifier(): string {
    const name = this.peek();
    if (!/^[a-zA-Z_$]/.test(name) || reserved.has(name)) refuse();
    this.pos++;
    return name;
  }

  declarations(): Helper[] {
    this.helper = true;
    const helpers: Helper[] = [];
    while (this.peek()) {
      this.need('function');
      const name = this.identifier();
      const names = new Set<string>();
      this.need('(');
      if (!this.take(')')) {
        do {
          const param = this.identifier();
          if (names.has(param)) refuse();
          names.add(param);
        } while (this.take(','));
        this.need(')');
      }
      this.need('{');
      helpers.push({ name, parameters: [...names], body: this.block(1) });
      this.take(';');
    }
    return helpers;
  }

  action(): Statement[] {
    const statements: Statement[] = [];
    while (this.peek()) statements.push(this.statement(1));
    return statements;
  }

  private block(depth: number): Statement[] {
    const body: Statement[] = [];
    while (!this.take('}')) body.push(this.statement(depth));
    return body;
  }

  private body(depth: number): Statement[] {
    return this.take('{') ? this.block(depth) : [this.statement(depth)];
  }

  private statement(depth: number): Statement {
    this.budget.step(depth);
    if (this.take('if')) {
      this.need('(');
      const test = this.expression(depth + 1);
      this.need(')');
      const yes = this.body(depth + 1);
      return { kind: 'if', test, yes, no: this.take('else') ? this.body(depth + 1) : [] };
    }
    // Only the canonical array traversal. No general loop condition or update.
    if (this.take('for')) {
      this.need('('); this.need('var');
      const index = this.identifier();
      this.need('='); this.need('0'); this.need(';'); this.need(index); this.need('<');
      const list = this.identifier();
      this.need('.'); this.need('length'); this.need(';'); this.need(index); this.need('++'); this.need(')');
      return { kind: 'for', index, list, body: this.body(depth + 1) };
    }
    let statement: Statement;
    if (this.helper && this.take('return')) {
      statement = { kind: 'return', value: this.expression(depth + 1) };
    } else {
      const declaration = this.take('var');
      let name: string;
      if (!this.helper && !declaration && this.take('event')) {
        this.need('.'); this.need('value'); name = 'event.value';
      } else name = this.identifier();
      const op = this.peek();
      if (!this.take('=') && (declaration || !(this.take('+=') || this.take('-=')))) refuse();
      statement = { kind: 'assign', name, op: declaration ? 'var' : op, value: this.expression(depth + 1) };
    }
    if (!this.take(';') && this.peek() && this.peek() !== '}') refuse();
    return statement;
  }

  private expression(depth: number, min = 0): Expression {
    this.budget.step(depth);
    let left = this.primary(depth);
    while (this.take('.')) {
      const name = this.identifier();
      if (!['replace', 'toUpperCase', 'toLowerCase', 'toFixed'].includes(name)) refuse();
      left = { kind: 'call', receiver: left, name, args: this.args(depth + 1) };
    }
    for (;;) {
      const op = this.peek(), rank = precedence.get(op);
      if (rank === undefined || rank < min) break;
      this.pos++;
      left = { kind: 'binary', op, left, right: this.expression(depth + 1, rank + 1) };
    }
    if (min === 0 && this.take('?')) {
      const yes = this.expression(depth + 1);
      this.need(':');
      return { kind: 'choice', test: left, yes, no: this.expression(depth + 1) };
    }
    return left;
  }

  private args(depth: number): Expression[] {
    this.need('(');
    const args: Expression[] = [];
    if (!this.take(')')) {
      do { args.push(this.expression(depth)); } while (this.take(','));
      this.need(')');
    }
    return args;
  }

  private primary(depth: number): Expression {
    const first = this.peek();
    if (this.take('(')) {
      const inner = this.expression(depth + 1);
      this.need(')');
      return inner;
    }
    if (this.take('+') || this.take('-') || this.take('!'))
      return { kind: 'unary', op: first, arg: this.expression(depth + 1, 7) };
    if (this.take('true') || this.take('false')) return { kind: 'literal', value: first === 'true' };
    if (first.startsWith('"')) { this.pos++; return { kind: 'literal', value: first.slice(1) }; }
    if (/^(?:\d|\.\d)/.test(first)) {
      this.pos++;
      if (!Number.isFinite(Number(first))) refuse();
      return { kind: 'literal', value: Number(first) };
    }
    if (this.take('[')) {
      const value: string[] = [];
      if (!this.take(']')) {
        do {
          if (!this.peek().startsWith('"')) refuse();
          value.push(this.tokens[this.pos++].slice(1));
        } while (this.take(','));
        this.need(']');
      }
      return { kind: 'literal', value };
    }
    if (!this.helper && this.take('event')) {
      this.need('.'); this.need('value');
      return { kind: 'local', name: 'event.value' };
    }
    if (first === 'this' || first === 'getField') {
      if (this.take('this')) this.need('.');
      this.need('getField'); this.need('(');
      const name = this.expression(depth + 1);
      this.need(')'); this.need('.');
      const asString = this.take('valueAsString');
      if (!asString) this.need('value');
      return { kind: 'field', name, asString };
    }
    if (this.take('util')) {
      this.need('.'); this.need('printf');
      return { kind: 'call', name: 'util.printf', args: this.args(depth + 1) };
    }
    if (this.take('Number') || this.take('String') || this.take('AFMakeNumber'))
      return { kind: 'call', name: first, args: this.args(depth + 1) };
    const name = this.identifier();
    if (this.peek() === '(') return { kind: 'call', name, args: this.args(depth + 1) };
    if (this.take('[')) {
      const index = this.expression(depth + 1);
      this.need(']');
      return { kind: 'index', name, index };
    }
    return { kind: 'local', name };
  }
}
