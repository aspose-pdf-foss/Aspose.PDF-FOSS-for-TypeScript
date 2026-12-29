import { describe, it, expect } from 'vitest';
import { buildClassicPdf, buildSharedFontPdf } from './helpers/build-pdf.js';
import { Document } from '../src/document.js';
import { PdfObject, isDict, isName, isRef, name } from '../src/types.js';
import { LinkAnnotation } from '../src/annotation.js';
import { resolveNamedDest } from '../src/outline.js';

/** Count live indirect objects in `doc` whose /Type is `typeName`. */
function countTypedObjects(doc: Document, typeName: string): number {
  const objects = (doc as unknown as { objects: Map<number, PdfObject> }).objects;
  let count = 0;
  for (const o of objects.values()) {
    if (isDict(o)) {
      const t = o.get('Type');
      if (isName(t) && t.name === typeName) count++;
    }
  }
  return count;
}

/** Decoded text of page `i` (0-based) of `doc`, for order assertions. */
const text = (doc: Document, i: number) =>
  new TextDecoder().decode(doc.Pages[i].Contents);

describe('navigation after saving and reopening selected pages', () => {
  const rect: [number, number, number, number] = [1, 2, 20, 30];
  const fit = { type: 'FitH', top: 77 } as const;
  function link(doc: Document, from: number, to: number) {
    return doc.Pages[from - 1].AddLink({ rect, action: { type: 'goto', page: to, view: fit } });
  }
  const links = (doc: Document, page: number) => doc.Pages[page - 1].Annotations as LinkAnnotation[];
  const extract = (doc: Document) => Document.Open(doc.ExtractPages([2, 3, 2], { preserveStructure: false }).Save());

  it.each(['page', 'link'])('remaps %s additional actions without retaining omitted pages', owner => {
    const src = Document.Open(buildClassicPdf(3));
    const node = owner === 'page' ? src.Pages[1].Dict : link(src, 2, 3).Dict;
    const [enter, exit] = owner === 'page' ? ['O', 'C'] : ['E', 'X'];
    const jump = (page: number) => src.allocObject(new Map<string, PdfObject>([
      ['S', name('GoTo')], ['D', src.allocObject([src.pageRef(page), name('FitH'), 77])],
    ]));
    const action = new Map<string, PdfObject>([
      ['S', name('URI')], ['URI', { kind: 'string', bytes: new TextEncoder().encode('https://example.org/') }],
      ['Next', [jump(1), jump(2)]],
    ]);
    node.set('AA', src.allocObject(new Map([[enter, jump(2)], [exit, jump(1)]])));
    const other = owner === 'page' ? src.Pages[2].Dict : link(src, 3, 2).Dict;
    other.set('AA', new Map([[enter, action]]));
    const out = extract(src);
    expect(countTypedObjects(out, 'Page')).toBe(3);
    const triggers = (page: number) => {
      const copied = owner === 'page' ? out.Pages[page - 1].Dict : links(out, page)[0].Dict;
      const aa = out.resolve(copied.get('AA'));
      if (!isDict(aa)) throw new Error('missing additional actions');
      expect([...aa.keys()]).toEqual([enter]);
      const trigger = out.resolve(aa.get(enter));
      if (!isDict(trigger)) throw new Error('missing trigger');
      return trigger;
    };
    for (const page of [1, 3])
      expect(triggers(page).get('D')).toEqual([out.pageRef(page), name('FitH'), 77]);
    const uri = triggers(2);
    expect(uri.get('S')).toEqual(name('URI'));
    const next = out.resolve(uri.get('Next'));
    expect(next).toHaveLength(1);
    const child = Array.isArray(next) ? out.resolve(next[0]) : null;
    expect(isDict(child) && child.get('D')).toEqual([out.pageRef(1), name('FitH'), 77]);
  });

  it('maps repeated self-links, cross-links and forward direct destinations by page identity', () => {
    const src = Document.Open(buildClassicPdf(3));
    link(src, 2, 2);
    link(src, 3, 2);
    const forward = link(src, 2, 3);
    forward.Dict.delete('A');
    forward.Dict.set('Dest', src.allocObject([src.pageRef(3), name('XYZ'), null, 20, 2]));
    link(src, 2, 1);
    src.Pages[1].AddLink({ rect, action: { type: 'uri', uri: 'https://example.org/' } });
    const out = extract(src);
    for (const [index, target] of [1, 1, 3].entries())
      expect(links(out, index + 1)[0].Action).toEqual({ type: 'goto', page: target, view: fit });
    for (const page of [1, 3]) {
      const [, direct, removed, external] = links(out, page);
      expect(direct.Dest).toEqual({ page: 2, view: { type: 'XYZ', left: null, top: 20, zoom: 2 } });
      expect(removed.Action).toBeUndefined();
      expect(removed.Rect).toEqual(rect);
      expect(external.Action).toEqual({ type: 'uri', uri: 'https://example.org/' });
    }
    expect(countTypedObjects(out, 'Page')).toBe(3);
    expect(links(src, 2)[0].Action).toMatchObject({ page: 2 });
    expect(forward.Dest).toMatchObject({ page: 3 });
  });

  it('keeps standalone and legacy destinations and distinct byte spellings of named links', () => {
    const src = Document.Open(buildClassicPdf(3));
    const keys = [Uint8Array.of(65), Uint8Array.of(254, 255, 0, 65)];
    const entries: PdfObject[] = [];
    for (const [i, bytes] of keys.entries()) {
      const key = { kind: 'string', bytes } as const;
      entries.push(key, [src.pageRef(i + 2), name('Fit')]);
      const a = link(src, 2, 1);
      a.Dict.set('A', src.allocObject(new Map<string, PdfObject>([['S', name('GoTo')], ['D', key]])));
    }
    src.catalog().set('Names', new Map([['Dests', new Map([['Names', entries]])]]));
    src.catalog().set('Dests', new Map([
      ['legacy', [src.pageRef(3), name('Fit')]], ['A', [src.pageRef(1), name('Fit')]],
    ]));
    // The PDF name /A prefers the omitted legacy target, while the byte
    // string (A) names the surviving entry in the name tree.
    const shadowed = link(src, 2, 1);
    shadowed.Dict.delete('A');
    shadowed.Dict.set('Dest', name('A'));
    src.SetNamedDestination('standalone', { page: 2, view: fit });
    src.SetNamedDestination('gone', { page: 1 });
    const out = extract(src);
    expect(out.GetNamedDestinations()).toContainEqual({ name: 'standalone', dest: { page: 1, view: fit } });
    expect(out.GetNamedDestinations()).toContainEqual({ name: 'legacy', dest: { page: 2, view: { type: 'Fit' } } });
    expect(resolveNamedDest(out, 'gone')).toBeUndefined();
    expect(links(out, 1)[2].Dest).toBeUndefined();
    for (const [i, bytes] of keys.entries()) {
      const a = links(out, 3)[i];
      expect(a.Dest).toEqual({ name: 'A' });
      expect(a.Action).toMatchObject({ page: i + 1 });
      expect(resolveNamedDest(out, bytes)).toEqual([out.pageRef(i + 1), name('Fit')]);
    }
  });

  it('retains surviving bookmark branches, styles, views and named indirection', () => {
    const src = Document.Open(buildClassicPdf(3));
    src.SetNamedDestination('chapter', { page: 2 });
    src.SetOutlines([
      { Title: 'Heading', Dest: { page: 1 }, Open: false, Bold: true, Color: [0, 1, 0], Children: [
        { Title: 'Direct', Action: { type: 'goto', page: 3, view: fit } },
        { Title: 'Removed', Dest: { page: 1 } },
      ] },
      { Title: 'Named', Dest: { name: 'chapter' } },
      { Title: 'Empty branch', Dest: { page: 1 } },
    ]);
    const out = extract(src);
    const [heading, named] = out.GetOutlines();
    expect(out.GetOutlines().map(i => i.Title)).toEqual(['Heading', 'Named']);
    expect(heading).toMatchObject({ Open: false, Bold: true, Color: [0, 1, 0] });
    expect(heading.Dest).toBeUndefined();
    expect(heading.Children?.map(i => i.Title)).toEqual(['Direct']);
    expect(heading.Children?.[0].Action).toEqual({ type: 'goto', page: 2, view: fit });
    expect(named.Dest).toEqual({ name: 'chapter' });
  });

  it('does not import an omitted page through a bookmark action operand', () => {
    const src = Document.Open(buildClassicPdf(3));
    link(src, 1, 2);
    const annotations = src.resolve(src.Pages[0].Dict.get('Annots')) as PdfObject[];
    src.SetOutlines([{ Title: 'Hide omitted annotation', Dest: { page: 2 } }]);
    const root = src.resolve(src.catalog().get('Outlines'));
    if (!isDict(root)) throw new Error('missing outline');
    const item = src.resolve(root.get('First'));
    if (!isDict(item)) throw new Error('missing bookmark');
    item.delete('Dest');
    item.set('A', new Map<string, PdfObject>([['S', name('Hide')], ['T', annotations[0]]]));
    const out = extract(src);
    expect(countTypedObjects(out, 'Page')).toBe(3);
    expect(out.GetOutlines()).toEqual([]);
  });

  it('visits a shared outline child once across sibling branches', () => {
    const src = Document.Open(buildClassicPdf(3));
    src.SetOutlines([{ Title: 'First', Children: [{ Title: 'Child', Dest: { page: 2 } }] },
      { Title: 'Second', Dest: { page: 3 } }]);
    const root = src.resolve(src.catalog().get('Outlines'));
    if (!isDict(root)) throw new Error('missing outline');
    const first = src.resolve(root.get('First'));
    const second = src.resolve(root.get('Last'));
    if (!isDict(first) || !isDict(second)) throw new Error('missing bookmark');
    second.set('First', first.get('First')!);
    const [a, b] = extract(src).GetOutlines();
    expect(a.Children?.map(item => item.Title)).toEqual(['Child']);
    expect(b.Children).toBeUndefined();
  });

  it('remaps GoTo successors and keeps a bookmark URI with an indirect string operand', () => {
    const src = Document.Open(buildClassicPdf(3));
    const head = link(src, 2, 2);
    const action = src.resolve(head.Dict.get('A'));
    if (!isDict(action)) throw new Error('missing action');
    const successor = (page: number) => new Map<string, PdfObject>([
      ['S', name('GoTo')], ['D', [src.pageRef(page), name('Fit')]],
    ]);
    action.set('Next', [successor(1), successor(3)]);
    src.SetOutlines([{ Title: 'Website', Action: { type: 'uri', uri: 'https://example.org/' } }]);
    const root = src.resolve(src.catalog().get('Outlines'));
    if (!isDict(root)) throw new Error('missing outline');
    const item = src.resolve(root.get('First'));
    if (!isDict(item)) throw new Error('missing item');
    const uri = src.resolve(item.get('A'));
    if (!isDict(uri)) throw new Error('missing URI');
    uri.set('URI', src.allocObject(uri.get('URI')!));
    const out = extract(src);
    expect(out.GetOutlines()[0].Action).toEqual({ type: 'uri', uri: 'https://example.org/' });
    const copied = out.resolve(links(out, 3)[0].Dict.get('A'));
    if (!isDict(copied)) throw new Error('missing GoTo');
    const chain = out.resolve(copied.get('Next'));
    expect(chain).toHaveLength(1);
    const child = Array.isArray(chain) ? out.resolve(chain[0]) : null;
    expect(isDict(child) && child.get('D')).toEqual([out.pageRef(2), name('Fit')]);
    expect(countTypedObjects(out, 'Page')).toBe(3);
  });
});

