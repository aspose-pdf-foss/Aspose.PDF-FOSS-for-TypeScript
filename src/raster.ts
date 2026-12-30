import type { Document } from './document.js';
import { runOperation, runOperationAsync, type OperationContext, type OperationSteps } from './operation.js';
import type { OperationControlOptions } from './checkpoint.js';
import type { LoadLimits } from './loadlimits.js';
import { Page } from './page.js';
import { enc } from './serialize.js';
import { name } from './types.js';
import { Matrix, mul, apply, translate, invert, type Rect } from './text.js';
import { PdfDict, PdfStream, PdfObject, isStream, isDict, isArray, isName } from './types.js';
import { Rgb, ColorConverter, resolveColorSpace } from './colorspace.js';
import { parseFunction } from './pdffunction.js';
import { normalizeFont, matchStd14 } from './metrics.js';
import { getStd14Sfnt } from './std14fonts.js';
import {
  interpret, baseMatrix, arrNums, RenderSink, Path, StrokeStyle, TextRunInfo,
  OffscreenUse, MAX_OFFSCREEN_DEPTH, MAX_TILE_BLITS, fillsText, strokesText,
} from './pagerender.js';
import { ImageInfo } from './image.js';
import {
  ImageRgba, decodeImageRgba, NO_RASTER_DECODER, resolveNum, localDeviceGray, isIndexedCs,
} from './imagergba.js';

// Re-exported so `redact.ts` and the tests keep the import path they have had
// since before the move -- the shape `redact.ts` already uses for resprune.ts.
export { decodeImageRgba, type ImageRgba } from './imagergba.js';
import { UnsupportedFeatureError, rethrowLimit } from './errors.js';
import { encodeJpeg } from './jpegencode.js';
import { checkTiffFrame, encodeTiff, type TiffEncodeOptions, type TiffFrame } from './tiffencode.js';
import { bradleySamples, checkedBradley, checkBradleySize, type BradleyOptions } from './bradley.js';
import { quantize } from './quantize.js';
import { bmpFileSize, encodeBmp } from './bmpencode.js';
import { encodeGif } from './gifencode.js';
import { encodeWebp, requireWebpExecutable } from './webp.js';
import { resolvePages } from './pagerange.js';
import { SfntFont } from './sfnt.js';
import { CffFont } from './cff.js';
import { gidForProgram, gidForCid, loadEmbeddedProgram, sfntCff } from './glyphprogram.js';
import { peekCmap } from './fontsource.js';
import { resolveByName, resolveSubstitute, wantedCodepoints, type SubstRequest } from './fontsubst.js';
import { ruleMatches, std14Substitute } from './fontsubstrules.js';
import { readFontNames } from './fontnames.js';
import { inflateStream } from './flate.js';
import { decodeJpeg, JpegImage } from './jpeg.js';
import { encodePng } from './pngencode.js';
import { BlendMode, blendPixel } from './blend.js';
import { Poly, flattenPath, ctmScale, strokeOutlinePolys, strokePolysOutline } from './strokegeom.js';
import { MeshLayout, readMeshVertices, readMeshPatches } from './colormesh.js';
import { luma } from './colorrule.js';
import { TriVertex, Triangle, freeFormTriangles, latticeTriangles, eachTrianglePixel } from './meshtri.js';
import { completePatches, patchTriangles } from './meshpatch.js';
import { glyphPolys } from './glyphoutline.js';
import {
  glyphDisplacement, glyphNameResolver, glyphOrigin, resolveSimpleEncoding, fontStyleOf, type Glyph,
} from './font.js';
import { Type1Font } from './type1.js';

/** Formats accepted by page.ToImage. ImageFormat and the runtime guard
 *  share this list. WebP also needs a caller-supplied ImageMagick executable. */
export const IMAGE_FORMATS = ['png', 'jpeg', 'tiff', 'bmp', 'gif', 'webp'] as const;

/** What `ImageOptions.format` accepts. Deliberately a CLOSED union rather than a
 *  wide `string`: a caller cannot name an encoding that does not exist yet, and
 *  widening a union is not a breaking change. */
export type ImageFormat = (typeof IMAGE_FORMATS)[number];

export const IMAGE_MODES = ['rgb', 'gray', 'bilevel', 'indexed4', 'indexed8'] as const;

/** What `ImageOptions.mode` accepts — a CLOSED union for `ImageFormat`'s
 *  reason, and validated at runtime for its reason too: this ships as
 *  JavaScript, where an unrecognised mode silently returning RGB is a file that
 *  is not what was asked for. */
export type ImageMode = (typeof IMAGE_MODES)[number];

type Rgba = readonly [number, number, number, number];

/** Page backdrop. RGB and straight RGBA components are in the range 0..1. */
export type RasterBackground = 'white' | 'transparent' | readonly [number, number, number] | Rgba;

const WHITE: Rgba = [1, 1, 1, 1];
const TRANSPARENT: Rgba = [0, 0, 0, 0];

function resolveBackground(background: RasterBackground = 'white'): Rgba {
  if (background === 'white') return WHITE;
  if (background === 'transparent') return TRANSPARENT;
  if (!Array.isArray(background) || (background.length !== 3 && background.length !== 4))
    throw new TypeError('background must be white, transparent, or an RGB or RGBA tuple');
  const rgba: Rgba = [background[0], background[1], background[2], background.length === 3 ? 1 : background[3]];
  for (const channel of rgba) {
    if (typeof channel !== 'number') throw new TypeError('background components must be numbers');
    if (!Number.isFinite(channel) || channel < 0 || channel > 1)
      throw new RangeError('background components must be finite and in 0..1');
  }
  return rgba;
}

/** Page geometry, paint and operation controls shared by raw and encoded output. */
export interface PixelOptions extends OperationControlOptions {
  /** Trusted synchronous renderer for this operation. Receives the entire
   *  unencrypted PDF, including unsaved edits. Explicit dimensions must be
   *  positive safe integers and still count against `maxCanvasPixels`.
   *  Defaults to built-in rendering. */
  backend?: RasterBackend;
  /** Multiplier on the 72-DPI point size. Default 1. Ignored if width/height set. */
  scale?: number;
  /** Target pixel width. Height preserves aspect ratio unless also supplied. */
  width?: number;
  /** Target pixel height. Width preserves aspect ratio unless also supplied. */
  height?: number;
  /** Which page box defines the viewport. Default 'crop'. */
  box?: 'crop' | 'media';
  /** Initial page color. Default opaque white. A non-isolated group can
   *  blend with this color wherever earlier page content leaves it visible. */
  background?: RasterBackground;
  /** Paint visible annotations and widgets over the page. Default true.
   *  False omits this pass. Already flattened artwork stays visible. */
  annotations?: boolean;
}

/** Caller-owned 8-bit straight-alpha RGBA samples, top row first. */
export interface RasterPixels {
  width: number;
  height: number;
  /** Bytes per row, exactly four times width. */
  stride: number;
  data: Uint8Array;
}

/** One displayed page. Pixel dimensions include rotation and rounding. */
export interface RasterRequest {
  /** Private unencrypted snapshot of the entire current document, including
   *  unsaved edits. Each callback in a batch receives its own byte copy. */
  readonly pdf: Uint8Array;
  /** One-based position in the snapshot, even for a subset of pages. */
  readonly pageNumber: number;
  readonly width: number;
  readonly height: number;
  /** Horizontal and vertical pixels per physical inch before pixel rounding. */
  readonly dpiX: number;
  readonly dpiY: number;
  readonly box: 'crop' | 'media';
  /** Paint against this straight RGBA backdrop, components 0..1. */
  readonly background: Rgba;
  readonly annotations: boolean;
}

/** Return the finished image synchronously, with the exact requested dimensions.
 *  Set `stride` to four times width. For an opaque backdrop every pixel
 *  must have alpha 255. The caller copies the returned samples. Exceptions
 *  propagate even during asynchronous exports. */
export type RasterBackend = (request: RasterRequest) => RasterPixels;

/** An opaque rendered page, ready for indexed TIFF conversion. */
export interface TiffPaletteRequest {
  /** One-based source page number. */
  readonly pageNumber: number;
  readonly width: number;
  readonly height: number;
  /** Private, tightly packed 8-bit RGB triples, top row first. */
  readonly rgb: Uint8Array;
  readonly maxColors: 16 | 256;
}

/** Preserve the requested pixel dimensions. Supply one unpacked index per pixel. */
export interface TiffPaletteResult {
  width: number;
  height: number;
  /** One to maxColors RGB triples, in index order. */
  palette: Uint8Array;
  /** Top-down rows of zero-based indices into the supplied palette. */
  indices: Uint8Array;
}

/** Synchronous even for async exports. The renderer copies both returned arrays. */
export type TiffPaletteMapper = (request: TiffPaletteRequest) => TiffPaletteResult;

export interface ImageOptions extends PixelOptions {
  /** Output encoding, default 'png'. Unknown formats raise UnsupportedFeatureError.
   *  Only RGB PNG, TIFF and WebP support a backdrop with alpha below one. */
  format?: ImageFormat;
  /** ImageMagick 7 executable with WebP support. Required for lossless WebP output. */
  webpExecutable?: string;
  /** JPEG quality on the IJG scale, 1..100. Default 75. Other encoders
   *  ignore this setting, including GIF palette reduction. */
  quality?: number;
  /** TIFF compression. Use 'deflate' (default), 'none', 'lzw' or 'packbits'
   *  in any colour mode. Select `mode: 'bilevel'` explicitly for 'g3'
   *  (one-dimensional T.4) or 'g4' (T.6). When exporting a page or
   *  document in RGB or gray, rendering can precede the fax mode error. */
  compression?: NonNullable<TiffEncodeOptions['compression']>;
  /** Replace the default per-page quantizer for indexed TIFF output. */
  paletteMapper?: TiffPaletteMapper;
  /** Encoded output colour mode. Default 'rgb'. ToPixels always returns
   *  RGBA samples. Changing this option leaves the PDF content unchanged.
   *
   *  'gray' is Rec. 601 luminance — `colorrule.ts`'s `luma`, the one owner of
   *  that rule, computed off the FLOAT canvas rather than its 8-bit reduction.
   *  'bilevel' compares luminance with `threshold` by default. At the
   *  global threshold a tie produces white. PNG and TIFF
   *  support error diffusion with `dither`. TIFF also supports `bradley`
   *  for local thresholds.
   *  'indexed4' and 'indexed8' require opaque TIFF output. Each page
   *  uses up to 16 or 256 colors respectively.
   *
   *  PNG and TIFF store gray and bilevel pixels natively. JPEG supports gray
   *  and rejects bilevel. GIF uses a palette for gray and bilevel output.
   *  BMP and WebP expand both modes to equal RGB channels. */
  mode?: ImageMode;
  /** Gray value below which a pixel goes black under `mode: 'bilevel'`.
   *  With dithering, the comparison uses the error-adjusted luminance.
   *  Integer 0..255, default 128.
   *
   *  Validated in every mode. Only bilevel output uses the threshold. */
  threshold?: number;
  /** Local thresholds for opaque bilevel TIFF. Pass {} for a 15 percent
   *  reduction from the local mean. Omit `threshold` and leave `dither` off. */
  bradley?: BradleyOptions;
  /** Deterministic Floyd–Steinberg error diffusion for bilevel PNG and TIFF.
   *  Default 'none'. Incompatible with `bradley` when enabled. */
  dither?: 'none' | 'floyd-steinberg';
}


// ---------- Canvas (straight-alpha RGBA, 0..1) ----------

/** 0..1 float to an 8-bit sample, clamped. */
const to8 = (v: number): number => Math.round((v < 0 ? 0 : v > 1 ? 1 : v) * 255);

class Canvas {
  readonly data: Float32Array;
  /** Device-space origin of this canvas. Non-zero for offscreen buffers, which
   *  are allocated over the active clip bbox rather than the whole page. All
   *  drawing addresses this canvas in absolute device coordinates; the origin is
   *  subtracted here, so an offscreen is a window onto the same coordinate
   *  system rather than a separate one. */
  originX = 0;
  originY = 0;

  /** Group-only accumulated alpha. Allocated only for a non-isolated group's
   *  buffer, which is seeded with the backdrop: the alpha channel then holds
   *  the composite αn, and §11.4.6 backdrop removal needs the group's own αgn.
   *  It cannot be derived — αn = αgn + α0(1−αgn) inverts to
   *  (αn − α0)/(1 − α0), which is 0/0 wherever the backdrop is opaque, i.e.
   *  almost everywhere on a page rendered over white. */
  groupAlpha?: Float32Array;

  /** Geometric coverage (shape f_j, §11.4.8), before constant alpha (ca). Present
   *  only on a knockout element buffer, where the merge weight is the element's
   *  shape — not shape×ca — so a semi-transparent element still fully knocks out
   *  the elements beneath it within its footprint. */
  shape?: Float32Array;

  /** Frozen initial backdrop B0 of a knockout group (RGBA, straight alpha).
   *  Present only on a knockout group's accumulator: transparent when isolated,
   *  the page seed when non-isolated. Each element sub-buffer is seeded from it. */
  knockoutBackdrop?: Float32Array;

  /** This canvas's device-space window: [x0,x1) × [y0,y1). */
  bounds(): { x0: number; y0: number; x1: number; y1: number } {
    return { x0: this.originX, y0: this.originY, x1: this.originX + this.w, y1: this.originY + this.h };
  }
  readonly opaque: boolean;
  constructor(readonly w: number, readonly h: number, background: Rgba = TRANSPARENT) {
    this.opaque = background[3] === 1;
    this.data = new Float32Array(w * h * 4);
    if (background === WHITE) this.data.fill(1);
    else if (background !== TRANSPARENT) {
      const [r, g, b, a] = background;
      for (let i = 0; i < this.data.length; i += 4) {
        this.data[i] = r;
        this.data[i + 1] = g;
        this.data[i + 2] = b;
        this.data[i + 3] = a;
      }
    }
  }

  /** Source-over composite `color` at coverage `cov` (0..1) onto pixel (x,y),
   *  through blend function `mode` (PDF 32000-1 §11.3.5). */
  blend(x: number, y: number, color: Rgb, cov: number, mode: BlendMode = 'Normal', shapeCov = cov): void {
    if (cov <= 0) return;
    const lx = x - this.originX, ly = y - this.originY;
    if (lx < 0 || ly < 0 || lx >= this.w || ly >= this.h) return;
    const i = (ly * this.w + lx) * 4;
    const d = this.data;
    const sa = cov > 1 ? 1 : cov;
    if (this.groupAlpha !== undefined) {
      const gi = ly * this.w + lx;
      this.groupAlpha[gi] = sa + this.groupAlpha[gi] * (1 - sa);
    }
    if (this.shape !== undefined) {
      const gi = ly * this.w + lx;
      const s = shapeCov > 1 ? 1 : shapeCov < 0 ? 0 : shapeCov;
      this.shape[gi] = s + this.shape[gi] * (1 - s);
    }
    const dr = d[i], dg = d[i + 1], db = d[i + 2], da = d[i + 3];
    const inv = 1 - sa;
    const oa = sa + da * inv;
    if (oa <= 0) return;
    let sr = color[0] / 255, sg = color[1] / 255, sb = color[2] / 255;
    if (mode !== 'Normal' && da > 0) {
      // Blend against the backdrop, weighted by backdrop alpha (§11.3.6): where
      // the backdrop is transparent the source shows through unblended.
      const [br, bg, bb] = blendPixel(mode, [dr, dg, db], [sr, sg, sb]);
      sr = sr * (1 - da) + br * da;
      sg = sg * (1 - da) + bg * da;
      sb = sb * (1 - da) + bb * da;
    }
    d[i]     = (sr * sa + dr * da * inv) / oa;
    d[i + 1] = (sg * sa + dg * da * inv) / oa;
    d[i + 2] = (sb * sa + db * da * inv) / oa;
    d[i + 3] = oa;
  }

