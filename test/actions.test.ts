import { describe, it, expect } from 'vitest';
import { Document } from '../src/document.js';
import { buildBlankPage } from './helpers/build-blank-page.js';
import { isDict, name, PdfDict, PdfObject } from '../src/types.js';
import { encodeAction, parseAction, parseStandaloneAction, type PdfAction } from '../src/actions.js';
import { buildClassicPdf } from './helpers/build-pdf.js';
import { enc } from '../src/serialize.js';
import { encodePdfText } from '../src/metadata.js';
import { LinkAnnotation } from '../src/annotation.js';

const blank = () => Document.Open(buildBlankPage());
const nameOf = (o: unknown) => (o as { name: string }).name;
const str = (o: unknown) => new TextDecoder('latin1').decode((o as { bytes: Uint8Array }).bytes);
/** Wrap an action dict in a throwaway annotation, which is what parseAction reads. */
const annotWith = (a: PdfDict): PdfDict => new Map<string, PdfObject>([['A', a]]);

describe('interactive link and field actions', () => {
  const rect: [number, number, number, number] = [10, 10, 100, 30];

  it('reopens ordered state operands including duplicate layer names and an explicit radio-group policy', () => {
    const doc = blank();
    const a = doc.OptionalContent.AddLayer('Artwork'), b = doc.OptionalContent.AddLayer('Artwork');
    doc.Pages[0].AddLink({ rect, action: { type: 'setOCGState', preserveRB: false, state: [
      { operation: 'off', layers: [b, a] }, { operation: 'toggle', layers: [b] }, { operation: 'on', layers: [a] },
    ] } });
    const reopened = Document.Open(doc.Save());
    const [first, second] = reopened.OptionalContent.Layers;
    const link = reopened.Pages[0].Annotations[0] as LinkAnnotation;
    const raw = reopened.resolve(link.Dict.get('A')) as PdfDict;
    expect(raw.get('S')).toEqual(name('SetOCGState'));
    expect(raw.get('State')).toEqual([name('OFF'), second.Ref, first.Ref, name('Toggle'), second.Ref, name('ON'), first.Ref]);
    expect(raw.get('PreserveRB')).toBe(false);
    const action = link.Action;
    if (action?.type !== 'setOCGState') throw Error('expected a layer action');
    expect(action.preserveRB).toBe(false);
    expect(action.state.map(s => [s.operation, s.layers.map(l => l.Ref)])).toEqual([
      ['off', [second.Ref, first.Ref]], ['toggle', [second.Ref]], ['on', [first.Ref]],
    ]);
    raw.delete('PreserveRB');
    expect(link.Action).toHaveProperty('preserveRB', true);
    raw.set('State', [name('OFF'), second.Ref, name('Toggle')]);
    expect(link.Action).toBeUndefined();
  });

  it('reopens a mixed show action, a scalar hide target and a named field trigger', () => {
    const doc = blank();
    const target = doc.Pages[0].AddLink({ rect, action: { type: 'named', name: 'NextPage' } });
    const field = doc.Form.AddTextField({ name: 'Résumé', page: 1, rect });
    field.SetActions({ validate: { type: 'hide', targets: ['Résumé', target], hide: false },
      format: { type: 'named', name: 'Vendor Command' }, calculate: { type: 'hide', targets: ['Résumé'] } });
    const saved = Document.Open(doc.Save());
    const link = saved.Pages[0].Annotations[0] as LinkAnnotation;
    expect(link.Action).toEqual({ type: 'named', name: 'NextPage' });
    const imported = saved.Form.Get('Résumé')!;
    const aa = saved.resolve(imported.Dict.get('AA')) as PdfDict;
    expect(aa.get('F')).toEqual(new Map<string, PdfObject>([['S', name('Named')], ['N', name('Vendor Command')]]));
    const show = aa.get('V') as PdfDict;
    expect(show.get('S')).toEqual(name('Hide'));
    expect(show.get('H')).toBe(false);
    const targets = show.get('T') as PdfObject[];
    expect(saved.resolve(targets[1])).toBe(link.Dict);
    const action = imported.Actions.validate;
    if (action?.type !== 'hide') throw Error('expected a hide action');
    expect(action.hide).toBe(false);
    expect(action.targets[0]).toBe('Résumé');
    expect((action.targets[1] as LinkAnnotation).Dict).toBe(link.Dict);
    expect(imported.Actions.format).toEqual({ type: 'named', name: 'Vendor Command' });
    expect((aa.get('C') as PdfDict).get('T')).toHaveProperty('kind', 'string');
    expect(imported.Actions.calculate).toEqual({ type: 'hide', targets: ['Résumé'], hide: true });
    targets.push(42);
    expect(imported.Actions.validate).toBeUndefined();
  });

  it('rejects foreign operands before creating a link or changing any field trigger', () => {
    const doc = blank(), other = blank();
    doc.OptionalContent.AddLayer('Same');
    const foreign = other.OptionalContent.AddLayer('Same');
    const otherLink = other.Pages[0].AddLink({ rect, action: { type: 'uri', uri: 'u' } });
    const field = doc.Form.AddTextField({ name: 'f', page: 1, rect });
    const before = doc.Save();
    expect(() => doc.Pages[0].AddLink({ rect, action: { type: 'setOCGState', state: [
      { operation: 'on', layers: [foreign] },
    ] } })).toThrow(/layer/i);
    expect(() => field.SetActions({ format: { type: 'named', name: 'Print' },
      validate: { type: 'hide', targets: [otherLink] } })).toThrow(/annotation/i);
    expect(doc.Save()).toEqual(before);
  });

  it('preserves unknown action dictionaries and their successors on unrelated edits', () => {
    const doc = blank();
    const unknown = new Map<string, PdfObject>([['S', name('Vendor')], ['Private', 7],
      ['Next', new Map([['S', name('VendorNext')]])]]);
    const raw = doc.allocObject(unknown);
    const link = doc.Pages[0].AddLink({ rect, action: { type: 'uri', uri: 'u' } });
    link.Dict.set('A', raw);
    const field = doc.Form.AddTextField({ name: 'f', page: 1, rect });
    field.Dict.set('AA', new Map([['V', raw]]));
    field.SetActions({ format: { type: 'named', name: 'FirstPage' } });
    link.Highlight = 'push';
    const saved = Document.Open(doc.Save());
    const savedLink = saved.Pages[0].Annotations[0] as LinkAnnotation;
    expect(savedLink.Action).toBeUndefined();
    const aa = saved.resolve(saved.Form.Get('f')!.Dict.get('AA')) as PdfDict;
    expect(aa.get('V')).toEqual(savedLink.Dict.get('A'));
    expect(saved.resolve(aa.get('V'))).toEqual(unknown);
  });

  it('preserves an unknown trigger when editing another field sharing its /AA', () => {
    const doc = blank();
    const aa = doc.allocObject(new Map([['F', new Map([['S', name('VendorFormat')]])]]));
    for (const fieldName of ['one', 'two'])
      doc.Form.AddTextField({ name: fieldName, page: 1, rect }).Dict.set('AA', aa);
    const opened = Document.Open(doc.Save());
    opened.Form.Get('one')!.SetActions({ format: { type: 'named', name: 'Print' } });
    const saved = Document.Open(opened.Save());
    const untouched = saved.resolve(saved.Form.Get('two')!.Dict.get('AA')) as PdfDict;
    expect(untouched.get('F')).toEqual(new Map([['S', name('VendorFormat')]]));
    expect(saved.Form.Get('one')!.Actions.format).toEqual({ type: 'named', name: 'Print' });
  });

  it('retains the remaining operands and action chains when targets are removed', () => {
    const doc = blank(), page = doc.Pages[0];
    const a = doc.OptionalContent.AddLayer('A'), b = doc.OptionalContent.AddLayer('B');
    const layerControl = page.AddLink({ rect, action: { type: 'setOCGState', state: [
      { operation: 'off', layers: [a] }, { operation: 'on', layers: [a, b] },
    ] } });
    const note = page.AddSquare({ rect });
    const show = page.AddLink({ rect, action: { type: 'hide', targets: [note, 'customer'], hide: false } });
    const raw = doc.resolve(show.Dict.get('A')) as PdfDict;
    raw.set('Next', new Map([['S', name('PrivateCommand')]]));
    doc.OptionalContent.RemoveLayer(a);
    page.RemoveAnnotation(note);
    const saved = Document.Open(doc.Save());
    const [control, visibility] = saved.Pages[0].Annotations as LinkAnnotation[];
    expect(layerControl.Action?.type).toBe('setOCGState');
    expect((saved.resolve(control.Dict.get('A')) as PdfDict).get('State'))
      .toEqual([name('ON'), saved.OptionalContent.Layers[0].Ref]);
    expect(visibility.Action).toEqual({ type: 'hide', targets: ['customer'], hide: false });
    expect((saved.resolve(visibility.Dict.get('A')) as PdfDict).get('Next')).toEqual(new Map([['S', name('PrivateCommand')]]));
  });

  it('does not expose a font dictionary as a hide target', () => {
    const doc = blank();
    const font = doc.allocObject(new Map([['Type', name('Font')], ['Subtype', name('Type1')]]));
    const raw = new Map<string, PdfObject>([['S', name('Hide')], ['T', font]]);
    expect(parseStandaloneAction(doc, raw)).toBeUndefined();
  });

  it('raises a PDF 1.4 document to 1.5 when adding a layer control', () => {
    const bytes = buildBlankPage();
    bytes[7] = 0x34;
    const doc = Document.Open(bytes), layer = doc.OptionalContent.AddLayer('Details');
    doc.Pages[0].AddLink({ rect, action: { type: 'setOCGState', state: [{ operation: 'on', layers: [layer] }] } });
    expect(Document.Open(doc.Save()).Version).toBe('1.5');
  });
});