describe('Document.ExtractPages — core', () => {
  it('extracts the given pages into a new document in the given order', () => {
    const src = Document.Open(buildClassicPdf(5));
    const out = src.ExtractPages([2, 3, 5]);
    expect(out.Pages.length).toBe(3);
    expect(text(out, 0)).toContain('Page 2');
    expect(text(out, 1)).toContain('Page 3');
    expect(text(out, 2)).toContain('Page 5');
  });

  it('extracts a single page', () => {
    const src = Document.Open(buildClassicPdf(4));
    const out = src.ExtractPages([4]);
    expect(out.Pages.length).toBe(1);
    expect(text(out, 0)).toContain('Page 4');
  });

  it('allows repeats, producing distinct page objects', () => {
    const src = Document.Open(buildClassicPdf(3));
    const out = src.ExtractPages([2, 2]);
    expect(out.Pages.length).toBe(2);
    expect(text(out, 0)).toContain('Page 2');
    expect(text(out, 1)).toContain('Page 2');
    // Distinct objects: mutating one copy does not change the other.
    out.Pages[0].Dict.set('UserUnit', 2);
    expect(out.Pages[1].Dict.has('UserUnit')).toBe(false);
  });

  it('full-range extraction reproduces the whole document', () => {
    const src = Document.Open(buildClassicPdf(3));
    const out = src.ExtractPages([1, 2, 3]);
    expect(out.Pages.length).toBe(3);
    for (let i = 0; i < 3; i++) expect(text(out, i)).toContain(`Page ${i + 1}`);
  });

  it('throws RangeError on empty, out-of-range, and non-integer input', () => {
    const src = Document.Open(buildClassicPdf(5));
    for (const bad of [[], [0], [6], [1.5]] as number[][]) {
      expect(() => src.ExtractPages(bad)).toThrow(RangeError);
    }
    expect(src.Pages.length).toBe(5); // untouched after throws
  });

  it('does not mutate the source document', () => {
    const src = Document.Open(buildClassicPdf(3));
    const out = src.ExtractPages([1, 3]);
    expect(src.Pages.length).toBe(3);
    expect(text(src, 2)).toContain('Page 3');
    // Editing the extracted doc must not leak back into the source.
    out.Pages[0].Dict.set('UserUnit', 2);
    expect(src.Pages[0].Dict.has('UserUnit')).toBe(false);
  });

  it('round-trips through Save()/Open', () => {
    const src = Document.Open(buildClassicPdf(5));
    const reopened = Document.Open(src.ExtractPages([2, 5]).Save());
    expect(reopened.Pages.length).toBe(2);
    expect(new TextDecoder().decode(reopened.Pages[0].Contents)).toContain('Page 2');
    expect(new TextDecoder().decode(reopened.Pages[1].Contents)).toContain('Page 5');
  });
});

