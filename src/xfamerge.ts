import type { Document } from './document.js';
import { UnsupportedFeatureError, PdfParseError, rethrowLimit } from './errors.js';
import { inflateStream } from './flate.js';
import { availableCopyName } from './formcopyresources.js';
import type { LoadLimits } from './loadlimits.js';
import { isArray, isDict, isStream, type PdfObject } from './types.js';
import { xfaPacketName } from './xfapacket.js';
import { escapeXml, parseXml, type XmlNode } from './xml.js';

type Namespaces = Map<string, string>;
interface Packet { node: XmlNode; namespaces: Namespaces }
type Refuse = (reason: string) => never;

const local = (node: XmlNode) => node.name.slice(node.name.indexOf(':') + 1);
const qualified = (qname: string, name: string) => qname.slice(0, qname.indexOf(':') + 1) + name;

function bindings(parent: Namespaces, node: XmlNode): Namespaces {
  const result = new Map(parent);
  for (const attr of node.source!.attributes)
    if (attr.name === 'xmlns' || attr.name.startsWith('xmlns:')) result.set(attr.name, attr.value);
  return result;
}

function namespace(qname: string, ns: Namespaces, refuse: Refuse): string {
  const colon = qname.indexOf(':');
  if (colon < 0) return ns.get('xmlns') ?? '';
  return ns.get('xmlns:' + qname.slice(0, colon)) ?? refuse('undeclared namespace in ' + qname);
}

/** Replaced wrapper elements can contribute namespace bindings, but other
 * attributes or processing instructions may carry packet-specific state. */
function checkWrapper(node: XmlNode, refuse: Refuse): void {
  if (node.text.trim() || node.source!.markup?.length || node.source!.attributes.some(
    a => a.name !== 'xmlns' && !a.name.startsWith('xmlns:')))
    refuse('unsupported content on the ' + node.name + ' wrapper');
}

function readPackets(doc: Document, xfa: PdfObject, refuse: Refuse) {
  const packets = new Map<string, Packet>();
  const parse = (object: PdfObject, label: string) => {
    if (!isStream(object) || object.dict.has('F')) return refuse(label + ' must be an embedded XML stream');
    try {
      return parseXml(inflateStream(object, { resolve: o => doc.resolve(o) }), doc.loadLimits,
        { completeDocument: true, captureSource: true, qnames: true });
    } catch (caught) { rethrowLimit(caught);
      if (caught instanceof PdfParseError || caught instanceof UnsupportedFeatureError)
        return refuse(label + ': ' + caught.message);
      throw caught;
    }
  };
  const add = (name: string, node: XmlNode, parent: Namespaces) => {
    if (name !== 'template' && name !== 'datasets') refuse('excluded packet ' + name);
    if (packets.has(name)) refuse('duplicate ' + name + ' packet');
    if (local(node) !== name) refuse(name + ' packet has root ' + node.name);
    checkWrapper(node, refuse);
    packets.set(name, { node, namespaces: bindings(parent, node) });
  };
  if (isArray(xfa)) {
    if (xfa.length % 2) refuse('incomplete XFA packet pair');
    for (let i = 0; i < xfa.length; i += 2) {
      const name = xfaPacketName(doc.resolve(xfa[i])) ?? refuse('missing XFA packet name');
      if (name !== 'template' && name !== 'datasets') refuse('excluded packet ' + name);
      add(name, parse(doc.resolve(xfa[i + 1]), name), new Map());
    }
  } else {
    const root = parse(xfa, 'XDP');
    if (local(root) !== 'xdp') refuse('expected an XDP wrapper');
    checkWrapper(root, refuse);
    const ns = bindings(new Map(), root);
    for (const node of root.children) add(local(node), node, ns);
  }
  const template = packets.get('template') ?? refuse('missing template packet');
  const datasets = packets.get('datasets');
  let data: Packet | undefined;
  if (datasets) {
    const children = datasets.node.children;
    if (children.length !== 1 || local(children[0]) !== 'data') refuse('expected one data element in datasets');
    checkWrapper(children[0], refuse);
    data = { node: children[0], namespaces: bindings(datasets.namespaces, children[0]) };
    if (namespace(data.node.name, data.namespaces, refuse) !== namespace(datasets.node.name, datasets.namespaces, refuse))
      refuse('incompatible datasets and data namespaces');
  }
  return { template, data };
}

