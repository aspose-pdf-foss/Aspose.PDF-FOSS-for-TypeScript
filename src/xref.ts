import { byteAt, type ByteInput } from './bytesource.js';
import { isPdfWhitespace, Lexer } from './lexer.js';
import { ObjectParser } from './object-parser.js';
import { inflateStream } from './flate.js';
import { PdfParseError } from './errors.js';
import { PdfDict, isDict, isName, isStream } from './types.js';
import { LoadLimits } from './loadlimits.js';
import { DecodeBudget, registerStream } from './decodebudget.js';

/** Rows read so far across every section of one `readXref`, checked against
 *  `maxObjects` as each row is PRODUCED. Deliberately not against a declared
 *  count: a subsection header or `/Size` that overstates what follows is
 *  damage the recovery ladder already opens, and refusing it would turn a file
 *  that opens into one that does not. What costs memory is rows that exist. */
interface RowBudget { limits: LoadLimits; rows: number; decodeBudget: DecodeBudget; inspect?: boolean }
const unsigned = (value: unknown): value is number => typeof value === 'number' && Number.isSafeInteger(value) && value >= 0;
const countRow = (b: RowBudget): void => b.limits.enforce('maxObjects', ++b.rows, 'cross-reference rows');

export type XrefEntry =
  | { type: 'offset'; offset: number; gen: number }
  | { type: 'compressed'; streamObj: number; index: number }
  // A FREE entry, recorded rather than dropped. It must OCCUPY the slot: the
  // merge in readXref is newest-wins by "already present", so a dropped
  // tombstone lets an OLDER section's offset entry fill the gap and the object
  // comes back from the dead. `gen` is the generation it would take on reuse.
  | { type: 'free'; gen: number };
/** A primary cross-reference section on the file's /Prev chain.
 *  In an ordinary append chain each entry describes a complete PDF prefix.
 *  Linearization can link sections within one logical revision. */
export interface PdfRevision {
  /** Byte offset of this revision's cross-reference section. */
  xrefOffset: number;
  /** On ordinary open, the end of the first %%EOF marker after the parsed
   *  section, including one optional line ending. A comment can shorten
   *  this estimate (jm0o). Falls back to input length if no marker follows.
   *  Signature verification confirms the signed footer separately. */
  length: number;
}

// A recovered revision length can be an estimate. Signature checks need the
// actual footer paired with this section, independently of that length.
const confirmedFooters = new WeakMap<PdfRevision, number>();
const primaryXrefStreams = new WeakSet<PdfRevision>();

/** Whether startxref or a primary /Prev points directly to an xref stream.
 *  A supplementary /XRefStm beside a classic table is a different case. */
export function hasPrimaryXrefStream(revisions: readonly PdfRevision[]): boolean {
  return revisions.some(revision => primaryXrefStreams.has(revision));
}

/** @internal Byte immediately after the confirmed `%%EOF` marker. */
export function revisionFooterEnd(revision: PdfRevision): number | undefined {
  return confirmedFooters.get(revision);
}

/** Textual marker check in the first 1,024 bytes. Like verifyLinearization,
 *  this can match inside a string and accepts any marker value (vt0t). */
export function hasLinearizationHeader(buf: ByteInput): boolean {
  const head = new TextDecoder('latin1').decode(buf.subarray(0, 1024));
  const m = /\bobj\b([\s\S]*?)\bendobj\b/.exec(head);
  return m !== null && /\/Linearized\b/.test(m[1]);
}

export interface XrefResult {
  entries: Map<number, XrefEntry>;
  trailer: PdfDict;
  /** Primary sections in reverse traversal order. On a regular append
   *  chain this puts the original revision first. Linearized input can
   *  link two sections of the same logical revision. */
  revisions: PdfRevision[];
}

