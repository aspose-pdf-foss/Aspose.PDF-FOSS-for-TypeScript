// EBCOT Tier-1 code-block decoder — ISO/IEC 15444-1 Annex D.
// Decodes one code-block's MQ and raw segments into signed subband coefficients
// via three bit-plane coding passes: significance propagation (SP), magnitude
// refinement (MR), and cleanup (CU). The first coding pass of a code-block is a
// cleanup pass; each subsequent bit-plane runs SP, MR, CU in order.

import { MqDecoder } from './jpxmq.js';
import { PdfParseError } from './errors.js';
import type { JpxWork } from './jpx.js';
import type { CodewordSegment } from './jpxt2.js';

export interface CodeBlockDecode {
  width: number;
  height: number;
  segments: CodewordSegment[];
  style: number;
  /** Coded magnitude planes including Maxshift, excluding leading zero planes. */
  numBitPlanes: number;
  roiShift?: number;
  sbType: 'LL' | 'HL' | 'LH' | 'HH';
}

const RUNLENGTH_CTX = 17;
const UNIFORM_CTX = 18;
const RESET = 0x02, VSC = 0x08, SEGSYM = 0x20;

// Annex D.6. A raw segment has its own stuffing state. Termination can
// omit trailing one bits, which must never come from the next segment.
class RawDecoder {
  private pos = 0;
  private byte = 0;
  private bits = 0;
  constructor(private data: Uint8Array) {}

  decode(): number {
    if (!this.bits) {
      if (this.pos === this.data.length) return 1;
      this.bits = this.byte === 0xff ? 7 : 8;
      this.byte = this.data[this.pos++];
    }
    this.bits--;
    return (this.byte >> this.bits) & 1;
  }
}

// Sign-coding context (Table D.2) + XOR bit (Table D.3), indexed by (h+1, v+1),
// h,v ∈ {−1,0,1}.
const SIGN: { ctx: number; xor: number }[][] = [
  // v = -1,        0,             1        (rows: h = -1, 0, 1)
  [{ ctx: 13, xor: 1 }, { ctx: 12, xor: 1 }, { ctx: 11, xor: 1 }], // h = -1
  [{ ctx: 10, xor: 1 }, { ctx: 9, xor: 0 }, { ctx: 10, xor: 0 }],  // h = 0
  [{ ctx: 11, xor: 0 }, { ctx: 12, xor: 0 }, { ctx: 13, xor: 0 }], // h = 1
];

/** Zero-coding context label (Table D.1) from significant-neighbour counts. */
function zcContext(sbType: string, h: number, v: number, d: number): number {
  if (sbType === 'HH') {
    const hv = h + v;
    if (d >= 3) return 8;
    if (d === 2) return hv >= 1 ? 7 : 6;
    if (d === 1) return hv >= 2 ? 5 : hv === 1 ? 4 : 3;
    return hv >= 2 ? 2 : hv === 1 ? 1 : 0;
  }
  // LL and LH use (h, v); HL swaps the horizontal/vertical roles.
  let H = h, V = v;
  if (sbType === 'HL') { H = v; V = h; }
  if (H === 2) return 8;
  if (H === 1) return V >= 1 ? 7 : d >= 1 ? 6 : 5;
  if (V === 2) return 4;
  if (V === 1) return 3;
  if (d >= 2) return 2;
  return d === 1 ? 1 : 0;
}

