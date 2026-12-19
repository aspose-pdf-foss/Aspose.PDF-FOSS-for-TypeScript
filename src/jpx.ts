// JPEG 2000 (JPXDecode) decoder — ISO/IEC 15444-1.
// Parse the codestream markers and orchestrate the decode pipeline.

import { PdfParseError, UnsupportedFeatureError } from './errors.js';
import { LoadLimits } from './loadlimits.js';
import { readJp2, resolveChannels } from './jp2.js';
import { JpxSamples } from './jpxsamples.js';
import { HeaderFragments, PpmReader, readProgressions, type ProgressionVolume } from './jpxheaders.js';
import { HeaderParams, type CodingStyle, type ComponentParams, type QuantSpec } from './jpxparams.js';
import { decodeTier2, type ResolutionCoded } from './jpxt2.js';
import { decodeCodeBlock } from './jpxt1.js';
import { inverseDwt, ResolutionSpec, Subband } from './jpxwavelet.js';

/** Per-decode progress, available even when a short packet throws. Byte counts
 * start at SOC and Tier-1 counts both MQ and raw segment bytes. @internal */
export class JpxWork {
  markers = 0;
  markerBytes = 0;
  packets = 0;
  packetBytes = 0;
  tier1Bytes = 0;
  coefficientVisits = 0;
}

export interface ComponentSpec { precision: number; signed: boolean; xrSiz: number; yrSiz: number }
export type { CodingStyle, QuantSpec } from './jpxparams.js';
interface ImageGrid {
  xsiz: number; ysiz: number; xosiz: number; yosiz: number;
  xtsiz: number; ytsiz: number; xtosiz: number; ytosiz: number;
  columns: number; rows: number;
}
interface TileIndex {
  x0: number; y0: number; x1: number; y1: number;
  parts: TilePart[];
  partCount: number;
}
export interface Tile extends TileIndex {
  cod: CodingStyle;
  params: ComponentParams[];
  progressions: ProgressionVolume[];
}
export interface TilePart {
  data: Uint8Array;
  headers?: Uint8Array;
  progressions: ProgressionVolume[];
  /** Tile-part payload capacity from Psot or EOC. Never used for allocation. */
  byteLimit: number;
}
export interface Codestream extends ImageGrid {
  comps: ComponentSpec[];
  cod: CodingStyle;
  qcd: QuantSpec;
  tiles: Tile[];
}

const u32 = (b: Uint8Array, p: number) => ((b[p] << 24) | (b[p + 1] << 16) | (b[p + 2] << 8) | b[p + 3]) >>> 0;
const u16 = (b: Uint8Array, p: number) => (b[p] << 8) | b[p + 1];

/** Unwrap a JP2 box container to its jp2c codestream; pass a bare codestream through. */
export function extractCodestream(buf: Uint8Array): Uint8Array {
  return readJp2(buf).codestream;
}

