import { isPdfWhitespace, Lexer, Token } from './lexer.js';
import { byteAt, streamRange, type ByteInput } from './bytesource.js';
import { PdfParseError } from './errors.js';
import { PdfObject, PdfDict, ref } from './types.js';
import { LoadLimits } from './loadlimits.js';

export type LengthResolver = (numOrValue: PdfObject) => number | undefined;

export interface SignatureDictionarySource {
  end: number;
  duplicateKeys: boolean;
  contents: { start: number; end: number };
}

/** Source offsets are available only from strict parses of the original file bytes. */
export const signatureDictionarySources = new WeakMap<PdfDict, SignatureDictionarySource>();

/** The delimiters no object production claims; `lexer.ts` returns each as a
 *  one-character keyword rather than throwing. */
const STRAY = new Set([')', '{', '}', '>']);

/** The COS object grammar.
 *
 *  **Invariant (`ibzo.2`):** it bounds what it builds — nesting depth, items per
 *  container, and one object's encoded bytes — and a bound reached is a
 *  `ResourceLimitError`, never a `PdfParseError`. The difference is what stops
 *  `Document.Open`'s build loop, which catches a parse failure per object and
 *  retries through the recovery ladder, from sweeping a hostile file.
 *
 *  **Invariant:** depth is counted HERE rather than left to the call stack. A
 *  stack overflow is a `RangeError`, which the build loop caught and reported
 *  as `object-parse-failure` — so a 10,000-deep array read as a broken file. */
export class ObjectParser {
  private depth = 0;
  private sourceBoundaries = false;

  /**
   * @param lenient skip a STRAY DELIMITER KEYWORD (`)`, `{`, `}`, `>`) where a
   *   dictionary KEY or an array ELEMENT is expected, rather than throwing.
   *
   *   **Invariant (lj8t): it is a LAST RESORT and OFF by default.** Strict
   *   rejection is what lets `sweepObjects` decide an offset holds no object,
   *   so only `Document.Open` asks for it, and only for an object that would
   *   otherwise refuse a structurally sound file. The two positions are the
   *   ones a stray token can be dropped from without changing what anything
   *   ELSE means; in a dictionary VALUE position it would pair every later key
   *   with the wrong value, so it still throws there. Acrobat PDFWriter 3.02
   *   wrote `/Title (pages))` -- an unescaped `)` closing the string early --
   *   into OPM SF 50's /Info, and that is the shape this exists for.
   */
  constructor(
    private readonly lx: Lexer<ByteInput>,
    private readonly resolveLength?: LengthResolver,
    private readonly limits: LoadLimits = LoadLimits.defaults,
    private readonly lenient = false,
    private readonly recordSignatureSource = false,
  ) {
    // The one site that turns the lexer's cap on. Object parsing owns this lexer
    // for as long as it runs, and no token can be larger than the object holding
    // it, so the object bound is also a sound token bound.
    if (limits.maxObjectBytes !== null) lx.maxTokenBytes = limits.maxObjectBytes;
  }

  /** The next token, refusing one the lexer stopped reading. */
  private take(): Token {
    const tok = this.lx.next();
    if (tok.over !== undefined)
      this.limits.enforce('maxObjectBytes', tok.over, `token at byte ${tok.pos}`);
    return tok;
  }

  /** Parse a single object starting at the lexer's current position. */
  parseObject(): PdfObject {
    return this.parseValue(this.take());
  }

  /** Parse an indirect object: `n g obj <value> endobj`. Returns the value. */
  parseIndirectObject(): { num: number; gen: number; value: PdfObject } {
    const start = this.lx.pos;
    if (!Number.isSafeInteger(start) || start < 0 || start >= this.lx.buf.length)
      throw new PdfParseError('object offset outside input', start);
    const a = this.expectNum();
    const b = this.expectNum();
    const kw = this.take();
    if (kw.t !== 'kw' || kw.v !== 'obj') throw new PdfParseError('expected obj', kw.pos);
    const value = this.parseValue(this.take());
    this.limits.enforce('maxObjectBytes', this.lx.pos - start, `object ${a} ${b}`);
    return { num: a, gen: b, value };
  }

