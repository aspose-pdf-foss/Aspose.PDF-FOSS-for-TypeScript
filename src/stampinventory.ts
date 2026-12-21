import type { Document } from './document.js';
import type { Page } from './page.js';
import { readContentForSplice, type ContentOp, type ContentOpSource, type ContentTokenBudget } from './content.js';
import { readStamp, type ContentStamp } from './contentstamps.js';
import { pageContentStreams } from './pagecontent.js';
import { inflateStream } from './flate.js';
import { rethrowLimit } from './errors.js';
import { isArray, isDict, isName, isStream, type PdfDict, type PdfObject } from './types.js';
import { apply, mul, type Matrix } from './text.js';

interface Placement {
  /** Zero-based index among the page's content streams. */
  streamIndex: number;
  /** Another placement on this page has the same typed ID. */
  duplicate: boolean;
  /** This placement overlaps another identified scope. */
  ambiguous: boolean;
  dx: number;
  dy: number;
  hidden: boolean;
}

interface Block extends Placement {
  format: 'AspStamp';
  kind: 'text';
  id: number;
  /** Zero-based BDC and matching EMC operator positions within their streams. */
  opIndex: number;
  endStreamIndex: number;
  endOpIndex: number;
  x: number;
  y: number;
}

interface StreamPlacement extends Placement, ContentStamp {
  format: 'stream';
  /** Original anchor, if recorded or recoverable from a legacy stream. */
  x?: number;
  y?: number;
}

export type ContentStampPlacement = StreamPlacement | Block;

/** Offsets in a run of jointly tokenized streams. Keep these out of the public inventory. */
export interface StampSource {
  raw: Uint8Array;
  base: number;
  firstOp: number;
  endOp: number;
  source: ContentOpSource;
}

function numbers(value: PdfObject | undefined, length: number): value is number[] {
  return isArray(value) && value.length === length && value.every(Number.isFinite);
}

// Older streams have no stored anchor. A page stamp's cm maps the Form's
// transformed box, so its translation alone can be a different corner.
function legacyOrigin(doc: Document, page: Page, stamp: StreamPlacement, ops: readonly ContentOp[], index: number): void {
  const op = ops[index];
  if (op.operator !== (stamp.kind === 'text' ? 'Tm' : 'cm') || !numbers(op.operands, 6)) return;
  const matrix = op.operands as Matrix;
  if (stamp.kind === 'page') {
    const key = ops[index + 1]?.operands[0];
    const resources = doc.resolve(page.Resources?.get('XObject'));
    const form = isDict(resources) && isName(key) && doc.resolve(resources.get(key.name));
    if (isStream(form)) {
      const box = doc.resolve(form.dict.get('BBox')), m = doc.resolve(form.dict.get('Matrix'));
      if (numbers(box, 4) && numbers(m, 6)) {
        const transform = mul(m as Matrix, matrix);
        const corners = [apply(transform, box[0], box[1]), apply(transform, box[0], box[3]),
          apply(transform, box[2], box[1]), apply(transform, box[2], box[3])];
        stamp.x = Math.min(...corners.map(p => p[0]));
        stamp.y = Math.min(...corners.map(p => p[1]));
        return;
      }
    }
  }
  [stamp.x, stamp.y] = [matrix[4], matrix[5]];
}

export interface ContentStampIssue {
  streamIndex: number;
  opIndex?: number;
  reason: 'invalidStream' | 'unreadableStream' | 'invalidBlock' | 'duplicateKey' | 'unclosedBlock';
}

export interface ContentStampInventory {
  stamps: ContentStampPlacement[];
  issues: ContentStampIssue[];
}

export function markedProperties(doc: Document, page: Page, op: ContentOp): PdfDict | undefined {
  if (op.operands.length !== 2) return;
  const props = op.operands[1];
  if (isDict(props)) return props;
  if (!isName(props)) return;
  const lists = doc.resolve(page.Resources?.get('Properties'));
  const entry = isDict(lists) && doc.resolve(lists.get(props.name));
  return isDict(entry) ? entry : undefined;
}

function readBlock(doc: Document, props: PdfDict, streamIndex: number, opIndex: number): Block | undefined {
  const id = doc.resolve(props.get('StampId'));
  if (typeof id !== 'number' || !Number.isSafeInteger(id)) return;
  const coordinate = (key: string) => {
    if (!props.has(key)) return 0;
    const value = doc.resolve(props.get(key));
    return typeof value === 'number' ? value : NaN;
  };
  const x = coordinate('X'), y = coordinate('Y'), dx = coordinate('Dx'), dy = coordinate('Dy');
  const hidden = props.has('Hidden') ? doc.resolve(props.get('Hidden')) : false;
  if (![x, y, dx, dy].every(Number.isFinite) || typeof hidden !== 'boolean') return;
  return { format: 'AspStamp', kind: 'text', id, streamIndex, opIndex, endStreamIndex: -1, endOpIndex: -1,
    x, y, dx, dy, hidden, duplicate: false, ambiguous: false };
}

/** A run consists of consecutive readable streams. As in Page.Contents,
 *  tokenize them together so split literals, operands and marked scopes
 *  retain their meaning. Map each operator back to the stream carrying it. */
