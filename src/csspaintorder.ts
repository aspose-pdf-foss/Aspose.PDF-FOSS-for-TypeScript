/** Compose CSS layers while Flow retains the original layout sequence. */
import type { CssStackingContext } from './cssbox.js';
import { currentPaintTransform } from './csstransformpaint.js';
import type { PlaceContext } from './flowelement.js';
import { normalizeContents, streamOf } from './pagecontent.js';
import type { PdfDict, PdfObject, PdfRef } from './types.js';
import { enc, serializeValue } from './serialize.js';
import { IDENTITY, invert, mul, type Matrix } from './text.js';

type PaintContext = Pick<PlaceContext, 'doc' | 'page'>;

interface Layer { rank: number; order: number; streams: PdfRef[] }
interface ContextSlot {
  scope: CssStackingContext;
  marker: PdfRef;
  ordinary: PdfRef[];
  layers: Layer[];
  matrix?: Matrix;
}
interface RoutedLayer extends Layer {
  destination: CssStackingContext;
  matrix?: Matrix;
  corrections: Map<Matrix | undefined, PdfRef | undefined>;
  ordinary?: 'before' | 'after';
}
const activeLayers = new WeakMap<PdfDict, {
  layers: Layer[]; state: PageLayers; matrix?: Matrix; destination?: CssStackingContext; scope?: CssStackingContext;
}>();
const isolation = new WeakMap<PlaceContext['doc'], { save: PdfRef; restore: PdfRef }>();
const markers = new WeakMap<PlaceContext['doc'], PdfRef>();

function contextMarker(doc: PlaceContext['doc']): PdfRef {
  let marker = markers.get(doc);
  if (marker === undefined) {
    marker = doc.allocObject(streamOf(enc('')));
    markers.set(doc, marker);
  }
  // Capture and transforms retain the ref objects. Each occurrence identifies
  // a different context even though all marker refs resolve to one stream.
  return { ...marker };
}

