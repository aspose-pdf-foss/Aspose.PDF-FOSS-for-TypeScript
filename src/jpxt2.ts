// EBCOT Tier-2 — ISO/IEC 15444-1 Annex B. Parses packet headers (bit-stuffed),
// iterates packets in the signalled progression order across layers/resolutions/
// components, and assembles each code-block's codeword segments for Tier-1.
// Each call handles one tile, preserving block state across tile-parts.

import type { Codestream, JpxRecovery, JpxWork, Tile } from './jpx.js';
import type { ComponentCoding } from './jpxparams.js';
import { resolutionGrid, subbandBounds, visitPackets, type Bounds, type ResolutionGrid } from './jpxgrid.js';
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
  constructor(private data: Uint8Array, start: number, private end: number,
    private work?: JpxWork, private packed = false) { this.bp = start; }
  private bytein(): void {
    // Unlike the MQ decoder, packet headers have no virtual 0xff padding.
    // In particular, padding would never terminate the unary Lblock code.
    if (this.bp >= this.end) {
      if (this.packed) throw new PdfParseError('JPX: truncated packed packet header');
      throw new ShortPacket('header');
    }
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
}
export interface SubbandCoded extends Bounds {
  type: CodeBlockCoded['sbType'];
  blocks: CodeBlockCoded[];
}
interface PrecinctBand {
  cols: number;
  rows: number;
  inclTree: TagTree;
  zbpTree: TagTree;
  blocks: Map<number, CodeBlockCoded>;
  createBlock(col: number, row: number): CodeBlockCoded;
}
export interface ResolutionCoded extends ResolutionGrid {
  subbands: SubbandCoded[];
  precincts: Map<number, PrecinctBand[]>;
}

function buildComponent(cs: Codestream, tile: Tile, component: number): ResolutionCoded[] {
  const resolutions: ResolutionCoded[] = [];
  const { coding } = tile.params[component];
  for (let r = 0; r <= coding.levels; r++) {
    const grid = resolutionGrid(tile, cs.comps[component], component, coding, r);
    const types: SubbandCoded['type'][] = r === 0 ? ['LL'] : ['HL', 'LH', 'HH'];
    const subbands = types.map(type => ({ type, ...subbandBounds(grid, type), blocks: [] }));
    resolutions.push({ ...grid, subbands, precincts: new Map() });
  }
  return resolutions;
}

