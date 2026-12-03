import { PdfParseError } from './errors.js';
import type { LoadLimits } from './loadlimits.js';
import type { OpcPackage, OpcRelationship } from './opcread.js';
import { parseNsXml, type NsElement } from './xmlns.js';
import { OFFICE_REL } from './xlsxdrawing.js';

export const MAIN = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';
export const DRAWING = 'http://schemas.openxmlformats.org/drawingml/2006/main';
export const XDR = 'http://schemas.openxmlformats.org/drawingml/2006/spreadsheetDrawing';
const STRICT_REL = 'http://purl.oclc.org/ooxml/officeDocument/relationships';
const namespaces = new Map([
  ['http://purl.oclc.org/ooxml/spreadsheetml/main', MAIN], [STRICT_REL, OFFICE_REL],
  ['http://purl.oclc.org/ooxml/drawingml/main', DRAWING],
  ['http://purl.oclc.org/ooxml/drawingml/spreadsheetDrawing', XDR],
]);
const understood = new Set(namespaces.values());

export function isRole(rel: OpcRelationship, role: string): boolean {
  return rel.type === OFFICE_REL + '/' + role || rel.type === STRICT_REL + '/' + role;
}

export function heldPart(pkg: OpcPackage, rel: OpcRelationship | undefined, what: string): string {
  if (!rel?.part || !pkg.has(rel.part)) throw new PdfParseError(`XLSX: missing internal part for ${what}`);
  return rel.part;
}

export function parsePart(pkg: OpcPackage, part: string, limits: LoadLimits): NsElement {
  return parseNsXml(pkg.read(part), limits, {
    completeDocument: true, understood, canon: uri => namespaces.get(uri) ?? uri,
  });
}

export function readRoot(pkg: OpcPackage, part: string, local: string, limits: LoadLimits): NsElement {
  const root = parsePart(pkg, part, limits);
  if (root.ns !== MAIN || root.local !== local) throw new PdfParseError(`XLSX: expected ${local} in ${part}`);
  return root;
}
