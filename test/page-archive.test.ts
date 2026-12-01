import { describe, expect, it, vi } from 'vitest';
import {
  Document, LinkAnnotation, LoadLimits, PdfParseError, ResourceLimitError,
  type PageArchiveManifest,
} from '../src/index.js';
import * as serialization from '../src/serialize.js';
import { isStream } from '../src/types.js';
import { writeZip } from '../src/zip.js';
import { openZip } from '../src/zipread.js';
import { buildMultiPageTextPdf } from './helpers/build-text-pdf.js';
import { buildMultiPageTaggedPdf } from './helpers/build-multipage-tagged-pdf.js';

const source = (...labels: string[]) => Document.Open(buildMultiPageTextPdf(
  labels.map(label => label ? `BT /F1 12 Tf 10 20 Td (${label}) Tj ET` : '')));
const text = (doc: Document) => doc.Pages.map(page => page.GetText().trim());

describe('page archives', () => {
  it('exports selected editable page PDFs in requested order, with repeat-safe deterministic paths', () => {
    const doc = source('first', 'second', 'third');
    const options = { pages: [3, 1, 3] };
    const bytes = doc.ExportPageArchive(options);
    expect(doc.ExportPageArchive(options)).toEqual(bytes);
    const archive = Document.ReadPageArchive(bytes);
    expect(archive.manifest).toMatchObject({ kind: 'pages', version: 1, mode: 'pdf' });
    expect(archive.manifest.files.map(({ path, sourcePages, format }) => [path, sourcePages, format])).toEqual([
      ['pages/00001.pdf', [3], 'pdf'], ['pages/00002.pdf', [1], 'pdf'], ['pages/00003.pdf', [3], 'pdf'],
    ]);
    expect([...archive.files.values()].map(data => text(Document.Open(data)))).toEqual([['third'], ['first'], ['third']]);
    expect(text(doc)).toEqual(['first', 'second', 'third']);
  });

  it('preserves selected navigation, editable fields, labels, layers and Info in a grouped PDF', () => {
    const doc = source('first', 'second', 'third');
    const rect: [number, number, number, number] = [5, 5, 105, 20];
    doc.SetMetadata({ title: 'Source' });
    doc.SetPageLabels([{ startIndex: 0, prefix: 'S-', style: 'decimal', start: 1 }]);
    const layer = doc.OptionalContent.AddLayer('Proof');
    layer.Visible = false;
    const resources = new Map(doc.Pages[1].Resources);
    resources.set('Properties', new Map([['Proof', layer.Ref]]));
    doc.Pages[1].Dict.set('Resources', resources);
    doc.SetNamedDestination('third', { page: 3 });
    doc.SetOutlines([{ Title: 'Third', Dest: { name: 'third' } }]);
    doc.Pages[1].AddLink({ rect, action: { type: 'goto', page: 3 } });
    doc.Pages[1].AddLink({ rect, action: { type: 'goto', page: 1 } });
    doc.Form.AddTextField({ name: 'answer', value: 'original', page: 3, rect });
    const original = doc.Save();
    const archive = Document.ReadPageArchive(doc.ExportPageArchive({ pages: [3, 2, 3], group: 'selection' }));
    expect(archive.manifest.files.map(member => member.sourcePages)).toEqual([[3, 2, 3]]);
    const copied = Document.Open(archive.files.get('pages/00001.pdf')!);
    expect(text(copied)).toEqual(['third', 'second', 'third']);
    expect(copied.Pages.map((_, i) => copied.PageLabelFor(i))).toEqual(['S-3', 'S-2', 'S-3']);
    expect(copied.GetMetadata().title).toBe('Source');
    expect(copied.OptionalContent.GetLayer('Proof')?.Visible).toBe(false);
    expect(copied.GetNamedDestinations().find(dest => dest.name === 'third')?.dest).toMatchObject({ page: 1 });
    expect(copied.GetOutlines()[0].Dest).toEqual({ name: 'third' });
    const [surviving, omitted] = copied.Pages[1].Annotations as LinkAnnotation[];
    expect(surviving.Action).toMatchObject({ type: 'goto', page: 1 });
    expect(omitted.Action).toBeUndefined();
    copied.Form.Get('answer')!.Value = 'edited';
    expect(Document.Open(copied.Save()).Form.Get('answer')?.Value).toBe('edited');
    expect(doc.Save()).toEqual(original);
  });

  it('archives the same page ranges as SplitBy and names them in source order', () => {
    const doc = source('cover', 'Chapter', 'body', 'Chapter');
    const split = { by: 'text', match: 'Chapter' } as const;
    const docs = doc.SplitBy(split);
    const bytes = doc.ExportPageArchive({ kind: 'split', split });
    expect(doc.ExportPageArchive({ kind: 'split', split })).toEqual(bytes);
    const archive = Document.ReadPageArchive(bytes);
    expect(archive.manifest.mode).toBe('split');
    expect(archive.manifest.files.map(file => file.sourcePages)).toEqual([[1], [2, 3], [4]]);
    expect([...archive.files.keys()]).toEqual(['segments/00001.pdf', 'segments/00002.pdf', 'segments/00003.pdf']);
    expect([...archive.files.values()]).toEqual(docs.map(({ document }) => document.Save()));
  });

  it('keeps the existing tagged-page copy policy when a selected page repeats', () => {
    const doc = Document.Open(buildMultiPageTaggedPdf());
    const archive = Document.ReadPageArchive(doc.ExportPageArchive({ pages: [2, 1, 2], group: 'selection' }));
    const copied = Document.Open(archive.files.get('pages/00001.pdf')!);
    expect(text(copied)).toEqual(['Page two body', 'Page one body', 'Page two body']);
    expect(copied.IsTagged).toBe(true);
    expect(copied.Pages.map(page => page.Dict.has('StructParents'))).toEqual([true, true, false]);
  });

  it('uses the requested raster encoder and preserves selection order independently of ZIP paths', () => {
    const doc = source('one', 'two', 'three');
    const image = { format: 'jpeg', width: 120, quality: 81 } as const;
    const options = { kind: 'render', pages: [2, 1, 2], image } as const;
    const bytes = doc.ExportPageArchive(options);
    expect(doc.ExportPageArchive(options)).toEqual(bytes);
    const archive = Document.ReadPageArchive(bytes);
    expect(archive.manifest.mode).toBe('render');
    expect(archive.manifest.files.map(member => member.sourcePages)).toEqual([[2], [1], [2]]);
    expect([...archive.files.keys()]).toEqual(['renders/00001.jpg', 'renders/00002.jpg', 'renders/00003.jpg']);
    expect([...archive.files.values()]).toEqual(options.pages.map(n => doc.Pages[n - 1].ToImage(image)));
  });

  it('binds raster members to the pages resolved before calling progress handlers', () => {
    const doc = source('one', 'two');
    const expected = doc.Pages.map(page => page.ToImage({ width: 120 }));
    let reordered = false;
    const bytes = doc.ExportPageArchive({ kind: 'render', pages: [1, 2], image: {
      width: 120,
      onProgress: () => { if (!reordered) { reordered = true; doc.Reorder([2, 1]); } },
    } });
    const archive = Document.ReadPageArchive(bytes);
    expect(text(doc)).toEqual(['two', 'one']);
    expect(archive.manifest.files.map(file => file.sourcePages)).toEqual([[1], [2]]);
    expect([...archive.files.values()]).toEqual(expected);
  });

  it('allows a manifest with no members for an empty selection or a blank split', () => {
    const doc = source('', '');
    for (const bytes of [doc.ExportPageArchive({ pages: [] }), doc.ExportPageArchive({ kind: 'split', split: { by: 'blank' } })]) {
      const archive = Document.ReadPageArchive(bytes);
      expect(archive.manifest.files).toEqual([]);
      expect(archive.files.size).toBe(0);
    }
  });

  it('rejects invalid page numbers and over-budget explicit raster dimensions', () => {
    const doc = source('one', 'two');
    expect(() => doc.ExportPageArchive({ pages: [2, 3] })).toThrow(RangeError);
    const limits = LoadLimits.defaults.with({ maxCanvasPixels: 100 });
    expect(() => doc.ExportPageArchive({ kind: 'render', image: { width: 11, height: 10 }, limits }))
      .toThrow(expect.objectContaining({ limit: 'maxCanvasPixels' }));
    const limited = Document.Open(doc.Save(), { limits });
    expect(() => limited.ExportPageArchive({ kind: 'render', image: { width: 11, height: 10 } }))
      .toThrow(ResourceLimitError);
  });

  it('enforces ZIP byte, entry and aggregate decoded limits on export and read', () => {
    const doc = source('one', 'two');
    const bytes = doc.ExportPageArchive();
    const zip = openZip(bytes);
    const total = zip.entries.reduce((sum, member) => sum + member.size, 0);
    for (const [limit, value] of [
      ['maxFileBytes', bytes.length - 1], ['maxTotalDecodedBytes', total - 1],
      ['maxContainerItems', 2], ['maxDecodedStreamBytes', Math.max(...zip.entries.map(file => file.size)) - 1],
    ] as const) {
      const limits = LoadLimits.defaults.with({ [limit]: value });
      expect(() => doc.ExportPageArchive({ limits })).toThrow(expect.objectContaining({ limit }));
      expect(() => Document.ReadPageArchive(bytes, { limits })).toThrow(expect.objectContaining({ limit }));
    }
    const limits = LoadLimits.defaults.with({ maxFileBytes: bytes.length, maxTotalDecodedBytes: total, maxContainerItems: 3 });
    expect(doc.ExportPageArchive({ limits })).toEqual(bytes);
    expect(Document.ReadPageArchive(bytes, { limits }).files.size).toBe(2);
  });

  it('reserves the manifest budget before copying the first page', () => {
    const doc = source('one');
    const extract = vi.spyOn(doc, 'ExtractPages');
    const limits = LoadLimits.defaults.with({ maxDecodedStreamBytes: 64 });
    expect(() => doc.ExportPageArchive({ limits })).toThrow(expect.objectContaining({ limit: 'maxDecodedStreamBytes' }));
    expect(extract).not.toHaveBeenCalled();
  });

  it('refuses a large PDF stream before copying it into the serialized output', () => {
    const doc = source('one');
    const raw = new Uint8Array(4096).fill(32);
    const contents = doc.allocObject({ kind: 'stream', dict: new Map(), raw });
    doc.Pages[0].Dict.set('Contents', contents);
    const serialize = vi.spyOn(serialization, 'serializeObject');
    try {
      const limits = LoadLimits.defaults.with({ maxFileBytes: 1024 });
      expect(() => doc.ExportPageArchive({ limits })).toThrow(expect.objectContaining({ limit: 'maxFileBytes' }));
      expect(serialize.mock.calls.some(([object]) => isStream(object) && object.raw.length === raw.length)).toBe(false);
    } finally { serialize.mockRestore(); }
  });

  it('refuses a fixed-size BMP member before rendering its page', () => {
    const doc = source('one');
    const contents = vi.spyOn(doc.Pages[0], 'Contents', 'get');
    const limits = LoadLimits.defaults.with({ maxDecodedStreamBytes: 512 });
    expect(() => doc.ExportPageArchive({ kind: 'render', image: { format: 'bmp', width: 50, height: 40 }, limits }))
      .toThrow(expect.objectContaining({ limit: 'maxDecodedStreamBytes' }));
    expect(contents).not.toHaveBeenCalled();
  });

  it.each(['missing', 'extra', 'unreferenced', 'size', 'modified', 'duplicate', 'unsafe path', 'version'] as const)(
    'rejects %s members or descriptors', defect => {
      const zip = openZip(source('one', 'two').ExportPageArchive());
      const manifest: PageArchiveManifest = JSON.parse(new TextDecoder().decode(zip.read('manifest.json')));
      const members = manifest.files.map(({ path }) => ({ path, bytes: zip.read(path) }));
      switch (defect) {
        case 'missing': members.pop(); break;
        case 'extra': members.push({ path: 'extra.pdf', bytes: new Uint8Array() }); break;
        case 'unreferenced': members[1].path = 'other.pdf'; break;
        case 'size': manifest.files[1].size++; break;
        case 'modified': members[1].bytes[0] ^= 0xff; break;
        case 'duplicate': manifest.files[1].path = manifest.files[0].path; break;
        case 'unsafe path': manifest.files[1].path = members[1].path = '../other.pdf'; break;
        case 'version': Object.assign(manifest, { version: 2 }); break;
      }
      const bytes = writeZip([{ path: 'manifest.json', bytes: new TextEncoder().encode(JSON.stringify(manifest)) }, ...members]);
      expect(() => Document.ReadPageArchive(bytes)).toThrow(PdfParseError);
    },
  );

  it('returns verified payload bytes independently of a caller-owned Buffer', () => {
    const bytes = Buffer.from(source('one').ExportPageArchive());
    const archive = Document.ReadPageArchive(bytes);
    bytes.fill(0);
    expect(text(Document.Open(archive.files.get('pages/00001.pdf')!))).toEqual(['one']);
  });
});