function scanRun(doc: Document, page: Page, parts: Uint8Array[], first: number, budget: ContentTokenBudget,
  stamps: ContentStampPlacement[][], issues: ContentStampIssue[], sources?: Map<number, StampSource>): void {
  if (!parts.length) return;
  const newline = Uint8Array.of(10);
  const bytes = parts.length === 1 ? parts[0] : Buffer.concat(parts.flatMap((p, i) => i ? [newline, p] : [p]));
  const duplicates = new WeakSet<PdfDict>();
  const source = readContentForSplice(bytes, doc.loadLimits, budget, duplicates);
  const scopes: (Block | undefined)[] = [];
  const active: Block[] = [];
  let streamIndex = first, end = parts[0].length, local = 0;
  function recordSource(endOp: number) {
    const raw = parts[streamIndex - first];
    sources?.set(streamIndex, { raw, base: end - raw.length, firstOp: endOp - local, endOp, source });
  }
  let streamStamp = stamps[first][0];
  for (const [index, op] of source.ops.entries()) {
    const offset = source.endOffset(index)!;
    while (offset > end) {
      recordSource(index);
      streamIndex++;
      end += 1 + parts[streamIndex - first].length;
      local = 0;
      streamStamp = stamps[streamIndex][0];
      const enclosing = active.at(-1);
      if (enclosing && streamStamp) enclosing.ambiguous = streamStamp.ambiguous = true;
    }
    const opIndex = local++;
    if (streamStamp?.format === 'stream' && streamStamp.x === undefined)
      legacyOrigin(doc, page, streamStamp, source.ops, index);
    if (op.operator === 'EMC') {
      const block = scopes.pop();
      if (block) {
        active.pop();
        block.endStreamIndex = streamIndex;
        block.endOpIndex = opIndex;
      }
      continue;
    }
    if (op.operator !== 'BMC' && op.operator !== 'BDC') continue;
    doc.loadLimits.enforce('maxNestingDepth', scopes.length + 1, 'stamp marked content');
    const tag = op.operands[0];
    let block: Block | undefined;
    if (op.operator === 'BDC' && isName(tag) && tag.name === 'AspStamp') {
      const props = markedProperties(doc, page, op);
      if (props && duplicates.has(props)) issues.push({ streamIndex, opIndex, reason: 'duplicateKey' });
      else {
        block = props && readBlock(doc, props, streamIndex, opIndex);
        if (!block) issues.push({ streamIndex, opIndex, reason: 'invalidBlock' });
      }
      if (block) {
        const enclosing = active.at(-1);
        if (enclosing) enclosing.ambiguous = block.ambiguous = true;
        if (streamStamp) streamStamp.ambiguous = block.ambiguous = true;
        active.push(block);
        stamps[streamIndex].push(block);
      }
    }
    scopes.push(block);
  }
  recordSource(source.ops.length);
  for (const { streamIndex, opIndex } of active) issues.push({ streamIndex, opIndex, reason: 'unclosedBlock' });
}

export function inspectContentStamps(doc: Document, page: Page, sources?: Map<number, StampSource>): ContentStampInventory {
  const streams = pageContentStreams(doc, page);
  const byStream: ContentStampPlacement[][] = streams.map(() => []);
  const issues: ContentStampIssue[] = [];
  const budget = { tokens: 0 };
  const parts: Uint8Array[] = [];
  let contentSoFar = 0;
  for (const [streamIndex, stream] of streams.entries()) {
    const stamp = readStamp(stream);
    if (stamp) {
      const origin = stream.dict.get('AsposeStampOrigin'), offset = stream.dict.get('AsposeStampOffset');
      const hidden = stream.dict.get('AsposeStampHidden');
      const placement: StreamPlacement = { ...stamp, format: 'stream', streamIndex,
        duplicate: false, ambiguous: false, dx: 0, dy: 0, hidden: hidden === true };
      if (numbers(origin, 2)) [placement.x, placement.y] = origin;
      if (numbers(offset, 2)) [placement.dx, placement.dy] = offset;
      if ((origin !== undefined && !numbers(origin, 2)) || (offset !== undefined && !numbers(offset, 2)) ||
        (hidden !== undefined && (typeof hidden !== 'boolean' || offset === undefined))) {
        issues.push({ streamIndex, reason: 'invalidStream' });
      }
      byStream[streamIndex].push(placement);
    } else if (stream.dict.has('AsposeStampID') || stream.dict.has('AsposeStampKind'))
      issues.push({ streamIndex, reason: 'invalidStream' });
    try {
      const bytes = inflateStream(stream, { contentSoFar, resolve: v => doc.resolve(v) });
      contentSoFar += bytes.length;
      parts.push(bytes);
    } catch (e) {
      rethrowLimit(e);
      // Do not match BDC and EMC across a gap in the page program.
      scanRun(doc, page, parts, streamIndex - parts.length, budget, byStream, issues, sources);
      parts.length = 0;
      issues.push({ streamIndex, reason: 'unreadableStream' });
    }
  }
  scanRun(doc, page, parts, streams.length - parts.length, budget, byStream, issues, sources);
  const stamps = byStream.flat().filter(s => s.format === 'stream' || s.endOpIndex >= 0);
  const seen = new Map<ContentStamp['id'], ContentStampPlacement>();
  for (const stamp of stamps) {
    const earlier = seen.get(stamp.id);
    if (earlier) earlier.duplicate = stamp.duplicate = true;
    else seen.set(stamp.id, stamp);
  }
  issues.sort((a, b) => a.streamIndex - b.streamIndex || (a.opIndex ?? -1) - (b.opIndex ?? -1));
  return { stamps, issues };
}