/** Keep the subtree's mixed content, CDATA, comments and qualified attributes
 * verbatim. Only a recognized bind's ref attribute inside that content changes. */
interface Edit { start: number; end: number; text: string }
function subtree(node: XmlNode, ns: Namespaces, tag: string, name?: string, edits: Edit[] = []): string {
  const attrs = new Map([...ns, ...node.attrs]);
  // The synthetic parent can introduce a default namespace.
  if (!attrs.has('xmlns')) attrs.set('xmlns', '');
  if (name !== undefined) attrs.set('name', name);
  const opening = '<' + tag + [...attrs].map(([k, v]) => ' ' + k + '="' + escapeXml(v) + '"').join('');
  const source = node.source!;
  if (source.closeStart === undefined) return opening + '/>';
  const pieces = [opening + '>'];
  let pos = source.openEnd + 1;
  for (const edit of edits) {
    pieces.push(source.xml.slice(pos, edit.start), edit.text);
    pos = edit.end;
  }
  pieces.push(source.xml.slice(pos, source.closeStart), '</' + tag + '>');
  return pieces.join('');
}

function bindingEdits(node: XmlNode, aliases: ReadonlyMap<string, string>, record: string | undefined,
  ids: Set<string>, refuse: Refuse): Edit[] {
  const edits: Edit[] = [];
  function visit(n: XmlNode): void {
    const kind = local(n);
    if (['pageSet', 'script', 'connect', 'setProperty', 'bindItems'].includes(kind)) refuse('unsupported template ' + kind);
    if (kind !== 'bind' && n.attrs.has('ref')) refuse('unsupported reference on ' + kind);
    for (const key of ['use', 'usehref', 'target', 'leader', 'trailer', 'overflowTarget', 'overflowLeader', 'overflowTrailer',
      'beforeTarget', 'afterTarget', 'bookendLeader', 'bookendTrailer', 'connection'])
      if (n.attrs.get(key)) refuse('unsupported template reference ' + key);
    const id = n.attrs.get('id');
    if (id && ids.has(id)) refuse('duplicate template id ' + id);
    if (id) ids.add(id);
    if (kind === 'bind') {
      const match = n.attrs.get('match');
      if (match && !['none', 'once', 'dataRef'].includes(match)) refuse('unsupported bind match ' + match);
      if (match === 'dataRef') {
        const attr = n.source!.attributes.find(a => a.name === 'ref') ?? refuse('dataRef without a ref');
        const ref = attr.value;
        // Only absolute, named SOM steps can be moved without evaluating an expression.
        const path = /^(\$record|\$data|\$)((?:\.[\p{L}_][\p{L}\p{N}_-]*(?:\[(?:\d+|\*)\])?)*)$/u.exec(ref);
        if (!path) return refuse('unsupported dataRef ' + ref);
        let tail = path[2];
        if (path[1] === '$record') {
          if (!record) return refuse('missing record for ' + ref);
          if (!/^[\p{L}_][\p{L}\p{N}_-]*$/u.test(record)) return refuse('unsupported record name ' + record);
          tail = '.' + record + tail;
        }
        const first = /^\.([^.[\]]+)/.exec(tail);
        if (!first || !aliases.has(first[1])) return refuse('unresolved dataRef ' + ref);
        tail = '.' + aliases.get(first[1])! + tail.slice(first[0].length);
        edits.push({ start: attr.start, end: attr.end, text: ' ref="$data.root' + escapeXml(tail) + '"' });
      }
    }
    for (const child of n.children) visit(child);
  }
  visit(node);
  return edits;
}

function wrap(name: string, uri: string, content: string): string {
  return uri ? '<m:' + name + ' xmlns:m="' + escapeXml(uri) + '">' + content + '</m:' + name + '>'
    : '<' + name + '>' + content + '</' + name + '>';
}

/** Plan the complete packet set before importing pages. The same per-input
 * top-level names drive the template, dataset records and hybrid widget tree. */
