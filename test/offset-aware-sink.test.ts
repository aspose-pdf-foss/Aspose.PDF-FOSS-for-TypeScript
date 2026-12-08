import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, it } from 'vitest';
import { FileByteSource, streamRange } from '../src/bytesource.js';
import { runOperation } from '../src/operation.js';
import { serializeDocument, serializeDocumentAsync, serializeDocumentSteps, type PdfOutputSink } from '../src/serializer.js';
import { name, ref, type PdfDict, type PdfObject } from '../src/types.js';
import type { OperationControlOptions } from '../src/checkpoint.js';

class RecordingSink implements PdfOutputSink {
  readonly chunks: Buffer[] = [];
  constructor(public position = 0) {}
  write(bytes: Uint8Array): void {
    this.chunks.push(Buffer.from(bytes));
    this.position += bytes.length;
  }
  text(): string { return Buffer.concat(this.chunks).toString('latin1'); }
}

const trailer: PdfDict = new Map([['Root', ref(9)]]);
function graph(object: PdfObject): Map<number, PdfObject> {
  return new Map<number, PdfObject>([[9, new Map([['Item', ref(15)]])], [15, object]]);
}
function write(objects: Map<number, PdfObject>, sink: PdfOutputSink, options?: OperationControlOptions): void {
  runOperation('Save', options, context =>
    serializeDocumentSteps(objects, trailer, {}, undefined, context, '1.7', undefined, sink));
}

it('records exact absolute xref and startxref offsets beyond signed 32-bit positions', () => {
  const start = 2 ** 31 + 17;
  const sink = new RecordingSink(start);
  write(graph(name('Value')), sink);
  const text = sink.text();
  for (const num of [1, 2]) {
    const offset = start + text.indexOf(`${num} 0 obj\n`);
    expect(text).toContain(`${offset} 00000 n \n`);
  }
  expect(text).toContain(`startxref\n${start + text.indexOf('xref\n')}\n`);
});

it('allows the last ten-digit object offset, even when startxref needs eleven digits', () => {
  const firstOffset = Buffer.byteLength('%PDF-1.7\n%âãÏÓ\n');
  const objects = new Map<number, PdfObject>([[9, null]]);
  const sink = new RecordingSink(9_999_999_999 - firstOffset);
  write(objects, sink);
  expect(sink.text()).toContain('9999999999 00000 n \n');
  expect(sink.text()).toMatch(/startxref\n1\d{10}\n/);
  expect(() => write(objects, new RecordingSink(10_000_000_000 - firstOffset))).toThrow(/offset/i);
});

it('rejects fractional and unsafe positions', () => {
  for (const start of [0.5, Number.MAX_SAFE_INTEGER]) {
    expect(() => write(graph(null), new RecordingSink(start))).toThrow(/offset|position/i);
  }
});

it('copies an untouched range with bounded reads and leaves it deferred on the document', () => {
  const dir = mkdtempSync(join(tmpdir(), 'pdf-sink-'));
  try {
    const path = join(dir, 'payload');
    const data = Buffer.alloc(3 * 1024 * 1024 + 9);
    for (let i = 0; i < data.length; i++) data[i] = i % 251;
    writeFileSync(path, data);
    const source = FileByteSource.open(path);
    try {
      const read = source.subarray.bind(source);
      source.subarray = (start = 0, end = source.length) => {
        if (end - start > 1024 * 1024) throw new Error('unbounded source read');
        return read(start, end);
      };
      const stream = streamRange(new Map(), source, 5, data.length - 2);
      const sink = new RecordingSink();
      write(graph(stream), sink);
      const output = Buffer.concat(sink.chunks);
      const start = output.indexOf('\nstream\n') + 8;
      expect(output.subarray(start, start + data.length - 7).equals(data.subarray(5, -2))).toBe(true);
      source.subarray = read;
      source.close();
      expect(() => stream.raw).toThrow(/closed/);
    } finally { source.close(); }
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

it('writes transformed plaintext and preserves edits when a stream was already materialized', () => {
  const dir = mkdtempSync(join(tmpdir(), 'pdf-sink-transform-'));
  try {
    const path = join(dir, 'payload');
    writeFileSync(path, '012345');
    const source = FileByteSource.open(path);
    try {
      const stream = streamRange(new Map(), source, 1, 5,
        { length: 2, apply: bytes => bytes.subarray(1, 3) });
      const sink = new RecordingSink();
      write(graph(stream), sink);
      expect(sink.text()).toContain('/Length 2 >>\nstream\n23\nendstream');
      stream.raw[0] = 65;
      source.close();
      const edited = new RecordingSink();
      write(graph(stream), edited);
      expect(edited.text()).toContain('/Length 2 >>\nstream\nA3\nendstream');
    } finally { source.close(); }
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

it.each(['materialized', 'transformed'])('bounds each sink write for a large %s payload', kind => {
  const dir = mkdtempSync(join(tmpdir(), 'pdf-sink-chunks-'));
  try {
    const path = join(dir, 'payload');
    const payload = Buffer.alloc(2 * 1024 * 1024 + 97, 65);
    writeFileSync(path, payload);
    const source = FileByteSource.open(path);
    try {
      const stream = streamRange(new Map(), source, 0, payload.length, kind === 'transformed'
        ? { length: payload.length, apply: bytes => bytes.fill(66) } : undefined);
      if (kind === 'materialized') stream.raw.fill(66);
      const sink = new RecordingSink();
      write(graph(stream), sink);
      expect(Math.max(...sink.chunks.map(bytes => bytes.length))).toBeLessThanOrEqual(1024 * 1024);
      const output = Buffer.concat(sink.chunks);
      const start = output.indexOf('\nstream\n') + 8;
      expect(output.subarray(start, start + payload.length).equals(payload.fill(66))).toBe(true);
    } finally { source.close(); }
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

it('snapshots mutable stream bytes at their object checkpoint in every classic writer', async () => {
  const run = async (target: 'sink' | 'bytes' | 'async') => {
    const raw = Buffer.from('initial');
    const objects = graph({ kind: 'stream', dict: new Map(), raw });
    const events: string[] = [];
    const options: OperationControlOptions = { onProgress(event) {
      events.push(`${event.phase} ${event.completed}`);
      if (event.phase === 'objects') raw.fill(event.completed === 1 ? 65 : 90);
    } };
    const sink = new RecordingSink();
    if (target === 'sink') write(objects, sink, options);
    else sink.write(target === 'bytes' ? serializeDocument(objects, trailer, options)
      : await serializeDocumentAsync(objects, trailer, options));
    return { text: sink.text(), events };
  };
  const result = await run('sink');
  expect(result.text).toContain('\nstream\nAAAAAAA\nendstream');
  expect(result.events).toEqual(['plan 1', 'plan 2', 'remap 1', 'remap 2', 'objects 1', 'objects 2', 'xref 1', 'assemble 1']);
  expect(await run('bytes')).toEqual(result);
  expect(await run('async')).toEqual(result);
});
