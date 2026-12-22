import { readFileSync } from 'node:fs';
import { Document } from '../../src/document.js';
import { name, type PdfDict, type PdfObject } from '../../src/types.js';
import { jp2box_j2k, lossless_gray_j2k } from './jpx-fixtures.js';

export const probes = ['control', 'catalog', 'annotation', 'external', 'jp2', 'bare'] as const;

/** Rebuild each case from the same press job. Make room for a non-printing
 * attachment in the media margin without moving either production box. */
export function pdfx4Probe(kind: typeof probes[number]): Document {
  const doc = Document.Open(readFileSync(new URL('../fixtures/pdfx/ghostscript-x4.pdf', import.meta.url)));
  const page = doc.Pages[0];
  page.Dict.set('MediaBox', [-30, 0, 595, 842]);
  const bytes = new Uint8Array([64]);
  const dates = { creationDate: new Date(0), modDate: new Date(0) };
  // Keep the PDF 1.6 probes free of later /UF and /AF entries.
  function fileSpec(spec: PdfDict) {
    spec.delete('UF');
    (doc.resolve(spec.get('EF')) as PdfDict).delete('UF');
  }
  if (kind === 'catalog' || kind === 'external') {
    const file = doc.AddAttachment('clip.txt', bytes, dates);
    doc.catalog().delete('AF');
    fileSpec(file.Dict);
    if (kind === 'external') file.Dict.delete('EF');
  }
  if (kind === 'annotation') {
    const note = page.AddFileAttachment({ rect: [-25, 10, -5, 30], name: 'clip.txt', bytes, ...dates });
    note.Print = false;
    note.Dict.delete('M');
    fileSpec(doc.resolve(note.Dict.get('FS')) as PdfDict);
  }
  if (kind === 'jp2' || kind === 'bare') {
    const dict: PdfDict = new Map<string, PdfObject>([
      ['Type', name('XObject')], ['Subtype', name('Image')], ['Width', 16], ['Height', 16],
      ['ColorSpace', name('DeviceGray')], ['BitsPerComponent', 8], ['Filter', name('JPXDecode')],
    ]);
    const raw = (kind === 'jp2' ? jp2box_j2k : lossless_gray_j2k).slice();
    const image = doc.allocObject({ kind: 'stream', dict, raw });
    const resources = doc.resolve(page.Dict.get('Resources')) as PdfDict;
    resources.set('XObject', new Map([['Ramp', image]]));
    const draw = doc.allocObject({ kind: 'stream', dict: new Map(),
      raw: new TextEncoder().encode('q 32 0 0 32 20 20 cm /Ramp Do Q\n') });
    page.Dict.set('Contents', [page.Dict.get('Contents')!, draw]);
  }
  return doc;
}
