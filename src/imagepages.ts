import type { OperationControlOptions } from './checkpoint.js';
import { runOperation, runOperationAsync, type OperationContext, type OperationSteps } from './operation.js';
/**
 * Expand an image file into PAGES — one per frame — behind
 * `doc.AddImagePages()`.
 *
 * Note the direction: `page.AddImage` draws an image INTO an existing page,
 * and this creates pages FROM one. A multi-frame TIFF is the case that needs
 * it (a scanned or faxed document arrives as one file of many pages), but a
 * single-frame JPEG, PNG or BMP goes through the same path and yields one
 * page, which is the ordinary image-to-PDF operation.
 *
 * **Invariant:** the expansion happens at ADD time, not at save. Java expands a
 * multi-frame TIFF when the document is written; this library's model is
 * parse-whole, mutate-live, serialize-on-save, and `Save()` is a pure function
 * of the live model. Creating pages during serialization would make the page
 * count depend on when you looked, and would put a decoder inside the writer.
 *
 * **Invariant:** a frame that will not decode costs ITS OWN page and nothing
 * else. A partly-corrupt fax should still yield the pages that survive, which
 * is why this reports `skipped` rather than throwing — the rule `svgdraw.ts`
 * sets for content it cannot render. It throws only when NO frame decoded,
 * where there is nothing to hand back and silence would look like success.
 *
 * **Invariant:** `frames` is a SELECTION, normalized ascending and deduped, as
 * every other page selection in this library is. A caller wanting a particular
 * order makes the calls in that order; a selection that silently reordered
 * pages would be a different feature wearing the same name.
 */

import type { Document } from './document.js';
import type { Page } from './page.js';
import { PageFormat } from './pageformat.js';
import { buildImageXObject, buildRasterXObject, drawBuiltImage, sniffImageFormat } from './imageembed.js';
import { imageGeometry } from './imagegeometry.js';
import { openTiffFrames } from './tiff.js';
import { openGifFrames } from './gif.js';
import { openWebpFrames } from './webp.js';
import type { LoadLimits } from './loadlimits.js';
import type { Matrix } from './text.js';
import { rethrowLimit, UnsupportedFeatureError } from './errors.js';

export interface AddImagePagesOptions extends OperationControlOptions {
  /** Which frames, 0-based. Default every frame. Normalized ascending and
   *  deduped. */
  frames?: number[];
  /** Pixels per inch on both axes (default 72), or 'metadata' to use each
   *  frame's horizontal and vertical density with a 72-DPI fallback per axis. */
  dpi?: number | 'metadata';
  /** Apply JPEG EXIF rotation and mirroring when placing the image. Default false. */
  honorExifOrientation?: boolean;
  /** Override format auto-detection. Default: sniff magic bytes. */
  format?: 'jpeg' | 'png' | 'bmp' | 'tiff' | 'gif' | 'webp';
  /** ImageMagick 7 executable with WebP support, used for WebP input only. */
  webpExecutable?: string;
}

export interface SkippedFrame {
  /** 0-based index in the source file. */
  frame: number;
  /** The decoder's own message. */
  reason: string;
}

export interface AddImagePagesResult {
  /** The pages appended, in frame order. */
  pages: Page[];
  /** Frames that could not be decoded, in frame order. Empty on a clean run. */
  skipped: SkippedFrame[];
}

/** Normalize a frame selection, or every frame when none is given. */
function resolveFrames(frames: number[] | undefined, total: number): number[] {
  if (frames === undefined) return Array.from({ length: total }, (_, i) => i);
  if (frames.length === 0)
    throw new TypeError('AddImagePages: the frame selection is empty; at least one frame is required');
  for (const f of frames) {
    if (!Number.isInteger(f)) throw new TypeError(`AddImagePages: frame ${f} must be an integer`);
    if (f < 0 || f >= total)
      throw new RangeError(`AddImagePages: frame ${f} out of range (0..${total - 1})`);
  }
  return [...new Set(frames)].sort((a, b) => a - b);
}

const dimOf = (dict: Map<string, unknown>, key: string): number => {
  const v = dict.get(key);
  return typeof v === 'number' && Number.isFinite(v) && v > 0 ? v : 0;
};

/** EXIF defines rows from the top. These matrices place the PDF image unit
 *  square in bottom-left page coordinates. w and h are its stored-axis sizes. */
function imagePageMatrix(w: number, h: number, orientation: number): Matrix {
  switch (orientation) {
    case 2: return [-w, 0, 0, h, w, 0];
    case 3: return [-w, 0, 0, -h, w, h];
    case 4: return [w, 0, 0, -h, 0, h];
    case 5: return [0, -w, -h, 0, h, w];
    case 6: return [0, -w, h, 0, 0, w];
    case 7: return [0, w, h, 0, 0, 0];
    case 8: return [0, w, -h, 0, h, 0];
    default: return [w, 0, 0, h, 0, 0];
  }
}

