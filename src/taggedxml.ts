import type { Document } from './document.js';
import { UnsupportedFeatureError } from './errors.js';
import { decodePdfText } from './metadata.js';
import type { StructElement } from './struct.js';
import { isArray, isDict, isName, isString, type PdfObject } from './types.js';
import { escapeXml, INVALID_XML_CHAR } from './xml.js';
import { isXmlNcName } from './xmprdf.js';

// PDF names can contain spaces, punctuation and even markup. Quote literal
// escape prefixes too, so different keys cannot become duplicate attributes.
function xmlName(raw: string): string {
  if (!raw) return '_x_';
  if (raw === 'xmlns') return '_x0078_mlns';
  // An escaped character following a literal "_x0020" supplies the final
  // underscore, so protect the prefix even without that underscore.
  raw = raw.replace(/_x(?=[0-9A-Fa-f]{4}|_)/g, '_x005F_x');
  if (isXmlNcName(raw)) return raw;
  return raw.replace(/./gsu, (c, i: number) => {
    if (isXmlNcName(i ? '_' + c : c)) return c;
    return c.split('').map(u => '_x' + u.charCodeAt(0).toString(16).toUpperCase().padStart(4, '0') + '_').join('');
  });
}

const invalid = new RegExp(INVALID_XML_CHAR.source, 'gu');
function escaped(text: string, attribute = false): string {
  const safe = escapeXml(text.replace(invalid, '\uFFFD')).replace(/\r/g, '&#xD;');
  // Preserve whitespace through XML attribute normalization.
  return attribute ? safe.replace(/\n/g, '&#xA;').replace(/\t/g, '&#x9;') : safe.replace(/&quot;/g, '"');
}

function attributeValue(value: PdfObject): string {
  if (isName(value)) return value.name;
  if (isString(value)) return decodePdfText(value.bytes);
  if (typeof value === 'boolean') return String(value);
  if (typeof value === 'number') return String(Number(value.toFixed(4)));
  if (isArray(value)) return value.map(attributeValue).join(',');
  return '';
}

function attributes(doc: Document, element: StructElement): string {
  const merged = new Map<string, PdfObject>();
  for (const entry of element.Attributes.A) {
    const dict = doc.resolve(entry);
    if (isDict(dict)) for (const [key, value] of dict) merged.set(key, value);
  }
  let out = '';
  for (const key of [...merged.keys()].sort()) {
    const value = attributeValue(doc.resolve(merged.get(key)));
    out += ' ' + xmlName(key) + '="' + escaped(value, true) + '"';
  }
  return out;
}

/** Serialize the authored roles and their direct /A dictionaries. */
export function taggedXml(doc: Document): string {
  const root = doc.GetStructTree();
  if (!root) throw new UnsupportedFeatureError('ToXml requires a tagged PDF with a structure tree (/StructTreeRoot)');
  const out = ['<?xml version="1.0" encoding="utf-8"?>\r\n<StructTreeRoot>'];
  function emit(element: StructElement, indent: string): void {
    const tag = xmlName(element.Type || 'NonStruct');
    out.push(indent, '<', tag, attributes(doc, element), '>');
    const nodes = element.markedNodes();
    const nested = nodes.some(node => typeof node !== 'string');
    if (nested) out.push('\r\n');
    // Merge adjacent marks. Only structural children introduce new lines.
    let text = '';
    for (const node of nodes) {
      if (typeof node === 'string') text += node;
      else {
        if (text) out.push(indent, '  ', escaped(text), '\r\n');
        text = '';
        emit(node, indent + '  ');
      }
    }
    if (nested) {
      if (text) out.push(indent, '  ', escaped(text), '\r\n');
      out.push(indent);
    } else out.push(escaped(text));
    out.push('</', tag, '>\r\n');
  }
  const children = root.Children;
  if (children.length) out.push('\r\n');
  for (const child of children) emit(child, '  ');
  out.push('</StructTreeRoot>');
  return out.join('');
}