describe('encodeAction', () => {
  it('encodes a URI action', () => {
    const d = encodeAction(blank(), { type: 'uri', uri: 'https://example.com' });
    expect(nameOf(d.get('S'))).toBe('URI');
    expect(str(d.get('URI'))).toBe('https://example.com');
  });

  it('encodes a GoTo action with a destination array', () => {
    const doc = blank();
    const d = encodeAction(doc, { type: 'goto', page: 1 });
    expect(nameOf(d.get('S'))).toBe('GoTo');
    expect(Array.isArray(d.get('D'))).toBe(true);
  });

  it('encodes SubmitForm with a URL filespec and no flags by default', () => {
    const d = encodeAction(blank(), { type: 'submit', url: 'https://example.com/post' });
    expect(nameOf(d.get('S'))).toBe('SubmitForm');
    const fs = d.get('F') as PdfDict;
    expect(isDict(fs)).toBe(true);
    expect(nameOf(fs.get('FS'))).toBe('URL');
    expect(str(fs.get('F'))).toBe('https://example.com/post');
    expect(d.has('Flags')).toBe(false);
    expect(d.has('Fields')).toBe(false);
  });

  it('maps each submit format to its specification flag bit', () => {
    const doc = blank();
    const flagsFor = (format: 'fdf' | 'html' | 'xfdf' | 'pdf') =>
      encodeAction(doc, { type: 'submit', url: 'u', format }).get('Flags');
    expect(flagsFor('fdf')).toBeUndefined();   // no bit set
    expect(flagsFor('html')).toBe(4);          // bit 3, ExportFormat
    expect(flagsFor('xfdf')).toBe(32);         // bit 6, XFDF
    expect(flagsFor('pdf')).toBe(256);         // bit 9, SubmitPDF
  });

  it('sets IncludeExclude and writes the field-name list', () => {
    const d = encodeAction(blank(), {
      type: 'submit', url: 'u', fields: ['a', 'b'], exclude: true,
    });
    expect(d.get('Flags')).toBe(1);            // bit 1
    expect((d.get('Fields') as unknown[]).map(str)).toEqual(['a', 'b']);
  });

  it('encodes ResetForm', () => {
    const bare = encodeAction(blank(), { type: 'reset' });
    expect(nameOf(bare.get('S'))).toBe('ResetForm');
    expect(bare.has('Flags')).toBe(false);
    const scoped = encodeAction(blank(), { type: 'reset', fields: ['a'], exclude: true });
    expect(scoped.get('Flags')).toBe(1);
    expect((scoped.get('Fields') as unknown[]).map(str)).toEqual(['a']);
  });

  it('encodes JavaScript', () => {
    const d = encodeAction(blank(), { type: 'javascript', script: 'app.alert(1)' });
    expect(nameOf(d.get('S'))).toBe('JavaScript');
    expect(str(d.get('JS'))).toBe('app.alert(1)');
  });

  it('rejects malformed actions', () => {
    const doc = blank();
    expect(() => encodeAction(doc, { type: 'uri', uri: '' })).toThrow(TypeError);
    expect(() => encodeAction(doc, { type: 'submit', url: '' })).toThrow(TypeError);
    expect(() => encodeAction(doc, { type: 'javascript', script: '' })).toThrow(TypeError);
    expect(() => encodeAction(doc, { type: 'goto', page: 9 })).toThrow(RangeError);
    expect(() => encodeAction(doc, { type: 'goto', page: 0 })).toThrow(RangeError);
    expect(() => encodeAction(doc, {
      type: 'submit', url: 'u', fields: [1] as never,
    })).toThrow(TypeError);
    expect(() => encodeAction(doc, { type: 'nope' } as never)).toThrow(TypeError);
  });
});

