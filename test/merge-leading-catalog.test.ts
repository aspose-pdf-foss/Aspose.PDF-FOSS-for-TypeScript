import { expect, it } from 'vitest';
import { FileAttachmentAnnotation } from '../src/annotation.js';
import { Document } from '../src/document.js';
import { isDict, isStream, isString, name, type PdfObject } from '../src/types.js';
import { buildClassicPdf } from './helpers/build-pdf.js';

const reopen = (doc: Document) => Document.Open(doc.Save());

it('retains the first catalog packet, language, initial view and viewer preferences across a full save', () => {
  const first = Document.Open(buildClassicPdf(2));
  const later = Document.Open(buildClassicPdf(1));
  const packet = Buffer.from('\uFEFF<x:xmpmeta xmlns:x="adobe:ns:meta/">Résumé</x:xmpmeta>   \n');
  first.SetXmpRaw(packet);
  first.Lang = 'fr-CA';
  first.PageMode = 'UseAttachments';
  first.PageLayout = 'TwoColumnLeft';
  first.SetViewerPreferences({ displayDocTitle: true, hideToolbar: false, numCopies: 3 });
  const prefs = first.resolve(first.catalog().get('ViewerPreferences'));
  if (!isDict(prefs)) throw new Error('missing viewer preferences');
  prefs.set('Private', first.allocObject({ kind: 'string', bytes: Uint8Array.of(65) }));
  first.SetOpenDestination({ page: 2, view: { type: 'XYZ', left: 10, top: 20, zoom: null } });
  later.SetXmpRaw(Buffer.from('<later/>'));
  later.Lang = 'en';
  later.PageMode = 'FullScreen';
  later.PageLayout = 'SinglePage';
  later.SetViewerPreferences({ numCopies: 9, centerWindow: true });
  later.SetOpenAction({ type: 'named', name: 'LastPage' });
  const inputs = [reopen(first), reopen(later)];
  const before = inputs.map(doc => doc.Save());
  const merged = Document.Merge(...inputs);
  const out = reopen(merged);
  expect(out.GetXmpRaw()).toEqual(Uint8Array.from(packet));
  expect(out.Lang).toBe('fr-CA');
  expect(out.PageMode).toBe('UseAttachments');
  expect(out.PageLayout).toBe('TwoColumnLeft');
  expect(out.GetViewerPreferences()).toEqual({ displayDocTitle: true, hideToolbar: false, numCopies: 3 });
  expect(out.GetOpenAction()).toEqual({ kind: 'dest', dest: { page: 2, view: { type: 'XYZ', left: 10, top: 20, zoom: null } } });
  const copy = merged.resolve(merged.catalog().get('ViewerPreferences'));
  const ext = isDict(copy) && merged.resolve(copy.get('Private'));
  if (!ext || !isString(ext)) throw new Error('missing private preference');
  ext.bytes[0] = 66;
  const md = merged.resolve(merged.catalog().get('Metadata'));
  if (!isStream(md)) throw new Error('missing metadata stream');
  md.raw.fill(0);
  expect(inputs.map(doc => doc.Save())).toEqual(before);
});

it('uses the first input even when it has zero pages, and leaves absent properties absent', () => {
  const empty = Document.Open(buildClassicPdf(0));
  empty.Lang = 'nl';
  empty.SetOpenAction({ type: 'named', name: 'FirstPage' });
  const later = Document.Open(buildClassicPdf(1));
  later.SetXmpRaw(Buffer.from('<later/>'));
  later.Lang = 'it';
  later.PageMode = 'FullScreen';
  later.SetViewerPreferences({ centerWindow: true });
  later.SetOpenDestination({ page: 1 });
  const merged = reopen(Document.Merge(empty, later));
  expect(merged.Lang).toBe('nl');
  expect(merged.GetOpenAction()).toEqual({ kind: 'action', action: { type: 'named', name: 'FirstPage' } });
  for (const key of ['Metadata', 'ViewerPreferences', 'PageLayout', 'PageMode']) expect(merged.catalog().has(key)).toBe(false);
  expect(reopen(Document.Merge(Document.Open(buildClassicPdf(0)), later)).catalog().has('OpenAction')).toBe(false);
});

it('preserves a named opening GoTo and its supported successors without activating an unsupported action', () => {
  const source = Document.Open(buildClassicPdf(2));
  source.SetNamedDestination('start', { page: 2, view: { type: 'FitH', top: 60 } });
  const named = new Map<string, PdfObject>([['S', name('Named')], ['N', name('NextPage')]]);
  const unknown = new Map([['S', name('UnknownAction')]]);
  source.catalog().set('OpenAction', new Map<string, PdfObject>([
    ['S', name('GoTo')], ['D', { kind: 'string', bytes: Buffer.from('start') }], ['Next', [unknown, source.allocObject(named)]],
  ]));
  const out = reopen(Document.Merge(source));
  expect(out.GetOpenAction()).toEqual({ kind: 'action', action: { type: 'goto', page: 2, view: { type: 'FitH', top: 60 } } });
  const action = out.resolve(out.catalog().get('OpenAction'));
  if (!isDict(action)) throw new Error('missing open action');
  expect(isString(out.resolve(action.get('D')))).toBe(true);
  const next = out.resolve(action.get('Next'));
  expect(Array.isArray(next) && next.map(v => out.resolve(v))).toEqual([named]);
  source.catalog().set('OpenAction', unknown);
  expect(reopen(Document.Merge(source)).catalog().has('OpenAction')).toBe(false);
});

it('gives opening-action operands their own bytes, including indirect streams shared with a bookmark', () => {
  const src = Document.Open(buildClassicPdf(1));
  src.SetOpenAction({ type: 'uri', uri: 'https://example.test/' });
  const action = src.resolve(src.catalog().get('OpenAction'));
  if (!isDict(action)) throw new Error('missing open action');
  const script = src.allocObject({ kind: 'stream', dict: new Map(), raw: Buffer.from('void 0') });
  const next = src.allocObject(new Map<string, PdfObject>([['S', name('JavaScript')], ['JS', script]]));
  action.set('Next', next);
  src.SetOutlines([{ Title: 'Action' }]);
  const outlines = src.resolve(src.catalog().get('Outlines'));
  const item = isDict(outlines) && src.resolve(outlines.get('First'));
  if (!isDict(item)) throw new Error('missing bookmark');
  item.set('A', next);
  const input = reopen(src), before = input.Save();
  const merged = Document.Merge(input);
  const opening = merged.resolve(merged.catalog().get('OpenAction'));
  if (!isDict(opening)) throw new Error('missing opening action');
  const uri = merged.resolve(opening.get('URI')), successor = merged.resolve(opening.get('Next'));
  const js = isDict(successor) && merged.resolve(successor.get('JS'));
  if (!isString(uri) || !isStream(js)) throw new Error('missing URI or script');
  uri.bytes.fill(0);
  js.raw.fill(0);
  expect(input.Save()).toEqual(before);
});

it('detaches an uncompressed file attached only to a page annotation', () => {
  const source = Document.Open(buildClassicPdf(1));
  source.Pages[0].AddFileAttachment({ rect: [1, 2, 20, 21], name: 'only.bin', bytes: Uint8Array.of(7), compress: false });
  const input = reopen(source), before = input.Save();
  const output = Document.Merge(input);
  const attach = output.Pages[0].Annotations[0];
  if (!(attach instanceof FileAttachmentAnnotation)) throw new Error('missing file attachment');
  attach.GetBytes()[0] = 9;
  expect(input.Save()).toEqual(before);
});
