import { expect, it } from 'vitest';
import { Document } from '../src/document.js';
import { buildOtFontFor } from './helpers/build-sfnt.js';

it('extracts a line containing native Latin and a reordered caller-shaped cluster once', () => {
  const doc = Document.New();
  const { page } = doc.AddPage();
  const bytes = buildOtFontFor({ cmap: [[65, 1], [0x915, 2], [0x93f, 3]] });
  const font = doc.AddFont(bytes, { shaper: ({ script }) => script === 'deva'
    ? [3, 2].map(gid => ({ gid, cluster: 0, xAdvance: 200, xOffset: 0, yOffset: 0 }))
    : undefined });
  const text = 'Aकि';
  page.AddText(text, 20, 300, { font });
  page.AddTextBlock(text, [20, 200, 250, 30], { font });
  page.AddTextBlock([{ text, font, rise: 2 }], [20, 100, 250, 30]);
  expect(new TextDecoder().decode(page.Contents).match(/\/ActualText\b/g)).toHaveLength(3);
  const reopened = Document.Open(doc.Save()).Pages[0];
  expect(reopened.GetText({ actualText: true }).trim().split(/\s+/)).toEqual([text, text, text]);
});