// Tag trees belong to the intersection of one precinct with one band.
// Empty packets need no tree. A later layer can still be its first use.
function precinctBands(res: ResolutionCoded, index: number, cod: ComponentCoding): PrecinctBand[] {
  const prior = res.precincts.get(index);
  if (prior) return prior;
  const bands: PrecinctBand[] = [];
  const divisor = res.level === 0 ? 1 : 2;
  const pw = res.pw / divisor, ph = res.ph / divisor;
  const px = res.px0 / divisor + (index % res.cols) * pw;
  const py = res.py0 / divisor + Math.floor(index / res.cols) * ph;
  const cw = Math.min(cod.cbW, pw), ch = Math.min(cod.cbH, ph);
  for (const sb of res.subbands) {
    const x0 = Math.max(px, sb.x0), y0 = Math.max(py, sb.y0);
    const x1 = Math.min(px + pw, sb.x1), y1 = Math.min(py + ph, sb.y1);
    if (x1 <= x0 || y1 <= y0) continue;
    // Blocks align to the subband grid even when the tile starts mid-block.
    const bx0 = Math.floor(x0 / cw) * cw, by0 = Math.floor(y0 / ch) * ch;
    const cols = Math.ceil((x1 - bx0) / cw), rows = Math.ceil((y1 - by0) / ch);
    bands.push({
      cols, rows, blocks: new Map(), inclTree: new TagTree(cols, rows), zbpTree: new TagTree(cols, rows),
      // One inclusion bit can exclude an entire grid. Only materialize
      // code-blocks whose first contributing layer has arrived.
      createBlock(col, row) {
        const bx = bx0 + col * cw, by = by0 + row * ch;
        const block: CodeBlockCoded = {
          x0: Math.max(bx, x0), y0: Math.max(by, y0), x1: Math.min(bx + cw, x1), y1: Math.min(by + ch, y1),
          sbType: sb.type, segments: [], passes: 0, zeroBitPlanes: 0, lblock: 3,
        };
        this.blocks.set(row * cols + col, block);
        sb.blocks.push(block);
        return block;
      },
    });
  }
  res.precincts.set(index, bands);
  return bands;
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

// Packet header bit stuffing and codeword byte stuffing both reserve
// these marker sequences. Only check at a known start of a nonempty field.
function rejectPacketMarker(data: Uint8Array, start: number): void {
  if (data[start] !== 0xff) return;
  if (data[start + 1] === 0x91) throw new PdfParseError('JPX: unexpected SOP marker');
  if (data[start + 1] === 0x92) throw new PdfParseError('JPX: unexpected EPH marker');
}

/** Decode all packets of the tile into per-component resolution geometry with
 *  each code-block's segments, total pass count, and zero-bit-planes filled. */
export function decodeTier2(cs: Codestream, tile: Tile, work?: JpxWork, recover = false): {
  components: ResolutionCoded[][];
  recovery?: JpxRecovery;
} {
  const comps = cs.comps.map((_, c) => buildComponent(cs, tile, c));
  // Even an empty packet has a byte-aligned header. Check this
  // lower bound before allocating the block grid and tag trees.
  let totalPackets = 0;
  for (const component of comps) for (const res of component) totalPackets += res.count * tile.cod.layers;
  const capacity = tile.parts.reduce((n, p) => n + (p.headers ?? p.data).length, 0);
  if (totalPackets > capacity) throw new PdfParseError(tile.parts.some(p => p.headers)
    ? 'JPX: short packed packet headers' : 'JPX: short tile for declared packets');

  let partIndex = 0, part = tile.parts[0], priorBytes = 0, headerPos = 0;
  let bytePos = 0, completePackets = 0, hasData = false;
  // A packed empty packet can still have a header when no body bytes
  // remain. Change parts only between packets, after draining both streams.
  function advancePart(): boolean {
    while (part.headers ? headerPos === part.headers.length : bytePos === part.data.length) {
      if (bytePos !== part.data.length) throw new PdfParseError('JPX: missing packed packet header');
      if (partIndex + 1 === tile.parts.length) return false;
      priorBytes += bytePos;
      bytePos = headerPos = 0;
      part = tile.parts[++partIndex];
    }
    return true;
  }
  const readPacket = (res: ResolutionCoded, precinct: number, layer: number): void => {
    advancePart();
    if (work) work.packets++;
    // SOP stays with the body even when EPH and the bits move to PPM/PPT.
    const { data, headers } = part;
    const { coding, roiShift } = tile.params[res.component];
    // At most 31 exponent + 7 guard - 1 planes before Maxshift.
    const maxPlanes = 31 + 7 - 1 + roiShift;
    let body = bytePos;
    if (tile.cod.sop) {
      if (data[body] !== 0xff || data[body + 1] !== 0x91 || data[body + 2] !== 0 || data[body + 3] !== 4 ||
          data[body + 4] * 256 + data[body + 5] !== (completePackets & 0xffff))
        throw new PdfParseError('JPX: missing or invalid SOP marker or sequence');
      body += 6;
      if (work) work.packetBytes += 6;
    }
    rejectPacketMarker(headers ?? data, headers ? headerPos : body);
    // Packed bytes have already been counted in markerBytes.
    const bio = headers ? new Bio(headers, headerPos, headers.length, undefined, true)
      : new Bio(data, body, data.length, work);
    // Tag trees are only used to read headers. We never resume after a cut.
    // Keep every change visible to Tier-1 pending until the entire body fits.
    const contrib: {
      cb: CodeBlockCoded; len: number; passes: number; lblock: number; zeroBitPlanes: number;
      raw: boolean; append: boolean;
    }[] = [];
    let bodyLength = 0;
    if (bio.getbit() === 1) { // non-empty packet
      for (const sb of precinctBands(res, precinct, coding)) {
        for (let row = 0; row < sb.rows; row++) for (let col = 0; col < sb.cols; col++) {
          let cb = sb.blocks.get(row * sb.cols + col);
          if (cb) {
            if (!bio.getbit()) continue;
          } else {
            if (sb.inclTree.decode(bio, row, col, layer + 1) > layer) continue;
            cb = sb.createBlock(col, row);
          }
          let { zeroBitPlanes, lblock } = cb;
          if (!cb.passes) {
            for (let t = 1; t <= maxPlanes; t++) {
              zeroBitPlanes = sb.zbpTree.decode(bio, row, col, t);
              if (zeroBitPlanes < t) break;
            }
            if (zeroBitPlanes >= maxPlanes) throw new PdfParseError('JPX: excessive leading zero planes');
          }
          const passes = readPassCount(bio);
          // One cleanup then three passes per subsequent plane. Bound the
          // total across layers BEFORE repeated merges or Tier-1 scans.
          if (cb.passes + passes > 3 * maxPlanes - 2)
            throw new PdfParseError('JPX: too many code-block passes');
          while (bio.getbit() === 1) {
            if (++lblock > 32) throw new PdfParseError('JPX: excessive packet length width');
          }
          // One length per segment touched, sized by just the passes added
          // to that segment in this packet (B.10.7.2).
          const end = cb.passes + passes;
          for (let pass = cb.passes; pass < end;) {
            const { raw, start, remaining } = segmentAt(coding.codeBlockStyle, pass);
            const take = Math.min(remaining, end - pass);
            const lenBits = lblock + Math.floor(Math.log2(take));
            if (lenBits > 32) throw new PdfParseError('JPX: excessive packet length width');
            const len = bio.read(lenBits);
            bodyLength += len;
            contrib.push({ cb, len, passes: take, lblock, zeroBitPlanes, raw, append: pass > start });
            pass += take;
          }
        }
      }
    }
    // Only the subband's contributing blocks are needed for synthesis.
    if (layer + 1 === tile.cod.layers) res.precincts.delete(precinct);
    bio.inalign();
    let headerEnd = bio.bp;
    if (tile.cod.eph) {
      const source = headers ?? data;
      if (source[headerEnd] !== 0xff || source[headerEnd + 1] !== 0x92)
        throw new PdfParseError('JPX: missing EPH marker');
      headerEnd += 2;
      if (work && !headers) work.packetBytes += 2;
    }
    if (!headers) body = headerEnd;
    if (bodyLength > part.byteLimit - body) throw new PdfParseError('JPX: packet exceeds tile length');
    if (bodyLength > data.length - body) throw new ShortPacket('body');
    if (bodyLength) rejectPacketMarker(data, body);
    for (const { cb, len, passes, lblock, zeroBitPlanes, raw, append } of contrib) {
      const chunk = data.subarray(body, body + len);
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
      cb.lblock = lblock;
      cb.zeroBitPlanes = zeroBitPlanes;
      body += len;
      if (work) work.packetBytes += len;
    }
    bytePos = body;
    headerPos = headerEnd;
    completePackets++;
    if (bodyLength) hasData = true;
  };

  try {
    visitPackets(tile, tile.cod, comps, readPacket);
    if (advancePart()) throw new PdfParseError(part.headers
      ? 'JPX: extra packed packet headers' : 'JPX: extra tile-part data');
  } catch (e) {
    rethrowLimit(e);
    if (!recover || partIndex !== tile.parts.length - 1 || part.data.length >= part.byteLimit ||
        !hasData || !(e instanceof ShortPacket)) throw e;
    return { components: comps, recovery: {
      reason: e.part === 'header' ? 'truncated-header' : 'truncated-body',
      completePackets, totalPackets, packetOffset: priorBytes + bytePos,
    } };
  }
  return { components: comps };
}
