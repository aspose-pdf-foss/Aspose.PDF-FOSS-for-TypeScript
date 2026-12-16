// JPEG 2000 (JPXDecode) decoder — ISO/IEC 15444-1.
// This file parses the JP2 box container and the codestream main-header markers,
// and (below) orchestrates the full decode pipeline in decodeJpx.

import { PdfParseError, UnsupportedFeatureError } from './errors.js';
import { LoadLimits } from './loadlimits.js';
import { HeaderFragments, PpmReader, readProgressions, type ProgressionVolume } from './jpxheaders.js';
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
export interface CodingStyle {
  progression: 0 | 1 | 2 | 3 | 4; // 0=LRCP 1=RLCP 2=RPCL 3=PCRL 4=CPRL
  layers: number;
  sop: boolean;
  eph: boolean;
  levels: number;
  cbW: number;
  cbH: number;
  precincts: { width: number; height: number }[];
  codeBlockStyle: number;
  reversible: boolean; // true = 5/3, false = 9/7
  mct: boolean;
}
export interface QuantSpec { style: number; guardBits: number; steps: { mantissa: number; exponent: number }[] }
interface ImageGrid {
  xsiz: number; ysiz: number; xosiz: number; yosiz: number;
  xtsiz: number; ytsiz: number; xtosiz: number; ytosiz: number;
  columns: number; rows: number;
}
export interface Tile {
  x0: number; y0: number; x1: number; y1: number;
  parts: TilePart[];
  partCount: number;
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
  if (buf.length >= 2 && buf[0] === 0xff && buf[1] === 0x4f) return buf; // SOC → already bare
  let p = 0;
  while (p + 8 <= buf.length) {
    let len = u32(buf, p);
    const type = u32(buf, p + 4);
    let hdr = 8;
    if (len === 1) { // 64-bit XL length
      const hi = u32(buf, p + 8), lo = u32(buf, p + 12);
      len = hi * 2 ** 32 + lo; hdr = 16;
    } else if (len === 0) {
      len = buf.length - p;
    }
    if (type === 0x6a703263) return buf.subarray(p + hdr, p + len); // 'jp2c'
    if (len <= 0) break;
    p += len;
  }
  throw new PdfParseError('JPX: no jp2c codestream box found');
}