function sniffPageFormat(data: Uint8Array): NonNullable<AddImagePagesOptions['format']> {
  const header = Buffer.from(data.subarray(0, 12)).toString('latin1');
  if (header.startsWith('GIF87a') || header.startsWith('GIF89a')) return 'gif';
  if (header.startsWith('RIFF') && header.slice(8) === 'WEBP') return 'webp';
  return sniffImageFormat(data, 'AddImagePages: unrecognized image format (expected JPEG, PNG, BMP, TIFF, GIF or WebP)');
}

function openFrames(data: Uint8Array, format: NonNullable<AddImagePagesOptions['format']>, limits: LoadLimits, executable?: string) {
  if (format === 'gif' || format === 'webp') {
    const frames = format === 'gif' ? openGifFrames(data, limits) : openWebpFrames(data, executable, limits);
    return {
      count: frames.count,
      *build(frame: number) { return buildRasterXObject(yield* frames.decodeSteps(frame), limits); },
      geometry: () => undefined,
    };
  }
  if (format === 'tiff') {
    const frames = openTiffFrames(data);
    return {
      count: frames.count,
      *build(frame: number) { return buildRasterXObject(frames.decode(frame, limits), limits); },
      geometry: frames.geometry,
    };
  }
  return {
    count: 1,
    *build(frame: number) { return buildImageXObject(data, format, frame, limits); },
    geometry: () => imageGeometry(data, format),
  };
}

export function addImagePages(doc: Document, data: Uint8Array, opts: AddImagePagesOptions = {}): AddImagePagesResult {
  return runOperation('AddImagePages', opts, (context) => addImagePagesSteps(doc, data, opts, context));
}

export function addImagePagesAsync(doc: Document, data: Uint8Array, opts: AddImagePagesOptions = {}): Promise<AddImagePagesResult> {
  return runOperationAsync('AddImagePages', opts, (context) => addImagePagesSteps(doc, data, opts, context));
}

/** @internal Shared resumable algorithm; delegate within the parent context. */
export function* addImagePagesSteps(doc: Document, data: Uint8Array, opts: AddImagePagesOptions, context: OperationContext): OperationSteps<AddImagePagesResult> {
  const dpi = opts.dpi ?? 72;
  if (dpi !== 'metadata' && (!Number.isFinite(dpi) || dpi <= 0))
    throw new TypeError('AddImagePages: dpi must be a positive number or "metadata"');

  const format = opts.format ?? sniffPageFormat(data);
  const orient = opts.honorExifOrientation === true && format === 'jpeg';
  const source = openFrames(data, format, doc.loadLimits, opts.webpExecutable);
  const wanted = resolveFrames(opts.frames, source.count);

  const pages: Page[] = [];
  const skipped: SkippedFrame[] = [];

  let completedframes = 0;
  for (const frame of wanted) {
    operationUnit: {
    let built;
    try {
      built = yield* source.build(frame);
    } catch (e) { rethrowLimit(e);
      if (format === 'webp' && e instanceof UnsupportedFeatureError) throw e;
      skipped.push({ frame, reason: e instanceof Error ? e.message : String(e) });
      break operationUnit;
    }
    const px = dimOf(built.stream.dict, 'Width');
    const py = dimOf(built.stream.dict, 'Height');
    if (px === 0 || py === 0) {
      skipped.push({ frame, reason: 'image has no usable /Width or /Height' });
      break operationUnit;
    }
    const metadata = dpi === 'metadata' || orient ? source.geometry(frame) : undefined;
    const w = (px * 72) / (dpi === 'metadata' ? metadata?.dpiX ?? 72 : dpi);
    const h = (py * 72) / (dpi === 'metadata' ? metadata?.dpiY ?? 72 : dpi);
    const orientation = orient ? metadata?.orientation ?? 1 : 1;
    const pageFormat = orientation >= 5 ? PageFormat.custom(h, w) : PageFormat.custom(w, h);
    const { page } = doc.AddPage(pageFormat);
    drawBuiltImage(doc, page, built, imagePageMatrix(w, h, orientation));
    pages.push(page);

    }
    yield context.progress('frames', ++completedframes, wanted.length, undefined);
  }

  if (pages.length === 0) {
    const why = skipped.map((s) => `frame ${s.frame}: ${s.reason}`).join('; ');
    throw new Error(`AddImagePages: no frame could be decoded (${why})`);
  }
  return { pages, skipped };
}
