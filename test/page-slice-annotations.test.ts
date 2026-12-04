import { describe, expect, it } from 'vitest';
import { LinkAnnotation } from '../src/annotation.js';
import { Document } from '../src/document.js';
import { renderPageRgb } from '../src/raster.js';
import { buildRawPdf } from './helpers/build-page-tree-pdf.js';
import { buildMultiPageTextPdf } from './helpers/build-text-pdf.js';

const reopen = (doc: Document) => Document.Open(doc.Save());
const action = { type: 'uri', uri: 'https://example.org/review' } as const;

describe('annotations on unequal page slices', () => {
  it('paints an appearance scaled down from a large coordinate system on both sides of the cut', () => {
    const body = '1 0 0 rg 0 0 100000000 100000000 re f';
    const doc = Document.Open(buildRawPdf([
      '<< /Type /Catalog /Pages 2 0 R >>',
      '<< /Type /Pages /Kids [3 0 R] /Count 1 /MediaBox [0 0 80 100] >>',
      '<< /Type /Page /Parent 2 0 R /Annots [4 0 R] >>',
      '<< /Type /Annot /Subtype /Stamp /Rect [20 20 60 60] /AP << /N 5 0 R >> >>',
      `<< /Type /XObject /Subtype /Form /BBox [0 0 100000000 100000000] /Length ${body.length} >>\nstream\n${body}\nendstream`,
    ]));
    const result = reopen(doc.SlicePages([{ page: 1, heights: [55] }]));
    for (const [i, row] of [48, 14].entries()) {
      const { rgb } = renderPageRgb(result, result.Pages[i], 1);
      const offset = (row * 80 + 40) * 3;
      expect([...rgb.subarray(offset, offset + 3)]).toEqual([255, 0, 0]);
    }
  });

  it('lets just one occurrence of a repeated source leaf keep its live widgets', () => {
    const doc = Document.Open(buildRawPdf([
      '<< /Type /Catalog /Pages 2 0 R >>',
      '<< /Type /Pages /Kids [3 0 R 3 0 R] /Count 2 /MediaBox [0 0 120 140] >>',
      '<< /Type /Page /Parent 2 0 R >>',
    ]));
    doc.Form.AddTextField({ name: 'repeated', page: 1, rect: [5, 65, 110, 97], value: 'Shared field' });
    const result = reopen(doc.SlicePages([{ page: 1, heights: [50] }]));
    expect(result.Pages.map(p => p.Annotations.length)).toEqual([0, 0, 1]);
    expect(result.Form.Get('repeated')?.Widgets).toEqual([result.Pages[2].Annotations[0].Dict]);
    expect(doc.Pages.map(p => p.Annotations.length)).toEqual([1, 1]);
  });

  it('keeps an inline whole page when another page in a tagged document is cut', () => {
    const doc = Document.Open(buildRawPdf([
      '<< /Type /Catalog /Pages 2 0 R >>',
      '<< /Type /Pages /Kids [<< /Type /Page /Parent 2 0 R >> 3 0 R] /Count 2 /MediaBox [0 0 120 140] >>',
      '<< /Type /Page /Parent 2 0 R >>',
    ]));
    doc.CreateStructTree().Append('P');
    const result = reopen(doc.SlicePages([{ page: 2, heights: [50] }]));
    expect(result.Pages.map(p => p.CropBox)).toEqual([[0, 0, 120, 140], [0, 90, 120, 140], [0, 0, 120, 90]]);
  });

  it('clips visible appearances and keeps fields, links and page actions on whole pages editable', () => {
    const doc = Document.Open(buildMultiPageTextPdf(['', '', '']));
    const [, cut, last] = doc.Pages;
    cut.CropBox = [0, 0, 180, 200];
    cut.AddStamp({ rect: [10, 106, 170, 144], text: 'CROSSING', color: [0, 0, 1] });
    const cutLink = cut.AddLink({ rect: [4, 4, 22, 18], action });
    cut.Dict.set('AA', new Map([['O', cutLink.Dict.get('A')!]]));
    cut.AddSquare({ rect: [0, 0, 180, 200], fill: [0, 1, 0] }).Hidden = true;
    const lastLink = last.AddLink({ rect: [4, 4, 22, 18], action });
    last.Dict.set('AA', new Map([['O', lastLink.Dict.get('A')!]]));
    doc.Form.AddTextField({ name: 'cut', page: 2, rect: [8, 25, 115, 46], value: 'Visible text' });
    doc.Form.AddTextField({ name: 'whole', page: 1, rect: [8, 25, 115, 46], value: 'Draft' });
    doc.Form.AddRadioGroup({ name: 'vote', selected: 'cut', options: [
      { page: 2, rect: [85, 167, 107, 189], export: 'cut' },
      { page: 3, rect: [85, 167, 107, 189], export: 'whole' },
    ] });
    const original = doc.Save();
    const full = renderPageRgb(doc, cut, 1);
    const result = reopen(doc.SlicePages([{ page: 2, heights: [75] }]));
    expect(result.Pages).toHaveLength(4);
    for (const [i, [offset, height]] of [[0, 75], [75, 125]].entries()) {
      const slice = result.Pages[i + 1];
      expect(slice.Annotations).toHaveLength(0);
      expect(slice.Dict.has('AA')).toBe(false);
      const image = renderPageRgb(result, slice, 1);
      expect([image.width, image.height]).toEqual([180, height]);
      const expected = full.rgb.subarray(offset * 180 * 3, (offset + height) * 180 * 3);
      expect(expected.some(v => v < 100)).toBe(true);
      expect(Buffer.compare(image.rgb, expected)).toBe(0);
    }
    // Widening the boxes cannot reveal the other half of the stamp or the text field.
    const top = result.Pages[1];
    top.MediaBox = top.CropBox = cut.CropBox;
    const expanded = renderPageRgb(result, top, 1);
    expect(expanded.rgb.subarray(75 * 180 * 3).every(v => v === 255)).toBe(true);
    expect(result.Form.Get('cut')).toBeUndefined();
    const vote = result.Form.Get('vote')!;
    expect(vote.Widgets).toHaveLength(1);
    expect(result.resolve(vote.Widgets[0].get('P'))).toBe(result.Pages[3].Dict);
    expect(vote.Value).toBe('Off');
    vote.Value = 'whole';
    result.Form.Get('whole')!.Value = 'Edited';
    const saved = reopen(result);
    expect(saved.Form.Get('whole')?.Value).toBe('Edited');
    expect(saved.Form.Get('vote')?.Value).toBe('whole');
    const link = saved.Pages[3].Annotations.find(a => a instanceof LinkAnnotation);
    expect(link?.Action).toEqual(action);
    expect(saved.Pages[3].Dict.has('AA')).toBe(true);
    expect(doc.Save()).toEqual(original);
  });

  it('keeps shared resources, content and tagged annotations intact on an uncut page', () => {
    const text = 'BT /F1 14 Tf 10 200 Td (Shared text) Tj ET';
    const doc = Document.Open(buildMultiPageTextPdf([text, text]));
    const [whole, cut] = doc.Pages;
    const stamp = whole.AddStamp({ rect: [15, 75, 95, 115], text: 'NOTE' });
    const root = doc.CreateStructTree();
    root.Append('Annot', { alt: 'Review note' }).AddAnnotation(stamp);
    root.Append('P').MarkContent(whole, whole.Search('Shared text')[0].quads[0]);
    root.Append('P', { alt: 'Cut page' }).MarkContent(cut, cut.Search('Shared text')[0].quads[0]);
    for (const key of ['Resources', 'Annots', 'Contents']) {
      const shared = doc.allocObject(doc.resolve(whole.Dict.get(key)));
      cut.Dict.set(key, shared);
      whole.Dict.set(key, shared);
    }
    const image = renderPageRgb(doc, whole, 1);
    const result = reopen(doc.SlicePages([{ page: 2, heights: [110] }]));
    const intact = result.Pages[0];
    expect(Buffer.compare(renderPageRgb(result, intact, 1).rgb, image.rgb)).toBe(0);
    expect(intact.Resources?.has('XObject')).toBe(false);
    expect(intact.Annotations.map(a => a.Subtype)).toEqual(['Stamp']);
    const tree = result.GetStructTree()!;
    const annotationKey = intact.Annotations[0].Dict.get('StructParent') as number;
    expect(tree.ElementForObject(annotationKey)?.Alt).toBe('Review note');
    expect(tree.Children.map(e => e.Alt)).not.toContain('Cut page');
    expect(tree.Children.find(e => e.Type === 'P')?.GetText()).toBe('Shared text');
    expect(result.Pages.slice(1).map(p => p.Dict.has('StructParents'))).toEqual([false, false]);
  });
});