describe('parseAction', () => {
  const roundTrip = (doc: Document, a: PdfAction) =>
    parseAction(doc, annotWith(encodeAction(doc, a)));

  it('round-trips every action type', () => {
    const doc = blank();
    expect(roundTrip(doc, { type: 'uri', uri: 'https://x' }))
      .toEqual({ type: 'uri', uri: 'https://x' });
    expect(roundTrip(doc, { type: 'javascript', script: 's' }))
      .toEqual({ type: 'javascript', script: 's' });
    expect(roundTrip(doc, { type: 'reset' })).toEqual({ type: 'reset' });
    expect(roundTrip(doc, { type: 'reset', fields: ['a'], exclude: true }))
      .toEqual({ type: 'reset', fields: ['a'], exclude: true });
    expect(roundTrip(doc, { type: 'submit', url: 'u', format: 'xfdf' }))
      .toEqual({ type: 'submit', url: 'u', format: 'xfdf' });
    expect(roundTrip(doc, { type: 'submit', url: 'u', fields: ['a'], exclude: true }))
      .toEqual({ type: 'submit', url: 'u', fields: ['a'], exclude: true, format: 'fdf' });
  });

  it('reports fdf when no format bit is set', () => {
    const doc = blank();
    expect(roundTrip(doc, { type: 'submit', url: 'u' }))
      .toEqual({ type: 'submit', url: 'u', format: 'fdf' });
  });

  it('accepts a bare string /F, which some producers write', () => {
    const doc = blank();
    const a: PdfDict = new Map<string, PdfObject>([
      ['S', { kind: 'name', name: 'SubmitForm' } as PdfObject],
      ['F', { kind: 'string', bytes: new TextEncoder().encode('https://bare') }],
    ]);
    expect(parseAction(doc, annotWith(a))).toEqual({
      type: 'submit', url: 'https://bare', format: 'fdf',
    });
  });

  it('returns undefined with no /A, a non-dict /A, or an unmodelled /S', () => {
    const doc = blank();
    expect(parseAction(doc, new Map())).toBeUndefined();
    const named: PdfDict = new Map<string, PdfObject>([
      ['S', { kind: 'name', name: 'Named' } as PdfObject],
    ]);
    expect(parseAction(doc, annotWith(named))).toBeUndefined();
  });
});

