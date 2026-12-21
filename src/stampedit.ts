import type { Document } from './document.js';
import type { Page } from './page.js';
import type { ContentOp } from './content.js';
import { checkId, releaseTag, type ContentStamp } from './contentstamps.js';
import { inspectContentStamps, markedProperties, type ContentStampPlacement, type StampSource } from './stampinventory.js';
import { pageContentStreams } from './pagecontent.js';
import { UnsupportedFeatureError } from './errors.js';
import { enc, serializeDict, serializeValue } from './serialize.js';
import { isArray, isRef, isStream, type PdfDict, type PdfObject, type PdfStream } from './types.js';

type Edit = 'hide' | 'show' | 'remove' | { x: number; y: number };
type Block = Extract<ContentStampPlacement, { format: 'AspStamp' }>;
interface State { dx: number; dy: number; hidden: boolean }
interface Patch { start: number; end: number; bytes: Uint8Array }

function refuse(reason: string): never {
  throw new UnsupportedFeatureError('Cannot edit content stamp: ' + reason);
}

function nextState(stamp: ContentStampPlacement, edit: Exclude<Edit, 'remove'>): State | undefined {
  let { dx, dy, hidden } = stamp;
  if (typeof edit === 'string') hidden = edit === 'hide';
  else {
    if (stamp.x === undefined || stamp.y === undefined) refuse('missing original anchor');
    dx = edit.x - stamp.x;
    dy = edit.y - stamp.y;
    if (!Number.isFinite(dx) || !Number.isFinite(dy)) throw new RangeError('stamp translation is out of range');
  }
  if (dx !== stamp.dx || dy !== stamp.dy || hidden !== stamp.hidden) return { dx, dy, hidden };
}

function header({ dx, dy, hidden }: State): string {
  return `q 1 0 0 1 ${serializeValue(dx)} ${serializeValue(dy)} cm` + (hidden ? ' 0 0 0 0 re W n' : '');
}

// A placement cannot pop an enclosing state or leave one for the following ink.
function checkBalance(ops: readonly ContentOp[], first: number, end: number): void {
  let graphics = 0, marked = 0, text = 0;
  for (let i = first; i < end; i++) {
    switch (ops[i].operator) {
      case 'q': graphics++; break;
      case 'Q': graphics--; break;
      case 'BDC': case 'BMC': marked++; break;
      case 'EMC': marked--; break;
      case 'BT': text++; break;
      case 'ET': text--; break;
    }
    if (graphics < 0 || marked < 0 || text < 0) refuse('scope closes outside the placement');
  }
  if (graphics || marked || text) refuse('unbalanced placement');
}

function matches(op: ContentOp | undefined, operator: string, values: number[] = []): boolean {
  return op?.operator === operator && op.operands.length === values.length &&
    values.every((v, i) => op.operands[i] === v);
}

/** Check the writer's wrapper before replacing it. In particular never remove
 *  an arbitrary clipping path merely because metadata says "hidden". */
function bodyStart(ops: readonly ContentOp[], first: number, end: number, state: State): number {
  if (!matches(ops[first], 'q') || !matches(ops[end - 1], 'Q') ||
    !matches(ops[first + 1], 'cm', [1, 0, 0, 1, state.dx, state.dy])) refuse('unexpected stamp transform');
  let i = first + 2;
  if (state.hidden) {
    if (!matches(ops[i], 're', [0, 0, 0, 0]) || !matches(ops[i + 1], 'W') || !matches(ops[i + 2], 'n'))
      refuse('unexpected visibility clip');
    i += 3;
  }
  if (i >= end) refuse('incomplete stamp wrapper');
  checkBalance(ops, i, end - 1);
  return i;
}

function replacement(stream: PdfStream, raw: Uint8Array): PdfStream {
  const dict = new Map(stream.dict);
  for (const key of ['Filter', 'DecodeParms', 'Length', 'DL']) dict.delete(key);
  return { kind: 'stream', raw, dict };
}

/** Keep the original program byte-for-byte between a single pair of wrappers.
 *  Never compose an absolute move with a previous translation. */
function editStream(stream: PdfStream, part: StampSource, stamp: ContentStampPlacement, state: State): PdfStream {
  const { source, firstOp, endOp, base, raw } = part;
  let body = raw;
  if (stream.dict.has('AsposeStampOffset')) {
    const first = bodyStart(source.ops, firstOp, endOp, stamp);
    const start = source.endOffset(first - 1)! - base, end = source.startOffset(endOp - 1)! - base;
    if (raw[start] !== 10 || raw[end - 1] !== 10) refuse('damaged stamp wrapper');
    body = raw.subarray(start + 1, end - 1);
  }
  const wrapped = state.hidden || state.dx !== 0 || state.dy !== 0;
  const result = replacement(stream, wrapped ? Buffer.concat([enc(header(state) + '\n'), body, enc('\nQ')]) : body);
  if (stamp.x !== undefined && stamp.y !== undefined) result.dict.set('AsposeStampOrigin', [stamp.x, stamp.y]);
  if (wrapped) {
    result.dict.set('AsposeStampOffset', [state.dx, state.dy]);
    result.dict.set('AsposeStampHidden', state.hidden);
  } else {
    result.dict.delete('AsposeStampOffset');
    result.dict.delete('AsposeStampHidden');
  }
  return result;
}