  /** Interleaved 8-bit RGB, alpha DISCARDED rather than composited — which is
   *  right only because the caller has already established the canvas is
   *  opaque (it was seeded with an opaque backdrop and every draw
   *  composited over it). Shared by the PNG and JPEG encoders so the two
   *  cannot disagree about the conversion. */
  toRgb(): Uint8Array {
    const { w, h, data } = this;
    const rgb = new Uint8Array(w * h * 3);
    for (let p = 0; p < w * h; p++) {
      rgb[p * 3]     = to8(data[p * 4]);
      rgb[p * 3 + 1] = to8(data[p * 4 + 1]);
      rgb[p * 3 + 2] = to8(data[p * 4 + 2]);
    }
    return rgb;
  }

  /** Interleaved 8-bit RGBA, straight alpha. */
  toRgba(): Uint8Array {
    const { w, h, data } = this;
    const rgba = new Uint8Array(w * h * 4);
    for (let p = 0; p < w * h * 4; p++) rgba[p] = to8(data[p]);
    return rgba;
  }

  /** One 8-bit sample per pixel, Rec. 601 luminance.
   *
   *  **Reduced from the FLOAT canvas, not from `toRgb()`'s 8-bit output**: this
   *  is the accurate answer, and rounding twice would put it a level off for no
   *  benefit. The weights come from `colorrule.ts`'s `luma`, which is the one
   *  owner of that rule — `ConvertColors` and the JPEG coefficient-domain
   *  greying already read it, and a second copy here is how a rendered page and
   *  a converted document would come to disagree about one colour. */
  toGray(): Uint8Array {
    const { w, h, data } = this;
    const g = new Uint8Array(w * h);
    for (let p = 0; p < w * h; p++) {
      g[p] = to8(luma(data[p * 4], data[p * 4 + 1], data[p * 4 + 2]));
    }
    return g;
  }

  /**
   * One bit per pixel, MSB-first with rows padded to a byte.
   *
   * `onesAreBlack` is the polarity, and it is stated by the caller rather than
   * assumed because the two consumers disagree: a bilevel TIFF here declares
   * PhotometricInterpretation 0 (WhiteIsZero) and carries 1 = black, which is
   * what `decodeCcitt` returns and `encodeG4` expects, while PNG colour type 0
   * means 0 = black. Identical packing, inverted meaning — two packers is how
   * one of them comes out a perfect negative, which reads as a deliberate
   * effect rather than as a fault.
   */
  toBilevel(threshold: number, onesAreBlack: boolean, dither: ImageOptions['dither']): Uint8Array {
    const { w, h } = this;
    const gray = this.toGray();
    let cutoff = threshold;
    if (dither === 'floyd-steinberg') {
      diffuseGray(gray, w, h, threshold);
      // Dithering already quantized each sample to 0 or 255.
      cutoff = DEFAULT_THRESHOLD;
    }
    const stride = (w + 7) >> 3;
    const out = new Uint8Array(stride * h);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const black = gray[y * w + x] < cutoff;
        if (black === onesAreBlack) out[y * stride + (x >> 3)] |= 0x80 >> (x & 7);
      }
    }
    return out;
  }

  toPng(): Uint8Array {
    return this.opaque
      ? encodePng(this.w, this.h, this.toRgb(), 'rgb')
      : encodePng(this.w, this.h, this.toRgba(), 'rgba');
  }
}

/** Quantize in place from top left, distributing the error to the right
 *  and then to the lower-left, lower and lower-right neighbors. */
function diffuseGray(gray: Uint8Array, width: number, height: number, threshold: number): void {
  // The extra column at either edge receives error that falls off the image.
  let current = new Float64Array(width + 2);
  let next = new Float64Array(width + 2);
  for (let y = 0; y < height; y++) {
    const row = y * width;
    for (let x = 0; x < width; x++) {
      const sample = gray[row + x] + current[x + 1];
      const quantized = sample < threshold ? 0 : 255;
      gray[row + x] = quantized;
      const sixteenth = (sample - quantized) / 16;
      current[x + 2] += 7 * sixteenth;
      next[x] += 3 * sixteenth;
      next[x + 1] += 5 * sixteenth;
      next[x + 2] += sixteenth;
    }
    const previous = current;
    current = next;
    next = previous;
    next.fill(0);
  }
}

// ---------- Signed-area coverage accumulator (font-rs / AGG style) ----------

/** Accumulates signed trapezoidal area per cell; a horizontal prefix sum per row
 *  yields fractional coverage. Cells are the shape's local device bbox; indices
 *  are clamped so geometry running past the box degrades without corrupting. */
class Accumulator {
  private a: Float64Array;
  private stride: number;      // w + 2 (one carry cell + one guard)
  constructor(readonly w: number, readonly h: number) {
    this.stride = w + 2;
    this.a = new Float64Array(this.stride * h);
  }

  private add(row: number, col: number, v: number): void {
    const c = col < 0 ? 0 : col > this.w + 1 ? this.w + 1 : col;
    this.a[row + c] += v;
  }

  /** Accumulate one edge (device/local coords, y downward). */
  line(x0: number, y0: number, x1: number, y1: number): void {
    if (y0 === y1) return;
    let dir = 1;
    if (y0 > y1) { const tx = x0; x0 = x1; x1 = tx; const ty = y0; y0 = y1; y1 = ty; dir = -1; }
    const dxdy = (x1 - x0) / (y1 - y0);
    let x = x0;
    let p0y = y0;
    if (p0y < 0) { x -= p0y * dxdy; p0y = 0; }
    const yTop = Math.floor(p0y);
    const yBot = Math.min(this.h, Math.ceil(y1));
    for (let y = yTop; y < yBot; y++) {
      const row = y * this.stride;
      const dy = Math.min(y + 1, y1) - Math.max(y, p0y);
      if (dy <= 0) { continue; }
      const xnext = x + dxdy * dy;
      const d = dy * dir;
      const xa = x, xb = xnext;
      const lo = xa < xb ? xa : xb;
      const hi = xa < xb ? xb : xa;
      const loFloor = Math.floor(lo);
      const x0i = loFloor;
      const x1i = Math.ceil(hi);
      if (x1i <= x0i + 1) {
        // spans a single pixel column
        const xmf = 0.5 * (xa + xb) - loFloor;
        this.add(row, x0i, d - d * xmf);
        this.add(row, x0i + 1, d * xmf);
      } else {
        const s = 1 / (hi - lo);
        const x0f = lo - loFloor;
        const aM = 1 - x0f;
        const x1f = hi - x1i + 1;
        const am = 0.5 * s * aM * aM;      // covered area of first partial cell
        const bm = 0.5 * s * x1f * x1f;    // covered area of last partial cell
        this.add(row, x0i, d * am);
        if (x1i === x0i + 2) {
          this.add(row, x0i + 1, d * (1 - am - bm));
        } else {
          const a1 = s * (1.5 - x0f);
          this.add(row, x0i + 1, d * (a1 - am));
          for (let xi = x0i + 2; xi < x1i - 1; xi++) this.add(row, xi, d * s);
          const a2 = a1 + (x1i - x0i - 3) * s;
          this.add(row, x1i - 1, d * (1 - a2 - bm));
        }
        this.add(row, x1i, d * bm);
      }
      x = xnext;
    }
  }

  /** Sweep local cells to fractional coverage under the winding rule, invoking
   *  `cb(x, y, cov)` for each covered cell (local coords). */
  private sweep(evenOdd: boolean, cb: (x: number, y: number, cov: number) => void): void {
    for (let y = 0; y < this.h; y++) {
      const row = y * this.stride;
      let acc = 0;
      for (let x = 0; x < this.w; x++) {
        acc += this.a[row + x];
        let cov: number;
        if (evenOdd) {
          const m = Math.abs(acc) % 2;
          cov = m > 1 ? 2 - m : m;
        } else {
          const av = Math.abs(acc);
          cov = av > 1 ? 1 : av;
        }
        if (cov > 1e-4) cb(x, y, cov);
      }
    }
  }

  /** Sweep to coverage and composite onto `canvas` at (ox,oy), applying the
   *  winding rule and scaling by the paint's clip × soft mask × alpha. */
  composite(canvas: Canvas, ox: number, oy: number, color: Rgb, evenOdd: boolean, paint: Paint): void {
    this.sweep(evenOdd, (x, y, cov) => {
      const px = ox + x, py = oy + y;
      const c = cov * paint.at(px, py);
      if (c <= 1e-4) return;
      const shp = canvas.shape !== undefined ? cov * paint.shapeAt(px, py) : c;
      canvas.blend(px, py, color, c, paint.blend, shp);
    });
  }

  /** Sweep to a coverage buffer for the local bbox (row-major, `w`×`h`). */
  coverage(evenOdd: boolean): Float32Array {
    const m = new Float32Array(this.w * this.h);
    this.sweep(evenOdd, (x, y, cov) => { m[y * this.w + x] = cov > 1 ? 1 : cov; });
    return m;
  }
}

// ---------- Clip mask (device-space coverage over a tracked bbox) ----------

/** A rasterized clip: fractional coverage 0..1 over `[x0,x1)×[y0,y1)`; fully
 *  transparent (0) outside the bbox. Lazily built and intersected on nested clips. */
class ClipMask {
  constructor(
    readonly x0: number, readonly y0: number, readonly x1: number, readonly y1: number,
    readonly data: Float32Array,
  ) {}

  at(px: number, py: number): number {
    if (px < this.x0 || px >= this.x1 || py < this.y0 || py >= this.y1) return 0;
    return this.data[(py - this.y0) * (this.x1 - this.x0) + (px - this.x0)];
  }

  /** Intersect with another mask: coverage is the product over the overlap bbox. */
  intersect(other: ClipMask): ClipMask {
    const x0 = Math.max(this.x0, other.x0), y0 = Math.max(this.y0, other.y0);
    const x1 = Math.min(this.x1, other.x1), y1 = Math.min(this.y1, other.y1);
    if (x1 <= x0 || y1 <= y0) return new ClipMask(0, 0, 0, 0, new Float32Array(0));
    const w = x1 - x0;
    const data = new Float32Array(w * (y1 - y0));
    for (let y = y0; y < y1; y++)
      for (let x = x0; x < x1; x++) {
        const v = this.at(x, y) * other.at(x, y);
        if (v > 0) data[(y - y0) * w + (x - x0)] = v;
      }
    return new ClipMask(x0, y0, x1, y1, data);
  }
}

/** Everything that scales a paint operation's coverage, bundled so the five
 *  rasterize* entry points take one parameter instead of four: the clip, the
 *  soft mask (a separate slot — /SMask /None clears it without touching the
 *  clip), constant alpha (ca/CA), and the blend mode. */
class Paint {
  constructor(
    readonly clip?: ClipMask,
    readonly softMask?: ClipMask,
    readonly alpha: number = 1,
    readonly blend: BlendMode = 'Normal',
  ) {}

  /** Combined coverage multiplier at a device pixel: clip × softMask × alpha. */
  at(px: number, py: number): number {
    let v = this.alpha;
    if (v <= 0) return 0;
    if (this.clip) { v *= this.clip.at(px, py); if (v <= 0) return 0; }
    if (this.softMask) v *= this.softMask.at(px, py);
    return v;
  }

  /** Coverage multiplier WITHOUT constant alpha: clip × softMask. This is the
   *  §11.4.8 shape, used to weight the knockout merge. */
  shapeAt(px: number, py: number): number {
    let v = 1;
    if (this.clip) { v *= this.clip.at(px, py); if (v <= 0) return 0; }
    if (this.softMask) v *= this.softMask.at(px, py);
    return v;
  }

  /** Device region this paint can touch, clamped to a canvas's device window. */
  bounds(cb: { x0: number; y0: number; x1: number; y1: number }): { x0: number; y0: number; x1: number; y1: number } {
    const c = this.clip;
    return {
      x0: Math.max(cb.x0, c ? c.x0 : cb.x0), y0: Math.max(cb.y0, c ? c.y0 : cb.y0),
      x1: Math.min(cb.x1, c ? c.x1 : cb.x1), y1: Math.min(cb.y1, c ? c.y1 : cb.y1),
    };
  }
}

// ---------- Fill ----------

/** Accumulate closed device-space polylines into an accumulator over their bbox
 *  (clamped to `[0,w)×[0,h)`), returning the accumulator and its origin — or
 *  undefined when the geometry is empty/off-canvas. Shared by fill and clip. */
function accumulatePolys(polys: Poly[], b: { x0: number; y0: number; x1: number; y1: number }):
  { acc: Accumulator; ox: number; oy: number } | undefined {
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const p of polys) {
    for (let i = 0; i < p.length; i += 2) {
      const x = p[i], y = p[i + 1];
      if (x < minX) minX = x; if (x > maxX) maxX = x;
      if (y < minY) minY = y; if (y > maxY) maxY = y;
    }
  }
  if (!Number.isFinite(minX)) return undefined;
  const ix0 = Math.max(b.x0, Math.floor(minX));
  const iy0 = Math.max(b.y0, Math.floor(minY));
  const ix1 = Math.min(b.x1, Math.ceil(maxX));
  const iy1 = Math.min(b.y1, Math.ceil(maxY));
  const lw = ix1 - ix0, lh = iy1 - iy0;
  if (lw <= 0 || lh <= 0) return undefined;

  const acc = new Accumulator(lw, lh);
  for (const p of polys) {
    const n = p.length;
    if (n < 4) continue;         // need at least 2 points
    // Close the subpath for filling.
    if (p[0] !== p[n - 2] || p[1] !== p[n - 1]) p.push(p[0], p[1]);
    for (let i = 0; i + 3 < p.length; i += 2) {
      acc.line(p[i] - ix0, p[i + 1] - iy0, p[i + 2] - ix0, p[i + 3] - iy0);
    }
  }
  return { acc, ox: ix0, oy: iy0 };
}

function rasterizeFill(canvas: Canvas, polys: Poly[], color: Rgb, evenOdd: boolean, paint: Paint): void {
  const r = accumulatePolys(polys, canvas.bounds());
  if (r) r.acc.composite(canvas, r.ox, r.oy, color, evenOdd, paint);
}

/** Rasterize a clip path (device space) to a coverage mask over its bbox. Returns
 *  an empty mask when the path covers nothing (clips everything out). */
function rasterizeClip(path: Path, ctm: Matrix, evenOdd: boolean, b: { x0: number; y0: number; x1: number; y1: number }): ClipMask {
  const polys = flattenPath(path, ctm);
  const r = accumulatePolys(polys, b);
  if (!r) return new ClipMask(0, 0, 0, 0, new Float32Array(0));
  const lw = r.acc.w, lh = r.acc.h;
  return new ClipMask(r.ox, r.oy, r.ox + lw, r.oy + lh, r.acc.coverage(evenOdd));
}

// ---------- Stroking (outline from strokegeom, filled or accumulated here) ----------

function rasterizeStroke(canvas: Canvas, path: Path, ctm: Matrix, color: Rgb, style: StrokeStyle, paint: Paint): void {
  const polys = strokeOutlinePolys(path, ctm, style);
  if (polys.length) rasterizeFill(canvas, polys, color, false, paint);
}

/** The stroke outline as a coverage mask — rasterizeClip, but for a stroke. */
/** A clip mask covering `polys` (device space, nonzero winding). */
function polysClipMask(polys: Poly[], b: { x0: number; y0: number; x1: number; y1: number }): ClipMask {
  const r = accumulatePolys(polys, b);
  if (!r) return new ClipMask(0, 0, 0, 0, new Float32Array(0));
  return new ClipMask(r.ox, r.oy, r.ox + r.acc.w, r.oy + r.acc.h, r.acc.coverage(false));
}

