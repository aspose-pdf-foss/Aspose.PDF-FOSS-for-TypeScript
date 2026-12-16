// JPEG 2000 component samples on the image reference grid (Annex B.2).
import type { Codestream } from './jpx.js';
import type { Bounds } from './jpxgrid.js';

const clamp = (v: number, max: number) => Math.min(max, Math.max(0, v));
const round = (v: number) => v < 0 ? -Math.round(-v) : Math.round(v);
const to8 = (v: number, max: number) => max === 255 ? v : Math.round(v * 255 / max);

/** Store each reconstructed sample in the reference pixels it covers.
 * A cell can cross a tile boundary. Only the image edges clip its extent. */
export class JpxSamples {
  private readonly data: Uint8Array | Uint16Array;

  constructor(private cs: Codestream, private sycc: boolean) {
    const length = (cs.xsiz - cs.xosiz) * (cs.ysiz - cs.yosiz) * cs.comps.length;
    // Keep sYCC at source precision until after the matrix and clipping.
    this.data = sycc && cs.comps.some(c => c.precision > 8) ? new Uint16Array(length) : new Uint8Array(length);
  }

  write(c: number, bounds: Bounds, plane: Float32Array): void {
    const { data, cs, sycc } = this;
    const { xrSiz: dx, yrSiz: dy, precision, signed } = cs.comps[c];
    const { xsiz, ysiz, xosiz, yosiz } = cs;
    const width = xsiz - xosiz, nc = cs.comps.length;
    const half = 2 ** (precision - 1), max = 2 * half - 1;
    const firstX = Math.ceil(xosiz / dx), firstY = Math.ceil(yosiz / dy);
    let i = 0;
    for (let y = bounds.y0; y < bounds.y1; y++) {
      const top = y === firstY ? yosiz : y * dy;
      const bottom = Math.min(ysiz, (y + 1) * dy);
      for (let x = bounds.x0; x < bounds.x1; x++) {
        const v = round(plane[i++]);
        // Signed values remain centred through the inverse transform.
        // Bias their clipped range for output, or undo the unsigned DC shift.
        const sample = signed ? Math.min(half - 1, Math.max(-half, v)) + half : clamp(v + half, max);
        const value = sycc ? sample : to8(sample, max);
        if (dx === 1 && dy === 1) {
          data[((y - yosiz) * width + x - xosiz) * nc + c] = value;
          continue;
        }
        const left = x === firstX ? xosiz : x * dx;
        const right = Math.min(xsiz, (x + 1) * dx);
        for (let row = top; row < bottom; row++) {
          let offset = ((row - yosiz) * width + left - xosiz) * nc + c;
          for (let col = left; col < right; col++, offset += nc) data[offset] = value;
        }
      }
    }
  }

  finish(): Uint8Array {
    const { data, cs } = this;
    const out = data instanceof Uint8Array ? data : new Uint8Array(data.length);
    if (!this.sycc) return out;
    const [ySpec, cbSpec, crSpec] = cs.comps;
    const max = 2 ** ySpec.precision - 1;
    const neutralCb = 2 ** (cbSpec.precision - 1), neutralCr = 2 ** (crSpec.precision - 1);
    for (let i = 0; i < data.length; i += 3) {
      const y = data[i], cb = data[i + 1] - neutralCb, cr = data[i + 2] - neutralCr;
      out[i] = to8(clamp(round(y + 1.402 * cr), max), max);
      out[i + 1] = to8(clamp(round(y - 0.344136 * cb - 0.714136 * cr), max), max);
      out[i + 2] = to8(clamp(round(y + 1.772 * cb), max), max);
    }
    return out;
  }
}