/** Parse the main header and index tile-parts by Isot and TPsot. */
export function parseCodestream(buf: Uint8Array, limits: LoadLimits = LoadLimits.defaults, work?: JpxWork): Codestream {
  if (!(buf.length >= 2 && buf[0] === 0xff && buf[1] === 0x4f)) throw new PdfParseError('JPX: missing SOC marker');
  let p = 2;
  if (work) { work.markers++; work.markerBytes = p; }
  let siz: ImageGrid | undefined;
  const comps: ComponentSpec[] = [];
  const main = new HeaderParams();
  const index: (TileIndex & { header: HeaderParams })[] = [];
  let tileCount = 0, payloadBytes = 0;
  let sotStart = -1, psot = 0, tileIndex = 0, partIndex = 0;
  const mainProgressions: ProgressionVolume[] = [];
  let partProgressions: ProgressionVolume[] = [];
  let ppm: HeaderFragments | undefined, ppt: HeaderFragments | undefined;
  let packed: PpmReader | undefined;

  while (p + 2 <= buf.length) {
    const markerPos = p;
    const m = u16(buf, p); p += 2;
    if (work) { work.markers++; work.markerBytes = p - payloadBytes; }
    if (m === 0xffd9) break; // EOC
    if (m === 0xff93) { // SOD
      if (!siz || sotStart < 0) throw new PdfParseError('JPX: SOD without SOT', markerPos);
      let end = buf.length;
      let byteLimit: number;
      if (psot > 0) {
        byteLimit = sotStart + psot - p;
        if (byteLimit < 0) throw new PdfParseError('JPX: short tile-part length', sotStart);
        end = Math.min(buf.length, sotStart + psot);
      } else {
        for (let i = p; i + 1 < buf.length; i++) {
          if (buf[i] === 0xff && buf[i + 1] === 0xd9) { end = i; break; }
        }
        // Psot=0 extends to EOC. Only a missing EOC leaves the end unknown.
        byteLimit = end === buf.length ? Infinity : end - p;
      }
      index[tileIndex].parts[partIndex] = {
        data: buf.subarray(p, end), byteLimit, progressions: partProgressions,
        headers: packed?.next() ?? ppt?.join(),
      };
      payloadBytes += end - p;
      p = end;
      sotStart = -1;
      if (p + 2 > buf.length || u16(buf, p) !== 0xff90) break;
      continue;
    }
    if (p + 2 > buf.length) break;
    const len = u16(buf, p);
    if (len < 2 || len > buf.length - p) throw new PdfParseError('JPX: invalid marker length', markerPos);
    const seg = buf.subarray(p + 2, p + len);
    p += len;
    if (work) work.markerBytes = p - payloadBytes;

    switch (m) {
      case 0xff51: { // SIZ
        if (siz || seg.length < 36) throw new PdfParseError('JPX: invalid SIZ', markerPos);
        const xsiz = u32(seg, 2), ysiz = u32(seg, 6), xosiz = u32(seg, 10), yosiz = u32(seg, 14);
        const xtsiz = u32(seg, 18), ytsiz = u32(seg, 22), xtosiz = u32(seg, 26), ytosiz = u32(seg, 30);
        const csiz = u16(seg, 34);
        // (ibzo.3) The image area, from SIZ, before anything else is read. It
        // bounds the tile grid too. Validate that the first tile contains
        // the image origin so every tile holds at least one pixel.
        limits.enforce('maxImagePixels', Math.max(0, xsiz - xosiz) * Math.max(0, ysiz - yosiz), 'JPX image');
        if (xsiz <= xosiz || ysiz <= yosiz || !csiz || seg.length < 36 + 3 * csiz)
          throw new PdfParseError('JPX: invalid component geometry', markerPos);
        if (xtosiz > xosiz || ytosiz > yosiz || xtosiz + xtsiz <= xosiz || ytosiz + ytsiz <= yosiz)
          throw new PdfParseError('JPX: invalid tile grid', markerPos);
        if (csiz > 4) throw new UnsupportedFeatureError(`JPX: ${csiz} components (>4) unsupported`);
        for (let i = 0; i < csiz; i++) {
          const ssiz = seg[36 + i * 3], xr = seg[37 + i * 3], yr = seg[38 + i * 3];
          if (!xr || !yr) throw new PdfParseError('JPX: invalid component sampling', markerPos);
          const precision = (ssiz & 0x7f) + 1;
          if (precision > 16) throw new UnsupportedFeatureError(`JPX: ${precision}-bit components unsupported`);
          if (Math.ceil(xsiz / xr) <= Math.ceil(xosiz / xr) || Math.ceil(ysiz / yr) <= Math.ceil(yosiz / yr))
            throw new PdfParseError('JPX: empty component grid', markerPos);
          comps.push({ precision, signed: (ssiz & 0x80) !== 0, xrSiz: xr, yrSiz: yr });
        }
        const columns = Math.ceil((xsiz - xtosiz) / xtsiz), rows = Math.ceil((ysiz - ytosiz) / ytsiz);
        if (columns * rows > 65535) throw new PdfParseError('JPX: too many tiles', markerPos);
        siz = { xsiz, ysiz, xosiz, yosiz, xtsiz, ytsiz, xtosiz, ytosiz, columns, rows };
        break;
      }
      case 0xff52: // COD
      case 0xff53: // COC
      case 0xff5c: // QCD
      case 0xff5d: // QCC
      case 0xff5e: { // RGN
        if (sotStart >= 0 && partIndex !== 0)
          throw new PdfParseError('JPX: coding parameters outside first tile-part', markerPos);
        const header = sotStart < 0 ? main : index[tileIndex].header;
        header.read(m, seg, comps.length, markerPos);
        break;
      }
      case 0xff5f: { // POC
        if (!main.cod) throw new PdfParseError('JPX: POC before COD', markerPos);
        const volumes = sotStart < 0 ? mainProgressions : partProgressions;
        volumes.push(...readProgressions(seg, comps.length));
        break;
      }
      case 0xff60: // PPM
        if (sotStart >= 0) throw new PdfParseError('JPX: PPM outside main header', markerPos);
        (ppm ??= new HeaderFragments('PPM')).add(seg);
        break;
      case 0xff61: // PPT
        if (sotStart < 0) throw new PdfParseError('JPX: PPT outside tile-part header', markerPos);
        if (packed) throw new PdfParseError('JPX: conflicting PPM and PPT headers', markerPos);
        (ppt ??= new HeaderFragments('PPT')).add(seg);
        break;
      case 0xff90: { // SOT
        if (!siz || !main.cod || !main.qcd || sotStart >= 0 || seg.length !== 8)
          throw new PdfParseError('JPX: invalid SOT', markerPos);
        tileIndex = u16(seg, 0);
        if (tileIndex >= siz.columns * siz.rows) throw new PdfParseError('JPX: invalid tile index', markerPos);
        if (ppm && !packed) packed = new PpmReader(ppm.join());
        ppt = undefined;
        partProgressions = [];
        partIndex = seg[6];
        const count = seg[7];
        let tile = index[tileIndex];
        if (!tile) {
          const tx = siz.xtosiz + (tileIndex % siz.columns) * siz.xtsiz;
          const ty = siz.ytosiz + Math.floor(tileIndex / siz.columns) * siz.ytsiz;
          tile = index[tileIndex] = {
            x0: Math.max(siz.xosiz, tx), y0: Math.max(siz.yosiz, ty),
            x1: Math.min(siz.xsiz, tx + siz.xtsiz), y1: Math.min(siz.ysiz, ty + siz.ytsiz),
            parts: [], partCount: 0, header: new HeaderParams(),
          };
          tileCount++;
        }
        if (tile.parts[partIndex]) throw new PdfParseError('JPX: duplicate tile-part index', markerPos);
        if (count && tile.partCount && count !== tile.partCount)
          throw new PdfParseError('JPX: inconsistent tile-part count', markerPos);
        if (count) tile.partCount = count;
        if (partIndex === 255 || (tile.partCount && (partIndex >= tile.partCount || tile.parts.length > tile.partCount)))
          throw new PdfParseError('JPX: invalid tile-part index', markerPos);
        sotStart = markerPos;
        psot = u32(seg, 2);
        break;
      }
      default: break; // COM/CRG/TLM/PLM/PLT ...
    }
  }

  if (!siz || !main.cod || !main.qcd || sotStart >= 0 || tileCount !== siz.columns * siz.rows)
    throw new PdfParseError('JPX: missing SIZ/COD/QCD/tile data');
  packed?.finish();
  const tiles: Tile[] = [];
  for (const { header, ...tile } of index) {
    const { cod, params } = header.resolve(main, comps.length);
    if (cod.mct && comps.slice(0, 3).some(c => c.xrSiz !== comps[0].xrSiz || c.yrSiz !== comps[0].yrSiz))
      throw new UnsupportedFeatureError('JPX: MCT with unequal component grids unsupported');
    let progressions: ProgressionVolume[] = [];
    tile.partCount ||= tile.parts.length;
    for (let i = 0; i < tile.partCount; i++) {
      const part = tile.parts[i];
      if (!part) throw new PdfParseError(`JPX: missing tile-part ${i}`);
      for (const volume of part.progressions) progressions.push(volume);
    }
    if (!progressions.length) progressions = mainProgressions;
    const levels = Math.max(...params.map(p => p.coding.levels));
    if (progressions.some(v => v.endLayer > cod.layers || v.endRes > levels + 1))
      throw new PdfParseError('JPX: invalid POC range for tile');
    tiles.push({ ...tile, cod, params, progressions });
  }
  return { ...siz, comps, cod: main.cod, qcd: main.qcd, tiles };
}