function blockHeader(doc: Document, page: Page, op: ContentOp, state: State): Uint8Array {
  const props = markedProperties(doc, page, op);
  if (!props) refuse('invalid stamp properties');
  // Inline a private copy. Named property dictionaries may be shared.
  const dict: PdfDict = new Map();
  for (const [k, v] of props) {
    const value = doc.resolve(v);
    if (isRef(value) || isStream(value)) refuse('unsupported stamp property');
    dict.set(k, value);
  }
  dict.set('Dx', state.dx);
  dict.set('Dy', state.dy);
  dict.set('Hidden', state.hidden);
  return enc(`/AspStamp ${serializeDict(dict)} BDC ${header(state)}`);
}

// Byte addresses belong to the joined run. Split a patch over its original
// stream slots so content outside the selected interval never moves streams.
function patchBlock(doc: Document, page: Page, parts: Map<number, StampSource>, patches: Map<number, Patch[]>,
  stamp: Block, edit: Edit, mcids: Set<number>): boolean {
  const begin = parts.get(stamp.streamIndex)!, last = parts.get(stamp.endStreamIndex)!;
  const first = begin.firstOp + stamp.opIndex, close = last.firstOp + stamp.endOpIndex;
  const { source } = begin;
  const start = source.startOffset(first)!;
  let end = source.endOffset(close)!;
  let bytes: Uint8Array;
  if (edit === 'remove') {
    checkBalance(source.ops, first, close + 1);
    for (let i = first; i < close; i++) {
      const op = source.ops[i];
      if (op.operator !== 'BDC') continue;
      const mcid = doc.resolve(markedProperties(doc, page, op)?.get('MCID'));
      if (typeof mcid === 'number' && Number.isSafeInteger(mcid) && mcid >= 0) mcids.add(mcid);
    }
    bytes = enc(' ');
  } else {
    const state = nextState(stamp, edit);
    if (!state) return false;
    const body = bodyStart(source.ops, first + 1, close, stamp);
    end = source.endOffset(body - 1)!;
    bytes = blockHeader(doc, page, source.ops[first], state);
  }
  let index = stamp.streamIndex;
  while (start < parts.get(index)!.base) index--;
  for (; index <= stamp.endStreamIndex; index++) {
    const { base, raw } = parts.get(index)!;
    if (base >= end) break;
    if (!patches.has(index)) patches.set(index, []);
    patches.get(index)!.push({ start: Math.max(0, start - base), end: Math.min(raw.length, end - base), bytes });
    bytes = new Uint8Array();
  }
  return true;
}

function splice(raw: Uint8Array, patches: Patch[]): Uint8Array {
  const parts: Uint8Array[] = [];
  let pos = 0;
  for (const patch of patches) {
    if (patch.start < pos) refuse('overlapping stamp edits');
    parts.push(raw.subarray(pos, patch.start), patch.bytes);
    pos = patch.end;
  }
  parts.push(raw.subarray(pos));
  return Buffer.concat(parts);
}

export function editContentStamps(doc: Document, page: Page, id: ContentStamp['id'], edit: Edit): number {
  checkId(id);
  if (typeof edit === 'object' && (!Number.isFinite(edit.x) || !Number.isFinite(edit.y)))
    throw new TypeError('stamp coordinates must be finite numbers');
  const parts = new Map<number, StampSource>();
  const { stamps, issues } = inspectContentStamps(doc, page, parts);
  const streams = pageContentStreams(doc, page);
  const changes = new Map<number, PdfStream | null>();
  const patches = new Map<number, Patch[]>();
  const mcids = new Set<number>();
  const invalid = new Set(issues.map(issue => issue.streamIndex));
  let count = 0;
  for (const stamp of stamps) {
    if (stamp.id !== id) continue;
    if (stamp.ambiguous) refuse('overlapping identities');
    if (stamp.format === 'AspStamp') {
      if (patchBlock(doc, page, parts, patches, stamp, edit, mcids)) count++;
      continue;
    }
    const index = stamp.streamIndex, part = parts.get(index), stream = streams[index];
    if (!part || invalid.has(index) || part.firstOp === part.endOp ||
      part.source.startOffset(part.firstOp)! < part.base) refuse('invalid placement stream');
    const next = part.source.startOffset(part.endOp);
    if (next === undefined ? part.source.trailingOperands : next < part.base + part.raw.length)
      refuse('operand continues into the next stream');
    checkBalance(part.source.ops, part.firstOp, part.endOp);
    if (edit === 'remove') {
      const mcid = stream.dict.get('AsposeStampMCID');
      if (typeof mcid === 'number' && Number.isSafeInteger(mcid) && mcid >= 0) mcids.add(mcid);
      changes.set(index, null);
    } else {
      const state = nextState(stamp, edit);
      if (!state) continue;
      changes.set(index, editStream(stream, part, stamp, state));
    }
    count++;
  }
  if (!count) return 0;
  for (const [index, edits] of patches) {
    if (changes.has(index)) refuse('overlapping stream and block');
    changes.set(index, replacement(streams[index], splice(parts.get(index)!.raw, edits)));
  }

  // Publish only after every duplicate passed validation. Always replace
  // the page's array and changed streams, even for an indirect /Contents.
  const raw = page.Dict.get('Contents'), contents = doc.resolve(raw);
  const entries = isArray(contents) ? contents : raw === undefined ? [] : [raw];
  const result: PdfObject[] = [];
  let index = 0;
  for (const entry of entries) {
    const change = isStream(doc.resolve(entry)) ? changes.get(index++) : undefined;
    if (change !== null) result.push(change === undefined ? entry : doc.allocObject(change));
  }
  for (const mcid of mcids) releaseTag(doc, page, mcid);
  page.Dict.set('Contents', result);
  doc.markModified();
  return count;
}