function strokeClipMask(path: Path, ctm: Matrix, style: StrokeStyle, b: { x0: number; y0: number; x1: number; y1: number }): ClipMask {
  return polysClipMask(strokeOutlinePolys(path, ctm, style), b);
}

// ---------- Images (decode → RGBA, inverse-mapped bilinear sampling) ----------

/** A decoded image as straight-alpha RGBA (8-bit), row 0 = top. */
/** Bilinearly sample straight-alpha RGBA at (u,v) ∈ [0,1); edges clamp. */
function sampleBilinear(img: ImageRgba, u: number, v: number, out: [number, number, number, number]): void {
  const fx = u * img.w - 0.5, fy = v * img.h - 0.5;
  const x0 = Math.floor(fx), y0 = Math.floor(fy);
  const tx = fx - x0, ty = fy - y0;
  const cl = (n: number, m: number) => (n < 0 ? 0 : n > m ? m : n);
  const x0c = cl(x0, img.w - 1), x1c = cl(x0 + 1, img.w - 1);
  const y0c = cl(y0, img.h - 1), y1c = cl(y0 + 1, img.h - 1);
  const d = img.data;
  for (let c = 0; c < 4; c++) {
    const a = d[(y0c * img.w + x0c) * 4 + c], b = d[(y0c * img.w + x1c) * 4 + c];
    const e = d[(y1c * img.w + x0c) * 4 + c], f = d[(y1c * img.w + x1c) * 4 + c];
    const top = a + (b - a) * tx, bot = e + (f - e) * tx;
    out[c] = top + (bot - top) * ty;
  }
}

/** Paint `img` over the unit square mapped by `ctm`: inverse-map each device pixel
 *  in the transformed bbox to image UV (row 0 at top → v = 1 − y), sample bilinear,
 *  and composite under the active clip. */
function rasterizeImage(canvas: Canvas, img: ImageRgba, ctm: Matrix, paint: Paint): void {
  const [a, b, c, d, e, f] = ctm;
  const det = a * d - b * c;
  if (Math.abs(det) < 1e-12) return;

  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const [cx, cy] of [[0, 0], [1, 0], [0, 1], [1, 1]]) {
    const [dx, dy] = apply(ctm, cx, cy);
    if (dx < minX) minX = dx; if (dx > maxX) maxX = dx;
    if (dy < minY) minY = dy; if (dy > maxY) maxY = dy;
  }
  const cb = canvas.bounds();
  const ix0 = Math.max(cb.x0, Math.floor(minX)), iy0 = Math.max(cb.y0, Math.floor(minY));
  const ix1 = Math.min(cb.x1, Math.ceil(maxX)), iy1 = Math.min(cb.y1, Math.ceil(maxY));

  const px: [number, number, number, number] = [0, 0, 0, 0];
  const color: Rgb = [0, 0, 0];
  for (let y = iy0; y < iy1; y++) {
    for (let x = ix0; x < ix1; x++) {
      const sx = x + 0.5 - e, sy = y + 0.5 - f;
      const ux = (d * sx - c * sy) / det;
      const uy = (a * sy - b * sx) / det;
      if (ux < 0 || ux >= 1 || uy < 0 || uy >= 1) continue;
      sampleBilinear(img, ux, 1 - uy, px);
      let cov = px[3] / 255;
      if (cov <= 1e-4) continue;
      cov *= paint.at(x, y);
      if (cov <= 1e-4) continue;
      color[0] = px[0]; color[1] = px[1]; color[2] = px[2];
      canvas.blend(x, y, color, cov, paint.blend);
    }
  }
}

// ---------- Text glyphs (glyf outlines → nonzero fill; placeholder boxes) ----------

/** The embedded-font handle for one PDF font dict, resolved once and cached. */
export interface GlyphSource {
  sfnt?: SfntFont;             // parsed sfnt: glyf outlines and/or a cmap for gid lookup
  cff?: CffFont;               // CFF outlines (FontFile3 / OpenType-CFF)
  type1?: Type1Font;           // Type 1 outlines (/FontFile)
  isType0: boolean;            // composite font: code = CID
  /** True when `sfnt` is a BUNDLED SUBSTITUTE rather than the document's own
   *  program. It changes how a glyph is selected, which is why it is a field
   *  rather than something a consumer infers: a substitute's glyph ids have
   *  nothing to do with the document's CIDs, so a composite font resolved this
   *  way goes by UNICODE where an embedded one goes by CID. */
  substituted: boolean;
  /** The family of the INSTALLED face chosen for a substituted font, when one
   *  was — undefined when the bundled Standard-14 face answered instead.
   *
   *  The render-side counterpart of `FontMatch.exact`: the only way a caller or
   *  a test can learn that a real face was resolved and which one it was. */
  substituteFamily?: string;
  cidToGid?: Uint8Array;       // /CIDToGIDMap stream (2 bytes/CID); undefined → identity
  /** code -> glyph name, for the name-keyed programs. Undefined for a composite
   *  font and for a face resolved through a cmap. */
  nameForCode?: (code: number) => string | undefined;
}


const HAIRLINE_STYLE: StrokeStyle = { width: 0, cap: 0, join: 0, miter: 10, dash: [], dashPhase: 0 };

const clamp01 = (v: number): number => (v < 0 ? 0 : v > 1 ? 1 : v);

/** The installed face for a non-embedded font, or undefined to fall back to the
 *  bundled Standard-14 substitute.
 *
 *  Every rule lives in `fontsubst.ts`, which takes its faces and its `cmap`
 *  reader as arguments; this function is only the wiring that supplies them.
 *
 *  Order (g0ky.6): the caller's handler, then the caller's rules, then
 *  `resolveSubstitute`'s ladder. A handler or rule may name a bundled
 *  Standard-14 face, which comes back with no `family` -- still a
 *  substitution, so the caller marks it `substituted`. */
function installedSubstitute(
  doc: Document, fontDict: PdfDict, fd: PdfObject | undefined,
): { sfnt: SfntFont; family?: string } | undefined {
  const faces = doc.renderFontFaces();
  // Opt-in, structurally: nothing registered and nothing stated.
  if (faces.length === 0 && !doc.hasFontSubstitutions()) return undefined;

  const bf = doc.resolve(fontDict.get('BaseFont'));
  const flags = isDict(fd) ? doc.resolve(fd.get('Flags')) : undefined;
  const req: SubstRequest = {
    baseFont: isName(bf) ? bf.name.replace(/^[A-Z]{6}\+/, '') : '',
    style: fontStyleOf(fontDict, (o) => doc.resolve(o)),
    wanted: wantedCodepoints(fontDict, (o) => doc.resolve(o),
      (s) => inflateStream(s as Parameters<typeof inflateStream>[0])),
    serif: typeof flags === 'number' ? (flags & 2) !== 0 : false,
  };

  if (doc.hasFontSubstitutions()) {
    const byName = (n: string): { sfnt: SfntFont; family?: string } | undefined => {
      const face = resolveByName(faces, n, req.style);
      const loaded = face ? doc.loadRenderFace(face) : undefined;
      if (face && loaded) return { sfnt: loaded, family: face.names.typographicFamily ?? face.names.family };
      const std = std14Substitute(n, req.style);
      const bundled = std ? getStd14Sfnt(std) : undefined;
      return bundled ? { sfnt: bundled } : undefined;
    };
    const answer = doc.fontSubstitutionAnswer(fontDict, {
      name: req.baseFont, bold: req.style.bold, italic: req.style.italic, characters: req.wanted,
    });
    if (typeof answer === 'string') {
      const got = byName(answer);
      if (got) return got;
    } else if (answer) {
      const names = readFontNames(answer.raw);
      return { sfnt: answer, family: names ? (names.typographicFamily ?? names.family) : undefined };
    }
    for (const rule of doc.FontSubstitutions) {
      if (!ruleMatches(rule.original, req.baseFont)) continue;
      const got = byName(rule.substitute);
      if (got) return got;
    }
    if (faces.length === 0) return undefined;
  }

  const hit = resolveSubstitute(faces, req, (f) => doc.renderFaceCoverage(f));
  if (!hit) return undefined;
  const sfnt = doc.loadRenderFace(hit.face);
  if (!sfnt) return undefined;                   // indexable, not parseable
  return { sfnt, family: hit.face.names.typographicFamily ?? hit.face.names.family };
}

/**
 * Whether a non-embedded font is one we cannot identify AT ALL, so that drawing
 * placeholder boxes says less than a Latin substitute would say wrongly
 * (`lqcs.4`).
 *
 * `normalizeFont` maps every unrecognised `/BaseFont` onto one of the
 * Standard 14, so a non-embedded Wingdings drew letters. The mechanism is not
 * obvious: `resolveSimpleEncoding` defaults a font with no `/Encoding` to
 * WinAnsi, so code 0x6C yields the text `l` and the Helvetica substitute has an
 * `l`. A box says "this glyph is missing"; a letter says something the document
 * does not.
 *
 * **It is a CONJUNCTION, and the encoding clause is what makes it safe.**
 * `glyphusage.ts` records that the `/Flags` symbolic bit is "widely wrong in
 * the wild" — which is why this module's own TrueType mapper unions every
 * sanctioned chain rather than selecting on it — so boxing on the flag alone
 * would turn a mis-flagged TEXT font into a page of boxes, strictly worse than
 * the defect being fixed. A producer that mis-sets the flag on a text font
 * still states WinAnsi or a `/Differences` array, so requiring that the font
 * names NEITHER is what separates the two populations.
 *
 * Composite fonts are excluded and need no equivalent: a substituted Type0
 * selects strictly by Unicode (`lqcs.1`) and never through the
 * `cmapLookup(code)` fallback that produces the wrong glyph here.
 */
function symbolicUnknown(doc: Document, fontDict: PdfDict, fd: PdfObject | undefined): boolean {
  if (!isDict(fd)) return false;                  // no descriptor: nothing claims to be symbolic
  const flags = doc.resolve(fd.get('Flags'));
  // Both bits set is a producer hedging, and 32000-1 makes them exclusive.
  // Same reading pdfaconvert.ts:311 already takes for symbolic TrueType.
  if (typeof flags !== 'number' || (flags & 4) === 0 || (flags & 32) !== 0) return false;

  const bf = doc.resolve(fontDict.get('BaseFont'));
  if (!isName(bf) || matchStd14(bf.name) !== undefined) return false;

  // Presence is tested on the RAW dict: `doc.resolve(undefined)` answers `null`,
  // so comparing a resolved value against undefined is true for every ABSENT
  // key -- the trap pdfxvalidate.ts already records.
  return !fontDict.has('Encoding');
}

export function buildGlyphSource(doc: Document, fontDict: PdfDict): GlyphSource {
  const sub = doc.resolve(fontDict.get('Subtype'));
  const isType0 = isName(sub) && sub.name === 'Type0';
  let fd: PdfObject | undefined;
  let cidToGid: Uint8Array | undefined;
  if (isType0) {
    const dfs = doc.resolve(fontDict.get('DescendantFonts'));
    const df = isArray(dfs) ? doc.resolve(dfs[0]) : undefined;
    if (isDict(df)) {
      fd = doc.resolve(df.get('FontDescriptor'));
      const c2g = doc.resolve(df.get('CIDToGIDMap'));
      if (isStream(c2g)) { try { cidToGid = inflateStream(c2g as Parameters<typeof inflateStream>[0]); } catch (caught) { rethrowLimit(caught); /* identity */ } }
    }
  } else {
    fd = doc.resolve(fontDict.get('FontDescriptor'));
  }
  const prog = loadEmbeddedProgram(fd, (o) => doc.resolve(o),
    (s) => inflateStream(s as Parameters<typeof inflateStream>[0]));
  let sfnt = prog.sfnt;
  let cff = prog.cff;
  const type1 = prog.type1;

  // Non-embedded font: substitute the bundled Standard-14 outline face. The
  // resulting sfnt's Unicode cmap + glyf outlines flow through the existing
  // gidForCode/glyphOutline path; PDF /Widths and /W still drive advances, so
  // substitution changes WHICH glyph is drawn and never WHERE it sits.
  //
  // **This covers a COMPOSITE font too (lqcs.1).** Before, the `!isType0` guard
  // left a non-embedded Type0 with no program at all, so every glyph fell to
  // `drawGlyphPlaceholder` — the issue described that as painting "nothing at
  // all", but it is a page of hairline BOXES, which is why a fixture asserting
  // that ink appears cannot see this fix. The descriptor is already read from
  // the DESCENDANT for a composite font, so the "is it embedded" test above
  // needed no change.
  //
  // With only the Standard-14 faces bundled the substitute covers LATIN; a
  // non-embedded CJK font still has no glyph for its characters and keeps its
  // boxes until real face substitution lands (lqcs.2).
  // An INSTALLED face wins where the caller registered a render folder
  // (`lqcs.2`); otherwise the bundled Standard-14 line below is the only one
  // that runs, and output is byte-identical to before that existed.
  let substituted = false;
  let substituteFamily: string | undefined;
  if (!sfnt && !cff && !type1) {
    const installed = installedSubstitute(doc, fontDict, fd);
    if (installed) {
      sfnt = installed.sfnt;
      // An OpenType-CFF face draws from its CFF table (u5es); left to the sfnt,
      // every glyph came back blank and the page drew nothing.
      cff = sfntCff(installed.sfnt);
      substituteFamily = installed.family;
      substituted = true;
    } else if (!isType0 && symbolicUnknown(doc, fontDict, fd)) {
      // Substitute NOTHING (`lqcs.4`). `sfnt` stays undefined, so no gid
      // resolves, `eachGlyph` hands the caller no polygons, and
      // `drawGlyphPlaceholder` draws the box it already draws for any
      // unresolvable glyph — no new drawing code. `substituted` stays FALSE
      // because nothing was substituted.
    } else {
      const bf = doc.resolve(fontDict.get('BaseFont'));
      sfnt = getStd14Sfnt(normalizeFont(isName(bf) ? bf.name : 'Helvetica'));
      substituted = true;
    }
  }

  // The name route, for the two name-keyed program kinds. A face with a usable
  // cmap keeps the cmap: it is the font's own answer and is already proven.
  let nameForCode: ((code: number) => string | undefined) | undefined;
  if (!isType0 && (type1 || (cff && !sfnt?.cmap.size))) {
    nameForCode = glyphNameResolver(
      resolveSimpleEncoding(fontDict, (o) => doc.resolve(o)),
      type1?.builtinEncodingNames(),
    );
  }
  return { sfnt, cff, type1, isType0, substituted, substituteFamily, cidToGid, nameForCode };
}

/** Resolve a character/CID code to a glyph id in the embedded program. */
export function gidForCode(src: GlyphSource, code: number, text: string): number | undefined {
  // A SUBSTITUTED composite font selects by UNICODE, and by nothing else
  // (lqcs.1). Its glyph ids are the substitute's, unrelated to the document's
  // CIDs, so `gidForCid` below is meaningless here — and `gidForProgram` is
  // WRONG rather than merely useless: after trying the text it falls back to
  // `cmapLookup(code)` and `cmapLookup(0xF000 + code)`, which is right for a
  // simple font, where the code IS a character code, and a confident wrong
  // glyph for a composite one, where it is a CID. CID 0x41 would draw `A`.
  //
  // The Unicode itself is `Glyph.text`, which `TextFont.textOf` already resolves
  // through /ToUnicode and then cidunicode.ts's bundled collection table — the
  // route this issue predicted would have to be built. A CID neither can answer
  // for contributes no text, so no glyph resolves and the caller's placeholder
  // box stands.
  if (src.isType0 && src.substituted) {
    if (!text || !src.sfnt?.cmap.size) return undefined;
    return src.sfnt.cmapLookup(text.codePointAt(0)!) || undefined;
  }
  // The CID route is glyphprogram.ts's, shared with font.ts's width lookup —
  // a second copy is how the drawn glyph and the measured glyph come to
  // disagree about one document.
  if (src.isType0) return gidForCid(src, code, src.cidToGid);
  return gidForProgram(src, code, text, src.nameForCode);
}