export function composeXfa(docs: readonly Document[], limits: LoadLimits) {
  const entries = docs.map((doc, i) => {
    const form = doc.resolve(doc.catalog().get('AcroForm'));
    const raw = isDict(form) ? form.get('XFA') : undefined;
    const xfa = doc.resolve(raw);
    if (raw != null && xfa === null)
      throw new UnsupportedFeatureError('XFA merge input ' + (i + 1) + ': missing XFA object');
    return xfa;
  });
  if (docs.length < 2 || entries.every(o => o === null)) return undefined;
  const occupied = new Map<string, string>();
  const ids = new Set<string>();
  const formNames: Map<string, string>[] = [];
  const templates: string[] = [], records: string[] = [];
  let templateUri: string | undefined, dataUri: string | undefined;
  let rendering: boolean | undefined;
  let templateBytes = 0, dataBytes = 0;
  for (const [i, doc] of docs.entries()) {
    const refuse = (why: string): never => { throw new UnsupportedFeatureError('XFA merge input ' + (i + 1) + ': ' + why); };
    if (entries[i] === null) refuse('mixed XFA and non-XFA inputs');
    const dynamic = doc.resolve(doc.catalog().get('NeedsRendering')) === true;
    if (rendering !== undefined && rendering !== dynamic) refuse('incompatible NeedsRendering flags');
    rendering = dynamic;
    const { template, data } = readPackets(doc, entries[i], refuse);
    const uri = namespace(template.node.name, template.namespaces, refuse);
    if (templateUri !== undefined && uri !== templateUri) refuse('incompatible template namespace');
    templateUri = uri;
    if (data) {
      const uri = namespace(data.node.name, data.namespaces, refuse);
      if (dataUri !== undefined && uri !== dataUri) refuse('incompatible datasets namespace');
      dataUri = uri;
    }
    const originals = new Set<string>();
    for (const child of template.node.children) {
      if (!['subform', 'exclGroup'].includes(local(child)) ||
        namespace(child.name, bindings(template.namespaces, child), refuse) !== templateUri)
        refuse('unsupported template child ' + child.name);
      const name = child.attrs.get('name') ?? refuse('unnamed top-level ' + child.name);
      if (child.children.some(n => local(n) === 'bind' && n.attrs.get('match') === 'none'))
        refuse('unbound top-level ' + child.name);
      if (!name || originals.has(name)) refuse('ambiguous top-level name ' + name);
      originals.add(name);
    }
    if (!originals.size) refuse('empty template');
    const names = new Set([...originals, ...(data?.node.children.map(local) ?? [])]);
    const aliases = new Map<string, string>();
    for (const name of names) {
      const alias = availableCopyName(name, occupied, names);
      aliases.set(name, alias);
      occupied.set(alias, name);
    }
    const fields = new Map<string, string>();
    const record = data?.node.children[0];
    for (const child of template.node.children) {
      const name = child.attrs.get('name')!;
      const alias = aliases.get(name)!;
      fields.set(name, alias);
      fields.set(name + '[0]', alias + '[0]');
      const edits = bindingEdits(child, aliases, record && local(record), ids, refuse);
      const xml = subtree(child, template.namespaces, child.name, alias, edits);
      templateBytes += Buffer.byteLength(xml);
      limits.enforce('maxDecodedStreamBytes', templateBytes, 'merged XFA template');
      templates.push(xml);
    }
    formNames.push(fields);
    if (data) for (const child of data.node.children) {
      const xml = subtree(child, data.namespaces, qualified(child.name, aliases.get(local(child))!));
      dataBytes += Buffer.byteLength(xml);
      limits.enforce('maxDecodedStreamBytes', dataBytes, 'merged XFA datasets');
      records.push(xml);
    }
  }
  const root = '<subform name="root"' + (templateUri ? ' xmlns="' + escapeXml(templateUri) + '"' : '') + '>';
  const template = wrap('template', templateUri!, root + templates.join('') + '</subform>');
  const packets = new Map([['template', Buffer.from(template)]]);
  if (dataUri !== undefined) {
    const dataRoot = '<root xmlns:xfa="http://www.xfa.org/schema/xfa-data/1.0/" xfa:dataNode="dataGroup">';
    const datasets = wrap('datasets', dataUri, wrap('data', dataUri, dataRoot + records.join('') + '</root>'));
    packets.set('datasets', Buffer.from(datasets));
  }
  for (const xml of packets.values())
    parseXml(xml, limits, { completeDocument: true });
  return { packets, formNames, rendering };
}
