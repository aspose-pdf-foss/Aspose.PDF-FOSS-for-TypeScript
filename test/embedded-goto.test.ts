import { describe, expect, it } from 'vitest';
import { Document, LinkAnnotation, LoadLimits, ResourceLimitError, type GoToEmbeddedAction } from '../src/index.js';
import { name, ref, type PdfDict, type PdfObject } from '../src/types.js';
import { buildClassicPdf } from './helpers/build-pdf.js';

const rect: [number, number, number, number] = [10, 10, 100, 30];
const pdf = (pages = 1) => Document.Open(buildClassicPdf(pages));
const text = (value: string) => ({ kind: 'string' as const, bytes: new TextEncoder().encode(value) });
const dict = (entries: [string, PdfObject][]): PdfDict => new Map(entries);

function nested() {
  const root = pdf(), child = pdf(2), leaf = pdf(3);
  leaf.SetNamedDestination('Chapter', { page: 3, view: { type: 'FitH', top: 72 } });
  child.SetNamedDestination('Appendix', { page: 2 });
  child.Pages[1].AddSquare({ rect });
  child.Pages[1].AddFileAttachment({ rect, name: 'leaf.pdf', bytes: leaf.Save() }).Name = 'paperclip';
  root.AddAttachment('child.pdf', child.Save());
  return root;
}

