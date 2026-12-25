import { Lexer, Token } from './lexer.js';
import { PdfObject, PdfDict, isName } from './types.js';
import { serializeValue, escapeName, enc } from './serialize.js';
import { LoadLimits } from './loadlimits.js';

/** The lexer a content walk reads through: it counts every token and every
 *  container level against the document's policy (`ibzo.4`).
 *
 *  **Invariant:** the count lives in the LEXER, not in the op loop. An operand
 *  list with no operator after it never becomes an op, and an array's or a
 *  dictionary's members are read by helpers the op loop never sees — so an op
 *  count lets both grow without bound, and both hold a slot per token.
 *
 *  **Invariant:** depth is counted too, because `readArray` and `readDict`
 *  recurse. A `[[[[…]]]]` operand overflowed the stack, and every walker
 *  catches that as a malformed stream and moves on. */
class ContentLexer extends Lexer {
  depth = 0;
  constructor(buf: Uint8Array, readonly limits: LoadLimits, private readonly budget: ContentTokenBudget,
    readonly duplicateKeys?: WeakSet<PdfDict>) {
    super(buf);
  }
  override next(): Token {
    const t = super.next();
    if (t.t !== 'eof') this.limits.enforce('maxContentTokens', ++this.budget.tokens, 'content stream');
    return t;
  }
}

/** A `maxContentTokens` count SHARED by every parse of one content walk
 *  (`ibzo.8`). Without one each `parseContentStream` call counts from zero, so
 *  a page drawing many Form XObjects, Type 3 glyph procedures or tiling
 *  patterns is bounded per stream rather than in total.
 *
 *  **Invariant:** it is a mutable holder passed BY REFERENCE, so a walker's
 *  child context — `pagerender.ts` spreads its `RenderCtx` per form — charges
 *  the same count as its parent. Copying the number instead gives each form a
 *  fresh budget again, which is the defect this exists to close. */
export interface ContentTokenBudget { tokens: number }

/** Run a container reader one level deeper, when the lexer counts levels. */
function nested<T>(lx: Lexer, body: () => T): T {
  if (!(lx instanceof ContentLexer)) return body();
  lx.limits.enforce('maxNestingDepth', ++lx.depth, 'content operand');
  try { return body(); } finally { lx.depth--; }
}

/** One operator in drawing order. A TJ array is a single operand containing
 *  encoded PDF strings and numeric adjustments. A complete inline image
 *  occupies one `BI` entry with no operands. */
export interface ContentOp {
  readonly operator: string;
  readonly operands: PdfObject[];
  /** Original dictionary keys and raw payload between `ID` and `EI`. */
  readonly inlineImage?: { readonly dict: PdfDict; readonly data: Uint8Array };
}

/** Parsed operators with a byte-local replacement for an exclusive index range. @internal */
export interface ContentOpSource {
  readonly ops: readonly ContentOp[];
  /** Operands after the final complete operator can belong to the next /Contents stream. */
  readonly trailingOperands: boolean;
  startOffset(index: number): number | undefined;
  endOffset(index: number): number | undefined;
  replace(first: number, end: number, ops: ContentOp[]): Uint8Array;
  replaceAll(splices: readonly (ContentSplice | ContentWrap)[], prefix?: ContentPrefix): Uint8Array;
}

/** Insert an operator at the start or after a stream's leading declaration. @internal */
interface ContentPrefix { afterFirst: boolean; op: ContentOp; }

/** Replace an exclusive range of original operator indexes. @internal */
export interface ContentSplice { first: number; end: number; ops: ContentOp[]; }

/** Bracket an exclusive operator range without changing its original bytes. @internal */
export interface ContentWrap { first: number; end: number; before: ContentOp[]; after: ContentOp[]; }

interface OpSpan { start: number; end: number; }
interface SourceRanges { spans: OpSpan[]; trailingOperands: boolean }

const WS = new Set([0, 9, 10, 12, 13, 32]);

/** Tokenize decoded bytes such as `page.Contents` without interpreting
 *  text or following XObject references. Unknown operators are retained.
 *  Parse joined page bytes when an operator can use operands from the
 *  preceding stream. Each call discards its trailing operands.
 *  Pass `doc.loadLimits` to use the document policy. Reuse a mutable
 *  `{ tokens: 0 }` budget to count tokens across calls, including array
 *  and dictionary delimiters, members and discarded operands. */
