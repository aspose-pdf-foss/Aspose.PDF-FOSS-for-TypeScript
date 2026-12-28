import { runOperation, type OperationContext, type OperationSteps } from './operation.js';
import {
  PdfObject, PdfDict, PdfStream, isStream, isName, isRef, name,
} from './types.js';
import { UnsupportedFeatureError } from './errors.js';
import { filterList, encodeFilter, decodeStream, type DecodeOptions } from './filters.js';

/** Full-save targets. ASCII encoders wrap the existing bytes and keep
 *  inner decode parameters aligned. A matching outer ASCII filter is
 *  left in place. The other targets replace eligible chains. An image
 *  codec anywhere in a chain exempts the entire stream. A partially
 *  redacted JPEG replaced with Flate RGB is eligible on its new chain.
 *  FlateDecode is accepted as input but is not a target for this pass. */
export type StreamFilterName =
  | 'ASCII85Decode' | 'ASCIIHexDecode' | 'LZWDecode' | 'RunLengthDecode' | 'BrotliDecode';

const VALID: ReadonlySet<string> = new Set<StreamFilterName>([
  'ASCII85Decode', 'ASCIIHexDecode', 'LZWDecode', 'RunLengthDecode', 'BrotliDecode',
]);
/** Targets that armor (wrap) rather than replace the existing chain. */
const ARMOR: ReadonlySet<string> = new Set(['ASCII85Decode', 'ASCIIHexDecode']);
/** Known byte-filters (canonical + abbreviations) — a stream is eligible only
 *  if every existing filter is one of these (image codecs / unknowns excluded). */
const BYTE_FILTERS: ReadonlySet<string> = new Set([
  'FlateDecode', 'Fl', 'LZWDecode', 'LZW', 'BrotliDecode',
  'ASCII85Decode', 'A85', 'ASCIIHexDecode', 'AHx', 'RunLengthDecode', 'RL',
]);
/** /Type values that must never be re-encoded (structural + XMP metadata). */
const EXEMPT_TYPES: ReadonlySet<string> = new Set(['XRef', 'ObjStm', 'Metadata']);

/** Eligible = not a structural/metadata stream, and every existing filter is a
 *  known byte-filter (empty chain = uncompressed = eligible). */
function isEligible(type: PdfObject, names: string[]): boolean {
  if (isName(type) && EXEMPT_TYPES.has(type.name)) return false;
  return names.every((n) => BYTE_FILTERS.has(n));
}

/** Replace the whole byte-filter chain with `filter` (decode fully, re-encode). */
function replace(
  s: PdfStream, names: string[], filter: string, resolve: DecodeOptions['resolve'],
): PdfStream | undefined {
  if (names.length === 1 && names[0] === filter) return undefined; // already exactly this
  const raw = encodeFilter(filter, decodeStream(s, { resolve }));
  const dict: PdfDict = new Map(s.dict);
  dict.set('Filter', name(filter));
  dict.delete('DecodeParms');
  dict.delete('DP');
  dict.set('Length', raw.length);
  return { kind: 'stream', dict, raw };
}

/** Wrap the existing raw payload in `filter` (an ASCII armor), preserving any
 *  inner byte-filters and their DecodeParms. */
function armor(
  s: PdfStream, names: string[], parms: (PdfDict | undefined)[], filter: string,
): PdfStream | undefined {
  if (names[0] === filter) return undefined; // already armored on top
  const raw = encodeFilter(filter, s.raw);
  const dict: PdfDict = new Map(s.dict);
  const newNames = [filter, ...names];
  dict.set('Filter', newNames.length === 1
    ? name(filter)
    : newNames.map((n) => name(n)));
  if (parms.some((p) => p !== undefined)) {
    // Prepend a null for the parm-less ASCII filter; keep the rest aligned.
    const arr: PdfObject[] = [null, ...parms.map((p) => (p === undefined ? null : p))];
    dict.set('DecodeParms', arr);
    dict.delete('DP');
  } else {
    dict.delete('DecodeParms');
    dict.delete('DP');
  }
  dict.set('Length', raw.length);
  return { kind: 'stream', dict, raw };
}

/** Re-encode every eligible stream in `objs` (remapped write-plan copies) with
 *  `filter`, replacing the array slot. Never mutates a stream's shared `raw`. */
export function applyStreamFilter(objs: PdfObject[], filter: StreamFilterName): void {
  return runOperation('applyStreamFilter', undefined, (context) => applyStreamFilterSteps(objs, filter, context));
}

/** @internal Shared resumable algorithm; delegate within the parent context. */
export function* applyStreamFilterSteps(objs: PdfObject[], filter: StreamFilterName, context: OperationContext): OperationSteps<void> {
  if (!VALID.has(filter)) throw new UnsupportedFeatureError(`unsupported streamFilter: ${filter}`);
  // The writer has already renumbered every reference. Object N now lives
  // at slot N - 1, including filter names, parameter arrays and their values.
  const resolve = (value: PdfObject | undefined): PdfObject =>
    (isRef(value) ? objs[value.num - 1] : value) ?? null;
  let completedfilter = 0;
  for (let i = 0; i < objs.length; i++) {
    operationUnit: {
      const s = objs[i];
      if (!isStream(s)) break operationUnit;
      const { names, parms } = filterList(s, resolve);
      if (!isEligible(resolve(s.dict.get('Type')), names)) break operationUnit;
      const out = ARMOR.has(filter)
        ? armor(s, names, parms, filter)
        : replace(s, names, filter, resolve);
      if (out) objs[i] = out;
    }
    yield context.progress('filter', ++completedfilter, objs.length, undefined);
  }
}