/** Outline a low-coverage placeholder box for a non-embedded glyph, in em space. */
function drawGlyphPlaceholder(canvas: Canvas, emMatrix: Matrix, widthEm: number, color: Rgb, paint: Paint): void {
  const x0 = 0.08, x1 = widthEm - 0.08;
  if (x1 <= x0) return;
  const box: Path = [
    { op: 'M', x: x0, y: 0 }, { op: 'L', x: x1, y: 0 },
    { op: 'L', x: x1, y: 0.62 }, { op: 'L', x: x0, y: 0.62 }, { op: 'Z' },
  ];
  rasterizeStroke(canvas, box, emMatrix, color, HAIRLINE_STYLE, paint);
}

/** Walk a run's glyphs, handing each its em→device matrix and its outline
 *  polygons (empty when the glyph has none, undefined when no gid resolved).
 *  The advance rule is shared by drawing a run and by clipping to it, so it
 *  lives here rather than being written twice. */
function eachGlyph(
  info: TextRunInfo, src: GlyphSource | undefined,
  fn: (g: Glyph, emMatrix: Matrix, polys: Poly[] | undefined) => void,
): void {
  const glyphs = info.font.decodeGlyphs(info.bytes);
  const base = mul(info.tm, info.ctm);
  const param: Matrix = [info.fontSize * info.hscale, 0, 0, info.fontSize, 0, info.rise];
  let advX = 0, advY = 0;
  for (const g of glyphs) {
    const [ox, oy] = glyphOrigin(g, advX, advY, info.fontSize, info.hscale);
    const emMatrix = mul(param, mul(translate(ox, oy), base));
    let polys: Poly[] | undefined;
    if (src?.cff || src?.sfnt || src?.type1) {
      // A composite font selects its glyph by CID, which the /Encoding CMap
      // produced; only under Identity is that the code itself.
      const gid = gidForCode(src, src.isType0 ? g.cid : g.code, g.text);
      if (gid !== undefined) polys = glyphPolys(src, gid, emMatrix);   // may be [] for a blank glyph
    }
    fn(g, emMatrix, polys);
    const [dx, dy] = glyphDisplacement(g, info.fontSize, info.charSp, info.wordSp, info.hscale);
    advX += dx; advY += dy;
  }
}

/**
 * Draw one glyph run, filled and/or stroked per the text rendering mode.
 *
 * **The stroke half degrades to a fill rather than to nothing.** A glyph that
 * resolved to no outline (`polys` undefined — a substitute face, an unresolvable
 * gid) has no geometry to outline, so it falls back to the placeholder box in
 * the fill colour: visible ink beats a run that vanishes, the rule
 * `paintGlyphRun` already states for a sink that cannot build a glyph clip.
 */
function rasterizeGlyphRun(
  canvas: Canvas, info: TextRunInfo, src: GlyphSource | undefined,
  paint: Paint, strokePaint: Paint,
): void {
  const doFill = fillsText(info.mode);
  const doStroke = strokesText(info.mode);
  // The line width is USER space and scales with the CTM alone (9.3.1) — never
  // with the font size or Tm, which is what keeps a stroked glyph the same
  // weight as a stroked path beside it.
  const hw = doStroke ? (info.strokeStyle.width / 2) * ctmScale(info.ctm) : 0;
  eachGlyph(info, src, (g, emMatrix, polys) => {
    if (polys) {                                    // gid resolved (empty glyph → no box)
      if (!polys.length) return;
      if (doFill) rasterizeFill(canvas, polys, info.color, false, paint);
      if (doStroke) {
        const outline = strokePolysOutline(polys, hw, info.strokeStyle);
        if (outline.length) rasterizeFill(canvas, outline, info.strokeColor, false, strokePaint);
      }
      return;
    }
    if (!g.isWordSpace && g.width > 0.005) drawGlyphPlaceholder(canvas, emMatrix, g.width, info.color, paint);
  });
}

/** Every outline polygon of a run, in device space — the geometry a pattern fill
 *  clips to. Empty when no glyph resolved to an outline, which is the caller's
 *  signal to draw the run solid instead of clipping it away to nothing. */
function glyphRunPolys(info: TextRunInfo, src: GlyphSource | undefined): Poly[] {
  const out: Poly[] = [];
  eachGlyph(info, src, (_g, _m, polys) => { if (polys) out.push(...polys); });
  return out;
}

// ---------- Shadings (axial/radial gradients sampled per device pixel) ----------

const MID_GRAY: Rgb = [128, 128, 128];

/** A gradient sampler: maps a shading-space point to an RGB color, or undefined
 *  where the shading paints nothing (outside a non-extended axis/circle). */
type ShadingEval = (px: number, py: number) => Rgb | undefined;

/** Build a 257-entry color LUT over the parametric domain `[t0,t1]`, so the
 *  per-pixel loop indexes instead of re-evaluating the (possibly costly) function. */
function shadingLut(fn: (x: number[]) => number[], cs: ColorConverter, t0: number, t1: number): Rgb[] {
  const N = 256;
  const lut: Rgb[] = new Array(N + 1);
  for (let i = 0; i <= N; i++) lut[i] = cs.toRgb(fn([t0 + (i / N) * (t1 - t0)]));
  return lut;
}
function lutAt(lut: Rgb[], s: number): Rgb {
  const i = Math.round((s < 0 ? 0 : s > 1 ? 1 : s) * (lut.length - 1));
  return lut[i];
}

/** Axial (type 2): project onto the axis and clamp/extend at the ends. */
function axialEval(coords: number[], lut: Rgb[], ext0: boolean, ext1: boolean): ShadingEval {
  const x0 = coords[0], y0 = coords[1];
  const dx = coords[2] - x0, dy = coords[3] - y0;
  const dd = dx * dx + dy * dy;
  return (px, py) => {
    let s = dd === 0 ? 0 : ((px - x0) * dx + (py - y0) * dy) / dd;
    if (s < 0) { if (!ext0) return undefined; s = 0; }
    else if (s > 1) { if (!ext1) return undefined; s = 1; }
    return lutAt(lut, s);
  };
}

/** Radial (type 3): largest parameter `s` whose interpolated circle (with
 *  non-negative radius) passes through the point; clamp/extend beyond the ends. */
function radialEval(coords: number[], lut: Rgb[], ext0: boolean, ext1: boolean): ShadingEval {
  const x0 = coords[0], y0 = coords[1], r0 = coords[2];
  const dcx = coords[3] - x0, dcy = coords[4] - y0, dr = coords[5] - r0;
  const a = dcx * dcx + dcy * dcy - dr * dr;
  return (px, py) => {
    const fx = px - x0, fy = py - y0;
    const b = 2 * (fx * dcx + fy * dcy + r0 * dr);
    const c = fx * fx + fy * fy - r0 * r0;
    let s1: number, s2: number;
    if (Math.abs(a) < 1e-9) {
      if (Math.abs(b) < 1e-12) return undefined;
      s1 = s2 = c / b;
    } else {
      const disc = b * b - 4 * a * c;
      if (disc < 0) return undefined;
      const sq = Math.sqrt(disc);
      s1 = (b + sq) / (2 * a);
      s2 = (b - sq) / (2 * a);
    }
    // Try the larger root first: it yields the frontmost circle at this pixel.
    for (const s of s1 >= s2 ? [s1, s2] : [s2, s1]) {
      if (r0 + s * dr < 0) continue;                 // interpolated radius must be ≥ 0
      if (s >= 0 && s <= 1) return lutAt(lut, s);
      if (s > 1 && ext1) return lutAt(lut, 1);
      if (s < 0 && ext0) return lutAt(lut, 0);
    }
    return undefined;
  };
}

/**
 * Function-based (type 1): the point arrives in the shading's TARGET space, so
 * `inv` — the inverse of `/Matrix` — carries it back to the function's own
 * domain, which is what that matrix maps FROM.
 *
 * There is deliberately no LUT here. Types 2 and 3 index a 257-entry table
 * because they have ONE parameter; a 2-D domain has none, so the function is
 * evaluated per pixel. A type 4 program memoizes on its input tuple, but over
 * two continuous inputs that cache mostly misses. **Measured** at ~1.5 us per
 * pixel against a type 4 program, roughly 15x the LUT-indexed axial path (528
 * ms against 31 for 360,000 pixels) — so a full-page type 1 at 150 dpi costs a
 * few seconds. That cost is recorded rather than bought off with a 2-D table,
 * which would blur exactly the field the shading exists to state.
 *
 * A point outside `/Domain` paints NOTHING here. Whether that shows as the
 * `/Background` or as bare page is the caller's rule, not this one's, because
 * it turns on how the shading is being used rather than on where the point is.
 */
function functionEval(
  fn: (x: number[]) => number[], cs: ColorConverter, inv: Matrix, domain: number[],
): ShadingEval {
  const [x0, x1, y0, y1] = domain;
  const [a, b, c, d, e, f] = inv;
  return (px, py) => {
    const dx = a * px + c * py + e;
    const dy = b * px + d * py + f;
    if (dx < x0 || dx > x1 || dy < y0 || dy > y1) return undefined;
    return cs.toRgb(fn([dx, dy]));
  };
}

/**
 * Paint a mesh shading — Gouraud (ShadingType 4 or 5) or patch (6 or 7) —
 * returning false when it could not be read, so the caller falls through to the
 * mid-gray degrade and a damaged mesh costs its own appearance, never the page.
 *
 * **Invariant:** the two families differ ONLY in how they produce triangles.
 * Everything downstream — the colour space, the `/Function` LUT, the barycentric
 * walk — is shared, so a patch mesh and a Gouraud mesh provably cannot disagree
 * about a function or a colour space.
 *
 * **Invariant:** with a `/Function`, a vertex or a patch CORNER carries ONE
 * parametric value, so the value is interpolated across the triangle and the
 * function evaluated AFTER. Evaluating at the corners and interpolating the
 * resulting colours is a different answer for any non-linear function — and it
 * is the plausible wrong one, since it still produces a smooth gradient.
 */
function rasterizeMesh(
  canvas: Canvas, doc: Document, shading: PdfDict | PdfStream, ctm: Matrix, paint: Paint,
  clip: { x0: number; y0: number; x1: number; y1: number },
  cs: ColorConverter, insideBox: ((x: number, y: number) => boolean) | undefined, bg?: Rgb,
): boolean {
  if (!isStream(shading)) return false;              // the vertex data IS the stream
  const dict = shading.dict;
  const r = (o: PdfObject | undefined) => doc.resolve(o);
  const infl = (s: { dict: PdfDict; raw: Uint8Array }) => inflateStream(s as Parameters<typeof inflateStream>[0]);

  const type = resolveNum(doc, dict.get('ShadingType'), 0);
  const fnObj = dict.get('Function');
  const fn = fnObj !== undefined ? parseFunction(fnObj, r, infl, doc.loadLimits) : undefined;
  // With a /Function the stream carries ONE component per vertex whatever the
  // colour space says; without one it carries the space's own count.
  const components = fn ? 1 : cs.components;
  const decode = arrNums(doc, dict.get('Decode'));

  const layout: MeshLayout = {
    type,
    bitsPerCoordinate: resolveNum(doc, dict.get('BitsPerCoordinate'), 0),
    bitsPerComponent: resolveNum(doc, dict.get('BitsPerComponent'), 0),
    bitsPerFlag: resolveNum(doc, dict.get('BitsPerFlag'), 0),
    components,
    colorDecode: decode.slice(4),
  };
  if (!layout.bitsPerCoordinate || !layout.bitsPerComponent) return false;
  // Types 4, 6 and 7 carry a per-record flag; only type 5 does not.
  if (type !== 5 && !layout.bitsPerFlag) return false;

  let data: Uint8Array;
  try { data = infl(shading); } catch (caught) { rethrowLimit(caught); return false; }

  // Everything arrives in shading space and every walk below is in DEVICE
  // space, so the mapping happens ONCE here rather than per pixel. It is
  // affine, so it commutes with Bezier evaluation and with the Coons
  // interior-point formula — which is what lets a patch's control net be
  // mapped before it is tessellated rather than after, and is also what makes
  // `patchGridSize`'s tolerance a genuine count of device pixels.
  const [a, b, c, d, e, f] = ctm;
  const toDev = (x: number, y: number) => ({ x: a * x + c * y + e, y: b * x + d * y + f });

  let tris: Triangle[];
  if (type === 4 || type === 5) {
    const read = readMeshVertices(data, layout, decode.slice(0, 4));
    if (read.kind !== 'ok' || read.vertices.length < 3) return false;
    const dev: TriVertex[] = read.vertices.map((v) => ({ ...toDev(v.x, v.y), comps: v.comps }));
    tris = type === 4
      ? freeFormTriangles(dev, read.vertices.map((v) => v.flag))
      : latticeTriangles(dev, resolveNum(doc, dict.get('VerticesPerRow'), 0));
  } else {
    const read = readMeshPatches(data, layout, decode.slice(0, 4));
    if (read.kind !== 'ok' || !read.patches.length) return false;
    tris = completePatches(
      read.patches.map((p) => ({
        flag: p.flag,
        points: p.points.map((q) => toDev(q.x, q.y)),
        colors: p.colors,
      })),
      type,
    ).flatMap(patchTriangles);
  }
  if (!tris.length) return false;

  // A /Function is sampled through the same 257-entry LUT the axial and radial
  // paths use, so a mesh and a gradient over one function cannot disagree.
  const dom = arrNums(doc, dict.get('Domain'));
  const t0 = dom.length >= 2 ? dom[0] : 0;
  const t1 = dom.length >= 2 ? dom[1] : 1;
  const lut = fn ? shadingLut(fn, cs, t0, t1) : undefined;

  // A background supplies the color of gaps. Painting it under the triangles
  // would composite translucent samples twice. Track only the clipped region,
  // at one bit per pixel, and only for patterns with a background.
  const { x0, y0, x1, y1 } = clip;
  const width = x1 - x0;
  const covered = bg && new Uint8Array(Math.ceil(width * (y1 - y0) / 8));
  const color: Rgb = [0, 0, 0];
  for (const t of tris) {
    eachTrianglePixel(t, clip, (x, y, comps) => {
      if (insideBox && !insideBox(x, y)) return;
      const cov = paint.at(x, y);
      if (cov <= 1e-4) return;
      if (covered) {
        const i = (y - y0) * width + x - x0;
        covered[i >>> 3] |= 1 << (i & 7);
      }
      const rgb = lut
        ? lutAt(lut, t1 === t0 ? 0 : (comps[0] - t0) / (t1 - t0))
        : cs.toRgb(comps);
      color[0] = rgb[0]; color[1] = rgb[1]; color[2] = rgb[2];
      canvas.blend(x, y, color, cov, paint.blend);
    });
  }
  if (bg && covered) {
    let i = 0;
    for (let y = y0; y < y1; y++) {
      for (let x = x0; x < x1; x++, i++) {
        if (covered[i >>> 3] & (1 << (i & 7))) continue;
        if (insideBox && !insideBox(x, y)) continue;
        const cov = paint.at(x, y);
        if (cov > 1e-4) canvas.blend(x, y, bg, cov, paint.blend);
      }
    }
  }
  return true;
}

/** Rasterize shading types 1–7 under the active clip. All types test /BBox
 *  per sample and use /Background for uncovered pattern samples.
 *  Direct sh painting ignores /Background. A missing type 1 function,
 *  singular shading matrix or rejected mesh falls back to mid-gray. */
