// EBCOT Tier-2 — ISO/IEC 15444-1 Annex B. Parses packet headers (bit-stuffed),
// iterates packets in the signalled progression order across layers/resolutions/
// components, and assembles each code-block's codeword segments for Tier-1.
// Baseline scope: a single tile with a single (maximal) precinct per resolution.

import type { Codestream, JpxRecovery, JpxWork } from './jpx.js';
import { PdfParseError, rethrowLimit } from './errors.js';

/** Only physical packet exhaustion can end a best-effort decode early. */
class ShortPacket extends PdfParseError {
  constructor(readonly part: 'header' | 'body') { super(`JPX: truncated packet ${part}`); }
}

/** Packet-header bit reader — the OpenJPEG `bio` model. MSB-first with the
 *  JPEG-2000 bit-stuffing rule: after a 0xFF byte the next byte carries 7 bits. */
export class Bio {
  bp: number;
  private buf = 0;
  private ct = 0;
  constructor(private data: Uint8Array, start: number, private end: number, private work?: JpxWork) { this.bp = start; }
  private bytein(): void {
    // Unlike the MQ decoder, packet headers have no virtual 0xff padding.
    // In particular, padding would never terminate the unary Lblock code.
    if (this.bp >= this.end) throw new ShortPacket('header');
    this.buf = (this.buf << 8) & 0xffff;
    this.ct = this.buf === 0xff00 ? 7 : 8;
    this.buf += this.data[this.bp++];
    if (this.work) this.work.packetBytes++;
  }
  getbit(): number {
    if (this.ct === 0) this.bytein();
    this.ct--;
    return (this.buf >> this.ct) & 1;
  }
  read(n: number): number { let v = 0; for (let i = 0; i < n; i++) v = v * 2 + this.getbit(); return v; }
  /** Byte-align at the end of a packet header; `bp` then points at the body. */
  inalign(): void { if ((this.buf & 0xff) === 0xff) this.bytein(); this.ct = 0; }
}

/** Quad tag-tree (Annex B.10.2). Node state (value + final flag) persists across
 *  calls so successive layers continue refining the same bounds. */
export class TagTree {
  private levels: { w: number; h: number; value: Int32Array; final: Uint8Array }[] = [];
  constructor(w: number, h: number) {
    let lw = w, lh = h;
    for (;;) {
      this.levels.push({ w: lw, h: lh, value: new Int32Array(lw * lh), final: new Uint8Array(lw * lh) });
      if (lw === 1 && lh === 1) break;
      lw = Math.ceil(lw / 2); lh = Math.ceil(lh / 2);
    }
  }
  /** Refine leaf (i,j) up to `threshold`; returns its current lower-bound value. */
  decode(bio: Bio, i: number, j: number, threshold: number): number {
    const path: { l: number; x: number; y: number }[] = [];
    let x = j, y = i;
    for (let l = 0; l < this.levels.length; l++) { path.push({ l, x, y }); x >>= 1; y >>= 1; }
    let lower = 0;
    for (let s = path.length - 1; s >= 0; s--) {
      const { l, x: nx, y: ny } = path[s];
      const lvl = this.levels[l];
      const idx = ny * lvl.w + nx;
      if (lvl.value[idx] < lower) lvl.value[idx] = lower;
      while (!lvl.final[idx] && lvl.value[idx] < threshold) {
        if (bio.getbit()) lvl.final[idx] = 1;
        else lvl.value[idx]++;
      }
      lower = lvl.value[idx];
    }
    return lower;
  }
}

export interface CodewordSegment {
  data: Uint8Array;
  passes: number;
  raw: boolean;
}

const BYPASS = 0x01, TERMALL = 0x04;

// Annex D.4.1. Pass numbers are absolute within the block, across layers.
// BYPASS starts with ten MQ passes, then alternates raw SP+MR and MQ cleanup.
// TERMALL splits even the raw pair, without changing how either pass is read.
function segmentAt(style: number, pass: number) {
  const bypass = (style & BYPASS) !== 0;
  const raw = bypass && pass >= 10 && pass % 3 !== 0;
  if (style & TERMALL) return { raw, start: pass, remaining: 1 };
  if (!bypass) return { raw, start: 0, remaining: Infinity };
  if (pass < 10) return { raw, start: 0, remaining: 10 - pass };
  if (!raw) return { raw, start: pass, remaining: 1 };
  return { raw, start: pass % 3 === 1 ? pass : pass - 1, remaining: 3 - pass % 3 };
}