// ---------- Decode pipeline ----------

/** Options for a single call to `ImageInfo.DecodeJpx()`. */
export interface JpxDecodeOptions {
  /** Keep completed packets when the last tile-part ends inside a packet.
   *  Defaults to false. Invalid structure and resource limits still apply. */
  recover?: boolean;
}

/** Where decoding stopped in a truncated JPEG 2000 tile. */
export interface JpxRecovery {
  /** Part of the discarded packet that ran out of bytes. */
  reason: 'truncated-header' | 'truncated-body';
  /** Complete packets in the affected tile, including empty packets. */
  completePackets: number;
  /** Expected packet count for the entire affected tile. */
  totalPackets: number;
  /** Bytes before the discarded packet across this tile's SOD payloads.
   *  Excludes tile-part headers and separately packed packet headers. */
  packetOffset: number;
}

/** JPEG 2000 samples before PDF colour conversion and mask composition.
 *  Dimensions come from the codestream. A partial result keeps the full grid. */
export interface JpxImage {
  width: number;
  height: number;
  /** Number of interleaved colour channels, excluding any opacity. */
  comps: number;
  /** Interleaved 8-bit colour samples in mapped channel order, starting at
   *  the top left. Length is `width * height * comps`. Associated samples
   *  remain premultiplied. */
  data: Uint8Array;
  /** One byte per pixel when JP2 declares opacity, even if the PDF ignores
   *  it. Zero is transparent and 255 is opaque. */
  alpha?: Uint8Array;
  /** True for associated colour (cdef type 2), false for straight alpha,
   *  absent when there is no declared opacity channel. */
  premultiplied?: boolean;
  /** Source precision of the first component in bits. Output samples are 8-bit. */
  bitDepth: number;
  /** Present only when incomplete packet data was discarded. */
  recovery?: JpxRecovery;
}