describe('Document.ExtractPages — importPages reuse benefits', () => {
  it('copies a resource shared across selected pages exactly once', () => {
    // buildSharedFontPdf: 2 pages sharing ONE indirect font object (/F1 -> 7 0 R).
    const src = Document.Open(buildSharedFontPdf());
    const out = src.ExtractPages([1, 2]);
    const f1Num = (i: number) => {
      const res = out.resolve(out.Pages[i].Dict.get('Resources'));
      const font = isDict(res) ? out.resolve(res.get('Font')) : null;
      const f1 = isDict(font) ? font.get('F1') : null;
      if (!isRef(f1)) throw new Error('F1 not a ref');
      return f1.num;
    };
    // Both pages must select the same font. A second serialized copy
    // could still go unused, so count the objects after reopening (ry4).
    expect(f1Num(0)).toBe(f1Num(1));
    const reopened = Document.Open(out.Save());
    expect(countTypedObjects(reopened, 'Font')).toBe(1);
  });

  it('flattens MediaBox inherited from the source /Pages root onto extracted pages', () => {
    // buildClassicPdf puts MediaBox on the /Pages ROOT; leaves inherit it.
    const src = Document.Open(buildClassicPdf(2, { mediaBox: [0, 0, 300, 400] }));
    const out = src.ExtractPages([2]);
    expect(out.Pages[0].MediaBox).toEqual([0, 0, 300, 400]);
    const reopened = Document.Open(out.Save());
    expect(reopened.Pages[0].MediaBox).toEqual([0, 0, 300, 400]);
  });

  it('flattens Rotate inherited from the source /Pages root onto extracted pages', () => {
    // Check both sides of Save, as for the inherited MediaBox above.
    const src = Document.Open(buildClassicPdf(1, { rotate: 90 }));
    const out = src.ExtractPages([1]);
    expect(out.Pages[0].Rotate).toBe(90);
    const reopened = Document.Open(out.Save());
    expect(reopened.Pages[0].Rotate).toBe(90);
  });
});
