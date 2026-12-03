import { PdfParseError, UnsupportedFeatureError } from './errors.js';
import type { LoadLimits } from './loadlimits.js';
import { isXfaDataGroup } from './xfadata.js';
import { escapeXml, INVALID_XML_CHAR, parseXml, type XmlNode } from './xml.js';

const XFA_DATA = 'http://www.xfa.org/schema/xfa-data/1.0/';
const XSI = 'http://www.w3.org/2001/XMLSchema-instance';
type ImageValue = { bytes: Uint8Array; contentType: string };
type Edit = { start: number; end: number; text: string };

function uniqueChild(node: XmlNode, name: string): XmlNode {
  const matches = node.children.filter(child => child.name === name);
  if (matches.length > 1) throw new PdfParseError(`XFA: ambiguous ${name} elements`);
  if (matches.length === 0) throw new RangeError(`XFA: missing ${name} element`);
  return matches[0];
}

/** Split after an index: a dot in an element name is part of that name. */
function datumAncestry(root: XmlNode, single: boolean, path: string): XmlNode[] {
  const ancestors = [root];
  if (single) ancestors.push(uniqueChild(root, 'datasets'));
  const packet = ancestors[ancestors.length - 1];
  if (packet.name !== 'data') {
    if (packet.name !== 'datasets') throw new PdfParseError('XFA: expected a datasets packet');
    ancestors.push(uniqueChild(packet, 'data'));
  }
  const missing = () => new RangeError(`XFA: no dataset leaf at '${path}'`);
  const data = ancestors[ancestors.length - 1];
  let node = data;
  for (const step of path.split(/(?<=\])\./)) {
    const match = /^([^\[\]]+)\[(0|[1-9]\d*)\]$/u.exec(step);
    if (!match || (node !== data && !isXfaDataGroup(node))) throw missing();
    const child = node.children.filter(c => c.name === match[1])[Number(match[2])];
    if (!child) throw missing();
    ancestors.push(child);
    node = child;
  }
  if (isXfaDataGroup(node)) throw missing();
  return ancestors;
}

function namespaces(ancestors: readonly XmlNode[]): Map<string, string> {
  const scope = new Map<string, string>();
  for (const node of ancestors) {
    for (const a of node.source!.attributes) {
      if (a.name.startsWith('xmlns:')) scope.set(a.name.slice(6), a.value);
    }
  }
  return scope;
}

/** On an image, remove obsolete encoding and link metadata. Foreign attributes
 * with the same local names may carry application data and retain their bytes. */