// NOTE the parameter is the STREAM where there is one: a mesh keeps its vertex
// data there. Widening `RenderSink.shading` did NOT force this signature —
// TypeScript method parameters are BIVARIANT, so an implementor left at the
// narrow `PdfDict` still typechecks and then receives a stream at runtime. The
// same is true of ARITY: an implementor that never grew `pattern` still
// satisfies the interface, so the three of them were updated by hand.
function rasterizeShading(
  canvas: Canvas, doc: Document, shading: PdfDict | PdfStream, ctm: Matrix, paint: Paint,
  pattern: boolean,
): void {
  const dict = isStream(shading) ? shading.dict : shading;
  const [a, b, c, d, e, f] = ctm;
  const det = a * d - b * c;
  if (Math.abs(det) < 1e-12) return;                 // singular CTM → nothing maps

  const r = (o: PdfObject | undefined) => doc.resolve(o);
  const infl = (s: { dict: PdfDict; raw: Uint8Array }) => inflateStream(s as Parameters<typeof inflateStream>[0]);
  const type = resolveNum(doc, dict.get('ShadingType'), 0);
  const csObj = dict.get('ColorSpace');
  const cs = csObj !== undefined ? resolveColorSpace(csObj, r, infl) : localDeviceGray();

  // Paint region: the clip bbox, else the whole canvas (an unclipped `sh` fills it).
  let { x0: ix0, y0: iy0, x1: ix1, y1: iy1 } = paint.bounds(canvas.bounds());
  if (ix1 <= ix0 || iy1 <= iy0) return;

  // /BBox is a COMMON shading entry (32000-1 Table 78) stated in the shading's
  // TARGET space, so it is read once here for EVERY type rather than by any one
  // evaluator — two rules for one entry is how a document comes to be clipped
  // as a gradient and not as a mesh.
  const bb = arrNums(doc, dict.get('BBox'));
  const hasBBox = bb.length >= 4;
  const bx0 = Math.min(bb[0], bb[2]), bx1 = Math.max(bb[0], bb[2]);
  const by0 = Math.min(bb[1], bb[3]), by1 = Math.max(bb[1], bb[3]);
  if (hasBBox) {
    // This rectangle bounds the work. Test pixel centers separately since
    // rotation and shear can leave corners outside the actual shading box.
    let mnx = Infinity, mny = Infinity, mxx = -Infinity, mxy = -Infinity;
    for (const [cx, cy] of [[bx0, by0], [bx1, by0], [bx0, by1], [bx1, by1]]) {
      const px = a * cx + c * cy + e, py = b * cx + d * cy + f;
      if (px < mnx) mnx = px;
      if (px > mxx) mxx = px;
      if (py < mny) mny = py;
      if (py > mxy) mxy = py;
    }
    ix0 = Math.max(ix0, Math.floor(mnx));
    iy0 = Math.max(iy0, Math.floor(mny));
    ix1 = Math.min(ix1, Math.ceil(mxx));
    iy1 = Math.min(iy1, Math.ceil(mxy));
    if (ix1 <= ix0 || iy1 <= iy0) return;
  }

  const bgArr = pattern ? arrNums(doc, dict.get('Background')) : [];
  const bg = bgArr.length ? cs.toRgb(bgArr) : undefined;
  const targetX = (sx: number, sy: number) => (d * sx - c * sy) / det;
  const targetY = (sx: number, sy: number) => (a * sy - b * sx) / det;
  const inBox = (u: number, v: number) => u >= bx0 && u <= bx1 && v >= by0 && v <= by1;

  // Walk each triangle's own bounds. Only a pattern background needs an
  // additional pass over the clipped region.
  if (type >= 4 && type <= 7) {
    const insideBox = hasBBox ? (x: number, y: number) => {
      const sx = x + 0.5 - e, sy = y + 0.5 - f;
      return inBox(targetX(sx, sy), targetY(sx, sy));
    } : undefined;
    const clip = { x0: ix0, y0: iy0, x1: ix1, y1: iy1 };
    if (rasterizeMesh(canvas, doc, shading, ctm, paint, clip, cs, insideBox, bg)) return;
    // Fall through to the mid-gray degrade when the mesh could not be read.
  }
  const coords = arrNums(doc, dict.get('Coords'));
  const fnObj = dict.get('Function');
  // /Matrix maps the DOMAIN into the shading's target space (type 1 only), so a
  // singular one collapses the whole domain onto a line or a point and
  // describes no field — malformed rather than unimplemented, and it takes the
  // same degrade as a type 1 missing the /Function that type requires. It also
  // cannot be inverted: `invert` throws, and `renderCanvas` catches around the
  // whole of `interpret`, so letting that out would cost every operator drawn
  // after the shading rather than the shading alone.
  const mtx = arrNums(doc, dict.get('Matrix'));
  const matrix: Matrix = mtx.length >= 6 ? (mtx.slice(0, 6) as Matrix) : [1, 0, 0, 1, 0, 0];
  const matrixOk = Math.abs(matrix[0] * matrix[3] - matrix[1] * matrix[2]) > 1e-12;
  const supported = (type === 1 && fnObj !== undefined && matrixOk)
    || (type === 2 && coords.length >= 4)
    || (type === 3 && coords.length >= 6);

  let evalShade: ShadingEval;
  if (supported) {
    const dom = arrNums(doc, dict.get('Domain'));
    const fn = fnObj !== undefined ? parseFunction(fnObj, r, infl, doc.loadLimits) : (x: number[]) => x;
    if (type === 1) {
      evalShade = functionEval(fn, cs, invert(matrix), dom.length >= 4 ? dom : [0, 1, 0, 1]);
    } else {
      const t0 = dom.length >= 2 ? dom[0] : 0;
      const t1 = dom.length >= 2 ? dom[1] : 1;
      const ext = r(dict.get('Extend'));
      const ext0 = isArray(ext) && r(ext[0]) === true;
      const ext1 = isArray(ext) && r(ext[1]) === true;
      const lut = shadingLut(fn, cs, t0, t1);
      evalShade = type === 2 ? axialEval(coords, lut, ext0, ext1) : radialEval(coords, lut, ext0, ext1);
    }
  } else {
    evalShade = () => MID_GRAY;                       // degrade: flat mid-gray
  }

  const color: Rgb = [0, 0, 0];
  for (let y = iy0; y < iy1; y++) {
    for (let x = ix0; x < ix1; x++) {
      const cov = paint.at(x, y);
      if (cov <= 1e-4) continue;
      // Device pixel center → shading space via the inverse CTM.
      const sx = x + 0.5 - e, sy = y + 0.5 - f;
      const ux = targetX(sx, sy), uy = targetY(sx, sy);
      // Outside the /BBox nothing is painted at all — not the shading, and not
      // the /Background either, which fills only within the region the box
      // admits.
      if (hasBBox && !inBox(ux, uy)) continue;
      const col = evalShade(ux, uy) ?? bg;
      if (!col) continue;
      color[0] = col[0]; color[1] = col[1]; color[2] = col[2];
      canvas.blend(x, y, color, cov, paint.blend);
    }
  }
}

// ---------- Raster sink ----------

/** RenderSink that composites onto an RGBA canvas. Implements anti-aliased fills
 *  (3sh.2.2), strokes (3sh.2.3), a clip-mask coverage stack (3sh.2.4), affine image
 *  sampling (3sh.2.5), and glyph outlines from embedded TrueType (glyf) and CFF
 *  (Type2 charstrings) fonts, bundled Standard-14 outlines for non-embedded
 *  faces (3sh.3), text clipping, function and mesh shadings, axial and
 *  radial gradients, transparency groups and RGB overprint preview. */
class RasterSink implements RenderSink {
  private paint = new Paint();
  private fillAlpha = 1;
  private strokeAlpha = 1;
  private stack: { paint: Paint; fillAlpha: number; strokeAlpha: number }[] = [];
  private offscreen: {
    canvas: Canvas; saved: Canvas;
    savedPaint: Paint; savedFillAlpha: number; savedStrokeAlpha: number;
  }[] = [];
  /** Active knockout-element sub-buffers: E is the element buffer, G the group
   *  accumulator to merge back into. `null` is a marker pushed when the current
   *  canvas is not a knockout group, so begin/end stay paired. */
  private knockoutStack: ({ E: Canvas; G: Canvas } | null)[] = [];
  private glyphSources = new Map<PdfDict, GlyphSource>();

  constructor(
    private doc: Document, private canvas: Canvas,
    /** Skip every glyph run. `renderPageGraphicsToPng`'s whole difference from
     *  `renderPageToPng`: the HTML fixed-mode `backdrop: 'raster'` layer draws
     *  its text as real HTML spans, so glyphs baked into the backdrop would be
     *  drawn twice, once here and once by the browser with a substituted face. */
    private skipGlyphs = false,
    private requireDecodableImages = false,
  ) {}

  save(): void {
    this.stack.push({ paint: this.paint, fillAlpha: this.fillAlpha, strokeAlpha: this.strokeAlpha });
  }
  restore(): void {
    const s = this.stack.pop();
    if (s) { this.paint = s.paint; this.fillAlpha = s.fillAlpha; this.strokeAlpha = s.strokeAlpha; }
  }

  addClip(path: Path, ctm: Matrix, evenOdd: boolean): void {
    const mask = rasterizeClip(path, ctm, evenOdd, this.canvas.bounds());
    const clip = this.paint.clip ? this.paint.clip.intersect(mask) : mask;
    this.paint = new Paint(clip, this.paint.softMask, this.paint.alpha, this.paint.blend);
  }

  setAlpha(fill: number, stroke: number): void { this.fillAlpha = fill; this.strokeAlpha = stroke; }
  setBlend(mode: BlendMode): void {
    this.paint = new Paint(this.paint.clip, this.paint.softMask, this.paint.alpha, mode);
  }

  clearSoftMask(): void {
    this.paint = new Paint(this.paint.clip, undefined, this.paint.alpha, this.paint.blend);
  }

  clipToStroke(path: Path, ctm: Matrix, style: StrokeStyle): void {
    this.narrowClip(strokeClipMask(path, ctm, style, this.canvas.bounds()));
  }

  clipToGlyphs(infos: readonly TextRunInfo[]): boolean {
    // The UNION of every run's outlines, built as ONE mask. Narrowing per run
    // would INTERSECT them, which for glyphs that do not overlap is empty.
    const polys: Poly[] = [];
    for (const info of infos) polys.push(...glyphRunPolys(info, this.glyphSourceFor(info)));
    // No outline for any glyph in any run — a font we could not parse, or one
    // drawn as placeholder boxes. Clipping to nothing would erase the content,
    // so decline and let the caller paint solid or leave the clip alone.
    if (!polys.length) return false;
    this.narrowClip(polysClipMask(polys, this.canvas.bounds()));
    return true;
  }

  private narrowClip(mask: ClipMask): void {
    const clip = this.paint.clip ? this.paint.clip.intersect(mask) : mask;
    this.paint = new Paint(clip, this.paint.softMask, this.paint.alpha, this.paint.blend);
  }

  beginOffscreen(
    region?: { x0: number; y0: number; x1: number; y1: number },
    opts?: { backdrop?: boolean; knockout?: boolean },
  ): void {
    // Cap a single buffer's area, so a pathological pattern matrix cannot ask
    // for an unbounded allocation.
    const MAX_OFFSCREEN_PIXELS = 4096 * 4096;
    const b = region ?? this.paint.bounds(this.canvas.bounds());
    const wantW = Math.max(1, b.x1 - b.x0), wantH = Math.max(1, b.y1 - b.y0);
    const frame = {
      saved: this.canvas, savedPaint: this.paint,
      savedFillAlpha: this.fillAlpha, savedStrokeAlpha: this.strokeAlpha,
    };
    if (this.offscreen.length >= MAX_OFFSCREEN_DEPTH || wantW * wantH > MAX_OFFSCREEN_PIXELS) {
      // Depth or size cap: push a marker that endOffscreen recognizes and
      // ignores, so the construct degrades instead of allocating further.
      this.offscreen.push({ canvas: this.canvas, ...frame });
      return;
    }
    // Allocate over the requested region, not the page: a small masked logo
    // costs a few KB rather than the ~30 MB a full-page Float32Array takes at
    // scale 4.
    const sub = new Canvas(wantW, wantH);
    sub.originX = b.x0; sub.originY = b.y0;
    if (opts?.backdrop) {
      // Non-isolated group: seed with the backdrop so inner blend modes see the
      // page, and track group-only alpha so composeGroup can subtract the seed
      // back out (§11.4.6). `this.canvas` is still the parent here.
      sub.groupAlpha = new Float32Array(wantW * wantH);
      const par = this.canvas;
      for (let y = 0; y < wantH; y++) {
        const py = b.y0 + y - par.originY;
        if (py < 0 || py >= par.h) continue;
        for (let x = 0; x < wantW; x++) {
          const px = b.x0 + x - par.originX;
          if (px < 0 || px >= par.w) continue;
          const si = (py * par.w + px) * 4;
          const di = (y * wantW + x) * 4;
          sub.data[di]     = par.data[si];
          sub.data[di + 1] = par.data[si + 1];
          sub.data[di + 2] = par.data[si + 2];
          sub.data[di + 3] = par.data[si + 3];
        }
      }
    }
    if (opts?.knockout) {
      // Freeze the group's initial backdrop: transparent (zeros) when isolated,
      // the page seed when non-isolated. Each element sub-buffer is seeded from
      // this, and — non-isolated — the group also needs its own αgn for removal.
      sub.knockoutBackdrop = sub.data.slice();
      if (opts.backdrop && sub.groupAlpha === undefined) sub.groupAlpha = new Float32Array(wantW * wantH);
    }
    this.offscreen.push({ canvas: sub, ...frame });
    this.canvas = sub;
    // Contents render unclipped and at full strength: the outer clip, soft mask,
    // alpha and blend all apply when the buffer composites down, not while it is
    // being filled. A tiling cell in particular lives outside the region it
    // fills, so drawing it through the outer clip would erase it.
    this.paint = new Paint();
    this.fillAlpha = 1; this.strokeAlpha = 1;
  }

  endOffscreen(use: OffscreenUse): void {
    const top = this.offscreen.pop();
    if (!top) return;
    const buf = this.canvas;
    this.canvas = top.saved;
    this.paint = top.savedPaint;
    this.fillAlpha = top.savedFillAlpha;
    this.strokeAlpha = top.savedStrokeAlpha;
    if (buf === top.saved) return;              // depth cap hit: nothing buffered
    if (use.kind === 'softmask') this.applySoftMask(buf, use);
    else if (use.kind === 'tile') this.blitTile(buf, use);
    else this.composeGroup(buf, use);
  }

  beginKnockoutElement(): void {
    const G = this.canvas;
    if (G.knockoutBackdrop === undefined) { this.knockoutStack.push(null); return; }
    // A sub-buffer congruent to the group accumulator, seeded with B0. It tracks
    // element-only alpha (groupAlpha) and geometric shape. The current paint
    // (clip / soft mask / ca) is kept: the element draws in the group's state.
    const E = new Canvas(G.w, G.h);
    E.originX = G.originX; E.originY = G.originY;
    E.data.set(G.knockoutBackdrop);
    E.groupAlpha = new Float32Array(G.w * G.h);
    E.shape = new Float32Array(G.w * G.h);
    this.knockoutStack.push({ E, G });
    this.canvas = E;
  }