  /** Source inspection requires exact stream lengths and an endobj marker. */
  parseSourceIndirectObject(): ReturnType<ObjectParser['parseIndirectObject']> {
    this.sourceBoundaries = true;
    try {
      const start = this.lx.pos;
      const obj = this.parseIndirectObject();
      const end = this.take();
      if (end.t !== 'kw' || end.v !== 'endobj') throw new PdfParseError('expected endobj', end.pos);
      this.limits.enforce('maxObjectBytes', this.lx.pos - start, `object ${obj.num} ${obj.gen}`);
      return obj;
    } finally { this.sourceBoundaries = false; }
  }

  private expect(t: Token['t']): Token {
    const tok = this.take();
    if (tok.t !== t) throw new PdfParseError(`expected ${t} got ${tok.t}`, tok.pos);
    return tok;
  }

  private expectNum(): number {
    const tok = this.take();
    if (tok.t !== 'num') throw new PdfParseError(`expected num got ${tok.t}`, tok.pos);
    return tok.v;
  }

  private parseValue(tok: Token): PdfObject {
    switch (tok.t) {
      case 'num': return this.maybeRef(tok.v as number);
      case 'name': return { kind: 'name', name: tok.v as string };
      case 'str': return { kind: 'string', bytes: tok.v as Uint8Array };
      case 'kw':
        if (tok.v === 'true') return true;
        if (tok.v === 'false') return false;
        if (tok.v === 'null') return null;
        throw new PdfParseError(`unexpected keyword ${tok.v}`, tok.pos);
      case 'delim':
        if (tok.v === '[') return this.parseArray();
        if (tok.v === '<<') return this.parseDictOrStream();
        throw new PdfParseError(`unexpected ${tok.v}`, tok.pos);
      default: throw new PdfParseError(`unexpected token ${tok.t}`, tok.pos);
    }
  }

  // After reading a number, peek for `g R` (reference). Otherwise it's just a number.
  private maybeRef(first: number): PdfObject {
    const save = this.lx.pos;
    const t2 = this.take();
    if (t2.t === 'num') {
      const t3 = this.take();
      if (t3.t === 'kw' && t3.v === 'R') return ref(first, t2.v as number);
    }
    this.lx.pos = save; // rewind: it was a plain number
    return first;
  }

  /** A delimiter no production claims, which the lexer hands back as a
   *  one-character keyword -- and which the LENIENT mode may skip. */
  private isStray(tok: Token): boolean {
    return this.lenient && tok.t === 'kw' && STRAY.has(tok.v as string);
  }

  /** Run `body` one container level deeper. */
  private nested<T>(at: number, body: () => T): T {
    this.limits.enforce('maxNestingDepth', ++this.depth, `container at byte ${at}`);
    try { return body(); } finally { this.depth--; }
  }

  private parseArray(): PdfObject[] {
    const at = this.lx.pos;
    return this.nested(at, () => {
      const arr: PdfObject[] = [];
      for (;;) {
        const tok = this.take();
        if (tok.t === 'delim' && tok.v === ']') return arr;
        if (tok.t === 'eof') throw new PdfParseError('unterminated array', tok.pos);
        if (this.isStray(tok)) continue;
        this.limits.enforce('maxContainerItems', arr.length + 1, `array at byte ${at}`);
        arr.push(this.parseValue(tok));
      }
    });
  }

  private parseDictOrStream(): PdfObject {
    const at = this.lx.pos;
    const dict: PdfDict = this.nested(at, () => {
      const d: PdfDict = new Map();
      const recordSource = this.recordSignatureSource && !this.lenient;
      let contents: SignatureDictionarySource['contents'] | undefined;
      let duplicateKeys = false;
      for (;;) {
        const k = this.take();
        if (k.t === 'delim' && k.v === '>>') {
          if (contents && d.has('ByteRange'))
            signatureDictionarySources.set(d, { end: this.lx.pos, duplicateKeys, contents });
          return d;
        }
        if (this.isStray(k)) continue;
        if (k.t !== 'name') throw new PdfParseError('expected dict key', k.pos);
        // By ENTRY, which is what a dictionary holds; counting tokens would
        // halve the bound for every dictionary and for no array.
        this.limits.enforce('maxContainerItems', d.size + 1, `dictionary at byte ${at}`);
        const token = this.take();
        const value = this.parseValue(token);
        if (recordSource) {
          duplicateKeys ||= d.has(k.v);
          if (k.v === 'Contents')
            contents = token.t === 'str' ? { start: token.pos, end: this.lx.pos } : undefined;
        }
        d.set(k.v, value);
      }
    });
    // Is a stream following?
    const save = this.lx.pos;
    const maybe = this.take();
    if (maybe.t === 'kw' && maybe.v === 'stream') {
      return this.readStream(dict);
    }
    this.lx.pos = save;
    return dict;
  }