export interface CodeBlockCoded {
  x0: number; y0: number; x1: number; y1: number;
  sbType: 'LL' | 'HL' | 'LH' | 'HH';
  segments: CodewordSegment[];
  passes: number;
  zeroBitPlanes: number;
  lblock: number;
  included: boolean;
}
export interface SubbandCoded { type: 'LL' | 'HL' | 'LH' | 'HH'; x0: number; y0: number; x1: number; y1: number; blocks: CodeBlockCoded[]; cols: number; inclTree: TagTree; zbpTree: TagTree }
export interface ResolutionCoded { level: number; x0: number; y0: number; x1: number; y1: number; subbands: SubbandCoded[] }

function partition(sb: SubbandCoded, cbW: number, cbH: number): void {
  const cols = Math.max(1, Math.ceil((sb.x1 - sb.x0) / cbW));
  const rows = Math.max(1, Math.ceil((sb.y1 - sb.y0) / cbH));
  sb.cols = cols;
  sb.inclTree = new TagTree(cols, rows);
  sb.zbpTree = new TagTree(cols, rows);
  for (let by = sb.y0; by < sb.y1; by += cbH) for (let bx = sb.x0; bx < sb.x1; bx += cbW) {
    sb.blocks.push({ x0: bx, y0: by, x1: Math.min(bx + cbW, sb.x1), y1: Math.min(by + cbH, sb.y1), sbType: sb.type, segments: [], passes: 0, zeroBitPlanes: 0, lblock: 3, included: false });
  }
}

/** Build the resolution/subband/code-block geometry for one component. */
function buildComponent(cs: Codestream): ResolutionCoded[] {
  const cw = cs.xsiz - cs.xosiz, ch = cs.ysiz - cs.yosiz;
  const N = cs.cod.levels;
  const res: ResolutionCoded[] = [];
  for (let r = 0; r <= N; r++) {
    const scale = 2 ** (N - r);
    const rw = Math.ceil(cw / scale), rh = Math.ceil(ch / scale);
    const mk = (type: SubbandCoded['type'], x1: number, y1: number): SubbandCoded =>
      ({ type, x0: 0, y0: 0, x1, y1, blocks: [], cols: 1, inclTree: new TagTree(1, 1), zbpTree: new TagTree(1, 1) });
    let subbands: SubbandCoded[];
    if (r === 0) {
      subbands = [mk('LL', rw, rh)];
    } else {
      const lw = Math.ceil(rw / 2), hw = Math.floor(rw / 2);
      const lh = Math.ceil(rh / 2), hh = Math.floor(rh / 2);
      subbands = [mk('HL', hw, lh), mk('LH', lw, hh), mk('HH', hw, hh)];
    }
    for (const sb of subbands) partition(sb, cs.cod.cbW, cs.cod.cbH);
    res.push({ level: r, x0: 0, y0: 0, x1: rw, y1: rh, subbands });
  }
  return res;
}

function readPassCount(bio: Bio): number {
  if (bio.getbit() === 0) return 1;
  if (bio.getbit() === 0) return 2;
  const b = bio.read(2);
  if (b < 3) return 3 + b;
  const c = bio.read(5);
  if (c < 31) return 6 + c;
  return 37 + bio.read(7);
}

/** Decode all packets of the tile into per-component resolution geometry with
 *  each code-block's segments, total pass count, and zero-bit-planes filled. */