const GAIN_LOG2: Record<string, number> = { LL: 0, HL: 1, LH: 1, HH: 2 };

/** Global subband index into the QCD step list (LL, then HL/LH/HH per level). */
function subbandQcdIndex(level: number, type: string): number {
  if (type === 'LL') return 0;
  return (level - 1) * 3 + (type === 'HL' ? 1 : type === 'LH' ? 2 : 3);
}

/** Decode bare J2K or JP2 to mapped 8-bit samples. The PDF-facing entry
 *  point is ImageInfo.DecodeJpx, which also unwraps preceding filters.
 *  ImageInfo.Decode uses this strict path and returns just the data plane. */
export function decodeJpx(
  bytes: Uint8Array, limits: LoadLimits = LoadLimits.defaults, options: JpxDecodeOptions = {}, work?: JpxWork,
): JpxImage {
  const { codestream, header } = readJp2(bytes, options.recover);
  const cs = parseCodestream(codestream, limits, work);
  const width = cs.xsiz - cs.xosiz, height = cs.ysiz - cs.yosiz;
  const layout = resolveChannels(header, cs.comps);
  let samples: JpxSamples | undefined;
  let recovery: JpxRecovery | undefined;
  for (const tile of cs.tiles) {
    const result = decodeTier2(cs, tile, work, options.recover === true);
    if (result.recovery) recovery = result.recovery;
    samples ??= new JpxSamples(cs, layout);
    reconstructTile(cs, tile, result.components, samples, work);
  }
  if (!samples) throw new PdfParseError('JPX: missing image tiles');
  const image: JpxImage = { width, height, comps: layout.color.length, data: samples.finish(), bitDepth: cs.comps[0].precision };
  if (samples.alpha) {
    image.alpha = samples.alpha;
    image.premultiplied = layout.premultiplied;
  }
  if (recovery) image.recovery = recovery;
  return image;
}