  private readStream(dict: PdfDict): PdfObject {
    // After the `stream` keyword: skip a single CRLF or LF.
    const buf = this.lx.buf;
    let p = this.lx.pos;
    if (byteAt(buf, p) === 13) p++;
    if (byteAt(buf, p) === 10) p++;
    const start = p;
    const lenObj = dict.get('Length');
    const len = typeof lenObj === 'number' ? lenObj : this.resolveLength?.(lenObj!);
    if (this.sourceBoundaries) {
      if (p === this.lx.pos || (byteAt(buf, this.lx.pos) === 13 && byteAt(buf, this.lx.pos + 1) !== 10))
        throw new PdfParseError('stream keyword requires LF or CRLF', this.lx.pos);
      if (len === undefined || !Number.isSafeInteger(len) || len < 0 || len > buf.length - start)
        throw new PdfParseError('invalid stream /Length', start);
      this.limits.enforce('maxObjectBytes', len, `stream at byte ${start}`);
      const end = start + len;
      let marker = end;
      if (byteAt(buf, marker) === 13) marker++;
      if (byteAt(buf, marker) === 10) marker++;
      const after = marker + 'endstream'.length;
      if (!this.matches(buf, marker, 'endstream') || (!isPdfWhitespace(byteAt(buf, after)) && byteAt(buf, after) !== 37))
        throw new PdfParseError('stream /Length does not end at endstream', end);
      this.lx.pos = after;
      return streamRange(dict, buf, start, end);
    }
    if (len !== undefined && Number.isSafeInteger(len) && len >= 0 && len <= buf.length - start) {
      const end = start + len;
      const marker = this.endstreamAfter(buf, end);
      if (marker !== undefined) {
        this.limits.enforce('maxObjectBytes', len, `stream at byte ${start}`);
        this.lx.pos = marker + 'endstream'.length;
        return streamRange(dict, buf, start, end);
      }
    }
    const marker = this.scanEndstream(buf, start);
    let end = marker;
    if (end > start && byteAt(buf, end - 1) === 10) end--;
    if (end > start && byteAt(buf, end - 1) === 13) end--;
    this.limits.enforce('maxObjectBytes', end - start, `stream at byte ${start}`);
    this.lx.pos = marker + 'endstream'.length;
    return streamRange(dict, buf, start, end);
  }

  private endstreamAfter(buf: ByteInput, at: number): number | undefined {
    let p = at;
    const stop = Math.min(buf.length, at + (this.limits.maxObjectBytes ?? Infinity) + 2);
    while (p < stop) {
      const b = byteAt(buf, p);
      if (b !== 13 && b !== 10 && b !== 32) break;
      p++;
    }
    return this.matches(buf, p, 'endstream') ? p : undefined;
  }
  private scanEndstream(buf: ByteInput, start: number): number {
    // A CRLF before the marker is excluded from the payload length.
    const last = Math.min(buf.length - 9, start + (this.limits.maxObjectBytes ?? Infinity) + 2);
    for (let p = start; p <= last; p++) {
      if (this.matches(buf, p, 'endstream')) return p;
    }
    this.limits.enforce('maxObjectBytes', buf.length - start, `stream at byte ${start}`);
    throw new PdfParseError('endstream not found', start);
  }
  private matches(buf: ByteInput, p: number, s: string): boolean {
    for (let i = 0; i < s.length; i++) if (byteAt(buf, p + i) !== s.charCodeAt(i)) return false;
    return true;
  }
}
