import { rethrowLimit } from './errors.js';
import type { LoadLimits } from './loadlimits.js';

export type FormulaOperand = { field: string } | { literal: string | number | boolean | null };
type Resolve = (sheet: string | undefined, row: number, column: number) => FormulaOperand | undefined;

interface Cell { sheet?: string; row: number; column: number }
interface Reference { first: Cell; last?: Cell }
interface Scalar { code: string; depth: number }
type Value = Reference | Scalar;

const unsupported = Symbol('unsupported XLSX formula');
const precedence = new Map([
  ['=', 1], ['<>', 1], ['<', 1], ['<=', 1], ['>', 1], ['>=', 1],
  ['+', 2], ['-', 2], ['*', 3], ['/', 3], ['^', 4],
]);
// Keep the Acrobat expression and the compiler stack bounded even with an
// unlimited load policy. Excel itself limits formula source to 8192 characters.
const MAX_DEPTH = 256, MAX_SCRIPT = 1024 * 1024;
const context = 'XLSX calculation formula';

function cell(token: string, sheet?: string): Cell {
  const parts = /^\$?([A-Z]{1,3})\$?([1-9][0-9]{0,6})$/i.exec(token);
  if (!parts) throw unsupported;
  let column = 0;
  for (const ch of parts[1].toUpperCase()) column = column * 26 + ch.charCodeAt(0) - 64;
  const row = Number(parts[2]);
  if (row > 1048576 || column > 16384) throw unsupported;
  return { sheet, row: row - 1, column: column - 1 };
}

class FormulaCompiler {
  readonly fields: string[] = [];
  private readonly fieldIndex = new Map<string, number>();
  private readonly tokens: string[] = [];
  private index = 0;
  private work = 0;
  private operandBytes = 0;

