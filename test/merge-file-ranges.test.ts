import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, expect, it } from 'vitest';
import { FileByteSource, streamByteRange } from '../src/bytesource.js';
import { Document, type SaveOptions } from '../src/document.js';
import { LoadLimits } from '../src/loadlimits.js';
import { isDict, isStream, name, type PdfObject } from '../src/types.js';
import { buildTaggedPdf } from './helpers/build-tagged-pdf.js';

let dir: string;
let path: string;
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'merge-ranges-'));
  path = join(dir, 'input.pdf');
  const doc = Document.Open(buildTaggedPdf());
  const stream = (text: string) => doc.allocObject({ kind: 'stream', dict: new Map(), raw: Buffer.from(text) });
  doc.catalog().set('Metadata', stream('catalog metadata'));
  doc.GetStructTree()!.Children[0].Dict.set('Metadata', stream('structure metadata'));
  doc.Pages[0].Resources!.set('Properties', new Map<string, PdfObject>([['Asset', stream('page resource')]]));
  doc.AddAttachment('file.txt', Buffer.from('file contents'), { compress: false });
  writeFileSync(path, doc.Save());
});
afterEach(() => rmSync(dir, { recursive: true, force: true }));

it('retains the input ranges of page content, resources, attachments and metadata through writing', async () => {
  const input = Document.openMergeInput(path, {});
  try {
    const merged = Document.mergeFileInputs([input], LoadLimits.defaults, true);
    const streams = [...merged.objectEntries()].map(([, value]) => value).filter(isStream);
    expect(streams).toHaveLength(5);
    const chunks: Uint8Array[] = [];
    const sink = {
      position: 0,
      write(bytes: Uint8Array) { chunks.push(bytes); this.position += bytes.length; },
    };
    await merged.writeMergeToSink(sink, {});
    for (const stream of streams) expect(streamByteRange(stream).buf).toBeInstanceOf(FileByteSource);
    expect(Buffer.concat(chunks)).toEqual(Buffer.from(Document.Merge(Document.OpenFile(path)).Save()));
    // The ordinary merge can outlive even a file-backed source.
    const independent = Document.Merge(input);
    input.Close();
    expect(Buffer.from(independent.Save())).toEqual(Buffer.concat(chunks));
  } finally { input.Close(); }
});

it('applies the requested limits to the merged page tree in either copy mode', () => {
  const doc = Document.OpenFile(path);
  for (const borrow of [true, false]) {
    expect(() => Document.mergeFileInputs([doc, doc], LoadLimits.defaults.with({ maxObjects: 2 }), borrow))
      .toThrow(/maxObjects/);
  }
});

it('keeps a validated JavaScript opening action backed by its source range', () => {
  const doc = Document.OpenFile(path);
  const script = doc.allocObject({ kind: 'stream', dict: new Map(), raw: Buffer.from('void 0;') });
  doc.catalog().set('AcroForm', new Map([['Fields', []]]));
  doc.catalog().set('OpenAction', new Map<string, PdfObject>([['S', name('JavaScript')], ['JS', script]]));
  writeFileSync(path, doc.Save());
  const input = Document.openMergeInput(path, {});
  try {
    const merged = Document.mergeFileInputs([input], LoadLimits.defaults, true);
    const action = merged.resolve(merged.catalog().get('OpenAction'));
    const js = isDict(action) && merged.resolve(action.get('JS'));
    expect(js && isStream(js) && streamByteRange(js).buf).toBeInstanceOf(FileByteSource);
  } finally { input.Close(); }
});

it('retains the range when a widget appearance needs different font bindings', () => {
  const doc = Document.OpenFile(path);
  doc.Form.AddTextField({ name: 'field', value: 'sample', page: 1, rect: [1, 2, 101, 42] });
  const appearance = (source: Document, index: number) => {
    const ap = source.resolve(source.Form.Fields[index].Widgets[0].get('AP'));
    const normal = isDict(ap) && source.resolve(ap.get('N'));
    if (!normal || !isStream(normal)) throw new Error('missing widget appearance');
    return normal;
  };
  appearance(doc, 0).dict.delete('Resources');
  writeFileSync(path, doc.Save());
  const input = Document.openMergeInput(path, {});
  try {
    const merged = Document.mergeFileInputs([input, input], LoadLimits.defaults, true);
    const rebound = appearance(merged, 1);
    expect(rebound.dict.has('Resources')).toBe(true);
    expect(streamByteRange(rebound).buf).toBeInstanceOf(FileByteSource);
  } finally { input.Close(); }
});

it('writes the specialized result when a save progress callback changes the output mode', async () => {
  const doc = Document.OpenFile(path);
  const chunks: Uint8Array[] = [];
  const sink = { position: 0, write(bytes: Uint8Array) { this.position += bytes.length; chunks.push(bytes); } };
  const options: SaveOptions = { onProgress: () => { options.compressed = true; } };
  await doc.writeMergeToSink(sink, options);
  expect(Buffer.concat(chunks)).toEqual(Buffer.from(doc.Save({ compressed: true })));
});