/** **Invariant (`ibzo.2`):** a `/Prev` cycle is DAMAGE and throws
 *  `PdfParseError`, which `Document.Open` answers with the recovery sweep. It
 *  used to be skipped silently, which opened the file and reported nothing. It
 *  is not a `ResourceLimitError`: a cycle is a broken file rather than a large
 *  one, and a caller branching on that difference must see the difference.
 *  Only `/Prev` counts — a hybrid `/XRefStm` naming a section already read is
 *  the ordinary shape and stays a silent skip.
 *
 *  **Invariant:** every section read, `/XRefStm` included, counts against
 *  `maxXrefSections` BEFORE it is parsed. */
export function readXref(
  buf: ByteInput, limits = LoadLimits.defaults, decodeBudget = new DecodeBudget(limits),
  inspect = false,
): XrefResult {
  const start = findStartXref(buf);
  const entries = new Map<number, XrefEntry>();
  let trailer: PdfDict | undefined;
  const seen = new Set<number>();
  const revisions: PdfRevision[] = [];
  let pos: number | undefined = start;
  const budget: RowBudget = { limits, rows: 0, decodeBudget, inspect };
  let sections = 0;
  let linearizedFooterTarget: number | undefined;

  while (pos !== undefined) {
    if (seen.has(pos)) throw new PdfParseError(`cycle in /Prev chain at offset ${pos}`, pos);
    seen.add(pos);
    limits.enforce('maxXrefSections', ++sections, '/Prev chain');
    const section = readXrefSection(buf, pos, budget);
    if (!trailer) trailer = section.trailer;
    const prev = section.trailer.get('Prev');
    // In a linearized file the first-page footer contains 0, and the main
    // section reached by its forward /Prev points back to the first-page xref.
    const firstPage: boolean = inspect && typeof prev === 'number' && prev > pos && hasLinearizationHeader(buf);
    const target: number = firstPage ? 0 : linearizedFooterTarget ?? pos;
    linearizedFooterTarget = firstPage ? pos : undefined;
    const footer = confirmFooter(buf, section.end, target);
    const revision = { xrefOffset: pos, length: inspect ? footer ?? buf.length : revisionEnd(buf, section.end) };
    if (section.stream) primaryXrefStreams.add(revision);
    if (footer !== undefined) confirmedFooters.set(revision, footer);
    revisions.push(revision);
    // Hybrid: /XRefStm points to a parallel xref stream
    const xrefStm = section.trailer.get('XRefStm');
    if (inspect && xrefStm !== undefined && !unsigned(xrefStm)) throw new PdfParseError('invalid /XRefStm', pos);
    if (typeof xrefStm === 'number' && !seen.has(xrefStm)) {
      limits.enforce('maxXrefSections', ++sections, '/XRefStm');
      const hs = readXrefSection(buf, xrefStm, budget);
      for (const [num, e] of hs.entries)
        if (inspect || !section.entries.has(num)) section.entries.set(num, e);
    }
    // Entries in an older revision never overwrite newer entries.
    for (const [num, e] of section.entries) if (!entries.has(num)) entries.set(num, e);
    if (inspect && prev !== undefined && !unsigned(prev)) throw new PdfParseError('invalid /Prev', pos);
    pos = typeof prev === 'number' ? prev : undefined;
  }
  if (!trailer) throw new PdfParseError('no trailer found');
  return { entries, trailer, revisions: revisions.reverse() };
}

function confirmFooter(buf: ByteInput, from: number, xrefOffset: number): number | undefined {
  const lexer = new Lexer(buf, from);
  lexer.maxTokenBytes = 32;
  let keyword = lexer.next();
  if (keyword.t === 'kw' && keyword.v === 'endobj') keyword = lexer.next();
  if (keyword.t !== 'kw' || keyword.v !== 'startxref') return undefined;
  const offset = lexer.next();
  if (offset.t !== 'num' || offset.over !== undefined || offset.v !== xrefOffset) return undefined;
  let pos = lexer.pos;
  while (isPdfWhitespace(byteAt(buf, pos))) pos++;
  const end = pos + 5;
  if (byteAt(buf, pos) === 37 && byteAt(buf, pos + 1) === 37 && byteAt(buf, pos + 2) === 69 &&
      byteAt(buf, pos + 3) === 79 && byteAt(buf, pos + 4) === 70 && (end === buf.length || isPdfWhitespace(byteAt(buf, end))))
    return end;
  return undefined;
}