export function decodeTier2(cs: Codestream, work?: JpxWork, recover = false): {
  components: ResolutionCoded[][];
  recovery?: JpxRecovery;
} {
  const nc = cs.comps.length;
  const tile = cs.tileData;
  const nl = cs.cod.layers;
  const nr = cs.cod.levels + 1;
  // Even an empty inline packet has a byte-aligned header. Check this
  // lower bound before allocating the block grid and tag trees.
  const totalPackets = nc * nl * nr;
  if (totalPackets > tile.length) throw new PdfParseError('JPX: short tile for declared packets');
  const comps: ResolutionCoded[][] = [];
  for (let c = 0; c < nc; c++) comps.push(buildComponent(cs));

  let bytePos = 0, completePackets = 0, hasData = false;
  const readPacket = (res: ResolutionCoded, layer: number): void => {
    if (work) work.packets++;
    const bio = new Bio(tile, bytePos, tile.length, work);
    // Tag trees are only used to read headers. We never resume after a cut.
    // Keep every change visible to Tier-1 pending until the entire body fits.
    const contrib: {
      cb: CodeBlockCoded; len: number; passes: number; lblock: number; zeroBitPlanes: number;
      raw: boolean; append: boolean;
    }[] = [];
    let bodyLength = 0;
    if (bio.getbit() === 1) { // non-empty packet
      for (const sb of res.subbands) {
        sb.blocks.forEach((cb, bi) => {
          const col = bi % sb.cols, row = (bi / sb.cols) | 0;
          let { zeroBitPlanes, lblock } = cb;
          if (!cb.included) {
            if (sb.inclTree.decode(bio, row, col, layer + 1) > layer) return;
            for (let t = 1; t <= 64; t++) {
              zeroBitPlanes = sb.zbpTree.decode(bio, row, col, t);
              if (zeroBitPlanes < t) break;
            }
          } else if (!bio.getbit()) return;
          const passes = readPassCount(bio);
          // QCD has at most 31 exponent + 7 guard - 1 magnitude planes.
          // One cleanup then three passes per subsequent plane. Bound the
          // total across layers BEFORE repeated merges or Tier-1 scans.
          if (cb.passes + passes > 3 * (31 + 7 - 1) - 2)
            throw new PdfParseError('JPX: too many code-block passes');
          while (bio.getbit() === 1) {
            if (++lblock > 32) throw new PdfParseError('JPX: excessive packet length width');
          }
          // One length per segment touched, sized by just the passes added
          // to that segment in this packet (B.10.7.2).
          const end = cb.passes + passes;
          for (let pass = cb.passes; pass < end;) {
            const { raw, start, remaining } = segmentAt(cs.cod.codeBlockStyle, pass);
            const take = Math.min(remaining, end - pass);
            const lenBits = lblock + Math.floor(Math.log2(take));
            if (lenBits > 32) throw new PdfParseError('JPX: excessive packet length width');
            const len = bio.read(lenBits);
            bodyLength += len;
            contrib.push({ cb, len, passes: take, lblock, zeroBitPlanes, raw, append: pass > start });
            pass += take;
          }
        });
      }
    }
    bio.inalign();
    let body = bio.bp;
    if (bodyLength > cs.tileByteLimit - body) throw new PdfParseError('JPX: packet exceeds tile length');
    if (bodyLength > tile.length - body) throw new ShortPacket('body');
    for (const { cb, len, passes, lblock, zeroBitPlanes, raw, append } of contrib) {
      const chunk = tile.subarray(body, body + len);
      if (append) {
        const last = cb.segments[cb.segments.length - 1];
        const merged = new Uint8Array(last.data.length + len);
        merged.set(last.data);
        merged.set(chunk, last.data.length);
        last.data = merged;
        last.passes += passes;
      } else {
        cb.segments.push({ data: chunk, passes, raw });
      }
      cb.passes += passes;
      cb.included = true;
      cb.lblock = lblock;
      cb.zeroBitPlanes = zeroBitPlanes;
      body += len;
      if (work) work.packetBytes += len;
    }
    bytePos = body;
    completePackets++;
    if (bodyLength) hasData = true;
  };

  const emit = (c: number, r: number, l: number) => readPacket(comps[c][r], l);

  try {
    switch (cs.cod.progression) {
      case 0: for (let l = 0; l < nl; l++) for (let r = 0; r < nr; r++) for (let c = 0; c < nc; c++) emit(c, r, l); break; // LRCP
      case 1: for (let r = 0; r < nr; r++) for (let l = 0; l < nl; l++) for (let c = 0; c < nc; c++) emit(c, r, l); break; // RLCP
      case 2: for (let r = 0; r < nr; r++) for (let c = 0; c < nc; c++) for (let l = 0; l < nl; l++) emit(c, r, l); break; // RPCL (1 precinct)
      case 3: for (let c = 0; c < nc; c++) for (let r = 0; r < nr; r++) for (let l = 0; l < nl; l++) emit(c, r, l); break; // PCRL (1 precinct)
      case 4: for (let c = 0; c < nc; c++) for (let r = 0; r < nr; r++) for (let l = 0; l < nl; l++) emit(c, r, l); break; // CPRL
    }
  } catch (e) {
    rethrowLimit(e);
    if (!recover || tile.length >= cs.tileByteLimit || !hasData || !(e instanceof ShortPacket)) throw e;
    return { components: comps, recovery: {
      reason: e.part === 'header' ? 'truncated-header' : 'truncated-body',
      completePackets, totalPackets, packetOffset: bytePos,
    } };
  }
  return { components: comps };
}
