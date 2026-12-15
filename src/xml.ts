import { PdfParseError, rethrowLimit } from './errors.js';
import { LoadLimits } from './loadlimits.js';

/** A parsed XML element. `text` is the concatenated direct text content
 *  (CDATA included, entities resolved); `raw` is the verbatim source between
 *  the start and end tags, so markup-bearing content can be carried through
 *  untouched. */
export interface XmlNode {
  /** The element name: its local name, prefix stripped — or the full qualified
   *  name (`rdf:li`) when parsed with `qnames`. */
  name: string;
  attrs: Map<string, string>;
  children: XmlNode[];
  text: string;
  /** Text chunks and child elements in source order. `children` and `text` keep
   *  their own meanings — all children, and all text concatenated — but neither
   *  records the interleaving between them, which mixed content (SVG <text>)
   *  needs. Populated by parseXml; hand-built writer trees leave it empty. */
  nodes: (XmlNode | string)[];
  raw?: string;
  /** Verbatim positions when the caller requests source capture. */
  source?: XmlElementSource;
}

export interface XmlElementSource {
  /** Offsets are UTF-16 indices in this decoded source, after BOM removal. */
  xml: string;
  qname: string;
  /** Half-open source span of the complete element, including both tags. */
  start: number;
  end: number;
  /** Position of the '>' or '/>' that ends the opening tag. */
  openEnd: number;
  /** Position of '</', absent on an empty-element tag. */
  closeStart?: number;
  /** Direct comments and processing instructions, excluded from the value. */
  markup?: { start: number; end: number }[];
  /** Includes leading whitespace so removing an attribute preserves its neighbours. */
  attributes: { name: string; value: string; start: number; end: number }[];
}

const NAMED: Record<string, string> = { lt: '<', gt: '>', amp: '&', quot: '"', apos: "'" };
export const INVALID_XML_CHAR = /[^\t\n\r\x20-\uD7FF\uE000-\uFFFD\u{10000}-\u{10FFFF}]/u;

export function unescapeXml(s: string): string {
  if (!s.includes('&')) return s;
  return s.replace(/&(#[Xx]?[0-9A-Fa-f]+|[A-Za-z]+);/g, (m, body: string) => {
    if (body[0] !== '#') return NAMED[body] ?? m;
    const hex = body[1] === 'x' || body[1] === 'X';
    const cp = parseInt(hex ? body.slice(2) : body.slice(1), hex ? 16 : 10);
    return Number.isFinite(cp) && cp >= 0 && cp <= 0x10ffff ? String.fromCodePoint(cp) : m;
  });
}

