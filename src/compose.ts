// Page composition (Phase 5). C0: import a page (from this or another document)
// into a target document as a shareable Form XObject — the foundation the
// overlay/underlay, N-up, and stamping APIs build on. Append-only consumers.
import type { Document } from './document.js';
import type { Page } from './page.js';
import { stampWriter } from './contentstamps.js';
import { PdfDict, PdfObject, PdfRef, isStream, name } from './types.js';
import { cloneShallow, rewriteRefs } from './extractor.js';
import { mul, placementMatrix, containMatrix, IDENTITY, type Matrix } from './text.js';
import {
  ensureOwnResources, ensureOwnSubdict, freshKey, registerExtGState,
  appendContent, prependContent, transformContent, num,
} from './pagecontent.js';
import { enc } from './serialize.js';

/** Deep-copy the object graph reachable from `root` (resolved in `srcDoc`) into
 *  `target`, returning a copy of `root` whose refs point at the freshly
 *  allocated target objects. Cycle-safe; allocates one target object per
 *  distinct source object and never mutates the source. */
function importGraphInto(target: Document, srcDoc: Document, root: PdfObject): PdfObject {
  const seen = new Map<number, PdfRef>(); // source obj num -> target ref
  // (ibzo.6) The recursion runs through rewriteRefs, one level per reference
  // followed, so a chain of Form XObjects each naming the next is a stack as
  // deep as the chain. `seen` already makes a cycle a reuse; the source
  // document's policy bounds the depth.
  let depth = 0;
  const visit = (r: PdfRef): PdfRef => {
    const existing = seen.get(r.num);
    if (existing) return existing;
    const clone = cloneShallow(srcDoc.getObject(r.num));
    const newRef = target.allocObject(clone);
    seen.set(r.num, newRef);
    srcDoc.loadLimits.enforce('maxNestingDepth', ++depth, 'copied object graph');
    try {
      rewriteRefs(clone, visit); // recurse into the stored clone (mutates the copy)
    } finally {
      depth--;
    }
    return newRef;
  };
  const rootClone = cloneShallow(root);
  rewriteRefs(rootClone, visit);
  return rootClone;
}

/** Matrix mapping the source CropBox (with /Rotate applied) into an upright
 *  form-space box anchored at the origin. /BBox stays = CropBox; consumers
 *  transform the BBox by this matrix to position the placement.
 *
 *  @internal Exported for `comparesidebyside.ts`, which must move its marks by
 *  exactly the transform its pages were placed by — one owner for that rule. */
export function importMatrix(rotate: number, box: number[]): Matrix {
  const [x0, y0, x1, y1] = box;
  const w = x1 - x0, h = y1 - y0;
  const t: Matrix = [1, 0, 0, 1, -x0, -y0]; // CropBox origin -> (0,0)
  let rot: Matrix;
  // /Rotate is clockwise in the form's Y-up coordinates. A quarter turn
  // maps (x, y) to (y, w - x) at 90° and (h - y, x) at 270°.
  switch (rotate) {
    case 90:  rot = [0, -1, 1, 0, 0, w]; break;
    case 180: rot = [-1, 0, 0, -1, w, h]; break;
    case 270: rot = [0, 1, -1, 0, h, 0]; break;
    default:  rot = [1, 0, 0, 1, 0, 0];
  }
  return mul(t, rot); // t then rot
}

/** @internal Import `src` (a page from this or another Document) into `target`
 *  as a shareable Form XObject and return its new ref in `target`. The page's
 *  decoded content becomes the stream body, its resources are deep-copied,
 *  /BBox is the source CropBox, and /Matrix orients the content per /Rotate.
 *  A caller with a display-space plan can supply its own form matrix.
 *  The source document is left untouched. A pending embedded font can
 *  still have an empty dictionary until the source is saved (drj0).
 *  Copied groups can depend on the source catalog for visibility.
 *  Imported artwork can therefore reveal hidden draws (ll8g). */
export function importPageAsXObject(target: Document, src: Page, formMatrix?: Matrix): PdfRef {
  const srcDoc = src.Document;
  const body = src.Contents; // decoded, concatenated bytes
  const srcRes = src.Resources;
  const resources: PdfObject = srcRes
    ? importGraphInto(target, srcDoc, srcRes)
    : new Map<string, PdfObject>();
  const box = src.CropBox; // falls back to MediaBox
  const matrix = formMatrix ?? importMatrix(src.Rotate, box);
  const dict: PdfDict = new Map<string, PdfObject>([
    ['Type', name('XObject')],
    ['Subtype', name('Form')],
    ['FormType', 1],
    ['BBox', [box[0], box[1], box[2], box[3]]],
    ['Matrix', [...matrix]],
    ['Resources', resources],
  ]);
  return target.allocObject({ kind: 'stream', dict, raw: body });
}

