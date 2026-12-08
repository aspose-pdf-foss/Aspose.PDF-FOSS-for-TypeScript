import { expect, it } from 'vitest';
import { Document } from '../src/document.js';
import type { Page } from '../src/page.js';
import { privatizeFormDraws } from '../src/redactformplacements.js';
import { visitContent } from '../src/text.js';
import type { PdfStream } from '../src/types.js';
import { buildRawPdf } from './helpers/build-page-tree-pdf.js';

function stream(content: string, entries = ''): string {
  return `<< ${entries} /Length ${content.length} >>\nstream\n${content}\nendstream`;
}

function nestedForms(): Document {
  const form = '/Type /XObject /Subtype /Form /BBox [0 0 40 20]';
  return Document.Open(buildRawPdf([
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 /MediaBox [0 0 230 30] '
      + '/Resources << /XObject << /Outer 5 0 R /Leaf 6 0 R /Alias 6 0 R >> '
      + '/Font << /F << /Type /Font /Subtype /Type1 /BaseFont /Helvetica >> >> >> >>',
    '<< /Type /Page /Parent 2 0 R /Contents 4 0 R >>',
    stream('/Outer Do 1 0 0 1 50 0 cm /Outer Do 1 0 0 1 50 0 cm /Outer Do '
      + '1 0 0 1 50 0 cm /Leaf Do 1 0 0 1 25 0 cm /Alias Do'),
    stream('/Leaf Do 1 0 0 1 20 0 cm /Leaf Do', form),
    stream('BT /F 10 Tf 2 5 Td (X) Tj ET', form),
  ]));
}

function draws(doc: Document, page: Page): PdfStream[] {
  const forms: PdfStream[] = [];
  visitContent(doc, page, { enterForm(_name, stream) {
    forms.push(stream);
    return () => {};
  } });
  return forms;
}

it('gives each chosen draw a private Form, including nested draws and unique aliases', () => {
  const doc = nestedForms(), original = doc.Pages[0];
  const draft = original.copyForContentEdit();
  const before = draws(doc, original);
  const rendered = original.ToImage({ scale: 1 });
  const ordinals = new Set([2, 3, 4, 9, 10]);
  privatizeFormDraws(doc, draft, ordinals);
  const after = draws(doc, draft);
  expect(after).toHaveLength(11);
  for (const ordinal of ordinals) {
    expect(after[ordinal]).not.toBe(before[ordinal]);
    expect(after.filter(form => form === after[ordinal])).toHaveLength(1);
    if (ordinal !== 3) expect(after[ordinal].raw).toEqual(before[ordinal].raw);
  }
  // The caller of draw 2 needs a private binding. The third caller and its
  // inherited /Leaf are untouched even though draw 9 used that same page name.
  expect(after[0]).not.toBe(before[0]);
  for (const ordinal of [1, 5, 6, 7, 8]) expect(after[ordinal]).toBe(before[ordinal]);
  draws(doc, original).forEach((form, i) => expect(form).toBe(before[i]));
  expect(draft.GetText()).toBe(original.GetText());
  expect(draft.ToImage({ scale: 1 })).toEqual(rendered);
});
