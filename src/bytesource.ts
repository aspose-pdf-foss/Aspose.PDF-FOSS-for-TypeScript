import { randomUUID } from 'node:crypto';
import { closeSync, constants, fstatSync, openSync, readSync, statSync, unlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { markCallerError, rethrowLimit } from './errors.js';
import type { PdfDict, PdfStream } from './types.js';

export type ByteInput = Uint8Array | FileByteSource;

/** Match Uint8Array indexing, including undefined for a lookahead beyond EOF. */
export function byteAt(input: ByteInput, index: number): number {
  return input instanceof FileByteSource ? input.byteAt(index) : input[index];
}

const WINDOW_BYTES = 64 * 1024;
const MAX_READ_BYTES = 1024 * 1024;

const windowsReaders = new Set<WeakRef<FileByteSource>>();
const abandonedDescriptors = new FinalizationRegistry<{ fd: number; reader: WeakRef<FileByteSource> }>(({ fd, reader }) => {
  windowsReaders.delete(reader);
  try { closeSync(fd); } catch (e) { rethrowLimit(e); }
});

function sliceIndex(value: number, length: number): number {
  const index = Math.trunc(value) || 0;
  return index < 0 ? Math.max(0, length + index) : Math.min(length, index);
}

/** Absolute, positional access to one open file. Every exposed range is owned
 * by its caller; writable stream bytes must never alias the lexer window. */
export class FileByteSource {
  private window: Uint8Array = new Uint8Array(0);
  private windowStart = 0;
  private closed = false;
  private readonly reader = new WeakRef(this);

  private constructor(
    private fd: number,
    readonly length: number,
    private mtimeNs: bigint,
    private readonly dev: bigint,
    private readonly ino: bigint,
  ) {
    abandonedDescriptors.register(this, { fd, reader: this.reader }, this);
    if (process.platform === 'win32') windowsReaders.add(this.reader);
  }

  static open(path: string): FileByteSource {
    const fd = openSync(path, constants.O_RDONLY | constants.O_NONBLOCK);
    let owned = false;
    try {
      const stat = fstatSync(fd, { bigint: true });
      if (!stat.isFile()) throw new TypeError(`Expected a regular file: ${path}`);
      if (stat.size > BigInt(Number.MAX_SAFE_INTEGER))
        throw new RangeError('PDF file size exceeds the safe integer range');
      const source = new FileByteSource(fd, Number(stat.size), stat.mtimeNs, stat.dev, stat.ino);
      owned = true;
      return source;
    } finally { if (!owned) closeSync(fd); }
  }

  close(): void {
    if (this.closed) return;
    this.closed = true;
    windowsReaders.delete(this.reader);
    abandonedDescriptors.unregister(this);
    this.window = new Uint8Array(0);
    closeSync(this.fd);
  }

  /** Windows cannot atomically replace an open destination. Preserve the
   * original revision and all outstanding ranges on a private descriptor. */
  static prepareReplacement(target: string): void {
    if (!windowsReaders.size) return;
    const output = statSync(target, { bigint: true, throwIfNoEntry: false });
    if (!output) return;
    for (const ref of windowsReaders) {
      const source = ref.deref();
      if (source && source.dev === output.dev && source.ino === output.ino) source.detach();
    }
  }

  private detach(): void {
    const path = join(tmpdir(), 'pdf-input-' + randomUUID());
    const snapshot = openSync(path, 'wx+', 0o600);
    let unlinked = false;
    try {
      unlinkSync(path);
      unlinked = true;
      const chunk = Buffer.allocUnsafe(MAX_READ_BYTES);
      this.ensureUnchanged();
      for (let pos = 0; pos < this.length;) {
        const n = readSync(this.fd, chunk, 0, Math.min(chunk.length, this.length - pos), pos);
        if (!n) throw new Error('Unexpected EOF copying PDF input file');
        writeFileSync(snapshot, chunk.subarray(0, n));
        pos += n;
      }
      this.ensureUnchanged();
      const stamp = fstatSync(snapshot, { bigint: true }).mtimeNs;
      closeSync(this.fd);
      abandonedDescriptors.unregister(this);
      this.fd = snapshot;
      this.mtimeNs = stamp;
      windowsReaders.delete(this.reader);
      abandonedDescriptors.register(this, { fd: snapshot, reader: this.reader }, this);
    } finally {
      if (this.fd !== snapshot) closeSync(snapshot);
      if (!unlinked) unlinkSync(path);
    }
  }

  private ensureOpen(): void {
    if (this.closed) throw markCallerError(new Error('PDF input file is closed'));
  }

  private ensureUnchanged(): void {
    const stat = fstatSync(this.fd, { bigint: true });
    if (stat.size !== BigInt(this.length) || stat.mtimeNs !== this.mtimeNs)
      throw new Error('PDF input file changed while open');
  }

  private read(start: number, length: number): Uint8Array {
    try {
      this.ensureUnchanged();
      const bytes = new Uint8Array(length);
      let done = 0;
      while (done < length) {
        const count = readSync(this.fd, bytes, done, Math.min(MAX_READ_BYTES, length - done), start + done);
        if (count === 0) throw new Error('Unexpected EOF reading PDF input file');
        done += count;
      }
      this.ensureUnchanged();
      return bytes;
    } catch (e) {
      rethrowLimit(e);
      // I/O failures must pass through damage recovery just like errors from
      // an external callback; the parser cannot repair a changing input.
      throw markCallerError(e);
    }
  }

  byteAt(index: number): number {
    this.ensureOpen();
    if ((index < this.windowStart || index - this.windowStart >= this.window.length)
      && index >= 0 && index < this.length && Number.isSafeInteger(index)) {
      const start = index - index % WINDOW_BYTES;
      this.window = this.read(start, Math.min(WINDOW_BYTES, this.length - start));
      this.windowStart = start;
    }
    return this.window[index - this.windowStart];
  }

  subarray(start = 0, end = this.length): Uint8Array {
    this.ensureOpen();
    start = sliceIndex(start, this.length);
    end = sliceIndex(end, this.length);
    if (end <= start) return new Uint8Array(0);
    if (start >= this.windowStart && end - this.windowStart <= this.window.length)
      return this.window.slice(start - this.windowStart, end - this.windowStart);
    return this.read(start, end - start);
  }
}

interface StreamTransform {
  readonly length: number;
  readonly apply: (bytes: Uint8Array) => Uint8Array;
}
interface StreamRange { buf: FileByteSource; start: number; end: number; transform?: StreamTransform }
const pendingRanges = new WeakMap<PdfStream, StreamRange>();

function deferredStream(dict: PdfDict, range: StreamRange): PdfStream {
  let bytes: Uint8Array | undefined;
  const stream: PdfStream = {
    kind: 'stream', dict,
    get raw(): Uint8Array {
      if (bytes === undefined) {
        const { buf, start, end, transform } = pendingRanges.get(stream)!;
        const input = buf.subarray(start, end);
        bytes = transform ? transform.apply(input) : input;
        pendingRanges.delete(stream);
      }
      return bytes;
    },
    set raw(value: Uint8Array) {
      bytes = value;
      pendingRanges.delete(stream);
    },
  };
  pendingRanges.set(stream, range);
  return stream;
}

export function streamRange(dict: PdfDict, buf: ByteInput, start: number, end: number, transform?: StreamTransform): PdfStream {
  if (buf instanceof FileByteSource) return deferredStream(dict, { buf, start, end, transform });
  const raw = buf.subarray(start, end);
  return { kind: 'stream', dict, raw: transform ? transform.apply(raw) : raw };
}

/** Source coordinates for an encoded payload. A materialized or previously
 * transformed stream exposes the same bytes as its public raw property. */
export function streamByteRange(stream: PdfStream): { buf: ByteInput; start: number; end: number } {
  const range = pendingRanges.get(stream);
  if (range && !range.transform) return range;
  const buf = stream.raw;
  return { buf, start: 0, end: buf.length };
}

/** A write plan can load its own copy of an untouched range. Previously
 * materialized bytes may contain edits and must follow the remapped stream. */
export function copyForSerialization(stream: PdfStream, dict: PdfDict): PdfStream {
  const range = pendingRanges.get(stream);
  return range ? deferredStream(dict, range) : { kind: 'stream', dict, raw: stream.raw };
}

export function streamRawLength(stream: PdfStream): number {
  const range = pendingRanges.get(stream);
  return range ? range.transform?.length ?? range.end - range.start : stream.raw.length;
}

export function* byteChunks(buf: ByteInput, start: number, end: number): Generator<Uint8Array> {
  do {
    const next = Math.min(start + MAX_READ_BYTES, end);
    yield buf.subarray(start, next);
    start = next;
  } while (start < end);
}

/** Consume a write-plan payload without caching file bytes in the plan.
 * A deferred decryption needs its complete ciphertext for the transform. */
export function streamPayloadChunks(stream: PdfStream): Generator<Uint8Array> {
  const range = pendingRanges.get(stream);
  if (range && !range.transform) return byteChunks(range.buf, range.start, range.end);
  const bytes = range?.transform ? range.transform.apply(range.buf.subarray(range.start, range.end)) : stream.raw;
  return byteChunks(bytes, 0, bytes.length);
}