  endKnockoutElement(): void {
    const top = this.knockoutStack.pop();
    if (!top) return;
    const { E, G } = top;
    this.canvas = G;
    // Knockout merge (§11.4.8): where the element has shape f, replace the
    // accumulator with the element's result over B0; elsewhere leave it. Worked
    // in premultiplied space so differing alphas compose correctly.
    const shp = E.shape!;
    const n = G.w * G.h;
    for (let i = 0; i < n; i++) {
      const f = shp[i];
      if (f <= 0) continue;
      const gi = i * 4;
      const ea = E.data[gi + 3], ga = G.data[gi + 3];
      const na = (1 - f) * ga + f * ea;
      G.data[gi + 3] = na;
      if (na > 0) {
        G.data[gi]     = ((1 - f) * G.data[gi]     * ga + f * E.data[gi]     * ea) / na;
        G.data[gi + 1] = ((1 - f) * G.data[gi + 1] * ga + f * E.data[gi + 1] * ea) / na;
        G.data[gi + 2] = ((1 - f) * G.data[gi + 2] * ga + f * E.data[gi + 2] * ea) / na;
      }
      if (G.groupAlpha !== undefined) {
        G.groupAlpha[i] = (1 - f) * G.groupAlpha[i] + f * E.groupAlpha![i];
      }
    }
  }

  /** Replicate an offscreen cell across the clip bbox on the pattern lattice.
   *  Past MAX_TILE_BLITS the fill degrades to the cell's mean color — bounded,
   *  and strictly better than the mid-gray it replaces. */
  private blitTile(buf: Canvas, use: Extract<OffscreenUse, { kind: 'tile' }>): void {
    // The tile request carries no paint channel. A clipped stroke also
    // uses fill alpha here, which matters when /CA differs from /ca (lr99).
    const p = this.paintFor('fill');
    const b = p.bounds(this.canvas.bounds());
    if (b.x1 <= b.x0 || b.y1 <= b.y0) return;

    // Device-space step vectors: one XStep / YStep under the pattern matrix.
    const [ma, mb, mc, md] = use.matrix;
    const sxx = ma * use.xstep, sxy = mb * use.xstep;
    const syx = mc * use.ystep, syy = md * use.ystep;
    const stepX = Math.hypot(sxx, sxy), stepY = Math.hypot(syx, syy);
    if (!(stepX >= 0.5) || !(stepY >= 0.5)) { this.fillMean(buf, p, b); return; }

    // Which lattice indices (i,j) can reach the target box? Invert the lattice
    // basis and map the box's corners back into index space. Doing it this way
    // rather than marching i/j from a scalar step is what makes reflected and
    // rotated pattern matrices work — under the PDF y-flip the Y step points
    // up, so a naive forward walk marches away from the region.
    const det = sxx * syy - syx * sxy;
    if (Math.abs(det) < 1e-12) { this.fillMean(buf, p, b); return; }
    let iMin = Infinity, iMax = -Infinity, jMin = Infinity, jMax = -Infinity;
    for (const [cx, cy] of [[b.x0, b.y0], [b.x1, b.y0], [b.x0, b.y1], [b.x1, b.y1]]) {
      const rx = cx - buf.originX, ry = cy - buf.originY;
      const i = (syy * rx - syx * ry) / det;
      const j = (sxx * ry - sxy * rx) / det;
      if (i < iMin) iMin = i; if (i > iMax) iMax = i;
      if (j < jMin) jMin = j; if (j > jMax) jMax = j;
    }
    // Pad by the cell's overhang: a cell larger than its step overlaps neighbors.
    const padI = Math.ceil(buf.w / stepX) + 1;
    const padJ = Math.ceil(buf.h / stepY) + 1;
    const i0 = Math.floor(iMin) - padI, i1 = Math.ceil(iMax) + padI;
    const j0 = Math.floor(jMin) - padJ, j1 = Math.ceil(jMax) + padJ;

    const count = (i1 - i0 + 1) * (j1 - j0 + 1);
    if (!Number.isFinite(count) || count > MAX_TILE_BLITS) { this.fillMean(buf, p, b); return; }

    for (let j = j0; j <= j1; j++) {
      for (let i = i0; i <= i1; i++) {
        const ox = Math.round(buf.originX + i * sxx + j * syx);
        const oy = Math.round(buf.originY + i * sxy + j * syy);
        this.blitAt(buf, ox, oy, p, b);
      }
    }
  }

  /** Source-over one offscreen cell at a device offset, through `p`. */
  private blitAt(
    buf: Canvas, ox: number, oy: number, p: Paint,
    b: { x0: number; y0: number; x1: number; y1: number },
  ): void {
    if (ox >= b.x1 || oy >= b.y1 || ox + buf.w <= b.x0 || oy + buf.h <= b.y0) return;
    for (let y = 0; y < buf.h; y++) {
      const dy = oy + y;
      if (dy < b.y0 || dy >= b.y1) continue;
      for (let x = 0; x < buf.w; x++) {
        const dx = ox + x;
        if (dx < b.x0 || dx >= b.x1) continue;
        const i = (y * buf.w + x) * 4;
        const sa = buf.data[i + 3];
        if (sa <= 0) continue;
        const cov = sa * p.at(dx, dy);
        if (cov <= 1e-4) continue;
        const col: Rgb = [buf.data[i] * 255, buf.data[i + 1] * 255, buf.data[i + 2] * 255];
        this.canvas.blend(dx, dy, col, cov, p.blend);
      }
    }
  }

  /** Budget fallback: flat fill with the cell's alpha-weighted mean color. */
  private fillMean(
    buf: Canvas, p: Paint, b: { x0: number; y0: number; x1: number; y1: number },
  ): void {
    let r = 0, g = 0, bl = 0, aw = 0;
    const n = buf.w * buf.h;
    for (let i = 0; i < n; i++) {
      const a = buf.data[i * 4 + 3];
      r += buf.data[i * 4] * a; g += buf.data[i * 4 + 1] * a; bl += buf.data[i * 4 + 2] * a; aw += a;
    }
    if (aw <= 0) return;
    const col: Rgb = [(r / aw) * 255, (g / aw) * 255, (bl / aw) * 255];
    const cov = aw / n;
    for (let y = b.y0; y < b.y1; y++)
      for (let x = b.x0; x < b.x1; x++) {
        const c = cov * p.at(x, y);
        if (c > 1e-4) this.canvas.blend(x, y, col, c, p.blend);
      }
  }

  /** Composite an offscreen group down: one source-over of the already-flattened
   *  buffer, scaled by group alpha and through the group's blend mode.
   *  Compositing once is exactly what stops overlapping content inside the group
   *  from double-darkening.
   *
   *  A buffer carrying `groupAlpha` was seeded with the backdrop (non-isolated),
   *  so the seed is removed first (ISO 32000-1 §11.4.6):
   *      C = Cn + (Cn − C0)·(α0/αgn − α0)
   *  αgn excludes the outer opacity. In fractionalAlphaRemovalGroupPdf
   *  (9yk), αgn = 0.5 and α0 = 1 give k = 1 before the final 0.5 scale.
   *  C0/α0 is read straight back out of the parent canvas, which is untouched
   *  while the group renders — no separate backdrop copy is kept. */
  private composeGroup(buf: Canvas, use: Extract<OffscreenUse, { kind: 'group' }>): void {
    const p = new Paint(this.paint.clip, this.paint.softMask, use.alpha, use.blend);
    const ga = buf.groupAlpha;
    const par = this.canvas;
    for (let y = 0; y < buf.h; y++) {
      const dy = buf.originY + y;
      for (let x = 0; x < buf.w; x++) {
        const dx = buf.originX + x;
        const i = (y * buf.w + x) * 4;
        let sa = buf.data[i + 3];
        let sr = buf.data[i], sg = buf.data[i + 1], sb = buf.data[i + 2];
        if (ga !== undefined) {
          const agn = ga[y * buf.w + x];
          if (agn <= 0) continue;                  // the group painted nothing here
          const px = dx - par.originX, py = dy - par.originY;
          if (px >= 0 && py >= 0 && px < par.w && py < par.h) {
            const bi = (py * par.w + px) * 4;
            const a0 = par.data[bi + 3];
            // α0 = 0 → k = 0 → C = Cn, which is the isolated answer. Correct:
            // there was no backdrop to remove.
            const k = a0 / agn - a0;
            if (k !== 0) {
              sr = clamp01(sr + (sr - par.data[bi]) * k);
              sg = clamp01(sg + (sg - par.data[bi + 1]) * k);
              sb = clamp01(sb + (sb - par.data[bi + 2]) * k);
            }
          }
          sa = agn;
        }
        if (sa <= 0) continue;
        const cov = sa * p.at(dx, dy);
        if (cov <= 1e-4) continue;
        this.canvas.blend(dx, dy, [sr * 255, sg * 255, sb * 255], cov, p.blend);
      }
    }
  }

  /** Convert an offscreen buffer to a coverage mask and install it in the Paint. */
  private applySoftMask(buf: Canvas, use: Extract<OffscreenUse, { kind: 'softmask' }>): void {
    const data = new Float32Array(buf.w * buf.h);
    const bd = use.backdrop
      ? (0.3 * use.backdrop[0] + 0.59 * use.backdrop[1] + 0.11 * use.backdrop[2]) / 255
      : 0;
    for (let i = 0; i < buf.w * buf.h; i++) {
      const a = buf.data[i * 4 + 3];
      if (use.luminosity) {
        // Luminance over the backdrop where the group is not fully opaque.
        const l = 0.3 * buf.data[i * 4] + 0.59 * buf.data[i * 4 + 1] + 0.11 * buf.data[i * 4 + 2];
        data[i] = l * a + bd * (1 - a);
      } else {
        data[i] = a;                            // /S /Alpha
      }
    }
    const mask = new ClipMask(buf.originX, buf.originY, buf.originX + buf.w, buf.originY + buf.h, data);
    this.paint = new Paint(this.paint.clip, mask, this.paint.alpha, this.paint.blend);
  }

  /** The Paint for one operation, with the right constant alpha selected. */
  private paintFor(kind: 'fill' | 'stroke'): Paint {
    const a = kind === 'fill' ? this.fillAlpha : this.strokeAlpha;
    return new Paint(this.paint.clip, this.paint.softMask, a, this.paint.blend);
  }

  fill(path: Path, ctm: Matrix, color: Rgb, evenOdd: boolean): void {
    const polys = flattenPath(path, ctm);
    if (polys.length) rasterizeFill(this.canvas, polys, color, evenOdd, this.paintFor('fill'));
  }

  stroke(path: Path, ctm: Matrix, color: Rgb, style: StrokeStyle): void {
    rasterizeStroke(this.canvas, path, ctm, color, style, this.paintFor('stroke'));
  }
  image(stream: PdfStream, ctm: Matrix, fillColor: Rgb): void {
    const img = decodeImageRgba(this.doc, stream, fillColor);
    if (img) rasterizeImage(this.canvas, img, ctm, this.paintFor('fill'));
    else if (this.requireDecodableImages) throw new UnsupportedFeatureError('cannot inspect a scan containing an undecodable image');
  }
  /** The cached outline source for a run's font, if it has one. */
  private glyphSourceFor(info: TextRunInfo): GlyphSource | undefined {
    if (!info.fontDict) return undefined;
    let src = this.glyphSources.get(info.fontDict);
    if (!src) { src = buildGlyphSource(this.doc, info.fontDict); this.glyphSources.set(info.fontDict, src); }
    return src;
  }

  glyphRun(info: TextRunInfo): void {
    if (this.skipGlyphs) return;
    rasterizeGlyphRun(this.canvas, info, this.glyphSourceFor(info), this.paintFor('fill'), this.paintFor('stroke'));
  }
  shading(shading: PdfDict | PdfStream, ctm: Matrix, pattern: boolean): void {
    rasterizeShading(this.canvas, this.doc, shading, ctm, this.paintFor('fill'), pattern);
  }
}

/** Draw one shading on transparent pixels. Bounds and the incoming CTM are in
 *  SVG device points. The caller composes the resulting image with its clip. */
export function renderShadingPatch(
  doc: Document, shading: PdfDict | PdfStream, ctm: Matrix, pattern: boolean, area: Rect, dpi: number,
): Uint8Array {
  const [x, y, right, bottom] = area;
  const width = Math.max(1, Math.ceil((right - x) * dpi / 72));
  const height = Math.max(1, Math.ceil((bottom - y) * dpi / 72));
  doc.loadLimits.enforce('maxCanvasPixels', width * height, 'SVG shading patch');
  const sx = width / (right - x), sy = height / (bottom - y);
  const canvas = new Canvas(width, height);
  rasterizeShading(canvas, doc, shading, mul(ctm, [sx, 0, 0, sy, -x * sx, -y * sy]), new Paint(), pattern);
  return canvas.toPng();
}

// ---------- Entry point ----------

/** What the HTML backdrop needs and `ImageOptions` deliberately does not carry,
 *  since `page.ToImage` exposes neither. */
export interface BackdropOptions {
  /** Shared privately across pages of one export. */
  snapshot?: Uint8Array;
  /** Suppress every glyph run (see `renderPageGraphicsToPng`). */
  skipGlyphs: boolean;
  /** Widget appearances to leave undrawn (see `InterpretOptions.hideWidgets`). */
  hideWidgets?: ReadonlySet<PdfDict>;
  /** Bounds used by archive rendering, including for explicit dimensions. @internal */
  archiveBounds?: { limits: LoadLimits; checkBytes: (length: number) => void };
}

interface AppearanceOptions {
  contents?: Uint8Array;
  /** Scan inspection must not identify a skipped image as white paper. */
  requireDecodableImages?: boolean;
  /** Propagate rendering failures to the caller doing forensic comparison. */
  strict?: boolean;
}

/** Encode a finished canvas. The single dispatch point every raster entry
 *  reaches, so no two of them can disagree about what a format means. */
function encodeCanvas(
  canvas: Canvas, opts: ImageOptions, format: ImageFormat, pageNumber: number,
): Uint8Array {
  const mode = opts.mode ?? 'rgb';
  const threshold = opts.threshold ?? DEFAULT_THRESHOLD;
  // A non-rgb mode is opaque by construction — `resolveOutput` has refused it
  // beside a transparent background — so every branch below reads the mode
  // without also having to consider alpha.
  //
  // GIF and BMP take the mode through their EXISTING RGB paths rather than
  // gaining a colour mode of their own: GIF is palettised, so a grey or
  // two-entry palette is exact and free (<= 256 colours pass `quantize`
  // untouched), and BMP has no grey form implemented here, so it writes 24-bit
  // with equal channels — the right picture in a fatter file, which is
  // documented on `ImageOptions.mode` rather than left to be discovered.
  const rgbOfMode = (): Uint8Array =>
    mode === 'rgb' ? canvas.toRgb() : expandGray(canvas, mode, threshold, 3);

  switch (format) {
    case 'png':
      if (mode === 'gray') return encodePng(canvas.w, canvas.h, canvas.toGray(), 'gray');
      // PNG greyscale means 0 = BLACK, the opposite of TIFF bilevel below.
      if (mode === 'bilevel') {
        return encodePng(canvas.w, canvas.h, canvas.toBilevel(threshold, false, opts.dither), 'bilevel');
      }
      return canvas.toPng();
    case 'jpeg':
      // 'bilevel' is refused by `resolveOutput`, so only 'gray' reaches here —
      // and JPEG carries that natively, one component rather than three.
      return encodeJpeg(canvas.w, canvas.h,
        mode === 'gray' ? canvas.toGray() : canvas.toRgb(), mode === 'gray' ? 'gray' : 'rgb',
        opts.quality != null ? { quality: opts.quality } : {});
    case 'bmp':
      // 24-bit BI_RGB has no alpha, so this takes JPEG's answer rather than
      // TIFF's — `resolveOutput` has already refused a transparent background.
      return encodeBmp(canvas.w, canvas.h, rgbOfMode());
    case 'gif':
      // 256 colours, so LOSSY for a photograph — but exact for the flat fills
      // and text a rendered document is mostly made of. Also opaque-only: GIF
      // has index transparency, not an alpha channel, and choosing an index to
      // sacrifice is a decision about the image nobody asked us to make.
      return encodeGif(canvas.w, canvas.h, rgbOfMode());
    case 'webp':
      return encodeWebp(canvas.w, canvas.h,
        mode === 'rgb' ? canvas.toRgba() : expandGray(canvas, mode, threshold, 4), opts.webpExecutable);
    case 'tiff':
      // TIFF, unlike JPEG and BMP, CAN carry alpha, so a transparent
      // background is honoured through an unassociated ExtraSample.
      return encodeTiff([tiffFrameOf(canvas, opts, pageNumber)],
        opts.compression != null ? { compression: opts.compression } : {});
  }
}

