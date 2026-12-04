import type { ColumnBand, ColumnRun } from './columnlayout.js';
import type { Document } from './document.js';
import { tjShift } from './font.js';
import type { Page } from './page.js';
import { readStrictTextPage } from './pagegaps.js';
import { enc, serializeValue } from './serialize.js';
import { mul, type GlyphEvent, type Rect } from './text.js';
import { isArray, name } from './types.js';

interface ReplayRun extends ColumnRun {
  glyph: GlyphEvent;
  sx: number;
  sy: number;
  x: number;
  y: number;
  source: Uint8Array;
  showTokens: number;
}

/** Rebuild each show in an isolated graphics state. Its text matrix carries
 * the original effective scale and baseline, including text rise. A quote
 * retains its source operands and moves by zero under the initial leading. */
function stack(doc: Document, runs: ReplayRun[], bands: readonly ColumnBand[]): Uint8Array {
  const chunks: Uint8Array[] = [], end = enc('\nET\nQ\n');
  const fontNames = new Map<string, string>();
  let length = 0, tokens = 0;
  for (const { lines, dx, dy } of bands) for (const line of lines) for (const i of line.runs) {
    const r = runs[i], g = r.glyph;
    let fontName = fontNames.get(g.tfKey);
    if (fontName === undefined) {
      fontName = serializeValue(name(g.tfKey));
      fontNames.set(g.tfKey, fontName);
    }
    let state = `${fontName} ${serializeValue(g.tfSize)} Tf\n`, stateTokens = 3;
    for (const { operator, operands } of g.fillState?.ops ?? []) {
      state += `${operands.map(serializeValue).join(' ')} ${operator}\n`;
      stateTokens += operands.length + 1;
    }
    for (const [op, value, initial] of [
      ['Tc', g.charSpacing, 0], ['Tw', g.wordSpacing, 0], ['Tz', g.hscale * 100, 100],
    ] as const) {
      if (value === initial) continue;
      state += `${serializeValue(value)} ${op}\n`;
      stateTokens += 2;
    }
    const matrix = [r.sx, 0, 0, r.sy, r.x + dx, r.y + dy].map(serializeValue).join(' ');
    const prefix = `q\nBT\n${state}${matrix} Tm\n`;
    length += prefix.length + r.source.length + end.length;
    tokens += 11 + stateTokens + r.showTokens; // q, BT, six numbers and Tm, ET, Q
    doc.loadLimits.enforce('maxContentBytes', length, 'stacked columns');
    doc.loadLimits.enforce('maxContentTokens', tokens, 'stacked columns');
    chunks.push(enc(prefix), r.source, end);
  }
  const out = new Uint8Array(length);
  let offset = 0;
  for (const part of chunks) { out.set(part, offset); offset += part.length; }
  return out;
}

interface ColumnContent {
  body: Rect;
  runs: ColumnRun[];
  stack(bands: readonly ColumnBand[]): Uint8Array;
}

export function readColumnContent(doc: Document, page: Page): ColumnContent | 'complex-content' | 'complex-layout' | 'page-chrome' {
  const measured = readStrictTextPage(doc, page, true);
  if (typeof measured === 'string') return measured;
  const { body, shows, sources, bytes } = measured;
  const ink = measured.ink.within(body);
  if (typeof ink === 'string') return ink;
  const runs: ReplayRun[] = [];
  for (const [stream, local] of shows.entries()) for (const [i, show] of local) {
    // A standalone blank show lacks ink evidence for ownership by a column.
    if (show.bytes !== 0 || !show.first || !show.ink || !show.span || !show.bounds) return 'complex-content';
    const g = show.first, bounds = show.span;
    if (bounds[0] < body[0] || bounds[1] < body[1] || bounds[2] > body[2] || bounds[3] > body[3])
      return 'page-chrome';
    const source = sources[stream], { operands } = source.ops[i];
    const array = operands[0], matrix = mul(g.tm, g.ctm);
    let x = g.quad[0];
    if (isArray(array)) {
      // The first glyph event follows any leading kerning in a TJ. Replay
      // starts before those numbers so the original array moves the pen once.
      for (let j = 0; j < g.elementIndex; j++) {
        const n = array[j];
        if (typeof n === 'number') x -= tjShift(n, g.tfSize, g.hscale, false)[0] * matrix[0];
      }
    }
    if (!Number.isFinite(x)) return 'complex-layout';
    runs.push({ bounds, ink: show.ink, text: show.text!.join(''), glyph: g, sx: matrix[0], sy: matrix[3], x, y: g.quad[1],
      source: bytes[stream].subarray(source.endOffset(i - 1) ?? 0, source.endOffset(i)),
      showTokens: isArray(array) ? array.length + 3 : operands.length + 1 });
  }
  return { body, runs, stack: (bands: readonly ColumnBand[]) => stack(doc, runs, bands) };
}
