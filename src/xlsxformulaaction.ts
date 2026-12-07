import { createHash } from 'node:crypto';
import { rethrowLimit } from './errors.js';

type InitialFieldValue = readonly [display: string, value: string | number | boolean | null];

const marker = '// Aspose XLSX calculation v1 ';
const opening = '(function(doc) {\nvar fields = ';

// Keep workbook strings literal in ES5 readers, including Unicode line separators.
function literal(value: unknown): string {
  return JSON.stringify(value).replace(/[^\x00-\x7f]/g, c => '\\u' + c.charCodeAt(0).toString(16).padStart(4, '0'));
}

function checksum(body: string): string {
  return createHash('sha256').update(body).digest('hex');
}

function boundAction(fields: readonly string[], instructions: string): string {
  const body = opening + literal(fields) + ';\n' + instructions;
  return marker + checksum(body) + '\n' + body;
}

// ES5 JavaScript embedded in the PDF. Reusing the raw cell value preserves the
// type of literal text and the precision hidden by a number or date format.
const helpers = String.raw`function finite(n) {
  if (!isFinite(n)) throw new Error("Non-finite worksheet value");
  return n;
}
function numericText(s) {
  var t = s.trim();
  if (!/^[+-]?(?:(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?%?$/.test(t)) return s;
  var percent = t.charAt(t.length - 1) === "%";
  var digits = (percent ? t.slice(0, -1) : t).replace(/,/g, "");
  return finite(Number(digits) / (percent ? 100 : 1));
}
function read(i) {
  var field = doc.getField(fields[i]);
  if (!field) throw new Error("Missing worksheet field");
  if (field.asposeWorksheetResult) {
    if (!field.asposeWorksheetResult.length) throw new Error("Unresolved worksheet result");
    return field.asposeWorksheetResult[0];
  }
  var value = typeof field.valueAsString === "string" ? field.valueAsString : field.value;
  var cached = initial[i];
  if (cached && !field.asposeWorksheetEdited) {
    if (String(value) === cached[0]) return cached[1];
    if (typeof field.value === "number" && String(value) === String(field.value) &&
        cached[0].trim() !== "" && Number(cached[0]) === field.value) return cached[1];
  }
  if (value === "" || value === null) return null;
  if (typeof value !== "string") return value;
  if (/^(true|false)$/i.test(value)) return value.toUpperCase() === "TRUE";
  return numericText(value);
}
function number(v) {
  if (typeof v === "string") v = numericText(v);
  if (typeof v === "string") throw new Error("Expected worksheet number");
  return finite(Number(v));
}
function sum(values) {
  var total = 0;
  for (var i = 0; i < values.length; i++) {
    if (typeof values[i] === "number") total = finite(total + values[i]);
  }
  return total;
}
function truth(v) {
  if (typeof v === "string" && /^(true|false)$/i.test(v)) return v.toUpperCase() === "TRUE";
  return number(v) !== 0;
}
function rank(v) {
  if (typeof v === "number") { finite(v); return 0; }
  return typeof v === "boolean" ? 2 : 1;
}
function blankLike(v) {
  return typeof v === "string" ? "" : typeof v === "boolean" ? false : 0;
}
function compare(a, b, op) {
  if (a === null) a = blankLike(b);
  if (b === null) b = blankLike(a);
  var ar = rank(a), br = rank(b);
  if (ar !== br) { a = ar; b = br; }
  else if (ar === 1) { a = a.toUpperCase(); b = b.toUpperCase(); }
  switch (op) {
    case "=": return a === b;
    case "<>": return a !== b;
    case "<": return a < b;
    case "<=": return a <= b;
    case ">": return a > b;
    case ">=": return a >= b;
  }
}`;

// An explicit edit supersedes the typed workbook snapshot, even if a lazy IF
// does not read that field until a later event. Some viewers normalize "1.20"
// to "1.2" on both getters before the edit is committed.
const beginCalculation = `
var state = [];
try {
  var sourceName = event.source && event.source.name;
  if (sourceName && fields.indexOf(sourceName) >= 0) {
    var changed = doc.getField(sourceName);
    if (changed) changed.asposeWorksheetEdited = true;
  }
  var result = `;

// Field.value and valueAsString may both coerce calculated text like "003" to
// a number. Record its typed result for later actions in /CO. An empty array
// signals a failed calculation whose displayed value is stale.
const assignResult = `  if (result === null) result = 0;
  if (typeof result === "number") finite(result);
  if (output && result === output[1]) event.value = output[0];
  else if (typeof result === "boolean") event.value = result ? "TRUE" : "FALSE";
  else event.value = result;
  state = [result];` +
  '\n} catch (error) {}\n' +
  'try { if (event.target) event.target.asposeWorksheetResult = state; } catch (error) {}\n})(this);';

/** Place only compiler-authored expressions in the action. All field names and
 *  cached values are serialized as data. The viewer supplies doc and event. */
export function worksheetCalculationAction(expression: string, fields: readonly string[],
  initial: readonly InitialFieldValue[] = [], initialOutput?: InitialFieldValue): string {
  const data = 'var initial = ' + literal(initial) + ', output = ' + literal(initialOutput ?? null) + ';\n';
  return boundAction(fields, data + helpers + beginCalculation + expression + ';\n' + assignResult);
}

/** Rebind only the canonical name array of an intact generated action. The
 *  digest includes its expression and data so a user-edited script stays opaque. */
export function rebindWorksheetCalculation(script: string, lookup: (field: string) => string | undefined): string | undefined {
  if (!script.startsWith(marker)) return;
  const start = marker.length + 64;
  if (!script.startsWith('\n' + opening, start)) return;
  const body = script.slice(start + 1);
  if (checksum(body) !== script.slice(marker.length, start)) return;
  const end = body.indexOf(';\n', opening.length);
  if (end < 0) return;
  const encoded = body.slice(opening.length, end);
  let fields: unknown;
  try { fields = JSON.parse(encoded); } catch (e) { rethrowLimit(e); return; }
  if (!Array.isArray(fields) || !fields.every(f => typeof f === 'string') || literal(fields) !== encoded) return;
  const names: string[] = [];
  for (const field of fields) {
    const name = lookup(field);
    // The projected form no longer provides an unambiguous dependency.
    // Keep the display and mark the calculation unresolved for its dependents.
    if (name === undefined) return 'try { if (event.target) event.target.asposeWorksheetResult = []; } catch (error) {}';
    names.push(name);
  }
  return names.some((n, i) => n !== fields[i]) ? boundAction(names, body.slice(end + 2)) : script;
}
