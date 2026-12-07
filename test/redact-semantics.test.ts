import { expect, it } from 'vitest';
import { Document } from '../src/document.js';
import { parseContentStream } from '../src/content.js';
import { inflateStream } from '../src/flate.js';
import { isArray, isDict, isName, isStream, isString, type PdfObject } from '../src/types.js';
import { buildRedactionSemanticsPage, buildSharedXObjectPages, buildTextAndImagePage } from './helpers/build-edit-pdf.js';
import { decodePng } from './helpers/decode-png.js';
import { ResourceLimitError } from '../src/errors.js';
import { LoadLimits } from '../src/loadlimits.js';

/** Inspect decoded string operands as well as dictionaries and indirect string
 * objects. These fixture streams contain only page-content operators. */
function savedStrings(doc: Document): string[] {
  const found: string[] = [];
  function inspect(value: PdfObject): void {
    if (isString(value)) found.push(Buffer.from(value.bytes).toString('latin1'));
    else if (isArray(value)) value.forEach(inspect);
    else if (isDict(value)) value.forEach(inspect);
    else if (isStream(value)) {
      inspect(value.dict);
      for (const op of parseContentStream(inflateStream(value))) op.operands.forEach(inspect);
    }
  }
  for (const [, value] of doc.objectEntries()) inspect(value);
  return found;
}

it('removes nested restatements and structure ancestors after partial glyph redaction', () => {
  const doc = Document.Open(buildRedactionSemanticsPage());
  expect(savedStrings(doc)).toContain('private-inline');
  doc.Pages[0].Redact([[49, 99, 55, 113]]); // only the first glyph
  const saved = Document.Open(doc.Save());
  const page = saved.Pages[0];
  const png = decodePng(page.ToImage({ scale: 1 }));
  expect(png.at(51, 194)).toEqual([0, 0, 0, 255]);
  expect(png.at(48, 194)).toEqual([255, 255, 255, 255]);
  expect(page.GetText()).toContain('bc');
  const strings = savedStrings(saved);
  expect(strings.filter(value => value.startsWith('private-'))).toEqual([]);
  expect(strings).toContain('public-owner');
  expect(saved.ToMarkdown()).not.toContain('private-');
  expect(saved.ToMarkdown()).toContain('public-owner');
  expect(saved.GetStructTree()!.ElementFor(4, 0)!.Type).toBe('P');
});

it('isolates a named property list for affected BDC uses and preserves its other attributes', () => {
  const doc = Document.Open(buildRedactionSemanticsPage());
  doc.Pages[0].Redact([[49, 99, 85, 114]]);
  const saved = Document.Open(doc.Save());
  const page = saved.Pages[0];
  const props = saved.resolve(page.Resources!.get('Properties'));
  const lists = parseContentStream(page.Contents).filter(op => op.operator === 'BDC').map(op => {
    const p = op.operands[1];
    const dict = isName(p) && isDict(props) ? saved.resolve(props.get(p.name)) : p;
    if (!isDict(dict)) throw new Error('missing BDC property list');
    return dict;
  });
  expect(lists.map(d => d.has('Alt'))).toEqual([false, false, false, false, true]);
  expect(lists[2].get('Lang')).toEqual(lists[4].get('Lang'));
  expect(lists[2].has('Lang')).toBe(true);
});

it('removes private property lists from inherited page-tree resources after a full save', () => {
  const doc = Document.Open(buildRedactionSemanticsPage());
  const page = doc.Pages[0];
  const parent = doc.resolve(page.Dict.get('Parent'));
  if (!isDict(parent)) throw new Error('missing page tree');
  parent.set('Resources', page.Dict.get('Resources')!);
  page.Dict.delete('Resources');
  page.Redact([[49, 99, 85, 114]]);
  const strings = savedStrings(Document.Open(doc.Save()));
  expect(strings).not.toContain('private-named');
  expect(strings).toContain('shared-alt');
});

