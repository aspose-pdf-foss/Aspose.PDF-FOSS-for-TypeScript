/** Flex line sizing and positions in CSS pixels. Content measurement and
 *  painting are supplied by the HTML mapper. */
import type { ComputedStyle } from './cssprop.js';
import type { BaselineOffsets } from './flowelement.js';

type Margins = [number | undefined, number | undefined];
type Align = Exclude<ComputedStyle['alignSelf'], 'auto'>;

interface CrossSize {
  size: number;
  min: number;
  max: number;
  auto: boolean;
  baselines?: BaselineOffsets;
}

export interface FlexItem<T> {
  value: T;
  order: number;
  grow: number;
  shrink: number;
  basis: number;
  min: number;
  max: number;
  mainInsets: number;
  crossInsets: number;
  /** Leading and trailing margins in flex-axis order. Undefined is auto. */
  mainMargins: Margins;
  crossMargins: Margins;
  align: Align;
  crossSize(main: number): CrossSize;
}

export interface FlexAxes {
  row: boolean;
  reverse: boolean;
  wrap: boolean;
  wrapReverse: boolean;
}

export function flexAxes(style: ComputedStyle): FlexAxes {
  return {
    row: style.flexDirection.startsWith('row'),
    reverse: style.flexDirection.endsWith('reverse'),
    wrap: style.flexWrap !== 'nowrap',
    wrapReverse: style.flexWrap === 'wrap-reverse',
  };
}

interface Item<T> {
  item: FlexItem<T>;
  hypothetical: number;
  outer: number;
  main: number;
  cross: CrossSize;
}

export interface FlexRect<T> {
  value: T;
  x: number;
  y: number;
  width: number;
  height: number;
  /** Row bounds include cross-axis space left by item alignment. */
  row?: { top: number; height: number };
  /** Stretched geometry when a later row resumes at a forced break. */
  continuedRow?: { y: number; height: number; growth: number; marginBottom: number };
  baselineGroup?: 0 | 1;
}

function clamp(n: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, n));
}

function marginSum(margins: Margins): number {
  return (margins[0] ?? 0) + (margins[1] ?? 0);
}

/** CSS Flexbox §9.7. Recompute free space after freezing the items whose
 *  minimum or maximum stopped them, using the original bases as weights. */
function resolveMain<T>(line: Item<T>[], size: number, gap: number): void {
  const capacity = size - Math.max(0, line.length - 1) * gap
    - line.reduce((n, it) => n + it.outer, 0);
  const growing = line.reduce((n, it) => n + it.hypothetical, 0) < capacity;
  const factor = (it: Item<T>) => growing ? it.item.grow : it.item.shrink;
  const weight = (it: Item<T>) => growing ? factor(it) : factor(it) * it.item.basis;
  let frozenSize = 0;
  let flexible = line.filter((it) => {
    if (factor(it) > 0 && (growing ? it.item.basis <= it.hypothetical : it.item.basis >= it.hypothetical))
      return true;
    frozenSize += it.main;
    return false;
  });
  const initialFree = capacity - frozenSize - flexible.reduce((n, it) => n + it.item.basis, 0);
  while (flexible.length > 0) {
    const remaining = capacity - frozenSize - flexible.reduce((n, it) => n + it.item.basis, 0);
    const fraction = flexible.reduce((n, it) => n + factor(it), 0);
    const free = fraction < 1 && Math.abs(initialFree * fraction) < Math.abs(remaining)
      ? initialFree * fraction : remaining;
    const weights = flexible.reduce((n, it) => n + weight(it), 0);
    const violations = flexible.map((it) => {
      const target = it.item.basis + (weights > 0 ? free * (weight(it) / weights) : 0);
      it.main = clamp(target, it.item.min, it.item.max);
      return it.main - target;
    });
    const total = violations.reduce((n, v) => n + v, 0);
    if (Math.abs(total) < 1e-8) return;
    flexible = flexible.filter((it, i) => {
      if (Math.sign(violations[i]) !== Math.sign(total)) return true;
      frozenSize += it.main;
      return false;
    });
  }
}

/** Offset and extra space between boxes, in leading-to-trailing order. */
function distribution(
  mode: ComputedStyle['justifyContent'] | Align,
  free: number, count: number, reverse: boolean,
): [number, number] {
  switch (mode) {
    case 'center': return [free / 2, 0];
    case 'flex-end': return [free, 0];
    case 'end':
    case 'self-end':
    case 'right': return [reverse ? 0 : free, 0];
    case 'start':
    case 'self-start':
    case 'left': return [reverse ? free : 0, 0];
    case 'space-between': return [0, count > 1 ? Math.max(free, 0) / (count - 1) : 0];
    case 'space-around': {
      const step = Math.max(free, 0) / count;
      return [step / 2, step];
    }
    case 'space-evenly': {
      const step = Math.max(free, 0) / (count + 1);
      return [step, step];
    }
    default: return [0, 0];
  }
}

