import type { Document } from './document.js';
import type { Page } from './page.js';
import { PdfDict, PdfStream, PdfObject, isDict, isStream, isName, isArray } from './types.js';
import { decodeImageStream, decodeJpxStream, filterName, numOf } from './imagedecode.js';
import type { JpxDecodeOptions, JpxImage } from './jpx.js';
import { inlineImageToStream } from './inlinedict.js';
import { visitPageBytes, type Rect } from './text.js';
import { decodePageContentStreams, pageContentStreams } from './pagecontent.js';
import { placementBinder, type EditableImagePlacement } from './imageplacement.js';
export type { EditableImagePlacement } from './imageplacement.js';
import {
  encodeImage, type EncodedImage, type SaveImageOptions,
} from './imagehref.js';
import { UnsupportedFeatureError } from './errors.js';
import {
  replaceImage, removeImage,
  type ReplaceImageOptions, type RemoveImageOptions,
} from './imageedit.js';

/** One occurrence of a painted image, in page content order. */
export interface ImagePlacement {
  /** One-based number on the Page used for enumeration. The value stays
   *  fixed if the page moves. Read a fresh Page after reordering. */
  page: number;
  kind: 'inline' | 'xobject';
  /** Axis-aligned extent in unrotated PDF page coordinates, before clipping. */
  bounds: Rect;
  /** Pixels per physical inch along each image axis, or null if unmeasurable. */
  dpiX: number | null;
  dpiY: number | null;
  /** True when a measured axis is strictly below the supplied minimum. */
  belowMinDpi: boolean;
}

function axisDpi(pixels: number, x: number, y: number, unit: number): number | null {
  const dpi = pixels * 72 / Math.hypot(x, y) / unit;
  return Number.isSafeInteger(pixels) && pixels > 0 && Number.isFinite(dpi) && dpi > 0 ? dpi : null;
}

export function collectImagePlacements(doc: Document, page: Page, minDpi?: number): EditableImagePlacement[] {
  if (minDpi !== undefined && (!Number.isFinite(minDpi) || minDpi <= 0))
    throw new RangeError('GetImagePlacements: minDpi must be positive and finite');
  const unit = doc.resolve(page.Dict.get('UserUnit')) ?? 1;
  if (typeof unit !== 'number' || !Number.isFinite(unit) || unit <= 0)
    throw new RangeError('GetImagePlacements: invalid page UserUnit');

  const placements: EditableImagePlacement[] = [];
  const streams = pageContentStreams(doc, page);
  const bytes = decodePageContentStreams(doc, streams);
  const binder = placementBinder(doc, page, streams, bytes);
  visitPageBytes(doc, page, {
    enterForm: binder.enterForm,
    image(event, inline) {
      const dict = inline ? inlineImageToStream(inline).dict : event.stream?.dict;
      if (!dict) return;
      const [a, b, c, d] = event.ctm;
      const dpiX = axisDpi(numOf(doc, dict, 'Width', 0), a, b, unit);
      const dpiY = axisDpi(numOf(doc, dict, 'Height', 0), c, d, unit);
      const belowMinDpi = minDpi !== undefined &&
        ((dpiX !== null && dpiX < minDpi) || (dpiY !== null && dpiY < minDpi));
      placements.push(binder.bind(event, { page: page.Number, kind: event.kind, bounds: event.quad, dpiX, dpiY, belowMinDpi }));
    },
  }, { auditFormDepth: true }, bytes);
  return placements;
}

/** A handle to an embedded image XObject stream. Handles from `page.Images`
 *  also support page-scoped replacement and removal. Read `page.Images`
 *  again after JPEG optimization. A previous handle keeps the original
 *  stream even when the object number is reused. */
export class ImageInfo {
  constructor(
    private readonly doc: Document,
    /** Resource key (e.g. 'Im0') local to the page or Form resource
     *  dictionary. Multiple entries can name the same stream. */
    readonly Name: string,
    /** The live image XObject stream. */
    private readonly stream: PdfStream,
    /** The page this handle was enumerated from. Absent for an internally
     *  constructed handle -- the JBIG2-globals recursion in `Decode` builds
     *  one -- which is why the edit methods guard rather than assume. */
    private readonly page?: Page,
  ) {}

  /** The live image XObject dict. */
  get Dict(): PdfDict { return this.stream.dict; }

  /** The live image XObject stream. */
  get Stream(): PdfStream { return this.stream; }

