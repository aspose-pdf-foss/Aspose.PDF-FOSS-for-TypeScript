// JPEG 2000 reference-grid geometry and packet order (Annex B).
import type { ComponentSpec, Tile } from './jpx.js';
import type { CodingStyle, ComponentCoding } from './jpxparams.js';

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
  cod: ComponentCoding, level: number): ResolutionGrid {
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
  // Every POC range covers all precincts in its component/resolution
  // pairs. A single next-layer counter per pair avoids duplicate packets
  // when volumes overlap, including the final COD fallback.
  const next = components.map(component => component.map(() => 0));
  const grids = components.flat().filter(res => res.count);
  const remaining = new Set(grids);
  for (const volume of tile.progressions) {
    if (!remaining.size) return;
    const active = grids.filter(r => r.level >= volume.firstRes && r.level < volume.endRes &&
      r.component >= volume.firstComp && r.component < volume.endComp &&
      next[r.component][r.level] < volume.endLayer);
    visitVolume(tile, active, next, volume.order, volume.endLayer, visit);
    for (const r of active) {
      next[r.component][r.level] = volume.endLayer;
      if (volume.endLayer === cod.layers) remaining.delete(r);
    }
  }
  visitVolume(tile, [...remaining], next, cod.progression, cod.layers, visit);
}

function visitVolume<R extends ResolutionGrid>(
  tile: Tile, grids: R[], next: number[][], progression: CodingStyle['progression'], layers: number,
  visit: (res: R, precinct: number, layer: number) => void,
): void {
  if (!grids.length) return;
  const start = (r: R) => next[r.component][r.level];
  if (progression < 2) {
    grids.sort((a, b) => a.level - b.level || a.component - b.component);
    const emit = (group: R[]) => {
      const first = Math.min(...group.map(start));
      for (let l = first; l < layers; l++) for (const res of group) {
        if (l >= start(res)) for (let p = 0; p < res.count; p++) visit(res, p, l);
      }
    };
    if (progression === 0) emit(grids); // LRCP
    else { // RLCP
      for (let i = 0; i < grids.length;) {
        let end = i + 1;
        while (end < grids.length && grids[end].level === grids[i].level) end++;
        emit(grids.slice(i, end));
        i = end;
      }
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
  for (const res of grids) {
    const cursor = { res, p: 0, x: 0, y: 0 };
    position(cursor);
    cursors.push(cursor);
  }
  while (cursors.length) {
    let first = 0;
    for (let i = 1; i < cursors.length; i++) if (compare(cursors[i], cursors[first]) < 0) first = i;
    const cursor = cursors[first];
    for (let l = start(cursor.res); l < layers; l++) visit(cursor.res, cursor.p, l);
    if (++cursor.p === cursor.res.count) cursors.splice(first, 1);
    else position(cursor);
  }
}