/** @internal Import `src` into `target` and place it on `sheet`, uniformly
 *  scaled to fit and centered within `cell` ([x0, y0, x1, y1]), preserving aspect
 *  ratio. Each call registers a fresh Fm key and appends its own q/Q body, so
 *  many cells compose on one sheet. Used by N-up imposition. */
export function placeFitted(
  target: Document, sheet: Page, src: Page, cell: [number, number, number, number], formMatrix?: Matrix,
): void {
  const ref = importPageAsXObject(target, src, formMatrix);
  const xobj = target.resolve(ref);
  if (!isStream(xobj)) return; // unreachable: import always returns a stream
  const bbox = xobj.dict.get('BBox') as number[];
  const m = xobj.dict.get('Matrix') as Matrix;
  const place = containMatrix(bbox, m, cell);
  if (place === undefined) return; // degenerate source: nothing to draw

  const res = ensureOwnResources(target, sheet);
  const xobjs = ensureOwnSubdict(target, res, 'XObject');
  const key = freshKey(xobjs, 'Fm');
  xobjs.set(key, ref);
  appendContent(target, sheet, enc(`q\n${place.map(num).join(' ')} cm\n/${key} Do\nQ`));
}

export interface StampWithOptions {
  /** Nonempty string or safe integer for `Page.GetContentStamps`.
   *  Reuse an ID to move, hide, show or remove matching placements together. */
  stampId?: string | number;
  /** 'overlay' draws on top of existing content, 'underlay' behind it. Default 'overlay'. */
  mode?: 'overlay' | 'underlay';
  /** Target corners [x0, y0, x1, y1]. The rotated source fills both axes independently. Defaults to the target CropBox. */
  rect?: [number, number, number, number];
  /** Constant opacity 0..1 (reuses /ExtGState). Default 1 (opaque). */
  opacity?: number;
  /** Extra clockwise degrees after the source page's /Rotate and before
   *  fitting to the target rectangle. Default 0. */
  rotate?: 0 | 90 | 180 | 270;
}

/** Clockwise rotation matrix about the origin (PDF /Rotate convention). */
function rotateMatrix(deg: number): Matrix {
  switch (deg) {
    case 90:  return [0, -1, 1, 0, 0, 0];
    case 180: return [-1, 0, 0, -1, 0, 0];
    case 270: return [0, 1, -1, 0, 0, 0];
    default:  return [...IDENTITY];
  }
}

/** Validate `rect`/`rotate` placement options (shared by StampWith and Overlay). */
function validatePlacement(rect: number[] | undefined, rotate: number): void {
  if (rect !== undefined &&
      (!Array.isArray(rect) || rect.length !== 4 || !rect.every((n) => Number.isFinite(n))))
    throw new TypeError('rect must be [x0, y0, x1, y1] (4 finite numbers)');
  if (rotate !== 0 && rotate !== 90 && rotate !== 180 && rotate !== 270)
    throw new TypeError('rotate must be 0, 90, 180, or 270');
}

interface Placement {
  ref: PdfRef;
  rect?: [number, number, number, number];
  opacity?: number;
  rotate: number;     // already defaulted/validated
}

/** Place an already-imported Form-XObject `ref` onto `page`: register it under
 *  the page's COW /Resources/XObject (fresh Fm key) and splice a positioned
 *  `q [gs] <cm> /Fm Do Q` body, fitting the XObject /BBox onto `rect` (default
 *  the page's CropBox) through any extra rotation. Reusable across many pages
 *  for the same shared `ref`. */
