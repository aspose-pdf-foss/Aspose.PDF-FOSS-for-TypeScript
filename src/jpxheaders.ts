// JPEG 2000 progression volumes and packed packet headers (Annex A.6–7).
import { PdfParseError } from './errors.js';
import type { CodingStyle } from './jpxparams.js';

export interface ProgressionVolume {
  firstRes: number; endRes: number;
  firstComp: number; endComp: number;
  endLayer: number;
  order: CodingStyle['progression'];
}

export function readProgressions(seg: Uint8Array, components: number): ProgressionVolume[] {
  // SIZ limits this decoder to one-byte component indices.
  if (!seg.length || seg.length % 7) throw new PdfParseError('JPX: invalid POC length');
  const volumes: ProgressionVolume[] = [];
  for (let i = 0; i < seg.length; i += 7) {
    const firstRes = seg[i], firstComp = seg[i + 1], endLayer = seg[i + 2] * 256 + seg[i + 3];
    const endRes = seg[i + 4], endComp = seg[i + 5], order = seg[i + 6];
    // Validate layer and resolution bounds after resolving tile overrides.
    if (firstRes >= endRes || firstComp >= endComp || endComp > components || !endLayer || order > 4)
      throw new PdfParseError('JPX: invalid POC range or progression order');
    volumes.push({ firstRes, endRes, firstComp, endComp, endLayer, order: order as CodingStyle['progression'] });
  }
  return volumes;
}

/** Zppm spans the main header. Zppt restarts for each tile-part. */
export class HeaderFragments {
  private readonly fragments: Uint8Array[] = [];

  constructor(private readonly marker: 'PPM' | 'PPT') {}

  add(seg: Uint8Array): void {
    if (!seg.length) throw new PdfParseError(`JPX: missing ${this.marker} index`);
    const index = seg[0];
    if (this.fragments[index]) throw new PdfParseError(`JPX: duplicate ${this.marker} index ${index}`);
    this.fragments[index] = seg.subarray(1);
  }

  join(): Uint8Array {
    if (this.fragments.length === 1) return this.fragments[0];
    let length = 0;
    for (let i = 0; i < this.fragments.length; i++) {
      if (!this.fragments[i]) throw new PdfParseError(`JPX: missing ${this.marker} index ${i}`);
      length += this.fragments[i].length;
    }
    const bytes = new Uint8Array(length);
    let pos = 0;
    for (const fragment of this.fragments) {
      bytes.set(fragment, pos);
      pos += fragment.length;
    }
    return bytes;
  }
}

/** Each Nppm record belongs to the next physical SOT, before indexing
 * parts by tile number. Even the length field can span marker segments. */
export class PpmReader {
  private pos = 0;
  constructor(private readonly bytes: Uint8Array) {}

  next(): Uint8Array {
    const { bytes, pos } = this;
    if (bytes.length - pos < 4) throw new PdfParseError('JPX: missing PPM tile-part header length');
    const length = new DataView(bytes.buffer, bytes.byteOffset + pos, 4).getUint32(0);
    this.pos += 4;
    if (length > bytes.length - this.pos) throw new PdfParseError('JPX: short PPM packed headers');
    const record = bytes.subarray(this.pos, this.pos + length);
    this.pos += length;
    return record;
  }

  finish(): void {
    if (this.pos !== this.bytes.length) throw new PdfParseError('JPX: extra PPM tile-part headers');
  }
}
