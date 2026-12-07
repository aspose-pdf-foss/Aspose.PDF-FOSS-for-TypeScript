import { expect, it } from 'vitest';
import { Document } from '../src/document.js';
import { visitContent } from '../src/text.js';
import { isDict, isStream, name, type PdfDict, type PdfObject } from '../src/types.js';
import { buildSharedXObjectPages } from './helpers/build-edit-pdf.js';
import { decodePng } from './helpers/decode-png.js';

function repeatedForm() {
  const doc = Document.Open(buildSharedXObjectPages());
  const page = doc.Pages[0];
  const resources = doc.resolve(page.Resources!.get('XObject'));
  if (!isDict(resources)) throw new Error('missing XObjects');
  const original = doc.resolve(resources.get('Fm0'));
  if (!isStream(original)) throw new Error('missing Form');
  const form = {
    ...original, dict: new Map(original.dict),
    raw: Buffer.from('/Span << /ActualText (accessible word) >> BDC BT /F1 12 Tf (abc) Tj ET EMC'),
  };
  resources.set('Fm0', doc.allocObject(form));
  page.Dict.set('Contents', doc.allocObject({ kind: 'stream', dict: new Map(),
    raw: Buffer.from('q 1 0 0 1 50 50 cm /Fm0 Do Q q 1 0 0 1 150 50 cm /Fm0 Do Q') }));
  return { doc, page, form };
}

it('preserves the glyphs and replacement text of the untouched draw of the same Form', () => {
  const { doc, page } = repeatedForm();
  const before = decodePng(page.ToImage({ scale: 1 }));
  page.Redact([[49, 49, 55, 62]]);
  const saved = Document.Open(doc.Save());
  const glyphs = ['', ''];
  const hasRestatement: boolean[] = [];
  visitContent(saved, saved.Pages[0], {
    glyph(g) { glyphs[g.quad[0] < 100 ? 0 : 1] += g.text; },
    openProperties(_addr, properties) {
      hasRestatement.push(properties.has('ActualText'));
      return () => {};
    },
  });
  expect(glyphs).toEqual(['bc', 'abc']);
  expect(hasRestatement).toEqual([false, true]);
  const after = decodePng(saved.Pages[0].ToImage({ scale: 1 }));
  expect(after.at(51, 245)).toEqual([0, 0, 0, 255]);
  for (let y = 235; y < 254; y++)
    for (let x = 145; x < 175; x++) expect(after.at(x, y)).toEqual(before.at(x, y));
});

it('refuses to split a repeated Form with a shared structure parent', () => {
  const { page, form } = repeatedForm();
  form.dict.set('StructParents', 3);
  expect(() => page.Redact([[49, 49, 55, 62]])).toThrow(/structur/i);
});

it.each([true, false])('isolates nested draws in a unique structured caller with its own resources = %s', local => {
  const { doc, page } = repeatedForm();
  const outer: PdfDict = new Map<string, PdfObject>([
    ['Type', name('XObject')], ['Subtype', name('Form')], ['BBox', [0, 0, 300, 300]],
    ['StructParents', 3],
  ]);
  if (local) outer.set('Resources', page.Resources!);
  const wrapper = doc.allocObject({ kind: 'stream', dict: outer, raw: page.Contents });
  const bindings = doc.resolve(page.Resources!.get('XObject'));
  if (!isDict(bindings)) throw new Error('missing XObjects');
  const objects: PdfDict = new Map(local ? [] : bindings);
  objects.set('Outer', wrapper);
  page.Dict.set('Resources', new Map([['XObject', objects]]));
  page.Dict.set('Contents', doc.allocObject({ kind: 'stream', dict: new Map(), raw: Buffer.from('/Outer Do') }));
  page.Redact([[49, 49, 55, 62]]);
  const saved = Document.Open(doc.Save());
  const glyphs = ['', ''];
  visitContent(saved, saved.Pages[0], { glyph(g) { glyphs[g.quad[0] < 100 ? 0 : 1] += g.text; } });
  expect(glyphs).toEqual(['bc', 'abc']);
});
