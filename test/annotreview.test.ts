import { describe, expect, it } from 'vitest';
import { Document, ResourceLimitError, type Annotation, type Page, type TextAnnotation } from '../src/index.js';
import { name, ref, type PdfArray, type PdfDict, type PdfStream } from '../src/types.js';
import { buildBlankPage } from './helpers/build-annot-target.js';

const blank = () => Document.Open(buildBlankPage());
const reopen = (doc: Document) => Document.Open(doc.Save());
const rect: [number, number, number, number] = [10, 10, 30, 30];
function note(page: Page, author: string) {
  return page.AddTextNote({ author, contents: 'Review by ' + author, rect });
}
function entries(doc: Document, page = 1) {
  return doc.resolve(doc.Pages[page - 1].Dict.get('Annots')) as PdfArray;
}
function appearance(doc: Document, annot: Annotation) {
  const ap = doc.resolve(annot.Dict.get('AP')) as PdfDict;
  return doc.resolve(ap.get('N')) as PdfStream;
}

describe('Document.ImportAnnotations', () => {
  it('merges two reviews with overlapping identifiers and forward references, without copying either page', () => {
    const original = blank();
    original.Pages[0].AddText('Baseline', 40, 170);
    const target = reopen(original);
    const before = target.Pages[0].Contents;
    const reviews = ['Ada', 'Sam'].map((author, i) => {
      const doc = reopen(original), page = doc.Pages[0];
      page.AddText('Source-only text', 50, 90);
      const parent = note(page, author);
      parent.Name = 'same';
      page.AddPopup({ parent, open: true });
      const reply = parent.AddReply({ contents: 'OK ' + author, author });
      reply.Name = 'answer';
      page.AddStamp({ rect: [40 + i * 120, 10, 140 + i * 120, 50], text: author });
      entries(doc).reverse();
      return reopen(doc);
    });
    const sources = reviews.map(document => ({ document }));
    const bytes = reviews.map(d => d.Save());
    const options = { onNameCollision: 'rename' } as const;
    const plan = target.PreviewAnnotationImport(sources, options);
    expect(target.ImportAnnotations(sources, options)).toEqual({ imported: plan.items, skipped: [], unsupportedLinks: [] });
    expect(reviews.map(d => d.Save())).toEqual(bytes);
    const merged = reopen(target), page = merged.Pages[0];
    expect(merged.Pages).toHaveLength(1);
    expect(page.Contents).toEqual(before);
    expect(page.Annotations).toHaveLength(8);
    for (const [i, author] of ['Ada', 'Sam'].entries()) {
      const [stamp, reply, popup, parent] = page.Annotations.slice(i * 4);
      for (const a of [stamp, reply, popup, parent]) expect(merged.resolve(a.Dict.get('P')) === page.Dict).toBe(true);
      expect(parent.Name).toBe(i ? 'same-2' : 'same');
      expect(parent.Contents).toBe('Review by ' + author);
      expect(reply.InReplyTo!.Dict === parent.Dict).toBe(true);
      expect(reply.Contents).toBe('OK ' + author);
      expect(merged.resolve(parent.Dict.get('Popup')) === popup.Dict).toBe(true);
      expect(merged.resolve(popup.Dict.get('Parent')) === parent.Dict).toBe(true);
      expect(appearance(merged, stamp).raw).toEqual(appearance(reviews[i], reviews[i].Pages[0].Annotations[0]).raw);
    }
    const expected = reopen(original);
    expected.Pages[0].AddStamp({ rect: [40, 10, 140, 50], text: 'Ada' });
    expected.Pages[0].AddStamp({ rect: [160, 10, 260, 50], text: 'Sam' });
    // Hide the icons to compare the copied stamp artwork against freshly drawn stamps.
    for (const a of page.Annotations) if (a.Subtype !== 'Stamp') a.Hidden = true;
    expect(Buffer.from(page.ToImage())).toEqual(Buffer.from(expected.Pages[0].ToImage()));
  });

  it('shares indirect appearance resources within one source, detaches bytes and maps page ownership', () => {
    const document = blank(), target = blank();
    target.AddPage();
    const page = document.Pages[0];
    const a = page.AddStamp({ rect, text: 'A' }), b = page.AddStamp({ rect, text: 'B' });
    const first = appearance(document, a);
    const shared = document.allocObject(first.dict.get('Resources')!);
    for (const stamp of [a, b]) appearance(document, stamp).dict.set('Resources', shared);
    const expected = first.raw.slice();
    target.ImportAnnotations([{ document, pageMap: new Map([[1, 2]]) }]);
    first.raw.fill(0);
    const merged = reopen(target);
    expect(merged.Pages[0].Annotations).toHaveLength(0);
    const [x, y] = merged.Pages[1].Annotations;
    expect(merged.resolve(x.Dict.get('P')) === merged.Pages[1].Dict).toBe(true);
    expect(appearance(merged, x).raw).toEqual(expected);
    const resources = appearance(merged, x).dict.get('Resources');
    expect(resources).toMatchObject({ kind: 'ref' });
    expect(appearance(merged, y).dict.get('Resources')).toEqual(resources);
  });

  it('reports filtered targets, unsupported actions and navigation without grafting unrelated objects', () => {
    const target = blank(), document = blank(), page = document.Pages[0];
    const parent = note(page, 'Ada');
    const reply = parent.AddReply({ author: 'Sam', contents: 'OK' });
    reply.Dict.set('A', document.allocObject(new Map([['S', name('JavaScript')]])));
    page.AddPopup({ parent });
    page.AddLink({ rect, action: { type: 'uri', uri: 'https://example.com' } });
    page.AddTextField({ name: 'field', rect });
    const filtered = target.ImportAnnotations([{ document }], { authors: ['Sam'] });
    expect(filtered.imported).toHaveLength(1);
    expect(filtered.unsupportedLinks.map(l => l.key).sort()).toEqual(['A', 'IRT']);
    const copy = reopen(target).Pages[0].Annotations[0];
    for (const key of ['A', 'IRT', 'RT']) expect(copy.Dict.has(key)).toBe(false);
    const result = blank().ImportAnnotations([{ document }]);
    expect(result.skipped.map(s => s.reason)).toEqual(['unsupportedSubtype', 'widget']);
    expect(result.unsupportedLinks.map(l => l.key)).toContain('A');
  });

  it('keeps relationships local, breaks cycles and reports dangling references and orphan popups', () => {
    const target = blank(), document = blank(), page = document.Pages[0];
    const a = note(page, 'Ada'), b = note(page, 'Sam');
    a.Dict.set('IRT', entries(document)[1]);
    b.Dict.set('IRT', entries(document)[0]);
    const other = note(document.AddPage().page, 'Pat');
    other.Dict.set('IRT', entries(document)[0]);
    page.AddPopup({ parent: a }).Dict.set('Parent', ref(999));
    const result = target.ImportAnnotations([{ document, pageMap: new Map([[1, 1], [2, 1]]) }]);
    expect(result.unsupportedLinks.map(l => l.key)).toContain('IRT');
    expect(result.skipped.map(s => s.reason)).toContain('orphanPopup');
    const [x, y, z] = reopen(target).Pages[0].Annotations;
    expect(x.InReplyTo && y.InReplyTo).toBeUndefined();
    expect(z.InReplyTo).toBeUndefined();
    expect(x.Dict.has('Popup')).toBe(false);
  });

  it('does not follow resource links back to a source page, content stream or another annotation', () => {
    const document = blank(), target = blank(), page = document.Pages[0];
    page.AddText('Private', 60, 90);
    const stamp = page.AddStamp({ rect, text: 'Stamp' });
    note(page, 'Ada');
    const ap = appearance(document, stamp);
    ap.dict.set('PrivatePage', document.pageRef(1));
    ap.dict.set('PrivateContent', page.Dict.get('Contents')!);
    ap.dict.set('PrivateNote', entries(document)[1]);
    const result = target.ImportAnnotations([{ document }], { subtypes: ['Stamp'] });
    expect(result.unsupportedLinks).toContainEqual(expect.objectContaining({ key: 'AP', reason: 'unsafeResource' }));
    const out = reopen(target);
    expect(out.Pages[0].Contents).toHaveLength(0);
    const dict = appearance(out, out.Pages[0].Annotations[0]).dict;
    for (const key of ['PrivatePage', 'PrivateContent', 'PrivateNote']) expect(dict.has(key)).toBe(false);
  });

  it('preserves shared destination arrays and fails before publishing malformed target edits', () => {
    const document = blank(), target = blank();
    note(document.Pages[0], 'Ada');
    target.AddPage();
    const shared = target.allocObject([]);
    for (const page of target.Pages) page.Dict.set('Annots', shared);
    target.ImportAnnotations([{ document }]);
    expect(target.Pages[1].Annotations).toHaveLength(0);
    note(document.AddPage().page, 'Sam');
    target.Pages[1].Dict.set('Annots', 7);
    const before = target.Save();
    expect(() => target.ImportAnnotations([{ document }])).toThrow(/annotation/i);
    expect(target.Save()).toEqual(before);
  });

  it('rolls back earlier copies when a later source exceeds its nesting budget', () => {
    const first = blank(), second = blank(), target = blank();
    note(first.Pages[0], 'Ada');
    const stamp = second.Pages[0].AddStamp({ rect, text: 'OK' });
    appearance(second, stamp).dict.set('Nested', [[[[1]]]]);
    second.loadLimits = second.loadLimits.with({ maxNestingDepth: 3 });
    const before = target.Save(), count = [...target.objectEntries()].length;
    expect(() => target.ImportAnnotations([{ document: first }, { document: second }])).toThrow(ResourceLimitError);
    expect([...target.objectEntries()]).toHaveLength(count);
    expect(target.Save()).toEqual(before);
  });

  it('makes a direct live appearance stream indirect before serialization', () => {
    const document = blank(), target = blank();
    const stamp = document.Pages[0].AddStamp({ rect, text: 'OK' });
    const stream = appearance(document, stamp);
    stamp.Dict.set('AP', new Map([['N', stream]]));
    target.ImportAnnotations([{ document }]);
    const ap = target.Pages[0].Annotations[0].Dict.get('AP') as PdfDict;
    expect(ap.get('N')).toMatchObject({ kind: 'ref' });
    const out = reopen(target);
    expect(appearance(out, out.Pages[0].Annotations[0]).raw).toEqual(stream.raw);
  });

  it('leaves no objects behind when a popup is orphaned and a link is unsupported', () => {
    const document = blank(), target = blank(), page = document.Pages[0];
    page.AddPopup({ parent: note(page, 'Ada') });
    page.AddLink({ rect, action: { type: 'uri', uri: 'https://example.com' } });
    const count = [...target.objectEntries()].length;
    const result = target.ImportAnnotations([{ document }], { subtypes: ['Popup', 'Link'] });
    expect(result.imported).toEqual([]);
    expect(result.skipped.map(s => s.reason)).toEqual(['subtype', 'orphanPopup', 'unsupportedSubtype']);
    expect([...target.objectEntries()]).toHaveLength(count);
    expect(result.unsupportedLinks).toContainEqual(expect.objectContaining({ annotationIndex: 2, key: 'A' }));
  });

  it('restores a one-way popup, group relationship and shared cyclic resource references', () => {
    const document = blank(), target = blank(), page = document.Pages[0];
    const parent = note(page, 'Ada');
    page.AddPopup({ parent });
    parent.Dict.delete('Popup');
    const member = note(page, 'Sam');
    member.InReplyTo = parent;
    member.ReplyType = 'Group';
    const resource: PdfDict = new Map();
    const shared = document.allocObject(resource);
    resource.set('Self', shared);
    for (const a of [parent, member]) a.Dict.set('AP', new Map([['N', shared]]));
    const report = target.ImportAnnotations([{ document }]);
    expect(report.unsupportedLinks).toEqual([]);
    const out = reopen(target), [primary, popup, grouped] = out.Pages[0].Annotations;
    expect(out.resolve(primary.Dict.get('Popup')) === popup.Dict).toBe(true);
    expect(grouped.InReplyTo!.Dict === primary.Dict).toBe(true);
    expect(grouped.ReplyType).toBe('Group');
    const n = (primary.Dict.get('AP') as PdfDict).get('N');
    expect((out.resolve(n) as PdfDict).get('Self')).toEqual(n);
    expect((grouped.Dict.get('AP') as PdfDict).get('N')).toEqual(n);
  });
});

