// JPEG 2000 reference-grid geometry and packet order (Annex B).
import type { CodingStyle, ComponentSpec, Tile } from './jpx.js';

export interface Bounds { x0: number; y0: number; x1: number; y1: number }
export interface ResolutionGrid extends Bounds {
  component: number;
  level: number;
  // Precinct origin and dimensions in resolution samples.
  px0: number; py0: number; pw: number; ph: number;
  cols: number; count: number;
  // Distance between samples on the reference grid.
  dx: number; dy: number;
}

/** Project both edges separately. Rounding just the width loses the phase
 * of clipped tiles and creates samples in empty edge intersections. */
export function resolutionGrid(tile: Tile, comp: ComponentSpec, component: number,
  cod: CodingStyle, level: number): ResolutionGrid {
  const scale = 2 ** (cod.levels - level);
  const dx = comp.xrSiz * scale, dy = comp.yrSiz * scale;
  const x0 = Math.ceil(tile.x0 / dx), y0 = Math.ceil(tile.y0 / dy);
  const x1 = Math.ceil(tile.x1 / dx), y1 = Math.ceil(tile.y1 / dy);
  const { width: pw, height: ph } = cod.precincts[level];
  const px0 = Math.floor(x0 / pw) * pw, py0 = Math.floor(y0 / ph) * ph;
  const cols = x1 > x0 ? Math.ceil((x1 - px0) / pw) : 0;
  const rows = y1 > y0 ? Math.ceil((y1 - py0) / ph) : 0;
  return { component, level, x0, y0, x1, y1, dx, dy, px0, py0, pw, ph, cols, count: cols * rows };
}

/** Low-pass samples occupy even absolute coordinates, high-pass odd ones. */
export function subbandBounds(r: ResolutionGrid, type: 'LL' | 'HL' | 'LH' | 'HH'): Bounds {
  const { x0, y0, x1, y1 } = r;
  if (!r.level) return { x0, y0, x1, y1 };
  const x = type[0] === 'H' ? Math.floor : Math.ceil;
  const y = type[1] === 'H' ? Math.floor : Math.ceil;
  return { x0: x(x0 / 2), y0: y(y0 / 2), x1: x(x1 / 2), y1: y(y1 / 2) };
}

/** Visit packets without materializing a list proportional to layers × precincts. */
export function visitPackets<R extends ResolutionGrid>(
  tile: Tile, cod: CodingStyle, components: R[][],
  visit: (res: R, precinct: number, layer: number) => void,
): void {
  const { layers, levels, progression } = cod;
  if (progression < 2) {
    const emit = (r: number, l: number) => {
      for (const component of components) {
        const res = component[r];
        for (let p = 0; p < res.count; p++) visit(res, p, l);
      }
    };
    if (progression === 0) { // LRCP
      for (let l = 0; l < layers; l++) for (let r = 0; r <= levels; r++) emit(r, l);
    } else { // RLCP
      for (let r = 0; r <= levels; r++) for (let l = 0; l < layers; l++) emit(r, l);
    }
    return;
  }

  // Each resolution is already in raster order. Merge one cursor per
  // component/resolution, comparing positions in the common reference grid.
  type Cursor = { res: R; p: number; x: number; y: number };
  function position(c: Cursor) {
    const r = c.res;
    c.x = Math.max(tile.x0, (r.px0 + (c.p % r.cols) * r.pw) * r.dx);
    c.y = Math.max(tile.y0, (r.py0 + Math.floor(c.p / r.cols) * r.ph) * r.dy);
  }
  function compare(a: Cursor, b: Cursor) {
    const r = a.res.level - b.res.level, c = a.res.component - b.res.component;
    const p = a.y - b.y || a.x - b.x;
    if (progression === 2) return r || p || c; // RPCL
    if (progression === 3) return p || c || r; // PCRL
    return c || p || r; // CPRL
  }
  const cursors: Cursor[] = [];
  for (const component of components) for (const res of component) {
    if (!res.count) continue;
    const cursor = { res, p: 0, x: 0, y: 0 };
    position(cursor);
    cursors.push(cursor);
  }
  while (cursors.length) {
    let first = 0;
    for (let i = 1; i < cursors.length; i++) if (compare(cursors[i], cursors[first]) < 0) first = i;
    const cursor = cursors[first];
    for (let l = 0; l < layers; l++) visit(cursor.res, cursor.p, l);
    if (++cursor.p === cursor.res.count) cursors.splice(first, 1);
    else position(cursor);
  }
}
