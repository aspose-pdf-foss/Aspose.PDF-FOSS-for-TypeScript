/** Compose CSS layers while Flow retains the original layout sequence. */
import { retainStackingSlots, type CssStackingContext } from './cssbox.js';
import { currentPaintTransform, paintWithTransform } from './csstransformpaint.js';
import type { FlowPageArea, PlaceContext } from './flowelement.js';
import { normalizeContents, streamOf } from './pagecontent.js';
import type { PdfDict, PdfObject, PdfRef } from './types.js';
import { enc, serializeValue } from './serialize.js';
import { IDENTITY, invert, mul, type Matrix } from './text.js';

type PaintContext = Pick<PlaceContext, 'doc' | 'page'>;

interface Layer { rank: number; order: number; streams: PdfRef[]; flowBackground?: boolean; edgeInk?: boolean }
interface StreamPlacement {
  matrix?: Matrix;
  corrections: Map<Matrix | undefined, PdfRef | undefined>;
}
interface ContextSlot extends StreamPlacement {
  scope: CssStackingContext;
  marker: PdfRef;
  ordinary: PdfRef[];
  layers: Layer[];
}
interface RoutedLayer extends Layer, StreamPlacement {
  destination: CssStackingContext;
  ordinary?: 'before' | 'after';
}
interface FlowBackgrounds {
  layers: Layer[];
  matrix?: Matrix;
}
const activeLayers = new WeakMap<PdfDict, {
  layers: Layer[]; state: PageLayers; matrix?: Matrix; destination?: CssStackingContext; scope?: CssStackingContext;
  backgrounds: FlowBackgrounds;
  layer?: Pick<Layer, 'rank' | 'order'>;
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
  const sorted = [...layers].sort((a, b) => a.rank - b.rank || a.order - b.order
    || Number(b.flowBackground === true) - Number(a.flowBackground === true)
    || Number(b.edgeInk === true) - Number(a.edgeInk === true));
  return [
    ...sorted.filter(({ rank }) => rank < 0).map(({ streams }) => streams),
    ...ordinary,
    ...sorted.filter(({ rank }) => rank >= 0).map(({ streams }) => streams),
  ];
}

function captureContext<T>(ctx: PaintContext, layers: Layer[], state: PageLayers, paint: () => T, scope?: CssStackingContext) {
  const dict = ctx.page.Dict;
  const parent = activeLayers.get(dict);
  const matrix = currentPaintTransform(ctx.page);
  activeLayers.set(dict, { layers, state, matrix, scope: scope ?? parent?.scope, backgrounds: { layers, matrix } });
  try {
    return capture(ctx, paint);
  } finally {
    if (parent) activeLayers.set(dict, parent);
    else activeLayers.delete(dict);
  }
}

/** Ordinary block frames paint after negative z-index layers and before in-flow ink. */
export function paintCssFlowBackground(ctx: PaintContext, paint: () => void): void {
  const active = activeLayers.get(ctx.page.Dict);
  if (!active?.state.owner.separateFlowBackgrounds) { paint(); return; }
  const phase = active.backgrounds;
  const matrix = currentPaintTransform(ctx.page);
  const { streams } = capture(ctx, paint);
  if (streams.length === 0) return;
  const correction = layerCorrection(ctx.doc, matrix, phase.matrix);
  // Authored z-index is integral. Preserve the order of the block frames within this phase.
  phase.layers.push({ rank: -0.5, order: Infinity, streams: correction === undefined ? streams : [correction, ...streams] });
}

function captureFlowGroup<T>(ctx: PaintContext, paint: () => T): { result: T; streams: PdfRef[]; frames: PdfRef[][] } {
  const dict = ctx.page.Dict;
  const active = activeLayers.get(dict);
  if (active === undefined) return { ...capture(ctx, paint), frames: [] };
  const layers: Layer[] = [];
  activeLayers.set(dict, { ...active, backgrounds: { layers, matrix: currentPaintTransform(ctx.page) } });
  try {
    const { result, streams } = capture(ctx, paint);
    return { result, streams, frames: layers.map(layer => layer.streams) };
  } finally {
    activeLayers.set(dict, active);
  }
}

/** Keep an item's block frames inside its own paint group. Positioned descendants
 *  still use the enclosing stacking context for their z-index. */
