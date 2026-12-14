import { parseRdfPacket } from './xmprdf.js';
import { LoadLimits } from './loadlimits.js';
import { rethrowLimit } from './errors.js';

export const ID_NS = {
  pdfaid: 'http://www.aiim.org/pdfa/ns/id/',
  pdfuaid: 'http://www.aiim.org/pdfua/ns/id/',
  pdfxid: 'http://www.npes.org/pdfx/ns/id/',
} as const;
type IdProperty = 'part' | 'conformance' | 'rev';
type PdfaIdentification = Partial<Record<IdProperty, string>>;
type IdentificationReader = (prefix: keyof typeof ID_NS, prop: IdProperty | 'GTS_PDFXVersion') => string | undefined;

/** Legacy attribute or element spelling. Keep empty values distinct from
 *  missing properties (ugxr). Only schema literals are used as names. */
export function idValue(xml: string, prop: string): string | undefined {
  const m = new RegExp(`${prop}\\s*=\\s*["']([^"']*)["']`).exec(xml)
    ?? new RegExp(`<${prop}>\\s*([^<]*?)\\s*</${prop}>`).exec(xml);
  return m?.[1].trim();
}

/** Identification as scalar text, preserving empty versus absent and
 *  lexical numbers for validation. Prefixes and entity spelling are XML syntax,
 *  not property identity. Only unreadable RDF takes the old lenient fallback. */
export function identificationReader(raw: string, limits: LoadLimits): IdentificationReader {
  try {
    const packet = parseRdfPacket(new TextEncoder().encode(raw), limits);
    return (prefix, prop) => {
      const v = packet.properties.find((p) => p.ns === ID_NS[prefix] && p.name === prop)?.value;
      return v?.kind === 'simple' && !v.uri ? v.value.trim() : undefined;
    };
  } catch (e) {
    rethrowLimit(e);
    return (prefix, prop) => idValue(raw, `${prefix}:${prop}`);
  }
}

export function readPdfaIdentification(raw: string, limits: LoadLimits = LoadLimits.defaults): PdfaIdentification {
  const value = identificationReader(raw, limits);
  return { part: value('pdfaid', 'part'), conformance: value('pdfaid', 'conformance'), rev: value('pdfaid', 'rev') };
}