function placeXObject(doc: Document, page: Page, p: Placement, put: typeof appendContent): void {
  const xobj = doc.resolve(p.ref);
  if (!isStream(xobj)) return; // unreachable: import always returns a stream
  const bbox = (xobj.dict.get('BBox') as number[]);
  const m = (xobj.dict.get('Matrix') as Matrix);

  // Map the (extra-rotated) XObject BBox onto the target box. The `Do` applies
  // the XObject's own /Matrix, so the emitted cm is rotate · placement.
  const r = rotateMatrix(p.rotate);
  const place = placementMatrix(bbox, mul(m, r), p.rect ?? page.CropBox);
  if (place === undefined) return; // degenerate (zero-area) source: nothing to draw
  const cm = mul(r, place);

  const res = ensureOwnResources(doc, page);
  const xobjs = ensureOwnSubdict(doc, res, 'XObject');
  const key = freshKey(xobjs, 'Fm');
  xobjs.set(key, p.ref);

  const gsKey = p.opacity !== undefined && p.opacity < 1
    ? registerExtGState(doc, page, p.opacity) : undefined;
  let s = 'q\n';
  if (gsKey) s += `/${gsKey} gs\n`;
  s += `${cm.map(num).join(' ')} cm\n/${key} Do\nQ`;
  const body = enc(s);
  put(doc, page, body);
}

/** Place `src` (a page from this or another Document) onto `page` as a shared
 *  Form XObject, fitted to `opts.rect` (default the page's CropBox) and drawn as
 *  an overlay (default) or underlay. The source document is left untouched. */
export function stampWith(
  doc: Document, page: Page, src: Page, opts: StampWithOptions = {},
): void {
  const rotate = opts.rotate ?? 0;
  validatePlacement(opts.rect, rotate);
  const put = stampWriter(opts.stampId, 'page', opts.mode === 'underlay', opts.rect ?? page.CropBox);
  const ref = importPageAsXObject(doc, src);
  placeXObject(doc, page, { ref, rect: opts.rect, opacity: opts.opacity, rotate }, put);
}

export interface OverlayOptions {
  /** One-based targets, defaulting to every page. Each occurrence
   *  draws once, including repeated numbers. */
  pages?: number[];
  /** Draw behind existing content instead of on top. Default false (overlay). */
  underlay?: boolean;
  /** Target corners [x0, y0, x1, y1]. The rotated source fills both axes independently. Defaults to each target CropBox. */
  rect?: [number, number, number, number];
  /** Constant opacity 0..1 (reuses /ExtGState). Default 1 (opaque). */
  opacity?: number;
  /** Extra clockwise degrees after the source page's /Rotate and before
   *  fitting to each target rectangle. Default 0. */
  rotate?: 0 | 90 | 180 | 270;
}

/** Stamp a single source page onto many target pages of `doc`. The source (a
 *  `Page`, or a `Document` whose first page is used) is imported **once** and the
 *  one shared Form XObject is placed on each selected page. Convenience over
 *  `StampWith` for letterheads / watermarks / backgrounds; a cross-document
 *  source is left untouched. */
export function overlay(
  doc: Document, src: Page | DocumentLike, opts: OverlayOptions = {},
): void {
  const rotate = opts.rotate ?? 0;
  validatePlacement(opts.rect, rotate);

  const srcPage = 'Pages' in src ? src.Pages[0] : src;
  if (srcPage === undefined) throw new TypeError('Overlay: source document has no pages');

  const targets = doc.Pages;
  const selected = opts.pages ?? targets.map((p) => p.Number);
  for (const n of selected) {
    if (!Number.isInteger(n) || n < 1 || n > targets.length)
      throw new RangeError(`Overlay: page ${n} out of range (1..${targets.length})`);
  }

  const ref = importPageAsXObject(doc, srcPage); // import once, share across pages
  const put = opts.underlay === true ? prependContent : appendContent;
  for (const n of selected) {
    placeXObject(doc, targets[n - 1], {
      ref, rect: opts.rect, opacity: opts.opacity, rotate,
    }, put);
  }
}

/** A resolved N-up cell frame. Supply either property through NUpOptions.drawBorder. */
export interface NUpBorder {
  /** Positive finite stroke width in points. */
  width: number;
  /** RGB values in the range 0 to 1. */
  color: [number, number, number];
}

export interface NUpOptions {
  /** Dense [width, height] pair in points. Each cell defaults to the first page's
   *  unrotated CropBox size. Margins and gutters add to the default sheet size.
   *  For an explicit sheet size, leave positive space for each cell. */
  pageSize?: [number, number];
  /** Outer margin in points around the whole grid. Default 0. */
  margin?: number;
  /** Spacing in points between cells. Default 0. */
  gutter?: number;
  /** Cell fill order across a sheet. Default 'row' (left-to-right, top-to-bottom). */
  order?: 'row' | 'column';
  /** Stroke the boundary of each occupied grid cell over the fitted page.
   *  Omit or pass false for no frames. True or {} gives a black 0.5 pt rule.
   *  Override width, color or both. Use a dense RGB triple. Widths round
   *  to six decimal places, so a very small positive width can become a
   *  hairline. Unused cells on the last sheet stay blank. */
  drawBorder?: boolean | Partial<NUpBorder>;
}