export function parseContentStream(
  buf: Uint8Array, limits: LoadLimits = LoadLimits.defaults, budget: ContentTokenBudget = { tokens: 0 },
): ContentOp[] {
  return parseOps(buf, limits, budget);
}

/** Preserve bytes outside the edited operators, including cross-stream operands. @internal */
export function readContentForSplice(buf: Uint8Array, limits: LoadLimits, budget: ContentTokenBudget,
  duplicateKeys?: WeakSet<PdfDict>): ContentOpSource {
  const spans: OpSpan[] = [];
  const ranges = { spans, trailingOperands: false };
  const ops = parseOps(buf, limits, budget, ranges, duplicateKeys);
  const replaceAll = (splices: readonly (ContentSplice | ContentWrap)[], prefix?: ContentPrefix): Uint8Array => {
    const chunks: Uint8Array[] = [];
    const newline = enc('\n');
    let offset = 0;
    if (prefix) {
      offset = prefix.afterFirst ? spans[0].end : 0;
      chunks.push(buf.subarray(0, offset), newline, serializeContentStream([prefix.op]), newline);
    }
    for (const splice of [...splices].sort((a, b) => a.first - b.first)) {
      const start = spans[splice.first], last = spans[splice.end - 1];
      if (!start || !last || splice.first >= splice.end || start.start < offset)
        throw new RangeError('invalid or overlapping content operator spans');
      chunks.push(buf.subarray(offset, start.start), newline);
      if ('ops' in splice) chunks.push(serializeContentStream(splice.ops), newline);
      else {
        chunks.push(serializeContentStream(splice.before), newline, buf.subarray(start.start, last.end), newline,
          serializeContentStream(splice.after), newline);
      }
      offset = last.end;
    }
    chunks.push(buf.subarray(offset));
    return concat(chunks);
  };
  return {
    ops,
    trailingOperands: ranges.trailingOperands,
    startOffset: (index) => spans[index]?.start,
    endOffset: (index) => spans[index]?.end,
    replace: (first, end, ops) => replaceAll([{ first, end, ops }]),
    replaceAll,
  };
}

function parseOps(buf: Uint8Array, limits: LoadLimits, budget: ContentTokenBudget, ranges?: SourceRanges,
  duplicateKeys?: WeakSet<PdfDict>): ContentOp[] {
  const lx = new ContentLexer(buf, limits, budget, duplicateKeys);
  const ops: ContentOp[] = [];
  let operands: PdfObject[] = [];
  let operandStart: number | undefined;
  for (;;) {
    const tok = lx.next();
    if (tok.t === 'eof') break;
    if (tok.t === 'kw' && tok.v !== 'true' && tok.v !== 'false' && tok.v !== 'null') {
      ops.push(tok.v === 'BI' ? readInlineImage(lx) : { operator: tok.v, operands });
      ranges?.spans.push({ start: operandStart ?? tok.pos, end: lx.pos });
      operands = [];
      operandStart = undefined;
      continue;
    }
    if (tok.t === 'delim' && (tok.v === ']' || tok.v === '>>')) continue; // stray close
    operandStart ??= tok.pos;
    operands.push(valueFromToken(lx, tok));
  }
  if (ranges) ranges.trailingOperands = operandStart !== undefined;
  return ops;
}

/** Build an operand value from an already-read token. No indirect-ref
 *  detection: content streams contain none. */
function valueFromToken(lx: Lexer, tok: Token): PdfObject {
  switch (tok.t) {
    case 'num': return tok.v;
    case 'name': return { kind: 'name', name: tok.v };
    case 'str': return { kind: 'string', bytes: tok.v };
    case 'delim':
      if (tok.v === '[') return readArray(lx);
      if (tok.v === '<<') return readDict(lx);
      return null;
    case 'kw':
      if (tok.v === 'true') return true;
      if (tok.v === 'false') return false;
      return null; // 'null' and anything unexpected
    default: return null;
  }
}

function readArray(lx: Lexer): PdfObject[] {
  return nested(lx, () => {
    const arr: PdfObject[] = [];
    for (;;) {
      const tok = lx.next();
      if (tok.t === 'eof') break;
      if (tok.t === 'delim' && tok.v === ']') break;
      arr.push(valueFromToken(lx, tok));
    }
    return arr;
  });
}

