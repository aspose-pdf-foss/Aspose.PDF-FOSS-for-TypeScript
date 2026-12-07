import { runInNewContext } from 'node:vm';
import { describe, expect, it } from 'vitest';
import { ResourceLimitError } from '../src/errors.js';
import { LoadLimits } from '../src/loadlimits.js';
import { compileXlsxFormula, type FormulaOperand } from '../src/xlsxformula.js';

const limits = LoadLimits.defaults;
const blank = (): FormulaOperand => ({ literal: null });
type Resolver = Parameters<typeof compileXlsxFormula>[1];

function evaluate(source: string, resolve: Resolver = blank, read?: (i: number) => unknown) {
  const formula = compileXlsxFormula(source, resolve, limits);
  expect(formula).toBeDefined();
  return runInNewContext(formula!.expression, {
    read, number: Number, truth: Boolean,
    sum: (xs: unknown[]) => xs.reduce<number>((total, x) => total + (typeof x === 'number' ? x : 0), 0),
    compare: (a: number, b: number, op: string) => {
      switch (op) {
        case '<>': return a !== b;
        case '=': return a === b;
        case '<=': return a <= b;
        case '>=': return a >= b;
        case '<': return a < b;
        case '>': return a > b;
        default: throw new Error('unknown comparison');
      }
    },
  });
}

describe('XLSX calculation expressions', () => {
  it.each([
    ['(2+3)*4-8/2', 16], ['-2^2', 4], ['2^3^2', 64], ['1E-2+.5', .51],
    ['(1<2)=(3>=4)', false], ['2<=2', true], ['2>3', false], ['1<>2', true],
    ['if(FALSE,4,5)', 5], ['IF(FALSE,4)', false], ['IF(TRUE,4)', 4],
    ['IF(.2>10%,50*20%,0)', 10], ['-20%^2', .04000000000000001], ['4^50%', 2], ['50%%', .005],
    ['"text ""quoted"" Ω"', 'text "quoted" Ω'],
  ])('evaluates %s', (source, expected) => expect(evaluate(String(source))).toBe(expected));

  it('resolves mixed absolute and quoted references, assigning a single index per field', () => {
    const calls: unknown[] = [];
    const formula = compileXlsxFormula("'Lin''s Sheet'!$AA$12 + Data!a$3 + $B2", (sheet, row, col) => {
      calls.push([sheet, row, col]);
      return { field: sheet === 'Data' ? 'Other' : 'Repeated' };
    }, limits);
    expect(calls).toEqual([["Lin's Sheet", 11, 26], ['Data', 2, 0], [undefined, 1, 1]]);
    expect(formula?.fields).toEqual(['Repeated', 'Other']);
    expect(runInNewContext(formula!.expression, { number: Number, read: (i: number) => [7, 3][i] })).toBe(17);
  });

  it('expands a rectangle on its named sheet and treats text, booleans and blanks as references in SUM', () => {
    const cells = [[2, '9'], [true, null], [3, 5]];
    const resolve: Resolver = (sheet, row, col) => sheet === 'Tab' ? { literal: cells[row][col] } : undefined;
    expect(evaluate('SUM(Tab!A1:B3, Tab!B1, 4*2, TRUE)', resolve)).toBe(19);
    expect(evaluate('SUM(Tab!B3:A1)', resolve)).toBe(10);
  });

  it('only reads the selected IF branch at calculation time', () => {
    expect(evaluate('IF(TRUE,"OK",A1)', () => ({ field: 'unused' }), () => {
      throw new Error('unused branch was evaluated');
    })).toBe('OK');
  });

  it('resolves unquoted non-ASCII sheet names', () => {
    expect(evaluate('Résumé!A1+結果!B2', (sheet, row, col) =>
      sheet === 'Résumé' ? { literal: 5 } : sheet === '結果' ? { literal: row + col } : undefined)).toBe(7);
  });

  it.each(['NOW()', 'A1:B2', 'SUM(A1:Tab!B2)', 'IF(TRUE)', '1+',
    'Sheet1!A0', 'XFE1', 'A1048577', 'A1 A2', '[Book]Sheet!A1', 'SUM(A1,,B1)',
    '2e999', '"unfinished', '1;2', 'UNKNOWN', 'Tax[Cost]'])('declines %s', source => {
    expect(compileXlsxFormula(source, blank, limits)).toBeUndefined();
  });

  it('declines unresolved references including references inside ranges', () => {
    expect(compileXlsxFormula('SUM(A1:B2)', (_, r) => r === 0 ? blank() : undefined, limits)).toBeUndefined();
  });

  it('bounds large rectangles before reading any cells and charges the workbook for expanded cells', () => {
    let reads = 0, work = 0;
    const resolve = () => { reads++; return blank(); };
    expect(() => compileXlsxFormula('SUM(A1:XFD1048576)', resolve, limits)).toThrow(ResourceLimitError);
    expect(reads).toBe(0);
    compileXlsxFormula('SUM(A1:J10)', resolve, limits, n => { work += n; });
    expect(work).toBeGreaterThanOrEqual(100);
    expect(reads).toBe(100);
  });

  it('enforces caller-supplied syntax limits and safely declines excessive implementation nesting', () => {
    expect(() => compileXlsxFormula('1+2+3', blank, limits.with({ maxContentTokens: 4 }))).toThrow(ResourceLimitError);
    expect(() => compileXlsxFormula('((((1))))', blank, limits.with({ maxNestingDepth: 3 }))).toThrow(ResourceLimitError);
    expect(compileXlsxFormula('('.repeat(3000) + '1' + ')'.repeat(3000), blank, LoadLimits.unlimited())).toBeUndefined();
  });
});
