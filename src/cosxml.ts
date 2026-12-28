import { INVALID_XML_CHAR, parseXml, writeXml, XmlNode } from './xml.js';
import { PdfArray, PdfDict, PdfObject, PdfStream, isArray, isDict, isName, isStream, isString, name as pdfName } from './types.js';
import { rethrowLimit, UnsupportedFeatureError } from './errors.js';

/** COS-as-XML encoding for XFDF appearances.
 *
 *  Acrobat puts base64 of an XML serialization of the COS objects in
 *  <appearance>, rooted at <DICT KEY="AP">:
 *
 *    <DICT KEY="AP"><STREAM KEY="N">
 *      <ARRAY KEY="BBox"><FIXED VAL="0.000000"/>…</ARRAY>
 *      <NAME KEY="Subtype" VAL="Form"/>
 *      <DICT KEY="Resources">…</DICT>
 *      <DATA ENCODING="HEX" MODE="RAW">4d5a…</DATA>
 *    </STREAM></DICT>
 *
 *  A dict entry carries its key in KEY and a scalar its value in VAL; array
 *  elements have no KEY. A stream's bytes are a <DATA> child of the STREAM.
 *
 *  The format is not in ISO 19444-1 — it is Acrobat's, and this reader was
 *  written against a real Acrobat-produced file (see
 *  test/fixtures/xfdf/README.md). Apache PDFBox reads the same shape in
 *  FDFAnnotationStamp. NULL and hex STRING are local extensions for PDF
 *  values outside the sample's vocabulary. */

/** Deep enough for any real appearance; a guard against pathological nesting. */
const MAX_DEPTH = 64;

function element(name: string, key?: string, value?: string): XmlNode {
  const attrs = new Map<string, string>();
  if (key !== undefined) attrs.set('KEY', key);
  if (value !== undefined) attrs.set('VAL', value);
  for (const attr of attrs.values()) {
    if (INVALID_XML_CHAR.test(attr)) throw new UnsupportedFeatureError('XFDF appearance: invalid XML character in PDF name');
  }
  return { name, attrs, children: [], text: '', nodes: [] };
}

function fromObject(value: PdfObject, depth: number, key?: string): XmlNode {
  if (depth > MAX_DEPTH) throw new UnsupportedFeatureError('XFDF appearance exceeds COS XML nesting depth');
  if (value === null) return element('NULL', key);
  if (typeof value === 'boolean') return element('BOOL', key, String(value));
  if (typeof value === 'number') return element(Number.isInteger(value) ? 'INT' : 'FIXED', key, String(value));
  if (isName(value)) return element('NAME', key, value.name);
  if (isString(value)) {
    const node = element('STRING', key, Buffer.from(value.bytes).toString('hex'));
    node.attrs.set('ENCODING', 'HEX');
    return node;
  }
  if (isArray(value)) {
    const node = element('ARRAY', key);
    for (const child of value) node.children.push(fromObject(child, depth + 1));
    return node;
  }
  if (!isDict(value) && !isStream(value))
    throw new UnsupportedFeatureError('XFDF appearance contains an unresolved reference');

  const node = element(isStream(value) ? 'STREAM' : 'DICT', key);
  const dict = isStream(value) ? value.dict : value;
  for (const [k, child] of dict) {
    if (k === 'Length' && isStream(value)) continue;
    node.children.push(fromObject(child, depth + 1, k));
  }
  if (isStream(value)) {
    const data = element('DATA');
    data.attrs.set('ENCODING', 'HEX');
    data.attrs.set('MODE', 'RAW');
    data.text = Buffer.from(value.raw).toString('hex');
    node.children.push(element('INT', 'Length', String(value.raw.length)), data);
  }
  return node;
}

/** Write the self-contained normal appearance without decoding its filters. */
export function encodeCosXmlAppearance(stream: PdfStream): string {
  const root = element('DICT', 'AP');
  root.children.push(fromObject(stream, 0, 'N'));
  return writeXml(root, { preserveWhitespace: true });
}

/** Element name test. Acrobat writes these upper-case, but PDFBox compares
 *  case-insensitively for the root and stream children, so we do too. */
const is = (node: XmlNode, tag: string): boolean =>
  node.name.toUpperCase() === tag;

/** Hex payload → bytes. Returns undefined for anything that is not clean hex,
 *  which fails the whole decode rather than silently truncating a stream. */
