import { expect, it } from 'vitest';
import { parseStandaloneAction } from '../src/actions.js';
import { Document } from '../src/document.js';
import type { GoToEmbeddedAction } from '../src/embeddedgoto.js';
import { isDict, name, type PdfDict, type PdfObject } from '../src/types.js';
import { buildClassicPdf } from './helpers/build-pdf.js';

const pdf = (pages = 1) => Document.Open(buildClassicPdf(pages));
const reopen = (doc: Document) => Document.Open(doc.Save());
const rect: [number, number, number, number] = [1, 2, 20, 21];

function embedded(doc: Document, raw: PdfObject | undefined): GoToEmbeddedAction {
  const action = parseStandaloneAction(doc, raw);
  if (action?.type !== 'gotoEmbedded') throw new Error('missing GoToE action');
  return action;
}

it('rebinds attachment names only in the merged root and keeps action chains and extension operands', () => {
  const first = pdf(), second = pdf(2), child = pdf(), leaf = pdf(3);
  child.AddAttachment('child', leaf.Save());
  first.AddAttachment('child', pdf().Save());
  second.AddAttachment('child', child.Save());
  first.SetNamedDestination('back', { page: 1 });
  second.SetNamedDestination('back', { page: 2 });
  const down = { kind: 'attachment' as const, key: 'child' };
  const up = { kind: 'parent' as const };
  const link = second.Pages[0].AddLink({ rect, action: { type: 'gotoEmbedded',
    target: [down, down, up, up, down, up], dest: { key: 'back' } } });
  const raw = second.resolve(link.Dict.get('A')) as PdfDict;
  raw.set('F', null); // An explicit PDF null also means this document.
  const step = second.resolve(raw.get('T')) as PdfDict;
  step.set('Extension', second.allocObject(name('Retained')));
  raw.set('T', second.allocObject(step));
  const remote = second.Pages[0].AddLink({ rect, action: { type: 'gotoEmbedded',
    file: { F: 'external.pdf' }, target: [down], dest: { page: 1 } } });
  raw.set('Next', remote.Dict.get('A')!);
  const source = reopen(second), before = source.Save();
  const out = reopen(Document.Merge(first, source));
  const copied = out.resolve(out.Pages[1].Annotations[0].Dict.get('A')) as PdfDict;
  const action = embedded(out, copied);
  expect(action.target).toEqual([{ ...down, key: 'child_2' }, down, up, up, { ...down, key: 'child_2' }, up]);
  expect(action.dest).toEqual({ key: 'back_2' });
  const result = out.ResolveEmbeddedDestination(action);
  expect(result.status === 'resolved' && result.document === out && result.destination.page).toBe(3);
  const copiedStep = out.resolve(copied.get('T')) as PdfDict;
  expect(out.resolve(copiedStep.get('Extension'))).toEqual(name('Retained'));
  expect(embedded(out, copied.get('Next'))).toMatchObject({ file: { F: 'external.pdf' }, target: [down], dest: { page: 1 } });
  expect(source.Save()).toEqual(before);
});

it('shifts numeric root page selectors and destinations and rebinds named selectors in widget and field actions', () => {
  const first = pdf(2), second = pdf(2);
  for (const doc of [first, second]) doc.SetNamedDestination('clips', { page: 2 });
  second.Pages[1].AddFileAttachment({ rect, name: 'child', bytes: pdf().Save() }).Name = 'clip';
  second.Form.AddTextField({ name: 'field', page: 1, rect });
  const widget = second.Pages[0].Annotations[0].Dict;
  const link = second.Pages[0].AddLink({ rect, action: { type: 'gotoEmbedded',
    target: [{ kind: 'annotation', page: 2, annotation: 'clip' }, { kind: 'parent' }], dest: { page: 1 } } });
  widget.set('A', link.Dict.get('A')!);
  const named = second.Pages[0].AddLink({ rect, action: { type: 'gotoEmbedded',
    target: [{ kind: 'annotation', page: 'clips', annotation: 1 }], dest: { page: 1 } } });
  const field = second.resolve(widget.get('Parent'));
  (isDict(field) ? field : widget).set('AA', new Map([['V', named.Dict.get('A')!]]));
  const out = reopen(Document.Merge(first, reopen(second)));
  const mergedWidget = out.Pages[2].Annotations[0].Dict;
  const numeric = embedded(out, mergedWidget.get('A'));
  expect(numeric).toMatchObject({ target: [{ kind: 'annotation', page: 4, annotation: 'clip' }, { kind: 'parent' }], dest: { page: 3 } });
  const back = out.ResolveEmbeddedDestination(numeric);
  expect(back.status === 'resolved' && back.document === out && back.destination.page).toBe(3);
  const mergedField = out.resolve(mergedWidget.get('Parent')) as PdfDict;
  const triggers = out.resolve(mergedField.get('AA')) as PdfDict;
  const byName = embedded(out, triggers.get('V'));
  expect(byName).toMatchObject({ target: [{ kind: 'annotation', page: 'clips_2', annotation: 1 }], dest: { page: 1 } });
  const child = out.ResolveEmbeddedDestination(byName);
  expect(child.status === 'resolved' && child.document.Pages.length).toBe(1);
});

