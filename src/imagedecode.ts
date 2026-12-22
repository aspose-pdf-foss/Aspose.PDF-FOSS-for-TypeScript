// Stream-level image decoding: which codec an image XObject uses, and its
// decoded samples. Moved verbatim out of `image.ts` so that the modules which
// only wanted THAT — `imagehref.ts` and `imagergba.ts`, both of which
// constructed a throwaway `ImageInfo` to reach `.Filter` and `.Decode()` — need
// not import the facade.
//
// **Invariant:** this is a LEAF over `types.js` and the codecs, and it must not
// import `image.js`. `ImageInfo.Save` delegates to `imagehref.ts`, so an edge
// back from either of those modules to `image.ts` would close the codebase's
// FIRST import cycle — measured: a sweep over every module in `src/` finds none.
// It is the same extraction `colornames.ts`, `preformat.ts`, `bordersides.ts`,
// `resprune.ts` and `datauri.ts` each already made, and for the same reason:
// two consumers that must not reach each other through a third.
import type { Document } from './document.js';
import { PdfDict, PdfStream, isStream, isName, isArray } from './types.js';
import { applyDecodeFilters, filterList } from './filters.js';
import { budgetFor } from './decodebudget.js';
import { decodeCcitt } from './ccitt.js';
import { decodeJpx, type JpxDecodeOptions, type JpxImage } from './jpx.js';
import { decodeJbig2 } from './jbig2.js';
import { UnsupportedFeatureError } from './errors.js';

/** A numeric dict entry, or `dflt` when absent or not a number. */
export function numOf(doc: Document, dict: PdfDict, key: string, dflt: number): number {
  const v = doc.resolve(dict.get(key));
  return typeof v === 'number' ? v : dflt;
}

/** Effective single codec filter name (last in a chain), or undefined when none. */
export function filterName(doc: Document, dict: PdfDict): string | undefined {
  const f = doc.resolve(dict.get('Filter'));
  if (isName(f)) return f.name;
  if (isArray(f) && f.length > 0) {
    const last = doc.resolve(f[f.length - 1]);
    if (isName(last)) return last.name;
  }
  return undefined;
}

export function imagePayload(doc: Document, stream: PdfStream) {
  const dict = stream.dict;
  // (ibzo.4) The DECLARED size, before a single filter runs. Every image path —
  // rendering, SVG and HTML export, extraction, colour conversion — decodes
  // through here, so this is the one place a picture claiming more pixels than
  // the policy allows is refused, whatever its codec and however small its
  // payload. The codecs still check their own headers, which may disagree.
  doc.loadLimits.enforce('maxImagePixels',
    numOf(doc, dict, 'Width', 0) * numOf(doc, dict, 'Height', 0), 'image');
  const { names, parms } = filterList(stream, value => doc.resolve(value));
  return applyDecodeFilters(stream, names, parms, { budget: budgetFor(stream), stream });
}

/** Preserve JPX geometry and opacity for composition. Renderers always
 * use the strict default with the same limits and filter chain as Decode(). */
export function decodeJpxStream(doc: Document, stream: PdfStream, options: JpxDecodeOptions = {}): JpxImage {
  const { bytes, terminal } = imagePayload(doc, stream);
  if (terminal?.name !== 'JPXDecode') throw new UnsupportedFeatureError('ImageInfo.DecodeJpx requires JPXDecode');
  return decodeJpx(bytes, doc.loadLimits, options);
}

/** Decode the filter chain. JPEG passes through, CCITT and JBIG2 return
 *  packed bits with different default polarities (see ImageInfo.Decode).
 *  JBIG2 uses the PDF image dimensions and decodes the optional
 *  /JBIG2Globals stream through its own filter chain before page assembly.
 *  JPX returns only the mapped 8-bit colour samples.
 *  Call decodeJpxStream when dimensions or opacity are needed too.
 *
 *  The body of `ImageInfo.Decode`, which delegates here. */
export function decodeImageStream(doc: Document, stream: PdfStream): Uint8Array {
  const dict = stream.dict;
  const { bytes, terminal } = imagePayload(doc, stream);
  if (!terminal) return bytes;
  if (terminal.name === 'DCTDecode' || terminal.name === 'DCT') return bytes;
  if (terminal.name === 'CCITTFaxDecode' || terminal.name === 'CCF') {
    const dp = terminal.parms;
    const n = (k: string, d: number) => {
      const v = dp ? doc.resolve(dp.get(k)) : undefined;
      return typeof v === 'number' ? v : d;
    };
    const b = (k: string, d: boolean) => {
      const v = dp ? doc.resolve(dp.get(k)) : undefined;
      return typeof v === 'boolean' ? v : d;
    };
    return decodeCcitt(bytes, {
      k: n('K', 0),
      columns: n('Columns', 1728),
      rows: n('Rows', numOf(doc, dict, 'Height', 0)),
      blackIs1: b('BlackIs1', false),
      byteAlign: b('EncodedByteAlign', false),
      endOfLine: b('EndOfLine', false),
      endOfBlock: b('EndOfBlock', true),
    }, doc.loadLimits);
  }
  if (terminal.name === 'JPXDecode') return decodeJpx(bytes, doc.loadLimits).data;
  if (terminal.name === 'JBIG2Decode') {
    const dp = terminal.parms;
    let globals: Uint8Array | undefined;
    const g = dp ? doc.resolve(dp.get('JBIG2Globals')) : undefined;
    // Handles a Flate-wrapped globals stream.
    if (isStream(g)) globals = decodeImageStream(doc, g);
    return decodeJbig2(bytes, globals, numOf(doc, dict, 'Width', 0), numOf(doc, dict, 'Height', 0), doc.loadLimits);
  }
  throw new UnsupportedFeatureError(`Image.Decode: unsupported filter ${terminal.name}`);
}