export function paintCssFlowGroup<T>(ctx: PaintContext, paint: () => T): T {
  if (!activeLayers.get(ctx.page.Dict)?.state.owner.separateFlowBackgrounds) return paint();
  const { result, streams, frames } = captureFlowGroup(ctx, paint);
  if (streams.length > 0 || frames.length > 0) {
    const prior = normalizeContents(ctx.doc, ctx.page.Dict.get('Contents'));
    const group = frames.length === 0 ? streams : isolatedStreams(ctx.doc, [...frames, streams]);
    ctx.page.Dict.set('Contents', [...prior, ...group]);
  }
  return result;
}

/** Record a layer before drawing its children so equal ranks retain paint
 *  order even when a positioned ancestor leaves descendants in this scope. */
export function paintCssLayer<T>(
  ctx: PaintContext, rank: number, paint: () => T, order = Infinity, destination?: CssStackingContext, edgeInk?: boolean,
): T {
  const active = activeLayers.get(ctx.page.Dict);
  if (active === undefined) return paint();
  const { layers, state } = active;
  destination ??= active.destination;
  const start = layers.length;
  const slots = state.slots.length;
  const routed = state.routed.length;
  const layer: Layer = { rank, order, streams: [], edgeInk };
  const matrix = currentPaintTransform(ctx.page);
  if (destination === undefined) layers.push(layer);
  activeLayers.set(ctx.page.Dict, { ...active, destination, layer });
  let finished = false;
  try {
    const { result, streams, frames } = captureFlowGroup(ctx, paint);
    if (streams.length > 0 || frames.length > 0) {
      const correction = destination === undefined ? layerCorrection(ctx.doc, matrix, active.matrix) : undefined;
      const record = (part: PdfRef[], flowBackground = false): void => {
        if (part.length === 0) return;
        if (destination !== undefined) {
          state.routed.push({ ...layer, streams: part, flowBackground, destination, matrix, corrections: new Map() });
        } else {
          const placed = correction === undefined ? part : [correction, ...part];
          if (flowBackground) layers.push({ ...layer, streams: placed, flowBackground });
          else layer.streams = placed;
        }
      };
      // Fragments with the same DOM paint order share one background phase.
      // Unordered layers keep their decorations with their own content.
      if (frames.length > 0 && order === Infinity) record(isolatedStreams(ctx.doc, [...frames, streams]));
      else {
        for (const frame of frames) record(frame, true);
        record(streams);
      }
    }
    finished = true;
    return result;
  } finally {
    activeLayers.set(ctx.page.Dict, active);
    if (!finished) {
      layers.length = start;
      state.slots.length = slots;
      state.routed.length = routed;
    }
  }
}

/** Paint negative descendants over the owner frame and behind its ordinary
 *  in-flow content, including when those phases span several fragments. */