function readDict(lx: Lexer): PdfDict {
  return nested(lx, () => {
    const d: PdfDict = new Map();
    for (;;) {
      const k = lx.next();
      if (k.t === 'eof') break;
      if (k.t === 'delim' && k.v === '>>') break;
      if (k.t !== 'name') continue; // skip malformed
      // Identity readers must be able to reject an ambiguous dictionary
      // before the last value silently replaces the first.
      if (lx instanceof ContentLexer && lx.duplicateKeys && d.has(k.v)) lx.duplicateKeys.add(d);
      d.set(k.v, valueFromToken(lx, lx.next()));
    }
    return d;
  });
}

function matches(buf: Uint8Array, p: number, s: string): boolean {
  for (let i = 0; i < s.length; i++) if (buf[p + i] !== s.charCodeAt(i)) return false;
  return true;
}

/** Find the terminating `EI` for inline-image data starting at `start`.
 *  Heuristic: an `EI` preceded by whitespace and followed by whitespace/EOF
 *  (raw image bytes can legitimately contain "EI"). Returns the data end
 *  (excluding the single delimiter whitespace) and the position just past EI. */
function findEI(buf: Uint8Array, start: number): { end: number; after: number } {
  for (let p = start + 1; p < buf.length - 1; p++) {
    if (buf[p] === 0x45 /*E*/ && buf[p + 1] === 0x49 /*I*/ && WS.has(buf[p - 1])) {
      const next = buf[p + 2];
      if (next === undefined || WS.has(next)) return { end: p - 1, after: p + 2 };
    }
  }
  return { end: buf.length, after: buf.length };
}

/** Raw image rows are byte-aligned. Prefer the known sample count over
 *  a whitespace-delimited "EI" that can occur inside the pixels. */
function inlineSampleBytes(dict: PdfDict): number | undefined {
  if (dict.has('F') || dict.has('Filter')) return;
  const width = dict.get('W') ?? dict.get('Width'), height = dict.get('H') ?? dict.get('Height');
  if (typeof width !== 'number' || typeof height !== 'number' || !Number.isSafeInteger(width) ||
      !Number.isSafeInteger(height) || width < 1 || height < 1) return;
  const mask = (dict.get('IM') ?? dict.get('ImageMask')) === true;
  const bits = mask ? 1 : dict.get('BPC') ?? dict.get('BitsPerComponent');
  if (typeof bits !== 'number' || ![1, 2, 4, 8, 16].includes(bits)) return;
  const cs = dict.get('CS') ?? dict.get('ColorSpace');
  const space = isName(cs) ? cs.name : '';
  const components = mask || space === 'G' || space === 'DeviceGray' ? 1 :
    space === 'RGB' || space === 'DeviceRGB' ? 3 : space === 'CMYK' || space === 'DeviceCMYK' ? 4 : 0;
  if (components) return Math.ceil(width * components * bits / 8) * height;
}

function readInlineImage(lx: Lexer): ContentOp {
  const dict: PdfDict = new Map();
  for (;;) {
    const k = lx.next();
    if (k.t === 'eof' || (k.t === 'kw' && k.v === 'ID')) break;
    if (k.t !== 'name') continue; // skip malformed
    dict.set(k.v, valueFromToken(lx, lx.next()));
  }
  const buf = lx.buf;
  let start = lx.pos;
  if (start < buf.length && WS.has(buf[start])) start++; // single whitespace after ID
  // Trust a length only when the expected terminator actually follows it.
  const len = dict.get('L') ?? dict.get('Length') ?? inlineSampleBytes(dict);
  if (typeof len === 'number' && Number.isSafeInteger(len) && len >= 0) {
    let q = start + len;
    while (q < buf.length && WS.has(buf[q])) q++;
    if (matches(buf, q, 'EI') && (q + 2 === buf.length || WS.has(buf[q + 2]))) {
      lx.pos = q + 2;
      return { operator: 'BI', operands: [], inlineImage: { dict, data: buf.slice(start, start + len) } };
    }
  }
  const { end, after } = findEI(buf, start);
  lx.pos = after;
  return { operator: 'BI', operands: [], inlineImage: { dict, data: buf.slice(start, end) } };
}

/** Write new content bytes without editing a page. Reparse to compare
 *  operators and operands. Formatting and comments are lost, while inline
 *  image payloads are copied verbatim. */
