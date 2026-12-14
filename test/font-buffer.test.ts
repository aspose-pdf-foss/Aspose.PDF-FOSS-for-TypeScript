import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { Document } from '../src/document.js';
import { PageFormat } from '../src/pageformat.js';

const digest = (bytes: Uint8Array) => createHash('sha256').update(bytes).digest('hex');
const fontPath = new URL('../fonts/LiberationSerif-Regular.ttf', import.meta.url);

function saveText(bytes: Uint8Array, text: string): Uint8Array {
  const doc = Document.New(PageFormat.custom(160, 50));
  const font = doc.AddFont(bytes);
  doc.Pages[0].AddText(text, 8, 15, { font, fontSize: 20 });
  return doc.Save();
}

it('preserves the caller’s TrueType Buffer across saves with different glyph sets', () => {
  const bytes = readFileSync(fontPath);
  const original = digest(bytes);
  saveText(bytes, 'Page 1');
  expect(digest(bytes)).toBe(original);
  saveText(bytes, 'Café 29');
  expect(digest(bytes)).toBe(original);
});

it('renders new glyphs in a second document as they appear with a fresh font', () => {
  const bytes = readFileSync(fontPath);
  const fresh = new Uint8Array(bytes);
  saveText(bytes, 'Page 1');
  const text = 'Café 29';
  const actual = Document.Open(saveText(bytes, text)).Pages[0];
  const expected = Document.Open(saveText(fresh, text)).Pages[0].ToPixels().data;
  expect(expected.some(channel => channel < 128)).toBe(true);
  expect(digest(actual.ToPixels().data)).toBe(digest(expected));
  expect(actual.GetText()).toBe(text);
});