/** Byte length of the revision whose cross-reference section ENDS at `from`:
 *  the offset just past its `%%EOF`, including a trailing EOL.
 *
 *  It scans from the section's parsed END rather than from its offset, and that
 *  is load-bearing rather than tidy: a cross-reference STREAM's payload is
 *  compressed binary that may contain the bytes `%%EOF`, so scanning from the
 *  offset would find that and report a truncated revision. Falls back to the
 *  whole buffer when no marker follows — a file whose last revision lost its
 *  `%%EOF` still has a length. */
function revisionEnd(buf: ByteInput, from: number): number {
  const marker = [0x25, 0x25, 0x45, 0x4f, 0x46]; // %%EOF
  for (let i = Math.max(0, from); i + marker.length <= buf.length; i++) {
    let hit = true;
    for (let j = 0; j < marker.length; j++) if (byteAt(buf, i + j) !== marker[j]) { hit = false; break; }
    if (!hit) continue;
    let end = i + marker.length;
    if (byteAt(buf, end) === 0x0d) end++;
    if (byteAt(buf, end) === 0x0a) end++;
    return end;
  }
  return buf.length;
}

function findStartXref(buf: ByteInput): number {
  const tail = new TextDecoder('latin1').decode(buf.subarray(Math.max(0, buf.length - 2048)));
  const idx = tail.lastIndexOf('startxref');
  if (idx < 0) throw new PdfParseError('startxref not found');
  const m = /startxref\s+(\d+)/.exec(tail.slice(idx));
  if (!m) throw new PdfParseError('malformed startxref');
  return parseInt(m[1], 10);
}

interface Section {
  stream?: boolean;
  entries: Map<number, XrefEntry>;
  trailer: PdfDict;
  /** Byte offset just past this section, used to find its revision's %%EOF. */
  end: number;
}

function readXrefSection(buf: ByteInput, pos: number, budget: RowBudget): Section {
  // Classic table begins with keyword `xref`. Otherwise it's an xref stream (Task 8).
  const lx = new Lexer(buf, pos);
  if (budget.inspect || !(buf instanceof Uint8Array)) {
    if (!unsigned(pos) || pos >= buf.length) throw new PdfParseError('xref offset outside input');
    lx.maxTokenBytes = budget.limits.maxObjectBytes ?? Infinity;
  }
  const save = lx.pos;
  const first = xrefToken(lx, budget);
  if (budget.inspect && first.pos !== pos) throw new PdfParseError('xref offset misses section header', pos);
  if (first.t === 'kw' && first.v === 'xref') return readClassicTable(lx, budget);
  // Not a classic table -> delegate to xref-stream reader (added in Task 8).
  return readXrefStream(buf, save, budget);
}

function xrefToken(lx: Lexer<ByteInput>, budget: RowBudget) {
  const token = lx.next();
  if (token.over !== undefined) budget.limits.enforce('maxObjectBytes', token.over, 'xref token');
  return token;
}