function sharedResourcesPage(siblingContent: string): Document {
  const doc = Document.Open(buildRedactionSemanticsPage());
  const first = doc.Pages[0];
  const second = doc.AddPage().page;
  const resources = doc.allocObject(first.Resources!);
  first.Dict.set('Resources', resources);
  second.Dict.set('Resources', resources);
  second.Dict.set('Contents', doc.allocObject({ kind: 'stream', dict: new Map(), raw: Buffer.from(siblingContent) }));
  return doc;
}

it('drops orphaned shared bindings and preserves a sibling marked-content point', () => {
  const doc = sharedResourcesPage('/Span /Shared DP');
  doc.Pages[0].Redact([[49, 99, 85, 114]]);
  const saved = Document.Open(doc.Save());
  expect(savedStrings(saved)).not.toContain('private-named');
  const props = saved.resolve(saved.Pages[1].Resources!.get('Properties'));
  expect(isDict(props) && props.has('Shared')).toBe(true);
});

it('preserves the original content and tags if a sibling resource scan exceeds its limit', () => {
  const doc = Document.Open(sharedResourcesPage('q Q '.repeat(400)).Save(), {
    limits: LoadLimits.defaults.with({ maxContentTokens: 200 }),
  });
  const page = doc.Pages[0];
  const before = page.Contents;
  expect(() => page.Redact([[49, 99, 85, 114]])).toThrow(ResourceLimitError);
  expect(page.Contents).toEqual(before);
  expect(doc.GetStructTree()!.ElementFor(4, 0)!.ActualText).toBe('private-owner');
});

it('can redact one page without decoding an unrelated page with private resources', () => {
  const source = sharedResourcesPage('q Q '.repeat(400));
  source.Pages[1].Dict.set('Resources', new Map());
  const doc = Document.Open(source.Save(), { limits: LoadLimits.defaults.with({ maxContentTokens: 200 }) });
  doc.Pages[0].Redact([[49, 99, 85, 114]]);
  expect(savedStrings(Document.Open(doc.Save()))).not.toContain('private-named');
});

it.each([5, 15])('scrubs marks around an image edited across %i points', width => {
  const doc = Document.Open(buildTextAndImagePage(
    '/Figure << /Alt (private-image) >> BDC q 10 0 0 10 50 50 cm /Im0 Do Q EMC',
  ));
  doc.Pages[0].AddRedact({ rect: [49, 49, 49 + width, 65] });
  doc.ApplyRedactions();
  const saved = Document.Open(doc.Save());
  expect(Buffer.from(saved.Pages[0].Contents).toString('latin1')).not.toContain('/Alt');
});

it('scrubs marks around and within a shared Form while preserving the other page', () => {
  const doc = Document.Open(buildSharedXObjectPages());
  const page = doc.Pages[0];
  const xobjects = doc.resolve(page.Resources!.get('XObject'));
  if (!isDict(xobjects)) throw new Error('missing XObjects');
  const form = doc.resolve(xobjects.get('Fm0'));
  if (!isStream(form)) throw new Error('missing Form');
  const raw = Buffer.from('/Span << /ActualText (form-restatement) >> BDC BT /F1 12 Tf (shared) Tj ET EMC');
  xobjects.set('Fm0', doc.allocObject({ kind: 'stream', dict: new Map(form.dict), raw }));
  doc.Pages[1].Dict.set('Resources', page.Dict.get('Resources')!);
  page.Dict.set('Contents', doc.allocObject({ kind: 'stream', dict: new Map(),
    raw: Buffer.from('/Span << /E (outer-description) >> BDC q 1 0 0 1 50 50 cm /Fm0 Do Q EMC') }));
  page.Redact([[49, 49, 100, 65]]);
  const saved = Document.Open(doc.Save());
  expect(Buffer.from(saved.Pages[0].Contents).toString('latin1')).not.toContain('/E ');
  const forms = saved.Pages.map(p => {
    const xo = saved.resolve(p.Resources!.get('XObject'));
    const f = isDict(xo) ? saved.resolve(xo.get('Fm0')) : undefined;
    if (!isStream(f)) throw new Error('missing saved Form');
    return Buffer.from(inflateStream(f)).toString('latin1');
  });
  expect(forms[0]).not.toContain('/ActualText');
  expect(forms[1]).toContain('/ActualText');
});
