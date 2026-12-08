import { PdfObject, PdfDict, PdfArray, PdfRef, PdfStream, isRef, isName, isDict, isArray, isStream, ref } from './types.js';
import type { LoadLimits } from './loadlimits.js';

export const enc = (s: string): Uint8Array => new TextEncoder().encode(s);

/** Unresolved indirect references represent PDF null. Keeping the old number
 *  could bind it to a different object after a full writer renumbers the file. */
export function remapReference(reference: PdfRef, numbers: Map<number, number>): PdfRef | null {
  const num = numbers.get(reference.num);
  return num === undefined ? null : ref(num);
}

export function serializeObject(o: PdfObject): Uint8Array {
  if (isStream(o)) return serializeStream(o);
  return enc(serializeValue(o));
}

/** Check staged objects against the parser's container and encoded-span limits.
 * Stream payloads already have a byte length and need no serialization copy. */
export function checkSerializedObject(object: PdfObject, limits: LoadLimits, context: string, ref?: PdfRef): void {
  const checkContainers = (value: PdfObject, depth: number): void => {
    if (!isDict(value) && !isArray(value)) return;
    limits.enforce('maxNestingDepth', depth, context);
    limits.enforce('maxContainerItems', isDict(value) ? value.size : value.length, context);
    for (const child of value.values()) checkContainers(child, depth + 1);
  };
  let bytes = ref ? `${ref.num} ${ref.gen} obj\n`.length : 0;
  if (isStream(object)) {
    const dict = new Map(object.dict).set('Length', object.raw.length);
    checkContainers(dict, 1);
    bytes += serializeValue(dict).length + '\nstream\n\nendstream'.length + object.raw.length;
  } else {
    checkContainers(object, 1);
    bytes += serializeValue(object).length;
  }
  limits.enforce('maxObjectBytes', bytes, context);
}

/** A PDF number has no exponent (32000-1 7.3.3), while `String(n)` writes one
 *  for |n| < 1e-6 and |n| >= 1e21 — and a computed coordinate that should be
 *  0 lands at 1e-14 routinely, which made the saved file unopenable. Every
 *  number `String` writes WITHOUT an exponent is kept exactly, so no existing
 *  output moves; only the exponent forms are spelled out in plain decimal. */
function numberText(n: number): string {
  const s = String(n);
  const exponent = s.indexOf('e');
  if (exponent === -1) return s;
  if (s[exponent + 1] === '+') return BigInt(n).toString();

  const sign = n < 0 ? '-' : '';
  const digits = s.slice(sign.length, exponent).replace('.', '');
  const leadingZeros = -Number(s.slice(exponent + 1)) - 1;
  return `${sign}0.${'0'.repeat(leadingZeros)}${digits}`;
}

export function serializeValue(o: PdfObject): string {
  if (o === null) return 'null';
  if (typeof o === 'boolean') return o ? 'true' : 'false';
  if (typeof o === 'number') return numberText(o);
  if (isRef(o)) return `${o.num} ${o.gen} R`;
  if (isName(o)) return `/${escapeName(o.name)}`;
  if (isArray(o)) return `[${(o as PdfArray).map(serializeValue).join(' ')}]`;
  if (isDict(o)) return serializeDict(o);
  if ((o as any).kind === 'string') return serializeString((o as any).bytes);
  throw new Error('cannot serialize object');
}

export function serializeDict(d: PdfDict): string {
  let s = '<<';
  for (const [k, v] of d) s += ` /${escapeName(k)} ${serializeValue(v)}`;
  return s + ' >>';
}

export function serializeStreamHeader(dict: PdfDict, length: number): Uint8Array {
  return enc(serializeDict(new Map(dict).set('Length', length)) + '\nstream\n');
}

function serializeStream(s: PdfStream): Uint8Array {
  const head = serializeStreamHeader(s.dict, s.raw.length);
  const tail = enc('\nendstream');
  const out = new Uint8Array(head.length + s.raw.length + tail.length);
  out.set(head, 0); out.set(s.raw, head.length); out.set(tail, head.length + s.raw.length);
  return out;
}

export function escapeName(n: string): string {
  let out = '';
  for (const ch of n) {
    const c = ch.charCodeAt(0);
    if (c < 0x21 || c > 0x7e || '()<>[]{}/%#'.includes(ch)) out += '#' + c.toString(16).padStart(2, '0');
    else out += ch;
  }
  return out;
}

export function serializeString(bytes: Uint8Array): string {
  let s = '(';
  for (const b of bytes) {
    if (b === 40 || b === 41 || b === 92) s += '\\' + String.fromCharCode(b);
    else if (b === 10) s += '\\n';
    else if (b === 13) s += '\\r';
    else if (b < 32 || b > 126) s += '\\' + b.toString(8).padStart(3, '0');
    else s += String.fromCharCode(b);
  }
  return s + ')';
}