describe('LinkAnnotation over the shared action model', () => {
  it('still round-trips a URI link', () => {
    const doc = Document.Open(buildClassicPdf(1));
    const link = doc.Pages[0].AddLink({
      rect: [10, 10, 100, 30], action: { type: 'uri', uri: 'https://example.com' },
    });
    expect(link.Action).toEqual({ type: 'uri', uri: 'https://example.com' });
  });

  it('still round-trips a GoTo link', () => {
    const doc = Document.Open(buildClassicPdf(2));
    const link = doc.Pages[0].AddLink({
      rect: [10, 10, 100, 30], action: { type: 'goto', page: 2 },
    });
    expect(link.Action?.type).toBe('goto');
    expect((link.Action as { page: number }).page).toBe(2);
  });

  it('now parses a submit action that previously read back as undefined', () => {
    const doc = Document.Open(buildClassicPdf(1));
    const link = doc.Pages[0].AddLink({
      rect: [10, 10, 100, 30],
      action: { type: 'submit', url: 'https://example.com/post', format: 'html' },
    });
    expect(link.Action).toEqual({
      type: 'submit', url: 'https://example.com/post', format: 'html',
    });
  });

  it('keeps rejecting a malformed link action', () => {
    const doc = Document.Open(buildClassicPdf(1));
    expect(() => doc.Pages[0].AddLink({
      rect: [10, 10, 100, 30], action: { type: 'goto', page: 99 },
    })).toThrow(RangeError);
    expect(() => doc.Pages[0].AddLink({
      rect: [10, 10, 100, 30], action: { type: 'bogus' } as never,
    })).toThrow(TypeError);
  });
});

describe('JavaScript action /JS as a stream', () => {
  it('reads a stream /JS, not just a string', () => {
    // 32000-1 table 217: /JS is a text string OR a text stream, and a large
    // script is commonly the stream form. Before this, isString was the only
    // branch, so the WHOLE action read back as undefined — not merely its
    // script.
    const doc = Document.New();
    const js = doc.allocObject({
      kind: 'stream', dict: new Map(), raw: enc('app.alert("hi");'),
    });
    const action = new Map<string, PdfObject>([['S', name('JavaScript')], ['JS', js]]);
    expect(parseStandaloneAction(doc, action))
      .toEqual({ type: 'javascript', script: 'app.alert("hi");' });
  });

  it('still reads a string /JS', () => {
    const doc = Document.New();
    const action = new Map<string, PdfObject>([
      ['S', name('JavaScript')],
      ['JS', { kind: 'string', bytes: encodePdfText('x = 1;') }],
    ]);
    expect(parseStandaloneAction(doc, action))
      .toEqual({ type: 'javascript', script: 'x = 1;' });
  });

  it('returns undefined for a /JS that is neither', () => {
    const doc = Document.New();
    const action = new Map<string, PdfObject>([['S', name('JavaScript')], ['JS', 42]]);
    expect(parseStandaloneAction(doc, action)).toBeUndefined();
  });
});