  /** /Width (0 when absent/invalid). */
  get Width(): number { return numOf(this.doc, this.Dict, 'Width', 0); }

  /** /Height (0 when absent/invalid). */
  get Height(): number { return numOf(this.doc, this.Dict, 'Height', 0); }

  /** PDF /BitsPerComponent. Defaults to 1 for an image mask, otherwise 8.
   *  For JPEG 2000, {@link DecodeJpx} reports the actual source precision. */
  get Bits(): number {
    const im = this.doc.resolve(this.Dict.get('ImageMask'));
    return numOf(this.doc, this.Dict, 'BitsPerComponent', im === true ? 1 : 8);
  }

  /** PDF colour space name or the first name in a colour space array.
   *  Returns an empty string when omitted, as allowed for JPEG 2000. */
  get ColorSpace(): string {
    const cs = this.doc.resolve(this.Dict.get('ColorSpace'));
    if (isName(cs)) return cs.name;
    if (isArray(cs) && cs.length > 0) {
      const head = this.doc.resolve(cs[0]);
      if (isName(head)) return head.name;
    }
    return '';
  }

  /** Last filter in the chain, or undefined. For example, ASCII85
   *  wrapping a Flate image changes RawData but still reports FlateDecode. */
  get Filter(): string | undefined { return filterName(this.doc, this.Dict); }

  /** Live encoded stream bytes, including any filters preceding the
   *  image codec. A JPX stream can still be wrapped in Flate. JPEG
   *  passthrough can share this array with Decode() and Save().bytes.
   *  Copy with `new Uint8Array(image.RawData)` before modifying it. */
  get RawData(): Uint8Array { return this.stream.raw; }

  /** Decode the filter chain. DCTDecode passes encoded JPEG bytes through,
   *  including arithmetic, lossless, hierarchical, 12-bit DCT and
   *  Adobe CMYK or YCCK files. The byte count
   *  is the JPEG length, even for one-component grayscale and 4:4:4
   *  colour images. Rendering and partial redaction decode
   *  that data to 8-bit samples. After partial redaction, inspect the
   *  replacement on the reopened page. An 8-bit Flate RGB replacement
   *  decodes to three bytes per pixel, starting with the top row.
   *  Use `Save({ format: 'png' })` to include decoded /SMask alpha.
   *  CCITTFaxDecode and JBIG2Decode return byte-aligned rows, MSB first.
   *  CCITT supports Group 3 (1D or mixed) and Group 4. Each row uses
   *  Math.ceil(Columns / 8) bytes regardless of the page crop or
   *  rotation. A set bit means black by default.
   *  /BlackIs1 true inverts all returned bytes, including padding.
   *  /Rows defaults to Height. A zero or excessive count can make a
   *  mixed Group 3 trailer with tagged EOLs look like another row.
   *  Complement fax ink bits before using them as raw PDF samples.
   *  JBIG2 assembles the first embedded page from generic, text, halftone
   *  and refinement regions. It resolves /JBIG2Globals when present.
   *  Text regions contribute bitmap samples. Each row occupies
   *  Math.ceil(Width / 8) bytes. A set bit means white for default
   *  DeviceGray. Skip row padding. Use `Page.ToPixels` for the
   *  rendered result including masks, `/Decode` and page transforms.
   *  JPXDecode returns strict, interleaved 8-bit colour samples without
   *  opacity. Use {@link DecodeJpx} for the same samples with decoded
   *  dimensions, channel count, source precision and separate opacity. */
  Decode(): Uint8Array {
    return decodeImageStream(this.doc, this.stream);
  }

  /** Decode a JPEG 2000 image using its codestream dimensions. A complete
   *  decode combines all quality layers. The returned comps counts colour
   *  channels per pixel. No layer selection is available. The result
   *  keeps declared JP2 opacity separate from colour samples, regardless of
   *  PDF masks or `/SMaskInData`. Use {@link Save} for the composed image.
   *  Index colour at `(y * width + x) * comps` and opacity at `y * width + x`
   *  using the returned dimensions. Source bitDepth does not change the
   *  one-byte output stride per component.
   *
   *  With `{ recover: true }`, inspect `result.recovery` before using the
   *  samples. Recovery applies only to this call. Strict decoding rejects
   *  truncated packets. Other terminal filters raise `UnsupportedFeatureError`. */
  DecodeJpx(options: JpxDecodeOptions = {}): JpxImage {
    return decodeJpxStream(this.doc, this.stream, options);
  }

