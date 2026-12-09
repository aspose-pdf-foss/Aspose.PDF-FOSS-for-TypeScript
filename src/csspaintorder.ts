/** Compose CSS layers while Flow retains the original layout sequence. */
import type { PlaceContext } from './flowelement.js';
import { normalizeContents, streamOf } from './pagecontent.js';
import type { PdfDict, PdfObject, PdfRef } from './types.js';
import { enc } from './serialize.js';

interface Layer { rank: number; order: number; streams: PdfRef[] }
const activeLayers = new WeakMap<PdfDict, Layer[]>();
const isolation = new WeakMap<PlaceContext['doc'], { save: PdfRef; restore: PdfRef }>();

function capture<T>({ doc, page }: PlaceContext, paint: () => T): { result: T; streams: PdfRef[] } {
  const prior = page.Dict.get('Contents');
  page.Dict.delete('Contents');
  try {
    const result = paint();
    return { result, streams: normalizeContents(doc, page.Dict.get('Contents')) };
  } finally {
    if (prior === undefined) page.Dict.delete('Contents');
    else page.Dict.set('Contents', prior);
  }
}

function isolatedStreams(doc: PlaceContext['doc'], groups: PdfRef[][]): PdfRef[] {
  let delimiters = isolation.get(doc);
  if (delimiters === undefined) {
    delimiters = { save: doc.allocObject(streamOf(enc('q'))), restore: doc.allocObject(streamOf(enc('Q'))) };
    isolation.set(doc, delimiters);
  }
  const result: PdfRef[] = [];
  for (const streams of groups) {
    if (streams.length === 0) continue;
    result.push(delimiters.save);
    for (const stream of streams) result.push(stream);
    result.push(delimiters.restore);
  }
  return result;
}

function layerOrder(layers: Layer[], ordinary: PdfRef[][]): PdfRef[][] {
  const sorted = [...layers].sort((a, b) => a.rank - b.rank || a.order - b.order);
  return [
    ...sorted.filter(({ rank }) => rank < 0).map(({ streams }) => streams),
    ...ordinary,
    ...sorted.filter(({ rank }) => rank >= 0).map(({ streams }) => streams),
  ];
}

function captureContext<T>(ctx: PlaceContext, layers: Layer[], paint: () => T) {
  const dict = ctx.page.Dict;
  const parent = activeLayers.get(dict);
  activeLayers.set(dict, layers);
  try {
    return capture(ctx, paint);
  } finally {
    if (parent) activeLayers.set(dict, parent);
    else activeLayers.delete(dict);
  }
}

/** Record a layer before drawing its children so equal ranks retain paint
 *  order even when a positioned ancestor leaves descendants in this scope. */
export function paintCssLayer<T>(ctx: PlaceContext, rank: number, paint: () => T, order = Infinity): T {
  const layers = activeLayers.get(ctx.page.Dict);
  if (layers === undefined) return paint();
  const start = layers.length;
  const layer: Layer = { rank, order, streams: [] };
  layers.push(layer);
  let finished = false;
  try {
    const { result, streams } = capture(ctx, paint);
    layer.streams = streams;
    finished = true;
    return result;
  } finally {
    if (!finished) layers.length = start;
  }
}

/** The owner's frame has already drawn. Negative descendants paint over it
 *  and behind the ordinary in-flow content of this stacking context. */
export function paintCssStackingContext<T>(ctx: PlaceContext, paint: () => T): T {
  if (!activeLayers.has(ctx.page.Dict)) return paint();
  const layers: Layer[] = [];
  const { result, streams } = captureContext(ctx, layers, paint);
  if (streams.length || layers.some((layer) => layer.streams.length)) {
    const prior = normalizeContents(ctx.doc, ctx.page.Dict.get('Contents'));
    ctx.page.Dict.set('Contents', isolatedStreams(ctx.doc, [prior, ...layerOrder(layers, [streams])]));
  }
  return result;
}

interface PageLayers {
  before: PdfRef[];
  ordinary: PdfRef[][];
  layers: Layer[];
  contents?: PdfObject;
}

/** One scope per HTML placement. Existing page content stays below that
 *  placement. A different writer can append to the page between placements. */
export class CssPaintOrder {
  private readonly pages = new WeakMap<PdfDict, PageLayers>();

  paint<T>(ctx: PlaceContext, paint: () => T): T {
    const dict = ctx.page.Dict;
    const contents = dict.get('Contents');
    const saved = this.pages.get(dict);
    const state: PageLayers = saved !== undefined && saved.contents === contents ? saved : {
      before: normalizeContents(ctx.doc, contents), ordinary: [], layers: [], contents,
    };
    const start = state.layers.length;
    const before = state.ordinary.length;
    let finished = false;
    try {
      const { result, streams } = captureContext(ctx, state.layers, paint);
      if (streams.length) state.ordinary.push(streams);
      if (streams.length || state.layers.length > start) {
        state.contents = isolatedStreams(ctx.doc, [state.before, ...layerOrder(state.layers, state.ordinary)]);
        dict.set('Contents', state.contents);
        this.pages.set(dict, state);
      }
      finished = true;
      return result;
    } finally {
      if (!finished) {
        state.layers.length = start;
        state.ordinary.length = before;
      }
    }
  }
}