function decodeHex(text: string): Uint8Array | undefined {
  const hex = text.replace(/\s+/g, '');
  if (hex.length % 2 !== 0 || /[^0-9A-Fa-f]/.test(hex)) return undefined;
  const out = new Uint8Array(hex.length / 2);
  for (let i = 0; i < out.length; i++) out[i] = parseInt(hex.substr(i * 2, 2), 16);
  return out;
}

/** One element → one PDF object. Returns undefined for an element this
 *  encoding does not define, so the caller can reject the payload. */
function toObject(node: XmlNode, depth: number): PdfObject | undefined {
  if (depth > MAX_DEPTH) return undefined;
  const val = node.attrs.get('VAL') ?? '';
  switch (node.name.toUpperCase()) {
    case 'INT': case 'FIXED': {
      const n = Number(val);
      return Number.isFinite(n) ? n : undefined;
    }
    case 'NAME': return pdfName(val);
    case 'NULL': return null;
    case 'STRING': {
      if (node.attrs.get('ENCODING') !== 'HEX' || !node.attrs.has('VAL')) return undefined;
      const bytes = decodeHex(val);
      return bytes === undefined ? undefined : { kind: 'string', bytes };
    }
    case 'BOOL': return val.toLowerCase() === 'true';
    case 'ARRAY': return toArray(node, depth);
    case 'DICT': return toDict(node, depth);
    case 'STREAM': return toStream(node, depth);
    default: return undefined;
  }
}

function toArray(node: XmlNode, depth: number): PdfArray | undefined {
  const out: PdfArray = [];
  for (const child of node.children) {
    const v = toObject(child, depth + 1);
    if (v === undefined) return undefined;
    out.push(v);
  }
  return out;
}

/** Children keyed by their KEY attribute. A child with no KEY is not
 *  addressable in a dict, so it is dropped rather than guessed at. */
function toDict(node: XmlNode, depth: number): PdfDict | undefined {
  const dict: PdfDict = new Map<string, PdfObject>();
  for (const child of node.children) {
    const key = child.attrs.get('KEY');
    if (key === undefined) continue;
    const v = toObject(child, depth + 1);
    if (v === undefined) return undefined;
    dict.set(key, v);
  }
  return dict;
}

/** Recompute Length from the DATA bytes. Duplicate bodies reject the
 *  appearance. A missing body currently yields an empty stream even with
 *  positive Length, suppressing the caller's fallback drawing (y9zb). */
function toStream(node: XmlNode, depth: number): PdfStream | undefined {
  const dict: PdfDict = new Map<string, PdfObject>();
  let raw: Uint8Array | undefined;
  let decoded = false;

  for (const child of node.children) {
    if (is(child, 'DATA')) {
      if (raw !== undefined) return undefined;       // two bodies: not this encoding
      const encoding = (child.attrs.get('ENCODING') ?? '').toUpperCase();
      if (encoding === 'HEX') {
        raw = decodeHex(child.text);
      } else if (encoding === 'ASCII') {
        // ASCII data is the *decoded* content, so whatever /Filter says no
        // longer applies to these bytes.
        raw = new TextEncoder().encode(child.text);
        decoded = true;
      }
      if (raw === undefined) return undefined;
      continue;
    }
    const key = child.attrs.get('KEY');
    if (key === undefined) continue;
    if (key === 'Length') continue;                  // restated from the bytes below
    const v = toObject(child, depth + 1);
    if (v === undefined) return undefined;
    dict.set(key, v);
  }

  if (raw === undefined) raw = new Uint8Array(0);
  if (decoded) dict.delete('Filter');
  dict.set('Length', raw.length);
  return { kind: 'stream', dict, raw };
}

/** Decode an Acrobat <appearance> payload into the /AP /N Form XObject.
 *  Returns undefined for anything that is not this encoding — including a
 *  payload that is this encoding but carries no /N — so the caller can fall
 *  back to regenerating the appearance. */
export function decodeCosXmlAppearance(bytes: Uint8Array): PdfStream | undefined {
  let root: XmlNode;
  try {
    root = parseXml(bytes);
  } catch (caught) { rethrowLimit(caught);
    return undefined;
  }
  if (!is(root, 'DICT') || root.attrs.get('KEY') !== 'AP') return undefined;

  const n = root.children.find((c) => is(c, 'STREAM') && c.attrs.get('KEY') === 'N');
  return n ? toStream(n, 0) : undefined;
}