/** An out-of-flow child aligns as the sole item. Auto margins contribute zero
 *  and the item's actual size is applied later by absolute positioning. */
export function flexStaticAlignment(container: ComputedStyle, item: ComputedStyle): [number, number] {
  const { row, reverse, wrapReverse } = flexAxes(container);
  const justify = !row && (container.justifyContent === 'left' || container.justifyContent === 'right')
    ? 'start' : container.justifyContent;
  const align = item.alignSelf === 'auto' ? container.alignItems : item.alignSelf;
  const [main] = distribution(justify, 1, 1, reverse);
  const [cross] = distribution(align === 'last baseline' ? 'self-end' : align, 1, 1, wrapReverse);
  const mainOffset = reverse ? 1 - main : main;
  const crossOffset = wrapReverse ? 1 - cross : cross;
  return row ? [mainOffset, crossOffset] : [crossOffset, mainOffset];
}

function alignCross<T>(it: Item<T>, line: number, reverse: boolean): [number, number] {
  const { crossInsets, crossMargins: [before, after], align } = it.item;
  const free = line - crossInsets - marginSum(it.item.crossMargins);
  const stretch = align === 'stretch' || align === 'normal';
  const size = stretch && it.cross.auto && before !== undefined && after !== undefined
    ? clamp(free, it.cross.min, it.cross.max) : it.cross.size;
  const rest = free - size;
  const auto = Number(before === undefined) + Number(after === undefined);
  const offset = auto > 0
    ? before ?? (rest > 0 ? rest / auto : reverse ? rest : 0)
    : before! + distribution(align === 'last baseline' ? 'self-end' : align, rest, 1, reverse)[0];
  return [offset, size + crossInsets];
}

function baselineGroup<T>(it: Item<T>, row: boolean): 0 | 1 | undefined {
  if (!row || it.item.crossMargins.some(m => m === undefined)) return undefined;
  if (it.item.align === 'baseline') return 0;
  if (it.item.align === 'last baseline') return 1;
  return undefined;
}

function baselineOf<T>(it: Item<T>, group: 0 | 1): number {
  return it.cross.baselines?.[group] ?? it.cross.size + it.item.crossInsets;
}

