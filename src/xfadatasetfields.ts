import type { Document } from './document.js';
import { PdfParseError, UnsupportedFeatureError } from './errors.js';
import type { DecodeBudget } from './decodebudget.js';
import { encodeStream } from './filters.js';
import { inflateStream } from './flate.js';
import { checkSerializedObject } from './serialize.js';
import { refCounts } from './serializer.js';
import { isDict, isRef, ref, type PdfObject, type PdfStream } from './types.js';
import { xfaBoundNames } from './xfabindings.js';
import { resolveXfaPrototypes } from './xfaprototype.js';
import { parseXfaDatasets } from './xfadata.js';
import { decodeXfaPackets, editableDatasetPacket } from './xfapacket.js';
import { editXfaDatasetXml } from './xfadatawrite.js';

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
  if (template && values.size) resolveXfaPrototypes(template, doc.loadLimits);
  const bindings = template && values.size ? xfaBoundNames(template, datasets, values, doc.loadLimits) : undefined;
  return Array.from(values, ([dataPath, value]) => ({
    dataPath, value, boundNames: bindings?.get(dataPath) ?? [],
  }));
}

/** Re-encode a filtered packet after editing its decoded XML. Its old filter
 * parameters describe the original bytes, while custom stream entries survive. */
function editedStream(source: PdfStream, xml: Uint8Array, budget: DecodeBudget): PdfStream {
  const dict = new Map(source.dict);
  dict.delete('Filter');
  dict.delete('DecodeParms');
  dict.delete('DP');
  dict.set('Length', xml.length);
  if (dict.has('DL')) dict.set('DL', xml.length);
  if (source.dict.has('Filter')) {
    const compressed = encodeStream(xml, 'FlateDecode', dict);
    if (xml.length <= budget.cap(compressed.raw.length).bytes) return compressed;
  }
  return { kind: 'stream', dict, raw: xml };
}

export function writeXfaDatasetField(
  doc: Document, dataPath: string, value: string | { bytes: Uint8Array; contentType: string },
  objectCount: number, next: number,
): void {
  const resolve = (o: PdfObject | undefined) => doc.resolve(o);
  const catalog = doc.catalog();
  const acroEntry = catalog.get('AcroForm');
  const acro = resolve(acroEntry);
  if (!isDict(acro)) throw new RangeError('The document has no XFA dataset');
  const original = acro.get('XFA');
  const packet = editableDatasetPacket(resolve(original), resolve);
  if (packet.stream.dict.has('F')) throw new UnsupportedFeatureError('External XFA dataset streams cannot be edited');
  const input = inflateStream(packet.stream, { resolve });
  const preamble = 'array' in packet && packet.preamble ? inflateStream(packet.preamble, { resolve }) : undefined;
  const xml = editXfaDatasetXml(input, !('array' in packet), dataPath, value, doc.loadLimits, preamble);
  const stream = editedStream(packet.stream, xml, doc.decodeBudget);
  const context = 'XFA dataset edit';
  const counts = refCounts(doc.objectEntries(), doc.trailer);
  const arrayRef = 'array' in packet && isRef(original) ? original : undefined;
  const sharedArray = arrayRef !== undefined && counts.get(arrayRef.num) !== 1;
  const streamEntry = 'array' in packet ? packet.array[packet.index] : original;
  if (!sharedArray && isRef(streamEntry) && counts.get(streamEntry.num) === 1) {
    // Repeated edits overwrite this same object in the next incremental revision.
    checkSerializedObject(stream, doc.loadLimits, context, streamEntry);
    doc.replaceObject(streamEntry.num, stream);
    return;
  }

  // Another owner must keep the original bytes. Stage and check the new
  // stream and each changed owner before any of them enters the live graph.
  const added = sharedArray ? 2 : 1;
  if (!Number.isSafeInteger(next + added - 1)) throw new PdfParseError('Unsafe PDF object numbering');
  doc.loadLimits.enforce('maxObjects', objectCount + added + 1, context); // includes object zero
  const streamRef = ref(next);
  checkSerializedObject(stream, doc.loadLimits, context, streamRef);
  const entries = 'array' in packet
    ? packet.array.map((entry, i) => i === packet.index ? streamRef : entry) : undefined;
  const updatedArrayRef = sharedArray ? ref(next + 1) : arrayRef;
  if (entries && updatedArrayRef) checkSerializedObject(entries, doc.loadLimits, context, updatedArrayRef);
  const updatedXfa = updatedArrayRef ?? entries ?? streamRef;
  if (updatedXfa !== original) {
    const updatedAcro = new Map(acro).set('XFA', updatedXfa);
    if (isRef(acroEntry)) checkSerializedObject(updatedAcro, doc.loadLimits, context, acroEntry);
    else {
      const root = doc.trailer.get('Root');
      checkSerializedObject(new Map(catalog).set('AcroForm', updatedAcro), doc.loadLimits, context,
        isRef(root) ? root : undefined);
    }
  }
  doc.replaceObject(streamRef.num, stream);
  if (entries && updatedArrayRef) doc.replaceObject(updatedArrayRef.num, entries);
  if (updatedXfa !== original) acro.set('XFA', updatedXfa);
}