/** Parse the main header and index tile-parts by Isot and TPsot. */
export function parseCodestream(buf: Uint8Array, limits: LoadLimits = LoadLimits.defaults, work?: JpxWork): Codestream {
  if (!(buf.length >= 2 && buf[0] === 0xff && buf[1] === 0x4f)) throw new PdfParseError('JPX: missing SOC marker');
  let p = 2;
  if (work) { work.markers++; work.markerBytes = p; }
  let siz: ImageGrid | undefined;
  const comps: ComponentSpec[] = [];
  let cod: CodingStyle | undefined;
  let qcd: QuantSpec | undefined;
  const tiles: Tile[] = [];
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
      tiles[tileIndex].parts[partIndex] = {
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

    const scope = sotStart < 0 ? 'main header' : 'tile-part header';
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
        if (csiz > 3) throw new UnsupportedFeatureError(`JPX: ${csiz} components (>3) unsupported`);
        for (let i = 0; i < csiz; i++) {
          const ssiz = seg[36 + i * 3], xr = seg[37 + i * 3], yr = seg[38 + i * 3];
          if (!xr || !yr) throw new PdfParseError('JPX: invalid component sampling', markerPos);
          comps.push({ precision: (ssiz & 0x7f) + 1, signed: (ssiz & 0x80) !== 0, xrSiz: xr, yrSiz: yr });
        }
        const columns = Math.ceil((xsiz - xtosiz) / xtsiz), rows = Math.ceil((ysiz - ytosiz) / ytsiz);
        if (columns * rows > 65535) throw new PdfParseError('JPX: too many tiles', markerPos);
        siz = { xsiz, ysiz, xosiz, yosiz, xtsiz, ytsiz, xtosiz, ytosiz, columns, rows };
        break;
      }
      case 0xff52: { // COD
        if (seg.length < 10) throw new PdfParseError('JPX: short COD', markerPos);
        if (sotStart >= 0) throw new UnsupportedFeatureError('JPX: tile-part header COD override unsupported');
        const scod = seg[0];
        if (scod & ~7) throw new UnsupportedFeatureError(`JPX: COD Scod flags 0x${scod.toString(16)} unsupported`);
        const progression = seg[1];
        if (progression > 4) throw new UnsupportedFeatureError(`JPX: COD progression order ${progression} unsupported`);
        const layers = u16(seg, 2);
        if (seg[4] > 1) throw new UnsupportedFeatureError(`JPX: COD MCT ${seg[4]} unsupported`);
        const mct = seg[4] === 1;
        const levels = seg[5];
        // Bound the resolution grid and keep both partition strides positive.
        if (!layers || levels > 32 || seg[6] + seg[7] > 8)
          throw new PdfParseError('JPX: invalid coding dimensions', markerPos);
        const cbW = 1 << (seg[6] + 2), cbH = 1 << (seg[7] + 2);
        if ((scod & 1) && seg.length < 11 + levels) throw new PdfParseError('JPX: short precinct list', markerPos);
        const precincts: CodingStyle['precincts'] = [];
        for (let r = 0; r <= levels; r++) {
          const pp = scod & 1 ? seg[10 + r] : 0xff;
          const width = 1 << (pp & 15), height = 1 << (pp >> 4);
          if (r && (width < 2 || height < 2)) throw new PdfParseError('JPX: invalid detail precinct', markerPos);
          precincts.push({ width, height });
        }
        const codeBlockStyle = seg[8];
        // All six Part 1 switches are supported. PTERM affects termination
        // bytes only and needs no change to the decoded decisions.
        if (codeBlockStyle & 0xc0)
          throw new UnsupportedFeatureError(`JPX: COD code-block style 0x${codeBlockStyle.toString(16)} unsupported`);
        const transform = seg[9]; // 0 = 9/7 irreversible, 1 = 5/3 reversible
        if (transform > 1) throw new UnsupportedFeatureError(`JPX: COD wavelet transform ${transform} unsupported`);
        cod = { progression: progression as CodingStyle['progression'], layers, levels, cbW, cbH,
          sop: (scod & 2) !== 0, eph: (scod & 4) !== 0,
          precincts, codeBlockStyle, reversible: transform === 1, mct };
        break;
      }
      case 0xff5c: { // QCD
        if (seg.length < 2) throw new PdfParseError('JPX: short QCD', markerPos);
        if (sotStart >= 0) throw new UnsupportedFeatureError('JPX: tile-part header QCD override unsupported');
        const sqcd = seg[0];
        const style = sqcd & 0x1f, guardBits = sqcd >> 5;
        // A single derived step (style 1) cannot be repeated verbatim across levels.
        if (style !== 0 && style !== 2)
          throw new UnsupportedFeatureError(`JPX: QCD quantization style ${style} unsupported`);
        const steps: { mantissa: number; exponent: number }[] = [];
        if (style === 0) { // reversible: one exponent per subband
          for (let i = 1; i < seg.length; i++) steps.push({ mantissa: 0, exponent: seg[i] >> 3 });
        } else { // scalar quantization: 16-bit (exponent<<11 | mantissa) per subband
          for (let i = 1; i + 1 < seg.length; i += 2) { const v = u16(seg, i); steps.push({ exponent: v >> 11, mantissa: v & 0x7ff }); }
        }
        qcd = { style, guardBits, steps };
        break;
      }
      case 0xff53: // COC
      case 0xff5d: // QCC
      case 0xff5e: { // RGN
        // SIZ limits us to three components, so the component index is one byte.
        const marker = m === 0xff53 ? 'COC' : m === 0xff5d ? 'QCC' : 'RGN';
        const component = seg[0];
        if (seg.length < (marker === 'COC' ? 7 : 3) || component >= comps.length)
          throw new PdfParseError(`JPX: invalid ${scope} ${marker}`, markerPos);
        const mode = marker !== 'RGN' ? 'override' : seg[1] === 0 ? `Maxshift ${seg[2]}` : `ROI style ${seg[1]}`;
        throw new UnsupportedFeatureError(`JPX: ${scope} ${marker} component ${component} ${mode} unsupported`);
      }
      case 0xff5f: { // POC
        if (!cod) throw new PdfParseError('JPX: POC before COD', markerPos);
        const volumes = sotStart < 0 ? mainProgressions : partProgressions;
        volumes.push(...readProgressions(seg, cod, comps.length));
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
        if (!siz || !cod || !qcd || sotStart >= 0 || seg.length !== 8)
          throw new PdfParseError('JPX: invalid SOT', markerPos);
        tileIndex = u16(seg, 0);
        if (tileIndex >= siz.columns * siz.rows) throw new PdfParseError('JPX: invalid tile index', markerPos);
        if (ppm && !packed) packed = new PpmReader(ppm.join());
        ppt = undefined;
        partProgressions = [];
        partIndex = seg[6];
        const count = seg[7];
        let tile = tiles[tileIndex];
        if (!tile) {
          const tx = siz.xtosiz + (tileIndex % siz.columns) * siz.xtsiz;
          const ty = siz.ytosiz + Math.floor(tileIndex / siz.columns) * siz.ytsiz;
          tile = tiles[tileIndex] = {
            x0: Math.max(siz.xosiz, tx), y0: Math.max(siz.yosiz, ty),
            x1: Math.min(siz.xsiz, tx + siz.xtsiz), y1: Math.min(siz.ysiz, ty + siz.ytsiz),
            parts: [], partCount: 0, progressions: [],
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

  if (!siz || !cod || !qcd || sotStart >= 0 || tileCount !== siz.columns * siz.rows)
    throw new PdfParseError('JPX: missing SIZ/COD/QCD/tile data');
  packed?.finish();
  for (const tile of tiles) {
    tile.partCount ||= tile.parts.length;
    for (let i = 0; i < tile.partCount; i++) {
      const part = tile.parts[i];
      if (!part) throw new PdfParseError(`JPX: missing tile-part ${i}`);
      for (const volume of part.progressions) tile.progressions.push(volume);
    }
    if (!tile.progressions.length) tile.progressions = mainProgressions;
  }
  return { ...siz, comps, cod, qcd, tiles };
}

// ---------- Decode pipeline ----------

export interface JpxDecodeOptions {
  /** Use complete packets from a truncated tile. Defaults to strict decoding. */
  recover?: boolean;
}

/** Where decoding stopped in a truncated JPEG 2000 tile. */
export interface JpxRecovery {
  reason: 'truncated-header' | 'truncated-body';
  /** Includes empty packets that preceded the cut. */
  completePackets: number;
  totalPackets: number;
  /** Bytes before the discarded packet across this tile's SOD payloads. */
  packetOffset: number;
}

export interface JpxImage {
  width: number;
  height: number;
  comps: number;
  /** Interleaved 8-bit samples. */
  data: Uint8Array;
  /** Source precision of the first component. */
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

/** Decode a JPEG 2000 codestream (bare J2K or JP2 box) to interleaved 8-bit samples. */
export function decodeJpx(
  bytes: Uint8Array, limits: LoadLimits = LoadLimits.defaults, options: JpxDecodeOptions = {}, work?: JpxWork,
): JpxImage {
  const cs = parseCodestream(extractCodestream(bytes), limits, work);
  if (cs.comps.some(c => c.xrSiz !== 1 || c.yrSiz !== 1))
    throw new UnsupportedFeatureError('JPX: component sub-sampling unsupported');
  const width = cs.xsiz - cs.xosiz, height = cs.ysiz - cs.yosiz;
  const nc = cs.comps.length;
  let data: Uint8Array | undefined;
  let recovery: JpxRecovery | undefined;
  for (const tile of cs.tiles) {
    const result = decodeTier2(cs, tile, work, options.recover === true);
    if (result.recovery) recovery = result.recovery;
    data ??= new Uint8Array(width * height * nc);
    reconstructTile(cs, tile, result.components, data, work);
  }
  const image: JpxImage = { width, height, comps: nc, data: data!, bitDepth: cs.comps[0].precision };
  if (recovery) image.recovery = recovery;
  return image;
}

function reconstructTile(cs: Codestream, tile: Tile, coded: ResolutionCoded[][], data: Uint8Array, work?: JpxWork): void {
  const width = tile.x1 - tile.x0, height = tile.y1 - tile.y0;
  const nc = cs.comps.length;
  const reversible = cs.cod.reversible;
  const guardBits = cs.qcd.guardBits;
  const planes: Float32Array[] = [];

  for (let c = 0; c < nc; c++) {
    const prec = cs.comps[c].precision;
    const resolutions: ResolutionSpec[] = coded[c].map((rr) => {
      const subbands: Subband[] = rr.subbands.map((sb) => {
        const sw = sb.x1 - sb.x0, sh = sb.y1 - sb.y0;
        const coeffs = new Float32Array(sw * sh);
        const qi = subbandQcdIndex(rr.level, sb.type);
        const step = cs.qcd.steps[qi] ?? cs.qcd.steps[cs.qcd.steps.length - 1] ?? { exponent: 0, mantissa: 0 };
        const eps = step.exponent;
        const mb = guardBits + eps - 1;
        let delta = 1;
        if (!reversible) delta = 2 ** (prec + GAIN_LOG2[sb.type] - eps) * (1 + step.mantissa / 2048);
        for (const cb of sb.blocks) {
          const bw = cb.x1 - cb.x0, bh = cb.y1 - cb.y0;
          const numBitPlanes = Math.max(0, mb - cb.zeroBitPlanes);
          const dec = decodeCodeBlock({
            width: bw, height: bh, segments: cb.segments, style: cs.cod.codeBlockStyle,
            numBitPlanes, sbType: cb.sbType,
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
  if (nc === 3 && cs.cod.mct) {
    const [p0, p1, p2] = planes;
    for (let i = 0; i < width * height; i++) {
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

  // DC level shift (+2^(prec-1) for unsigned) + clamp + downshift to 8-bit, interleave.
  const stride = cs.xsiz - cs.xosiz;
  const start = (tile.y0 - cs.yosiz) * stride + tile.x0 - cs.xosiz;
  for (let c = 0; c < nc; c++) {
    const prec = cs.comps[c].precision;
    const shift = cs.comps[c].signed ? 0 : 1 << (prec - 1);
    const down = prec > 8 ? prec - 8 : 0;
    const max = (1 << prec) - 1;
    const pl = planes[c];
    for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
      let v = Math.round(pl[y * width + x]) + shift;
      v = v < 0 ? 0 : v > max ? max : v;
      data[(start + y * stride + x) * nc + c] = down ? v >> down : v;
    }
  }
}