  constructor(source: string, private resolve: Resolve, private limits: LoadLimits, private charge?: (n: number) => void) {
    limits.enforce('maxContentBytes', source.length, context);
    if (source.length > 8192) throw unsupported;
    // Sticky matching requires every input character to belong to a token.
    const lexer = /\s+|"(?:""|[^"])*"|'(?:''|[^'])*'|(?:\d+(?:\.\d*)?|\.\d+)(?:[Ee][+-]?\d+)?|[\p{L}_$][\p{L}\p{M}\p{Nd}_.$]*|<>|<=|>=|[-+*/^%():,!=<>]/uy;
    let pos = 0;
    while (pos < source.length) {
      const token = lexer.exec(source)?.[0];
      if (token === undefined) throw unsupported;
      pos = lexer.lastIndex;
      if (/^\s/.test(token)) continue;
      this.cost(1);
      this.tokens.push(token);
    }
  }

  private cost(n: number): void {
    this.work += n;
    this.limits.enforce('maxContentTokens', this.work, context);
    this.charge?.(n);
  }

  private depth(n: number): void {
    this.limits.enforce('maxNestingDepth', n, context);
    if (n > MAX_DEPTH) throw unsupported;
  }

  private size(n: number): void {
    this.limits.enforce('maxContentBytes', n, context);
    if (n > MAX_SCRIPT) throw unsupported;
  }

  // Bound expanded literals as they are collected, before joining a SUM range.
  private operand(text: string): string {
    this.operandBytes += text.length;
    this.size(this.operandBytes);
    return text;
  }

  private compound(code: string, depth: number): Scalar {
    this.depth(depth);
    this.size(code.length);
    return { code, depth };
  }

  private literal(value: string | number | boolean | null): string {
    if (typeof value === 'string') {
      this.size(this.operandBytes + value.length);
      return this.operand(JSON.stringify(value).replace(/[\x7f-\uffff]/g,
        ch => '\\u' + ch.charCodeAt(0).toString(16).padStart(4, '0')));
    }
    if (typeof value === 'number' && !Number.isFinite(value)) throw unsupported;
    return this.operand(String(value));
  }

  private read(ref: Cell): string {
    const value = this.resolve(ref.sheet, ref.row, ref.column);
    if (!value) throw unsupported;
    if ('literal' in value) return this.literal(value.literal);
    let i = this.fieldIndex.get(value.field);
    if (i === undefined) {
      i = this.fields.length;
      this.fieldIndex.set(value.field, i);
      this.fields.push(value.field);
    }
    return this.operand(`read(${i})`);
  }

  private scalar(value: Value): Scalar {
    if ('code' in value) return value;
    if (value.last) throw unsupported;
    return { code: this.read(value.first), depth: 0 };
  }

  private take(token: string): boolean {
    if (this.tokens[this.index] !== token) return false;
    this.index++;
    return true;
  }

  private require(token: string): void {
    if (!this.take(token)) throw unsupported;
  }

  private reference(token: string): Cell {
    if (!this.take('!')) return cell(token);
    const quoted = token.startsWith("'");
    if (!quoted && !/^[\p{L}_][\p{L}\p{M}\p{Nd}_.]*$/u.test(token)) throw unsupported;
    const sheet = quoted ? token.slice(1, -1).replace(/''/g, "'") : token;
    if (!sheet || /[\[\]:]/.test(sheet)) throw unsupported; // external and 3D references
    return cell(this.tokens[this.index++] ?? '', sheet);
  }

  private atom(level: number): Value {
    const token = this.tokens[this.index++];
    if (token === undefined) throw unsupported;
    if (token === '(') {
      const value = this.expression(1, level + 1);
      this.require(')');
      return value;
    }
    if (token === '+' || token === '-') {
      const arg = this.scalar(this.expression(6, level + 1));
      return this.compound(`(${token}number(${arg.code}))`, arg.depth + 1);
    }
    if (this.tokens[this.index] !== '!') {
      if (this.take('(')) return this.call(token.toUpperCase(), level + 1);
      if (token[0] === '"') return { code: this.literal(token.slice(1, -1).replace(/""/g, '"')), depth: 0 };
      if (/^[.\d]/.test(token)) return { code: this.literal(Number(token)), depth: 0 };
      if (/^(true|false)$/i.test(token)) return { code: this.literal(token.toUpperCase() === 'TRUE'), depth: 0 };
    }
    const first = this.reference(token);
    if (!this.take(':')) return { first };
    const last = this.reference(this.tokens[this.index++] ?? '');
    if (last.sheet !== undefined && last.sheet.toLowerCase() !== first.sheet?.toLowerCase()) throw unsupported;
    return { first, last };
  }

  private expression(min: number, level: number): Value {
    this.depth(level);
    let value = this.atom(level);
    // Excel binds unary signs first, then postfix percent, then left-associative power.
    while (min <= 5 && this.take('%')) {
      const arg = this.scalar(value);
      value = this.compound(`(number(${arg.code})/100)`, arg.depth + 1);
    }
    for (;;) {
      const op = this.tokens[this.index];
      const priority = precedence.get(op);
      if (priority === undefined || priority < min) return value;
      this.index++;
      const left = this.scalar(value);
      const right = this.scalar(this.expression(priority + 1, level + 1));
      const depth = Math.max(left.depth, right.depth) + 1;
      let code: string;
      if (priority === 1) {
        code = `compare(${left.code},${right.code},"${op}")`;
      } else if (op === '^') {
        code = `Math.pow(number(${left.code}),number(${right.code}))`;
      } else {
        code = `(number(${left.code})${op}number(${right.code}))`;
      }
      value = this.compound(code, depth);
    }
  }

  private call(name: string, level: number): Scalar {
    if (name === 'IF') {
      const cond = this.scalar(this.expression(1, level));
      this.require(',');
      const yes = this.scalar(this.expression(1, level));
      const no = this.take(',') ? this.scalar(this.expression(1, level)) : { code: this.literal(false), depth: 0 };
      this.require(')');
      const depth = Math.max(cond.depth, yes.depth, no.depth) + 1;
      return this.compound(`(truth(${cond.code})?${yes.code}:${no.code})`, depth);
    }
    if (name !== 'SUM') throw unsupported;
    const args: string[] = [];
    let depth = 1;
    do {
      const arg = this.expression(1, level);
      if ('code' in arg) {
        args.push(`number(${arg.code})`);
        depth = Math.max(depth, arg.depth + 1);
      } else {
        this.sumReference(arg, args);
      }
    } while (this.take(','));
    this.require(')');
    return this.compound(`sum([${args.join(',')}])`, depth);
  }

  private sumReference(ref: Reference, args: string[]): void {
    const { first, last = first } = ref;
    const top = Math.min(first.row, last.row), bottom = Math.max(first.row, last.row);
    const left = Math.min(first.column, last.column), right = Math.max(first.column, last.column);
    const count = (bottom - top + 1) * (right - left + 1);
    this.limits.enforce('maxContainerItems', args.length + count, context);
    this.cost(count);
    // At least one character per emitted operand. Apply even with disabled
    // policy limits before enumerating a range covering an entire worksheet.
    this.size(this.operandBytes + count);
    for (let row = top; row <= bottom; row++)
      for (let column = left; column <= right; column++)
        args.push(this.read({ sheet: first.sheet, row, column }));
  }

  compile(): string {
    this.take('=');
    const value = this.expression(1, 0);
    if (this.index !== this.tokens.length) throw unsupported;
    return this.scalar(value).code;
  }
}

export function compileXlsxFormula(source: string, resolve: Resolve, limits: LoadLimits, charge?: (count: number) => void):
    { expression: string; fields: string[] } | undefined {
  try {
    const parser = new FormulaCompiler(source, resolve, limits, charge);
    return { expression: parser.compile(), fields: parser.fields };
  } catch (e) {
    rethrowLimit(e);
    if (e !== unsupported) throw e;
    return undefined;
  }
}