/** Gray value below which a pixel goes black under `mode: 'bilevel'`. */
const DEFAULT_THRESHOLD = 128;

/** Expand luminance to equal RGB channels, with opaque alpha if requested. */
function expandGray(canvas: Canvas, mode: ImageMode, threshold: number, channels: 3 | 4): Uint8Array {
  const g = canvas.toGray();
  const samples = new Uint8Array(g.length * channels);
  for (let p = 0; p < g.length; p++) {
    const v = mode === 'bilevel' ? (g[p] < threshold ? 0 : 255) : g[p];
    const offset = p * channels;
    samples[offset] = samples[offset + 1] = samples[offset + 2] = v;
    if (channels === 4) samples[offset + 3] = 255;
  }
  return samples;
}

/**
 * One canvas as the frame shape `tiffencode.ts` consumes.
 *
 * Shared by `encodeCanvas` and `renderPageToTiffFrame` so the single-page and
 * multi-page TIFF paths cannot disagree about what a mode means — which
 * matters here more than usual, because multi-page G4 is the archival and fax
 * interchange this mode exists for and it goes only through the second one.
 *
 * **`onesAreBlack` is true:** a bilevel TIFF declares PhotometricInterpretation
 * 0 (WhiteIsZero), which is what `decodeCcitt` returns and `encodeG4` expects.
 */
function tiffFrameOf(canvas: Canvas, opts: ImageOptions, pageNumber: number): TiffFrame {
  const { w: width, h: height } = canvas;
  if (opts.mode === 'indexed4' || opts.mode === 'indexed8') {
    const bpc = opts.mode === 'indexed4' ? 4 : 8;
    const maxColors = bpc === 4 ? 16 : 256;
    const rgb = canvas.toRgb();
    const mapper = opts.paletteMapper;
    if (!mapper) {
      const { palette, indices } = quantize(rgb, width * height, maxColors);
      return { kind: 'indexed', width, height, bpc, palette, samples: indices };
    }
    const result = mapper({ pageNumber, width, height, rgb, maxColors });
    const label = `TIFF paletteMapper for page ${pageNumber}`;
    if (!result || result.width !== width || result.height !== height)
      throw new TypeError(`${label} must return ${width} by ${height} pixels`);
    const { indices, palette } = result;
    checkTiffFrame({ kind: 'indexed', width, height, bpc, palette, samples: indices }, label);
    // A mapper can recycle its buffers as early as the next progress callback.
    return { kind: 'indexed', width, height, bpc, palette: new Uint8Array(palette), samples: new Uint8Array(indices) };
  }
  if (opts.mode === 'gray') return { width, height, kind: 'gray', samples: canvas.toGray() };
  if (opts.mode === 'bilevel') {
    const samples = opts.bradley
      ? bradleySamples(canvas.toGray(), width, height, opts.bradley)
      : canvas.toBilevel(opts.threshold ?? DEFAULT_THRESHOLD, true, opts.dither);
    return { width, height, kind: 'bilevel', samples };
  }
  return canvas.opaque
    ? { width, height, kind: 'rgb', samples: canvas.toRgb() }
    : { width, height, kind: 'rgba', samples: canvas.toRgba() };
}

/** Which formats cannot carry an alpha channel, and so contradict
 *  `background: 'transparent'`. */
const OPAQUE_ONLY: ReadonlySet<ImageFormat> = new Set<ImageFormat>(['jpeg', 'bmp', 'gif']);

/** Resolve `opts.format`, rejecting anything `encodeCanvas` cannot encode and
 *  any option combination the chosen format cannot honour. Called BEFORE the
 *  render so a refused call does no work. */
function resolveFormat(opts: ImageOptions, background: Rgba): ImageFormat {
  const format = opts.format ?? 'png';
  if (!(IMAGE_FORMATS as readonly string[]).includes(format)) {
    throw new UnsupportedFeatureError(
      `unsupported image format ${JSON.stringify(format)}; ` +
      `supported: ${IMAGE_FORMATS.join(', ')}`);
  }
  if (format === 'webp') requireWebpExecutable(opts.webpExecutable);
  // REFUSE rather than quietly compositing onto white. The composite would
  // return a valid file, which is what makes it worse: the caller's
  // transparency request would vanish with no signal, and `ToImage` returns
  // bytes with no report channel to carry one. Refusing is also the reversible
  // choice — relaxing it later is additive, tightening it would not be.
  if (background[3] < 1 && OPAQUE_ONLY.has(format)) {
    throw new UnsupportedFeatureError(
      `image format ${JSON.stringify(format)} has no alpha channel and cannot ` +
      `honour a transparent or translucent background — use 'png' or 'tiff'`);
  }

  const mode = opts.mode ?? 'rgb';
  if (!(IMAGE_MODES as readonly string[]).includes(mode)) {
    throw new UnsupportedFeatureError(
      `unsupported image mode ${JSON.stringify(mode)}; ` +
      `supported: ${IMAGE_MODES.join(', ')}`);
  }
  const indexed = mode === 'indexed4' || mode === 'indexed8';
  if (indexed && format !== 'tiff')
    throw new UnsupportedFeatureError(`mode '${mode}' requires TIFF output`);
  if (opts.paletteMapper !== undefined) {
    if (!indexed) throw new UnsupportedFeatureError('paletteMapper requires indexed TIFF output');
    if (typeof opts.paletteMapper !== 'function') throw new TypeError('paletteMapper must be a function');
  }
  if (indexed && (opts.compression === 'g3' || opts.compression === 'g4'))
    throw new TypeError(`TIFF compression '${opts.compression}' requires mode: 'bilevel'`);
  const dither = opts.dither;
  if (dither !== undefined && dither !== 'none' && dither !== 'floyd-steinberg')
    throw new UnsupportedFeatureError(`unsupported image dithering ${JSON.stringify(dither)}`);
  if (dither === 'floyd-steinberg' && (mode !== 'bilevel' || (format !== 'png' && format !== 'tiff')))
    throw new UnsupportedFeatureError("dither: 'floyd-steinberg' requires bilevel PNG or TIFF output");
  if (opts.bradley !== undefined) {
    if (mode !== 'bilevel' || format !== 'tiff')
      throw new UnsupportedFeatureError('Bradley thresholding requires bilevel TIFF output');
    if (opts.threshold !== undefined || dither === 'floyd-steinberg')
      throw new UnsupportedFeatureError('Bradley thresholding conflicts with global threshold or dithering');
    opts.bradley = checkedBradley(opts.bradley);
  }
  // JPEG has no bilevel form. Emitting a grey JPEG of thresholded pixels
  // instead returns a plausible-looking file with DCT ringing around every
  // edge — which is the shape this refusal exists to prevent, and the same
  // posture `format` and the transparency rule above already take.
  if (mode === 'bilevel' && format === 'jpeg') {
    throw new UnsupportedFeatureError(
      `image format 'jpeg' has no bilevel form and cannot honour mode: 'bilevel' — ` +
      `use 'tiff' (with compression: 'g4' for CCITT Group 4) or 'png'`);
  }
  // A gray, bilevel or indexed raster has no alpha channel in these encoders. A
  // TiffFrame has no gray+alpha kind and PNG would need colour type 4 — so the
  // combination is refused rather than silently composited, exactly as the
  // opaque formats are above. The reversible direction: relaxing later is
  // additive.
  if (mode !== 'rgb' && background[3] < 1) {
    throw new UnsupportedFeatureError(
      `mode ${JSON.stringify(mode)} carries no alpha channel and cannot honour ` +
      `a transparent or translucent background — use mode: 'rgb'`);
  }
  // Validated even where it is not read, unlike `quality`: an out-of-range
  // threshold makes the whole page one colour, which is a plausible-looking
  // wrong file rather than an obviously broken one.
  const t = opts.threshold;
  if (t !== undefined && (!Number.isInteger(t) || t < 0 || t > 255)) {
    throw new TypeError(
      `ToImage: threshold must be an integer 0..255, got ${JSON.stringify(t)}`);
  }
  return format;
}

/** A caller can retain a Page across Reorder, which replaces its wrapper. */
function currentPageNumber(doc: Document, page: Page, caller: string): number {
  const number = doc.Pages[page.Number - 1]?.Dict === page.Dict ? page.Number
    : doc.Pages.findIndex(p => p.Dict === page.Dict) + 1;
  if (!number) throw new RangeError(`${caller} page is no longer in the document`);
  return number;
}

function backendPixels(backend: RasterBackend, request: RasterRequest): RasterPixels {
  const { width, height } = request;
  const opaque = request.background[3] === 1;
  const stride = 4 * width;
  const result = backend(request);
  if (!result || result.width !== width || result.height !== height || result.stride !== stride)
    throw new TypeError(`raster backend must return ${width} by ${height} pixels with stride ${stride}`);
  const { data } = result;
  if (!(data instanceof Uint8Array) || data.length !== stride * height)
    throw new TypeError('raster backend must return exactly four Uint8Array bytes per pixel');
  // A backend may reuse its buffer as soon as the next progress callback runs.
  const owned = new Uint8Array(data);
  if (opaque) {
    for (let i = 3; i < owned.length; i += 4)
      if (owned[i] !== 255) throw new RangeError('raster backend returned transparency over an opaque background');
  }
  return { width, height, stride, data: owned };
}

/** Resolve the same viewport and limits before either renderer runs. */
function renderSurface(
  doc: Document, page: Page, opts: PixelOptions, o: BackdropOptions & AppearanceOptions,
  background = resolveBackground(opts.background), checkDimensions?: (width: number, height: number) => void,
): Canvas | RasterPixels {
  const backend = opts.backend;
  const box = opts.box ?? 'crop';
  const { matrix, width: w0, height: h0 } = baseMatrix(page, box);

  let sx: number, sy: number;
  if (opts.width != null && opts.height != null) { sx = opts.width / w0; sy = opts.height / h0; }
  else if (opts.width != null) { sx = sy = opts.width / w0; }
  else if (opts.height != null) { sx = sy = opts.height / h0; }
  else { const s = opts.scale ?? 1; sx = s; sy = s; }
  if (backend !== undefined) {
    if (typeof backend !== 'function') throw new TypeError('raster backend must be a function');
    for (const size of [opts.width, opts.height])
      if (size !== undefined && (!Number.isSafeInteger(size) || size <= 0))
        throw new RangeError('raster backend dimensions must be positive safe integers');
    if (![w0, h0, sx, sy].every(v => Number.isFinite(v) && v > 0))
      throw new RangeError('raster backend requires a positive finite viewport and scale');
  }
  if (!Number.isFinite(sx) || sx <= 0) sx = 1;
  if (!Number.isFinite(sy) || sy <= 0) sy = 1;

  const devW = Math.max(1, Math.round(w0 * sx));
  const devH = Math.max(1, Math.round(h0 * sy));
  // Only built-in renders outside archives exempt explicit dimensions.
  const archiveLimits = o.archiveBounds?.limits;
  if (backend || archiveLimits || opts.width == null || opts.height == null)
    doc.loadLimits.enforce('maxCanvasPixels', devW * devH, 'page canvas');
  if (archiveLimits !== doc.loadLimits)
    archiveLimits?.enforce('maxCanvasPixels', devW * devH, 'page archive canvas');
  checkDimensions?.(devW, devH);
  if (backend) {
    const unit = doc.resolve(page.Dict.get('UserUnit')) ?? 1;
    if (typeof unit !== 'number' || !Number.isFinite(unit) || unit <= 0)
      throw new RangeError('raster backend requires a positive finite UserUnit');
    const dpiX = sx * 72 / unit, dpiY = sy * 72 / unit;
    if (!Number.isSafeInteger(devW * devH * 4) || ![dpiX, dpiY].every(v => Number.isFinite(v) && v > 0))
      throw new RangeError('raster backend dimensions or DPI out of range');
    const pageNumber = currentPageNumber(doc, page, 'raster backend');
    return backendPixels(backend, {
      pdf: o.snapshot?.slice() ?? doc.rasterSnapshot().pdf, pageNumber, dpiX, dpiY,
      width: devW, height: devH, box, background: [...background], annotations: opts.annotations ?? true,
    });
  }
  const device = mul(matrix, [sx, 0, 0, sy, 0, 0]);

  const canvas = new Canvas(devW, devH, background);
  const sink = new RasterSink(doc, canvas, o.skipGlyphs, o.requireDecodableImages);
  try {
    interpret(doc, page, device, sink,
      { annotations: opts.annotations, hideWidgets: o.hideWidgets, contents: o.contents, strict: o.strict });
  } catch (caught) { rethrowLimit(caught);
    if (o.strict) throw caught;
    // Degrade: whatever composited before the failure still renders.
  }
  return canvas;
}

/** Retain the float canvas for built-in rendering. Only encoded backend
 *  output needs conversion to the encoders' shared working representation. */
function renderCanvas(
  doc: Document, page: Page, opts: ImageOptions, o: BackdropOptions & AppearanceOptions,
  background = resolveBackground(opts.background), checkDimensions?: (width: number, height: number) => void,
): Canvas {
  const { bradley } = opts;
  const surface = renderSurface(doc, page, opts, o, background, bradley ? (width, height) => {
    doc.loadLimits.enforce('maxCanvasPixels', width * height, 'Bradley TIFF canvas');
    checkBradleySize(bradley, width, height);
    checkDimensions?.(width, height);
  } : checkDimensions);
  if (surface instanceof Canvas) return surface;
  const canvas = new Canvas(surface.width, surface.height, background[3] === 1 ? WHITE : TRANSPARENT);
  for (let i = 0; i < surface.data.length; i++) canvas.data[i] = surface.data[i] / 255;
  return canvas;
}

/** @internal Render and convert at the same checkpoints for both page APIs. */
export function* renderPageToPixelsSteps(
  doc: Document, page: Page, opts: PixelOptions, context: OperationContext,
): OperationSteps<RasterPixels> {
  const surface = renderSurface(doc, page, opts, { skipGlyphs: false });
  yield context.progress('render', 1, 1, page.Number);
  const pixels = surface instanceof Canvas
    ? { width: surface.w, height: surface.h, stride: surface.w * 4, data: surface.toRgba() }
    : surface;
  yield context.progress('pixels', 1, 1, page.Number);
  return pixels;
}

function renderPage(
  doc: Document, page: Page, opts: ImageOptions, o: BackdropOptions,
): Uint8Array {
  return runOperation('ToImage', opts, (context) => renderPageSteps(doc, page, opts, o, context));
}

function* renderPageSteps(
  doc: Document, page: Page, options: ImageOptions, o: BackdropOptions, context: OperationContext,
  resolvedBackground?: Rgba,
): OperationSteps<Uint8Array> {
  // Progress callbacks can edit the caller's options between rendering and
  // encoding. Both stages must use the settings validated here.
  const opts = { ...options };
  const background = resolvedBackground ?? resolveBackground(opts.background);
  const format = resolveFormat(opts, background);
  const pageNumber = opts.paletteMapper ? currentPageNumber(doc, page, 'paletteMapper') : page.Number;
  const bounds = o.archiveBounds;
  const canvas = renderCanvas(doc, page, opts, o, background,
    bounds && format === 'bmp' ? (width, height) => bounds.checkBytes(bmpFileSize(width, height)) : undefined);
  yield context.progress('render', 1, 1, page.Number);
  const result = encodeCanvas(canvas, opts, format, pageNumber);
  yield context.progress('encode', 1, 1, page.Number);
  return result;
}