export function layoutFlex<T>(
  input: FlexItem<T>[], style: ComputedStyle, axes: FlexAxes,
  width: number, height: number | undefined, mainGap: number, crossGap: number,
  minHeight = 0, maxHeight = Infinity,
): { rects: FlexRect<T>[]; height: number } {
  const { row, reverse, wrap, wrapReverse } = axes;
  const sized = [...input].sort((a, b) => a.order - b.order).map((item) => {
    const hypothetical = clamp(item.basis, item.min, item.max);
    const outer = item.mainInsets + marginSum(item.mainMargins);
    return { item, hypothetical, outer, main: hypothetical, cross: { size: 0, min: 0, max: 0, auto: false } };
  });
  const naturalMain = sized.reduce((n, it) => n + it.hypothetical + it.outer, 0)
    + Math.max(0, sized.length - 1) * mainGap;
  const boundedMain = clamp(naturalMain, minHeight, maxHeight);
  const mainSize = row ? width : height ?? (boundedMain === naturalMain ? undefined : boundedMain);
  const crossSize = row ? height : width;
  const lines: Item<T>[][] = [];
  let line: Item<T>[] = [];
  let used = 0;
  for (const it of sized) {
    const { hypothetical, outer } = it;
    if (line.length && wrap && mainSize !== undefined && used + mainGap + hypothetical + outer > mainSize + 1e-8) {
      lines.push(line);
      line = [];
      used = 0;
    }
    used += hypothetical + outer + (line.length ? mainGap : 0);
    line.push(it);
  }
  if (line.length) lines.push(line);
  if (!lines.length) return { rects: [], height: height ?? minHeight };

  const lineBaselines = lines.map((items) => {
    if (mainSize !== undefined) resolveMain(items, mainSize, mainGap);
    let size = 0;
    const above = [-Infinity, -Infinity];
    const below = [-Infinity, -Infinity];
    for (const it of items) {
      it.cross = it.item.crossSize(it.main);
      const outer = it.cross.size + it.item.crossInsets + marginSum(it.item.crossMargins);
      const group = baselineGroup(it, row);
      if (group === undefined) size = Math.max(size, outer);
      else {
        const fromTop = (it.item.crossMargins[wrapReverse ? 1 : 0] ?? 0) + baselineOf(it, group);
        above[group] = Math.max(above[group], fromTop);
        below[group] = Math.max(below[group], outer - fromTop);
      }
    }
    return { above, below, size: Math.max(size, above[0] + below[0], above[1] + below[1]) };
  });
  const lineSizes = lineBaselines.map(line => line.size);
  const naturalCross = lineSizes.reduce((n, size) => n + size, 0) + (lines.length - 1) * crossGap;
  const usedCross = crossSize ?? clamp(naturalCross, minHeight, maxHeight);
  let crossFree = usedCross - naturalCross;
  if (!wrap) {
    lineSizes[0] = usedCross;
    crossFree = 0;
  } else if (crossFree > 0 && (style.alignContent === 'stretch' || style.alignContent === 'normal')) {
    for (let i = 0; i < lineSizes.length; i++) lineSizes[i] += crossFree / lineSizes.length;
    crossFree = 0;
  }
  const [offset, crossExtra] = distribution(style.alignContent, crossFree, lines.length, wrapReverse);
  let cross = offset;
  let usedMain = mainSize ?? 0;
  const rects: FlexRect<T>[] = [];
  for (const [i, items] of lines.entries()) {
    const mainUsed = items.reduce((n, it) => n + it.main + it.outer, (items.length - 1) * mainGap);
    usedMain = mainSize ?? Math.max(usedMain, mainUsed);
    const mainFree = usedMain - mainUsed;
    let autoCount = 0;
    for (const { item } of items)
      for (const margin of item.mainMargins) if (margin === undefined) autoCount++;
    const auto = autoCount > 0 ? Math.max(0, mainFree) / autoCount : 0;
    const justify = !row && (style.justifyContent === 'left' || style.justifyContent === 'right')
      ? 'start' : style.justifyContent;
    const [mainOffset, mainExtra] = distribution(justify, mainFree - auto * autoCount, items.length, reverse);
    let main = mainOffset;
    const lineCross = lineSizes[i];
    const rowTop = wrapReverse ? usedCross - cross - lineCross : cross;
    const crossPlacement = (it: Item<T>, line: number): [number, number] => {
      let [offset, size] = alignCross(it, line, wrapReverse);
      const group = baselineGroup(it, row);
      if (group !== undefined) {
        const groupLine = lineBaselines[i];
        const target = group === 0 ? groupLine.above[0] : line - groupLine.below[1];
        const fromTop = target - baselineOf(it, group);
        offset = wrapReverse ? line - fromTop - size : fromTop;
      }
      return [wrapReverse ? line - offset - size : offset, size];
    };
    const first = items[0];
    const [firstOffset, firstSize] = crossPlacement(first, lineCross);
    const retainedOffset = Math.max(0, firstOffset);
    const [, resumedSize] = alignCross(first, lineCross + retainedOffset, wrapReverse);
    const marginBottom = (it: Item<T>) => it.item.crossMargins[wrapReverse ? 0 : 1] ?? 0;
    // The first item resumes with its original offset inside the line. An
    // auto-stretched item can grow by that offset, subject to its size limits.
    const growth = row && wrap && resumedSize > firstSize
      ? Math.max(0, firstOffset + resumedSize + marginBottom(first) - lineCross) : 0;
    for (const it of items) {
      const start = main + (it.item.mainMargins[0] ?? auto);
      const itemMain = it.main + it.item.mainInsets;
      const [crossOffset, itemCross] = crossPlacement(it, lineCross);
      const group = baselineGroup(it, row);
      let continuedRow: FlexRect<T>['continuedRow'];
      if (growth > 0) {
        const line = lineCross + growth;
        const [offset, size] = it === first
          ? [firstOffset, alignCross(it, line + retainedOffset, wrapReverse)[1]]
          : crossPlacement(it, line);
        continuedRow = { y: rowTop + offset, height: size, growth, marginBottom: marginBottom(it) };
      }
      const mainPos = reverse ? usedMain - start - itemMain : start;
      const crossPos = rowTop + crossOffset;
      rects.push(row
        ? { value: it.item.value, x: mainPos, y: crossPos, width: itemMain, height: itemCross, baselineGroup: group,
          row: { top: rowTop, height: lineCross }, continuedRow }
        : { value: it.item.value, x: crossPos, y: mainPos, width: itemCross, height: itemMain });
      main += itemMain + (it.item.mainMargins[0] ?? auto) + (it.item.mainMargins[1] ?? auto) + mainGap + mainExtra;
    }
    cross += lineCross + crossGap + crossExtra;
  }
  return { rects, height: row ? usedCross : usedMain };
}
