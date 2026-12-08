import { closeSync, linkSync, mkdtempSync, openSync, readFileSync, readdirSync, rmSync, writeFileSync, writeSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { Document, LoadLimits, mergePdfFiles } from '../src/index.js';
import { FileByteSource } from '../src/bytesource.js';
import { buildClassicPdf } from './helpers/build-pdf.js';
import { buildXfaPdf } from './helpers/build-xfa-pdf.js';

let dir: string, a: string, b: string, out: string;
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'merge-pdf-files-'));
  [a, b, out] = ['a.pdf', 'b.pdf', 'out.pdf'].map(file => join(dir, file));
});
afterEach(() => { vi.restoreAllMocks(); rmSync(dir, { recursive: true, force: true }); });

// Keep the xref discoverable at EOF while setting an exact combined-input size.
function writePadded(path: string, pdf: Uint8Array, size = 32 * 1024 * 1024) {
  const footer = Buffer.from(pdf).subarray(Buffer.from(pdf).lastIndexOf('startxref'));
  const fd = openSync(path, 'w');
  try {
    writeFileSync(fd, pdf);
    writeSync(fd, footer, 0, footer.length, size - footer.length);
  } finally { closeSync(fd); }
}

it('streams at the combined threshold and preserves the whole-document merge result', async () => {
  const inputs = ['one', 'two'].map((value, i) => {
    const doc = Document.Open(buildXfaPdf({
      template: '<template xmlns="http://www.xfa.org/schema/xfa-template/3.3/"><subform name="form1"><field name="f"><bind match="dataRef" ref="$record.saved"/></field></subform></template>',
      datasets: '<datasets><data><form1><saved>' + value + '</saved></form1></data></datasets>',
    }));
    doc.Lang = i ? 'fr' : 'en';
    doc.SetNamedDestination('intro', { page: 1 });
    doc.SetOutlines([{ Title: value, Dest: { name: 'intro' } }]);
    doc.AddAttachment('file.txt', Buffer.from(value), { compress: false });
    return doc.Save();
  });
  writePadded(a, inputs[0]); writePadded(b, inputs[1]);
  const open = vi.spyOn(FileByteSource, 'open');
  const close = vi.spyOn(FileByteSource.prototype, 'close');
  await mergePdfFiles([a, b], out, { overwrite: false });
  expect(open.mock.calls.map(args => args[0])).toEqual([a, b]);
  expect(close).toHaveBeenCalledTimes(2);
  const result = readFileSync(out);
  expect(result.equals(Document.Merge(...inputs.map(pdf => Document.Open(pdf))).Save())).toBe(true);
  const merged = Document.Open(result);
  expect(merged.Lang).toBe('en');
  expect(merged.GetNamedDestinations().map(entry => entry.dest.page)).toEqual([1, 2]);
  expect(merged.GetOutlines().map(item => item.Title)).toEqual(['one', 'two']);
  expect(merged.GetAttachments().map(file => Buffer.from(file.GetBytes()).toString())).toEqual(['one', 'two']);
  expect(merged.GetXfaDatasetFields().map(field => field.value)).toEqual(['one', 'two']);
});

it('uses buffered saves below threshold, for a single input, and for compression', async () => {
  const pdf = buildClassicPdf(1);
  writePadded(a, pdf); writePadded(b, pdf, 32 * 1024 * 1024 - 1);
  const open = vi.spyOn(FileByteSource, 'open');
  await mergePdfFiles([a, b], out);
  await mergePdfFiles([a], out);
  writePadded(b, pdf);
  await mergePdfFiles([a, b], out, { compressed: true });
  expect(open).not.toHaveBeenCalled();
  expect(Document.OpenFile(out).Pages).toHaveLength(2);
  expect(readFileSync(out, 'latin1')).toContain('/ObjStm');
});