/** Resolve the frame before allocating sheets. A sparse color can pass
 *  the every check and fail later in PageGraphics.setStrokeColor (ncmq). */
export function resolveNUpBorder(v: NUpOptions['drawBorder']): NUpBorder | undefined {
  if (v === undefined || v === false) return undefined;
  if (v === true) return { width: 0.5, color: [0, 0, 0] };
  if (typeof v !== 'object' || v === null || Array.isArray(v))
    throw new TypeError('NUp: drawBorder must be a boolean or a { width, color } object');
  const width = v.width ?? 0.5;
  if (typeof width !== 'number' || !Number.isFinite(width) || width <= 0)
    throw new TypeError('NUp: drawBorder width must be a positive finite number');
  const color = v.color ?? [0, 0, 0];
  if (!Array.isArray(color) || color.length !== 3 ||
      !color.every((c) => typeof c === 'number' && Number.isFinite(c) && c >= 0 && c <= 1))
    throw new TypeError('NUp: drawBorder color must be [r, g, b] with each component in 0..1');
  return { width, color: [color[0], color[1], color[2]] };
}

/** Minimal shape of `Document` used to discriminate a Page from a Document arg
 *  without a runtime import (avoids a compose↔document cycle). */
interface DocumentLike { Pages: Page[]; }

export interface ResizeOptions {
  /** Map the old CropBox onto the new box, scaling content independently on
   *  each axis. Defaults to false. Annotation coordinates stay fixed. */
  scaleContent?: boolean;
}

function checkRect(box: number[]): void {
  if (!Array.isArray(box) || box.length !== 4 || !box.every((n) => Number.isFinite(n)))
    throw new TypeError('box must be [x0, y0, x1, y1] (4 finite numbers)');
}

/** Set `page` MediaBox and CropBox to `box`. With `scaleContent`, wrap existing
 *  content in a `cm` mapping the old CropBox onto `box` (anisotropic) so it fills
 *  the new box; otherwise content keeps its coordinates. Bleed/Trim/Art are left
 *  untouched (callers manage them). Throws TypeError for a malformed box. */
export function resizePage(doc: Document, page: Page, box: number[], opts: ResizeOptions = {}): void {
  checkRect(box);
  const [ox0, oy0, ox1, oy1] = page.CropBox; // snapshot before mutating boxes
  page.MediaBox = box;
  page.CropBox = box;
  if (opts.scaleContent) {
    const ow = ox1 - ox0, oh = oy1 - oy0;
    const [nx0, ny0, nx1, ny1] = box;
    if (ow !== 0 && oh !== 0) {
      const sx = (nx1 - nx0) / ow, sy = (ny1 - ny0) / oh;
      transformContent(doc, page, [sx, 0, 0, sy, nx0 - sx * ox0, ny0 - sy * oy0]);
    }
  }
}

/** Uniformly scale `page` by `factor > 0`: multiply every present boundary box
 *  and wrap content in `factor 0 0 factor 0 0 cm`. Absent optional boxes
 *  (Bleed/Trim/Art) are not materialized. Throws RangeError for a non-finite or
 *  non-positive factor. */
export function scalePage(doc: Document, page: Page, factor: number): void {
  if (!Number.isFinite(factor) || factor <= 0)
    throw new RangeError('Scale: factor must be a finite number > 0');
  const sb = (b: number[]): number[] => b.map((v) => v * factor);
  // Snapshot every box BEFORE mutating, so CropBox's MediaBox fallback can't
  // read an already-scaled MediaBox (which would double-scale it).
  const media = page.MediaBox, crop = page.CropBox;
  const bleed = page.Dict.has('BleedBox') ? page.BleedBox : undefined;
  const trim = page.Dict.has('TrimBox') ? page.TrimBox : undefined;
  const art = page.Dict.has('ArtBox') ? page.ArtBox : undefined;
  page.MediaBox = sb(media);
  page.CropBox = sb(crop);
  if (bleed) page.BleedBox = sb(bleed);
  if (trim) page.TrimBox = sb(trim);
  if (art) page.ArtBox = sb(art);
  transformContent(doc, page, [factor, 0, 0, factor, 0, 0]);
}