function capture<T>({ doc, page }: PaintContext, paint: () => T): { result: T; streams: PdfRef[] } {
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

function captureContext<T>(ctx: PaintContext, layers: Layer[], state: PageLayers, paint: () => T, scope?: CssStackingContext) {
  const dict = ctx.page.Dict;
  const parent = activeLayers.get(dict);
  activeLayers.set(dict, { layers, state, matrix: currentPaintTransform(ctx.page), scope: scope ?? parent?.scope });
  try {
    return capture(ctx, paint);
  } finally {
    if (parent) activeLayers.set(dict, parent);
    else activeLayers.delete(dict);
  }
}

/** Record a layer before drawing its children so equal ranks retain paint
 *  order even when a positioned ancestor leaves descendants in this scope. */
export function paintCssLayer<T>(
  ctx: PlaceContext, rank: number, paint: () => T, order = Infinity, destination?: CssStackingContext,
): T {
  const active = activeLayers.get(ctx.page.Dict);
  if (active === undefined) return paint();
  const { layers, state } = active;
  destination ??= active.destination;
  const start = layers.length;
  const slots = state.slots.length;
  const routed = state.routed.length;
  const layer: Layer = { rank, order, streams: [] };
  const matrix = currentPaintTransform(ctx.page);
  if (destination === undefined) layers.push(layer);
  else activeLayers.set(ctx.page.Dict, { ...active, destination });
  let finished = false;
  try {
    const { result, streams } = capture(ctx, paint);
    if (streams.length > 0) {
      if (destination === undefined) {
        const correction = layerCorrection(ctx.doc, matrix, active.matrix);
        layer.streams = correction === undefined ? streams : [correction, ...streams];
      } else {
        state.routed.push({ ...layer, streams, destination, matrix, corrections: new Map() });
      }
    }
    finished = true;
    return result;
  } finally {
    if (destination !== undefined) activeLayers.set(ctx.page.Dict, active);
    if (!finished) {
      layers.length = start;
      state.slots.length = slots;
      state.routed.length = routed;
    }
  }
}

/** The owner's frame has already drawn. Negative descendants paint over it
 *  and behind the ordinary in-flow content of this stacking context. */
export function paintCssStackingContext<T>(ctx: PlaceContext, paint: () => T, scope?: CssStackingContext): T {
  const active = activeLayers.get(ctx.page.Dict);
  if (active === undefined) return paint();
  const layers: Layer[] = [];
  const { result, streams } = captureContext(ctx, layers, active.state, paint, scope);
  if (scope?.receivesRoutedInk) {
    const marker = contextMarker(ctx.doc);
    active.state.slots.push({ scope, marker, ordinary: streams, layers, matrix: currentPaintTransform(ctx.page) });
    const prior = normalizeContents(ctx.doc, ctx.page.Dict.get('Contents'));
    ctx.page.Dict.set('Contents', [...prior, marker]);
  } else if (streams.length || layers.some((layer) => layer.streams.length)) {
    const prior = normalizeContents(ctx.doc, ctx.page.Dict.get('Contents'));
    ctx.page.Dict.set('Contents', isolatedStreams(ctx.doc, [prior, ...layerOrder(layers, [streams])]));
  }
  return result;
}

interface PageLayers {
  owner: CssPaintOrder;
  before: PdfRef[];
  ordinary: PdfRef[][];
  layers: Layer[];
  slots: ContextSlot[];
  routed: RoutedLayer[];
  contents?: PdfObject;
}

/** Preserve the matrix at placement even when the ink is captured by a
 *  different context. The annotations already have their placement matrix. */
function layerCorrection(doc: PlaceContext['doc'], from?: Matrix, to?: Matrix): PdfRef | undefined {
  if (from === to) return undefined;
  if (to !== undefined) {
    const [a, b, c, d] = to;
    const determinant = a * d - b * c;
    if (determinant === 0 || !Number.isFinite(determinant)) return undefined;
  }
  const correction = mul(from ?? IDENTITY, to === undefined ? IDENTITY : invert(to));
  if (!correction.every(Number.isFinite) || correction.every((value, i) => value === IDENTITY[i])) return undefined;
  return doc.allocObject(streamOf(enc(`${correction.map(serializeValue).join(' ')} cm`)));
}

function streamsInContext(doc: PlaceContext['doc'], layer: RoutedLayer, matrix?: Matrix): PdfRef[] {
  if (!layer.corrections.has(matrix)) layer.corrections.set(matrix, layerCorrection(doc, layer.matrix, matrix));
  const ref = layer.corrections.get(matrix);
  return ref === undefined ? layer.streams : [ref, ...layer.streams];
}

function composePage(doc: PlaceContext['doc'], state: PageLayers): PdfRef[] {
  if (state.slots.length === 0 && state.routed.length === 0)
    return isolatedStreams(doc, [state.before, ...layerOrder(state.layers, state.ordinary)]);

  const rootLayers = [...state.layers];
  const byMarker = new Map<PdfRef, ContextSlot>();
  const byScope = new Map<CssStackingContext, { first: ContextSlot; last: ContextSlot }>();
  const additions = new Map<ContextSlot, { layers: Layer[]; before: PdfRef[][]; after: PdfRef[][] }>();
  for (const slot of state.slots) {
    byMarker.set(slot.marker, slot);
    const found = byScope.get(slot.scope);
    if (found === undefined) byScope.set(slot.scope, { first: slot, last: slot });
    else found.last = slot;
  }

  function addedTo(slot: ContextSlot) {
    let added = additions.get(slot);
    if (added === undefined) {
      added = { layers: [], before: [], after: [] };
      additions.set(slot, added);
    }
    return added;
  }

  function slotFor(scope: CssStackingContext, rank: number): ContextSlot {
    const found = byScope.get(scope);
    if (found !== undefined) return rank < 0 ? found.first : found.last;
    // A repeating or continued descendant can reach a page where its
    // stacking ancestor has no fragment of its own.
    const parent = scope.parent === undefined ? undefined : slotFor(scope.parent, scope.rank);
    const marker = contextMarker(doc);
    const slot = { scope, marker, ordinary: [], layers: [], matrix: parent?.matrix };
    byScope.set(scope, { first: slot, last: slot });
    byMarker.set(marker, slot);
    const layer = { rank: scope.rank, order: scope.order, streams: [marker] };
    if (parent === undefined) rootLayers.push(layer);
    else addedTo(parent).layers.push(layer);
    return slot;
  }

  for (const layer of state.routed) {
    const slot = slotFor(layer.destination, layer.ordinary === 'before' ? -1 : layer.rank);
    const streams = streamsInContext(doc, layer, slot.matrix);
    const added = addedTo(slot);
    if (layer.ordinary === undefined) added.layers.push({ ...layer, streams });
    else added[layer.ordinary].push(streams);
  }

  function expand(streams: PdfRef[]): PdfRef[] {
    return streams.flatMap(ref => {
      const slot = byMarker.get(ref);
      if (slot === undefined) return [ref];
      const added = additions.get(slot);
      const groups = layerOrder([...slot.layers, ...(added?.layers ?? [])],
        [...(added?.before ?? []), slot.ordinary, ...(added?.after ?? [])]);
      return isolatedStreams(doc, groups.map(expand));
    });
  }

  const groups = layerOrder(rootLayers, state.ordinary);
  return isolatedStreams(doc, [state.before, ...groups.map(expand)]);
}

/** One scope per HTML placement. Existing page content stays below that
 *  placement. A different writer can append to the page between placements. */
export class CssPaintOrder {
  private readonly pages = new WeakMap<PdfDict, PageLayers>();

  paint<T>(ctx: PaintContext, paint: () => T): T {
    const dict = ctx.page.Dict;
    const contents = dict.get('Contents');
    const saved = this.pages.get(dict);
    const state: PageLayers = saved !== undefined && saved.contents === contents ? saved : {
      owner: this, before: normalizeContents(ctx.doc, contents), ordinary: [], layers: [], slots: [], routed: [], contents,
    };
    const start = state.layers.length;
    const before = state.ordinary.length;
    const slots = state.slots.length;
    const routed = state.routed.length;
    let finished = false;
    try {
      const { result, streams } = captureContext(ctx, state.layers, state, paint);
      if (streams.length) state.ordinary.push(streams);
      if (streams.length || state.layers.length > start || state.routed.length > routed) {
        state.contents = composePage(ctx.doc, state);
        dict.set('Contents', state.contents);
        this.pages.set(dict, state);
      }
      finished = true;
      return result;
    } finally {
      if (!finished) {
        state.layers.length = start;
        state.ordinary.length = before;
        state.slots.length = slots;
        state.routed.length = routed;
      }
    }
  }
}

/** A translated line keeps its source stacking context. Its stream already
 *  carries the composed transform and clip in the destination page's space. */
export function paintCssPageSlice(source: PaintContext['page'], page: PaintContext['page'], paint: () => void): void {
  const active = activeLayers.get(source.Dict);
  if (active?.scope === undefined) {
    paint();
    return;
  }
  const destination = active.scope;
  const ctx = { doc: page.Document, page };
  const { owner } = active.state;
  const captureSlice = () => {
    const target = activeLayers.get(page.Dict)!;
    // Keep an inline box and its text inside the same translated clip.
    activeLayers.delete(page.Dict);
    try {
      const { streams } = capture(ctx, paint);
      if (streams.length > 0) {
        target.state.routed.push({
          destination, rank: 0, order: 0, streams, corrections: new Map(),
          ordinary: source.Number < page.Number ? 'before' : 'after',
        });
      }
    } finally {
      activeLayers.set(page.Dict, target);
    }
  };
  if (activeLayers.get(page.Dict)?.state.owner === owner) captureSlice();
  else owner.paint(ctx, captureSlice);
}
