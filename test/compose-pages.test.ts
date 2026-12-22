import { describe, expect, it } from 'vitest';
import { Document, type ComposePagesOptions } from '../src/index.js';
import { renderPageRgb } from '../src/raster.js';
import { buildMultiPageTextPdf } from './helpers/build-text-pdf.js';

// An off-centre mark catches reversed turns. The background deliberately
// overpaints every edge of the offset CropBox to catch a missing clip.
function source(color: string, ...sizes: [number, number, number][]): Document {
  const paint = `${color} rg 0 0 200 200 re f 0 g 14 26 6 9 re f`;
  const doc = Document.Open(buildMultiPageTextPdf(sizes.map(() => paint)));
  sizes.forEach(([w, h, rotation], i) => {
    doc.Pages[i].CropBox = [11, 23, 11 + w, 23 + h];
    doc.Pages[i].Rotate = rotation;
  });
  return doc;
}

function uneven() {
  return [
    source('1 0 0', [40, 30, 90], [25, 20, 180]),
    source('0 1 0', [45, 35, 270]),
    source('0 0 1', [50, 20, 0], [60, 20, 90], [40, 35, 180]),
  ];
}

describe('Document.ComposePages', () => {
  for (const direction of ['horizontal', 'vertical'] as const) {
    it(`places unequal sources at displayed size, including first-page blanks, ${direction}`, () => {
      const docs = uneven();
      const before = docs.map(d => d.Save());
      const horizontal = direction === 'horizontal';
      const options: ComposePagesOptions = horizontal ? {} : { direction, missing: 'blank' };
      const out = Document.Open(Document.ComposePages(Object.freeze(docs), options).Save());
      const sizes = horizontal ? [[115, 45], [80, 60], [105, 45]] : [[50, 105], [35, 125], [40, 120]];
      expect(out.Pages.map(p => p.MediaBox)).toEqual(sizes.map(([w, h]) => [0, 0, w, h]));
      // Expected top-left pixel positions in source order. The middle source
      // ends first, then the first source leaves a 30x40 slot (not 25x20).
      const offsets = horizontal ? [[0, 30, 65], [0, 25, 60], [0, 30, 65]]
        : [[0, 40, 85], [0, 20, 65], [0, 40, 85]];
      out.Pages.forEach((sheet, i) => {
        expect(sheet.Rotate).toBe(0);
        const [width, height] = sizes[i];
        const expected = new Uint8Array(width * height * 3).fill(255);
        docs.forEach((doc, j) => {
          if (!doc.Pages[i]) return;
          const image = renderPageRgb(doc, doc.Pages[i], 1);
          const x = horizontal ? offsets[i][j] : 0, y = horizontal ? 0 : offsets[i][j];
          const stride = image.width * 3;
          for (let row = 0; row < image.height; row++)
            expected.set(image.rgb.subarray(row * stride, (row + 1) * stride), ((row + y) * width + x) * 3);
        });
        expect(Buffer.compare(renderPageRgb(out, sheet, 1).rgb, expected), 'sheet ' + (i + 1)).toBe(0);
      });
      docs.forEach((doc, i) => expect(doc.Save()).toEqual(before[i]));
    });
  }

  it('imports searchable page content independently and omits interactive objects and appearances', () => {
    const doc = Document.Open(buildMultiPageTextPdf(['BT /F1 12 Tf 12 30 Td (Hello) Tj ET']));
    doc.Form.AddTextField({ name: 'code', page: 1, rect: [10, 70, 90, 90], value: 'Secret' });
    doc.Pages[0].AddLink({ rect: [0, 0, 10, 10], action: { type: 'goto', page: 1 } });
    doc.SetDocumentActions({ WC: 'closing()' });
    const before = doc.Save();
    const composed = Document.ComposePages([doc, doc], { missing: 'error' });
    expect(doc.Save()).toEqual(before);
    doc.Pages[0].AddText('Later', 30, 100);
    doc.Close();
    const out = Document.Open(composed.Save());
    expect(out.Pages[0].GetText().trim().split(/\s+/)).toEqual(['Hello', 'Hello']);
    expect(out.Pages[0].Annotations).toHaveLength(0);
    expect(out.Form.Fields).toHaveLength(0);
    expect(out.GetDocumentActions()).toEqual({});
  });

  it('ignores a zero-page source by default and rejects unmatched lengths in strict mode', () => {
    const [a, b] = uneven();
    const empty = Document.New();
    const out = Document.ComposePages([empty, b]);
    expect(out.Pages.map(p => p.MediaBox)).toEqual([[0, 0, 35, 45]]);
    for (const inputs of [[a, b], [empty, b]]) {
      expect(() => Document.ComposePages(inputs, { missing: 'error' })).toThrow(/equal|length/i);
    }
  });

  it('requires documents, at least one page, valid policies and finite positive geometry', () => {
    const [a, b] = uneven();
    expect(() => Document.ComposePages([])).toThrow(RangeError);
    expect(() => Document.ComposePages([Document.New()])).toThrow(RangeError);
    expect(() => Document.ComposePages([a, null as never])).toThrow(/Document/);
    for (const bad of [{ direction: 'diagonal' }, { missing: 'repeat' }, null])
      expect(() => Document.ComposePages([a], bad as never)).toThrow(/direction|missing|options/);
    b.Pages[0].CropBox = [10, 0, 10, 5];
    expect(() => Document.ComposePages([a, b])).toThrow(RangeError);
    b.Pages[0].CropBox = [0, 0, 1, Number.MAX_VALUE];
    expect(() => Document.ComposePages([b, b])).toThrow(RangeError);
  });
});
