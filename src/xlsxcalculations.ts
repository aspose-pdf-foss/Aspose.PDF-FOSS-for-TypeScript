import { encodeAction } from './actions.js';
import type { Document } from './document.js';
import { ensureAcroForm } from './formcreate.js';
import type { PdfDict, PdfRef } from './types.js';
import { compileXlsxFormula, type FormulaOperand } from './xlsxformula.js';
import { worksheetCalculationAction } from './xlsxformulaaction.js';
import { address } from './xlsxpackage.js';
import type { Workbook, WorkbookCell } from './xlsxread.js';

export interface WorkbookField {
  ref: PdfRef;
  dict: PdfDict;
  display: string;
}

interface Calculation {
  sheetIndex: number;
  sheet: string;
  address: string;
  field: WorkbookField;
  expression: string | undefined;
  reads: string[];
  dependents: Calculation[];
  pending: number;
  reason?: string;
}

/** Install actions on the private draft, where field names are unique.
 * The form copier projects both their bindings and /CO into the destination. */
export function installWorksheetCalculations(doc: Document, book: Workbook, fields: ReadonlyMap<string, WorkbookField>): void {
  if (!fields.size) return;
  const sheetsByName = new Map<string, number>();
  const cells = new Map<string, WorkbookCell>();
  const formulas = new Map<string, Calculation>();
  const limits = doc.loadLimits;
  let work = 0;
  const charge = (count: number) => limits.enforce('maxContentTokens', work += count, 'XLSX workbook formulas');

  for (const [sheetIndex, sheet] of book.sheets.entries()) {
    const key = sheet.name.toUpperCase();
    // An ambiguous qualified reference cannot identify one sheet.
    sheetsByName.set(key, sheetsByName.has(key) ? -1 : sheetIndex);
    for (const cell of sheet.cells) {
      const location = address(cell.row, cell.column);
      const name = `S${sheetIndex}_${location}`;
      cells.set(name, cell);
      const field = fields.get(name);
      if (field && cell.formula !== undefined) {
        formulas.set(name, {
          sheetIndex, sheet: sheet.name, address: location, field,
          expression: undefined, reads: [], dependents: [], pending: 0,
        });
      } else formulas.delete(name); // The layout uses the last occurrence of a repeated coordinate.
    }
  }

  const ready: Calculation[] = [];
  let expressionBytes = 0;
  for (const [name, calc] of formulas) {
    const resolve = (sheet: string | undefined, row: number, col: number): FormulaOperand | undefined => {
      const index = sheet === undefined ? calc.sheetIndex : sheetsByName.get(sheet.toUpperCase());
      if (index === undefined || index < 0) return undefined;
      const target = `S${index}_${address(row, col)}`;
      if (fields.has(target)) return { field: target };
      const cell = cells.get(target);
      if (cell?.invalidOperand || cell?.formula !== undefined || book.sheets[index].isGroupedFormulaCell?.(row, col)) return undefined;
      return { literal: cell?.dateSerial ?? cell?.value ?? null };
    };
    const source = cells.get(name)!;
    const compiled = source.formulaType ? undefined : compileXlsxFormula(source.formula!, resolve, limits, charge);
    if (compiled) {
      limits.enforce('maxTotalDecodedBytes', expressionBytes += compiled.expression.length, 'XLSX compiled formulas');
      calc.expression = compiled.expression;
      calc.reads = compiled.fields;
      for (const dependency of calc.reads) {
        const upstream = formulas.get(dependency);
        if (upstream) {
          upstream.dependents.push(calc);
          calc.pending++;
        }
      }
    } else calc.reason = 'unsupported-formula';
    if (!calc.pending) ready.push(calc);
  }

  // Each edge is traversed once. Any nodes the queue cannot reach are in
  // a cycle or depend on one, and their cached results must stay together.
  const order: PdfRef[] = [];
  const snapshot = (name: string) => {
    const cell = cells.get(name)!;
    return [fields.get(name)!.display, cell.dateSerial ?? cell.value] as const;
  };
  let scriptBytes = 0;
  for (let i = 0; i < ready.length; i++) {
    const calc = ready[i];
    if (!calc.reason) {
      const initial = calc.reads.map(snapshot);
      const output = snapshot(`S${calc.sheetIndex}_${calc.address}`);
      // Reused long string caches can amplify a small sheet into a large
      // script. Bound their combined length before serializing the bindings.
      let chars = calc.expression!.length;
      for (const [display, raw] of [output, ...initial]) chars += display.length + (typeof raw === 'string' ? raw.length : 0);
      limits.enforce('maxContentBytes', chars, 'XLSX calculation bindings');
      const script = worksheetCalculationAction(calc.expression!, calc.reads, initial, output);
      limits.enforce('maxContentBytes', script.length, 'XLSX calculation action');
      limits.enforce('maxTotalDecodedBytes', scriptBytes += script.length, 'XLSX calculation actions');
      calc.field.dict.set('AA', new Map([['C', encodeAction(doc, { type: 'javascript', script })]]));
      order.push(calc.field.ref);
    }
    for (const next of calc.dependents) {
      if (calc.reason) next.reason = 'unsupported-formula-dependency';
      if (--next.pending === 0) ready.push(next);
    }
  }
  for (const calc of formulas.values()) {
    const reason = calc.pending ? 'cyclic-formula-dependency' : calc.reason;
    if (reason) book.issues.push({ sheet: calc.sheet, address: calc.address, reason });
  }
  if (order.length) ensureAcroForm(doc).set('CO', order);
}