it('rebinds a root destination renamed by a zero-page input', () => {
  const empty = pdf(0), source = pdf();
  empty.catalog().set('Dests', new Map([['here', name('Absent')]]));
  source.SetNamedDestination('here', { page: 1 });
  source.AddAttachment('child', pdf().Save());
  source.SetOutlines([{ Title: 'Return', Action: { type: 'gotoEmbedded',
    target: [{ kind: 'attachment', key: 'child' }, { kind: 'parent' }], dest: { name: 'here' } } }]);
  const merged = reopen(Document.Merge(empty, source));
  const action = merged.GetOutlines()[0].Action;
  expect(action).toMatchObject({ dest: { name: 'here_2' } });
  if (action?.type !== 'gotoEmbedded') throw new Error('missing bookmark action');
  const result = merged.ResolveEmbeddedDestination(action);
  expect(result.status === 'resolved' && result.document === merged && result.destination.page).toBe(1);
});

it('rebinds annotation positions across discarded entries only on pages copied into the merged root', () => {
  const first = pdf(), source = pdf(), child = pdf(), leaf = pdf(2);
  first.SetNamedDestination('clips', { page: 1 });
  source.SetNamedDestination('clips', { page: 1 });
  child.Pages[0].AddFileAttachment({ rect, name: 'leaf', bytes: leaf.Save() });
  const childAnnots = child.resolve(child.Pages[0].Dict.get('Annots')) as PdfObject[];
  childAnnots.unshift(null);
  source.Pages[0].AddFileAttachment({ rect, name: 'child', bytes: child.Save() });
  for (const page of [1, 'clips']) {
    source.Pages[0].AddLink({ rect, action: { type: 'gotoEmbedded', dest: { page: 2 },
      target: [{ kind: 'annotation', page, annotation: 2 }, { kind: 'annotation', page: 1, annotation: 2 }] } });
  }
  source.SetOutlines([{ Title: 'Missing slot', Action: { type: 'gotoEmbedded', dest: { page: 1 },
    target: [{ kind: 'annotation', page: 1, annotation: 1 }] } }]);
  const sourceAnnots = source.resolve(source.Pages[0].Dict.get('Annots')) as PdfObject[];
  sourceAnnots.unshift(null);
  const merged = reopen(Document.Merge(first, reopen(source)));
  const links = merged.Pages[1].Annotations.slice(1);
  expect(links).toHaveLength(2);
  for (const [i, link] of links.entries()) {
    const action = embedded(merged, link.Dict.get('A'));
    expect(action.target).toEqual([
      { kind: 'annotation', page: [2, 'clips_2'][i], annotation: 1 },
      { kind: 'annotation', page: 1, annotation: 2 },
    ]);
    const result = merged.ResolveEmbeddedDestination(action);
    expect(result.status === 'resolved' && result.document.Pages.length).toBe(2);
  }
  const missing = merged.GetOutlines()[0].Action;
  if (missing?.type !== 'gotoEmbedded') throw new Error('missing bookmark action');
  expect(merged.ResolveEmbeddedDestination(missing)).toMatchObject({ status: 'unresolved', step: 0 });
});