function readClassicTable(lx: Lexer<ByteInput>, budget: RowBudget): Section {
  const entries = new Map<number, XrefEntry>();
  for (;;) {
    const t = xrefToken(lx, budget);
    if (t.t === 'kw' && t.v === 'trailer') break;
    if (t.t !== 'num') throw new PdfParseError('expected subsection start', t.pos);
    const startObj = t.v as number;
    const count = xrefToken(lx, budget);
    if (count.t !== 'num') throw new PdfParseError('expected subsection count', count.pos);
    if (budget.inspect && (!unsigned(startObj) || !unsigned(count.v) || !unsigned(startObj + count.v)))
      throw new PdfParseError('invalid xref subsection range', t.pos);
    for (let i = 0; i < (count.v as number); i++) {
      countRow(budget);
      const off = xrefToken(lx, budget); const gen = xrefToken(lx, budget); const kind = xrefToken(lx, budget);
      if (off.t !== 'num' || gen.t !== 'num' || kind.t !== 'kw')
        throw new PdfParseError('malformed xref entry', off.pos);
      const num = startObj + i;
      if (budget.inspect && (!unsigned(off.v) || !unsigned(gen.v) || gen.v > 65535 || !['f', 'n'].includes(kind.v)))
        throw new PdfParseError('invalid xref entry', off.pos);
      if (entries.has(num)) continue;
      if (kind.v === 'n') entries.set(num, { type: 'offset', offset: off.v as number, gen: gen.v as number });
      else if (kind.v === 'f') entries.set(num, { type: 'free', gen: gen.v as number });
    }
  }
  const trailer = new ObjectParser(lx, undefined, budget.limits).parseObject();
  if (!isDict(trailer)) throw new PdfParseError('trailer is not a dict');
  return { entries, trailer, end: lx.pos };
}

export function readXrefStream(
  buf: ByteInput, pos: number,
  budget: RowBudget = { limits: LoadLimits.defaults, rows: 0, decodeBudget: new DecodeBudget(LoadLimits.defaults) },
): Section {
  // The lexer is held so its position can be read back: it lands past the
  // stream payload, which is where the revision-end scan must begin.
  const lx = new Lexer(buf, pos);
  const parser = new ObjectParser(lx, undefined, budget.limits);
  const { value } = budget.inspect ? parser.parseSourceIndirectObject() : parser.parseIndirectObject();
  if (!isStream(value)) throw new PdfParseError('xref stream object is not a stream', pos);
  registerStream(value, budget.decodeBudget);
  const dict = value.dict;
  const type = dict.get('Type');
  if (budget.inspect && !(isName(type) && type.name === 'XRef')) throw new PdfParseError('expected /Type /XRef', pos);
  const data = inflateStream(value);
  const W = dict.get('W');
  if (!Array.isArray(W) || W.length !== 3) throw new PdfParseError('xref stream missing /W', pos);
  const [w0, w1, w2] = W as number[];
  const size = (dict.get('Size') as number) ?? 0;
  const indexArr = (dict.get('Index') as number[]) ?? [0, size];
  if (budget.inspect && (!unsigned(size) || !W.every(unsigned) ||
      !Array.isArray(indexArr) || indexArr.length % 2 !== 0 || !indexArr.every(unsigned)))
    throw new PdfParseError('invalid xref stream dimensions', pos);
  const rowLen = w0 + w1 + w2;
  if (budget.inspect) {
    let rows = 0;
    for (let i = 0; i < indexArr.length; i += 2) {
      if (indexArr[i] + indexArr[i + 1] > size) throw new PdfParseError('xref /Index exceeds /Size', pos);
      rows += indexArr[i + 1];
    }
    if (rowLen === 0 || rows * rowLen !== data.length) throw new PdfParseError('xref stream row length mismatch', pos);
  }
  const entries = new Map<number, XrefEntry>();
  let p = 0;
  const readField = (w: number): number => { let v = 0; for (let i = 0; i < w; i++) v = v * 256 + data[p++]; return v; };
  for (let s = 0; s < indexArr.length; s += 2) {
    let objNum = indexArr[s];
    const cnt = indexArr[s + 1];
    for (let i = 0; i < cnt; i++, objNum++) {
      if (p + rowLen > data.length) break;
      countRow(budget);
      const f0 = w0 === 0 ? 1 : readField(w0); // default type 1 when W[0]=0
      const f1 = readField(w1);
      const f2 = readField(w2);
      if (entries.has(objNum)) continue;
      if (f0 === 1) entries.set(objNum, { type: 'offset', offset: f1, gen: f2 });
      else if (f0 === 2) entries.set(objNum, { type: 'compressed', streamObj: f1, index: f2 });
      else if (f0 === 0) entries.set(objNum, { type: 'free', gen: f2 });
    }
  }
  return { entries, trailer: dict, end: lx.pos, stream: true };
}
