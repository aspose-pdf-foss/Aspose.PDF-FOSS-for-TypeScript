import { appendFileSync, closeSync, mkdtempSync, openSync, readdirSync, readFileSync, rmSync, writeFileSync, writeSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { FileByteSource, streamByteRange } from '../src/bytesource.js';
import { Document } from '../src/document.js';
import { LoadLimits } from '../src/loadlimits.js';
import { ResourceLimitError } from '../src/errors.js';
import { isStream, name, ref } from '../src/types.js';
import { buildClassicPdf } from './helpers/build-pdf.js';
import { writeSeekablePdf } from './helpers/seekable-pdf.js';

describe('automatically opening large files in place', () => {
  let dir: string, path: string;
  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'seekable-document-'));
    path = join(dir, 'input.pdf');
  });
  afterEach(() => rmSync(dir, { recursive: true, force: true }));

  it('reads past an opaque payload, edits and saves like the byte reader, and closes unread ranges', () => {
    writeSeekablePdf(path);
    const doc = Document.OpenFile(path);
    try {
      const bytes = Document.Open(readFileSync(path));
      expect(doc.Revisions).toEqual(bytes.Revisions);
      expect(doc.GetMetadata().title).toBe('Seekable');
      expect(doc.Pages[0].MediaBox).toEqual([0, 0, 123, 456]);
      doc.SetMetadata({ title: 'edited' });
      bytes.SetMetadata({ title: 'edited' });
      expect(doc.Save()).toEqual(bytes.Save());
      const unused = doc.getObject(5);
      if (!isStream(unused)) throw new Error('fixture stream missing');
      const saved = doc.getObject(4);
      if (!isStream(saved)) throw new Error('fixture contents missing');
      doc.Close();
      expect(() => unused.raw).toThrow(/closed/i);
      expect(() => saved.raw).toThrow(/closed/i);
    } finally { doc.Close(); }
  });

  it('copies a reachable 64 MiB payload without asking the source for its complete range', () => {
    const length = 64 * 1024 * 1024;
    writeSeekablePdf(path, length, 'tail');
    const doc = Document.OpenFile(path);
    const output = join(dir, 'copy.pdf');
    const subarray = FileByteSource.prototype.subarray;
    const reads = vi.spyOn(FileByteSource.prototype, 'subarray').mockImplementation(function (this: FileByteSource, start = 0, end = this.length) {
      if (end - start > 1024 * 1024) throw new Error('unbounded source read');
      return subarray.call(this, start, end);
    });
    try {
      doc.catalog().set('PrivateData', ref(5));
      doc.WriteTo(output);
      const saved = Document.OpenFile(output);
      try {
        expect(saved.recovery).toBeUndefined();
        const obj = saved.resolve(saved.catalog().get('PrivateData'));
        if (!isStream(obj)) throw new Error('missing saved stream');
        const { buf, start, end } = streamByteRange(obj);
        expect(end - start).toBe(length);
        expect(new TextDecoder().decode(buf.subarray(end - 4, end))).toBe('tail');
      } finally { saved.Close(); }
    } finally { reads.mockRestore(); doc.Close(); }
  });

  it('applies object bounds to a deferred payload at open', () => {
    writeSeekablePdf(path);
    expect(() => Document.OpenFile(path, { limits: LoadLimits.defaults.with({ maxObjectBytes: 16_384 }) }))
      .toThrow(ResourceLimitError);
  });

  it('discards partial output if a later source chunk cannot be read', () => {
    writeSeekablePdf(path);
    const output = join(dir, 'copy.pdf');
    const previous = buildClassicPdf(2);
    writeFileSync(output, previous);
    const doc = Document.OpenFile(path);
    const read = FileByteSource.prototype.subarray;
    const error = new Error('injected read failure');
    let payloadReads = 0;
    const reads = vi.spyOn(FileByteSource.prototype, 'subarray').mockImplementation(function (this: FileByteSource, start = 0, end = this.length) {
      if (end - start === 1024 * 1024 && ++payloadReads === 2) throw error;
      return read.call(this, start, end);
    });
    try {
      doc.catalog().set('PrivateData', ref(5));
      expect(() => doc.WriteTo(output)).toThrow(error);
      expect(readdirSync(dir).sort()).toEqual(['copy.pdf', 'input.pdf']);
      expect(readFileSync(output).equals(previous)).toBe(true);
    } finally { reads.mockRestore(); doc.Close(); }
  });

  it.each(['maxContentBytes', 'maxFilterChain'] as const)('checks %s before reading page content', limit => {
    writeSeekablePdf(path);
    const doc = Document.OpenFile(path, { limits: LoadLimits.defaults.with({ [limit]: 1 }) });
    try {
      const contents = doc.getObject(4);
      if (!isStream(contents)) throw new Error('fixture contents missing');
      if (limit === 'maxFilterChain') contents.dict.set('Filter', [name('ASCII85Decode'), name('FlateDecode')]);
      expect(() => doc.Pages[0].Contents).toThrow(ResourceLimitError);
      doc.Close();
      expect(() => contents.raw).toThrow(/closed/i);
    } finally { doc.Close(); }
  });

  it('atomically replaces its own path and keeps the original ranges readable', () => {
    writeSeekablePdf(path);
    const doc = Document.OpenFile(path);
    try {
      doc.SetMetadata({ title: 'replacement' });
      doc.WriteTo(path);
      const saved = Document.OpenFile(path);
      try { expect(saved.GetMetadata().title).toBe('replacement'); }
      finally { saved.Close(); }
      expect(new TextDecoder().decode(doc.Pages[0].Contents)).toBe('q Q');
      const incremental = Document.Open(doc.Save({ incremental: true }));
      expect(incremental.Revisions[0]).toEqual(doc.Revisions[0]);
      expect(incremental.Revisions).toHaveLength(2);
    } finally { doc.Close(); }
  });

  it('keeps both readers usable when a different document replaces their path', () => {
    writeSeekablePdf(path);
    const first = Document.OpenFile(path);
    try {
      const second = Document.OpenFile(path);
      try {
        Document.Open(buildClassicPdf(1, { info: { Title: 'new input' } })).WriteTo(path);
        expect(Document.Open(readFileSync(path)).GetMetadata().title).toBe('new input');
        expect(new TextDecoder().decode(first.Pages[0].Contents)).toBe('q Q');
        first.Close();
        expect(new TextDecoder().decode(second.Pages[0].Contents)).toBe('q Q');
      } finally { second.Close(); }
    } finally { first.Close(); }
  });

  it('uses the original large file as the base for an incremental save', () => {
    writeSeekablePdf(path);
    const doc = Document.OpenFile(path);
    try {
      doc.SetMetadata({ title: 'second revision' });
      const bytes = doc.Save({ incremental: true });
      const reopened = Document.Open(bytes);
      expect(reopened.Revisions).toHaveLength(2);
      expect(reopened.Revisions[0]).toEqual(doc.Revisions[0]);
      expect(reopened.GetMetadata().title).toBe('second revision');
    } finally { doc.Close(); }
  });

  it('follows a large incremental revision back to a compressed xref and object streams', () => {
    const base = Document.Open(buildClassicPdf(1, { info: { Title: 'compressed' } })).Save({ compressed: true });
    const initial = Document.Open(base);
    const number = 100;
    const payload = 64 * 1024 * 1024;
    const head = Buffer.from(`\n${number} 0 obj\n<< /Length ${payload} >>\nstream\n`);
    const tail = '\nendstream\nendobj\n';
    const xref = base.length + head.length + payload + tail.length;
    const fd = openSync(path, 'w');
    try {
      writeSync(fd, base);
      writeSync(fd, head);
      const root = initial.trailer.get('Root') as { num: number };
      const revision = tail + `xref\n100 1\n${String(base.length + 1).padStart(10, '0')} 00000 n \n`
        + `trailer\n<< /Size 101 /Root ${root.num} 0 R /Prev ${initial.Revisions[0].xrefOffset} >>\n`
        + `startxref\n${xref}\n%%EOF\n`;
      writeSync(fd, Buffer.from(revision), 0, Buffer.byteLength(revision), xref - tail.length);
    } finally { closeSync(fd); }
    const doc = Document.OpenFile(path);
    try {
      expect(doc.recovery).toBeUndefined();
      expect(doc.Revisions.map(r => r.xrefOffset)).toEqual([initial.Revisions[0].xrefOffset, xref]);
      expect(doc.Pages[0].Contents).toEqual(initial.Pages[0].Contents);
    } finally { doc.Close(); }
  });

  it('falls back to byte recovery and releases the file when its xref is missing', () => {
    writeSeekablePdf(path);
    appendFileSync(path, 'startxref\n999999999\n%%EOF\n');
    const doc = Document.OpenFile(path);
    try {
      expect(doc.recovery?.reason).toBe('startxref-unreadable');
      doc.Close();
      expect(new TextDecoder().decode(doc.Pages[0].Contents)).toBe('q Q');
    } finally { doc.Close(); }
  });

  it('keeps small files usable after closing and replacing the source', () => {
    writeFileSync(path, buildClassicPdf(1));
    const doc = Document.OpenFile(path);
    doc.Close();
    writeFileSync(path, 'replacement');
    expect(Document.Open(doc.Save()).Pages).toHaveLength(1);
  });
});