/** Decode one code-block to signed reconstructed magnitudes (row-major). */
export function decodeCodeBlock(cb: CodeBlockDecode, work?: JpxWork): Float32Array {
  const { width: w, height: h, segments, style, numBitPlanes, roiShift = 0, sbType } = cb;
  const out = new Float32Array(w * h);
  if (!segments.length) return out;

  // Maxshift can move significant bits beyond the 32-bit shift range.
  const mag = new Float64Array(w * h);     // magnitude (0 ⇒ insignificant)
  const sign = new Uint8Array(w * h);      // 0 = +, 1 = −
  const processed = new Uint8Array(w * h); // visited in SP/MR this bit-plane
  const firstRef = new Uint8Array(w * h);  // pending first magnitude refinement
  const bitsDecoded = new Uint16Array(w * h);
  const cx = new Int8Array(19);
  const resetContexts = () => {
    cx.fill(0);
    cx[0] = 4 << 1; // ZC context 0 initial state (Table D.7)
    cx[RUNLENGTH_CTX] = 3 << 1;
    cx[UNIFORM_CTX] = 46 << 1;
  };
  resetContexts();
  let reader: MqDecoder | RawDecoder;
  const idx = (i: number, j: number) => i * w + j;
  // Vertical causality hides the next stripe from the current stripe.
  const below = (i: number) => i + 1 < h && (!(style & VSC) || i % 4 !== 3);

  // Significant-neighbour counts (h, v, d) around (i, j).
  const counts = (i: number, j: number) => {
    const L = j > 0 && mag[idx(i, j - 1)] ? 1 : 0;
    const R = j + 1 < w && mag[idx(i, j + 1)] ? 1 : 0;
    const U = i > 0 && mag[idx(i - 1, j)] ? 1 : 0;
    const down = below(i);
    const D = down && mag[idx(i + 1, j)] ? 1 : 0;
    let dg = 0;
    if (i > 0 && j > 0 && mag[idx(i - 1, j - 1)]) dg++;
    if (i > 0 && j + 1 < w && mag[idx(i - 1, j + 1)]) dg++;
    if (down && j > 0 && mag[idx(i + 1, j - 1)]) dg++;
    if (down && j + 1 < w && mag[idx(i + 1, j + 1)]) dg++;
    return { hc: L + R, vc: U + D, dc: dg };
  };
  const anyNeighbor = (i: number, j: number) => { const c = counts(i, j); return c.hc || c.vc || c.dc; };

  const decodeSign = (i: number, j: number): number => {
    if (reader instanceof RawDecoder) return reader.decode(); // no sign prediction in bypass mode
    let sh = 0, sv = 0;
    if (j > 0 && mag[idx(i, j - 1)]) sh += sign[idx(i, j - 1)] ? -1 : 1;
    if (j + 1 < w && mag[idx(i, j + 1)]) sh += sign[idx(i, j + 1)] ? -1 : 1;
    if (i > 0 && mag[idx(i - 1, j)]) sv += sign[idx(i - 1, j)] ? -1 : 1;
    if (below(i) && mag[idx(i + 1, j)]) sv += sign[idx(i + 1, j)] ? -1 : 1;
    sh = sh < -1 ? -1 : sh > 1 ? 1 : sh;
    sv = sv < -1 ? -1 : sv > 1 ? 1 : sv;
    const s = SIGN[sh + 1][sv + 1];
    return reader.decode(cx, s.ctx) ^ s.xor;
  };

  const sigPropOrCleanupBit = (i: number, j: number, index: number) => {
    const c = counts(i, j);
    const ctx = zcContext(sbType, c.hc, c.vc, c.dc);
    if (reader.decode(cx, ctx)) {
      sign[index] = decodeSign(i, j);
      mag[index] = 1;
      firstRef[index] = 1;
    }
  };

  const runSigProp = () => {
    for (let i0 = 0; i0 < h; i0 += 4) for (let j = 0; j < w; j++) {
      for (let i = i0; i < Math.min(i0 + 4, h); i++) {
        const index = idx(i, j);
        processed[index] = 0;
        if (mag[index]) continue;
        if (!anyNeighbor(i, j)) continue;
        sigPropOrCleanupBit(i, j, index);
        bitsDecoded[index]++;
        processed[index] = 1;
      }
    }
  };

  const runMagRef = () => {
    for (let i0 = 0; i0 < h; i0 += 4) for (let j = 0; j < w; j++) {
      for (let i = i0; i < Math.min(i0 + 4, h); i++) {
        const index = idx(i, j);
        if (!mag[index] || processed[index]) continue;
        let ctx = 16;
        if (firstRef[index]) { firstRef[index] = 0; ctx = anyNeighbor(i, j) ? 15 : 14; }
        mag[index] = mag[index] * 2 + reader.decode(cx, ctx);
        bitsDecoded[index]++;
        processed[index] = 1;
      }
    }
  };

  const runCleanup = () => {
    for (let i0 = 0; i0 < h; i0 += 4) for (let j = 0; j < w; j++) {
      let k = 0;
      const stripe = Math.min(4, h - i0);
      if (stripe === 4) {
        let allZero = true;
        for (let m = 0; m < 4; m++) { const ix = idx(i0 + m, j); if (mag[ix] || processed[ix] || anyNeighbor(i0 + m, j)) { allZero = false; break; } }
        if (allZero) {
          if (reader.decode(cx, RUNLENGTH_CTX) === 0) {
            for (let m = 0; m < 4; m++) bitsDecoded[idx(i0 + m, j)]++;
            continue;
          }
          k = (reader.decode(cx, UNIFORM_CTX) << 1) | reader.decode(cx, UNIFORM_CTX);
          const i = i0 + k, index = idx(i, j);
          sign[index] = decodeSign(i, j);
          mag[index] = 1;
          firstRef[index] = 1;
          for (let m = 0; m <= k; m++) bitsDecoded[idx(i0 + m, j)]++;
          k++;
        }
      }
      for (; k < stripe; k++) {
        const i = i0 + k, index = idx(i, j);
        if (mag[index] || processed[index]) continue;
        sigPropOrCleanupBit(i, j, index);
        bitsDecoded[index]++;
      }
    }
  };

  // Termination restarts the reader. Only RESET restarts probability
  // contexts, and it does so after each pass even within a single segment.
  let pass = 0;
  for (const segment of segments) {
    const { data, passes } = segment;
    if (work) {
      work.tier1Bytes += data.length;
      work.coefficientVisits += w * h * passes;
    }
    reader = segment.raw ? new RawDecoder(data) : new MqDecoder(data, 0, data.length);
    for (let n = 0; n < passes; n++, pass++) {
      if (pass % 3 === 1) runSigProp();
      else if (pass % 3 === 2) runMagRef();
      else {
        runCleanup();
        if (style & SEGSYM) {
          let symbol = 0;
          for (let i = 0; i < 4; i++) symbol = (symbol << 1) | reader.decode(cx, UNIFORM_CTX);
          if (symbol !== 0b1010) throw new PdfParseError('JPX: invalid cleanup segmentation symbol');
        }
      }
      if (style & RESET) resetContexts();
    }
  }

  // Annex H.1: only magnitudes reaching 2^S belong to the ROI. Undo
  // Maxshift before centering a partially decoded coefficient's interval.
  const threshold = 2 ** roiShift;
  for (let i = 0; i < w * h; i++) {
    if (!mag[i]) { out[i] = 0; continue; }
    let shift = Math.max(0, numBitPlanes - bitsDecoded[i]);
    let m = mag[i] * 2 ** shift;
    if (roiShift && m >= threshold) {
      m = Math.floor(m / threshold);
      shift -= roiShift;
    }
    if (shift > 0) m += 2 ** (shift - 1);
    out[i] = sign[i] ? -m : m;
  }
  return out;
}
