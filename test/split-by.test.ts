import { describe, expect, it } from 'vitest';
import { runInNewContext } from 'node:vm';
import { Document } from '../src/document.js';
import { LinkAnnotation } from '../src/annotation.js';
import { LoadLimits } from '../src/loadlimits.js';
import { ResourceLimitError } from '../src/errors.js';
import { isArray, isDict } from '../src/types.js';
import { buildMultiPageTextPdf } from './helpers/build-text-pdf.js';

const doc = (...labels: string[]) => Document.Open(buildMultiPageTextPdf(
  labels.map(label => label ? `BT /F1 12 Tf 10 20 Td (${label}) Tj ET` : '')));

describe('Document.SplitBy', () => {
  it('includes each text boundary in its segment and preserves the preamble', () => {
    const d = doc('cover', 'A.1 A.1', 'Ax1', 'a.2', 'A.1');
    const regex = /^a\.\d/gi;
    regex.lastIndex = 3;
    expect(d.SplitBy({ by: 'text', match: regex }).map(s => s.sourcePages)).toEqual([[1], [2, 3], [4], [5]]);
    expect(regex.lastIndex).toBe(3);
    expect(d.SplitBy({ by: 'text', match: 'A.1' }).map(s => s.sourcePages)).toEqual([[1], [2, 3, 4], [5]]);
  });

  it('sorts and deduplicates local bookmark targets at the requested depth', () => {
    const d = doc('a', 'b', 'c', 'd', 'e');
    d.SetNamedDestination('nested', { page: 3 });
    d.SetOutlines([
      { Title: 'Last', Dest: { page: 5 } },
      { Title: 'Heading', Children: [{ Title: 'Named', Dest: { name: 'nested' } }] },
      { Title: 'First', Action: { type: 'goto', page: 2 } },
      { Title: 'Same page', Dest: { page: 2 } },
      { Title: 'Website', Action: { type: 'uri', uri: 'https://example.org/' } },
    ]);
    expect(d.SplitBy({ by: 'bookmarks' }).map(s => s.sourcePages)).toEqual([[1], [2, 3, 4], [5]]);
    expect(d.SplitBy({ by: 'bookmarks', depth: 2 }).map(s => s.sourcePages)).toEqual([[1, 2], [3, 4, 5]]);
  });

  it('resolves a bookmark to the first physical occurrence of a shared page dictionary', () => {
    const d = doc('cover', 'A', 'B');
    d.SetOutlines([{ Title: 'Section', Dest: { page: 2 } }]);
    const root = d.resolve(d.catalog().get('Pages'));
    if (!isDict(root)) throw new Error('missing page tree');
    const kids = root.get('Kids');
    if (!isArray(kids)) throw new Error('missing leaves');
    kids.push(kids[1]);
    root.set('Count', 4);
    const opened = Document.Open(d.Save());
    expect(opened.GetOutlines()[0].Dest).toMatchObject({ page: 2 });
    expect(opened.SplitBy({ by: 'bookmarks' }).map(s => s.sourcePages)).toEqual([[1], [2, 3, 4]]);
  });

  it('accepts a regular expression created in a different JavaScript context', () => {
    const match: RegExp = runInNewContext('/^B/');
    expect(doc('A', 'B').SplitBy({ by: 'text', match }).map(s => s.sourcePages)).toEqual([[1], [2]]);
  });

  it('keeps a nonempty document whole when no boundary matches', () => {
    const d = doc('A', 'B');
    for (const by of [{ by: 'text', match: 'none' }, { by: 'bookmarks' }, { by: 'blank' }] as const) {
      const [segment] = d.SplitBy(by);
      expect(segment.sourcePages).toEqual([1, 2]);
      expect(segment.document).not.toBe(d);
      expect(Document.New().SplitBy(by)).toEqual([]);
    }
  });

  it('treats consecutive blank sheets as one separator and attaches edge sheets to the only neighbor', () => {
    const d = doc('', 'A', '', '', 'B', 'C', '');
    expect(d.SplitBy({ by: 'blank' }).map(s => s.sourcePages)).toEqual([[2], [5, 6]]);
    expect(d.SplitBy({ by: 'blank', keepSeparators: 'previous' }).map(s => s.sourcePages)).toEqual([[1, 2, 3, 4], [5, 6, 7]]);
    expect(d.SplitBy({ by: 'blank', keepSeparators: 'next' }).map(s => s.sourcePages)).toEqual([[1, 2], [3, 4, 5, 6, 7]]);
    const blank = doc('', '');
    expect(blank.SplitBy({ by: 'blank' })).toEqual([]);
    for (const keepSeparators of ['previous', 'next'] as const)
      expect(blank.SplitBy({ by: 'blank', keepSeparators }).map(s => s.sourcePages)).toEqual([[1, 2]]);
  });

  it('honors scan options, annotation appearances and document render limits', () => {
    const d = doc('A', '', 'B');
    d.Pages[1].AddHighlight({ quads: [50, 70, 70, 70, 50, 50, 70, 50] });
    expect(d.SplitBy({ by: 'blank' }).map(s => s.sourcePages)).toEqual([[1, 2, 3]]);
    expect(d.SplitBy({ by: 'blank', annotations: false }).map(s => s.sourcePages)).toEqual([[1], [3]]);
    const limited = Document.Open(d.Save(), { limits: LoadLimits.defaults.with({ maxCanvasPixels: 90_000 }) });
    expect(() => limited.SplitBy({ by: 'blank', dpi: 144 })).toThrow(ResourceLimitError);
  });

  it('reopens editable fields, link targets, layers, labels and metadata within each segment', () => {
    const d = doc('cover', 'Chapter', 'body', 'Chapter');
    const rect: [number, number, number, number] = [5, 5, 105, 20];
    d.SetMetadata({ title: 'Source' });
    d.SetPageLabels([{ startIndex: 0, prefix: 'S-', style: 'decimal', start: 1 }]);
    const layer = d.OptionalContent.AddLayer('Proof');
    const resources = new Map(d.Pages[1].Resources);
    resources.set('Properties', new Map([['Proof', layer.Ref]]));
    d.Pages[1].Dict.set('Resources', resources);
    d.Pages[1].AddLink({ rect, action: { type: 'goto', page: 3 } });
    d.Pages[1].AddLink({ rect, action: { type: 'goto', page: 4 } });
    d.Form.AddTextField({ name: 'answer', value: 'source', page: 3, rect });
    const before = d.Save();
    const parts = d.SplitBy({ by: 'text', match: 'Chapter' });
    expect(parts.map(s => s.sourcePages)).toEqual([[1], [2, 3], [4]]);
    const out = Document.Open(parts[1].document.Save());
    expect(out.Pages.map(p => p.GetText().trim())).toEqual(['Chapter', 'body']);
    expect(out.PageLabelFor(0)).toBe('S-2');
    expect(out.GetMetadata().title).toBe('Source');
    expect(out.OptionalContent.GetLayer('Proof')).toBeDefined();
    const [local, omitted] = out.Pages[0].Annotations as LinkAnnotation[];
    expect(local.Action).toMatchObject({ type: 'goto', page: 2 });
    expect(omitted.Action).toBeUndefined();
    out.Form.Get('answer')!.Value = 'edited';
    expect(Document.Open(out.Save()).Form.Get('answer')?.Value).toBe('edited');
    expect(d.Save()).toEqual(before);
  });

  it('rejects invalid criteria on an empty document', () => {
    const d = Document.New();
    for (const depth of [0, 1.5, NaN]) expect(() => d.SplitBy({ by: 'bookmarks', depth })).toThrow(RangeError);
    expect(() => d.SplitBy({ by: 'text', match: '' })).toThrow(RangeError);
    expect(() => d.SplitBy({ by: 'blank', keepSeparators: 'both' as never })).toThrow(RangeError);
    expect(() => d.SplitBy({ by: 'blank', inkTolerance: -1 })).toThrow(RangeError);
  });
});
