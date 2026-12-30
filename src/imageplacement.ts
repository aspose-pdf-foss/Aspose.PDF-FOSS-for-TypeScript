import type { Document } from './document.js';
import type { Page } from './page.js';
import type { ImagePlacement } from './image.js';
import type { ReplaceImageOptions } from './imageedit.js';
import { buildImageXObject, type BuiltImage } from './imageembed.js';
import { EditableContent, type ContentAddr } from './editcontent.js';
import { decodePageContentStreams, MAX_XOBJECT_DEPTH, pageContentStreams } from './pagecontent.js';
import { snapshotStream, sameStream, type StreamSource } from './paths.js';
import { visitPageBytes, type ImageEvent, type Matrix } from './text.js';
import { name, type PdfDict, type PdfStream } from './types.js';
import { UnsupportedFeatureError, rethrowLimit } from './errors.js';

/** One draw in content order. Keep the original result to call its methods.
 *  Measurements are snapshots. A stale target raises `RangeError`, so
 *  enumerate again after editing, even for another draw in the same stream.
 *  Editing through more than eight nested Forms or copying a Form with
 *  structure parents raises `UnsupportedFeatureError`. */
export interface EditableImagePlacement extends ImagePlacement {
  /** Omit this draw. Resources can survive, so this is unsuitable for redaction. */
  Hide(): void;
  /** Paint encoded JPEG, PNG, BMP or TIFF bytes in the original footprint.
   *  Inline data becomes an XObject. The TIFF `page` option is zero-based. */
  Replace(data: Uint8Array, options?: ReplaceImageOptions): void;
}

interface PageSource {
  doc: WeakRef<Document>;
  dict: WeakRef<PdfDict>;
  top: StreamSource[];
}
interface Invocation { addr: ContentAddr; source: StreamSource }
interface Origin {
  page: PageSource;
  trail: Invocation[];
  addr: ContentAddr;
  ctm: Matrix;
  image?: WeakRef<PdfStream>;
}
const origins = new WeakMap<ImagePlacement, Origin>();
const stale = () => new RangeError('Image placement is stale. Call page.GetImagePlacements() again.');

/** Save the call sites, not just the resource path. Two calls of /Outer can
 * execute exactly the same operator in /Inner and at the same coordinates. */
export function placementBinder(doc: Document, page: Page, streams: PdfStream[], bytes: Uint8Array[]) {
  const source: PageSource = {
    doc: new WeakRef(doc), dict: new WeakRef(page.Dict),
    top: streams.map((stream, i) => snapshotStream(stream, bytes[i])),
  };
  const trail: Invocation[] = [];
  const forms = new Map<PdfStream, StreamSource>();
  return {
    enterForm(_key: string, stream: PdfStream, addr: ContentAddr, decoded: Uint8Array) {
      // Fingerprint a Form once, without charging a second decompression.
      let snapshot = forms.get(stream);
      if (!snapshot) forms.set(stream, snapshot = snapshotStream(stream, decoded));
      trail.push({ addr, source: snapshot });
      return () => { trail.pop(); };
    },
    bind(event: ImageEvent, placement: ImagePlacement): EditableImagePlacement {
      origins.set(placement, {
        page: source, trail: trail.slice(), addr: event.addr, ctm: event.ctm,
        image: event.stream && new WeakRef(event.stream),
      });
      Object.defineProperties(placement, methods);
      return placement as EditableImagePlacement;
    },
  };
}

const sameOp = (a: ContentAddr, b: ContentAddr) => a.streamIndex === b.streamIndex && a.opIndex === b.opIndex;

/** Recheck resource bindings and the composed transform in the live walk.
 * Matching only image data or geometry could select a shifted sibling. */
function matches(doc: Document, page: Page, origin: Origin): boolean {
  const streams = pageContentStreams(doc, page), top = origin.page.top;
  if (streams.length !== top.length || streams.some((s, i) => s !== top[i].stream.deref())) return false;
  const bytes = decodePageContentStreams(doc, streams);
  if (streams.some((s, i) => !sameStream(top[i], s, bytes[i]))) return false;
  let depth = 0, onTrail = true, found = false;
  visitPageBytes(doc, page, {
    enterForm(_key, stream, addr, decoded) {
      const parent = onTrail, step = origin.trail[depth++];
      onTrail = parent && !!step && sameOp(step.addr, addr) && sameStream(step.source, stream, decoded);
      return () => { depth--; onTrail = parent; };
    },
    image(event) {
      if (!onTrail || depth !== origin.trail.length || !sameOp(origin.addr, event.addr)) return;
      found = (origin.image ? event.kind === 'xobject' && origin.image.deref() === event.stream : event.kind === 'inline')
        && event.ctm.every((n, i) => n === origin.ctm[i]);
    },
  }, { auditFormDepth: true }, bytes);
  return found;
}

function edit(placement: ImagePlacement, replacement?: { data: Uint8Array; options: ReplaceImageOptions }): void {
  const origin = origins.get(placement);
  const doc = origin?.page.doc.deref(), dict = origin?.page.dict.deref();
  if (!origin || !doc || !dict) throw stale();
  // Read caller-controlled options before verifying the source.
  let built: BuiltImage | undefined;
  if (replacement) {
    const { data, options } = replacement;
    built = buildImageXObject(data, options.format, options.page ?? 0, doc.loadLimits);
  }
  const number = doc.pageNumberOf(dict);
  if (!number) throw stale();
  const page = doc.Pages[number - 1];
  try {
    if (!matches(doc, page, origin)) throw stale();
  } catch (caught) {
    rethrowLimit(caught);
    throw stale();
  }
  if (origin.trail.length > MAX_XOBJECT_DEPTH)
    throw new UnsupportedFeatureError('Image placement exceeds the editable Form depth');
  const oc = origin.image?.deref()?.dict.get('OC');
  if (built && oc !== undefined) built.stream.dict.set('OC', oc);
  const calls = origin.trail.map(step => step.addr);
  const first = origin.addr.opIndex;
  new EditableContent(doc, page).editOccurrence(calls[0]?.streamIndex ?? origin.addr.streamIndex, calls, (_, addImage) => ({
    first, end: first + 1,
    ops: built ? [{ operator: 'Do', operands: [name(addImage(built.stream, built.smask))] }] : [],
  }));
}

const methods = {
  Hide: { value(this: ImagePlacement) { edit(this); } },
  Replace: { value(this: ImagePlacement, data: Uint8Array, options: ReplaceImageOptions = {}) {
    edit(this, { data, options });
  } },
};
