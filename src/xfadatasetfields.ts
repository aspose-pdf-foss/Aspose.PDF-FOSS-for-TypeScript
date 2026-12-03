import type { Document } from './document.js';
import { PdfParseError } from './errors.js';
import { inflateStream } from './flate.js';
import { isDict, type PdfObject } from './types.js';
import { xfaBoundNames } from './xfabindings.js';
import { parseXfaDatasets } from './xfadata.js';
import { decodeXfaPackets } from './xfapacket.js';

/** One saved XFA data value and the template fields that bind to it. */
export interface XfaDatasetField {
  /** Path relative to xfa:data, with a zero-based occurrence on every element. */
  dataPath: string;
  /** Scalar text or the ordered values of a multi-select field. */
  value: string | string[];
  /** Indexed template SOM names in template order. Empty for an unbound datum. */
  boundNames: string[];
}

export function readXfaDatasetFields(doc: Document): XfaDatasetField[] {
  const acro = doc.resolve(doc.catalog().get('AcroForm'));
  if (!isDict(acro) || doc.resolve(acro.get('XFA')) === null) return [];
  const resolve = (o: PdfObject | undefined) => doc.resolve(o);
  const decoded = decodeXfaPackets(acro, resolve, s => inflateStream(s, { resolve }), {
    include: ['datasets', 'template'], limits: doc.loadLimits,
  });
  if ('reason' in decoded) throw new PdfParseError(decoded.reason);
  for (const packet of decoded.skipped) {
    if (!decoded.packets.has(packet.name)) throw new PdfParseError(`XFA ${packet.name}: ${packet.reason}`);
  }
  const datasets = decoded.packets.get('datasets');
  if (!datasets) return [];
  const values = parseXfaDatasets(datasets);
  const template = decoded.packets.get('template');
  const bindings = template && values.size ? xfaBoundNames(template, datasets, values, doc.loadLimits) : undefined;
  return Array.from(values, ([dataPath, value]) => ({
    dataPath, value, boundNames: bindings?.get(dataPath) ?? [],
  }));
}