function metadataEdits(node: XmlNode, scope: Map<string, string>, image?: ImageValue): Edit[] {
  const source = node.source!;
  const edits: Edit[] = [];
  let hasContentType = false;
  const attributes = source.attributes.map(a => {
    const colon = a.name.indexOf(':');
    const prefix = colon < 0 ? '' : a.name.slice(0, colon);
    return { ...a, local: a.name.slice(colon + 1), ns: prefix ? scope.get(prefix) : '' };
  });
  const editingImage = image !== undefined || attributes.some(a =>
    a.ns === XFA_DATA && a.local === 'contentType' && /^image\//i.test(a.value));
  for (const a of attributes) {
    if (a.ns === XFA_DATA && a.local === 'contentType') {
      if (hasContentType) throw new PdfParseError('XFA: duplicate image contentType attributes');
      hasContentType = true;
      if (editingImage) {
        const text = image ? ` ${a.name}="${escapeXml(image.contentType)}"` : '';
        edits.push({ start: a.start, end: a.end, text });
      }
      continue;
    }
    const nil = a.ns === XSI && a.local === 'nil' && ['true', '1'].includes(a.value.trim());
    const link = a.name === 'href';
    const encoding = a.ns === XFA_DATA && a.local === 'transferEncoding';
    if (nil || editingImage && (link || encoding))
      edits.push({ start: a.start, end: a.end, text: '' });
  }
  if (image && !hasContentType) {
    let prefix = Array.from(scope).find(([, uri]) => uri === XFA_DATA)?.[0];
    let declaration = '';
    if (!prefix) {
      prefix = 'xfa';
      for (let i = 1; scope.has(prefix); i++) prefix = `xfa${i}`;
      declaration = ` xmlns:${prefix}="${XFA_DATA}"`;
    }
    edits.push({ start: source.openEnd, end: source.openEnd,
      text: `${declaration} ${prefix}:contentType="${escapeXml(image.contentType)}"` });
  }
  return edits;
}

function valueText(value: string | ImageValue, limits: LoadLimits): string {
  if (typeof value === 'string') {
    if (INVALID_XML_CHAR.test(value)) throw new TypeError('XFA: value contains an invalid XML character');
    let size = Buffer.byteLength(value);
    // Charge escaped output before materializing a potentially much larger string.
    for (const m of value.matchAll(/[&<>"\r]/g))
      size += m[0] === '"' ? 5 : m[0] === '&' || m[0] === '\r' ? 4 : 3;
    limits.enforce('maxDecodedStreamBytes', size, 'XFA dataset text');
    return escapeXml(value).replace(/\r/g, '&#xD;');
  }
  if (!value || !(value.bytes instanceof Uint8Array) || typeof value.contentType !== 'string'
    || !/^image\/[a-z\d][a-z\d!#$&^_.+\-]{0,126}$/i.test(value.contentType))
    throw new TypeError('XFA: expected image bytes and an image MIME type');
  limits.enforce('maxDecodedStreamBytes', 4 * Math.ceil(value.bytes.length / 3), 'XFA dataset image');
  return Buffer.from(value.bytes.buffer, value.bytes.byteOffset, value.bytes.byteLength).toString('base64');
}

/** Replace one saved datum in a complete UTF-8 packet or XDP. All edits refer
 * to one parse of the original source; the caller publishes only on success. */
export function editXfaDatasetXml(bytes: Uint8Array, singleStream: boolean, dataPath: string,
  value: string | ImageValue, limits: LoadLimits, preamble?: Uint8Array): Uint8Array {
  if (typeof dataPath !== 'string') throw new TypeError('XFA: expected an indexed dataset path');
  const root = parseXml(bytes, limits, { completeDocument: true, captureSource: true });
  const ancestors = datumAncestry(root, singleStream, dataPath);
  if (preamble) {
    const xdp = parseXml(preamble, limits, { completeDocument: true, captureSource: true, rootStartTagOnly: true });
    if (xdp.name !== 'xdp') throw new PdfParseError('XFA: expected an XDP opening tag in the preamble');
    ancestors.unshift(xdp);
  }
  const datum = ancestors[ancestors.length - 1];
  const wrapped = datum.children[0];
  if (datum.children.length > 1 || wrapped && (wrapped.children.length || typeof value !== 'string'))
    throw new UnsupportedFeatureError(`XFA: '${dataPath}' does not hold a plain scalar or inline image`);
  const content = valueText(value, limits);
  const edits = metadataEdits(datum, namespaces(ancestors), typeof value === 'string' ? undefined : value);
  if (wrapped) edits.push(...metadataEdits(wrapped, namespaces([...ancestors, wrapped])));
  const source = (wrapped ?? datum).source!;
  if (source.closeStart === undefined) {
    edits.push({ start: source.openEnd, end: source.openEnd + 2, text: `>${content}</${source.qname}>` });
  } else {
    let start = source.openEnd + 1;
    let remaining = content;
    for (const markup of source.markup ?? []) {
      if (start < markup.start) {
        edits.push({ start, end: markup.start, text: remaining });
        remaining = '';
      }
      start = markup.end;
    }
    edits.push({ start, end: source.closeStart, text: remaining });
  }
  const chunks = [bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf ? '\uFEFF' : ''];
  let size = bytes.length;
  let at = 0;
  for (const edit of edits.sort((a, b) => a.start - b.start)) {
    chunks.push(source.xml.slice(at, edit.start), edit.text);
    size += Buffer.byteLength(edit.text) - Buffer.byteLength(source.xml.slice(edit.start, edit.end));
    at = edit.end;
  }
  limits.enforce('maxDecodedStreamBytes', size, 'edited XFA dataset');
  chunks.push(source.xml.slice(at));
  const out = new TextEncoder().encode(chunks.join(''));
  // An image can add a namespace and a contentType attribute, even when its
  // replacement text is shorter. Apply the XML item budget to the result too.
  if (typeof value !== 'string') parseXml(out, limits, { completeDocument: true });
  return out;
}