export function paintCssStackingContext<T>(ctx: PlaceContext, paint: () => T, scope?: CssStackingContext): T {
  const active = activeLayers.get(ctx.page.Dict);
  if (active === undefined) return paint();
  const layers: Layer[] = [];
  const { result, streams } = captureContext(ctx, layers, active.state, paint, scope);
  if (scope?.receivesRoutedInk) {
    const marker = contextMarker(ctx.doc);
    active.state.slots.push({ scope, marker, ordinary: streams, layers,
      matrix: currentPaintTransform(ctx.page), corrections: new Map() });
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

function streamsInContext(doc: PlaceContext['doc'], streams: PdfRef[], placement: StreamPlacement, matrix?: Matrix): PdfRef[] {
  if (streams.length === 0 || placement.matrix === matrix) return streams;
  const { corrections } = placement;
  if (!corrections.has(matrix)) corrections.set(matrix, layerCorrection(doc, placement.matrix, matrix));
  const ref = corrections.get(matrix);
  return ref === undefined ? streams : [ref, ...streams];
}

interface ContextFragments {
  matrix?: Matrix;
  fragments: ContextSlot[];
  layers: Layer[];
  before: PdfRef[][];
  after: PdfRef[][];
}

function composePage(doc: PlaceContext['doc'], state: PageLayers): PdfRef[] {
  if (state.slots.length === 0 && state.routed.length === 0)
    return isolatedStreams(doc, [state.before, ...layerOrder(state.layers, state.ordinary)]);

  const rootLayers = [...state.layers];
  const byMarker = new Map<PdfRef, ContextFragments | null>();
  const byScope = new Map<CssStackingContext, ContextFragments>();

  function register(scope: CssStackingContext, marker: PdfRef, matrix?: Matrix): ContextFragments {
    const group: ContextFragments = { matrix, fragments: [], layers: [], before: [], after: [] };
    byScope.set(scope, group);
    byMarker.set(marker, group);
    return group;
  }

  for (const slot of state.slots) {
    const group = byScope.get(slot.scope);
    if (group === undefined) register(slot.scope, slot.marker, slot.matrix).fragments.push(slot);
    else {
      group.fragments.push(slot);
      // The first marker emits the complete page-local stacking context.
      byMarker.set(slot.marker, null);
    }
  }

  function groupFor(scope: CssStackingContext): ContextFragments {
    const found = byScope.get(scope);
    if (found !== undefined) return found;
    // A repeating or continued descendant can reach a page where its
    // stacking ancestor has no fragment of its own.
    const parent = scope.parent === undefined ? undefined : groupFor(scope.parent);
    const marker = contextMarker(doc);
    const layer = { rank: scope.rank, order: scope.order, streams: [marker] };
    if (parent === undefined) rootLayers.push(layer);
    else parent.layers.push(layer);
    return register(scope, marker, parent?.matrix);
  }

  for (const layer of state.routed) {
    const group = groupFor(layer.destination);
    const streams = streamsInContext(doc, layer.streams, layer, group.matrix);
    if (layer.ordinary === undefined) group.layers.push({ ...layer, streams });
    else group[layer.ordinary].push(streams);
  }

  function expand(streams: PdfRef[]): PdfRef[] {
    return streams.flatMap(ref => {
      const group = byMarker.get(ref);
      if (group === undefined) return [ref];
      if (group === null) return [];
      const layers: Layer[] = [];
      const ordinary = [...group.before];
      for (const fragment of group.fragments) {
        ordinary.push(streamsInContext(doc, fragment.ordinary, fragment, group.matrix));
        for (const layer of fragment.layers) {
          layers.push({ ...layer, streams: streamsInContext(doc, layer.streams, fragment, group.matrix) });
        }
      }
      const groups = layerOrder([...layers, ...group.layers], [...ordinary, ...group.after]);
      return isolatedStreams(doc, groups.map(expand));
    });
  }

  const groups = layerOrder(rootLayers, state.ordinary);
  return isolatedStreams(doc, [state.before, ...groups.map(expand)]);
}

/** One scope per HTML placement. Existing page content stays below that
 *  placement. A different writer can append to the page between placements. */
export class CssPaintOrder {
  separateFlowBackgrounds = false;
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

/** Reenter the placement's page and transform after normal flow has left it. */
export function captureCssPlacement(ctx: PaintContext) {
  const active = activeLayers.get(ctx.page.Dict);
  const matrix = currentPaintTransform(ctx.page);
  if (active?.scope !== undefined) retainStackingSlots(active.scope);
  return {
    scope: active?.scope,
    paint(paint: () => void): void {
      const draw = () => {
        const current = currentPaintTransform(ctx.page);
        if (matrix === current) paint();
        else paintWithTransform(ctx, mul(matrix ?? IDENTITY, current === undefined ? IDENTITY : invert(current)), paint);
      };
      if (active !== undefined && activeLayers.get(ctx.page.Dict)?.state.owner !== active.state.owner)
        active.state.owner.paint(ctx, draw);
      else draw();
    },
  };
}

// Grid ink continued from an earlier page paints after ordinary block frames
// and before ordinary text placed on the destination page.
const gridContinuationRank = -0.25;

export function paintCssGridContinuation<T>(ctx: PaintContext, paint: () => T): T {
  if (activeLayers.get(ctx.page.Dict)?.layer !== undefined) return paintCssFlowGroup(ctx, paint);
  return paintCssLayer(ctx, gridContinuationRank, paint);
}

/** A translated line keeps its source stacking context. Its stream already
 *  carries the composed transform and clip in the destination page's space. */
export function paintCssPageSlice(
  source: PaintContext['page'], page: PaintContext['page'], paint: () => void, clipText?: FlowPageArea['clipText'],
): void {
  const active = activeLayers.get(source.Dict);
  if (active === undefined || (active.scope === undefined && !clipText)) {
    paint();
    return;
  }
  const destination = clipText ? active.destination ?? active.scope : active.scope;
  const ctx = { doc: page.Document, page };
  const { owner } = active.state;
  const captureSlice = () => {
    if (clipText) {
      if (destination !== undefined) retainStackingSlots(destination);
      // A positioned box's clipped ink stays at its own rank and DOM order.
      const rank = active.layer?.rank ?? (clipText === true ? gridContinuationRank : 0);
      paintCssLayer(ctx, rank, paint, active.layer?.order, destination, true);
      return;
    }
    if (destination === undefined) return;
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