export function serializeContentStream(ops: ContentOp[]): Uint8Array {
  const chunks: Uint8Array[] = [];
  const NL = enc('\n');
  for (let i = 0; i < ops.length; i++) {
    if (i > 0) chunks.push(NL);
    const op = ops[i];
    if (op.inlineImage) {
      const { dict, data } = op.inlineImage;
      let head = 'BI';
      for (const [k, v] of dict) head += ` /${escapeName(k)} ${serializeValue(v)}`;
      head += '\nID ';
      chunks.push(enc(head));
      chunks.push(data);
      chunks.push(enc('\nEI'));
    } else {
      const operandsStr = op.operands.map(serializeValue).join(' ');
      chunks.push(enc(operandsStr ? `${operandsStr} ${op.operator}` : op.operator));
    }
  }
  return concat(chunks);
}

function concat(chunks: Uint8Array[]): Uint8Array {
  const total = chunks.reduce((n, c) => n + c.length, 0);
  const out = new Uint8Array(total);
  let off = 0;
  for (const c of chunks) { out.set(c, off); off += c.length; }
  return out;
}

/**
 * Operators the group walk-back may cross: those that MARK NOTHING.
 *
 * An allowlist rather than a denylist, and that direction is the safety
 * property. Everything here either sets graphics state that the group's own `Q`
 * restores, or constructs a path without painting it — so a `q … Do Q` whose
 * interior is drawn entirely from this set contributes the image and nothing
 * else, and taking the whole group deletes exactly the image. An operator
 * nobody has classified stops the walk, which degrades to cutting the `Do`
 * alone: the old behaviour, and always safe.
 *
 * Note what is deliberately ABSENT. Every painting operator (`f`, `S`, `B`,
 * `sh`, …) is out, which is what makes the path-construction ops safe to
 * include: `re W n` marks nothing and is crossed, while `re f` paints a
 * rectangle and is not — the terminator is the only difference. `Do` is out
 * because a form draws its own content. `BDC`/`BMC`/`EMC` are out on different
 * grounds: they mark no ink, but a `BDC` is optional-content membership, so
 * cutting one changes what the OCG covers rather than leaving residue.
 */
const NON_MARKING = new Set([
  // Graphics state (32000-1 8.4.4) — all restored by the group's own `Q`.
  'cm', 'gs', 'w', 'J', 'j', 'M', 'd', 'ri', 'i',
  // Colour (8.6.8).
  'cs', 'CS', 'sc', 'scn', 'SC', 'SCN', 'g', 'G', 'rg', 'RG', 'k', 'K',
  // Path construction and clipping (8.5.2, 8.5.4). `n` ends a path WITHOUT
  // painting it; the clip it may set is scoped to the enclosing q/Q.
  'm', 'l', 'c', 'v', 'y', 'h', 're', 'W', 'W*', 'n',
]);

/** Indices an image-draw removal takes with it: the enclosing `q … Do Q`
 *  group where there is one, otherwise the `Do` alone.
 *
 *  **Invariant:** one owner. Redaction (`removeImagesUnder`) and
 *  `imageedit.ts`'s `removeImage` both cut image draws, and two copies of this
 *  rule is how one of them comes to leave a stranded `q` the other takes.
 *
 *  **Invariant:** the group is cut only when EVERY op between the `q` and the
 *  `Do` marks nothing — see {@link NON_MARKING}. Anything else means the group
 *  draws something besides the image, so cutting it would delete visible
 *  content; the walk stops and only the `Do` goes.
 *
 *  Until `5ttj` the walk crossed `cm` and nothing else, so a `gs` or a clip
 *  degraded the cut and left an inert `q /GS0 gs … cm Q`. Harmless to render,
 *  but it kept the `/GS0` reference alive, so a targeted `Remove` could not
 *  orphan an ExtGState used only by the block it removed. */
export function imageCutSet(ops: readonly ContentOp[], remove: Set<number>): Set<number> {
  const cut = new Set<number>();
  for (const i of remove) {
    let p = i - 1;
    while (p >= 0 && NON_MARKING.has(ops[p].operator)) p--;
    const wrapped = p >= 0 && ops[p].operator === 'q'
      && i + 1 < ops.length && ops[i + 1].operator === 'Q';
    if (wrapped) for (let k = p; k <= i + 1; k++) cut.add(k);
    else cut.add(i);
  }
  return cut;
}