it('honors input credentials and encrypts the merged output using a buffered save', async () => {
  const pdf = Document.Open(buildClassicPdf(1));
  writePadded(a, pdf.Save({ encrypt: { userPassword: 'in', algorithm: 'aes128' } }));
  writePadded(b, buildClassicPdf(2));
  const open = vi.spyOn(FileByteSource, 'open');
  await mergePdfFiles([a, b], out, { password: 'in',
    encrypt: { userPassword: 'out', ownerPassword: 'owner', algorithm: 'aes128' } });
  expect(open).not.toHaveBeenCalled();
  const bytes = readFileSync(out);
  expect(() => Document.Open(bytes)).toThrow();
  expect(Document.Open(bytes, { password: 'owner' }).Pages).toHaveLength(3);
});

it('rejects unsupported merge options before creating output', async () => {
  writeFileSync(a, buildClassicPdf(1));
  for (const option of ['ownerPassword', 'optimizeSize', 'removeSignatures', 'convertToFormat', 'incremental']) {
    await expect(mergePdfFiles([a], out, { overwrite: true, [option]: true })).rejects.toThrow(option);
  }
  expect(readdirSync(dir)).toEqual(['a.pdf']);
});

it('recognizes an output hard link to an input and preserves the other name', async () => {
  writePadded(a, buildClassicPdf(1)); writePadded(b, buildClassicPdf(2));
  linkSync(a, out);
  const open = vi.spyOn(FileByteSource, 'open');
  await expect(mergePdfFiles([a, b], out, { overwrite: false })).rejects.toMatchObject({ code: 'EEXIST' });
  await mergePdfFiles([a, b], out);
  expect(open).not.toHaveBeenCalled();
  expect(Document.OpenFile(a).Pages).toHaveLength(1);
  expect(Document.OpenFile(out).Pages).toHaveLength(3);
});

it('releases inputs and discards staged output on cancellation', async () => {
  writePadded(a, buildClassicPdf(1)); writePadded(b, buildClassicPdf(2));
  writeFileSync(out, 'original');
  const abort = new AbortController();
  const reason = new Error('stop merge');
  const close = vi.spyOn(FileByteSource.prototype, 'close');
  await expect(mergePdfFiles([a, b], out, {
    signal: abort.signal, onProgress(event) { if (event.phase === 'objects') abort.abort(reason); },
  })).rejects.toBe(reason);
  expect(close).toHaveBeenCalledTimes(2);
  expect(readFileSync(out, 'utf8')).toBe('original');
  expect(readdirSync(dir).sort()).toEqual(['a.pdf', 'b.pdf', 'out.pdf']);
});

it.each([1024, 32 * 1024 * 1024])('preserves a destination installed while opening %i-byte inputs', async size => {
  writePadded(a, buildClassicPdf(1), size); writePadded(b, buildClassicPdf(2), size);
  await expect(mergePdfFiles([a, b], out, { onProgress(event) {
    if (event.phase === 'open' && event.completed === 1) writeFileSync(out, 'concurrent output');
  } })).rejects.toThrow(/destination changed/i);
  expect(readFileSync(out, 'utf8')).toBe('concurrent output');
  expect(readdirSync(dir).sort()).toEqual(['a.pdf', 'b.pdf', 'out.pdf']);
});

it('enforces input limits and releases the first source when the second fails to parse', async () => {
  writePadded(a, buildClassicPdf(1)); writePadded(b, Buffer.from('startxref\n0\n%%EOF'));
  const close = vi.spyOn(FileByteSource.prototype, 'close');
  await expect(mergePdfFiles([a, b], out, { limits: LoadLimits.defaults.with({ maxFileBytes: 1024 }) }))
    .rejects.toMatchObject({ name: 'ResourceLimitError' });
  await expect(mergePdfFiles([a, b], out)).rejects.toThrow();
  expect(close).toHaveBeenCalledTimes(2);
  expect(readdirSync(dir).sort()).toEqual(['a.pdf', 'b.pdf']);
  await expect(mergePdfFiles([], out)).rejects.toThrow(/at least one/i);
});

it('rejects a non-regular input before trying to buffer it', async () => {
  await expect(mergePdfFiles([dir], out)).rejects.toThrow(/regular file/i);
  expect(readdirSync(dir)).toEqual([]);
});