/** Render the selected pages as one TIFF. The same mode and compression
 *  apply to every frame, even when their pixel dimensions differ.
 *  Set mode to 'bilevel' for either fax compression. Use 'lzw' or
 *  'packbits' with any supported mode. */
export interface TiffExportOptions
  extends Omit<ImageOptions, 'format' | 'quality' | 'webpExecutable'> {
  /** One-based page numbers or a range such as "1-5,8,12-". Omit to use
   *  every page. Both forms select unique pages in document order.
   *  An empty selection is invalid. */
  pages?: number[] | string;
}

/** Render every page to an individual image in document order. The
 *  built-in renderer uses explicit canvas dimensions derived from `maxSize`.
 *  A custom backend or Bradley rendering enforces `maxCanvasPixels` per image.
 *  Budget memory for the full array of encoded results. */
export interface ThumbnailOptions extends Omit<ImageOptions, 'scale' | 'width' | 'height'> {
  /** Positive safe integer in pixels. The longest edge equals this bound,
   *  including enlargement; the other rounds to at least one pixel. */
  maxSize: number;
}

export function renderDocumentToThumbnails(doc: Document, opts: ThumbnailOptions): Uint8Array[] {
  return runOperation('ToThumbnails', opts, context => renderDocumentToThumbnailsSteps(doc, opts, context));
}

export function renderDocumentToThumbnailsAsync(doc: Document, opts: ThumbnailOptions): Promise<Uint8Array[]> {
  return runOperationAsync('ToThumbnails', opts, context => renderDocumentToThumbnailsSteps(doc, opts, context));
}

/** Preflight every viewport before rendering; both runners drive the same work. */
function* renderDocumentToThumbnailsSteps(
  doc: Document, options: ThumbnailOptions, context: OperationContext,
): OperationSteps<Uint8Array[]> {
  const opts = { ...options };
  const maxSize = opts.maxSize;
  if (!Number.isSafeInteger(maxSize) || maxSize < 1)
    throw new TypeError('ToThumbnails: maxSize must be a positive safe integer');
  const background = resolveBackground(opts.background);
  const format = resolveFormat(opts, background);
  // The TIFF encoder normally checks this after rendering its first frame.
  // Here the contract includes refusing incompatible output on an empty PDF.
  if (format === 'tiff' && (opts.compression === 'g3' || opts.compression === 'g4') && opts.mode !== 'bilevel')
    throw new TypeError(`ToThumbnails: compression '${opts.compression}' requires mode: 'bilevel'`);

  const batch = opts.backend && doc.Pages.length ? doc.rasterSnapshot() : undefined;
  const source = batch?.source ?? doc;
  const fitted = source.Pages.map(page => fitThumbnail(page, maxSize, opts.box ?? 'crop', 'ToThumbnails'));

  const images: Uint8Array[] = [];
  const render = { skipGlyphs: false, snapshot: batch?.pdf };
  for (const { page, width, height } of fitted) {
    images.push(yield* renderPageSteps(source, page, { ...opts, width, height }, render, context, background));
  }
  return images;
}

/** Fit a displayed page to a square pixel bound before allocating a canvas. */
export function fitThumbnail(page: Page, maxSize: number, box: 'crop' | 'media', operation: string) {
  const { width, height } = baseMatrix(page, box);
  if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0)
    throw new TypeError(`${operation}: page ${page.Number} has an invalid viewport`);
  // Divide before multiplying so a finite point dimension cannot overflow.
  const fittedWidth = width >= height ? maxSize : Math.max(1, Math.round((width / height) * maxSize));
  const fittedHeight = height >= width ? maxSize : Math.max(1, Math.round((height / width) * maxSize));
  // The renderer falls back to scale 1 on an infinite scale, which would break the bound.
  if (!Number.isFinite(fittedWidth / width) || !Number.isFinite(fittedHeight / height))
    throw new TypeError(`${operation}: page ${page.Number} has an unrenderable viewport`);
  return { page, box, width: fittedWidth, height: fittedHeight };
}

/** Render the already fitted dimensions to opaque RGB without a round trip through PNG. */
export function renderThumbnailRgb(doc: Document, fitted: ReturnType<typeof fitThumbnail>, annotations: boolean) {
  const { page, box, width, height } = fitted;
  const canvas = renderCanvas(doc, page, { box, width, height, annotations }, { skipGlyphs: false });
  return { width: canvas.w, height: canvas.h, rgb: canvas.toRgb() };
}

/** Render one page to the frame shape `tiffencode.ts` consumes.
 *
 *  Separate from `renderPage` because a multi-page TIFF needs the SAMPLES of
 *  each page rather than a finished single-page file — there is no way to
 *  concatenate encoded TIFFs, so the frames must reach one `encodeTiff` call. */
function renderPageToTiffFrame(
  doc: Document, page: Page, opts: ImageOptions, background: Rgba, snapshot?: Uint8Array,
): TiffFrame {
  const canvas = renderCanvas(doc, page, opts, { skipGlyphs: false, snapshot }, background);
  // Through the SAME frame builder `encodeCanvas` uses, so the single-page and
  // multi-page TIFF paths cannot disagree about what a mode means. This is the
  // path multi-page G4 goes through, which is the archival and fax interchange
  // the mode exists for.
  return tiffFrameOf(canvas, opts, page.Number);
}

/** Render a page selection to ONE multi-page TIFF — the entry that makes this
 *  format useful for archival and fax pipelines, which the per-page encoder
 *  alone does not. */
export function renderDocumentToTiff(
  doc: Document, opts: TiffExportOptions = {},
): Uint8Array {
  return runOperation('ToTiff', opts, (context) => renderDocumentToTiffSteps(doc, opts, context));
}

export function renderDocumentToTiffAsync(doc: Document, opts: TiffExportOptions = {}): Promise<Uint8Array> {
  return runOperationAsync('ToTiff', opts, (context) => renderDocumentToTiffSteps(doc, opts, context));
}

/** Shared selected-page pipeline; rendering/encoding within one frame is atomic. @internal */
export function* renderDocumentToTiffSteps(
  doc: Document, opts: TiffExportOptions, context: OperationContext,
): OperationSteps<Uint8Array> {
  const pages = resolvePages(opts.pages, doc.Pages.length);
  // `resolvePages([])` is legally empty, and `encodeTiff` would then refuse in
  // terms of itself — an internal the caller never called. The mistake is a
  // selection that matched nothing, so it is reported as one.
  if (pages.length === 0)
    throw new TypeError('ToTiff: the page selection is empty; at least one page is required');

  const background = resolveBackground(opts.background);
  const frameOptions: ImageOptions = { ...opts, format: 'tiff' };
  resolveFormat(frameOptions, background);
  const frames: TiffFrame[] = [];
  const batch = frameOptions.backend ? doc.rasterSnapshot() : undefined;
  const source = batch?.source ?? doc;
  for (const n of pages) {
    frames.push(renderPageToTiffFrame(source, source.Pages[n - 1], frameOptions, background, batch?.pdf));
    yield context.progress('render', frames.length, pages.length, n);
  }
  const result = encodeTiff(frames, frameOptions.compression != null ? { compression: frameOptions.compression } : {});
  yield context.progress('encode', 1, 1);
  return result;
}

/** Render one page in the requested ImageOptions.format, defaulting to PNG.
 *  The historical function name predates the additional encoders. */
export function renderPageToPng(
  doc: Document, page: Page, opts: ImageOptions = {}, archiveBounds?: BackdropOptions['archiveBounds'],
  snapshot?: Uint8Array,
): Uint8Array {
  return renderPage(doc, page, opts, { skipGlyphs: false, archiveBounds, snapshot });
}

export function renderPageToPngAsync(doc: Document, page: Page, opts: ImageOptions = {}): Promise<Uint8Array> {
  return runOperationAsync('ToImage', opts, (context) => renderPageToPngSteps(doc, page, opts, context));
}

/** @internal The format follows ImageOptions despite the historical PNG name. */
export function* renderPageToPngSteps(
  doc: Document, page: Page, opts: ImageOptions, context: OperationContext,
): OperationSteps<Uint8Array> {
  return yield* renderPageSteps(doc, page, opts, { skipGlyphs: false }, context);
}

/** The backdrop entry `htmlfixed.ts` uses for BOTH raster kinds — the one place
 *  that can hide converted form widgets from a rendered page, which is what
 *  lets `forms: true` work with `backdrop: 'page'` where Go declines. */
export function renderPageBackdropToPng(
  doc: Document, page: Page, opts: ImageOptions, o: BackdropOptions,
): Uint8Array {
  return renderPage(doc, page, opts, o);
}

/** Render one page's GRAPHICS to a PNG, with every glyph run suppressed.
 *
 *  Exists for `htmlfixed.ts`'s `backdrop: 'raster'`, which pairs this with real
 *  HTML text spans — the same reason `renderFormToRgba` below exists for
 *  `svgembed.ts`. `ImageOptions` gains nothing and `page.ToImage` is unchanged.
 *
 *  **Note:** `interpret` composites annotation `/AP` streams, so a `/FreeText`
 *  annotation's glyphs are suppressed here too — and emitted as spans by the
 *  caller, so the two layers stay consistent. That is why the suppression lives
 *  in the sink and not in a pre-pass over page content, which would miss them. */
export function renderPageGraphicsToPng(
  doc: Document, page: Page, opts: ImageOptions = {}): Uint8Array {
  return renderPage(doc, page, opts, { skipGlyphs: true });
}

/** Render `page` at `scale` and crop to the page-space `region`, as an RGB PNG.
 *  Undefined when the region lies off the page.
 *
 *  For `aialttext.ts`, which describes a figure that draws no image (a vector
 *  chart) by showing the model the part of the page it occupies. The region is
 *  mapped through the SAME device matrix the canvas was drawn with, so `/Rotate`
 *  and an offset CropBox need no special case. */
export function renderPageRegionToPng(doc: Document, page: Page, region: Rect, scale: number): Uint8Array | undefined {
  return pageRegionRenderer(doc, page, scale)(region);
}

/** A page rendered to opaque 8-bit RGB at `scale` (pixels per point), with
 *  the page-space → pixel matrix the render used — `renderCanvas`'s own
 *  composition, so a caller mapping pixels back to the page cannot disagree
 *  with where they were drawn. For graphical and signature comparison. */
export function renderPageRgb(
  doc: Document, page: Page, scale: number, annotations = true, appearance?: AppearanceOptions,
): { width: number; height: number; rgb: Uint8Array; device: Matrix } {
  const canvas = renderCanvas(doc, page, { scale, annotations }, { skipGlyphs: false, ...appearance });
  const device = mul(baseMatrix(page, 'crop').matrix, [scale, 0, 0, scale, 0, 0]);
  return { width: canvas.w, height: canvas.h, rgb: canvas.toRgb(), device };
}

/** {@link renderPageRegionToPng} for many regions of one page: the page is
 *  rendered ONCE, on the first call, and every region is cropped from that
 *  canvas (`u0ec`). `GenerateAltText` asks for one crop per image-less
 *  figure, and a page holding several used to be rendered once per figure. */
export function pageRegionRenderer(doc: Document, page: Page, scale: number): (region: Rect, sizePt?: { width: number; height: number }) => Uint8Array | undefined {
  let canvas: ReturnType<typeof renderCanvas> | undefined;
  let rgb: Uint8Array | undefined;
  const device = mul(baseMatrix(page, 'crop').matrix, [scale, 0, 0, scale, 0, 0]);
  return (region, sizePt) => {
    canvas ??= renderCanvas(doc, page, { scale }, { skipGlyphs: false });
    return cropToPng(canvas, () => (rgb ??= canvas!.toRgb()), device, region, sizePt);
  };
}

function cropToPng(
  canvas: { w: number; h: number }, rgbOf: () => Uint8Array, device: Matrix, region: Rect,
  sizePt?: { width: number; height: number },
): Uint8Array | undefined {
  const pts = [
    apply(device, region[0], region[1]), apply(device, region[2], region[1]),
    apply(device, region[0], region[3]), apply(device, region[2], region[3]),
  ];
  const x0 = Math.max(0, Math.floor(Math.min(...pts.map((p) => p[0]))));
  const y0 = Math.max(0, Math.floor(Math.min(...pts.map((p) => p[1]))));
  const x1 = Math.min(canvas.w, Math.ceil(Math.max(...pts.map((p) => p[0]))));
  const y1 = Math.min(canvas.h, Math.ceil(Math.max(...pts.map((p) => p[1]))));
  if (x1 <= x0 || y1 <= y0) return undefined;
  const rgb = rgbOf();
  const w = x1 - x0, h = y1 - y0;
  const out = new Uint8Array(w * h * 3);
  for (let y = 0; y < h; y++) out.set(rgb.subarray(((y0 + y) * canvas.w + x0) * 3, ((y0 + y) * canvas.w + x1) * 3), y * w * 3);
  return encodePng(w, h, out, 'rgb', sizePt);
}

/** Rasterize one Form XObject to straight-alpha sRGB RGBA, top-down, mapping
 *  its /BBox onto exactly devW x devH pixels. Unpainted area is transparent.
 *
 *  Exists for svgembed.ts's SvgRasterSink: an SVG <filter> has no PDF
 *  equivalent, so the filtered subtree is flattened to pixels and the primitive
 *  graph runs over them. Driven over a SCRATCH page -- never added to the page
 *  tree, so Save's mark-sweep drops it and the form with it.
 *
 *  Never throws: whatever composited before a failure still comes back, which
 *  is renderPageToPng's contract too. */
export function rasterizeFormRgba(
  doc: Document, form: PdfStream, devW: number, devH: number,
): ImageRgba {
  const w = Math.max(1, Math.floor(devW)), h = Math.max(1, Math.floor(devH));
  const raw = arrNums(doc, form.dict.get('BBox'));
  const bb = raw.length === 4 ? raw : [0, 0, 1, 1];
  const bx = Math.min(bb[0], bb[2]), by = Math.min(bb[1], bb[3]);
  const bw = Math.abs(bb[2] - bb[0]) || 1, bh = Math.abs(bb[3] - bb[1]) || 1;
  const sx = w / bw, sy = h / bh;

  // The scratch page is the form's BBox scaled to the raster: MediaBox
  // [0,0,w,h] means baseMatrix's flip is the only y handling needed, and the
  // `cm` below is a pure scale-and-shift in PDF's own y-up space.
  const fref = doc.allocObject(form);
  const res: PdfDict = new Map<string, PdfObject>([
    ['XObject', new Map<string, PdfObject>([['Fm0', fref]])],
  ]);
  const content = `${sx} 0 0 ${sy} ${-bx * sx} ${-by * sy} cm\n/Fm0 Do`;
  const pageDict: PdfDict = new Map<string, PdfObject>([
    ['Type', name('Page')],
    ['MediaBox', [0, 0, w, h]],
    ['Resources', res],
    ['Contents', doc.allocObject({
      kind: 'stream', dict: new Map<string, PdfObject>(), raw: enc(content),
    })],
  ]);
  const page = new Page(doc, pageDict, 1);

  const canvas = new Canvas(w, h);
  try {
    interpret(doc, page, baseMatrix(page, 'media').matrix, new RasterSink(doc, canvas));
  } catch (caught) { rethrowLimit(caught);
    // Degrade: whatever composited before the failure still comes back.
  }

  const out = new Uint8Array(w * h * 4);
  for (let i = 0; i < w * h * 4; i++) {
    const v = canvas.data[i];
    out[i] = Math.round((v < 0 ? 0 : v > 1 ? 1 : v) * 255);
  }
  return { w, h, data: out };
}