describe('embedded go-to destinations', () => {
  it('reads an imported nested link and rewrites it as a bookmark, resolving in the final PDF', () => {
    const root = nested();
    const link = root.Pages[0].AddLink({ rect, action: { type: 'named', name: 'NextPage' } });
    link.Dict.set('A', dict([['S', name('GoToE')], ['D', text('Chapter')], ['NewWindow', false],
      ['T', root.allocObject(dict([['R', name('C')], ['N', text('child.pdf')],
        ['T', dict([['R', name('C')], ['P', text('Appendix')], ['A', text('paperclip')]])]]))]]));
    const saved = Document.Open(root.Save());
    const action = (saved.Pages[0].Annotations[0] as LinkAnnotation).Action;
    expect(action).toEqual({ type: 'gotoEmbedded', dest: { key: 'Chapter' }, newWindow: false, target: [
      { kind: 'attachment', key: 'child.pdf' }, { kind: 'annotation', page: 'Appendix', annotation: 'paperclip' },
    ] });
    if (action?.type !== 'gotoEmbedded') throw Error('missing embedded action');
    saved.SetOutlines([{ Title: 'Nested', Action: action }]);
    const again = Document.Open(saved.Save());
    const item = again.GetOutlines()[0];
    expect(item.Dest).toBeUndefined();
    expect(item.Action).toEqual(action);
    if (item.Action?.type !== 'gotoEmbedded') throw Error('missing bookmark action');
    const result = again.ResolveEmbeddedDestination(item.Action);
    expect(result.status).toBe('resolved');
    if (result.status === 'resolved') {
      expect(result.destination).toEqual({ page: 3, view: { type: 'FitH', top: 72 } });
      expect(result.document.Pages).toHaveLength(3);
    }
  });

  it('writes zero-based PDF indices and supports a parent hop inside the traversal', () => {
    const root = nested();
    const action: GoToEmbeddedAction = { type: 'gotoEmbedded', target: [
      { kind: 'attachment', key: 'child.pdf' }, { kind: 'annotation', page: 2, annotation: 2 }, { kind: 'parent' },
    ], dest: { page: 2, view: { type: 'Fit' } } };
    const link = root.Pages[0].AddLink({ rect, action });
    const raw = root.resolve(link.Dict.get('A')) as PdfDict;
    expect(raw.get('D')).toEqual([1, name('Fit')]);
    expect((raw.get('T') as PdfDict).get('T')).toEqual(dict([['R', name('C')], ['P', 1], ['A', 1],
      ['T', dict([['R', name('P')]])]]));
    expect(raw.has('NewWindow')).toBe(false);
    const reopened = Document.Open(root.Save());
    const imported = (reopened.Pages[0].Annotations[0] as LinkAnnotation).Action;
    expect(imported).toEqual(action);
    const result = reopened.ResolveEmbeddedDestination(action);
    expect(result.status).toBe('resolved');
    if (result.status === 'resolved') expect(result.document.Pages).toHaveLength(2);
  });

  it('retains unresolved targets and reports the failing step without following external files', () => {
    const root = pdf();
    root.AddAttachment('broken', new Uint8Array([0, 1, 2]));
    const cases: [GoToEmbeddedAction, string][] = [
      [{ type: 'gotoEmbedded', target: [{ kind: 'attachment', key: 'absent' }], dest: { name: 'Here' } }, 'attachment-not-found'],
      [{ type: 'gotoEmbedded', target: [{ kind: 'attachment', key: 'broken' }], dest: { page: 1 } }, 'unreadable-attachment'],
      [{ type: 'gotoEmbedded', target: [{ kind: 'parent' }], dest: { key: 'Up' } }, 'parent-unavailable'],
      [{ type: 'gotoEmbedded', file: 'elsewhere.pdf', target: [], dest: { key: 'Away' } }, 'external-file'],
    ];
    root.SetOutlines(cases.map(([action, reason]) => ({ Title: reason, Action: action })));
    const reopened = Document.Open(root.Save());
    for (const [i, item] of reopened.GetOutlines().entries()) {
      const [expected, reason] = cases[i];
      if (item.Action?.type !== 'gotoEmbedded') throw Error('lost unresolved action');
      expect(item.Action.target).toEqual(expected.target);
      expect(reopened.ResolveEmbeddedDestination(item.Action)).toEqual({ status: 'unresolved', step: 0, reason });
    }
    expect(reopened.isModifiedInternal()).toBe(false);
  });

  it('keeps cyclic target dictionaries opaque and charges depth limits on passive reads', () => {
    const root = pdf(), step = dict([['R', name('P')]]);
    const raw = root.allocObject(step);
    step.set('T', raw);
    const link = root.Pages[0].AddLink({ rect, action: { type: 'named', name: 'Print' } });
    link.Dict.set('A', dict([['S', name('GoToE')], ['D', name('Here')], ['T', raw]]));
    expect(link.Action).toBeUndefined();
    step.set('T', root.allocObject(dict([['R', name('P')]])));
    root.loadLimits = LoadLimits.defaults.with({ maxNestingDepth: 1 });
    expect(() => link.Action).toThrow(ResourceLimitError);
  });

  it('preserves a URL file specification and platform paths when moving a link action to a bookmark', () => {
    const root = pdf();
    const file = dict([['Type', name('Filespec')], ['FS', name('URL')], ['F', text('https://example.test/a.pdf')],
      ['Unix', text('/folder/a.pdf')]]);
    const link = root.Pages[0].AddLink({ rect, action: { type: 'named', name: 'Print' } });
    link.Dict.set('A', dict([['S', name('GoToE')], ['D', name('Start')], ['F', root.allocObject(file)]]));
    if (link.Action?.type !== 'gotoEmbedded') throw Error('missing external reference');
    root.SetOutlines([{ Title: 'External', Action: link.Action }]);
    const saved = Document.Open(root.Save());
    const outline = saved.resolve(saved.catalog().get('Outlines')) as PdfDict;
    const item = saved.resolve(outline.get('First')) as PdfDict;
    const raw = saved.resolve(item.get('A')) as PdfDict;
    expect(saved.resolve(raw.get('F'))).toEqual(file);
    expect(raw.get('D')).toEqual(name('Start'));
  });

  it('resolves a bookmark back to the known parent of an inspected child', () => {
    const root = pdf(2), child = pdf();
    child.SetOutlines([{ Title: 'Back', Action: { type: 'gotoEmbedded', target: [{ kind: 'parent' }], dest: { page: 2 } } }]);
    root.AddAttachment('child', child.Save());
    const opened = root.ResolveEmbeddedDestination({ type: 'gotoEmbedded', target: [{ kind: 'attachment', key: 'child' }], dest: { page: 1 } });
    if (opened.status !== 'resolved') throw Error('missing child');
    const action = opened.document.GetOutlines()[0].Action;
    if (action?.type !== 'gotoEmbedded') throw Error('missing parent action');
    const parent = opened.document.ResolveEmbeddedDestination(action);
    expect(parent.status).toBe('resolved');
    if (parent.status === 'resolved') {
      expect(parent.document).toBe(root);
      expect(parent.destination.page).toBe(2);
    }
  });

  it('uses the exact byte key and reports a missing destination after reaching the final document', () => {
    const root = pdf();
    const attachment = root.AddAttachment('A', pdf(3).Save());
    const names = root.resolve(root.catalog().get('Names')) as PdfDict;
    const binary = new Uint8Array([0xfe, 0xff, 0, 65, 99]);
    const other = root.AddAttachment('unrelated', pdf().Save());
    names.set('EmbeddedFiles', dict([['Names', [text('A'), other.Dict, { kind: 'string', bytes: binary }, attachment.Dict]]]));
    const link = root.Pages[0].AddLink({ rect, action: { type: 'gotoEmbedded',
      target: [{ kind: 'attachment', key: binary }], dest: { page: 3 } } });
    if (link.Action?.type !== 'gotoEmbedded') throw Error('missing link');
    expect(link.Action.target).toEqual([{ kind: 'attachment', key: binary }]);
    expect(root.ResolveEmbeddedDestination(link.Action).status).toBe('resolved');
    expect(root.ResolveEmbeddedDestination({ ...link.Action, dest: { key: 'missing' } }))
      .toEqual({ status: 'unresolved', step: 1, reason: 'destination-not-found' });
  });

  it('keeps repeated nested parses within one traversal budget and propagates limits', () => {
    const root = pdf(), child = pdf(2);
    root.AddAttachment('child', child.Save({ compressed: true }), { compress: false });
    const saved = Document.Open(root.Save());
    const action: GoToEmbeddedAction = { type: 'gotoEmbedded', dest: { page: 2 }, target: [{ kind: 'attachment', key: 'child' }] };
    expect(saved.ResolveEmbeddedDestination(action).status).toBe('resolved');
    const charged = saved.decodeBudget.decoded;
    expect(saved.ResolveEmbeddedDestination(action).status).toBe('resolved');
    expect(saved.decodeBudget.decoded).toBe(charged);
    const constrained = pdf();
    constrained.AddAttachment('child', child.Save(), { compress: false });
    constrained.loadLimits = LoadLimits.defaults.with({ maxFileBytes: 32 });
    expect(() => constrained.ResolveEmbeddedDestination(action)).toThrow(ResourceLimitError);
  });

  it('rejects empty paths and leaves a malformed named destination unresolved', () => {
    const root = pdf(), child = pdf();
    child.catalog().set('Dests', dict([['Broken', [child.pageRef(1), name('UnknownView')]]]));
    root.AddAttachment('child', child.Save());
    expect(() => root.ResolveEmbeddedDestination({ type: 'gotoEmbedded', target: [], dest: { page: 1 } })).toThrow(TypeError);
    expect(root.ResolveEmbeddedDestination({ type: 'gotoEmbedded', target: [{ kind: 'attachment', key: 'child' }], dest: { name: 'Broken' } }))
      .toEqual({ status: 'unresolved', step: 1, reason: 'destination-not-found' });
  });

  it('raises the effective version only after successfully installing a GoToE action', () => {
    const old = () => {
      const doc = pdf();
      doc.setHeaderVersion('1.4');
      return doc;
    };
    const action: GoToEmbeddedAction = { type: 'gotoEmbedded', dest: { page: 1 }, target: [{ kind: 'parent' }] };
    const linkDoc = old(), outlineDoc = old();
    expect(() => outlineDoc.SetOutlines([{ Title: 'Valid', Action: action }, { Title: 'Invalid', Dest: { page: 99 } }])).toThrow();
    expect(outlineDoc.Version).toBe('1.4');
    outlineDoc.SetOutlines([{ Title: 'Parent', Action: action }]);
    linkDoc.Pages[0].AddLink({ rect, action });
    for (const doc of [linkDoc, outlineDoc]) expect(Document.Open(doc.Save()).Version).toBe('1.6');
  });

  it('keeps a dangling external root opaque instead of resolving a same-named local attachment', () => {
    const root = nested();
    const link = root.Pages[0].AddLink({ rect, action: { type: 'gotoEmbedded',
      target: [{ kind: 'attachment', key: 'child.pdf' }], dest: { page: 1 } } });
    const raw = root.resolve(link.Dict.get('A')) as PdfDict;
    raw.set('F', ref(999999));
    expect(link.Action).toBeUndefined();
  });

  it('inspects links and bookmarks even when decoding the attachment would exceed the load limit', () => {
    const root = pdf(), action: GoToEmbeddedAction = { type: 'gotoEmbedded', dest: { page: 1 }, target: [{ kind: 'attachment', key: 'doc' }] };
    root.AddAttachment('doc', pdf().Save(), { compress: true });
    root.Pages[0].AddLink({ rect, action });
    root.SetOutlines([{ Title: 'Attached', Action: action }]);
    const saved = Document.Open(root.Save(), { limits: LoadLimits.defaults.with({ maxDecodedStreamBytes: 32 }) });
    const before = saved.decodeBudget.decoded;
    for (const found of [(saved.Pages[0].Annotations[0] as LinkAnnotation).Action, saved.GetOutlines()[0].Action])
      expect(found?.type).toBe('gotoEmbedded');
    expect(saved.decodeBudget.decoded).toBe(before);
    expect(() => saved.ResolveEmbeddedDestination(action)).toThrow(ResourceLimitError);
  });
});