describe('Document.UpdateAnnotations', () => {
  it('updates only matching pages, markup types and authors and keeps appearances and fields', () => {
    const doc = blank(), page = doc.Pages[0];
    note(page, 'Ada');
    note(page, 'Sam');
    page.AddSquare({ rect });
    page.Annotations[2].Dict.set('T', page.Annotations[0].Dict.get('T')!);
    page.AddTextField({ name: 'Ada', rect });
    note(doc.AddPage().page, 'Ada');
    const edits = { author: 'QA', subject: 'Checked', hidden: true, print: false };
    const selection = { pages: [1, 1], subtypes: ['Text'], authors: ['Ada'] };
    expect(doc.UpdateAnnotations(selection, edits)).toBe(1);
    expect(doc.UpdateAnnotations(selection, edits)).toBe(0);
    expect(doc.UpdateAnnotations({ pages: [] }, edits)).toBe(0);
    const out = reopen(doc), [first, second, square, widget] = out.Pages[0].Annotations;
    expect((first as TextAnnotation).Author).toBe('QA');
    expect(first.Hidden).toBe(true);
    expect(first.Print).toBe(false);
    expect(first.Dict.get('Subj')).toBeDefined();
    expect((second as TextAnnotation).Author).toBe('Sam');
    expect(square.Hidden).toBe(false);
    expect(widget.Hidden).toBe(false);
    expect((out.Pages[1].Annotations[0] as TextAnnotation).Author).toBe('Ada');
    expect(out.UpdateAnnotations({ pages: [1], authors: ['QA'] }, { author: null, subject: null })).toBe(1);
    expect(first.Dict.has('T')).toBe(false);
    expect(first.Dict.has('Subj')).toBe(false);
  });

  it('validates edits and page bounds before writing', () => {
    const doc = blank(), a = note(doc.Pages[0], 'Ada');
    expect(() => doc.UpdateAnnotations({ pages: [1, 2] }, { author: 'Sam' })).toThrow(RangeError);
    expect(() => doc.UpdateAnnotations({}, { author: 'Sam', hidden: 'yes' as any })).toThrow(TypeError);
    expect(a.Author).toBe('Ada');
  });

  it('rejects shared handles that would change an unselected page', () => {
    const doc = blank(), a = note(doc.Pages[0], 'Ada');
    doc.AddPage().page.Dict.set('Annots', [...entries(doc)]);
    expect(() => doc.UpdateAnnotations({ pages: [1] }, { author: 'Sam' })).toThrow(/shared/);
    expect(a.Author).toBe('Ada');
    expect(doc.UpdateAnnotations({}, { author: 'Sam' })).toBe(1);
  });
});