  /** Return encoded image bytes and their media type. Use {@link imageExtension}
   *  with the returned media type to choose a file extension.
   *
   *  By default an unmasked JPEG passes through unchanged. Other supported images
   *  become PNGs with transparency from a PDF mask or enabled JPX opacity.
   *  Request `{ format: 'jpeg' }` to composite transparency onto white.
   *  Quality applies only to newly encoded JPEGs. Use saveImagesFile to
   *  write distinct XObject images across all pages in Node.js.
   *  JPEG 2000 decoding stays strict even after a call to {@link DecodeJpx}
   *  with recovery enabled.
   *
   *  For unmasked one-bit DeviceGray scans such as JBIG2, request
   *  `{ format: 'png' }` explicitly. The default encoder can reject
   *  packed samples even when {@link Decode} succeeds (sd53).
   *
   *  Throws {@link UnsupportedFeatureError} for an unsupported format or
   *  an undecodable image. Resource limit errors propagate. */
  Save(opts: SaveImageOptions = {}): EncodedImage {
    const format = opts.format;
    if (format !== undefined && format !== 'png' && format !== 'jpeg') {
      throw new UnsupportedFeatureError(
        `unsupported image format ${JSON.stringify(format)}; supported: png, jpeg`);
    }
    // Black is the PDF initial fill, and it is what a stencil /ImageMask is
    // painted with when nobody has said otherwise.
    const enc = encodeImage(this.doc, this.stream, [0, 0, 0], opts);
    if (!enc) {
      throw new UnsupportedFeatureError(
        `image ${this.Name || '<unnamed>'} cannot be encoded: ` +
        `filter ${this.Filter ?? 'none'}, ${this.Bits} bits per component`);
    }
    return enc;
  }

  /** Swap this image's picture for `data` (JPEG, PNG, BMP or TIFF), keeping its
   *  placement on the page. The new image is stretched into the existing
   *  footprint whatever its proportions.
   *
   *  Scoped to the page this handle came from: an image shared with another page
   *  is copied as needed, so that page is unaffected. All uses on this page
   *  keep their transforms and layer membership. Use `GetImagePlacements`
   *  to edit one draw. Read `page.Images` again for the replacement handle. */
  Replace(data: Uint8Array, opts: ReplaceImageOptions = {}): void {
    replaceImage(this.doc, this.requirePage('Replace'), this.stream, data, opts);
  }

  /** Drop this image from the page this handle came from: every draw of it in
   *  the page's content (including inside Form XObjects) and its /XObject
   *  resource entries. A full save sweeps the image if nothing references it.
   *
   *  `{ sanitize: true }` additionally prunes every other now-unreferenced
   *  /Font, /XObject and /ExtGState name, as redaction does. */
  Remove(opts: RemoveImageOptions = {}): void {
    removeImage(this.doc, this.requirePage('Remove'), this.stream, opts);
  }

  /** The page this handle was enumerated from, or a clear throw. */
  private requirePage(what: string): Page {
    if (!this.page)
      throw new UnsupportedFeatureError(
        `ImageInfo.${what}: this handle is not bound to a page`);
    return this.page;
  }
}

/** Enumerate image XObjects reachable from a resource dict, descending into
 *  Form XObjects. Visit each /XObject dictionary once. Count resource
 *  entries independently of how often the content draws them. */
export function collectImages(
  doc: Document, resources: PdfDict | undefined, page?: Page,
): ImageInfo[] {
  const out: ImageInfo[] = [];
  const seen = new Set<PdfDict>();
  const walk = (res: PdfObject, depth: number) => {
    const r = doc.resolve(res);
    if (!isDict(r)) return;
    const xobj = doc.resolve(r.get('XObject'));
    if (!isDict(xobj) || seen.has(xobj)) return;
    seen.add(xobj);
    doc.loadLimits.enforce('maxNestingDepth', depth, 'Form XObject resources');
    for (const [key, val] of xobj) {
      const obj = doc.resolve(val);
      if (!isStream(obj)) continue;
      const sub = doc.resolve(obj.dict.get('Subtype'));
      const subName = isName(sub) ? sub.name : undefined;
      if (subName === 'Image') {
        out.push(new ImageInfo(doc, key, obj, page));
      } else if (subName === 'Form') {
        walk(obj.dict.get('Resources') ?? null, depth + 1);
      }
    }
  };
  walk(resources ?? null, 1);
  return out;
}