export function escapeXml(s: string): string {
  return s.replace(/[&<>"]/g, (c) =>
    c === '&' ? '&amp;' : c === '<' ? '&lt;' : c === '>' ? '&gt;' : '&quot;');
}

/** Options for {@link parseXml}. */
export interface ParseXmlOptions {
  /** Parse an opening root tag in a fragment such as an XDP packet preamble. */
  rootStartTagOnly?: boolean;
  /** Retain tag and attribute offsets for edits that must preserve other markup. */
  captureSource?: boolean;
  /** Read one complete UTF-8 document, reject declarations other than XML
   *  processing instructions, and bound the total element and attribute count. */
  completeDocument?: boolean;
  /** Keep namespace prefixes on element names and attribute keys (`rdf:li`,
   *  `xmlns:dc`, `xml:lang`) instead of stripping them. Off by default, which
   *  is what every pre-existing caller gets. `xmprdf.ts` needs it because RDF
   *  names a property by namespace URI, and a stripped prefix cannot be
   *  resolved to one. No namespace resolution happens here either way. */
  qnames?: boolean;
  /** Apply XML 1.0's two whitespace normalizations (`o6uu.5`): CRLF and a bare
   *  CR become LF across the document (2.11), and a literal tab, LF or CR in
   *  an attribute value becomes a space BEFORE references are resolved
   *  (3.3.3), so a written `&#xD;` still arrives as a CR. Off by default, so
   *  every other reader is byte-identical; `xmprdf.ts` turns it on, because an
   *  XMP value is data a conforming reader must agree with us about. */
  normalize?: boolean;
}

/** Parse an XML document and return its root element. Throws PdfParseError on
 *  malformed input. Deliberately minimal: no DTD internal subsets, no
 *  namespace resolution (prefixes are stripped unless `opts.qnames`), no
 *  entity declarations.
 *
 *  Element nesting is bounded by `limits.maxNestingDepth` (`ibzo.11`):
 *  `parseElement` recurses per element, so a 200,000-deep `<g>` chain
 *  overflowed the stack. Past the bound is `ResourceLimitError`, not
 *  `PdfParseError` — the markup is well formed, it is merely too deep. */
export function parseXml(bytes: Uint8Array, limits: LoadLimits = LoadLimits.defaults, opts: ParseXmlOptions = {}): XmlNode {
  if (opts.completeDocument) limits.enforce('maxDecodedStreamBytes', bytes.length, 'XML document');
  let decoded: string;
  try { decoded = new TextDecoder('utf-8', { fatal: opts.completeDocument }).decode(bytes); }
  catch (caught) { rethrowLimit(caught); throw new PdfParseError('XML: invalid UTF-8'); }
  const src = opts.normalize ? decoded.replace(/\r\n?/g, '\n') : decoded;
  let i = 0;
  let depth = 0;
  let items = 0;

  const fail = (msg: string): never => { throw new PdfParseError(`XML: ${msg}`, i); };
  if (opts.completeDocument && INVALID_XML_CHAR.test(src)) fail('invalid XML character');
  const readText = (value: string): string => {
    if (opts.completeDocument && value.includes('&')) {
      if (/&(?!(?:amp|lt|gt|quot|apos|#\d+|#x[\da-fA-F]+);)/.test(value)) fail('invalid entity reference');
      for (const m of value.matchAll(/&#(x[\da-fA-F]+|\d+);/g)) {
        const cp = m[1][0] === 'x' ? parseInt(m[1].slice(1), 16) : Number(m[1]);
        if (cp > 0x10ffff || INVALID_XML_CHAR.test(String.fromCodePoint(cp))) fail('invalid character reference');
      }
    }
    return unescapeXml(value);
  };

  const skipSpace = (): void => { while (i < src.length && /\s/.test(src[i])) i++; };

  const skipTo = (close: string, what: string): void => {
    const e = src.indexOf(close, i);
    if (e < 0) fail(`unterminated ${what}`);
    i = e + close.length;
  };

  /** Comments, processing instructions and declarations, in any order. */
  const skipMisc = (): boolean => {
    if (src.startsWith('<!--', i)) { skipTo('-->', 'comment'); return true; }
    if (src.startsWith('<?', i)) { skipTo('?>', 'processing instruction'); return true; }
    if (src.startsWith('<!', i) && !src.startsWith('<![CDATA[', i)) {
      if (opts.completeDocument) fail('unexpected markup declaration');
      skipTo('>', 'declaration'); return true;
    }
    return false;
  };

  const readName = (): string => {
    const start = i;
    while (i < src.length && !/[\s/>=]/.test(src[i])) i++;
    if (i === start) fail('expected a name');
    return src.slice(start, i);
  };
  const projectName = (n: string): string => {
    const c = n.indexOf(':');
    return opts.qnames || c < 0 ? n : n.slice(c + 1);
  };

  const parseElement = (): XmlNode => {
    if (opts.completeDocument) limits.enforce('maxContainerItems', ++items, 'XML elements and attributes');
    limits.enforce('maxNestingDepth', ++depth, 'XML element');
    try { return parseElementBody(); } finally { depth--; }
  };

  const parseElementBody = (): XmlNode => {
    const start = i;
    if (src[i] !== '<') fail('expected <');
    i++;
    const qname = readName();
    const name = projectName(qname);
    const attrs = new Map<string, string>();
    const source: XmlElementSource | undefined = opts.captureSource
      ? { xml: src, qname, start, end: 0, openEnd: 0, attributes: [] } : undefined;
    // XML checks duplicates by qualified name even if the calling vocabulary
    // consumes a local-name view (e.g. foreign and XFA contentType attributes).
    const qualifiedAttrs = opts.completeDocument && !opts.qnames ? new Set<string>() : undefined;
    for (;;) {
      const beforeSpace = i;
      skipSpace();
      if (i >= src.length) fail(`unterminated start tag <${name}`);
      const empty = src.startsWith('/>', i);
      if (empty || opts.rootStartTagOnly && src[i] === '>') {
        if (source) source.openEnd = i;
        i += empty ? 2 : 1;
        const node: XmlNode = { name, attrs, children: [], text: '', nodes: [] };
        if (source) { source.end = i; node.source = source; }
        return node;
      }
      if (src[i] === '>') {
        if (source) source.openEnd = i;
        i++;
        break;
      }
      if (opts.completeDocument && beforeSpace === i) fail('expected whitespace before attribute');
      const qualified = readName();
      const an = projectName(qualified);
      if (opts.completeDocument) {
        limits.enforce('maxContainerItems', ++items, 'XML elements and attributes');
        if ((qualifiedAttrs ?? attrs).has(qualified)) fail(`duplicate attribute ${qualified}`);
        qualifiedAttrs?.add(qualified);
      }
      skipSpace();
      if (src[i] !== '=') fail(`expected = after attribute ${an}`);
      i++;
      skipSpace();
      const q = src[i];
      if (q !== '"' && q !== "'") fail(`expected a quoted value for attribute ${an}`);
      i++;
      const e = src.indexOf(q, i);
      if (e < 0) fail(`unterminated value for attribute ${an}`);
      const literal = src.slice(i, e);
      if (opts.completeDocument && literal.includes('<')) fail('unescaped < in attribute value');
      const value = readText(opts.normalize ? literal.replace(/[\t\n]/g, ' ') : literal);
      attrs.set(an, value);
      i = e + 1;
      source?.attributes.push({ name: qualified, value, start: beforeSpace, end: i });
    }

    const contentStart = i;
    const children: XmlNode[] = [];
    const nodes: (XmlNode | string)[] = [];
    let text = '';
    for (;;) {
      if (i >= src.length) fail(`unterminated element <${name}>`);
      if (src.startsWith('</', i)) {
        const contentEnd = i;
        i += 2;
        const close = readName();
        skipSpace();
        if (src[i] !== '>') fail(`unterminated end tag </${close}`);
        i++;
        if (opts.completeDocument ? close !== qname : projectName(close) !== name)
          fail(`</${close}> closes <${qname}>`);
        const node: XmlNode = { name, attrs, children, text, nodes, raw: src.slice(contentStart, contentEnd) };
        if (source) { source.end = i; source.closeStart = contentEnd; node.source = source; }
        return node;
      }
      if (src.startsWith('<![CDATA[', i)) {
        const e = src.indexOf(']]>', i);
        if (e < 0) fail('unterminated CDATA');
        const chunk = src.slice(i + 9, e);
        text += chunk;
        nodes.push(chunk);
        i = e + 3;
        continue;
      }
      const markupStart = i;
      if (skipMisc()) {
        if (source) (source.markup ??= []).push({ start: markupStart, end: i });
        continue;
      }
      if (src[i] === '<') { const c = parseElement(); children.push(c); nodes.push(c); continue; }
      const nx = src.indexOf('<', i);
      const end = nx < 0 ? src.length : nx;
      const literal = src.slice(i, end);
      if (opts.completeDocument && literal.includes(']]>')) fail('unexpected CDATA terminator');
      const chunk = readText(literal);
      text += chunk;
      nodes.push(chunk);
      i = end;
    }
  };

  for (;;) { skipSpace(); if (!skipMisc()) break; }
  if (i >= src.length || src[i] !== '<') fail('no root element');
  const root = parseElement();
  if (opts.completeDocument) {
    for (;;) { skipSpace(); if (!skipMisc()) break; }
    if (i !== src.length) fail('unexpected content after the root element');
  }
  return root;
}

/** Serialize an element tree, with an XML declaration and two-space indent. */
export function writeXml(root: XmlNode, opts: { preserveWhitespace?: boolean } = {}): string {
  // Character references survive XML newline and attribute normalization.
  const text = (s: string) => opts.preserveWhitespace ? escapeXml(s).replace(/\r/g, '&#xD;') : escapeXml(s);
  const attr = (s: string) => opts.preserveWhitespace ? text(s).replace(/\t/g, '&#x9;').replace(/\n/g, '&#xA;') : escapeXml(s);
  const out: string[] = ['<?xml version="1.0" encoding="UTF-8"?>\n'];
  const emit = (n: XmlNode, depth: number): void => {
    const pad = '  '.repeat(depth);
    let open = `${pad}<${n.name}`;
    for (const [k, v] of n.attrs) open += ` ${k}="${attr(v)}"`;
    if (n.raw !== undefined) { out.push(`${open}>${n.raw}</${n.name}>\n`); return; }
    if (n.children.length === 0 && n.text === '') { out.push(`${open}/>\n`); return; }
    if (n.children.length === 0) { out.push(`${open}>${text(n.text)}</${n.name}>\n`); return; }
    out.push(`${open}>\n`);
    if (n.text.trim() !== '') out.push(`${'  '.repeat(depth + 1)}${text(n.text.trim())}\n`);
    for (const c of n.children) emit(c, depth + 1);
    out.push(`${pad}</${n.name}>\n`);
  };
  emit(root, 0);
  return out.join('');
}