function reconstructTile(cs: Codestream, tile: Tile, coded: ResolutionCoded[][], samples: JpxSamples, work?: JpxWork): void {
  const nc = cs.comps.length;
  const planes: Float32Array[] = [];

  for (let c = 0; c < nc; c++) {
    const prec = cs.comps[c].precision;
    const { coding, quant, roiShift } = tile.params[c];
    const { reversible, codeBlockStyle } = coding;
    const resolutions: ResolutionSpec[] = coded[c].map((rr) => {
      const subbands: Subband[] = rr.subbands.map((sb) => {
        const sw = sb.x1 - sb.x0, sh = sb.y1 - sb.y0;
        const coeffs = new Float32Array(sw * sh);
        const qi = subbandQcdIndex(rr.level, sb.type);
        const step = quant.steps[qi];
        const eps = step.exponent;
        const mb = quant.guardBits + eps - 1;
        let delta = 1;
        if (!reversible) delta = 2 ** (prec + GAIN_LOG2[sb.type] - eps) * (1 + step.mantissa / 2048);
        for (const cb of sb.blocks) {
          const bw = cb.x1 - cb.x0, bh = cb.y1 - cb.y0;
          const numBitPlanes = Math.max(0, mb + roiShift - cb.zeroBitPlanes);
          const dec = decodeCodeBlock({
            width: bw, height: bh, segments: cb.segments, style: codeBlockStyle,
            numBitPlanes, roiShift, sbType: cb.sbType,
          }, work);
          for (let yy = 0; yy < bh; yy++) for (let xx = 0; xx < bw; xx++) {
            coeffs[(cb.y0 - sb.y0 + yy) * sw + (cb.x0 - sb.x0 + xx)] = dec[yy * bw + xx] * delta;
          }
        }
        return { type: sb.type, x0: sb.x0, y0: sb.y0, x1: sb.x1, y1: sb.y1, coeffs };
      });
      return { level: rr.level, x0: rr.x0, y0: rr.y0, x1: rr.x1, y1: rr.y1, subbands };
    });
    planes.push(inverseDwt(resolutions, reversible));
  }

  // Inverse multiple-component transform (RCT reversible / ICT irreversible).
  if (nc >= 3 && tile.cod.mct) {
    const reversible = tile.params[0].coding.reversible;
    const [p0, p1, p2] = planes;
    for (let i = 0; i < p0.length; i++) {
      if (reversible) { // RCT (Annex G.2)
        const y = p0[i], u = p1[i], v = p2[i];
        const g = y - Math.floor((u + v) / 4);
        p0[i] = v + g; p1[i] = g; p2[i] = u + g; // R, G, B
      } else { // ICT (Annex G.1)
        const y = p0[i], cb = p1[i], cr = p2[i];
        p0[i] = y + 1.402 * cr;
        p1[i] = y - 0.344136 * cb - 0.714136 * cr;
        p2[i] = y + 1.772 * cb;
      }
    }
  }

  for (let c = 0; c < nc; c++) {
    samples.write(c, coded[c][coded[c].length - 1], planes[c]);
  }
}
